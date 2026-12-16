// @vitest-environment jsdom
import { afterEach, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { autoLayout, mapEdges, removeLayer } from '../web/goalLayout';
import App from '../web/App';
import { canConnect, columnsFor, placeCard, connectGoals, connectProject, GOALS_KEY, loadGoals, projectKey, projectRoots, readGoals, removeGoal, type Goal } from '../web/goals';
import { exportPlan, importPlan, parsePlan, planSignature, serializePlan } from '../web/goalDocument';
import { saveForest, WORKSPACES_KEY } from '../web/storage';
import type { TaskNode } from '../web/tree';

const goal = (id: string, level = 1, parents: string[] = [], projects: string[] = []): Goal =>
  ({ id, title: id, level, parents, projects });
const root: TaskNode = { id: 'a', title: 'Send proposal', done: false, tool: 'VSCode', metadata: { queueDate: '2027-01-01' },
  children: [{ id: 'b', title: 'Draft', children: [], done: false }] };
const button = (name: string) => screen.getByRole('button', { name });
const saved = () => loadGoals(localStorage.getItem(GOALS_KEY));
afterEach(() => { cleanup(); localStorage.clear(); });

it('supports multiple parents, shared projects and skipped layers, rejects cycles, peers and subtasks', () => {
  let goals = [goal('A'), goal('B'), goal('C', 2, ['A']), goal('D', 2, ['B']), goal('E', 3, ['C'])];
  goals = connectGoals(goals, goals[2], goals[1]);
  expect(goals[2].parents).toEqual(['A', 'B']);
  goals = connectGoals(goals, goals[1], goals[4]);
  expect(goals[4].parents).toEqual(['C', 'B']);
  expect(connectGoals(goals, goals[2], goals[3])).toBe(goals);
  const roots = new Set(projectRoots([{ forest: [root] }]).map(p => p.key));
  expect(connectProject(goals, goals[2], 'a', roots)).toBe(goals);
  expect(connectProject(goals, goals[4], 'b', roots)).toBe(goals);
  goals = connectProject(goals, goals[4], 'a', roots);
  goals = connectProject(goals, goals[3], 'a', roots);
  expect(connectGoals(goals, goals[3], goals[4])).toBe(goals);
  expect(readGoals(goals).slice(3).map(g => g.projects)).toEqual([['a'], ['a']]);
  goals = removeGoal(goals, goals[2]);
  goals = removeGoal(goals, goals[2]);
  expect(readGoals(goals)[2]).toEqual(goal('E', 2, ['B'], ['a']));
  expect(() => readGoals([goal('A', 1, ['B']), goal('B', 2, ['A'])])).toThrow();
  expect(() => readGoals([goal('A', 1, [], ['a']), goal('B', 2, ['A'])])).toThrow();
});

it('keeps cross-layer links through moves, layout, Markdown and JSON until direction becomes invalid', () => {
  const goals = [goal('A'), goal('B', 2, ['A']), goal('C', 3, ['A', 'B'])];
  const sparse = [goal('A'), goal('C', 3, ['A'])];
  expect(importPlan(exportPlan([], sparse)).goals).toEqual(sparse);
  const { columns, home } = columnsFor({ goals }, []);
  expect(canConnect(goals, columns[2][0], columns[0][0])).toBe(true);
  const edges = mapEdges(new Map(columns.flat().map(c => [c.key, c])));
  expect(edges.filter(e => e.skip)).toEqual([{ from: 'gA', to: 'gC', skip: true }]);
  const sorted = autoLayout({ goals }, columns, home, edges);
  expect(sorted.goals[2].parents).toEqual(['A','B']);
  const moved = placeCard({ goals }, columns, home, columns[2][0], 4, 0);
  expect(moved.goals[2].parents).toEqual(['A','B']);
  expect(importPlan(exportPlan([], moved.goals, moved.layout)).goals).toEqual(moved.goals);
  expect(parsePlan(serializePlan([], moved.goals, moved.layout)).goals).toEqual(moved.goals);
  const next = columnsFor(moved, []);
  const reversed = placeCard(moved, next.columns, next.home, next.columns[3][0], 2, 1);
  expect(reversed.goals[2].parents).toEqual(['A']);
  expect(() => readGoals([goal('A'),goal('B',1,['A'])])).toThrow();
  expect(() => readGoals([goal('A',2),goal('B',1,['A'])])).toThrow();
});

it('keeps an archived project layer and its links when clearing genuinely missing project links', async () => {
  const user = userEvent.setup();
  const key = projectKey(root.id, 'main');
  saveForest(localStorage, [{ ...root, done: true, metadata: { archived: true } }]);
  localStorage.setItem(GOALS_KEY, JSON.stringify([goal('A', 1, [], [key, 'missing'])]));
  render(<App />);
  await user.click(button('Goals'));
  expect(document.querySelector('.goal-project')).toBeNull();
  expect(screen.queryByRole('button', { name: 'Remove empty layer Deliverable projects' })).toBeNull();
  await user.click(button('Clear missing project links'));
  expect(saved()[0].projects).toEqual([key]);
});

it('preserves archive and hide marks alongside goal links, queue dates and tools in Markdown and drafts', () => {
  const project = { ...root, done: true, metadata: { ...root.metadata, archived: true },
    children: [{ ...root.children[0], done: true, metadata: { hidden: true } }] };
  const goals = [goal('A', 1, [], [project.id])];
  const reopened = importPlan(exportPlan([project], goals));
  expect(reopened.forest[0]).toMatchObject({ done: true, tool: root.tool, metadata: project.metadata,
    children: [{ done: true, metadata: { hidden: true } }] });
  expect(reopened.goals[0].projects).toEqual([reopened.forest[0].id]);
  expect(parsePlan(serializePlan([project], goals))).toEqual({ forest: [project], goals });
});

it('round-trips a document map across new editor IDs, source reordering, tool labels, JSON drafts and goal-only plans', () => {
  const goals = [goal('A'), { ...goal('B', 2, ['A'], ['a']), title: 'Grow --> <能力>' }];
  expect(parsePlan(serializePlan([root], goals))).toEqual({ forest: [root], goals });
  const source = exportPlan([root], goals);
  expect(source.match(/<!--branchfold:/g)).toHaveLength(1);
  const reopened = importPlan(source.replaceAll('\n', '\r\n'));
  expect(planSignature(reopened.forest, reopened.goals)).toBe(planSignature([root], goals));
  const moved = importPlan('- [ ] Other\n' + source.replace('Send proposal', 'Submit'));
  expect(moved.goals[1].projects).toEqual([moved.forest[1].id]);
  expect(moved.forest[1].title).toBe('Submit');
  expect(importPlan(exportPlan([], [goal('A')])).goals).toEqual([goal('A')]);
  expect(importPlan('~~~\n<!--branchfold-goals:broken-->\n~~~').goals).toEqual([]);
  expect(() => importPlan('<!--branchfold-goals:broken-->')).toThrow();
});

it('creates a shared map, edits connections, reloads and opens the correct workspace even with duplicate IDs', async () => {
  saveForest(localStorage, [root]);
  saveForest(localStorage, [{ ...root, title: 'Exam', done: true }], 'other');
  localStorage.setItem(WORKSPACES_KEY, JSON.stringify({ active: 'main', spaces: [
    { id: 'main', name: 'Research' }, { id: 'other', name: 'Courses' },
  ] }));
  const user = userEvent.setup();
  render(<App />);
  await user.click(button('Goals'));
  expect(screen.queryByText('Draft')).toBeNull();
  expect(screen.getByText('Courses')).toBeTruthy();
  await user.click(screen.getAllByText('+ Goal')[0]);
  await user.keyboard('Research skills{Enter}');
  await user.click(button('+ Level'));
  await user.keyboard('Summer research{Enter}');
  await user.click(button('Connect Summer research'));
  await user.click(screen.getByText(/Exam/));
  await user.click(button('Connect Summer research'));
  await user.click(screen.getByText('Send proposal'));
  expect(saved()[1].parents).toEqual([saved()[0].id]);
  expect(saved()[1].projects).toEqual([projectKey('a','other'), projectKey('a','main')]);
  await user.dblClick(screen.getByText('Summer research'));
  await user.clear(screen.getByLabelText('Goal title'));
  await user.keyboard('Internship{Enter}');
  expect(screen.queryByRole('button', { name: 'Delete goal' })).toBeNull();
  await user.keyboard('{Delete}');
  expect(saved()).toHaveLength(1);
  await user.click(button('Undo'));
  expect(saved()[1].title).toBe('Internship');
  cleanup(); render(<App />);
  await user.click(button('Goals'));
  expect(document.querySelectorAll('.goal-connections path')).toHaveLength(3);
  await user.click(button('Show Exam in task tree'));
  expect(screen.getByRole('treeitem', { selected: true }).getAttribute('aria-label')).toBe('Exam');
  await user.keyboard('m{Shift>}{Enter}{/Shift}');
  expect(saved()[1].projects[0]).not.toEqual(projectKey('a','main'));
  expect(JSON.parse(saved()[1].projects[0])[0]).toBe('main');
  await user.click(button('Undo'));
  expect(saved()[1].projects[0]).toBe(projectKey('a','other'));
  await user.click(button('Redo'));
  expect(JSON.parse(saved()[1].projects[0])[0]).toBe('main');
});

it('keeps newer edits from another tab and refuses to overwrite malformed goal data', async () => {
  const user = userEvent.setup();
  render(<App />);
  await user.click(button('Goals'));
  localStorage.setItem(GOALS_KEY, 'invalid');
  await user.click(screen.getAllByText('+ Goal')[0]);
  await user.keyboard('Goal{Enter}');
  expect(screen.getByRole('status').textContent).toContain('Could not save');
  await user.click(button('Task tree'));
  await user.click(button('Goals'));
  expect(screen.getByRole('alert').textContent).toContain('Could not read');
  expect(localStorage.getItem(GOALS_KEY)).toBe('invalid');
});

it('drops membership when a project is indented in Markdown, and previews task-only imports separately', async () => {
  const goals = [goal('Research', 1, [], ['a'])];
  const source = exportPlan([root], goals);
  const indented = importPlan('- [ ] New root\n' + source.replace(/^( *)- /gm, '  $1- '));
  expect(indented.goals[0].projects).toEqual([]);
  expect(indented.forest[0].children[0].metadata).toEqual(root.metadata);
  const user = userEvent.setup();
  render(<App />);
  const file = new File([source], 'goals.md', { type: 'text/markdown' });
  Object.defineProperty(file, 'arrayBuffer', { value: async () => new TextEncoder().encode(source).buffer });
  await user.upload(screen.getByLabelText('Markdown import'), file);
  expect(await screen.findByText(/This imports tasks only/)).toBeTruthy();
  await user.click(button('Import tree'));
  expect(saved()).toEqual([]);
  expect(JSON.parse(localStorage.getItem('branchfold.tree.v1')!).nodes[0].metadata).toEqual(root.metadata);
});

it('allows keyboard linking across three levels and exits to the original outline selection', async () => {
  const user = userEvent.setup();
  saveForest(localStorage, [root]);
  localStorage.setItem(GOALS_KEY, JSON.stringify([goal('A'), goal('B', 2), goal('C', 3, ['B'])]));
  render(<App />);
  await user.click(button('Goals'));
  await user.click(screen.getByText('A'));
  expect(screen.queryByRole('button', { name: 'Connect' })).toBeNull();
  await user.keyboard(' ');
  screen.getByText('B').focus();
  await user.keyboard('{Enter}');
  expect(saved()[1].parents).toEqual(['A']);
  await user.keyboard('{Control>}z{/Control}');
  expect(saved()[1].parents).toEqual([]);
  await user.keyboard('{Control>}{Shift>}z{/Shift}{/Control}');
  expect(saved()[1].parents).toEqual(['A']);
  await user.click(screen.getByText('C'));
  await user.keyboard(' {ArrowLeft}{ArrowLeft}{Enter}');
  expect(saved()[2].parents).toEqual(['B','A']);
  await user.click(button('Connect A'));
  await user.click(screen.getByText('C'));
  expect(saved()[2].parents).toEqual(['B']);
  await user.click(button('Task tree'));
  expect(document.activeElement?.getAttribute('aria-label')).toBe('Draft');
});

it('places mixed cards while retaining valid links and saving root positions independently of tree order', () => {
  const forest = [root, { ...root, id: 'c', title: 'Other', children: [] }];
  const graph = { goals: [goal('A'), goal('B', 2, ['A'], ['a']), goal('C', 1, [], ['a'])] };
  const projects = projectRoots([{ forest }]);
  const { columns, home } = columnsFor(graph, projects);
  const placed = placeCard(graph, columns, home, columns[2][0], 2, 0);
  expect(placed.goals.find(g => g.id === 'B')?.projects).toEqual([]);
  expect(placed.goals.find(g => g.id === 'C')?.projects).toEqual(['a']);
  expect(graph.goals[1].projects).toEqual(['a']);
  const source = exportPlan(forest, placed.goals, placed.layout);
  const plan = importPlan(source);
  expect(plan.forest.map(n => n.title)).toEqual(['Send proposal', 'Other']);
  const rows = columnsFor(plan, projectRoots([plan])).columns;
  expect(rows[1].map(c => c.title)).toEqual(['Send proposal','B']);
  expect(canConnect(plan.goals, rows[1][0], rows[1][1])).toBe(false);
  expect(canConnect(plan.goals, rows[1][0], rows[2][0])).toBe(false);
  expect(canConnect(plan.goals, rows[1][0], rows[0][1])).toBe(true);
  expect(planSignature(plan.forest, plan.goals, plan.layout)).toBe(planSignature(forest, placed.goals, placed.layout));
});

it('uses navigation keys, inline edits and undo for project and goal placement', async () => {
  saveForest(localStorage, [root]);
  localStorage.setItem(GOALS_KEY, JSON.stringify([goal('A'),goal('B'),goal('C',2,['A','B'],['a'])]));
  const user = userEvent.setup();
  render(<App />);
  await user.click(button('Goals'));
  await user.click(screen.getByText('B'));
  await user.keyboard('{Control>}{ArrowUp}{/Control}');
  expect(saved().map(g => g.id)).toEqual(['B','A','C']);
  await user.keyboard('{Control>}{ArrowRight}{/Control}');
  expect(saved().find(g => g.id === 'C')?.parents).toEqual(['A']);
  await user.keyboard('{Control>}z{/Control}');
  expect(saved().find(g => g.id === 'C')?.parents).toEqual(['A','B']);
  await user.dblClick(screen.getByText('Send proposal'));
  await user.keyboard('Present{Enter}');
  expect(screen.getByText('Present')).toBeTruthy();
  await user.click(button('Undo'));
  expect(screen.getByText('Send proposal')).toBeTruthy();
  await user.click(button('Redo'));
  await user.click(button('Task tree'));
  expect(screen.getByDisplayValue('Present')).toBeTruthy();
});

it('keeps focus after undo across layers and creates children only from navigation', async () => {
  const user = userEvent.setup();
  localStorage.setItem(GOALS_KEY, JSON.stringify([goal('A'), goal('B', 2, ['A'])]));
  render(<App />);
  await user.click(button('Goals'));
  await user.click(screen.getByText('A'));
  await user.keyboard('{Control>}{ArrowRight}z{/Control}');
  expect(document.activeElement?.textContent).toBe('A');
  await user.keyboard('cFirst{Enter}');
  expect(saved().filter(g => g.level === 2).map(g => g.title)).toEqual(['First','B']);
  await user.click(screen.getByText('A'));
  await user.keyboard('{F2}Renamed{Control>}{Enter}{Alt>}{Enter}{/Alt}{/Control}');
  expect(document.activeElement).toBe(screen.getByDisplayValue('Renamed'));
  await user.keyboard('{Enter}{Alt>}c{/Alt}Last{Enter}');
  expect(saved().map(g => g.title)).toEqual(['Renamed','First','B','Last']);
  expect(saved().at(-1)?.parents).toEqual(['A']);
  await user.keyboard('{Enter}{Tab}');
  expect((document.activeElement as HTMLInputElement).value).toBe('Last');
  await user.keyboard('{Escape}{Control>}z{/Control}');
  expect(saved().at(-1)?.parents).toEqual(['A']);
});

it('keeps the map usable when the only project moves into an empty level', () => {
  const graph = { goals: [] };
  const projects = projectRoots([{ forest: [root] }]);
  const { columns, home } = columnsFor(graph, projects);
  const moved = placeCard(graph, columns, home, columns[1][0], 1, 0);
  const plan = importPlan(exportPlan([root], moved.goals, moved.layout));
  expect(columnsFor(plan, projectRoots([plan])).columns.map(col => col.length)).toEqual([1,0]);
  expect(parsePlan(serializePlan([root], moved.goals, moved.layout)).layout).toEqual(moved.layout);
});

it('saves a goal and focuses each new sibling immediately below, keeping all parent links', async () => {
  const user = userEvent.setup();
  localStorage.setItem(GOALS_KEY, JSON.stringify([goal('A'), goal('B'), goal('C',2,['A','B']), goal('D',2)]));
  render(<App />);
  await user.click(button('Goals'));
  await user.dblClick(screen.getByText('C'));
  await user.keyboard('First{Shift>}{Enter}{/Shift}');
  expect(document.activeElement).toBe(screen.getByLabelText('Goal title'));
  expect(saved()[2].title).toBe('First');
  await user.keyboard('Second{Shift>}{Enter}{/Shift}Third{Enter}');
  expect(saved().map(g => g.title)).toEqual(['A','B','First','Second','Third','D']);
  expect(saved().slice(2,5).every(g => g.parents.join() === 'A,B')).toBe(true);
  expect(document.activeElement?.textContent).toContain('Third');
});

it('highlights every downstream path, including a shared project, without following other parents', async () => {
  const user = userEvent.setup();
  saveForest(localStorage, [root]);
  localStorage.setItem(GOALS_KEY, JSON.stringify([goal('A'),goal('B'),goal('C',2,['A','B']),
    goal('D',3,['C'],[projectKey('a','main')]), goal('E',2,['B'])]));
  render(<App />);
  await user.click(button('Goals'));
  await user.click(screen.getByText('A'));
  expect(document.querySelectorAll('[data-vertex].related')).toHaveLength(3);
  expect(document.querySelectorAll('path.linked')).toHaveLength(3);
  expect(document.querySelector('.goal-project.related')).toBeTruthy();
  expect(screen.getByText('B').closest('.related')).toBeNull();
  await user.keyboard('{F2}');
  expect(document.querySelector('.related, path.linked')).toBeNull();
});

it('traces both ways from a goal and all the way back from a project, excluding sibling links', async () => {
  const user = userEvent.setup();
  saveForest(localStorage, [root]);
  localStorage.setItem(GOALS_KEY, JSON.stringify([goal('A'),goal('B'),goal('C',2,['A','B']),
    goal('D',3,['C'],[projectKey('a','main')]), goal('E',2,['B'])]));
  render(<App />);
  await user.click(button('Goals'));
  for (const title of ['D', 'Send proposal']) {
    await user.click(screen.getByText(title));
    for (const name of ['A', 'B', 'C', title === 'D' ? 'Send proposal' : 'D']) {
      expect(screen.getByText(name).closest('.related')).toBeTruthy();
    }
    expect(screen.getByText('E').closest('.related')).toBeNull();
    expect(document.querySelectorAll('path.linked')).toHaveLength(4);
  }
  await user.keyboard('{Escape}');
  expect(document.querySelector('.related, path.linked')).toBeNull();
});

it('removes an empty layer, shifting project positions and retaining the remaining links', () => {
  const graph = { goals: [goal('A',1,[],['a']), goal('B',3), goal('C',4,['B'])],
    layout: { depth: 5, home: 5, positions: [{ key: 'a', level: 4, index: 0 }] } };
  const projects = projectRoots([{ forest: [root] }]);
  const { columns, home } = columnsFor(graph, projects);
  expect(removeLayer(graph, columns, home, 1)).toBe(graph);
  const next = removeLayer(graph, columns, home, 2);
  expect(next.layout).toEqual({ depth: 4, home: 4, positions: [{key:'a',level:3,index:0}] });
  expect(next.goals).toEqual([goal('A',1,[],['a']), goal('B',2), goal('C',3,['B'])]);
  const withoutHome = removeLayer(next, columnsFor(next, projects).columns, 4, 4);
  expect(withoutHome.layout?.depth).toBe(3);
  expect(withoutHome.goals).toEqual(next.goals);
});

it('can remove the initial empty layer and undo without changing a task', async () => {
  const user = userEvent.setup();
  saveForest(localStorage, [root]);
  render(<App />);
  await user.click(button('Goals'));
  await user.click(button('Remove empty layer Level 1'));
  expect(document.querySelectorAll('[data-layer]')).toHaveLength(1);
  expect(screen.getByText('Send proposal')).toBeTruthy();
  await user.click(button('Undo'));
  expect(document.querySelectorAll('[data-layer]')).toHaveLength(2);
});

it('reduces crossings with fixed layers, shared edges, skipped links and isolated cards', () => {
  const graph = { goals: [goal('A'),goal('B'),goal('isolated'),goal('C',2,['B'],['a']),goal('D',2,['A'],['b']),
    goal('shared',2,['A','B']),goal('early',1,[],['a'])],
    layout: { depth: 4, home: 4, positions: [] } };
  const projects = projectRoots([{forest: [root,{...root,id:'b'}]}]);
  const { columns, home } = columnsFor(graph, projects);
  const edgesFor = (rows: typeof columns) => mapEdges(new Map(rows.flat().map(c => [c.key,c])));
  const next = autoLayout(graph, columns, home, edgesFor(columns));
  const after = columnsFor(next, projects).columns;
  const keys = (rows: typeof columns) => rows.map(col => col.map(c => c.key).sort());
  expect(keys(after)).toEqual(keys(columns));
  expect(after[0][2].title).toBe('isolated');
  expect(after[0].findIndex(c => c.title==='A') < after[0].findIndex(c => c.title==='B')).toBe(
    after[1].findIndex(c => c.title==='D') < after[1].findIndex(c => c.title==='C'));
  expect(new Set(edgesFor(after))).toEqual(new Set(edgesFor(columns)));
  expect(columns[1][0].title).toBe('C');
});
