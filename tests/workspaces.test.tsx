// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import Workspace from '../web/Workspace';
import App from '../web/App';
import { STORAGE_KEY, WORKSPACES_KEY, loadWorkspaces, workspaceKey } from '../web/storage';
import { CATALOG_KEY } from '../web/toolCatalog';
import { serializeForest } from '../web/tree';

const original = serializeForest([
  { id: 'a', title: 'Paper', tool: 'Zotero', done: false, children: [] },
  { id: 'b', title: 'Meeting', done: false, children: [] },
]);
beforeEach(() => { localStorage.clear(); localStorage.setItem(STORAGE_KEY, original); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const toggle = () => button(/^Workspace /);
const nameField = () => screen.getByRole('textbox', { name: 'Workspace name' });
const titles = () => screen.queryAllByLabelText('Task title').map(node => (node as HTMLInputElement).value);

async function create(user: ReturnType<typeof userEvent.setup>, name: string) {
  await user.click(button('+ New workspace'));
  await user.type(nameField(), name);
  await user.click(button('Create workspace'));
}
async function switchTo(user: ReturnType<typeof userEvent.setup>, name: string) {
  await user.click(button('Switch to ' + name));
}

it('keeps legacy data in place and remembers the active tree, names, tools and appearance', async () => {
  const user = userEvent.setup();
  const view = render(<Workspace />);
  expect(titles()).toEqual(['Paper', 'Meeting']);
  expect(localStorage.getItem(WORKSPACES_KEY)).toBeNull();
  await user.dblClick(toggle());
  await user.clear(nameField());
  await user.keyboard('Research{Enter}');
  await user.click(button('Settings'));
  await user.click(screen.getByLabelText('Dark mode'));
  await user.click(button('Leaf drawings'));
  await user.click(button('Close settings'));
  await create(user, ' Courses ');
  expect(document.querySelector('.leaf-drawings')).toBeTruthy();
  expect(titles()).toEqual([]);
  expect(document.documentElement.dataset.theme).toBe('dark');
  const courses = loadWorkspaces(localStorage).active;
  expect(localStorage.getItem(workspaceKey(CATALOG_KEY, courses))).not.toContain('Zotero');
  await user.click(button('+ Add root task'));
  await user.keyboard('Lecture{Escape}');
  await create(user, 'Chores');
  await user.click(button('+ Add root task'));
  await user.keyboard('Laundry');
  expect(localStorage.getItem(STORAGE_KEY)).toBe(original);
  await switchTo(user, 'Research');
  expect(document.querySelector('.leaf-drawings')).toBeNull();
  await switchTo(user, 'Courses');
  view.unmount();
  render(<Workspace />);
  expect(button('Workspace Courses')).toBeTruthy();
  expect(titles()).toEqual(['Lecture']);
  await switchTo(user, 'Chores');
  expect(titles()).toEqual(['Laundry']);
  await switchTo(user, 'Research');
  expect(titles()).toEqual(['Paper', 'Meeting']);
  expect(localStorage.getItem(CATALOG_KEY)).toContain('Zotero');
});

it('restores workspace-local view and undo stacks, cancels pending cuts and treats cross-space paste as a copy', async () => {
  const user = userEvent.setup();
  render(<App />);
  await user.click(screen.getByRole('treeitem', { name: 'Paper' }));
  await user.keyboard('f');
  await user.keyboard('c');
  await user.keyboard('Write{Escape}');
  const source = screen.getByRole('treeitem', { name: 'Write' });
  const values = new Map<string, string>();
  const clipboardData = { setData: (type: string, data: string) => values.set(type, data), getData: (type: string) => values.get(type) ?? '' };
  fireEvent.cut(source, { clipboardData });
  expect(source.classList.contains('pre-cut')).toBe(true);
  await create(user, 'Courses');
  expect((button('Undo') as HTMLButtonElement).disabled).toBe(true);
  fireEvent.paste(button('+ Add root task'), { clipboardData });
  expect(titles()).toEqual(['Write']);
  await user.click(button('Undo'));
  expect(titles()).toEqual([]);
  await switchTo(user, 'Main');
  expect(titles()).toEqual(['Paper', 'Write']);
  expect(document.querySelector('.pre-cut')).toBeNull();
  expect(screen.getByRole('treeitem', { name: 'Write' }).getAttribute('aria-selected')).toBe('true');
  await user.click(button('Undo'));
  expect(titles()).toEqual(['Paper', '']);
  await switchTo(user, 'Courses');
  await user.click(button('Redo'));
  expect(titles()).toEqual(['Write']);
});

it('isolates import, export and deletion, including cancellation and protection of the last workspace', async () => {
  const user = userEvent.setup();
  render(<App />);
  await create(user, 'Courses');
  const id = loadWorkspaces(localStorage).active;
  const file = new File(['- [ ] Lecture'], 'plan.md');
  file.arrayBuffer = async () => new TextEncoder().encode('- [ ] Lecture').buffer;
  await user.upload(screen.getByLabelText('Markdown import'), file);
  await user.click(await screen.findByText('Import tree'));
  const download = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  const url = vi.fn((_content: Blob) => 'blob:test');
  vi.stubGlobal('URL', { createObjectURL: url, revokeObjectURL: vi.fn() });
  await user.click(button('Settings'));
  await user.click(button('Export Markdown'));
  const reader = new FileReader();
  const content = new Promise(resolve => { reader.onload = () => resolve(reader.result); });
  reader.readAsText(url.mock.calls[0][0]);
  expect(await content).toBe('- [ ] Lecture\n');
  expect((download.mock.instances[0] as HTMLAnchorElement).download).toBe('branchfold-Courses.md');
  await user.click(button('Close settings'));
  fireEvent.keyDown(toggle(), { key: 'Delete' });
  await user.click(button('Cancel'));
  expect(titles()).toEqual(['Lecture']);
  fireEvent.keyDown(toggle(), { key: 'Delete' });
  await user.click(button('Delete permanently'));
  expect(titles()).toEqual(['Paper', 'Meeting']);
  expect(localStorage.getItem(STORAGE_KEY)).toBe(original);
  expect(localStorage.getItem(workspaceKey(STORAGE_KEY, id))).toBeNull();
  expect(localStorage.getItem(workspaceKey(CATALOG_KEY, id))).toBeNull();
  expect(screen.queryByText('Delete workspace')).toBeNull();
});

it('rejects empty or duplicate names and supports Escape and Chinese mode', async () => {
  const user = userEvent.setup();
  render(<App />);
  await user.click(button('+ New workspace'));
  await user.type(nameField(), '  ');
  expect((button('Create workspace') as HTMLButtonElement).disabled).toBe(true);
  await user.keyboard('mAIN{Enter}');
  expect(screen.getByRole('alert').textContent).toContain('already exists');
  fireEvent.keyDown(nameField(), { key: 'Escape', isComposing: true });
  expect(nameField()).toBeTruthy();
  await user.keyboard('{Escape}');
  expect(document.activeElement).toBe(toggle());
  await user.click(button('Settings'));
  await user.click(screen.getByLabelText('Chinese mode'));
  await user.click(button('关闭设置'));
  await user.click(button('工作区 Main'));
  await user.click(button('+ 新建工作区'));
  await user.type(screen.getByLabelText('工作区名称'), '研究{Enter}');
  expect(button('工作区 研究')).toBeTruthy();
});

it('keeps unsaved edits visible on storage failure and refuses stale workspace changes', async () => {
  const user = userEvent.setup();
  render(<App />);
  await create(user, 'Courses');
  const stored = localStorage.getItem(WORKSPACES_KEY)!;
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('quota'); });
  await switchTo(user, 'Main');
  expect(screen.getByRole('alert').textContent).toContain('could not be saved');
  await user.keyboard('{Escape}');
  await user.click(button('+ Add root task'));
  await user.keyboard('Keep');
  vi.restoreAllMocks();
  await switchTo(user, 'Main');
  expect(titles()).toEqual(['Keep']);
  expect(localStorage.getItem(WORKSPACES_KEY)).toBe(stored);
  await user.keyboard('{Escape}');
  await user.click(screen.getByDisplayValue('Keep'));
  await user.keyboard('!');
  localStorage.setItem(WORKSPACES_KEY, stored.replace('Courses', 'Changed elsewhere'));
  await switchTo(user, 'Main');
  expect(titles()).toEqual(['Keep!']);
  expect(localStorage.getItem(WORKSPACES_KEY)).toContain('Changed elsewhere');
});

