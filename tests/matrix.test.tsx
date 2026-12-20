// @vitest-environment jsdom
import { afterEach, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from '../web/App';
import { classify, matrixEntries } from '../web/matrixTasks';
import { exportMarkdown, importMarkdown, treeSignature } from '../web/markdown';
import { loadForest, saveForest, WORKSPACES_KEY } from '../web/storage';
import { parseForest, serializeForest, toggleCompletion, type TaskNode } from '../web/tree';

const task = (id: string, ...children: TaskNode[]): TaskNode => ({ id, title: id, done: false, children });
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const fields = { deadlineDate: '2026-01-01', queueDate: '2025-12-31', note: 'Keep' };

afterEach(() => { cleanup(); localStorage.clear(); });

it('classifies one task independently of its dates and children and round-trips both formats', () => {
  const root = { ...task('Draft', task('Read')), tool: 'VSCode', metadata: fields };
  const forest = [root];
  const [entry] = matrixEntries([{ forest }]);
  expect(entry.group).toBe('unsorted');
  const placed = classify(entry, 'aside');
  expect(placed).toEqual([{ ...root, metadata: { ...fields, matrix: 'aside' } }]);
  const md = exportMarkdown(placed);
  expect(md.match(/<!--branchfold:/g)).toHaveLength(1);
  for (const restored of [parseForest(serializeForest(placed)), importMarkdown(md)]) {
    const entries = matrixEntries([{ forest: restored }]);
    expect(entries.map(e => e.group)).toEqual(['aside', 'unsorted']);
    expect(classify(entries[0], 'aside')).toBe(restored);
    expect(treeSignature(classify(entries[0], 'unsorted'))).toBe(treeSignature(forest));
  }
});

it('omits completed tasks but finds independently reopened descendants and retains their choices', () => {
  const child = { ...task('Child'), metadata: { matrix: 'do' } };
  const finished = toggleCompletion([task('Root', child)], 'Root');
  expect(matrixEntries([{ forest: finished }])).toEqual([]);
  const reopened = toggleCompletion(finished, 'Child');
  expect(matrixEntries([{ forest: reopened }])).toMatchObject([{ group: 'do', context: 'Root' }]);
});

function open() {
  localStorage.setItem(WORKSPACES_KEY, JSON.stringify({ active: 'main', spaces: [
    { id: 'main', name: 'Work' }, { id: 'other', name: 'Home' },
  ] }));
  saveForest(localStorage, [task('Project', task('Review'))]);
  saveForest(localStorage, [task('Review')], 'other');
  render(<App />);
  return userEvent.setup();
}

it('uses workspace identity for equal IDs, supports keyboard assignment, search and undo', async () => {
  const user = open();
  await user.click(button('Matrix'));
  await user.type(screen.getByRole('searchbox'), 'home');
  expect(screen.queryByText('Work / Project')).toBeNull();
  button('Classify Home / Review').focus();
  await user.keyboard('{Enter}');
  button(/^Delegate/).focus();
  await user.keyboard('{Enter}');
  expect(loadForest(localStorage, 'other')[0].metadata).toEqual({ matrix: 'delegate' });
  expect(loadForest(localStorage)[0].children[0]).toEqual(task('Review'));
  await user.click(button('Undo'));
  expect(loadForest(localStorage, 'other')).toEqual([task('Review')]);
  await user.click(button('Redo'));
  expect(loadForest(localStorage, 'other')[0].metadata).toEqual({ matrix: 'delegate' });
  await user.click(button('Show Home / Review in task tree'));
  expect(screen.getByRole('treeitem', { name: 'Review' }).getAttribute('aria-selected')).toBe('true');
});

it('cancels selection and refuses stale assignments in the active workspace', async () => {
  const user = open();
  await user.click(button('Matrix'));
  button('Classify Work / Project').setPointerCapture = () => {};
  await user.click(button('Classify Work / Project'));
  await user.keyboard('{Escape}');
  expect(button('Classify Work / Project').getAttribute('aria-pressed')).toBe('false');
  await user.click(button('Classify Work / Project'));
  saveForest(localStorage, [task('Newer')]);
  await user.click(button(/^Do first/));
  expect(screen.getByRole('alert').textContent).toContain('could not be saved');
  expect(loadForest(localStorage)).toEqual([task('Newer')]);
});
