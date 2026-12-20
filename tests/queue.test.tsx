// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from '../web/App';
import { exportMarkdown, importMarkdown, treeSignature } from '../web/markdown';
import { groupByDay, localDay, offsetDay, placeInQueue, queueDate, setQueueTag, validDay } from '../web/queue';
import { loadForest, saveForest, WORKSPACES_KEY } from '../web/storage';
import { moveRelative, parseForest, serializeForest, type Forest, type TaskNode } from '../web/tree';

const task = (title: string, children: Forest = []): TaskNode => ({ id: title, title, done: false, children });
const day = '2028-02-29';
const tomorrow = '2028-03-01';
const scheduled = (title: string, queueOrder?: number) => ({
  ...task(title), metadata: { queueDate: day, queueOrder },
});
const byDay = (forest: Forest) => groupByDay([{ forest }]).get(day)!;
const button = (label: string) => screen.getByLabelText(label);
const order = () => Array.from(document.querySelectorAll('.queue-link span:last-of-type'), el => el.textContent);

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it('uses local calendar days, including leap days and year boundaries', () => {
  expect(localDay(new Date(2026, 0, 1, 0, 5))).toBe('2026-01-01');
  expect(offsetDay(day, 1)).toBe(tomorrow);
  expect(offsetDay('2027-01-01', -1)).toBe('2026-12-31');
  expect(validDay('2027-02-29')).toBe(false);
  expect(validDay('2026-12-12T23:00Z')).toBe(false);
});

it('schedules one branch, keeps a child’s own day, and round-trips both formats', () => {
  const child = scheduled('Slides', 1);
  const node = { ...task('Talk', [child]), tool: 'Notion', metadata: { note: 'keep' } };
  const source = { forest: [node] };
  const next = placeInQueue([{ node, source }], [], { day: tomorrow }).get(source)!;
  expect(next[0].children[0]).toEqual(child);
  expect(next[0].metadata).toEqual({ note: 'keep', queueDate: tomorrow, queueOrder: 1 });
  const markdown = exportMarkdown(next);
  expect(markdown.match(/<!--branchfold:/g)).toHaveLength(2);
  expect(treeSignature(importMarkdown(markdown))).toBe(treeSignature(next));
  expect(parseForest(serializeForest(next))).toEqual(next);
  const entry = groupByDay([{ forest: next }]).get(tomorrow)![0];
  expect(placeInQueue([entry], []).get(entry.source)).toEqual(source.forest);
});

it('inserts between equal imported ranks and preserves source order and independent positions', () => {
  const rows = byDay([scheduled('A'), scheduled('B'), scheduled('C')]);
  const changed = placeInQueue([rows[2]], rows, { day, slot: 1 }).get(rows[0].source)!;
  expect(changed.map(n => n.title)).toEqual(['A', 'B', 'C']);
  const next = byDay(importMarkdown(exportMarkdown(changed)));
  expect(next.map(n => n.node.title)).toEqual(['A', 'C', 'B']);
  expect(placeInQueue([next[1]], next, { day, slot: 2 }).size).toBe(0);
  expect(placeInQueue([next[0]], next, { day: '2028-02-30' }).size).toBe(0);
});

function openQueue(forest: Forest, other?: Forest) {
  saveForest(localStorage, forest);
  if (other) {
    saveForest(localStorage, other, 'other');
    localStorage.setItem(WORKSPACES_KEY, JSON.stringify({ active: 'main', spaces: [
      { id: 'main', name: 'Projects' }, { id: 'other', name: 'Home' },
    ] }));
  }
  render(<App />);
  fireEvent.click(button('Queue'));
  fireEvent.change(button('Jump to date'), { target: { value: day } });
}

it('schedules a selection once per branch, folds the day and removes a date without deleting tasks', () => {
  openQueue([task('Talk', [task('Slides')]), task('Room')]);
  fireEvent.click(screen.getByRole('treeitem', { name: 'Talk' }), { ctrlKey: true });
  fireEvent.click(screen.getByRole('treeitem', { name: 'Room' }), { ctrlKey: true });
  fireEvent.click(button('Schedule selection on ' + day));
  expect(order()).toEqual(['Talk', 'Room']);
  expect(loadForest(localStorage)[0].children[0].metadata).toBeUndefined();
  const date = document.querySelector('.queue-date-toggle')!;
  fireEvent.click(date);
  expect(order()).toEqual([]);
  fireEvent.click(date);
  fireEvent.click(button('Move Talk in queue'));
  expect(order()).toEqual(['Talk', 'Slides', 'Room']);
  fireEvent.click(button('Remove Talk from queue'));
  expect(order()).toEqual(['Room']);
  expect(loadForest(localStorage)[0]).toEqual(task('Talk', [task('Slides')]));
  fireEvent.click(screen.getByText('Undo'));
  expect(order()).toContain('Talk');
});