it('protects unreadable trees and workspace lists and keeps VS Code file-backed', async () => {
  const user = userEvent.setup();
  const view = render(<App />);
  await create(user, 'Courses');
  localStorage.setItem(STORAGE_KEY, 'broken');
  await switchTo(user, 'Main');
  expect(screen.getByRole('alert').textContent).toContain('could not be opened');
  await switchTo(user, 'Courses');
  expect(button('+ Add root task')).toBeTruthy();
  expect(localStorage.getItem(STORAGE_KEY)).toBe('broken');
  view.unmount();
  localStorage.setItem(WORKSPACES_KEY, 'broken');
  const invalid = render(<App />);
  expect(screen.getByRole('alert').textContent).toContain('workspace list');
  expect(localStorage.getItem(WORKSPACES_KEY)).toBe('broken');
  invalid.unmount();
  render(<App document={{ initialForest: [], onChange: vi.fn(), onExport: vi.fn(), onSave: vi.fn(), status: '', toolbar: null }} />);
  expect(screen.queryByRole('button', { name: /^Workspace / })).toBeNull();
  expect(button('+ Add root task')).toBeTruthy();
});

const nested = serializeForest([
  { id: 'a', title: 'Paper', tool: 'Zotero', done: false, children: [
    { id: 'b', title: 'Draft', done: true, metadata: { note: 'Keep' }, children: [] },
  ] },
  { id: 'c', title: 'Meeting', done: false, children: [] },
  { id: 'd', title: 'Read', done: false, children: [] },
]);
const otherKey = workspaceKey(STORAGE_KEY, 'other');
function setupMove() {
  localStorage.setItem(STORAGE_KEY, nested);
  localStorage.setItem(WORKSPACES_KEY, JSON.stringify({ active: 'main', spaces: [
    { id: 'main', name: 'Main' }, { id: 'other', name: 'Courses' },
  ] }));
  render(<App />);
  return userEvent.setup();
}
async function sendPaper(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('treeitem', { name: 'Paper' }));
  await user.keyboard('m{Shift>}{Enter}{/Shift}');
}

