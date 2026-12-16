// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen, within, fireEvent, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from '../web/App';
import { STORAGE_KEY } from '../web/storage';

beforeEach(() => {
  localStorage.clear();
  document.elementFromPoint ??= () => null;
  HTMLElement.prototype.setPointerCapture ??= () => {};
  HTMLElement.prototype.hasPointerCapture ??= () => false;
  HTMLElement.prototype.releasePointerCapture ??= () => {};
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });
async function openSettings(user: ReturnType<typeof userEvent.setup>) {
  const button = screen.getByRole('button', { name: 'Settings' });
  if (button.getAttribute('aria-expanded') === 'false') await user.click(button);
}


it('creates, renames, completes, restores and reopens a nested tree', async () => {
  const user = userEvent.setup();
  const view = render(<App />);
  await user.click(screen.getByRole('button', { name: /Add root task/ }));
  const root = screen.getByRole('textbox', { name: 'Task title' });
  expect(document.activeElement).toBe(root);
  await user.type(root, 'Launch');
  await user.keyboard('{Enter}{Tab}');
  const child = screen.getAllByRole('textbox', { name: 'Task title' })[1];
  expect(document.activeElement).toBe(child);
  await user.type(child, 'Draft');
  await user.clear(child);
  await user.type(child, 'Write draft');
  await longPress(user, screen.getByRole('button', { name: 'Node control Write draft' }));
  expect(screen.getByRole('button', { name: 'Node control Launch' }).getAttribute("aria-pressed")).toBe("false");
  view.unmount();
  render(<App />);
  expect(screen.getAllByRole('textbox').map(n => (n as HTMLInputElement).value)).toEqual(['Launch', 'Write draft']);
  const restored = screen.getByRole('button', { name: 'Node control Write draft' }) as HTMLInputElement;
  expect(restored.getAttribute("aria-pressed")).toBe("true");
  await longPress(user, restored);
  expect(restored.getAttribute("aria-pressed")).toBe("false");
  expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!).nodes[0].children[0].done).toBe(false);
});

it('protects unreadable saved data from overwrites', () => {
  localStorage.setItem(STORAGE_KEY, 'unreadable');
  render(<App />);
  expect(screen.getByRole('alert').textContent).toContain('could not be opened');
  expect(screen.queryByRole('button', { name: /Add root task/ })).toBeNull();
  expect(localStorage.getItem(STORAGE_KEY)).toBe('unreadable');
});

it('retains editing and offers export when saving fails', async () => {
  const user = userEvent.setup();
  render(<App />);
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('quota'); });
  await user.click(screen.getByRole('button', { name: /Add root task/ }));
  await user.type(screen.getByRole('textbox'), 'Keep this');
  expect(screen.getByRole('status').textContent).toContain('only in memory');
  expect((screen.getByRole('textbox') as HTMLInputElement).value).toBe('Keep this');
  await openSettings(user);
  expect(screen.getByRole('button', { name: 'Export JSON' })).toBeTruthy();
});

import { serializeForest, type Forest } from '../web/tree';
const fixture = [
  { id: 'a', title: 'Alpha', done: false, children: [{ id: 'c', title: 'Child', done: true, children: [] }] },
  { id: 'b', title: 'Beta', done: false, children: [] },
];
function seed() { localStorage.setItem(STORAGE_KEY, serializeForest(fixture)); }
async function navigate(user: ReturnType<typeof userEvent.setup>, title: string, keys: string) {
  await user.click(screen.getByRole('treeitem', { name: title }));
  await user.keyboard(keys);
}

async function dragToAction(user: ReturnType<typeof userEvent.setup>, title: string, action: string, cancel = false) {
  const target = screen.getByRole('button', { name: 'Node control ' + title });
  const hit = vi.spyOn(document, 'elementFromPoint').mockImplementation(() =>
    document.querySelector(`[data-task-drop="${action}"]`));
  await user.pointer({ target, keys: '[MouseLeft>]', coords: { clientX: 20, clientY: 20 } });
  await user.pointer({ target, coords: { clientX: 40, clientY: 40 } });
  await user.pointer({ target, coords: { clientX: 60, clientY: 60 } });
  expect(document.querySelector('[data-over]')?.getAttribute('data-task-drop')).toBe(action);
  if (cancel) await user.keyboard('{Escape}');
  await user.pointer({ keys: '[/MouseLeft]' });
  hit.mockRestore();
  expect(document.querySelector('.drag-actions')).toBeNull();
}

it('moves by keyboard, preserves focus, and restores edits with undo and redo', async () => {
  seed(); const user = userEvent.setup(); render(<App />);
  const beta = screen.getByDisplayValue('Beta');
  await user.click(beta);
  await user.keyboard('{Escape}{Control>}{ArrowUp}{/Control}');
  expect(screen.getAllByRole('textbox').map(n => (n as HTMLInputElement).value)).toEqual(['Beta', 'Alpha', 'Child']);
  expect(document.activeElement).toBe(screen.getByRole('treeitem', { name: 'Beta' }));
  await user.keyboard('{Control>}z{/Control}');
  expect(screen.getAllByRole('textbox').map(n => (n as HTMLInputElement).value)).toEqual(['Alpha', 'Child', 'Beta']);
  await user.click(screen.getByRole('button', { name: 'Redo' }));
  expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!).nodes[0].id).toBe('b');
  await user.click(screen.getByDisplayValue('Alpha'));
  await user.keyboard('{Tab}');
  expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!).nodes[0].children[0].id).toBe('a');
  await user.keyboard('{Shift>}{Tab}{/Shift}');
  expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!).nodes.map((n: { id: string }) => n.id)).toEqual(['b', 'a']);
});

it('supports extension collapse, focus, keyboard reparent and subtree recovery', async () => {
  seed(); const user = userEvent.setup(); render(<App document={{ initialForest: fixture, onChange: nodes => localStorage.setItem(STORAGE_KEY, serializeForest(nodes)), onExport: vi.fn(), onSave: vi.fn(), status: '', toolbar: null }} />);
  await fold(user, 'Alpha', false);
  expect(screen.queryByDisplayValue('Child')).toBeNull();
  await fold(user, 'Alpha', true);
  await navigate(user, 'Alpha', 'f');
  expect(screen.queryByDisplayValue('Beta')).toBeNull();
  expect(screen.getByRole('navigation', { name: 'Subtree navigation' }).textContent).toContain('Alpha');
  await user.click(screen.getByRole('button', { name: 'All tasks' }));
  await user.click(screen.getByDisplayValue('Alpha'));
  await user.keyboard('{Escape}{Control>}{ArrowDown}{/Control}{Enter}{Tab}{Escape}');
  expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!).nodes[0].children[0].id).toBe('a');
  await navigate(user, 'Alpha', '{Delete}');
  expect(screen.getByRole('region', { name: 'Delete confirmation' }).textContent).toContain('1 descendants');
  await user.click(screen.getByRole('button', { name: 'Delete with descendants' }));
  expect(screen.queryByDisplayValue('Alpha')).toBeNull();
  expect(screen.queryByDisplayValue('Child')).toBeNull();
  await user.click(screen.getByRole('button', { name: 'Undo' }));
  expect(screen.getByDisplayValue('Child')).toBeTruthy();
  expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!).nodes[0].children[0].children[0].done).toBe(true);
});