it('reorders mixed workspaces with matching IDs and supports undo and redo from either side', () => {
  const main = [scheduled('Talk', 1), scheduled('Review', 3)];
  openQueue(main, [{ ...scheduled('Shopping', 2), id: 'Talk' }]);
  expect(order()).toEqual(['Talk', 'Shopping', 'Review']);
  expect(button('Show Shopping in task tree').textContent).toBe('HomeShopping');
  fireEvent.keyDown(button('Move Shopping in queue'), { ctrlKey: true, key: 'ArrowUp' });
  expect(order()).toEqual(['Shopping', 'Talk', 'Review']);
  expect(loadForest(localStorage)).toEqual(main);
  fireEvent.click(screen.getByText('Undo'));
  expect(order()).toEqual(['Talk', 'Shopping', 'Review']);
  fireEvent.click(button('Show Shopping in task tree'));
  expect(screen.getByRole('treeitem', { selected: true }).getAttribute('aria-label')).toBe('Shopping');
  fireEvent.click(screen.getByText('Redo'));
  expect(order()).toEqual(['Shopping', 'Talk', 'Review']);
  fireEvent.click(button('Remove Talk from queue'));
  expect(order()).toEqual(['Shopping', 'Review']);
  expect(queueDate(loadForest(localStorage, 'other')[0])).toBe(day);
});

it('cancels queue drags, ignores drops outside and reschedules without changing tree structure', () => {
  openQueue([scheduled('A', 1), scheduled('B', 2)]);
  vi.stubGlobal('PointerEvent', MouseEvent);
  const handle = button('Move A in queue');
  handle.setPointerCapture = () => {};
  handle.hasPointerCapture = () => false;
  function drag(selector: string, cancel = false) {
    document.elementFromPoint = () => document.querySelector(selector);
    fireEvent.pointerDown(handle, { clientX: 20, button: 0 });
    fireEvent.pointerMove(handle, { clientX: 40 });
    if (cancel) fireEvent.keyDown(handle, { key: 'Escape' });
    fireEvent.pointerUp(handle, { clientX: 40 });
  }
  const destination = '[data-queue-day="' + tomorrow + '"]';
  drag(destination, true);
  drag('[data-row-id="B"]');
  expect(loadForest(localStorage).map(queueDate)).toEqual([day, day]);
  drag(destination);
  expect(loadForest(localStorage).map(queueDate)).toEqual([tomorrow, day]);
  expect(order()).toEqual(['B', 'A']);
});

it('protects a newer inactive workspace when a queue edit would overwrite it', () => {
  openQueue([scheduled('Slide', 1)], [scheduled('Review', 2)]);
  saveForest(localStorage, [task('Changed externally')], 'other');
  fireEvent.click(button('Remove Review from queue'));
  expect(screen.getByRole('alert').textContent).toContain('Queue change failed');
  expect(loadForest(localStorage, 'other')).toEqual([task('Changed externally')]);
});

it('shows a new assignment on a folded date and saves untitled tasks', () => {
  openQueue([scheduled('One', 1), { ...task('two'), title: '' }]);
  fireEvent.click(document.querySelector('.queue-date-toggle')!);
  fireEvent.click(screen.getAllByRole('treeitem')[1]);
  fireEvent.click(button('Schedule selection on ' + day));
  expect(order()).toEqual(['One', 'Untitled task']);
  const saved = loadForest(localStorage);
  expect(treeSignature(importMarkdown(exportMarkdown(saved)))).toBe(treeSignature(saved));
});

it('checks and reopens a queued task from another workspace without moving it or switching tabs', () => {
  const source = scheduled('One', 1);
  const other = { ...scheduled('Two', 2), id: source.id };
  openQueue([source], [other]);
  const handle = button('Move Two in queue');
  fireEvent.click(handle);
  expect(handle.getAttribute('aria-pressed')).toBe('true');
  expect(loadForest(localStorage, 'other')).toEqual([{ ...other, done: true }]);
  expect(loadForest(localStorage)).toEqual([source]);
  expect(screen.getByDisplayValue('One')).toBeTruthy();
  fireEvent.click(screen.getByText('Undo'));
  expect(loadForest(localStorage, 'other')).toEqual([other]);
  fireEvent.click(screen.getByText('Redo'));
  fireEvent.click(handle);
  expect(loadForest(localStorage, 'other')).toEqual([other]);
  expect(order()).toEqual(['One', 'Two']);
});

it('toggles branches, nested subtasks and separately scheduled descendants in the same tree', () => {
  const child = { ...scheduled('Draft', 1), metadata: { queueDate: tomorrow, queueOrder: 1 } };
  openQueue([{ ...scheduled('Talk', 1), children: [child] }]);
  const parent = button('Move Talk in queue');
  fireEvent.click(parent);
  expect(loadForest(localStorage)[0].done).toBe(false);
  fireEvent.keyDown(parent, { key: ' ' });
  expect(document.querySelectorAll('.queue-done')).toHaveLength(3);
  expect(button('Node control Draft').getAttribute('aria-pressed')).toBe('true');
  fireEvent.keyDown(parent, { key: ' ' });
  expect(document.querySelectorAll('.queue-done')).toHaveLength(2);
  fireEvent.click(button('Subtask control Draft'));
  expect(button('Move Draft in queue').getAttribute('aria-pressed')).toBe('false');
  expect(loadForest(localStorage)[0].children[0]).toEqual(child);
});

