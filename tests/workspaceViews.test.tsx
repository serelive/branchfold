// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from '../web/App';
import { localDay } from '../web/queue';
import { loadForest, saveForest, WORKSPACES_KEY } from '../web/storage';
import { moveRelative, type TaskNode } from '../web/tree';
import { workspaceView } from '../web/workspaceViews';

const button = (name: string) => screen.getByRole('button', { name });
const roots = () => Array.from(document.querySelectorAll('.node[aria-level="1"]'), n => n.getAttribute('aria-label'));
const rows = (name: string) => screen.getAllByRole('treeitem', { name });
const task = (id: string, ...children: TaskNode[]): TaskNode => ({ id, title: id, done: false, children });
const due = (id: string, ...children: TaskNode[]) => ({
  ...task(id, ...children), metadata: { deadlineDate: localDay(), other: 123 },
});
function setup() {
  localStorage.setItem(WORKSPACES_KEY, JSON.stringify({ active: 'main', spaces: [
    { id: 'main', name: 'Research' }, { id: 'other', name: 'Courses' },
  ] }));
  saveForest(localStorage, [task('Project', due('Draft', due('Review', task('Notes')), task('Submit'))), task('Empty')]);
  saveForest(localStorage, [{ ...due('Project'), title: 'Homework' }], 'other');
  render(<App />);
  return userEvent.setup();
}
afterEach(() => { cleanup(); localStorage.clear(); vi.restoreAllMocks(); });

it('orders deadline roots across workspaces by date and queue rank without sorting their children', () => {
  const early = { ...task('Early'), metadata: { deadlineDate: '2026-12-31', deadlineOrder: 2 } };
  const later = { ...task('Later', task('Undated'), early), metadata: { deadlineDate: '2027-01-01' } };
  const first = { ...task('First'), metadata: { deadlineDate: '2026-12-31', deadlineOrder: 1 } };
  const sources = [{ id: 'main', forest: [later] }, { id: 'other', forest: [first] }];
  const view = workspaceView(sources, 'deadlines');
  const sorted = view.project(view.forest);
  expect(sorted.map(node => node.title)).toEqual(['First', 'Early', 'Later']);
  expect(sorted[2].children.map(node => node.title)).toEqual(['Undated', 'Early']);
  expect(view.forest).toEqual([later, first]);
});

it('hides finished roots and children only in Deadlines, preserving dates and undo', async () => {
  const project = due('Paper', { ...task('Done'), done: true }, due('Draft'));
  saveForest(localStorage, [project, { ...due('Submitted', due('Reopened')), done: true }]);
  render(<App />);
  const user = userEvent.setup();
  await user.selectOptions(screen.getByRole('combobox', { name: 'Choose view' }), 'deadlines');
  expect(roots()).toEqual(['Paper', 'Draft', 'Reopened']);
  expect(screen.queryByRole('treeitem', { name: 'Done' })).toBeNull();
  expect(rows('Draft')).toHaveLength(2);
  await user.click(rows('Draft')[0]);
  await user.keyboard(' ');
  expect(screen.queryByRole('treeitem', { name: 'Draft' })).toBeNull();
  expect(loadForest(localStorage)[0].children[1]).toEqual({ ...due('Draft'), done: true });
  await user.click(button('Undo'));
  expect(rows('Draft')).toHaveLength(2);
  await user.click(button('Redo'));
  expect(roots()).toEqual(['Paper', 'Reopened']);
  await user.click(button('All workspace view'));
  expect(rows('Draft')[0].classList.contains('done')).toBe(true);
});

it('skips completed siblings when indenting in the Deadlines tree', async () => {
  saveForest(localStorage, [due('Paper', task('Plan'), { ...task('Done'), done: true }, task('Notes'))]);
  render(<App />);
  const user = userEvent.setup();
  await user.selectOptions(screen.getByRole('combobox', { name: 'Choose view' }), 'deadlines');
  await user.click(rows('Notes')[0]);
  await user.keyboard('{Control>}{ArrowRight}{/Control}');
  expect(loadForest(localStorage)[0].children).toEqual([task('Plan', task('Notes')), { ...task('Done'), done: true }]);
});

it('projects roots in workspace order and saves edits against the correct copy of an imported ID', async () => {
  const user = setup();
  const original = { ...localStorage };
  await user.click(button('All workspace view'));
  expect(roots()).toEqual(['Project', 'Empty', 'Homework']);
  expect(screen.queryByText('+ Add root task')).toBeNull();
  expect(document.querySelector('[data-space-id]')).toBeNull();
  await user.selectOptions(screen.getByRole('combobox', { name: 'Choose view' }), 'deadlines');
  expect(roots()).toEqual(['Draft', 'Review', 'Homework']);
  expect(rows('Review')).toHaveLength(2);
  expect({ ...localStorage }).toEqual(original);
  await user.click(rows('Homework')[0]);
  await user.keyboard('{Enter}{End} due{Escape}');
  expect(loadForest(localStorage, 'other')).toEqual([{ ...due('Project'), title: 'Homework due' }]);
  expect(loadForest(localStorage)[0].title).toBe('Project');
  await user.click(button('Undo'));
  expect(roots()).toEqual(['Draft', 'Review', 'Homework']);
  await user.click(button('Redo'));
  await user.click(button('Switch to Courses'));
  expect(roots()).toEqual(['Homework due']);
  await user.click(button('Undo'));
  expect(roots()).toEqual(['Homework']);
});