it('validates and previews backups, cancels safely, imports only on confirmation and supports undo', async () => {
  seed(); const user = userEvent.setup(); render(<App />);
  const input = screen.getByLabelText('JSON backup');
  function backup(text: string) {
    const file = new File([text], 'backup.json', { type: 'application/json' });
    Object.defineProperty(file, 'text', { value: async () => text });
    return file;
  }
  await user.upload(input, backup('broken'));
  expect((await screen.findByRole('alert')).textContent).toContain('Backup not imported');
  expect(screen.getByDisplayValue('Alpha')).toBeTruthy();
  const replacement = serializeForest([{ id: 'x"[]', title: 'Imported', done: false, children: [] }]);
  await user.upload(input, backup(replacement));
  expect(await screen.findByRole('region', { name: 'Backup preview' })).toBeTruthy();
  expect(screen.getByDisplayValue('Alpha')).toBeTruthy();
  await user.click(screen.getByRole('button', { name: 'Cancel import' }));
  expect(screen.queryByRole('region', { name: 'Backup preview' })).toBeNull();
  await user.upload(input, backup(replacement));
  await user.click(await screen.findByRole('button', { name: 'Replace tree' }));
  expect(screen.getByDisplayValue('Imported')).toBeTruthy();
  expect(screen.queryByDisplayValue('Alpha')).toBeNull();
  await user.click(screen.getByRole('button', { name: 'Undo' }));
  expect(screen.getByDisplayValue('Alpha')).toBeTruthy();
  expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!).nodes).toEqual(fixture);
});

it('groups title editing for undo, clears redo on a new edit, and persists the result on remount', async () => {
  seed(); const user = userEvent.setup(); const view = render(<App />);
  const title = screen.getByDisplayValue('Alpha');
  await user.click(title); await user.clear(title); await user.type(title, 'Renamed objective');
  await user.click(screen.getByRole('button', { name: 'Undo' }));
  expect(screen.getByDisplayValue('Alpha')).toBeTruthy();
  await user.click(screen.getByRole('button', { name: 'Redo' }));
  expect(screen.getByDisplayValue('Renamed objective')).toBeTruthy();
  await user.click(screen.getByRole('button', { name: 'Undo' }));
  await longPress(user, screen.getByRole('button', { name: 'Node control Alpha' }));
  expect((screen.getByRole('button', { name: 'Redo' }) as HTMLButtonElement).disabled).toBe(true);
  view.unmount(); render(<App />);
  expect(screen.getByRole('button', { name: 'Node control Alpha' }).getAttribute("aria-pressed")).toBe("true");
  expect((screen.getByRole('button', { name: 'Undo' }) as HTMLButtonElement).disabled).toBe(true);
});

it('keeps selection and editing independent and inserts after a subtree with B', async () => {
  seed(); const user = userEvent.setup(); render(<App />);
  await user.click(screen.getByRole('treeitem', { name: 'Alpha' }));
  expect((screen.getByDisplayValue('Alpha') as HTMLInputElement).readOnly).toBe(true);
  await user.keyboard('{ArrowRight}');
  expect(document.activeElement).toBe(screen.getByRole('treeitem', { name: 'Child' }));
  await user.keyboard('{ArrowLeft}{Enter}');
  expect(document.activeElement).toBe(screen.getByDisplayValue('Alpha'));
  await user.keyboard('{Escape}b');
  expect(screen.getAllByRole('textbox').map(n => (n as HTMLInputElement).value)).toEqual(['Alpha', 'Child', '', 'Beta']);
  await user.keyboard('New sibling{Escape}');
  expect(document.activeElement).toBe(screen.getByRole('treeitem', { name: 'New sibling' }));
  await user.keyboard('c');
  await user.keyboard('New child{Escape}');
  expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!).nodes[1].children[0].title).toBe('New child');
});

it('ignores composition keys and normal text shortcuts, with explicit escape to navigation', async () => {
  seed(); const user = userEvent.setup(); render(<App />);
  const title = screen.getByDisplayValue('Alpha'); await user.click(title);
  fireEvent.compositionStart(title);
  for (const key of ['Enter', 'Tab', 'Escape', 'ArrowUp']) fireEvent.keyDown(title, { key, ctrlKey: key === 'ArrowUp', isComposing: true });
  fireEvent.compositionEnd(title);
  fireEvent.keyDown(title, { key: 'Enter', keyCode: 229 });
  expect(screen.getAllByRole('textbox')).toHaveLength(3);
  expect(document.activeElement).toBe(title);
  await user.keyboard('{Control>}{ArrowDown}{/Control}');
  expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!).nodes[0].id).toBe('a');
  await user.keyboard('{Escape}{Control>}{ArrowDown}{/Control}');
  expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!).nodes[0].id).toBe('b');
});

it('preserves subtree context and collapsed branches across outdent and undo', async () => {
  seed(); const user = userEvent.setup(); render(<App document={{ initialForest: fixture, onChange: nodes => localStorage.setItem(STORAGE_KEY, serializeForest(nodes)), onExport: vi.fn(), onSave: vi.fn(), status: '', toolbar: null }} />);
  await navigate(user, 'Alpha', 'f');
  await user.click(screen.getByDisplayValue('Child'));
  await user.keyboard('{Shift>}{Tab}{/Shift}');
  expect(screen.queryByDisplayValue('Beta')).toBeNull();
  expect(screen.queryByDisplayValue('Child')).toBeNull();
  expect(screen.getByRole('button', { name: 'Go to moved node' })).toBeTruthy();
  await user.click(screen.getByRole('button', { name: 'Undo' }));
  expect(screen.getByDisplayValue('Child')).toBeTruthy();
  expect(screen.queryByDisplayValue('Beta')).toBeNull();
  await fold(user, 'Alpha', false);
  await longPress(user, screen.getByRole('button', { name: 'Node control Alpha' }));
  await user.click(screen.getByRole('button', { name: 'Undo' }));
  expect(screen.queryByDisplayValue('Child')).toBeNull();
});

