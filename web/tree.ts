import { validToolName, validTools, uniqueTools } from './toolAnnotation';
export interface TaskNode {
  id: string;
  title: string;
  metadata?: Record<string, unknown>;
  tool?: string;
  tools?: string[];
  done: boolean;
  children: TaskNode[];
}
// Array position is the explicit sibling order; nesting determines parentage.
export type Forest = TaskNode[];

export function addNode(forest: Forest, parentId: string | null, id: string): Forest {
  const node: TaskNode = { id, title: '', done: false, children: [] };
  if (parentId === null) return [...forest, node];
  return updateNode(forest, parentId, parent => ({ ...parent, children: [...parent.children, node] }));
}

export function updateNode(forest: Forest, id: string, update: (node: TaskNode) => TaskNode): Forest {
  return forest.map(node => node.id === id ? update(node) : {
    ...node, children: updateNode(node.children, id, update),
  });
}

// Checking cascades down; reopening changes only the explicitly selected task.
export function toggleCompletion(forest: Forest, id: string): Forest {
  const target = findNode(forest, id);
  if (!target) return forest;
  const complete = (node: TaskNode): TaskNode => ({ ...node, done: true, children: node.children.map(complete) });
  return updateNode(forest, id, node => node.done ? { ...clearVisibility(node), done: false } : complete(node));
}

function clearVisibility(node: TaskNode): TaskNode {
  const { metadata, ...rest } = node;
  if (!metadata) return node;
  const fields = { ...metadata };
  if (fields.archived === true) delete fields.archived;
  if (fields.hidden === true) delete fields.hidden;
  return Object.keys(fields).length ? { ...rest, metadata: fields } : rest;
}

export function visibilityKey(node: TaskNode, project: boolean) {
  if (!project) return node.done ? 'hidden' : undefined;
  // An archived leaf can gain children while "Show all" is enabled. Keep Unarchive available.
  return node.done || !node.children.length || node.metadata?.archived === true ? 'archived' : undefined;
}

export function isMarked(node: TaskNode, project: boolean) {
  return project ? node.metadata?.archived === true : node.done && node.metadata?.hidden === true;
}

export function toggleVisibility(forest: Forest, id: string): Forest {
  const node = findNode(forest, id);
  if (!node) return forest;
  const key = visibilityKey(node, forest.includes(node));
  if (!key) return forest;
  const clean = clearVisibility(node);
  return updateNode(forest, id, () => node.metadata?.[key] === true ? clean :
    { ...clean, metadata: { ...clean.metadata, [key]: true } });
}

export function parseForest(raw: string): Forest {
  const data: unknown = JSON.parse(raw);
  if (!data || typeof data !== 'object' || !('version' in data) || data.version !== 1 || !('nodes' in data)) {
    throw new Error('Unsupported backup format.');
  }
  const ids = new Set<string>();
  function valid(nodes: unknown): nodes is Forest {
    return Array.isArray(nodes) && nodes.every(node => {
      if (!node || typeof node !== 'object' || typeof node.id !== 'string' || !node.id ||
          ('metadata' in node && (!node.metadata || typeof node.metadata !== 'object' || Array.isArray(node.metadata))) || ('tools' in node && (!validTools(node.tools) || 'tool' in node)) || ('tool' in node && !validToolName(node.tool)) || ids.has(node.id) || typeof node.title !== 'string' || typeof node.done !== 'boolean') return false;
      if ('tool' in node && typeof node.tool === 'string') node.tool = node.tool.trim();
      if ('tools' in node && validTools(node.tools)) node.tools = uniqueTools(node.tools);
      delete node.deadline;
      if (node.metadata) delete node.metadata.deadline;
      ids.add(node.id);
      return valid(node.children);
    });
  }
  if (!valid(data.nodes)) throw new Error('Invalid task tree.');
  return data.nodes;
}

export function serializeForest(nodes: Forest): string {
  return JSON.stringify({ version: 1, nodes }, null, 2);
}

export function findNode(forest: Forest, id: string): TaskNode | undefined {
  for (const node of forest) {
    if (node.id === id) return node;
    const found = findNode(node.children, id);
    if (found) return found;
  }
}

export function nodeLocation(forest: Forest, id: string, parentId: string | null = null):
  { siblings: Forest; index: number; parentId: string | null } | undefined {
  for (let index = 0; index < forest.length; index++) {
    if (forest[index].id === id) return { siblings: forest, index, parentId };
    const found = nodeLocation(forest[index].children, id, forest[index].id);
    if (found) return found;
  }
}

export function deleteNode(forest: Forest, id: string): Forest {
  if (!findNode(forest, id)) return forest;
  return forest.filter(node => node.id !== id).map(node => ({ ...node, children: deleteNode(node.children, id) }));
}

// index is the insertion position in the destination AFTER removing the source.
export function moveNode(forest: Forest, id: string, parentId: string | null, index: number): Forest {
  const node = findNode(forest, id);
  if (!node || parentId === id || (parentId !== null &&
      (!findNode(forest, parentId) || findNode(node.children, parentId)))) return forest;
  const removed = deleteNode(forest, id);
  const destination = parentId === null ? removed : findNode(removed, parentId)!.children;
  if (!Number.isInteger(index) || index < 0 || index > destination.length) return forest;
  const children = [...destination.slice(0, index), node, ...destination.slice(index)];
  return parentId === null ? children : updateNode(removed, parentId, parent => ({ ...parent, children }));
}

export type OutlineMove = 'up' | 'down' | 'indent' | 'outdent';
export function outlineMove(forest: Forest, row: string, direction: OutlineMove, outline = forest,
  taskId: (row: string) => string = id => id): Forest {
  const location = nodeLocation(outline, row);
  if (!location) return forest;
  const id = taskId(row);
  const { siblings, index, parentId } = location;
  if (direction === 'up') return index > 0 ? moveRelative(forest, id, taskId(siblings[index - 1].id), 'before') : forest;
  if (direction === 'down') return index < siblings.length - 1 ? moveRelative(forest, id, taskId(siblings[index + 1].id), 'after') : forest;
  if (direction === 'indent') {
    if (!index) return forest;
    const previous = taskId(siblings[index - 1].id);
    return moveNode(forest, id, previous, findNode(forest, previous)!.children.length);
  }
  if (parentId === null) return forest;
  const parent = nodeLocation(forest, taskId(parentId))!;
  return moveNode(forest, id, parent.parentId, parent.index + 1);
}

export type DropPosition = 'before' | 'after' | 'inside';
export function moveRelative(forest: Forest, id: string, targetId: string, position: DropPosition): Forest {
  const source = findNode(forest, id);
  if (!source || id === targetId || findNode(source.children, targetId)) return forest;
  // Resolve the target after removal so same-parent moves have correct indices.
  const remaining = deleteNode(forest, id);
  const target = nodeLocation(remaining, targetId);
  if (!target) return forest;
  if (position === 'inside') return moveNode(forest, id, targetId, 0);
  return moveNode(forest, id, target.parentId, target.index + (position === 'after' ? 1 : 0));
}

export function nodePath(forest: Forest, id: string): TaskNode[] {
  for (const node of forest) {
    if (node.id === id) return [node];
    const childPath = nodePath(node.children, id);
    if (childPath.length) return [node, ...childPath];
  }
  return [];
}

export function visibleNodes(forest: Forest, collapsed: ReadonlySet<string>): TaskNode[] {
  return forest.flatMap(node => [node, ...(collapsed.has(node.id) ? [] : visibleNodes(node.children, collapsed))]);
}
