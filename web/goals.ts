import { isMarked, type Forest } from './tree';

export type Goal = {
  id: string;
  title: string;
  level: number;
  parents: string[];
  projects: string[];
};
export const GOALS_KEY = 'branchfold.goals.v1';

// Imported backups can have identical task IDs in different browser workspaces.
export const projectKey = (id: string, workspace?: string) => workspace === undefined ? id : JSON.stringify([workspace, id]);

export function projectRoots(sources: { id?: string; name?: string; forest: Forest }[]) {
  let order = 0;
  return sources.flatMap(source => source.forest.map(node => ({
    order: order++,
    archived: isMarked(node, true),
    key: projectKey(node.id, source.id), workspace: source.id, name: source.name,
    id: node.id, title: node.title, done: node.done,
  })));
}

function ids(value: unknown): value is string[] {
  return Array.isArray(value) && value.every(id => typeof id === 'string' && id) && new Set(value).size === value.length;
}

export function readGoals(value: unknown, depth?: number): Goal[] {
  const invalid = new Error('Invalid goal map.');
  if (!Array.isArray(value)) throw invalid;
  const index = new Map<string, Goal>();
  for (const goal of value) {
    if (!goal || typeof goal.id !== 'string' || !goal.id || index.has(goal.id) ||
        typeof goal.title !== 'string' || !goal.title.trim() || !Number.isSafeInteger(goal.level) ||
        goal.level < 1 || !ids(goal.parents) || !ids(goal.projects)) throw invalid;
    index.set(goal.id, goal);
  }
  for (const goal of index.values()) {
    // A compact map reserves its final layer for projects, even with gaps.
    if (goal.level > (depth ?? 999)) throw invalid;
    for (const id of goal.parents) {
      const parent = index.get(id);
      if (!parent || parent.level >= goal.level || parent.projects.length) throw invalid;
    }
  }
  return value;
}

export function loadGoals(raw: string | null) {
  return loadGraph(raw).goals;
}

export function removeGoal(goals: Goal[], removed: Goal) {
  const rest = goals.filter(g => g !== removed);
  const closeGap = !rest.some(g => g.level === removed.level);
  return rest.map(g => ({ ...g, level: closeGap && g.level > removed.level ? g.level - 1 : g.level,
    parents: g.parents.filter(id => id !== removed.id) }));
}

const toggle = (ids: string[], id: string) => ids.includes(id) ? ids.filter(key => key !== id) : [...ids, id];

export function connectGoals(goals: Goal[], a: Goal, b: Goal) {
  const [parent, child] = a.level < b.level ? [a, b] : [b, a];
  if (child.level === parent.level || parent.projects.length || !goals.includes(parent)) return goals;
  return goals.map(g => g === child ? { ...g, parents: toggle(g.parents, parent.id) } : g);
}

export function connectProject(goals: Goal[], goal: Goal, key: string, roots: Set<string>) {
  if (!roots.has(key) || goals.some(g => g.parents.includes(goal.id))) return goals;
  return goals.map(g => g === goal ? { ...g, projects: toggle(g.projects, key) } : g);
}

// Goal order lives in the goals array. Only project positions need references
// into another tree. New roots join the preloaded column in source order.
export type Placement = { key: string; level: number; index: number };
export type Layout = { depth: number; home: number; positions: Placement[] };
export type Graph = { goals: Goal[]; layout?: Layout };
export type Project = ReturnType<typeof projectRoots>[number];
export type Card = { key: string; level: number; title: string } & (
  { goal: Goal; project?: never } | { project: Project; goal?: never }
);

export function readGraph(goals: unknown, layout?: Layout): Graph {
  if (layout === undefined) return { goals: readGoals(goals) };
  const valid = (level: number) => Number.isSafeInteger(level) && level > 0 && level <= layout.depth;
  if (!layout || !valid(layout.depth) || layout.depth > 1000 || !valid(layout.home) ||
      !Array.isArray(layout.positions) || !ids(layout.positions.map(p => p?.key)) ||
      layout.positions.some(p => !valid(p.level) || !Number.isSafeInteger(p.index) || p.index < 0)) {
    throw new Error('Invalid goal map.');
  }
  const result = readGoals(goals, layout.depth);
  const levels = new Map(layout.positions.map(p => [p.key, p.level]));
  for (const g of result) {
    if (g.projects.some(key => (levels.get(key) ?? layout.home) <= g.level)) throw new Error('Invalid goal map.');
  }
  return { goals: result, layout };
}

