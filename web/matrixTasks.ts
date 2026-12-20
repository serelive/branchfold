import type { QueueEntry, QueueSource } from './queue';
import { updateNode, type TaskNode } from './tree';

export const quadrants = {
  do: ['Do first', 'Important', 'Urgent'],
  schedule: ['Schedule', 'Important', 'Not urgent'],
  delegate: ['Delegate', 'Not important', 'Urgent'],
  aside: ['Set aside', 'Not important', 'Not urgent'],
} as const;
export type Group = 'unsorted' | keyof typeof quadrants;
export type MatrixEntry = QueueEntry & { key: string; context: string; group: Group };

export function matrixEntries(sources: QueueSource[]) {
  const entries: MatrixEntry[] = [];
  for (const source of sources) {
    function visit(node: TaskNode, context: string) {
      if (!node.done) {
        const value = node.metadata?.matrix;
        const group = typeof value === 'string' && Object.hasOwn(quadrants, value)
          ? value as keyof typeof quadrants : 'unsorted';
        entries.push({ source, node, context, group, key: JSON.stringify([source.id, node.id]) });
      }
      // A descendant can be reopened independently of its parent.
      const path = [context, node.title].filter(Boolean).join(' / ');
      node.children.forEach(child => visit(child, path));
    }
    source.forest.forEach(root => visit(root, source.name ?? ''));
  }
  return entries;
}

export function classify({ source, node, group }: MatrixEntry, target: Group) {
  if (target === group) return source.forest;
  return updateNode(source.forest, node.id, ({ metadata, ...task }) => {
    const fields = { ...metadata };
    if (target === 'unsorted') delete fields.matrix;
    else fields.matrix = target;
    return Object.keys(fields).length ? { ...task, metadata: fields } : task;
  });
}