function dragTo(destination: string, cancel = false) {
  vi.stubGlobal('PointerEvent', MouseEvent);
  const handle = button('Node control Paper');
  handle.setPointerCapture = () => {};
  handle.hasPointerCapture = () => false;
  document.elementFromPoint = () => document.querySelector(`[data-space-id="${destination}"]`);
  fireEvent.pointerDown(handle, { pointerId: 1, isPrimary: true, clientX: 50, clientY: 400, button: 0 });
  fireEvent.pointerMove(handle, { pointerId: 1, isPrimary: true, clientX: 50, clientY: 270, button: 0 });
  fireEvent.pointerMove(handle, { pointerId: 1, isPrimary: true, clientX: 60, clientY: 270, button: 0 });
  if (cancel) fireEvent.keyDown(handle, { key: 'Escape' });
  fireEvent.pointerUp(handle, { pointerId: 1, isPrimary: true, clientX: 60, clientY: 270, button: 0 });
}

it('moves a focused tree after existing roots, resolves ID collisions and undoes from either workspace', async () => {
  localStorage.setItem(otherKey, original);
  const user = setupMove();
  await user.click(screen.getByRole('treeitem', { name: 'Paper' }));
  await user.keyboard('f');
  await sendPaper(user);
  expect(titles()).toEqual(['Meeting', 'Read']);
  const moved = JSON.parse(localStorage.getItem(otherKey)!).nodes;
  expect(moved.slice(0, 2)).toEqual(JSON.parse(original).nodes);
  expect(moved[2].id).not.toBe('a');
  expect(moved[2].tool).toBe('Zotero');
  expect(moved[2].children[0]).toMatchObject({ title: 'Draft', done: true, metadata: { note: 'Keep' } });
  expect(moved[2].children[0].id).not.toBe('b');
  await user.click(button('Open'));
  expect(titles()).toEqual(['Paper', 'Meeting', 'Paper']);
  expect(screen.getByRole('treeitem', { selected: true }).getAttribute('aria-expanded')).toBe('false');
  expect(screen.getByRole('treeitem', { selected: true }).getAttribute('data-row-id')).toBe(moved[2].id);
  await user.click(button('Undo'));
  expect(localStorage.getItem(otherKey)).toBe(original);
  expect(localStorage.getItem(STORAGE_KEY)).toBe(nested);
  await user.click(button('Switch to Main'));
  expect(titles()).toEqual(['Paper', 'Draft']);
  await user.click(button('Redo'));
  expect(titles()).toEqual(['Meeting', 'Read']);
  await user.click(button('Undo'));
  expect(localStorage.getItem(otherKey)).toBe(original);
  expect(localStorage.getItem(STORAGE_KEY)).toBe(nested);
});