it('derives tags from the current branch and preserves only explicit tags across moves and file round trips', () => {
  const draft = scheduled('Draft', 1);
  const other = scheduled('Other', 2);
  const chapter = setQueueTag(task('Chapter', [draft]), 'Methods');
  const forest = [setQueueTag(task('Thesis', [chapter, other]), '研究'), setQueueTag(task('Article'), 'Paper')];
  expect(byDay(forest).map(e => e.tags)).toEqual([['研究', 'Methods'], ['研究']]);
  const moved = moveRelative(forest, 'Chapter', 'Article', 'inside');
  expect(byDay(moved).map(e => e.tags)).toEqual([['Paper', 'Methods'], ['研究']]);
  expect(draft.metadata).toEqual({ queueDate: day, queueOrder: 1 });
  const markdown = exportMarkdown(moved);
  expect(markdown.match(/"queueTag"/g)).toHaveLength(3);
  for (const copy of [importMarkdown(markdown), parseForest(serializeForest(moved))]) {
    expect(byDay(copy).map(e => e.tags)).toEqual([['Paper', 'Methods'], ['研究']]);
  }
});

it('shows context once per tag on nested and separately scheduled rows, isolated by workspace', () => {
  const talk = { ...scheduled('Talk', 1), children: [setQueueTag(task('Part', [scheduled('Read', 2)]), 'Lab')] };
  openQueue([setQueueTag(task('Research', [setQueueTag(talk, 'Lab')]), 'Study')],
    [setQueueTag(task('Courses', [scheduled('Read', 3)]), 'Math')]);
  fireEvent.click(button('Move Study · Lab · Talk in queue'));
  fireEvent.click(button('Subtask control Study · Lab · Part'));
  const tags = Array.from(document.querySelectorAll('.queue-link'), link =>
    Array.from(link.querySelectorAll('.queue-tag'), tag => tag.textContent));
  expect(order()).toEqual(['Talk', 'Part', 'Read', 'Read', 'Read']);
  expect(tags).toEqual([['#Study', '#Lab'], ['#Study', '#Lab'], ['#Study', '#Lab'], ['#Study', '#Lab'], ['#Math']]);
  fireEvent.click(button('Move Math · Read in queue'));
  expect(loadForest(localStorage, 'other')[0].children[0].done).toBe(true);
  expect(loadForest(localStorage)[0].children[0].children[0].children[0].done).toBe(false);
});

it('edits a queue tag on an unscheduled ancestor with cancel, removal, undo and redo', async () => {
  const user = userEvent.setup();
  const project = { ...task('Grant', [scheduled('Submit', 1)]), tool: 'Notion', metadata: { note: 'keep' } };
  openQueue([project]);
  const row = screen.getByRole('treeitem', { name: 'Grant' });
  await user.click(row);
  await user.keyboard('q');
  const input = screen.getByRole('textbox', { name: 'Queue tag' });
  expect(document.activeElement).toBe(input);
  await user.keyboard(' #Funding {Enter}');
  expect(document.activeElement).toBe(row);
  expect(button('Show Funding · Submit in task tree')).toBeTruthy();
  expect(loadForest(localStorage)[0]).toEqual(setQueueTag(project, 'Funding'));
  await user.keyboard('qChanged{Escape}');
  expect(button('Show Funding · Submit in task tree')).toBeTruthy();
  await user.keyboard('qProposal{Enter}');
  expect(button('Show Proposal · Submit in task tree')).toBeTruthy();
  await user.keyboard('q');
  await user.click(screen.getByRole('button', { name: 'Remove tag' }));
  expect(loadForest(localStorage)).toEqual([project]);
  expect(document.querySelector('.queue-tag')).toBeNull();
  await user.keyboard('{Control>}z{/Control}');
  expect(button('Show Proposal · Submit in task tree')).toBeTruthy();
  await user.keyboard('{Control>}{Shift>}z{/Shift}{/Control}');
  expect(loadForest(localStorage)).toEqual([project]);
});

