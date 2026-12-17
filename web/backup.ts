import { exportPlan, importPlan, isWorkspaceBackup, parsePlan, serializePlan } from './goalDocument';
import { GOALS_KEY, loadGraph, projectKey, readGraph, type Graph } from './goals';
import { encodeMetadata, escapeTitle, exportMarkdown } from './markdown';
import { dateFor, queueDate } from './queue';
import { applyWrites, loadForest, loadWorkspaces, validateWorkspaces, workspaceKey, STORAGE_KEY, WORKSPACES_KEY, type Workspaces } from './storage';
import { CATALOG_KEY, loadCatalog, type ToolCatalog } from './toolCatalog';
import { validToolName } from './toolAnnotation';
import { parseForest, serializeForest, visibleNodes, type Forest } from './tree';

type Options = { goals: boolean; queue: boolean; deadlines?: boolean };
type Space = { id: string; name: string; nodes: Forest; catalog: ToolCatalog };
type Backup = { active: string; workspaces: Space[]; graph: Graph };
type Format = 'md' | 'json';
type Section = Omit<Space, 'nodes'> & { roots: number; tasks: number };

// Filter copies only. The live tree, queue, and map remain available after export.
export function exportNodes(nodes: Forest, options: Options): Forest {
  if (options.goals && options.queue && options.deadlines !== false) return nodes;
  return nodes.map(({ children, metadata, ...node }) => {
    const fields = { ...metadata };
    if (!options.queue) { delete fields.queueDate; delete fields.queueOrder; delete fields.queueTag; delete fields.plannedEndDate; delete fields.queueTime; delete fields.plannedEndTime; }
    if (options.deadlines === false) { delete fields.deadlineDate; delete fields.deadlineOrder; }
    if (!options.goals) { delete fields.goalIds; delete fields.goalPosition; }
    return { ...node, ...(Object.keys(fields).length ? { metadata: fields } : {}), children: exportNodes(children, options) };
  });
}

// Browser links include a workspace ID. A portable single tree uses its own root IDs.
function projectGraph(graph: Graph, keys: Map<string, string>, ancestorsOnly: boolean): Graph {
  const goals = graph.goals.map(goal => ({ ...goal,
    projects: goal.projects.filter(key => keys.has(key)).map(key => keys.get(key)!),
  }));
  let included = goals;
  if (ancestorsOnly) {
    const keep = new Set(goals.filter(g => g.projects.length).map(g => g.id));
    const byId = new Map(goals.map(g => [g.id, g]));
    for (const id of keep) for (const parent of byId.get(id)!.parents) keep.add(parent);
    if (!keep.size) return { goals: [] };
    included = goals.filter(g => keep.has(g.id));
  }
  const layout = graph.layout && { ...graph.layout, positions: graph.layout.positions
    .filter(p => keys.has(p.key)).map(p => ({ ...p, key: keys.get(p.key)! })) };
  return readGraph(included, layout);
}

export function browserExport(index: Workspaces, forest: Forest, catalog: ToolCatalog,
  all: boolean, options: Options, format: Format): string {
  const graph = options.goals ? loadGraph(localStorage.getItem(GOALS_KEY)) : { goals: [] };
  if (!all) {
    const keys = new Map(forest.map(n => [projectKey(n.id, index.active), n.id]));
    const { goals, layout } = projectGraph(graph, keys, true);
    const nodes = exportNodes(forest, options);
    return format === 'md' ? exportPlan(nodes, goals, layout) : serializePlan(nodes, goals, layout);
  }

  if (JSON.stringify(loadWorkspaces(localStorage).spaces) !== JSON.stringify(index.spaces))
    throw new Error('Workspace list changed. Reload before exporting.');
  const workspaces = index.spaces.map(space => {
    const active = space.id === index.active;
    const nodes = exportNodes(active ? forest : loadForest(localStorage, space.id), options);
    return { ...space, nodes, catalog: active ? catalog : loadCatalog(nodes, workspaceKey(CATALOG_KEY, space.id)) };
  });
  // Qualify roots only for the combined Markdown writer. JSON keeps each tree's IDs intact.
  const roots = workspaces.flatMap(s => s.nodes.map(n => ({ ...n, id: projectKey(n.id, s.id) })));
  const { goals, layout } = projectGraph(graph, new Map(roots.map(n => [n.id, n.id])), false);
  const header = { version: 2, active: index.active };
  if (format === 'json') return JSON.stringify({ ...header, workspaces, ...(options.goals ? { goals, layout } : {}) }, null, 2);
  const manifest = { ...header, goalCount: goals.length, hasLayout: !!layout,
    workspaces: workspaces.map(({ nodes, ...s }) => ({ ...s, roots: nodes.length, tasks: visibleNodes(nodes, new Set()).length })) };
  return exportPlan(roots, goals, layout, annotated => {
    let offset = 0;
    const sections = workspaces.map(({ name, nodes }) => {
      const section = annotated.slice(offset, offset + nodes.length);
      offset += nodes.length;
      return '## ' + escapeTitle(name) + '\n\n' + exportMarkdown(section);
    });
    return '<!--branchfold-workspaces:' + encodeMetadata(manifest) + '-->\n\n' + sections.join('\n');
  });
}