it('imports into an empty forest without replacement wording and supports cancel and undo', async () => {
  const user = userEvent.setup(); render(<App />);
  const file = new File([serializeForest(fixture)], 'tasks.json', { type: 'application/json' });
  Object.defineProperty(file, 'text', { value: async () => serializeForest(fixture) });
  await user.upload(screen.getByLabelText('JSON backup'), file);
  expect((await screen.findByRole('region', { name: 'Backup preview' })).textContent).not.toContain('replaced');
  expect(screen.queryByRole('button', { name: 'Replace tree' })).toBeNull();
  await user.click(screen.getByRole('button', { name: 'Cancel import' }));
  expect(screen.queryByRole('textbox')).toBeNull();
  await user.upload(screen.getByLabelText('JSON backup'), file);
  await user.click(await screen.findByRole('button', { name: 'Import tree' }));
  expect(screen.getByDisplayValue('Alpha')).toBeTruthy();
  await user.click(screen.getByRole('button', { name: 'Undo' }));
  expect(screen.queryByRole('textbox')).toBeNull();
});

it('reorders from node-control focus and keeps a visible selection when collapsing its ancestor', async () => {
  seed(); const user = userEvent.setup(); render(<App />);
  await longPress(user, screen.getByRole('button', { name: 'Node control Beta' }));
  await user.keyboard('{Control>}{ArrowUp}{/Control}');
  expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!).nodes[0].id).toBe('b');
  await user.click(screen.getByRole('treeitem', { name: 'Child' }));
  await fold(user, 'Alpha', false);
  expect(screen.getByRole('treeitem', { name: 'Alpha' }).getAttribute('aria-selected')).toBe('true');
});

it('deletes an empty edited leaf with Backspace and restores it through undo/redo', async () => {
  seed(); const user = userEvent.setup(); render(<App />);
  await user.click(screen.getByRole('button', { name: /Add root task/ }));
  const empty = screen.getAllByRole('textbox').at(-1)!;
  const id = (empty as HTMLElement).dataset.nodeId;
  await user.keyboard('{Backspace}');
  expect(screen.getAllByRole('textbox')).toHaveLength(3);
  expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!).nodes.some((n: { id: string }) => n.id === id)).toBe(false);
  await user.click(screen.getByRole('button', { name: 'Undo' }));
  expect(screen.getAllByRole('textbox').at(-1)!.getAttribute('data-node-id')).toBe(id);
  await user.click(screen.getByRole('button', { name: 'Redo' }));
  expect(screen.getAllByRole('textbox')).toHaveLength(3);
});

it('stops a held text Backspace at an empty title until a fresh press', async () => {
  seed(); const user = userEvent.setup(); render(<App />);
  const title = screen.getByDisplayValue('Beta'); await user.click(title);
  await user.keyboard('{End}{Backspace>8}');
  expect((title as HTMLInputElement).value).toBe('');
  expect(screen.getAllByRole('textbox')).toHaveLength(3);
  expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!).nodes[1].title).toBe('');
  await user.keyboard('{/Backspace}{Backspace}');
  expect(screen.getAllByRole('textbox')).toHaveLength(2);
});

it('accelerates held text deletion with intact graphemes and preserves the suffix and cell', async () => {
  localStorage.setItem(STORAGE_KEY, serializeForest([{ id: 'a', title: 'Ae\u0301👩‍💻中Z tail', done: false, children: [] }]));
  const user = userEvent.setup(); render(<App />);
  const title = screen.getByRole('textbox') as HTMLInputElement;
  await user.click(title);
  title.setSelectionRange(title.value.indexOf(' tail'), title.value.indexOf(' tail'));
  await user.keyboard('{Backspace>2/}');
  expect(title.value).toBe('A tail');
  await user.keyboard('{Backspace>4/}');
  expect(title.value).toBe(' tail');
  expect(screen.getAllByRole('textbox')).toHaveLength(1);
});

it('repeats deletion upward when Backspace starts on a blank edited cell', async () => {
  localStorage.setItem(STORAGE_KEY, serializeForest(['First', 'Second', '', 'Last'].map((title, i) =>
    ({ id: String(i), title, done: false, children: [] }))));
  const user = userEvent.setup(); render(<App />);
  await user.click(screen.getAllByRole('textbox')[2]);
  await user.keyboard('{Backspace>3/}');
  expect(screen.getAllByRole('textbox')).toHaveLength(1);
  expect(screen.getByDisplayValue('Last')).toBeTruthy();
  await user.click(screen.getByRole('button', { name: 'Undo' }));
  expect(screen.getByDisplayValue('First')).toBeTruthy();
});

it('safeguards empty parents, preserves children on cancel, and restores their subtree on undo', async () => {
  localStorage.setItem(STORAGE_KEY, serializeForest([{ ...fixture[0], title: '' }, fixture[1]]));
  const user = userEvent.setup(); render(<App />);
  await user.click(screen.getAllByRole('textbox')[0]); await user.keyboard('{Backspace}');
  expect(screen.getByRole('region', { name: 'Delete confirmation' }).textContent).toContain('1 descendants');
  await user.click(screen.getByRole('button', { name: 'Cancel deletion' }));
  expect(screen.getByDisplayValue('Child')).toBeTruthy();
  await user.click(screen.getAllByRole('textbox')[0]); await user.keyboard('{Backspace}');
  await user.click(screen.getByRole('button', { name: 'Delete with descendants' }));
  expect(screen.queryByDisplayValue('Child')).toBeNull();
  await user.click(screen.getByRole('button', { name: 'Undo' }));
  expect(screen.getByRole('button', { name: 'Node control Child' }).getAttribute("aria-pressed")).toBe("true");
});

it('keeps ordinary Backspace and composition input separate from subtree deletion', async () => {
  seed(); const user = userEvent.setup(); render(<App />);
  const title = screen.getByDisplayValue('Beta'); await user.click(title);
  await user.keyboard('{End}{Backspace}');
  expect((title as HTMLInputElement).value).toBe('Bet');
  await user.clear(title);
  fireEvent.compositionStart(title);
  fireEvent.keyDown(title, { key: 'Backspace' });
  fireEvent.compositionEnd(title);
  fireEvent.keyDown(title, { key: 'Backspace', isComposing: true });
  fireEvent.keyDown(title, { key: 'Backspace', keyCode: 229 });
  expect(screen.getAllByRole('textbox')).toHaveLength(3);
  expect(screen.queryByRole('region', { name: 'Delete confirmation' })).toBeNull();
  await user.keyboard('{Backspace}');
  expect(screen.getAllByRole('textbox')).toHaveLength(2);
});