it('shows one flag for direct and ancestor deadlines through focus, moves and undo', () => {
  const draft = { ...task('Draft'), metadata: { deadlineDate: '2028-01-01' } };
  const section = { ...task('Section', [draft]), metadata: { deadlineDate: tomorrow } };
  const rows = [{ ...task('Paper', [section, task('Read')]), metadata: { deadlineDate: day } }, task('Other')];
  saveForest(localStorage, rows);
  render(<App />);
  const row = (name: string) => screen.getByRole('treeitem', { name });
  const hint = 'Earliest ancestor deadline: ' + day;
  const flag = (name: string) => row(name).querySelector('.task-deadline')?.getAttribute('title');
  expect(document.querySelectorAll('.task-deadline')).toHaveLength(4);
  expect(flag('Paper')).toBe('Due ' + day);
  expect(flag('Section')).toBe('Due ' + tomorrow + ' · ' + hint);
  expect(flag('Read')).toBe(hint);
  expect(flag('Other')).toBeUndefined();
  fireEvent.keyDown(row('Section'), { key: 'f' });
  expect(document.querySelectorAll('.task-deadline')).toHaveLength(2);
  expect(row('Draft').getAttribute('aria-description')).toBe('Due 2028-01-01 · ' + hint);
  expect(loadForest(localStorage)).toEqual(rows);
  fireEvent.keyDown(row('Section'), { key: 'Escape' });
  fireEvent.keyDown(row('Paper'), { key: 'Escape' });
  fireEvent.keyDown(row('Section'), { key: 'ArrowLeft', ctrlKey: true });
  expect(flag('Section')).toBe('Due ' + tomorrow);
  expect(flag('Draft')).toBe('Due 2028-01-01 · Earliest ancestor deadline: ' + tomorrow);
  fireEvent.click(screen.getByText('Undo'));
  expect(flag('Section')).toBe('Due ' + tomorrow + ' · ' + hint);
});

it('shows deadlines in Queue by preference, merges same-day rows and keeps dates independent', () => {
  const rows = [
    { ...task('Write'), metadata: { queueDate: day, deadlineDate: tomorrow } },
    { ...task('Read'), metadata: { queueDate: day, deadlineDate: day } },
    scheduled('Rest', 4),
  ];
  const other = [{ ...task('Review'), id: 'Write', metadata: { deadlineDate: tomorrow, queueTag: 'Lab' } }];
  openQueue(rows, other);
  const toggle = () => screen.getByRole('checkbox', { name: 'Show deadlines' }) as HTMLInputElement;
  expect(toggle().checked).toBe(false);
  expect(document.querySelector('.queue-due')).toBeNull();
  fireEvent.click(toggle());
  const today = document.querySelector('[data-queue-day="' + day + '"]')!;
  const next = document.querySelector('[data-queue-day="' + tomorrow + '"]')!;
  expect(today.querySelectorAll('.queue-link')).toHaveLength(3);
  expect(Array.from(today.querySelectorAll('.queue-due'), el => el.textContent)).toEqual([tomorrow, 'Due']);
  expect(next.querySelectorAll('.queue-deadlines .queue-link')).toHaveLength(2);
  expect(next.querySelector('.queue-handle, .queue-remove, [data-queue-index]')).toBeNull();
  expect(next.querySelector('.queue-tag')?.textContent).toBe('#Lab');
  expect(order()).toEqual(['Write', 'Read', 'Rest', 'Write', 'Review']);
  fireEvent.click(next.querySelector('.queue-date-toggle')!);
  expect(next.querySelector('.queue-link')).toBeNull();
  expect(next.querySelector('.queue-date-toggle')?.textContent).toContain('2');
  expect(loadForest(localStorage)).toEqual(rows);
  expect(loadForest(localStorage, 'other')).toEqual(other);
  cleanup();
  render(<App />);
  fireEvent.click(button('Queue'));
  expect(toggle().checked).toBe(true);
  fireEvent.click(button('Deadlines'));
  expect(screen.queryByText('Show deadlines')).toBeNull();
  fireEvent.click(button('Remove deadline for Write'));
  fireEvent.click(button('Queue'));
  expect(document.querySelectorAll('.queue-deadlines .queue-link')).toHaveLength(1);
  expect(loadForest(localStorage)[0].metadata).toEqual({ queueDate: day });
  fireEvent.click(toggle());
  expect(document.querySelector('.queue-due, .queue-deadlines')).toBeNull();
  expect(order()).toEqual(['Write', 'Read', 'Rest']);
});

it('keeps deadlines separate from schedules through date edits, folds, undo and removal', () => {
  const original = scheduled('Talk', 3);
  openQueue([original]);
  fireEvent.click(document.querySelector('.queue-date-toggle')!);
  fireEvent.click(button('Deadlines'));
  expect(order()).toEqual([]);
  fireEvent.change(button('Jump to date'), { target: { value: tomorrow } });
  fireEvent.click(button('Set deadline for ' + tomorrow));
  expect(order()).toEqual(['Talk']);
  expect(loadForest(localStorage)[0].metadata).toEqual({ ...original.metadata, deadlineDate: tomorrow, deadlineOrder: 1 });
  fireEvent.click(button('Queue'));
  expect((button('Jump to date') as HTMLInputElement).value).toBe(day);
  expect(order()).toEqual([]);
  fireEvent.click(document.querySelector('.queue-date-toggle')!);
  fireEvent.click(button('Remove Talk from queue'));
  expect(loadForest(localStorage)[0].metadata).toEqual({ deadlineDate: tomorrow, deadlineOrder: 1 });
  fireEvent.click(button('Deadlines'));
  expect((button('Jump to date') as HTMLInputElement).value).toBe(tomorrow);
  fireEvent.click(button('Remove deadline for Talk'));
  expect(loadForest(localStorage)[0].metadata).toBeUndefined();
  fireEvent.click(screen.getByText('Undo'));
  expect(order()).toEqual(['Talk']);
  fireEvent.click(screen.getByText('Undo'));
  fireEvent.click(button('Remove deadline for Talk'));
  expect(loadForest(localStorage)).toEqual([original]);
});