export function loadGraph(raw: string | null): Graph {
  const value = raw === null ? [] : JSON.parse(raw);
  return Array.isArray(value) ? readGraph(value) : readGraph(value.goals, value.layout);
}

export function columnsFor(graph: Graph, projects: Project[]) {
  const { goals, layout } = graph;
  const home = layout?.home ?? goals.reduce((max, g) => Math.max(max, g.level + 1), 2);
  const columns = Array.from({ length: layout?.depth ?? home }, (): Card[] => []);
  for (const goal of goals) columns[goal.level - 1].push({ key: 'g'+goal.id, level: goal.level, title: goal.title, goal });
  const remaining = new Map(projects.map(p => [p.key, p]));
  function place(project: Project, level: number, index: number) {
    columns[level - 1].splice(index, 0, { key: 'p'+project.key, level, title: project.title, project });
    remaining.delete(project.key);
  }
  for (const p of [...(layout?.positions ?? [])].sort((a,b) => a.index - b.index)) {
    const project = remaining.get(p.key);
    if (project) place(project, p.level, p.index);
  }
  for (const project of remaining.values()) place(project, home, columns[home - 1].length);
  return { columns, home };
}

// Resolve direction from the layers, regardless of which handle started the drag.
export function canConnect(goals: Goal[], a: Card, b: Card) {
  const [parent, child] = a.level < b.level ? [a, b] : [b, a];
  const goal = parent.goal;
  if (!goal || parent.level === child.level) return false;
  return child.goal ? !goal.projects.length
    : !goals.some(g => g.parents.includes(goal.id));
}

export function toggleLink(graph: Graph, a: Card, b: Card) {
  if (!canConnect(graph.goals, a, b)) return graph;
  const [parent, child] = a.level < b.level ? [a, b] : [b, a];
  const goals = child.goal ? connectGoals(graph.goals, parent.goal!, child.goal)
    : connectProject(graph.goals, parent.goal!, child.project.key, new Set([child.project.key]));
  return { ...graph, goals };
}

export function arrange(graph: Graph, columns: Card[][], home: number): Graph {
  // Ordinary goal edits need no per-project metadata in the default column.
  let previous = -1;
  const customHome = columns[home - 1].some(card => {
    if (!card.project) return previous >= 0;
    const outOfOrder = card.project.order < previous;
    previous = card.project.order;
    return outOfOrder;
  });
  const levels = new Map<string, number>();
  const positions: Placement[] = [];
  columns.forEach((rows, i) => rows.forEach((card, index) => {
    levels.set(card.key, i + 1);
    if (card.project && (customHome || i + 1 !== home)) positions.push({ key: card.project.key, level: i + 1, index });
  }));
  // Temporarily unavailable roots can reappear after undo or a storage refresh.
  for (const p of graph.layout?.positions ?? []) if (!levels.has('p'+p.key)) {
    const level = graph.layout && p.level === graph.layout.home ? home : p.level;
    positions.push({ ...p, level });
    levels.set('p'+p.key, level);
  }
  const goals = columns.flat().flatMap(card => {
    if (!card.goal) return [];
    const level = levels.get(card.key)!;
    return [{ ...card.goal, level,
      parents: card.goal.parents.filter(id => (levels.get('g'+id) ?? level) < level),
      projects: card.goal.projects.filter(key => (levels.get('p'+key) ?? home) > level),
    }];
  });
  const depth = columns.length;
  const natural = depth >= 2 && home === depth && !positions.length && columns[home - 1].every(c => c.project) &&
    columns.slice(0, -1).every(col => col.length || depth === 2);
  return natural ? { goals } : { goals, layout: { depth, home, positions } };
}

// Slot is measured before removal, including the gap after the last card.
export function placeCard(graph: Graph, columns: Card[][], home: number, card: Card, level: number, slot: number) {
  const rows = columns[level - 1];
  const before = columns[card.level - 1]?.indexOf(card) ?? -1;
  if (!rows || before < 0 || slot < 0 || slot > rows.length) return graph;
  const index = slot - Number(level === card.level && before < slot);
  if (card.level === level && before === index) return graph;
  const next = columns.map(col => col.slice());
  next[card.level - 1].splice(before, 1);
  next[level - 1].splice(index, 0, card);
  return arrange(graph, next, home);
}
