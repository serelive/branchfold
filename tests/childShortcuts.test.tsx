// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import App from '../web/App';
import { importMarkdown, exportMarkdown } from '../web/markdown';
import { parseForest, serializeForest } from '../web/tree';
afterEach(() => { cleanup(); localStorage.clear(); });

function newTitle() {
  return within(screen.getByRole('treeitem', { name: 'untitled task' })).getByRole('textbox');
}

for (const host of [false, true]) {
  function setup() {
    const tree = importMarkdown('- [ ] Parent\n  - [ ] Existing A\n  - [ ] Existing B\n- [ ] Next\n');
    localStorage.setItem('branchfold.tree.v1', serializeForest(tree));
    const onChange = vi.fn();
    render(<App document={host ? { initialForest: tree, onChange, onExport: vi.fn(), onSave: vi.fn(), status: '', toolbar: null } : undefined} />);
    const row = screen.getByRole('treeitem', { name: 'Parent' });
    const snapshot = () => exportMarkdown(host ? onChange.mock.calls.at(-1)?.[0] ?? tree : parseForest(localStorage.getItem('branchfold.tree.v1')!));
    return { row, input: within(row).getByRole('textbox'), snapshot };
  }

  for (const last of [false, true]) {
    it(`creates the ${last ? 'last' : 'first'} child in navigation, host=${host}`, () => {
      const { row, snapshot } = setup();
      const before = snapshot();
      fireEvent.click(row);
      fireEvent.keyDown(row, { key: 'c', altKey: last });
      expect(screen.getAllByRole('treeitem')[last ? 3 : 1]).toBe(newTitle().closest('[role=treeitem]'));
      expect(document.activeElement).toBe(newTitle());
      expect((document.activeElement as HTMLInputElement).readOnly).toBe(false);
      fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
      expect(snapshot()).toBe(before);
    });
  }

  it(`inserts immediately below an expanded task and ignores modified Enter, host=${host}`, () => {
    const { input, snapshot } = setup();
    const before = snapshot();
    fireEvent.click(input);
    for (const altKey of [false, true]) {
      fireEvent.keyDown(input, { key: 'Enter', ctrlKey: true, altKey });
      expect(snapshot()).toBe(before);
      expect(document.activeElement).toBe(input);
    }
    fireEvent.keyDown(input, { key: 'Enter' });
    const title = newTitle();
    expect(document.activeElement).toBe(title);
    fireEvent.change(title, { target: { value: 'First' } });
    expect(snapshot()).toBe(before.replace('  - [ ] Existing A', '  - [ ] First\n  - [ ] Existing A'));
  });

  it(`outdents the new line after the last child with Shift+Tab, host=${host}`, () => {
    const { snapshot } = setup();
    const before = snapshot();
    const last = screen.getByDisplayValue('Existing B');
    fireEvent.click(last);
    fireEvent.keyDown(last, { key: 'Enter' });
    const title = newTitle();
    expect(title.closest('[role=treeitem]')?.getAttribute('aria-level')).toBe('2');
    fireEvent.keyDown(title, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(newTitle());
    fireEvent.change(document.activeElement!, { target: { value: 'Sibling' } });
    expect(snapshot()).toBe(before.replace('- [ ] Next', '- [ ] Sibling\n- [ ] Next'));
  });

  it(`inserts beside a folded task without opening it, host=${host}`, () => {
    const { row, input, snapshot } = setup();
    const before = snapshot();
    fireEvent.keyDown(row, { key: 'ArrowLeft' });
    fireEvent.click(input);
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(row.getAttribute('aria-expanded')).toBe('false');
    fireEvent.change(newTitle(), { target: { value: 'Sibling' } });
    expect(snapshot()).toBe(before.replace('- [ ] Next', '- [ ] Sibling\n- [ ] Next'));
  });
}
it('ignores composition-confirming Enter and opens folded parents for navigation creation', () => {
  localStorage.setItem('branchfold.tree.v1', serializeForest(importMarkdown('- [ ] Parent\n  - [ ] Child\n')));
  render(<App />);
  const row = screen.getByRole('treeitem', { name: 'Parent' });
  const input = within(row).getByRole('textbox');
  fireEvent.click(input);
  fireEvent.compositionStart(input);
  fireEvent.keyDown(input, { key: 'Enter', isComposing: true });
  expect(screen.getAllByRole('treeitem')).toHaveLength(2);
  fireEvent.compositionEnd(input);
  fireEvent.keyDown(input, { key: 'Escape' });
  fireEvent.keyDown(row, { key: 'ArrowLeft' });
  expect(screen.getAllByRole('treeitem')).toHaveLength(1);
  fireEvent.keyDown(row, { key: 'c' });
  expect(screen.getAllByRole('treeitem')).toHaveLength(3);
  expect(screen.queryByRole('button', { name: 'Deadline' })).toBeNull();
});
it('ignores legacy deadline values while preserving tool and other metadata', () => {
  for (const deadline of ['2026-11-30', 'invalid', null, { anything: true }]) {
    const tree = importMarkdown(`- [ ] Task <!--branchfold:${JSON.stringify({ tool: 'VSCode', deadline, extra: 1 })}-->\n`);
    expect(tree[0]).toMatchObject({ title: 'Task', tool: 'VSCode', metadata: { extra: 1 } });
    expect(exportMarkdown(tree)).not.toContain('deadline');
    const oldBackup = JSON.stringify({ version: 1, nodes: [{ ...tree[0], deadline }] });
    expect(parseForest(oldBackup)[0]).not.toHaveProperty('deadline');
  }
  expect(exportMarkdown(importMarkdown('- [ ] Task <!--branchfold:{"deadline":"bad"}-->\n'))).toBe('- [ ] Task\n');
});