it('reorders deadlines across workspaces independently of queue order and shares task completion', () => {
  const due = (title: string, rank: number) => ({ ...task(title), id: 'same',
    metadata: { queueDate: day, queueOrder: rank, deadlineDate: tomorrow, deadlineOrder: rank } });
  openQueue([due('Lecture', 1)], [due('Errand', 2)]);
  fireEvent.click(button('Deadlines'));
  fireEvent.keyDown(button('Move deadline for Errand'), { ctrlKey: true, key: 'ArrowUp' });
  expect(order()).toEqual(['Errand', 'Lecture']);
  fireEvent.click(button('Move deadline for Errand'));
  fireEvent.click(button('Queue'));
  expect(order()).toEqual(['Lecture', 'Errand']);
  expect(button('Move Errand in queue').getAttribute('aria-pressed')).toBe('true');
  expect(loadForest(localStorage)[0].done).toBe(false);
  fireEvent.click(screen.getByText('Undo'));
  fireEvent.click(screen.getByText('Undo'));
  expect(loadForest(localStorage, 'other')).toEqual([due('Errand', 2)]);
});

it('shows the dragged task’s own deadline, keeps an offscreen hint and clears it on cancel', () => {
  const far = '2035-01-01';
  const project = { ...task('Thesis', [scheduled('Draft', 1)]), metadata: { deadlineDate: day, queueTag: 'Study' } };
  openQueue([project], [{ ...scheduled('Distant', 2), id: 'Thesis', metadata: { queueDate: day, deadlineDate: far } }]);
  vi.stubGlobal('PointerEvent', MouseEvent);
  function drag(handle: HTMLElement, check: () => void) {
    handle.setPointerCapture = () => {};
    handle.hasPointerCapture = () => false;
    document.elementFromPoint = () => document.querySelector('[data-queue-day="' + tomorrow + '"]');
    fireEvent.pointerDown(handle, { clientX: 10, button: 0 });
    fireEvent.pointerMove(handle, { clientX: 30 });
    check();
    fireEvent.keyDown(handle, { key: 'Escape' });
    fireEvent.pointerUp(handle, { clientX: 30 });
    expect(document.querySelector('.due-day')).toBeNull();
    expect(document.querySelector('.due-hint')!.textContent).toBe('');
  }
  drag(button('Move Distant in queue'), () => {
    expect(screen.getByText('Due ' + far)).toBeTruthy();
    expect(document.querySelector('.due-day')).toBeNull();
  });
  drag(button('Move Study · Draft in queue'), () => {
    expect(document.querySelector('.due-hint')!.textContent).toBe('');
  });
  drag(button('Node control Thesis'), () => {
    expect(screen.getByText('After deadline')).toBeTruthy();
    expect(document.querySelector('.due-day')?.getAttribute('data-queue-day')).toBe(day);
  });
  expect(loadForest(localStorage)).toEqual([project]);
});

it('round-trips two independent date fields and ignores impossible dates', () => {
  const rows = [{ ...task('Write'), tool: 'Notion', metadata: { queueDate: day, deadlineDate: tomorrow,
    queueOrder: 5, deadlineOrder: 2, queueTag: 'Essay' } }, { ...task('Invalid'), metadata: { deadlineDate: '2027-02-29' } }];
  for (const forest of [importMarkdown(exportMarkdown(rows)), parseForest(serializeForest(rows))]) {
    expect(treeSignature(forest)).toEqual(treeSignature(rows));
    const deadlines = groupByDay([{ forest }], 'deadlines');
    expect([...deadlines.keys()]).toEqual([tomorrow]);
    expect(deadlines.get(tomorrow)![0].tags).toEqual(['Essay']);
    expect([...groupByDay([{ forest }]).keys()]).toEqual([day]);
  }
});

it('remembers the outline flag style and counts local days until the earliest applicable deadline', () => {
  const today = localDay();
  const dated = (name: string, delta: number, children: Forest = []) => ({
    ...task(name, children), metadata: { deadlineDate: offsetDay(today, delta) },
  });
  const forest = [dated('Plan', 2, [dated('Later', 4), dated('Now', 0), dated('Late', -1)])];
  saveForest(localStorage, forest);
  const view = render(<App />);
  const flags = () => Array.from(document.querySelectorAll('.task-deadline'), el => el.textContent);
  expect(flags()).toEqual(['', '', '', '']);
  fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
  const select = screen.getByRole('combobox', { name: 'Deadline flags' });
  fireEvent.change(select, { target: { value: 'hide' } });
  expect(flags()).toEqual([]);
  fireEvent.change(select, { target: { value: 'days' } });
  expect(flags()).toEqual(['2 days left', '2 days left', 'Today', '1 day late']);
  view.unmount();
  render(<App />);
  expect(flags()).toEqual(['2 days left', '2 days left', 'Today', '1 day late']);
  expect(loadForest(localStorage)).toEqual(forest);
});