it('directly deletes a nonempty selected subtree with navigation Backspace and supports undo/redo', async () => {
  seed(); const user = userEvent.setup(); render(<App />);
  await user.click(screen.getByRole('treeitem', { name: 'Alpha' }));
  fireEvent.keyDown(document.activeElement!, { key: 'Backspace', isComposing: true });
  expect(screen.getByDisplayValue('Alpha')).toBeTruthy();
  await user.keyboard('{Backspace}');
  expect(screen.queryByDisplayValue('Alpha')).toBeNull();
  expect(screen.queryByDisplayValue('Child')).toBeNull();
  expect(screen.queryByRole('region', { name: 'Delete confirmation' })).toBeNull();
  expect(screen.getByDisplayValue('Beta')).toBeTruthy();
  await user.click(screen.getByRole('button', { name: 'Undo' }));
  expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!).nodes).toEqual(fixture);
  await user.click(screen.getByRole('button', { name: 'Redo' }));
  expect(screen.queryByDisplayValue('Alpha')).toBeNull();
});

async function longPress(user: ReturnType<typeof userEvent.setup>, target: HTMLElement) {
  await user.pointer({ target, keys: '[MouseLeft>]' });
  await act(async () => { await new Promise(resolve => setTimeout(resolve, 550)); });
  await user.pointer({ keys: '[/MouseLeft]' });
}

async function fold(user: ReturnType<typeof userEvent.setup>, title: string, expanded: boolean) {
  const control = screen.getByRole('button', { name: `Node control ${title}` });
  if (control.getAttribute('aria-expanded') !== String(expanded)) await user.click(control);
  await waitFor(() => expect(screen.getByRole('button', { name: `Node control ${title}` }).getAttribute('aria-expanded')).toBe(String(expanded)));
}

it('long-press checks and unchecks without folding, while clicks fold immediately', async () => {
  seed(); const user = userEvent.setup(); render(<App />);
  const control = screen.getByRole('button', { name: 'Node control Alpha' });
  for (const done of ['true', 'false']) {
    await user.pointer({ target: control, keys: '[MouseLeft>]' });
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 550)); });
    expect(control.getAttribute('aria-pressed')).toBe(done);
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!).nodes[0].done).toBe(done !== 'true');
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 100)); });
    expect(control.getAttribute('aria-pressed')).toBe(done);
    await user.pointer({ keys: '[/MouseLeft]' });
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!).nodes[0].done).toBe(done === 'true');
    expect(control.getAttribute('aria-expanded')).toBe('true');
  }
  await user.click(control);
  expect(control.getAttribute('aria-expanded')).toBe('false');
  await user.dblClick(control);
  expect(control.getAttribute('aria-pressed')).toBe('false');
  await user.pointer({ target: control, keys: '[MouseLeft>]' });
  fireEvent.pointerCancel(control);
  await act(async () => { await new Promise(resolve => setTimeout(resolve, 550)); });
  expect(control.getAttribute('aria-pressed')).toBe('false');
});

it('cancels held completion into a drag without saving a completion or history step', async () => {
  seed(); const user = userEvent.setup(); render(<App />);
  const control = screen.getByRole('button', { name: 'Node control Alpha' });
  await user.pointer({ target: control, keys: '[MouseLeft>]', coords: { clientX: 20, clientY: 20 } });
  await act(async () => { await new Promise(resolve => setTimeout(resolve, 550)); });
  expect(control.getAttribute('aria-pressed')).toBe('true');
  // Even a small deliberate movement after the hold enters drag mode.
  await user.pointer({ target: control, coords: { clientX: 21, clientY: 20 } });
  expect(control.getAttribute('aria-pressed')).toBe('false');
  expect(screen.getByRole('treeitem', { name: 'Alpha' }).classList.contains('dragging')).toBe(true);
  await user.pointer({ keys: '[/MouseLeft]' });
  expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!).nodes).toEqual(fixture);
  expect((screen.getByRole('button', { name: 'Undo' }) as HTMLButtonElement).disabled).toBe(true);
});

it('leaf clicks toggle completion and long-press release does not toggle twice', async () => {
  seed(); const user = userEvent.setup(); render(<App />);
  const control = screen.getByRole('button', { name: 'Node control Beta' });
  await user.click(control);
  expect(control.getAttribute('aria-pressed')).toBe('true');
  await user.click(control);
  expect(control.getAttribute('aria-pressed')).toBe('false');
  await longPress(user, control);
  expect(control.getAttribute('aria-pressed')).toBe('true');
  await longPress(user, control);
  expect(control.getAttribute('aria-pressed')).toBe('false');
});

it('previews the whole subtree without saving, cancels on drag, and commits as one undo step', async () => {
  const nodes = [{ id: 'a', title: 'Alpha', done: false, children: [
    { id: 'c', title: 'Child', done: false, children: [{ id: 'g', title: 'Grandchild', done: true, children: [] }] },
  ] }, fixture[1]];
  localStorage.setItem(STORAGE_KEY, serializeForest(nodes));
  const user = userEvent.setup(); render(<App />);
  const control = screen.getByRole('button', { name: 'Node control Alpha' });
  const child = screen.getByRole('button', { name: 'Node control Child' });
  const grandchild = screen.getByRole('button', { name: 'Node control Grandchild' });
  await user.pointer({ target: control, keys: '[MouseLeft>]', coords: { clientX: 20, clientY: 20 } });
  await act(async () => { await new Promise(resolve => setTimeout(resolve, 550)); });
  expect(child.getAttribute('aria-pressed')).toBe('true');
  expect(grandchild.getAttribute('aria-pressed')).toBe('true');
  expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!).nodes).toEqual(nodes);
  await user.pointer({ target: control, coords: { clientX: 21, clientY: 20 } });
  expect(child.getAttribute('aria-pressed')).toBe('false');
  expect(grandchild.getAttribute('aria-pressed')).toBe('true');
  await user.pointer({ keys: '[/MouseLeft]' });
  expect((screen.getByRole('button', { name: 'Undo' }) as HTMLButtonElement).disabled).toBe(true);
  await longPress(user, control);
  expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!).nodes[0].children[0].done).toBe(true);
  await user.click(screen.getByRole('button', { name: 'Undo' }));
  expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!).nodes).toEqual(nodes);
  await user.click(screen.getByRole('button', { name: 'Redo' }));
  await longPress(user, control);
  expect(control.getAttribute('aria-pressed')).toBe('false');
  expect(child.getAttribute('aria-pressed')).toBe('true');
  expect(grandchild.getAttribute('aria-pressed')).toBe('true');
});

