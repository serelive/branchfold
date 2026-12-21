// @vitest-environment jsdom
import { afterEach, expect, it } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from '../web/App';
import { classify, taskContexts, matrixRows } from '../web/matrixTasks';
import { exportMarkdown, importMarkdown, treeSignature } from '../web/markdown';
import { loadForest, saveForest, WORKSPACES_KEY } from '../web/storage';
import { parseForest, serializeForest, toggleCompletion, type TaskNode } from '../web/tree';

const task = (id: string, ...children: TaskNode[]): TaskNode => ({ id, title: id, done: false, children });
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const fields = { deadlineDate: '2026-01-01', queueDate: '2025-12-31', note: 'Keep' };

afterEach(() => { cleanup(); localStorage.clear(); });

it('writes two flags on the owner, inherits on new tasks and round-trips even false/false', () => {
  const root = { ...task('Draft', task('Read')), tool: 'VSCode', metadata: fields };
  const placed = classify([root], 'Draft', 'aside');
  expect(placed).toEqual([{ ...root, metadata: { ...fields, urgent: false, important: false } }]);
  const md = exportMarkdown(placed);
  expect(md.match(/<!--branchfold:/g)).toHaveLength(1);
  for (const restored of [parseForest(serializeForest(placed)), importMarkdown(md)]) {
    const owner = restored[0].id;
    const child = restored[0].children[0].id;
    expect(taskContexts(restored).get(child)).toMatchObject({ group: 'aside', owner });
    expect(classify(restored, child, 'delegate')).toBe(restored);
    expect(classify(restored, child)).toBe(restored);
    expect(treeSignature(classify(restored, owner))).toBe(treeSignature([root]));
  }
});

it('clears nested choices including legacy fields and completed children', () => {
  const child = { ...task('Child'), metadata: { matrix: 'do', ...fields } };
  const original = [task('Parent', task('A'), { ...child, done: true })];
  const before = classify(original, 'A', 'delegate');
  const placed = classify(before, 'Parent', 'schedule');
  expect(placed[0].children[0].metadata).toBeUndefined();
  expect(placed[0].children[1].metadata).toEqual(fields);
  expect(classify(placed, 'Parent')[0].metadata).toBeUndefined();
  expect(classify(placed, 'Parent')[0].children).toEqual(placed[0].children);
  expect(classify([{ ...original[0], metadata: { matrix: 'do' } }], 'Parent')[0].children[1].metadata).toEqual(fields);
});

it('keeps independently reopened children in their inherited quadrant', () => {
  const finished = toggleCompletion(classify([task('Root', task('Child'))], 'Root', 'do'), 'Root');
  const rows = (nodes: TaskNode[]) => matrixRows(nodes, id => id, taskContexts(nodes)).do;
  expect(rows(finished)).toEqual(finished);
  expect(rows(toggleCompletion(finished, 'Child'))).toMatchObject([{ id: 'Root', children: [{ id: 'Child', done: false }] }]);
});

function open() {
  localStorage.setItem(WORKSPACES_KEY, JSON.stringify({ active: 'main', spaces: [
    { id: 'main', name: 'Work' }, { id: 'other', name: 'Home' },
  ] }));
  saveForest(localStorage, [{ ...task('Project', { ...task('Review'), metadata: fields }), metadata: { queueTag: 'Grant' } }]);
  saveForest(localStorage, [{ ...task('Review'), title: 'Dinner', metadata: { matrix: 'do' } }], 'other');
  render(<App />);
  return userEvent.setup();
}

const quadrant = (name: string) => within(screen.getByRole('region', { name }));

it('filters with the left tree and keeps the original owner when a deadline hides it', async () => {
  const user = open();
  await user.click(button('Matrix'));
  await user.click(screen.getByRole('treeitem', { name: 'Project' }));
  await user.click(button(/^Delegate/));
  expect(quadrant('Delegate').getAllByRole('button', { name: /^Node control/ })).toHaveLength(2);
  expect(screen.queryByDisplayValue('Dinner')).toBeNull();
  await user.click(button('All workspace view'));
  expect(quadrant('Do first').getByText('Dinner')).toBeTruthy();
  await user.selectOptions(screen.getByRole('combobox', { name: 'Choose view' }), 'deadlines');
  expect(screen.queryByDisplayValue('Dinner')).toBeNull();
  expect(quadrant('Delegate').getAllByRole('button', { name: /^Node control/ })).toHaveLength(1);
  expect(screen.getAllByText('#Grant')).toHaveLength(2);
  await user.click(quadrant('Delegate').getByText('Review'));
  expect(button(/^Do first/).hasAttribute('disabled')).toBe(true);
  expect(button('Clear priority').hasAttribute('disabled')).toBe(true);
  expect(loadForest(localStorage, 'other')[0].metadata).toEqual({ matrix: 'do' });
  await user.click(button('Matrix'));
  expect(screen.getAllByText('#Grant')).toHaveLength(1);
});

