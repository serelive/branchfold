import { groupByDay, type QueueChanges, type QueueEntry, type QueueSource } from './queue';
import { findNode, serializeForest, visibleNodes, type Forest, type TaskNode } from './tree';

export type WorkspaceView = 'all' | 'deadlines';

// Operations run on one complete forest. Imported workspaces may reuse IDs,
// so disambiguate collisions in memory and restore native IDs before saving.
export function workspaceView(sources: QueueSource[], view: WorkspaceView) {
  const entries = new Map<string, QueueEntry>();
  const reserved = new Set<string>();
  const duplicates = new Set<string>();
  for (const source of sources) {
    for (const node of visibleNodes(source.forest, new Set())) {
      if (reserved.has(node.id)) duplicates.add(node.id);
      reserved.add(node.id);
    }
  }
  function join(source: QueueSource, nodes: Forest): Forest {
    return nodes.map(node => {
      let id = node.id;
      if (duplicates.has(id)) {
        id = JSON.stringify([source.id, id]);
        while (reserved.has(id)) id += '_';
        reserved.add(id);
      }
      entries.set(id, { source, node });
      return { ...node, id, children: join(source, node.children) };
    });
  }
  const forest = sources.flatMap(source => join(source, source.forest));

  // A dated child has one row per dated ancestor plus a root row of its own.
  // The row key keeps focus and folding local to that appearance.
  const repeated = view === 'deadlines';
  const taskId = (row: string): string => repeated ? JSON.parse(row)[1] : row;
  const rowId = (id: string, context: string): string =>
    repeated ? JSON.stringify([JSON.parse(context)[0], id]) : id;
  function project(nodes: Forest, previewId?: string): Forest {
    if (!repeated) return nodes;
    // Keep every copy under the pointer until the completion is committed.
    const preview = previewId && findNode(nodes, previewId);
    const checking = new Set(preview ? visibleNodes([preview], new Set()).map(node => node.id) : []);
    const days = groupByDay([{ forest: nodes }], 'deadlines');
    const ordered = [...days.keys()].sort().flatMap(day => days.get(day)!);
    return ordered.filter(({ node }) => !node.done).map(({ node: root }) => {
      const visit = (node: TaskNode): TaskNode => ({
        ...node, id: JSON.stringify([root.id, node.id]), done: checking.has(node.id),
        children: node.children.filter(child => !child.done).map(visit),
      });
      return visit(root);
    });
  }

  function changes(next: Forest): QueueChanges {
    if (next.length !== forest.length || next.some((root, i) => root.id !== forest[i].id)) {
      throw new Error('Workspace roots changed.');
    }
    const edits: QueueChanges = new Map();
    let start = 0;
    for (const source of sources) {
      const roots = next.slice(start, start + source.forest.length);
      start += source.forest.length;
      const used = new Set(visibleNodes(roots, new Set()).flatMap(node => {
        const original = entries.get(node.id);
        return original?.source === source ? [original.node.id] : [];
      }));
      function native(node: TaskNode): TaskNode {
        const original = entries.get(node.id);
        let id = original?.node.id ?? node.id;
        if (original?.source !== source) {
          if (used.has(id)) id = crypto.randomUUID();
          used.add(id);
        }
        return { ...node, id, children: node.children.map(native) };
      }
      const result = roots.map(native);
      if (serializeForest(result) !== serializeForest(source.forest)) edits.set(source, result);
    }
    return edits;
  }
  return { forest, entries, taskId, rowId, project, changes };
}
