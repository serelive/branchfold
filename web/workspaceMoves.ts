import { GOALS_KEY, loadGraph, projectKey } from './goals';
import type { QueueChanges } from './queue';
import { completedBranches } from './outlineOperations';
import { selectedRoots } from './selection';
import { applyWrites, loadForest, loadWorkspaces, workspaceKey, STORAGE_KEY, type Workspaces } from './storage';
import { deleteNode, findNode, serializeForest, visibleNodes, type Forest } from './tree';

export type Snapshot = {
  forest: Forest;
  viewRootId: string | null;
  collapsed: Set<string>;
  selectedId: string | null;
  selectedIds: Set<string>;
  selectionAnchor: string | null;
};
type ProjectMove = [string, string];
type Move = { from: string; to: string; projects: ProjectMove[] } | { workspaces: string[] };
export type HistoryEntry = Snapshot & { move?: Move };
export type Session = {
  current: Snapshot;
  past: HistoryEntry[];
  future: HistoryEntry[];
  display?: { directoryGuides: boolean; leafDrawings: boolean; uncheckedBars: boolean; expandedBars: boolean; ancestorTitles: boolean };
};

function select(forest: Forest, ids: string[], collapsed: Set<string>, viewRootId: string | null = null): Snapshot {
  const selectedId = ids[0] ?? null;
  return { forest, collapsed, viewRootId, selectedId, selectedIds: new Set(ids), selectionAnchor: selectedId };
}

function openSession(forest: Forest): Session {
  const collapsed = completedBranches(forest);
  const first = visibleNodes(forest, collapsed).find(n => !n.done && !n.children.length) ?? forest[0];
  return { current: select(forest, first ? [first.id] : [], collapsed), past: [], future: [] };
}

type SessionEdit = { id: string; before: Session; after: Session };

// Validate all affected trees before writing. For transfers put the receiving
// side first so an interruption cannot remove the only copy of a subtree.
function saveEdits(index: Workspaces, sessions: Map<string, Session>, edits: SessionEdit[], projects?: ProjectMove[]) {
  const { spaces } = loadWorkspaces(localStorage);
  if (JSON.stringify(spaces) !== JSON.stringify(index.spaces)) throw new Error('Workspace list changed.');
  // A move between projected roots can start in any workspace. Save the
  // receiving forest first, including on undo and redo.
  function growth({ before, after }: SessionEdit) {
    return visibleNodes(after.current.forest, new Set()).length - visibleNodes(before.current.forest, new Set()).length;
  }
  const ordered = edits.length > 1 ? [...edits].sort((a, b) => growth(b) - growth(a)) : edits;
  const writes = ordered.flatMap(({ id, before, after }) => {
    if (!spaces.some(space => space.id === id) ||
        serializeForest(loadForest(localStorage, id)) !== serializeForest(before.current.forest)) {
      throw new Error('Workspace changed.');
    }
    if (before.current.forest === after.current.forest) return [];
    const key = workspaceKey(STORAGE_KEY, id);
    return { key, original: localStorage.getItem(key), value: serializeForest(after.current.forest) };
  });
  if (projects?.length) {
    const original = localStorage.getItem(GOALS_KEY);
    if (original) {
      const keys = new Map(projects);
      const { goals, layout } = loadGraph(original);
      if (goals.some(g => g.projects.some(key => keys.has(key))) || layout?.positions.some(p => keys.has(p.key))) {
        const updated = goals.map(goal => ({ ...goal,
          projects: [...new Set(goal.projects.map(key => keys.get(key) ?? key))],
        }));
        if (layout) {
          layout.positions = layout.positions.filter(p => !projects.some(([from, to]) => to === p.key && from !== to))
            .map(p => ({ ...p, key: keys.get(p.key) ?? p.key }));
        }
        writes.push({ key: GOALS_KEY, original, value: JSON.stringify(layout ? { goals: updated, layout } : updated) });
      }
    }
  }
  applyWrites(writes);
  for (const { id, after } of edits) if (id !== index.active) sessions.set(id, after);
  return edits.find(edit => edit.id === index.active)!.after;
}

function record(session: Session, current: Snapshot, move: Move): Session {
  return { ...session, current, past: [...session.past, { ...session.current, move }].slice(-100), future: [] };
}