it('edits the original task in an expanded quadrant and supports undo, redo and optional labels', async () => {
  const user = open();
  await user.click(button('Matrix'));
  button(/^Schedule/).focus();
  await user.keyboard('{Enter}');
  expect(loadForest(localStorage)[0].children[0].metadata).toEqual({ ...fields, important: true, urgent: false });
  await user.click(button('Expand Schedule'));
  expect(document.querySelectorAll('.space-views > *')).toHaveLength(2);
  expect(screen.getByRole('combobox', { name: 'Choose view' }).getAttribute('aria-current')).toBe('true');
  await user.click(screen.getByRole('treeitem', { name: 'Review' }));
  await user.keyboard('cDetail{Escape}');
  expect(screen.queryByText('Important')).toBeNull();
  expect(loadForest(localStorage)[0].children[0].children[0].title).toBe('Detail');
  await user.click(button('Undo'));
  expect(loadForest(localStorage)[0].children[0].children[0].title).toBe('');
  await user.click(button('Redo'));
  await user.selectOptions(screen.getByRole('combobox', { name: 'Choose view' }), 'do');
  expect(screen.getByDisplayValue('Dinner')).toBeTruthy();
  await user.selectOptions(screen.getByRole('combobox', { name: 'Choose view' }), 'deadlines');
  expect(screen.getByDisplayValue('Detail')).toBeTruthy();
  await user.click(button('Switch to Work'));
  await user.click(button('Matrix'));
  expect(screen.getAllByText('Important')).toHaveLength(2);
  await user.click(button('Settings'));
  await user.click(button('Priority labels'));
  await user.click(button('Close settings'));
  expect(screen.queryByText('Important')).toBeNull();
  await user.click(quadrant('Schedule').getByText('Review'));
  await user.click(button('Clear priority'));
  expect(loadForest(localStorage)[0].children[0].metadata).toEqual(fields);
});

it('refuses stale assignments in the active workspace', async () => {
  const user = open();
  await user.click(button('Matrix'));
  saveForest(localStorage, [task('Newer')]);
  await user.click(button(/^Do first/));
  expect(screen.getByRole('alert').textContent).toContain('could not be saved');
  expect(loadForest(localStorage)).toEqual([task('Newer')]);
});

it('edits the correct legacy entry when two workspaces share a task ID', async () => {
  const user = open();
  await user.click(button('Matrix'));
  await user.click(button('All workspace view'));
  await user.click(quadrant('Do first').getByText('Dinner'));
  await user.keyboard('{Enter}{End} plans{Escape}');
  expect(loadForest(localStorage, 'other')[0].title).toBe('Dinner plans');
  await user.click(button(/^Schedule/));
  expect(loadForest(localStorage, 'other')[0].metadata).toEqual({ urgent: false, important: true });
  expect(loadForest(localStorage)[0].children[0].metadata).toEqual(fields);
  await user.click(button('Undo'));
  expect(loadForest(localStorage, 'other')[0].metadata).toEqual({ matrix: 'do' });
});

it('deduplicates nested deadline appearances in the document matrix and edits the source once', async () => {
  const user = userEvent.setup();
  const child = { ...task('Child'), metadata: { deadlineDate: '2026-12-21' } };
  const parent = { ...task('Parent', child), metadata: { deadlineDate: '2026-12-25' } };
  let saved = classify([parent], 'Parent', 'do');
  render(<App document={{ initialForest: saved, onChange: next => { saved = next; },
    onExport: () => {}, onSave: () => {}, status: '', toolbar: null }} />);
  await user.click(button('Matrix'));
  await user.selectOptions(screen.getByRole('combobox', { name: 'Choose view' }), 'deadlines');
  expect(screen.getAllByDisplayValue('Child')).toHaveLength(2);
  const item = quadrant('Do first').getByText('Child');
  await user.click(item);
  await user.keyboard(' ');
  expect(screen.queryByDisplayValue('Child')).toBeNull();
  expect(saved[0].children[0].done).toBe(true);
  await user.click(button('Undo'));
  expect(screen.getAllByDisplayValue('Child')).toHaveLength(2);
  await user.click(button('Document'));
  await user.click(button('Matrix'));
  expect(screen.getAllByDisplayValue('Child')).toHaveLength(1);
  expect(saved[0].children).toEqual([child]);
});