it.each(['Queue', 'Deadlines'])('expands %s, preserves folds, and returns to the source task', kind => {
  const item = { ...task('Talk', [task('Notes')]), metadata: { queueDate: day, deadlineDate: day } };
  openQueue([item]);
  if (kind === 'Deadlines') fireEvent.click(button(kind));
  fireEvent.click(button('Expand ' + kind));
  expect(screen.queryByRole('tree')).toBeNull();
  expect(screen.getByRole('heading', { name: kind })).toBeTruthy();
  fireEvent.click(document.querySelector('.queue-handle')!);
  expect(order()).toEqual(['Talk', 'Notes']);
  fireEvent.click(button('Return to sidebar'));
  expect(screen.getByRole('tree')).toBeTruthy();
  expect(order()).toEqual(['Talk', 'Notes']);
  fireEvent.click(button('Expand ' + kind));
  fireEvent.click(button('Show Talk in task tree'));
  expect(document.activeElement).toBe(screen.getByRole('treeitem', { name: 'Talk' }));
  expect(loadForest(localStorage)).toEqual([item]);
});

it('shares workspace rows, focus and folds with Gantt including undated tasks', () => {
  const project = { ...task('Talk', [scheduled('Slides'), task('Undated')]), metadata: { deadlineDate: day } };
  const other = { ...task('Garden'), id: 'Talk', metadata: { deadlineDate: tomorrow } };
  openQueue([project, scheduled('Queue only')], [other]);
  fireEvent.click(button('Gantt'));
  fireEvent.change(screen.getByLabelText('Jump to date'), { target: { value: day } });
  const rows = () => Array.from(document.querySelectorAll('.gantt-track'), row => row.getAttribute('data-track'));
  expect(rows()).toEqual(['Talk', 'Slides', 'Undated', 'Queue only']);
  expect(document.querySelectorAll('.gantt-deadline')).toHaveLength(1);
  fireEvent.click(button('Node control Talk'));
  expect(rows()).toEqual(['Talk', 'Queue only']);
  fireEvent.click(button('Node control Talk'));
  fireEvent.keyDown(screen.getByRole('treeitem', { name: 'Talk' }), { key: 'f' });
  expect(rows()).toEqual(['Talk', 'Slides', 'Undated']);
  fireEvent.click(button('Switch to Home'));
  expect(rows()).toEqual(['Talk']);
  expect(screen.getByDisplayValue('Garden')).toBeTruthy();
  expect(loadForest(localStorage, 'other')[0]).toEqual(other);
  fireEvent.click(button('Gantt'));
  expect(rows()).toEqual([]);
});

it('edits and clears a planned end while retaining the deadline, schedule, tool and unknown fields', () => {
  const item = { ...task('Talk'), tool: 'Notion', metadata: { queueDate: day, queueOrder: 7, deadlineDate: tomorrow, note: 'keep' } };
  openQueue([item]);
  fireEvent.click(button('Gantt'));
  fireEvent.change(screen.getByLabelText('Jump to date'), { target: { value: day } });
  const end = () => screen.getByRole('button', { name: 'Planned end for Talk' });
  expect(screen.queryByRole('button', { name: 'Planned end for Talk' })).toBeNull();
  fireEvent.click(button('Edit dates for Talk'));
  const input = document.querySelector('.gantt-field input')!;
  fireEvent.change(input, { target: { value: tomorrow } });
  fireEvent.click(screen.getByText('Save'));
  const plan = loadForest(localStorage);
  expect(plan[0]).toEqual({ ...item, metadata: { ...item.metadata, plannedEndDate: tomorrow } });
  for (const copy of [importMarkdown(exportMarkdown(plan)), parseForest(serializeForest(plan))]) {
    expect(treeSignature(copy)).toEqual(treeSignature(plan));
  }
  fireEvent.keyDown(end(), { key: 'ArrowRight' });
  expect(document.querySelector('.gantt-deadline.late')).toBeTruthy();
  fireEvent.keyDown(end(), { key: 'Delete' });
  expect(loadForest(localStorage)).toEqual([item]);
  fireEvent.keyDown(button('Queue start for Talk'), { key: 'z', ctrlKey: true });
  expect(loadForest(localStorage)[0].metadata?.plannedEndDate).toBe('2028-03-02');
});

