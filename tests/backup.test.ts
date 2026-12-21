// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { watchBackups } from '../web/automaticBackup';
import { browserExport, previewRestore, readBackupFile } from '../web/backup';
import { GOALS_KEY, loadGraph, projectKey } from '../web/goals';
import { importPlan } from '../web/goalDocument';
import { treeSignature } from '../web/markdown';
import { groupByDay } from '../web/queue';
import { loadForest, loadWorkspaces, saveForest, WORKSPACES_KEY, workspaceKey } from '../web/storage';
import { CATALOG_KEY } from '../web/toolCatalog';

const spaces = [{ id: 'main', name: 'Other' }, { id: 'r', name: '研究 #1 & <lab>' }, { id: 'e', name: 'Empty' }];
const index = { active: 'r', spaces };
const catalog = { names: ['Unused', 'VSCode'], manual: true };
const forest = [{ id: 'a', title: 'Paper', done: true, metadata: { archived: true, queueTag: 'Thesis', plannedEndDate: '2027-02-03', plannedEndTime: '10:45', deadlineDate: '2027-02-04', deadlineOrder: 2 },
  children: [{ id: 'b', title: 'Read', done: true, tool: 'VSCode', children: [],
    metadata: { hidden: true, extra: 'keep', queueDate: '2026-12-18', queueTime: '08:30', queueOrder: 3 } }] }];
const other = [{ id: 'a', title: 'Private', done: false, children: [], metadata: { queueDate: '2026-12-18', queueOrder: 1 } }];
const a = projectKey('a', 'r'), b = projectKey('a', 'main');
const goals = [
  { id: '1', title: 'Research', level: 1, parents: [], projects: [] },
  { id: '2', title: 'Write', level: 2, parents: ['1'], projects: [] },
  { id: '3', title: 'Learn', level: 1, parents: [], projects: [] },
  { id: '4', title: 'Publish -->', level: 3, parents: ['2', '3'], projects: [b, a] },
  { id: '5', title: 'Private goal', level: 3, parents: ['1'], projects: [b] },
  { id: '6', title: 'Unlinked', level: 1, parents: [], projects: [] },
];
const layout = { depth: 5, home: 5, positions: [{ key: b, level: 4, index: 0 }, { key: a, level: 5, index: 0 }] };
const full = { goals: true, queue: true };
const backup = (format: 'md' | 'json') => browserExport(index, forest, catalog, true, full, format);
function read(raw: string, format: 'md' | 'json') {
  const result = readBackupFile(raw, format);
  if (!('workspaces' in result)) throw new Error('Expected a workspace backup');
  return result;
}
beforeEach(() => {
  localStorage.clear();
  localStorage.setItem(WORKSPACES_KEY, JSON.stringify(index));
  saveForest(localStorage, other);
  saveForest(localStorage, forest, 'r');
  localStorage.setItem(GOALS_KEY, JSON.stringify({ goals, layout }));
});
afterEach(() => vi.restoreAllMocks());