it('keeps only the handle on each row and cancels destructive drops with Escape', async () => {
  seed(); const user = userEvent.setup(); render(<App />);
  for (const row of screen.getAllByRole('treeitem')) expect(within(row).getAllByRole('button')).toHaveLength(1);
  expect(document.querySelector('.drag-actions')).toBeNull();
  await dragToAction(user, 'Alpha', 'subtree', true);
  expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!).nodes).toEqual(fixture);
  await dragToAction(user, 'Alpha', 'subtree');
  expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!).nodes).toEqual([fixture[1]]);
  expect(screen.queryByRole('region', { name: 'Delete confirmation' })).toBeNull();
  await user.click(screen.getByRole('button', { name: 'Undo' }));
  expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!).nodes).toEqual(fixture);
});

it('toggles individual tools by drag, creates a tool with Enter and preserves existing tags', async () => {
  seed(); const user = userEvent.setup(); render(<App />);
  await dragToAction(user, 'Beta', 'tool:Notion');
  await dragToAction(user, 'Beta', 'tool:ChatGPT');
  const tags = () => Array.from(document.querySelectorAll('.node .tool-badge'), el => el.textContent);
  expect(tags()).toEqual(['Notion', 'ChatGPT']);
  await dragToAction(user, 'Beta', 'tool:Notion');
  expect(tags()).toEqual(['ChatGPT']);
  await dragToAction(user, 'Beta', 'create');
  expect(document.activeElement).toBe(screen.getByLabelText('New tool'));
  await user.keyboard('Paper notes{Enter}');
  expect(tags()).toEqual(['ChatGPT', 'Paper notes']);
  await user.keyboard('{Control>}z{/Control}');
  expect(tags()).toEqual(['ChatGPT']);
  expect(screen.getByLabelText('Node control Beta').getAttribute('aria-pressed')).toBe('false');
});

it('tracks the selected ancestor path separately from passing sibling trunks', async () => {
  const n = (id: string, children: Forest = []) => ({ id, title: id, done: false, children });
  localStorage.setItem(STORAGE_KEY, serializeForest([n('Root', [n('Earlier', [n('Other')]), n('Branch', [n('Target')]), n('Later')])]));
  const user = userEvent.setup(); render(<App />);
  await user.click(screen.getByDisplayValue('Target'));
  const onPath = () => [...document.querySelectorAll('.branch.on-path > .row-shell > .node')].map(row => row.getAttribute('aria-label'));
  expect(onPath()).toEqual(['Root', 'Branch', 'Target']);
  expect(screen.getByDisplayValue('Earlier').closest('.branch')!.classList.contains('before-path')).toBe(true);
  expect(screen.getByDisplayValue('Other').closest('.branch')!.classList.contains('on-path')).toBe(false);
  await navigate(user, 'Branch', 'f');
  await user.click(screen.getByDisplayValue('Target'));
  expect(onPath()).toEqual(['Branch', 'Target']);
  await openSettings(user);
  await user.click(screen.getByRole('button', { name: 'Directory guides' }));
  expect(document.querySelector('.directory-guides')).toBeNull();
});


it('focuses by drag and promotes children in place with undo', async () => {
  seed(); const user = userEvent.setup(); render(<App />);
  await dragToAction(user, 'Alpha', 'focus');
  await navigate(user, 'Alpha', '{Shift>}{Delete}{/Shift}');
  expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!).nodes.map((n: {id: string}) => n.id)).toEqual(['c', 'b']);
  expect(screen.getByRole('treeitem', { name: 'Child' }).getAttribute('aria-level')).toBe('1');
  await user.click(screen.getByRole('button', { name: 'Undo' }));
  expect(screen.getByDisplayValue('Alpha')).toBeTruthy();
  expect(screen.queryByDisplayValue('Beta')).toBeNull();
});

it('shares website expansion and handle markers with the extension', async () => {
  const user = userEvent.setup();
  const nodes = [{ id: 'p', title: 'Parent', done: true, children: fixture }];
  render(<App document={{ initialForest: nodes, onChange: vi.fn(), onExport: vi.fn(), onSave: vi.fn(), status: '', toolbar: null }} />);
  await fold(user, 'Parent', false); await fold(user, 'Parent', true);
  expect(screen.queryByDisplayValue('Child')).toBeNull();
  expect(document.querySelector('.expansion-marker')).toBeTruthy();
});

it('website expansion reveals unfinished work and marks only expandable handles', async () => {
  const user = userEvent.setup();
  const leaf = (id: string, done: boolean) => ({ id, title: id, done, children: [] });
  const nodes = [{ id: 'root', title: 'Root', done: true, children: [
    { ...leaf('Earlier', true), children: [leaf('Finished', true)] },
    { ...leaf('Path', false), children: [leaf('First', false)] },
    { ...leaf('Later', true), children: [leaf('Last', true)] },
  ] }];
  localStorage.setItem(STORAGE_KEY, serializeForest(nodes)); render(<App />);
  await fold(user, 'Later', false);
  await fold(user, 'Root', false); await fold(user, 'Root', true);
  expect(screen.queryByDisplayValue('Finished')).toBeNull();
  expect(screen.getByDisplayValue('First')).toBeTruthy();
  expect(screen.getByDisplayValue('Last')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Node control Root' }).querySelector('.expansion-marker')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Node control First' }).querySelector('.expansion-marker')).toBeNull();
  expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!).nodes).toEqual(nodes);
});