it('keeps every ancestor deadline in focus and previews overlapping descendant plans while folded', () => {
  const metadata = { queueDate: day, plannedEndDate: tomorrow };
  const draft = { ...task('Draft'), metadata };
  const section = { ...task('Section', [draft]), metadata: { ...metadata, deadlineDate: tomorrow } };
  const paper = { ...task('Paper', [section]), metadata: { deadlineDate: day } };
  saveForest(localStorage, [paper]);
  render(<App />);
  fireEvent.click(button('Gantt'));
  fireEvent.change(screen.getByLabelText('Jump to date'), { target: { value: day } });
  const row = (name: string) => screen.getByRole('treeitem', { name });
  const previews = () => Array.from(document.querySelectorAll<HTMLElement>('[data-track="Paper"] .gantt-descendant'));
  expect(previews()).toHaveLength(0);
  fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
  fireEvent.click(screen.getByRole('button', { name: 'Descendant intervals' }));
  fireEvent.click(button('Close settings'));
  expect(previews().map(el => el.title)).toEqual(['Section', 'Draft']);
  expect(previews()[0].style.top).not.toEqual(previews()[1].style.top);
  fireEvent.click(button('Node control Paper'));
  expect(previews()).toHaveLength(2);
  expect(document.querySelectorAll('.gantt-deadline')).toHaveLength(1);
  fireEvent.click(button('Node control Paper'));
  fireEvent.keyDown(row('Section'), { key: 'f' });
  expect(screen.queryByRole('treeitem', { name: 'Paper' })).toBeNull();
  expect(screen.getByRole('img', { name: 'Paper · Due ' + day })).toBeTruthy();
  expect(screen.getByRole('img', { name: 'Section · Due ' + tomorrow })).toBeTruthy();
  expect(loadForest(localStorage)).toEqual([paper]);
});

const scaleLabels = () => Array.from(document.querySelectorAll('.time-scale strong'), el => el.textContent).join(' / ');

it('shows the local time at each resolution and advances across a quarter-hour boundary', () => {
  vi.useFakeTimers();
  try {
    vi.setSystemTime(new Date(2028, 1, 29, 9, 29, 59));
    saveForest(localStorage, [task('Plan')]);
    render(<App />);
    fireEvent.click(button('Gantt'));
    const current = () => document.querySelector<HTMLElement>('.time-lower .today')!;
    const marker = () => document.querySelector<HTMLElement>('.gantt-current');
    const aligned = (fraction: number) => expect(parseFloat(marker()!.style.left))
      .toBeCloseTo((Number(current().dataset.period) + fraction) * 72, 3);
    expect(document.querySelector('.gantt-add')).toBeNull();
    expect(current().dataset.date).toBe(day);
    aligned((9 * 3600 + 1799) / 86400);
    fireEvent.click(current(), { detail: 0 });
    expect(current().textContent).toBe('09:00');
    aligned(1799 / 3600);
    fireEvent.click(current(), { detail: 0 });
    expect(current().textContent).toBe('09:15');
    aligned(899 / 900);
    act(() => vi.advanceTimersByTime(1000));
    expect(current().textContent).toBe('09:30');
    aligned(0);
    fireEvent.change(button('Jump to date'), { target: { value: '2030-04-03' } });
    expect(marker()).toBeNull();
    fireEvent.click(screen.getByText('Today'));
    aligned(0); // Today preserves the expanded quarter hour.
    fireEvent.click(button('Coarser scale'));
    expect(current().dataset.scale).toBe('Week');
    aligned((1 + 9.5 / 24) / 2); // February ends on Tuesday.
  } finally {
    cleanup();
    vi.useRealTimers();
  }
});

it('changes global scale on double-click only and anchors each step to the chosen period', () => {
  saveForest(localStorage, [task('Plan')]);
  render(<App />);
  fireEvent.click(button('Gantt'));
  const step = (side: 'upper' | 'lower', expected: string) => {
    const period = document.querySelector<HTMLElement>(`.time-${side} .period:nth-child(3)`)!;
    const before = scaleLabels();
    fireEvent.click(period, { detail: 1 });
    fireEvent.click(period, { detail: 2 });
    expect(scaleLabels()).toBe(before);
    const date = period.dataset.date;
    fireEvent.doubleClick(period);
    expect(scaleLabels()).toBe(expected);
    if (expected !== before) expect(button('Jump to date').getAttribute('value')).toBe(date);
  };
  step('upper', 'Month / Week');
  step('upper', 'Year / Month');
  step('upper', 'Year / Month');
  step('lower', 'Month / Week');
  step('lower', 'Week / Day');
  step('lower', 'Day / Hour');
  step('lower', 'Hour / Quarter');
  step('lower', 'Hour / Quarter');
  expect(document.querySelector('.time-expanded')).toBeNull();
  expect(loadForest(localStorage)).toEqual([task('Plan')]);
});