for (const format of ['md', 'json'] as const) {
  for (const includeGoals of [false, true]) for (const queue of [false, true]) {
    it(`scopes ${format} exports with goals=${includeGoals} and queue=${queue}`, () => {
      const before = JSON.stringify(localStorage);
      const options = { goals: includeGoals, queue };
      const single = browserExport(index, forest, catalog, false, options, format);
      expect(single).not.toMatch(/Private|Unlinked|Other/);
      const plan = readBackupFile(single, format);
      if (!('forest' in plan)) throw new Error('Expected a single tree');
      expect(plan.goals.map(g => g.id)).toEqual(includeGoals ? ['1', '2', '3', '4'] : []);
      if (includeGoals) {
        expect(plan.goals[3].projects).toEqual([plan.forest[0].id]);
        expect(plan.layout?.positions).toEqual([{ key: plan.forest[0].id, level: 5, index: 0 }]);
      }
      const raw = browserExport(index, forest, catalog, true, options, format);
      const all = read(raw, format);
      expect(all.graph.goals).toHaveLength(includeGoals ? 6 : 0);
      for (const text of [raw, single]) {
        expect(text.includes('queueDate')).toBe(queue);
        expect(text.includes('queueOrder')).toBe(queue);
        expect(text.includes('queueTag')).toBe(queue);
        expect(text.includes('plannedEndDate')).toBe(queue);
        expect(text.includes('queueTime')).toBe(queue);
        expect(text.includes('plannedEndTime')).toBe(queue);
        expect(text.includes('Publish')).toBe(includeGoals);
        expect(text).toMatch(/archived/);
        expect(text).toMatch(/hidden/);
        expect(text).toMatch(/VSCode/);
        expect(text).toMatch(/keep/);
        if (!includeGoals) expect(text).not.toMatch(/goalIds|goalPosition|positions/);
      }
      expect(JSON.stringify(localStorage)).toBe(before);
    });
  }
  it(`restores ${format} boundaries, catalogs, shared links and positions after reload`, () => {
    const raw = backup(format);
    const result = read(format === 'md' ? raw.replaceAll('\n', '\r\n') : raw, format);
    localStorage.clear();
    const next = previewRestore(result, loadWorkspaces(localStorage)).restore();
    expect(next).toEqual(index);
    expect(loadWorkspaces(localStorage)).toEqual(index);
    expect(loadForest(localStorage, 'e')).toEqual([]);
    const first = loadForest(localStorage), second = loadForest(localStorage, 'r');
    expect(treeSignature(first)).toEqual(treeSignature(other));
    expect(treeSignature(second)).toEqual(treeSignature(forest));
    expect(JSON.parse(localStorage.getItem(workspaceKey(CATALOG_KEY, 'r'))!)).toEqual(catalog);
    const queue = groupByDay([{ forest: first }, { forest: second }]);
    expect(queue.get('2026-12-18')?.map(entry => entry.node.title)).toEqual(['Private', 'Read']);
    const keys = [projectKey(first[0].id, 'main'), projectKey(second[0].id, 'r')];
    const graph = loadGraph(localStorage.getItem(GOALS_KEY));
    expect(graph.goals[3].projects).toEqual(keys);
    expect(graph.goals[4].projects).toEqual([keys[0]]);
    expect(graph.layout?.positions.map(p => p.key)).toEqual(keys);
    expect(graph.goals[3].title).toBe('Publish -->');
  });
}

it('rejects missing Markdown sections, tasks or map and prevents flattening a backup as a document', () => {
  const raw = backup('md');
  expect(() => importPlan(raw)).toThrow(/browser/);
  for (const broken of [raw.replace('## Empty', ''), raw.replace(/^  - .*$/m, ''), raw.split('<!--branchfold-goals:')[0]])
    expect(() => read(broken, 'md')).toThrow();
});
it('rejects ambiguous names, unknown roots and invalid trees', () => {
  const data = JSON.parse(backup('json'));
  data.workspaces[2].name = ' OTHER ';
  expect(() => read(JSON.stringify(data), 'json')).toThrow();
  data.workspaces.pop();
  data.goals[3].projects.push('missing');
  expect(() => read(JSON.stringify(data), 'json')).toThrow();
  data.goals[3].projects.pop();
  data.workspaces[0].nodes[0].children = null;
  expect(() => read(JSON.stringify(data), 'json')).toThrow();
});
it('refuses stale previews and rolls back partial writes if storage fills up', () => {
  const result = read(backup('json'), 'json');
  localStorage.clear();
  const current = loadWorkspaces(localStorage);
  const stale = previewRestore(result, current);
  saveForest(localStorage, forest);
  expect(() => stale.restore()).toThrow(/changed/);
  const before = JSON.stringify(localStorage);
  const preview = previewRestore(result, current);
  const save = Storage.prototype.setItem;
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function(this: Storage, key, value) {
    if (key === WORKSPACES_KEY) throw new Error('quota');
    save.call(this, key, value);
  });
  expect(() => preview.restore()).toThrow(/quota/);
  expect(JSON.stringify(localStorage)).toEqual(before);
});