it.each(['website', 'extension'])('toggles unchecked bars independently and promotes deleted cells in the %s', async mode => {
  const user = userEvent.setup();
  const nodes = [
    { id: 'unchecked', title: 'Unchecked', done: false, children: [{ id: 'leaf', title: 'Leaf', done: false, children: [] }] },
    { id: 'checked', title: 'Checked', done: true, children: [{ id: 'done', title: 'Done', done: true, children: [] }] },
  ];
  const onChange = vi.fn(), onSave = vi.fn();
  localStorage.setItem(STORAGE_KEY, serializeForest(nodes));
  render(<App document={mode === 'extension' ? { initialForest: nodes, onChange, onSave, onExport: vi.fn(), status: '', toolbar: null } : undefined} />);
  const marker = (title: string) => screen.getByRole('button', { name: `Node control ${title}` }).querySelector('.expansion-marker');
  expect(marker('Unchecked')).toBeNull(); expect(marker('Checked')).toBeTruthy();
  await openSettings(user);
  await user.click(screen.getByRole('button', { name: 'Unchecked branch bars' }));
  expect(marker('Unchecked')).toBeTruthy(); expect(marker('Checked')).toBeTruthy();
  await fold(user, 'Checked', false); expect(marker('Checked')).toBeTruthy();
  await openSettings(user);
  await user.click(screen.getByRole('button', { name: 'Unchecked branch bars' }));
  expect(marker('Unchecked')).toBeNull();
  await dragToAction(user, 'Unchecked', 'cell');
  expect(screen.getByRole('treeitem', { name: 'Leaf' }).getAttribute('aria-level')).toBe('1');
  expect(onSave).not.toHaveBeenCalled();
  if (mode === 'extension') {
    expect(onChange.mock.calls.at(-1)![0].map((n: {id: string}) => n.id)).toEqual(['leaf', 'checked']);
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!).nodes).toEqual(nodes);
  }
});

it.each(['website', 'extension'])('applies all four bar modes in the %s', async mode => {
  const user = userEvent.setup();
  const nodes = [false, true].map((done, i) => ({ id: `p${i}`, title: `Parent${i}`, done,
    children: [{ id: `l${i}`, title: `Leaf${i}`, done, children: [] }] }));
  localStorage.setItem(STORAGE_KEY, serializeForest(nodes));
  render(<App document={mode === 'extension' ? { initialForest: nodes, onChange: vi.fn(), onSave: vi.fn(), onExport: vi.fn(), status: '', toolbar: null } : undefined} />);
  const marker = (i: number) => screen.getByRole('button', { name: `Node control Parent${i}` }).querySelector('.expansion-marker');
  const toggleA = async () => { await openSettings(user); await user.click(screen.getByRole('button', { name: 'Unchecked branch bars' })); };
  const toggleB = async () => { await openSettings(user); await user.click(screen.getByRole('button', { name: 'Expanded branch bars' })); };
  await toggleA();
  for (const [a, b] of [[true, true], [true, false], [false, false], [false, true]]) {
    for (const expanded of [false, true]) {
      for (const i of [0, 1]) {
        await fold(user, `Parent${i}`, expanded);
        const expected = b ? a || i === 1 : a && !expanded;
        expect(!!marker(i)).toBe(expected);
        if (expected) expect(marker(i)!.classList.contains('instant-marker')).toBe(!b);
      }
    }
    if (a && b) await toggleB();
    else if (a) await toggleA();
    else if (!b) await toggleB();
  }
  expect(document.querySelector('[aria-label="Node control Leaf0"] .expansion-marker')).toBeNull();
});

it.each(['website', 'extension'])('edits, clears and undoes tool labels in the %s', async mode => {
  const user = userEvent.setup();
  const nodes = [{ id: 'task', title: 'Task', done: true, tool: 'ChatGPT', children: [] }];
  const onChange = vi.fn(), onSave = vi.fn();
  localStorage.setItem(STORAGE_KEY, serializeForest(nodes));
  render(<App document={mode === 'extension' ? { initialForest: nodes, onChange, onSave, onExport: vi.fn(), status: '', toolbar: null } : undefined} />);
  expect(document.querySelector('.node .tool-badge')?.textContent).toBe('ChatGPT');
  await navigate(user, 'Task', 't');
  expect(screen.queryByRole('textbox', { name: 'New tool' })).toBeNull();
  await user.click(screen.getByRole('button', { name: 'Create' }));
  const input = screen.getByRole('textbox', { name: 'New tool' });
  await user.click(screen.getByRole('checkbox', { name: 'ChatGPT' }));
  await user.type(input, '工具');
  await user.click(screen.getByRole('button', { name: 'Add' }));
  await user.click(screen.getByRole('button', { name: 'Apply' }));
  expect(document.querySelector('.node .tool-badge')?.textContent).toBe('工具');
  await user.click(screen.getByRole('button', { name: 'Undo' }));
  expect(document.querySelector('.node .tool-badge')?.textContent).toBe('ChatGPT');
  await navigate(user, 'Task', 't');
  await user.click(screen.getByRole('checkbox', { name: 'ChatGPT' }));
  await user.click(screen.getByRole('button', { name: 'Apply' }));
  expect(document.querySelector('.node .tool-badge')).toBeNull();
  expect(screen.getByDisplayValue('Task')).toBeTruthy();
  expect(onSave).not.toHaveBeenCalled();
  if (mode === 'extension') expect(onChange.mock.calls.at(-1)![0][0].tool).toBeUndefined();
  else expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!).nodes[0].tool).toBeUndefined();
});

it('assigns several tools and persists a manually ordered catalog separately from tasks', async () => {
  const user = userEvent.setup();
  localStorage.setItem(STORAGE_KEY, serializeForest([{ id: 'a', title: 'Task', done: false, tools: ['Imported', 'Notion'], children: [] }]));
  const view = render(<App />);
  await navigate(user, 'Task', 't');
  for (const name of ['Imported', 'Notion', 'VSCode', 'Obsidian', 'ChatGPT']) expect(screen.getByRole('checkbox', { name })).toBeTruthy();
  await user.click(screen.getByRole('checkbox', { name: 'VSCode' }));
  await user.click(screen.getByRole('button', { name: 'Create' }));
  await user.type(screen.getByRole('textbox', { name: 'New tool' }), 'Custom');
  await user.click(screen.getByRole('button', { name: 'Add' }));
  await user.click(screen.getByRole('button', { name: 'Apply' }));
  expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!).nodes[0].tools).toEqual(['Imported', 'Notion', 'VSCode', 'Custom']);
  await openSettings(user);
  await user.click(screen.getByText('Tool list'));
  await user.click(screen.getByRole('button', { name: 'Move tool Custom up' }));
  const order = screen.getAllByRole('button', { name: /^Edit tool / }).map(el => el.textContent);
  view.unmount(); render(<App />);
  await navigate(user, 'Task', 't');
  expect(screen.getAllByRole('checkbox').map(el => el.textContent!.slice(1))).toEqual(order);
  await user.click(screen.getByRole('button', { name: 'Cancel' }));
  expect(screen.queryByRole('button', { name: 'Tool' })).toBeNull();
});