it('distinguishes a local fold from a double-click on an expanded lower period', () => {
  vi.stubGlobal('PointerEvent', MouseEvent);
  vi.useFakeTimers();
  try {
    saveForest(localStorage, [task('Plan')]);
    render(<App />);
    fireEvent.click(button('Gantt'));
    fireEvent.click(button('Coarser scale'));
    const current = () => document.querySelector<HTMLElement>('.time-lower .today')!;
    const hold = () => {
      fireEvent.pointerDown(current(), { button: 0, isPrimary: true });
      act(() => vi.advanceTimersByTime(500));
      fireEvent.pointerUp(current());
      fireEvent.click(current(), { detail: 1 });
      expect(current().dataset.scale).toBe('Day');
      expect(scaleLabels()).toBe('Month / Week');
    };
    const click = () => {
      fireEvent.pointerDown(current(), { button: 0, isPrimary: true });
      fireEvent.pointerUp(current());
      fireEvent.click(current().lastElementChild!, { detail: 1 });
    };
    hold();
    click();
    act(() => vi.advanceTimersByTime(500));
    expect(current().dataset.scale).toBe('Week');
    hold();
    click();
    fireEvent.doubleClick(current());
    act(() => vi.advanceTimersByTime(500));
    expect(scaleLabels()).toBe('Week / Day');
    expect(document.querySelector('.time-expanded')).toBeNull();
  } finally {
    cleanup();
    vi.useRealTimers();
  }
});

it('folds the immediate parent from any nested circle and leaves other expanded days open', async () => {
  saveForest(localStorage, [task('Plan')]);
  render(<App />);
  fireEvent.click(button('Gantt'));
  fireEvent.change(button('Jump to date'), { target: { value: day } });
  const periods = (date: string, scale: string) =>
    document.querySelectorAll<HTMLElement>(`.time-lower [data-date="${date}"][data-scale="${scale}"]`);
  fireEvent.click(periods(day, 'Day')[0]);
  fireEvent.click(periods(tomorrow, 'Day')[0]);
  fireEvent.click(periods(day, 'Hour')[9]);
  fireEvent.click(periods(day, 'Quarter hour')[3].querySelector('.task-anchor')!, { detail: 1 });
  await vi.waitFor(() => expect(periods(day, 'Hour')).toHaveLength(24));
  fireEvent.click(periods(day, 'Hour')[17].querySelector('.task-anchor')!, { detail: 1 });
  await vi.waitFor(() => expect(periods(day, 'Day')).toHaveLength(1));
  expect(periods(tomorrow, 'Hour')).toHaveLength(24);
});

it('clears both interval endpoints together and keeps the deadline, task and descendants', () => {
  const kept = { deadlineDate: tomorrow, deadlineOrder: 3, queueTag: 'Work', note: 'keep' };
  const item = { ...task('Paper', [task('Revise')]), metadata: { ...kept,
    queueDate: day, queueTime: '09:15', queueOrder: 5, plannedEndDate: tomorrow, plannedEndTime: '11:30' } };
  saveForest(localStorage, [item]);
  render(<App />);
  fireEvent.click(button('Gantt'));
  fireEvent.change(button('Jump to date'), { target: { value: day } });
  for (const name of ['Interval for Paper', 'Queue start for Paper', 'Planned end for Paper']) {
    fireEvent.keyDown(button(name), { key: 'Backspace' });
    expect(loadForest(localStorage)).toEqual([{ ...item, metadata: kept }]);
    expect(document.querySelector('.gantt-grip, .gantt-bar')).toBeNull();
    expect(document.querySelector('.gantt-deadline')).toBeTruthy();
    fireEvent.keyDown(document.activeElement!, { key: 'z', ctrlKey: true });
    expect(loadForest(localStorage)).toEqual([item]);
  }
});

it('selects one endpoint or the entire plan and moves the selection by keyboard', async () => {
  const user = userEvent.setup();
  const metadata = { queueDate: day, queueTime: '09:00', plannedEndDate: tomorrow, plannedEndTime: '10:15', deadlineDate: tomorrow };
  saveForest(localStorage, [{ ...task('Draft'), metadata }]);
  render(<App />);
  fireEvent.click(button('Gantt'));
  fireEvent.change(button('Jump to date'), { target: { value: day } });
  await user.click(button('Queue start for Draft'));
  expect(document.querySelector('.gantt-field')).toBeNull();
  await user.keyboard('{Shift>}{ArrowRight}{/Shift}');
  expect(loadForest(localStorage)[0].metadata).toEqual({ ...metadata, queueTime: '09:15' });
  await user.click(button('Interval for Draft'));
  await user.keyboard('{Shift>}{ArrowLeft}{/Shift}');
  expect(loadForest(localStorage)[0].metadata).toEqual({ ...metadata, plannedEndTime: '10:00' });
  await user.keyboard('{ArrowRight}');
  expect(loadForest(localStorage)[0].metadata).toMatchObject({ ...metadata, queueDate: tomorrow, plannedEndDate: '2028-03-02', plannedEndTime: '10:00' });
  await user.keyboard('{Control>}z{/Control}');
  expect(loadForest(localStorage)[0].metadata).toEqual({ ...metadata, plannedEndTime: '10:00' });
});