function resume(cached: Session | undefined, forest: Forest) {
  return cached && serializeForest(cached.current.forest) === serializeForest(forest) ? cached : openSession(forest);
}

// Queue, Gantt and combined outline edits share one undo step across workspaces.
export function editWorkspaces(index: Workspaces, sessions: Map<string, Session>, active: Session, changes: QueueChanges, typing = false) {
  const edits = new Map([[index.active, { before: active, forest: active.current.forest }]]);
  for (const [source, forest] of changes) {
    const id = source.id!;
    const before = id === index.active ? active : resume(sessions.get(id), source.forest);
    edits.set(id, { before, forest });
  }
  const move = { workspaces: [...edits.keys()] };
  const last = active.past.at(-1)?.move;
  const extend = typing && last && 'workspaces' in last && last.workspaces.length === edits.size &&
    last.workspaces.every(id => edits.get(id)?.before.past.at(-1)?.move === last);
  return saveEdits(index, sessions, [...edits].map(([id, { before, forest }]) => ({
    id, before, after: extend ? { ...before, current: { ...before.current, forest } } :
      record(before, { ...before.current, forest }, move),
  })));
}

export function moveAcross(index: Workspaces, sessions: Map<string, Session>, source: Session, to: string, ids: Set<string>): Session {
  const from = index.active;
  const { forest, viewRootId, collapsed } = source.current;
  const roots = selectedRoots(forest, ids);
  if (!roots.length || !index.spaces.some(s => s.id === to)) throw new Error('Invalid move.');
  const existing = loadForest(localStorage, to);
  const target = resume(sessions.get(to), existing);
  const used = new Set(visibleNodes(existing, new Set()).map(node => node.id));
  // Two workspaces can contain the same imported JSON IDs.
  const unique = (nodes: Forest): Forest => nodes.map(node => ({
    ...node, id: used.has(node.id) ? crypto.randomUUID() : node.id, children: unique(node.children),
  }));
  const incoming = unique(roots);
  const remaining = roots.reduce((tree, root) => deleteNode(tree, root.id), forest);
  const scope = viewRootId ? findNode(remaining, viewRootId) : null;
  const visible = visibleNodes(scope ? [scope] : remaining, collapsed);
  const oldScope = viewRootId ? findNode(forest, viewRootId) : null;
  const position = visibleNodes(oldScope ? [oldScope] : forest, collapsed).findIndex(n => n.id === roots[0].id);
  const next = visible[position] ?? visible.at(-1);
  const projects: ProjectMove[] = roots.map((node, i) => [projectKey(node.id, from), projectKey(incoming[i].id, to)]);
  const move = { from, to, projects };
  const left = record(source, select(remaining, next ? [next.id] : [], collapsed, scope?.id ?? null), move);
  const right = record(target, select([...existing, ...incoming], incoming.map(n => n.id),
    new Set([...target.current.collapsed, ...completedBranches(incoming)])), move);
  return saveEdits(index, sessions, [
    { id: to, before: target, after: right },
    { id: from, before: source, after: left },
  ], projects);
}

export function stepHistory(session: Session, direction: 'undo' | 'redo'): Session {
  const { past, future, current } = session;
  const undo = direction === 'undo';
  const { move, ...next } = (undo ? past : future).at(-1)!;
  const inverse = { ...current, move };
  return { ...session, current: next,
    past: undo ? past.slice(0, -1) : [...past, inverse].slice(-100),
    future: undo ? [...future, inverse] : future.slice(0, -1) };
}

// Matching entries share one move object within this tab. Never rewind over
// later edits in the other workspace, even when its task IDs still match.
export function restoreMove(index: Workspaces, sessions: Map<string, Session>, current: Session, direction: 'undo' | 'redo'): Session {
  const stack = direction === 'undo' ? 'past' : 'future';
  const move = current[stack].at(-1)!.move!;
  const ids = 'workspaces' in move ? move.workspaces :
    direction === 'undo' ? [move.from, move.to] : [move.to, move.from];
  const projects = 'projects' in move ? move.projects.map(([a, b]): ProjectMove => direction === 'undo' ? [b, a] : [a, b]) : undefined;
  return saveEdits(index, sessions, ids.map(id => {
    const before = id === index.active ? current : sessions.get(id);
    if (!before || before[stack].at(-1)?.move !== move) throw new Error('History changed.');
    return { id, before, after: stepHistory(before, direction) };
  }), projects);
}
