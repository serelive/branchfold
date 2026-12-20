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
  if (!task || (target && task.done) || path.slice(0, -1).some(assignment)) return forest;
  if (assignment(task) === target) return forest;
  function clear(task: TaskNode): TaskNode {
    const { metadata, ...node } = task;
    const fields = { ...metadata };
    if (typeof fields.urgent === 'boolean' && typeof fields.important === 'boolean') {
      delete fields.urgent;
      delete fields.important;
    }
    if (legacyGroup(fields.matrix)) delete fields.matrix;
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

// Keep one row per unfinished task, even if Deadlines repeats a child under
// several dated ancestors. Folds in a quadrant are independent of the source.
export function matrixRows(left: Forest, taskId: (row: string) => string, prefix: string, contexts: Map<string, Context>) {
  const rows: MatrixRows = { do: [], schedule: [], delegate: [], aside: [] };
  const candidates = new Map<string, TaskNode>();
  const nested = new Set<string>();
  function collect(node: TaskNode, hasParent: boolean) {
    const id = taskId(node.id);
    const eligible = !node.done && !!contexts.get(id)?.group;
    if (eligible && hasParent) nested.add(id);
    if (candidates.has(id)) return;
    if (eligible) candidates.set(id, node);
    node.children.forEach(child => collect(child, eligible));
  }
  left.forEach(root => collect(root, false));
  function project(node: TaskNode): TaskNode {
    return { ...node, id: prefix + taskId(node.id), children: node.children.filter(child => !child.done).map(project) };
  }
  for (const [id, node] of candidates) {
    if (!nested.has(id)) rows[contexts.get(id)!.group!].push(project(node));
  }
  return rows;
}