it('keeps blank dated tasks and their memberships in all-workspace Markdown', () => {
  const empty = [{ id: 'a', title: '', done: false, children: [], metadata: { queueDate: '2026-12-18' } }];
  const result = read(browserExport(index, empty, catalog, true, full, 'md'), 'md');
  expect(treeSignature(result.workspaces[1].nodes)).toBe(treeSignature(empty));
  expect(result.graph.goals[3].projects).toHaveLength(2);
});

it('restores excluded goals and queue as empty while retaining tasks and tools', () => {
  const raw = browserExport(index, forest, catalog, true, { goals: false, queue: false }, 'md');
  const preview = previewRestore(read(raw, 'md'), index);
  expect(preview).toMatchObject({ goals: 0, queued: 0 });
  preview.restore();
  expect(loadGraph(localStorage.getItem(GOALS_KEY)).goals).toEqual([]);
  const [project] = loadForest(localStorage, 'r');
  expect(project.children[0]).toMatchObject({ title: 'Read', tool: 'VSCode' });
  expect(project.children[0].metadata).toEqual({ hidden: true, extra: 'keep' });
});

for (const format of ['md', 'json'] as const) {
  it(`filters deadline data separately from queue data in ${format}`, () => {
    for (const all of [true, false]) for (const deadlines of [true, false]) {
      const raw = browserExport(index, forest, catalog, all, { goals: true, queue: !deadlines, deadlines }, format);
      expect(raw.includes('deadlineDate')).toBe(deadlines);
      expect(raw.includes('deadlineOrder')).toBe(deadlines);
      expect(raw.includes('queueDate')).toBe(!deadlines);
      if (all) expect(previewRestore(read(raw, format), index).deadlines).toBe(deadlines ? 1 : 0);
    }
  });
}

it('backs up all saved workspaces, refreshes after edits and stops on request', async () => {
  vi.useFakeTimers();
  const write = vi.fn(async (_json: string) => {});
  const close = vi.fn(async () => {});
  const abort = vi.fn(async () => {});
  const getFileHandle = vi.fn(async () => ({ createWritable: async () => ({ write, close, abort }) }));
  const status = vi.fn();
  const stop = watchBackups({ getFileHandle } as unknown as FileSystemDirectoryHandle, status);
  try {
    await vi.advanceTimersByTimeAsync(0);
    expect(getFileHandle).toHaveBeenCalledWith(expect.stringMatching(/^branchfold-.*\.json$/), { create: true });
    const initial = read(write.mock.calls[0][0], 'json');
    expect(initial.graph).toEqual({ goals, layout });
    expect(initial.workspaces.map(w => w.nodes)).toEqual([other, forest, []]);
    expect(close).toHaveBeenCalledOnce();
    saveForest(localStorage, [], 'main');
    saveForest(localStorage, other, 'e');
    await vi.advanceTimersByTimeAsync(1000);
    expect(write).toHaveBeenCalledTimes(2);
    expect(getFileHandle).toHaveBeenCalledOnce();
    expect(read(write.mock.calls[1][0], 'json').workspaces.map(w => w.nodes)).toEqual([[], forest, other]);
    write.mockRejectedValueOnce(new Error('Disk full'));
    saveForest(localStorage, other, 'main');
    await vi.advanceTimersByTimeAsync(1000);
    expect(abort).toHaveBeenCalledOnce();
    expect(close).toHaveBeenCalledTimes(2);
    expect(status).toHaveBeenLastCalledWith(expect.stringContaining('Backup failed'));
    expect(loadForest(localStorage)).toEqual(other);
    stop();
    saveForest(localStorage, [], 'r');
    await vi.advanceTimersByTimeAsync(1500);
    expect(write).toHaveBeenCalledTimes(3);
  } finally { stop(); vi.useRealTimers(); }
});