it('moves a selection in document order once per subtree and protects newer edits', async () => {
  const user = setupMove();
  const row = (name: string) => screen.getByRole('treeitem', { name });
  fireEvent.click(row('Read'));
  fireEvent.click(row('Paper'), { ctrlKey: true });
  fireEvent.click(row('Draft'), { ctrlKey: true });
  dragTo('other');
  expect(titles()).toEqual(['Meeting']);
  await user.click(button('Undo move'));
  expect(titles()).toEqual(['Paper', 'Draft', 'Meeting', 'Read']);
  await user.click(button('Redo'));
  await user.click(button('Switch to Courses'));
  expect(titles()).toEqual(['Paper', 'Draft', 'Read']);
  await user.click(screen.getByDisplayValue('Draft'));
  await user.keyboard(' changed{Escape}');
  await user.click(button('Switch to Main'));
  await user.click(button('Undo'));
  expect(screen.getByRole('alert').textContent).toContain('newer changes');
  expect(titles()).toEqual(['Meeting']);
  expect(localStorage.getItem(otherKey)).toContain('Draft changed');
  await user.click(button('Switch to Courses'));
  await user.click(button('Undo'));
  await user.click(button('Undo'));
  expect(titles()).toEqual([]);
  expect(localStorage.getItem(STORAGE_KEY)).toBe(nested);
});

it('leaves both trees intact if either save fails or the destination cannot be read', async () => {
  localStorage.setItem(otherKey, original);
  const user = setupMove();
  const write = Storage.prototype.setItem;
  for (const failingKey of [otherKey, STORAGE_KEY]) {
    const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function(this: Storage, key, value) {
      if (key === failingKey) throw new Error('quota');
      write.call(this, key, value);
    });
    await sendPaper(user);
    expect(screen.getByRole('alert').textContent).toContain('Could not move');
    expect(localStorage.getItem(STORAGE_KEY)).toBe(nested);
    expect(localStorage.getItem(otherKey)).toBe(original);
    spy.mockRestore();
  }
  localStorage.setItem(otherKey, 'broken');
  await sendPaper(user);
  expect(localStorage.getItem(otherKey)).toBe('broken');
  expect(localStorage.getItem(STORAGE_KEY)).toBe(nested);
  expect((button('Undo') as HTMLButtonElement).disabled).toBe(true);
});

it('drops onto + to create a uniquely named workspace without a form, and cancels safely', async () => {
  const user = userEvent.setup();
  localStorage.setItem(STORAGE_KEY, nested);
  localStorage.setItem(WORKSPACES_KEY, JSON.stringify({ active: 'main', spaces: [{ id: 'main', name: 'Paper' }] }));
  render(<App />);
  dragTo('new', true);
  expect(loadWorkspaces(localStorage).spaces).toHaveLength(1);
  expect(localStorage.getItem(STORAGE_KEY)).toBe(nested);
  dragTo('new');
  expect(loadWorkspaces(localStorage).spaces.map(space => space.name)).toEqual(['Paper', 'Paper (2)']);
  expect(titles()).toEqual(['Meeting', 'Read']);
  await user.click(button('Open'));
  expect(titles()).toEqual(['Paper', 'Draft']);
  await user.click(button('Undo'));
  expect(titles()).toEqual([]);
  expect(localStorage.getItem(STORAGE_KEY)).toBe(nested);
});

it('keeps a same-workspace drop inert and rolls back creating a workspace when the move fails', () => {
  setupMove();
  dragTo('main');
  expect(localStorage.getItem(STORAGE_KEY)).toBe(nested);
  const write = Storage.prototype.setItem;
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function(this: Storage, key, value) {
    if (key === STORAGE_KEY) throw new Error('quota');
    write.call(this, key, value);
  });
  dragTo('new');
  expect(screen.getByRole('alert').textContent).toContain('Could not move');
  expect(loadWorkspaces(localStorage).spaces).toHaveLength(2);
  expect(localStorage.getItem(STORAGE_KEY)).toBe(nested);
});

it('unfolds just the first visible project on each workspace entry and keeps selection on screen', async () => {
  const user = userEvent.setup();
  const project = (id: string) => ({ id, title:id, done:false, children:[{ id:id+'1', title:id+'1', done:false, children:[] }] });
  localStorage.setItem(STORAGE_KEY, serializeForest([
    { ...project('Old'), done:true, metadata:{archived:true} },project('A'),project('B')
  ]));
  render(<App />);
  expect(titles()).toEqual(['A','A1','B']);
  await user.click(screen.getByRole('treeitem', { name: 'A' }));
  await user.keyboard('{ArrowLeft}{ArrowDown}{ArrowRight}');
  expect(titles()).toEqual(['A','B','B1']);
  await user.click(screen.getByRole('treeitem',{ name:'B1' }));
  await create(user,'Courses');
  await switchTo(user,'Main');
  expect(titles()).toEqual(['A','A1','B']);
  expect(screen.getByRole('treeitem',{selected:true}).getAttribute('aria-label')).toBe('B');
});