it('keeps folds and focus independent while editing one underlying dated subtree', async () => {
  const user = setup();
  await user.selectOptions(screen.getByRole('combobox', { name: 'Choose view' }), 'deadlines');
  expect(rows('Notes')).toHaveLength(1);
  await user.click(rows('Review')[1]);
  await user.keyboard('{ArrowRight}');
  expect(rows('Notes')).toHaveLength(2);
  await user.keyboard('{Enter}{End}!{Escape}');
  expect(rows('Review!')).toHaveLength(2);
  expect(document.activeElement).toBe(rows('Review!')[1]);
  await user.keyboard('cCheck{Escape}');
  expect(rows('Check')).toHaveLength(2);
  expect(loadForest(localStorage)[0].children[0].children[0].children.map(t => t.title)).toEqual(['Check', 'Notes']);
  await user.keyboard('{Backspace}');
  expect(screen.queryByDisplayValue('Check')).toBeNull();
  await user.click(button('Deadlines'));
  await user.click(button('Remove deadline for Review!'));
  expect(roots()).toEqual(['Draft', 'Homework']);
  expect(rows('Review!')).toHaveLength(1);
  expect(loadForest(localStorage)[0].children[0].children[0].metadata).toEqual({ other: 123 });
  await user.click(button('Undo'));
  expect(rows('Review!')).toHaveLength(2);
});

it.each(['All', 'Deadlines'])('protects %s roots from shortcuts, clipboard and promotion', async name => {
  const user = setup();
  if (name === 'All') await user.click(button('All workspace view'));
  else await user.selectOptions(screen.getByRole('combobox', { name: 'Choose view' }), 'deadlines');
  const first = screen.getAllByRole('treeitem')[0];
  await user.click(first);
  const original = { ...localStorage };
  await user.keyboard('b{Backspace}{Delete}{Control>}{ArrowDown}{ArrowRight}{/Control}');
  await user.paste('- [ ] Root');
  await user.cut();
  expect(document.querySelector('.pre-cut')).toBeNull();
  await user.keyboard('{ArrowDown}{Control>}{ArrowLeft}{/Control}{Enter}{Shift>}{Tab}{/Shift}{Escape}');
  await user.click(rows('Homework')[0]);
  await user.keyboard('{Enter}{Enter}{Escape}');
  expect({ ...localStorage }).toEqual(original);
  expect(document.querySelector('.add-task, .space-new, .space-tabs [data-space-id]')).toBeNull();
});

it('shows an empty view without writing a workspace and responds to newly assigned deadlines', async () => {
  saveForest(localStorage, [task('Root', task('Leaf'))]);
  render(<App />);
  const user = userEvent.setup();
  await user.selectOptions(screen.getByRole('combobox', { name: 'Choose view' }), 'deadlines');
  expect(screen.getByText('No unfinished tasks with deadlines to show.')).toBeTruthy();
  expect(screen.queryByText('+ Add root task')).toBeNull();
  await user.click(button('All workspace view'));
  await user.click(rows('Leaf')[0]);
  await user.click(button('Deadlines'));
  fireEvent.click(screen.getAllByTitle('Set deadline for selection')[0]);
  await user.selectOptions(screen.getByRole('combobox', { name: 'Choose view' }), 'deadlines');
  expect(roots()).toEqual(['Leaf']);
  expect(localStorage.getItem(WORKSPACES_KEY)).toBeNull();
});

it('remaps only colliding IDs when moving a child between workspaces and preserves hidden ancestors', () => {
  const left = { id: 'one', forest: [task('A', due('Parent', task('Leaf')))] };
  const right = { id: 'two', forest: [due('B', task('Leaf'))] };
  const view = workspaceView([left, right], 'deadlines');
  const edits = view.changes(moveRelative(view.forest, view.forest[0].children[0].children[0].id, 'B', 'inside'));
  expect(edits.get(left)).toEqual([task('A', due('Parent'))]);
  const [moved, existing] = edits.get(right)![0].children;
  expect(existing).toEqual(task('Leaf'));
  expect(moved.title).toBe('Leaf');
  expect(moved.id).not.toBe('Leaf');
  expect(() => view.changes([])).toThrow();
});

it('rejects stale changes to another workspace without overwriting the newer tree', async () => {
  const user = setup();
  await user.click(button('All workspace view'));
  saveForest(localStorage, [task('Changed elsewhere')], 'other');
  await user.click(rows('Homework')[0]);
  await user.keyboard(' ');
  expect(screen.getByRole('alert').textContent).toContain('could not be saved');
  expect(loadForest(localStorage, 'other')).toEqual([task('Changed elsewhere')]);
});

it('rolls back the receiving workspace if a move fails and keeps the cut available for retry', async () => {
  const user = setup();
  await user.click(button('All workspace view'));
  await user.click(rows('Homework')[0]);
  await user.keyboard('cTarget{Escape}');
  const original = { ...localStorage };
  const data = new Map<string, string>();
  const clipboardData = { setData: (key: string, value: string) => data.set(key, value), getData: (key: string) => data.get(key) ?? '' };
  fireEvent.cut(rows('Submit')[0], { clipboardData });
  const write = Storage.prototype.setItem;
  const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function(this: Storage, key, value) {
    if (key === 'branchfold.tree.v1') throw new Error('Quota exceeded');
    write.call(this, key, value);
  });
  fireEvent.paste(rows('Target')[0], { clipboardData });
  expect(spy.mock.calls.map(call => call[0])).toEqual(['branchfold.tree.v1:other', 'branchfold.tree.v1', 'branchfold.tree.v1:other']);
  expect({ ...localStorage }).toEqual(original);
  spy.mockRestore();
  fireEvent.paste(rows('Target')[0], { clipboardData });
  expect(loadForest(localStorage, 'other')[0].children[1]).toEqual(task('Submit'));
  expect(loadForest(localStorage)[0].children[0].children).toHaveLength(1);
  await user.click(button('Undo'));
  expect({ ...localStorage }).toEqual(original);
});