it('keeps the previous JSON snapshot when a workspace cannot be read', () => {
  localStorage.setItem(WORKSPACES_KEY, 'broken');
  const getFileHandle = vi.fn();
  const status = vi.fn();
  const stop = watchBackups({ getFileHandle } as unknown as FileSystemDirectoryHandle, status);
  stop();
  expect(getFileHandle).not.toHaveBeenCalled();
  expect(status).toHaveBeenCalledWith(expect.stringContaining('Backup failed'));
});

it.each([100, 1200])('keeps edits pending when the previous close takes %i ms', async delay => {
  vi.useFakeTimers();
  let release!: () => void;
  const closing = new Promise<void>(resolve => { release = resolve; });
  const close = vi.fn(async () => {}).mockReturnValueOnce(closing);
  const write = vi.fn(async (_json: string) => {});
  const file = { createWritable: async () => ({ write, close }) };
  const status = vi.fn();
  const stop = watchBackups({ getFileHandle: async () => file } as unknown as FileSystemDirectoryHandle, status);
  try {
    await vi.advanceTimersByTimeAsync(0);
    expect(close).toHaveBeenCalledOnce();
    saveForest(localStorage, [], 'main');
    await vi.advanceTimersByTimeAsync(delay);
    release();
    await vi.advanceTimersByTimeAsync(0);
    if (delay < 1000) expect(status).toHaveBeenLastCalledWith('Backing up…');
    await vi.advanceTimersByTimeAsync(1000);
    expect(close).toHaveBeenCalledTimes(2);
    expect(read(write.mock.calls[1][0], 'json').workspaces[0].nodes).toEqual([]);
    expect(status.mock.calls.filter(([message]) => message === 'Backup up to date')).toHaveLength(1);
  } finally { stop(); vi.useRealTimers(); }
});

it.each(['create', 'close'])('blocks an outdated destination before file %s even without a notification', async phase => {
  vi.useFakeTimers();
  const close = vi.fn();
  const abort = vi.fn();
  let current = phase === 'close';
  const write = vi.fn(async () => { current = false; });
  const getFileHandle = vi.fn(async () => ({ createWritable: async () => ({ write, close, abort }) }));
  const status = vi.fn();
  const stop = watchBackups({ getFileHandle } as unknown as FileSystemDirectoryHandle, status, async action => {
    if (!current) return false;
    await action();
    return true;
  });
  try {
    await vi.advanceTimersByTimeAsync(0);
    if (phase === 'create') expect(getFileHandle).not.toHaveBeenCalled();
    else expect(abort).toHaveBeenCalledOnce();
    expect(close).not.toHaveBeenCalled();
    expect(status).not.toHaveBeenCalledWith('Backup up to date');
  } finally { stop(); vi.useRealTimers(); }
});

it('rechecks the folder after a missed stop and an edit undone before backup', async () => {
  vi.useFakeTimers();
  let current = true;
  const close = vi.fn();
  const file = { createWritable: async () => ({ write: vi.fn(), close }) };
  const status = vi.fn();
  const check = vi.fn(async (action: () => Promise<void>) => {
    if (!current) return false;
    await action();
    return true;
  });
  const stop = watchBackups({ getFileHandle: async () => file } as unknown as FileSystemDirectoryHandle, status, check);
  try {
    await vi.advanceTimersByTimeAsync(0);
    expect(status).toHaveBeenLastCalledWith('Backup up to date');
    status.mockClear();
    check.mockClear();
    current = false;
    saveForest(localStorage, [], 'main');
    saveForest(localStorage, other, 'main');
    await vi.advanceTimersByTimeAsync(1000);
    expect(check).toHaveBeenCalledOnce();
    expect(status).not.toHaveBeenCalledWith('Backup up to date');
    expect(close).toHaveBeenCalledOnce();
  } finally { stop(); vi.useRealTimers(); }
});