it('opens a local tag chooser, reveals Create input on demand, and dismisses outside without applying', async () => {
  const user = userEvent.setup(); seed(); render(<App />);
  const trigger = screen.getByRole('treeitem', { name: 'Alpha' });
  await navigate(user, 'Alpha', 't');
  const panel = screen.getByRole('dialog', { name: 'Assign tools' });
  expect(panel.getAttribute('aria-modal')).toBeNull();
  expect(document.querySelector('.tool-editor-backdrop')).toBeNull();
  const option = within(panel).getByRole('checkbox', { name: 'Notion' });
  expect(option.classList.contains('tool-badge')).toBe(true);
  await user.click(option);
  expect(screen.queryByRole('textbox', { name: 'New tool' })).toBeNull();
  await user.click(within(panel).getByRole('button', { name: 'Create' }));
  expect(document.activeElement).toBe(screen.getByRole('textbox', { name: 'New tool' }));
  await user.keyboard('{Escape}');
  expect(document.activeElement).toBe(trigger);
  await navigate(user, 'Alpha', 't');
  await user.click(screen.getByRole('button', { name: /Add root task/ }));
  expect(screen.queryByRole('dialog', { name: 'Assign tools' })).toBeNull();
  expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!).nodes[0].tool).toBeUndefined();
});

it.each(['website', 'extension'])('indents with Ctrl+Right and outdents with Ctrl+Left only in navigation in the %s', async mode => {
  const user = userEvent.setup(); seed(); const onChange = vi.fn();
  render(<App document={mode === 'extension' ? { initialForest: fixture, onChange, onSave: vi.fn(), onExport: vi.fn(), status: '', toolbar: null } : undefined} />);
  const input = screen.getByDisplayValue('Beta');
  await user.click(input);
  await user.keyboard('{Control>}{ArrowRight}{/Control}');
  expect(screen.getByRole('treeitem', { name: 'Beta' }).getAttribute('aria-level')).toBe('1');
  await user.keyboard('{Escape}{Control>}{ArrowRight}{/Control}');
  expect(screen.getByRole('treeitem', { name: 'Beta' }).getAttribute('aria-level')).toBe('2');
  screen.getByRole('button', { name: 'Node control Beta' }).focus();
  await user.keyboard('{Control>}{ArrowLeft}{/Control}');
  expect(screen.getByRole('treeitem', { name: 'Beta' }).getAttribute('aria-level')).toBe('1');
  await user.click(screen.getByRole('button', { name: 'Undo' }));
  expect(screen.getByRole('treeitem', { name: 'Beta' }).getAttribute('aria-level')).toBe('2');
  const row = screen.getByRole('treeitem', { name: 'Beta' }); row.focus();
  fireEvent.keyDown(row, { key: 'ArrowLeft', ctrlKey: true, isComposing: true });
  expect(row.getAttribute('aria-level')).toBe('2');
});

it('edits the settings tool list through tag controls without changing task assignments', async () => {
  const user = userEvent.setup(); seed(); render(<App />); await openSettings(user);
  const tools = screen.getByText('Tool list');
  expect(tools.closest('details')?.open).toBe(false);
  await user.click(tools);
  expect(screen.queryByRole('textbox', { name: 'Tool name' })).toBeNull();
  expect(screen.getByRole('button', { name: 'Edit tool Notion' }).classList.contains('tool-badge')).toBe(true);
  await user.click(screen.getByRole('button', { name: 'Create' }));
  await user.type(screen.getByRole('textbox', { name: 'Tool name' }), 'Custom');
  await user.click(screen.getByRole('button', { name: 'Add' }));
  await user.click(screen.getByRole('button', { name: 'Edit tool Custom' }));
  const input = screen.getByRole('textbox', { name: 'Tool name' });
  await user.clear(input); await user.type(input, 'Renamed{Enter}');
  expect(screen.getByRole('button', { name: 'Edit tool Renamed' })).toBeTruthy();
  await user.click(screen.getByRole('button', { name: 'Remove tool Renamed' }));
  expect(screen.queryByRole('button', { name: 'Edit tool Renamed' })).toBeNull();
  await user.click(screen.getByRole('button', { name: 'Rank by frequency' }));
  expect(screen.getByRole('button', { name: 'Rank by frequency' }).getAttribute('aria-pressed')).toBe('true');
  expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!).nodes).toEqual(fixture);
});

it.each(['website', 'extension'])('defaults to the first unfinished leaf without changing completion or editing in the %s', async mode => {
  const nodes: Forest = [{ id: 'root', title: 'Root', done: true, children: [
    { id: 'done', title: 'Finished', done: true, children: [] },
    { id: 'branch', title: 'Branch', done: false, children: [{ id: 'first', title: 'First unfinished', done: false, children: [] }] },
    { id: 'later', title: 'Later', done: false, children: [] },
  ] }];
  localStorage.setItem(STORAGE_KEY, serializeForest(nodes));
  const onChange = vi.fn();
  render(<App document={mode === 'extension' ? { initialForest: nodes, onChange, onSave: vi.fn(), onExport: vi.fn(), status: '', toolbar: null } : undefined} />);
  expect(screen.getByRole('treeitem', { name: 'First unfinished' }).getAttribute('aria-selected')).toBe('true');
  expect(screen.getByRole('treeitem', { name: 'Root' }).getAttribute('aria-selected')).toBe('false');
  expect((screen.getByDisplayValue('First unfinished') as HTMLInputElement).readOnly).toBe(true);
  expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!).nodes).toEqual(nodes);
  expect(onChange).not.toHaveBeenCalled();
});

it('falls back to the first root when every leaf is complete and handles an empty tree', () => {
  localStorage.setItem(STORAGE_KEY, serializeForest([{ id: 'r', title: 'Root', done: false, children: [{ id: 'c', title: 'Done', done: true, children: [] }] }]));
  const view = render(<App />);
  expect(screen.getByRole('treeitem', { name: 'Root' }).getAttribute('aria-selected')).toBe('true');
  view.unmount(); localStorage.clear(); render(<App />);
  expect(screen.queryByRole('treeitem')).toBeNull();
});

it('selects the first unfinished leaf after import and restores the previous selection with undo', async () => {
  const user = userEvent.setup(); seed(); render(<App />);
  await openSettings(user);
  const incoming: Forest = [{ id: 'r', title: 'Imported root', done: false, children: [{ id: 'l', title: 'Imported leaf', done: false, children: [] }] }];
  const file = new File([serializeForest(incoming)], 'tasks.json', { type: 'application/json' });
  Object.defineProperty(file, 'text', { value: async () => serializeForest(incoming) });
  await user.upload(screen.getByLabelText('JSON backup'), file);
  await user.click(await screen.findByRole('button', { name: 'Replace tree' }));
  expect(screen.getByRole('treeitem', { name: 'Imported leaf' }).getAttribute('aria-selected')).toBe('true');
  await user.click(screen.getByRole('button', { name: 'Undo' }));
  expect(screen.getByRole('treeitem', { name: 'Beta' }).getAttribute('aria-selected')).toBe('true');
});