it.each([
  ['deadlines', 'Queue', 'Dated'],
  ['deadlines', 'Queue', 'Outside'],
  ['do', 'Deadlines', 'Dated'],
])('returns from the document %s view through %s to reveal %s', async (view, panel, title) => {
  const user = userEvent.setup();
  const dated = { ...task('Dated'), metadata: fields };
  const outside = { ...task('Outside'), metadata: { queueDate: fields.queueDate } };
  const initialForest = [task('First'), task('Folded', dated, outside)];
  render(<App document={{ initialForest, onChange: () => { throw new Error('Navigation changed the document'); },
    onExport: () => {}, onSave: () => {}, status: '', toolbar: null }} />);
  await user.click(button('Matrix'));
  await user.selectOptions(screen.getByRole('combobox', { name: 'Choose view' }), view);
  await user.click(button(panel));
  await user.click(button(new RegExp('Show .*' + title + ' in task tree')));
  expect(document.activeElement).toBe(screen.getByRole('treeitem', { name: title }));
  expect(screen.getByDisplayValue('Folded')).toBeTruthy();
});

it('reveals a folded source row and toggles completion without an inline panel editor', async () => {
  const user = open();
  await user.click(button('Matrix'));
  await user.click(screen.getByRole('treeitem', { name: 'Project' }));
  await user.click(button(/^Schedule/));
  const panel = quadrant('Schedule');
  expect(panel.queryByRole('textbox')).toBeNull();
  expect(panel.queryByText('Important')).toBeNull();
  await user.keyboard('{ArrowLeft}');
  expect(screen.queryByDisplayValue('Review')).toBeNull();
  await user.click(panel.getByText('Review'));
  expect(document.activeElement).toBe(screen.getByRole('treeitem', { name: 'Review' }));
  const control = panel.getByRole('button', { name: 'Node control Review' });
  control.setPointerCapture = () => {}; // jsdom lacks pointer capture. Firefox covers the drag gesture.
  await user.click(control);
  expect(loadForest(localStorage)[0].children[0].done).toBe(true);
  await user.click(control);
  expect(loadForest(localStorage)[0].children[0].done).toBe(false);
});

it('orders only quadrant roots and retains that order when expanded', async () => {
  const user = userEvent.setup();
  const forest = [task('First'), task('Second')].map(node => ({ ...node, metadata: { urgent: true, important: true } }));
  saveForest(localStorage, forest);
  render(<App />);
  await user.click(button('Matrix'));
  quadrant('Do first').getByRole('button', { name: 'Node control Second' }).focus();
  await user.keyboard('{Control>}{ArrowUp}{/Control}');
  expect(loadForest(localStorage).map(node => node.id)).toEqual(['First', 'Second']);
  await user.click(button('Expand Do first'));
  expect(screen.getAllByRole('treeitem').map(row => row.ariaLabel)).toEqual(['Second', 'First']);
  await user.click(button('Undo'));
  expect(loadForest(localStorage)).toEqual(forest);
});

it('folds a panel branch independently and keeps tool, tag and inherited deadline badges', async () => {
  const user = userEvent.setup();
  const nodes = [{ ...task('Parent', { ...task('Child'), tool: 'VSCode' }),
    metadata: { ...fields, urgent: true, important: false, queueTag: 'Lab' } }];
  saveForest(localStorage, nodes);
  render(<App />);
  await user.click(button('Matrix'));
  const panel = quadrant('Delegate');
  const handle = panel.getByRole('button', { name: 'Node control Parent' });
  handle.setPointerCapture = () => {};
  await user.click(handle);
  expect(panel.queryByText('Child')).toBeNull();
  expect(screen.getByDisplayValue('Child')).toBeTruthy();
  await user.click(handle);
  expect(panel.getByText('VSCode')).toBeTruthy();
  expect(panel.getAllByText('#Lab')).toHaveLength(2);
  expect(panel.getByTitle(/Earliest ancestor deadline/)).toBeTruthy();
  expect(panel.queryByText('Urgent')).toBeNull();
  expect(loadForest(localStorage)).toEqual(nodes);
});
