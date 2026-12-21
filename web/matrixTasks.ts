import { dateFor, queueTags } from './queue';
import { nodePath, updateNode, type Forest, type TaskNode } from './tree';

export const quadrants = {
  do: ['Do first', 'Important', 'Urgent'],
  schedule: ['Schedule', 'Important', 'Not urgent'],
  delegate: ['Delegate', 'Not important', 'Urgent'],
  aside: ['Set aside', 'Not important', 'Not urgent'],
} as const;
export type Group = keyof typeof quadrants;
export const groups = Object.keys(quadrants) as Group[];

function legacyGroup(value: unknown): value is Group {
  return typeof value === 'string' && Object.hasOwn(quadrants, value);
}

function assignment({ metadata }: TaskNode): Group | undefined {
  const { urgent, important, matrix } = metadata ?? {};
  if (typeof urgent === 'boolean' && typeof important === 'boolean') {
    return important ? urgent ? 'do' : 'schedule' : urgent ? 'delegate' : 'aside';
  }
  // Read the original prototype without rewriting an imported document.
  if (legacyGroup(matrix)) return matrix;
}

export function earliestDeadline(ancestor: string | undefined, day: string | undefined) {
  return day && (!ancestor || day < ancestor) ? day : ancestor;
}

type Context = { tags: readonly string[]; group?: Group; owner?: string; ancestorDeadline?: string };

// Resolve inheritance before projecting dates or hiding completed branches.
export function taskContexts(forest: Forest) {
  const contexts = new Map<string, Context>();
  function visit(node: TaskNode, parent?: Context, ancestorDeadline?: string) {
    const group = parent?.group ?? assignment(node);
    const owner = parent?.owner ?? (group && node.id);
    const context = { group, owner, ancestorDeadline, tags: queueTags(node, parent?.tags) };
    contexts.set(node.id, context);
    const due = dateFor(node, 'deadlines');
    const earliest = earliestDeadline(ancestorDeadline, due);
    node.children.forEach(child => visit(child, context, earliest));
  }
  forest.forEach(root => visit(root));
  return contexts;
}

export function classify(forest: Forest, id: string, target?: Group) {
  const path = nodePath(forest, id);
  const task = path.at(-1);
  if (!task || (target && task.done && !assignment(task)) || path.slice(0, -1).some(assignment)) return forest;
  if (assignment(task) === target) return forest;
  function clear(task: TaskNode): TaskNode {
    const { metadata, ...node } = task;
    const fields = { ...metadata };
    if (typeof fields.urgent === 'boolean' && typeof fields.important === 'boolean') {
      delete fields.urgent;
      delete fields.important;
    }
    if (legacyGroup(fields.matrix)) delete fields.matrix;
    if (typeof fields.matrixOrder === 'number') delete fields.matrixOrder;
    return { ...node, children: node.children.map(clear), ...(Object.keys(fields).length ? { metadata: fields } : {}) };
  }
  return updateNode(forest, id, node => {
    const root = clear(node);
    if (target) root.metadata = {
      ...root.metadata,
      urgent: target === 'do' || target === 'delegate',
      important: target === 'do' || target === 'schedule',
    };
    return root;
  });
}

export type MatrixRows = Record<Group, Forest>;

// Deduplicate tasks that also appear under a dated ancestor. Keep completed
// rows from the source view available for reopening.
export function matrixRows(left: Forest, taskId: (row: string) => string, contexts: Map<string, Context>) {
  const rows: MatrixRows = { do: [], schedule: [], delegate: [], aside: [] };
  const candidates = new Map<string, TaskNode>();
  const nested = new Set<string>();
  function collect(node: TaskNode, hasParent: boolean) {
    const id = taskId(node.id);
    if (hasParent) nested.add(id);
    if (candidates.has(id)) return;
    const assigned = !!contexts.get(id)?.group;
    if (assigned) candidates.set(id, node);
    node.children.forEach(child => collect(child, assigned));
  }
  left.forEach(root => collect(root, false));
  for (const [id, node] of candidates) {
    if (!nested.has(id)) rows[contexts.get(id)!.group!].push(node);
  }
  for (const group of groups) rows[group].sort((a, b) => rank(a) - rank(b));
  return rows;
}

function rank(node: TaskNode) {
  const value = node.metadata?.matrixOrder;
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

// Order projected roots without reparenting tasks or reordering the outline.
export function reorderRoots(forest: Forest, roots: string[], id: string, slot: number) {
  const from = roots.indexOf(id);
  if (from < 0 || slot === from || slot === from + 1) return forest;
  const ordered = roots.filter(item => item !== id);
  ordered.splice(slot > from ? slot - 1 : slot, 0, roots[from]);
  const ranks = new Map(ordered.map((item, i) => [item, i + 1]));
  function visit(node: TaskNode): TaskNode {
    const order = ranks.get(node.id);
    if (order) return { ...node, metadata: { ...node.metadata, matrixOrder: order } };
    return { ...node, children: node.children.map(visit) };
  }
  return forest.map(visit);
}