it.each([false, true])('archives a leaf project without changing completion (checked=%s)', async done => {
  const user = userEvent.setup();
  const project = { ...fixture[1], done, metadata: { queueDate: '2027-01-01' } };
  localStorage.setItem(STORAGE_KEY, serializeForest([project]));
  const view = render(<App />);
  await dragToAction(user, 'Beta', 'archive');
  expect(screen.queryByDisplayValue('Beta')).toBeNull();
  expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!).nodes[0]).toEqual({
    ...project, metadata: { ...project.metadata, archived: true },
  });
  view.unmount();
  render(<App />);
  expect(screen.queryByDisplayValue('Beta')).toBeNull();
  await openSettings(user);
  await user.selectOptions(screen.getByRole('combobox', { name: 'Finished projects' }), 'show');
  await user.click(screen.getByRole('button', { name: 'Close settings' }));
  expect(screen.getByText('Archived')).toBeTruthy();
  await user.click(screen.getByRole('button', { name: 'Goals' }));
  expect(document.querySelector('.goal-project')).toBeNull();
  await user.click(screen.getByRole('button', { name: 'Task tree' }));
  await navigate(user, 'Beta', 'h');
  expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!).nodes).toEqual([project]);
});

it('archives a finished project, restores it from Show all and preserves its links and tools', async () => {
  const user = userEvent.setup();
  const project = { ...fixture[0], done: true, metadata: { note: 'keep' }, tool: 'VSCode' };
  localStorage.setItem(STORAGE_KEY, serializeForest([project,fixture[1]]));
  const goals = [{ id:'g', title:'Goal', level:1, parents:[], projects:[JSON.stringify(['main','a'])] }];
  localStorage.setItem('branchfold.goals.v1', JSON.stringify(goals));
  const view = render(<App />);
  await dragToAction(user, 'Alpha', 'archive', true);
  expect(screen.getByDisplayValue('Alpha')).toBeTruthy();
  await dragToAction(user, 'Alpha', 'archive');
  expect(screen.queryByDisplayValue('Alpha')).toBeNull();
  expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!).nodes[0]).toEqual({ ...project, metadata: { note:'keep', archived:true } });
  await user.click(screen.getByRole('button', { name:'Undo' }));
  expect(screen.getByDisplayValue('Alpha')).toBeTruthy();
  await user.click(screen.getByRole('button', { name:'Redo' }));
  expect(screen.queryByDisplayValue('Alpha')).toBeNull();
  await openSettings(user);
  await user.selectOptions(screen.getByRole('combobox', { name:'Finished projects' }), 'show');
  view.unmount(); render(<App />);
  expect(screen.getByText('Archived')).toBeTruthy();
  await user.click(screen.getByRole('button', { name:'Goals' }));
  expect(screen.queryByText('Alpha')).toBeNull();
  expect(screen.queryByText('Clear missing project links')).toBeNull();
  expect(screen.getByText('Beta')).toBeTruthy();
  await user.click(screen.getByRole('button', { name:'Task tree' }));
  await dragToAction(user, 'Alpha', 'archive');
  expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!).nodes[0]).toEqual(project);
  await user.click(screen.getByRole('button', { name:'Goals' }));
  expect(screen.getByText('Alpha')).toBeTruthy();
  expect(document.querySelectorAll('.goal-connections path')).toHaveLength(1);
});

it('keeps manual subtask hiding independent of project visibility even in focus and on reload', async () => {
  const user = userEvent.setup();
  const nodes = [{ ...fixture[0], children:[...fixture[0].children, { ...fixture[1], id:'other', title:'Other', done:true }] },
    { ...fixture[1], done:true }];
  localStorage.setItem(STORAGE_KEY,serializeForest(nodes));
  const view = render(<App />);
  await navigate(user,'Alpha','h');
  expect(localStorage.getItem(STORAGE_KEY)).toBe(serializeForest(nodes));
  await navigate(user,'Child','f');
  await dragToAction(user,'Child','hide');
  expect(screen.queryByDisplayValue('Child')).toBeNull();
  expect(screen.getByDisplayValue('Other')).toBeTruthy();
  expect(screen.queryByRole('navigation', {name:'Subtree navigation'})).toBeNull();
  await openSettings(user);
  await user.selectOptions(screen.getByRole('combobox',{name:'Finished subtasks'}),'hide');
  expect(screen.queryByDisplayValue('Other')).toBeNull();
  expect(screen.getByDisplayValue('Beta')).toBeTruthy();
  await user.selectOptions(screen.getByRole('combobox',{name:'Finished projects'}),'hide');
  expect(screen.queryByDisplayValue('Beta')).toBeNull();
  await user.selectOptions(screen.getByRole('combobox',{name:'Finished subtasks'}),'show');
  view.unmount(); render(<App />);
  expect(screen.getByText('Hidden')).toBeTruthy();
  expect(screen.queryByDisplayValue('Beta')).toBeNull();
  await dragToAction(user, 'Child','hide');
  expect(screen.queryByText('Hidden')).toBeNull();
  expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!).nodes).toEqual(nodes);
});

it('hides a checked item only on release and clears marks on reopening', async () => {
  const user = userEvent.setup();
  const nodes = [{ ...fixture[1], done:true, metadata:{ archived:true, queueDate:'2027-01-01' } }];
  localStorage.setItem(STORAGE_KEY,serializeForest(nodes));
  render(<App />);
  expect(screen.getByText(/All projects are hidden/)).toBeTruthy();
  await openSettings(user);
  await user.selectOptions(screen.getByRole('combobox',{name:'Finished projects'}),'show');
  await navigate(user,'Beta',' ');
  expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!).nodes[0].metadata).toEqual({queueDate:'2027-01-01'});
  await openSettings(user);
  await user.selectOptions(screen.getByRole('combobox',{name:'Finished projects'}),'hide');
  await user.click(screen.getByRole('button',{name:'Close settings'}));
  const handle = screen.getByRole('button',{ name:'Node control Beta' });
  await user.pointer({target:handle,keys:'[MouseLeft>]'});
  await waitFor(() => expect(handle.getAttribute('aria-pressed')).toBe('true'));
  expect(screen.getByDisplayValue('Beta')).toBeTruthy();
  await user.pointer({keys:'[/MouseLeft]'});
  expect(screen.queryByDisplayValue('Beta')).toBeNull();
  expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!).nodes[0].done).toBe(true);
});