function validateBackup(backup: Backup) {
  validateWorkspaces({ active: backup.active, spaces: backup.workspaces });
  const keys = new Set<string>();
  for (const { id, nodes, catalog } of backup.workspaces) {
    if (!Array.isArray(catalog?.names) || !catalog.names.every(validToolName) || typeof catalog.manual !== 'boolean')
      throw new Error('Invalid tool list.');
    for (const root of nodes) keys.add(projectKey(root.id, id));
  }
  if (backup.graph.goals.some(g => g.projects.some(k => !keys.has(k))) ||
    backup.graph.layout?.positions.some(p => !keys.has(p.key))) throw new Error('Invalid goal map.');
  return backup;
}

export function readBackupFile(raw: string, format: Format, size = 0) {
  function checkTreeSize() {
    if (size > 2 * 1024 * 1024) throw new Error('Backup exceeds the 2 MB import limit.');
  }
  if (format === 'json') {
    const data = JSON.parse(raw);
    if (data?.version !== 2) { checkTreeSize(); return parsePlan(raw); }
    if (!Array.isArray(data.workspaces)) throw new Error('Invalid workspace list.');
    const workspaces = data.workspaces.map(({ id, name, nodes, catalog }: Space) =>
      ({ id, name, nodes: parseForest(JSON.stringify({ version: 1, nodes })), catalog }));
    return validateBackup({ active: data.active, workspaces, graph: readGraph('goals' in data ? data.goals : [], data.layout) });
  }
  if (!isWorkspaceBackup(raw)) { checkTreeSize(); return importPlan(raw); }
  const lines = raw.trimStart().replace(/\r\n?/g, '\n').split('\n');
  const header = /^<!--branchfold-workspaces:(.*)-->$/.exec(lines.shift()!);
  if (!header) throw new Error('Invalid workspace backup.');
  const manifest = JSON.parse(header[1]);
  if (manifest.version !== 2 || !Array.isArray(manifest.workspaces)) throw new Error('Invalid workspace backup.');
  // Validate section boundaries before assigning fresh Markdown IDs to their workspaces.
  const body = lines.join('\n');
  const sections = body.split(/^## /m);
  if (sections.shift()?.trim() || sections.length !== manifest.workspaces.length) throw new Error('Invalid workspace backup.');
  const plan = importPlan(body);
  if (plan.goals.length !== manifest.goalCount || !!plan.layout !== manifest.hasLayout) throw new Error('Invalid workspace backup.');
  const keys = new Map<string, string>();
  let offset = 0;
  const workspaces = manifest.workspaces.map(({ id, name, catalog, roots, tasks }: Section, i: number) => {
    if (!Number.isSafeInteger(roots) || roots < 0 || !sections[i].startsWith(escapeTitle(name) + '\n') ||
      (sections[i].match(/^- \[[ xX]\]/gm)?.length ?? 0) !== roots) throw new Error('Invalid workspace backup.');
    const nodes = plan.forest.slice(offset, offset + roots);
    if (visibleNodes(nodes, new Set()).length !== tasks) throw new Error('Invalid workspace backup.');
    offset += roots;
    for (const node of nodes) keys.set(node.id, projectKey(node.id, id));
    return { id, name, catalog, nodes };
  });
  if (offset !== plan.forest.length) throw new Error('Invalid workspace backup.');
  return validateBackup({ active: manifest.active, workspaces, graph: projectGraph(plan, keys, false) });
}

// Capture the affected keys at preview time, including inactive trees and the map.
export function previewRestore(backup: Backup, index: Workspaces) {
  const current = loadWorkspaces(localStorage);
  if (JSON.stringify(current.spaces) !== JSON.stringify(index.spaces)) throw new Error('Workspace list changed. Reload before restoring.');
  const next = { active: backup.active, spaces: backup.workspaces.map(({ id, name }) => ({ id, name })) };
  const values = new Map<string, string | null>();
  for (const { id } of current.spaces) {
    values.set(workspaceKey(STORAGE_KEY, id), null);
    values.set(workspaceKey(CATALOG_KEY, id), null);
  }
  for (const { id, nodes, catalog } of backup.workspaces) {
    values.set(workspaceKey(STORAGE_KEY, id), serializeForest(nodes));
    values.set(workspaceKey(CATALOG_KEY, id), JSON.stringify(catalog));
  }
  values.set(GOALS_KEY, JSON.stringify(backup.graph.layout ? backup.graph : backup.graph.goals));
  values.set(WORKSPACES_KEY, JSON.stringify(next));
  const writes = Array.from(values, ([key, value]) => ({ key, value, original: localStorage.getItem(key) }));
  const summary = backup.workspaces.map(({ name, nodes }) => {
    const tasks = visibleNodes(nodes, new Set());
    return { name, roots: nodes.length, tasks: tasks.length, queued: tasks.filter(queueDate).length,
      deadlines: tasks.filter(n => dateFor(n, 'deadlines')).length };
  });
  const queued = summary.reduce((sum, s) => sum + s.queued, 0);
  const deadlines = summary.reduce((sum, s) => sum + s.deadlines, 0);
  return { summary, goals: backup.graph.goals.length, queued, deadlines, restore() {
    if (writes.some(w => localStorage.getItem(w.key) !== w.original)) throw new Error('Workspace changed.');
    applyWrites(writes);
    return next;
  } };
}
