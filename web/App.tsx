import { selectedRoots, selectionRange } from './selection';
import { TREE_CLIPBOARD_TYPE, CUT_CLIPBOARD_TYPE, readClipboardTree, pasteTree, moveSelection } from './clipboard';
import ToolCatalogSettings from './ToolCatalogSettings';
import { CATALOG_KEY, loadCatalog, mergeCatalog, discoverTools, rankedTools } from './toolCatalog';
import { toolColor, taskTools, toolFields, toolKey } from './toolAnnotation';
import DragActions from './DragActions';
import { QueueTagEditor } from './AnnotationPopover';
import ToolEditor from './ToolEditor';
import { useEffect, useMemo, useRef, useState, type PointerEvent, type KeyboardEvent } from 'react';
import { addNode, updateNode, toggleCompletion, toggleVisibility, isMarked, serializeForest, findNode, nodeLocation, nodePath, visibleNodes, deleteNode, moveNode, moveRelative, outlineMove, type OutlineMove, type Forest, type DropPosition } from './tree';
import { applyWrites, nameKey, loadForest, saveForest, loadWorkspaces, workspaceKey, STORAGE_KEY, WORKSPACES_KEY, type Workspaces } from './storage';
import { editWorkspaces, moveAcross, restoreMove, stepHistory, type HistoryEntry, type Session, type Snapshot } from './workspaceMoves';
import WorkspaceSwitcher from './WorkspaceSwitcher';
import { workspaceView, type WorkspaceView } from './workspaceViews';
import NodeControl from './NodeControl';
import { deleteCell, expandToFirstUnchecked, completedBranches, entryFolds, filterOutline, type Visibility } from './outlineOperations';
import { appendForest, decodeMarkdown, exportMarkdown } from './markdown';
import type { CSSProperties, ReactNode, RefObject } from 'react';
import { PreferencesProvider, useUI, type DeadlineDisplay } from './preferences';
import EditorIcon from './EditorIcon';
import ShortcutGuide from './ShortcutGuide';
import SettingsPanel from './SettingsPanel';
import { GanttCurrent, GanttDeadlines, GanttHeader, GanttTrack, useTimeline } from './GanttChart';
import { changePlan, dayOf, localTick } from './gantt';
import GoalMap from './GoalMap';
import Matrix from './Matrix';
import { classify, earliestDeadline, matrixRows, quadrants, taskContexts, type Group } from './matrixTasks';
import { browserExport, exportNodes, previewRestore, readBackupFile } from './backup';
import type { Graph } from './goals';
import TimeQueue, { useQueue, queueTarget, type QueueView } from './TimeQueue';
import { daysBetween, localDay, placeInQueue, dateFor, queueTag, setQueueTag, type QueueChanges, type QueueEntry, type QueueKind, type QueueTarget } from './queue';

function download(content: BlobPart, format: 'json' | 'md' | 'pdf', name: string) {
  const type = format === 'pdf' ? 'application/pdf' : format === 'json' ? 'application/json' : 'text/markdown;charset=utf-8';
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement('a');
  link.href = url; link.download = `branchfold-${name.replace(/[\\/:*?"<>|]/g, '-')}.${format}`; link.click();
  const revoke = URL.revokeObjectURL;
  setTimeout(() => revoke(url), 1000);
}
const flatten = (nodes: Forest) => visibleNodes(nodes, new Set());
const defaultSelection = (nodes: Forest) => nodes.find(node => !node.done && !node.children.length)?.id ?? nodes[0]?.id ?? null;
const arrowMoves: Record<string, OutlineMove> = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'outdent', ArrowRight: 'indent' };
const titleCharacters = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
type Drop = { id: string; position: DropPosition };

type AppProps = {
  document?: {
    initialForest: Forest;
    name?: string;
    graph?: Graph;
    onGoals?: (graph: Graph) => void;
    onChange: (forest: Forest) => void;
    onExport: (request: { forest: Forest; graph: Graph; format: 'json' | 'md' } | { format: 'pdf'; bytes: ArrayBuffer; name: string }) => void;
    onSave: () => void;
    status: string;
    toolbar: ReactNode;
  };
};
type QueueProps = {
  matrixOpen: boolean;
  setMatrixOpen: (open: boolean) => void;
  gantt: boolean;
  setGantt: (enabled: boolean) => void;
  panel: QueueKind | null;
  setPanel: (panel: QueueKind | null) => void;
  queueView: RefObject<QueueView>;
};
type BrowserSpace = {
  view: WorkspaceView | null;
  switchView: (view: WorkspaceView | null, session: Session) => void;
  reveal: string | null;
  setReveal: (id: string | null) => void;
  index: Workspaces;
  restored: (index: Workspaces) => void;
  sessions: Map<string, Session>;
  tabScroll: RefObject<number>;
  lastClick: RefObject<{ id: string; time: number } | null>;
  update: (next: Workspaces, session: Session, expected?: Workspaces) => boolean;
};

export default function App(props: AppProps = {}) {
  const [panel, setPanel] = useState<QueueKind | null>(null);
  const queueView = useRef({ start: localDay(), scroll: 0 });
  const deadlineView = useRef({ start: localDay(), scroll: 0 });
  const [gantt, setGantt] = useState(false);
  const [matrixOpen, setMatrixOpen] = useState(false);
  const queue = { matrixOpen, setMatrixOpen, gantt, setGantt, panel, setPanel, queueView: panel === 'deadlines' ? deadlineView : queueView };
  return <PreferencesProvider>{props.document ? <Editor {...props} {...queue} /> : <BrowserEditor {...queue} />}</PreferencesProvider>;
}

function BrowserEditor(queue: QueueProps) {
  const [view, setView] = useState<WorkspaceView | null>(null);
  const [generation, setGeneration] = useState(0);
  const [reveal, setReveal] = useState<string | null>(null);
  const { t } = useUI();
  const [index, setIndex] = useState(() => {
    try { return loadWorkspaces(localStorage); }
    catch { return null; }
  });
  const sessions = useRef(new Map<string, Session>());
  const tabScroll = useRef(0);
  const lastClick = useRef<{ id: string; time: number } | null>(null);
  if (!index) return <main><p role="alert" className="warning">{t('The workspace list could not be opened. Check browser storage before reloading. Your tasks have not been changed.')}</p></main>;

  const { active, spaces } = index;
  function switchView(next: WorkspaceView | null, session: Session) {
    sessions.current.set(active, session);
    lastClick.current = null;
    setView(next);
  }
  function update(next: Workspaces, session: Session, expected?: Workspaces) {
    if (view && next.active === active) {
      switchView(null, session);
      return true;
    }
    const deleting = spaces.find(item => !next.spaces.some(space => space.id === item.id));
    if (!next.spaces.length) return false;
    try {
      // A stale tab must not remove workspaces created in another tab.
      if (JSON.stringify(loadWorkspaces(localStorage).spaces) !== JSON.stringify(expected?.spaces ?? spaces)) return false;
      const writes = [{ key: WORKSPACES_KEY, original: localStorage.getItem(WORKSPACES_KEY), value: JSON.stringify(next) as string | null }];
      if (deleting) {
        const saved = loadForest(localStorage, deleting.id);
        const cached = deleting.id === active ? session : sessions.current.get(deleting.id);
        if (cached && serializeForest(saved) !== serializeForest(cached.current.forest)) return false;
        for (const base of [STORAGE_KEY, CATALOG_KEY]) {
          const key = workspaceKey(base, deleting.id);
          writes.push({ key, original: localStorage.getItem(key), value: null });
        }
      }
      applyWrites(writes);
      if (deleting) sessions.current.delete(deleting.id);
      else if (active !== next.active) sessions.current.set(active, session);
      setView(null);
      setIndex(next);
      return true;
    } catch { return false; }
  }
  function restored(next: Workspaces) {
    sessions.current.clear();
    setReveal(null); setIndex(next); setGeneration(n => n + 1);
    tabScroll.current = 0;
  }
  return <Editor key={JSON.stringify([generation, active, view])} {...queue} space={{ index, view, switchView, restored, sessions: sessions.current, tabScroll, lastClick, reveal, setReveal, update }} />;
}

function Editor({ document: host, space, matrixOpen, setMatrixOpen, panel, setPanel, gantt, setGantt, queueView }: AppProps & QueueProps & { space?: BrowserSpace }) {
  const { t, filters, setFilter, deadlineDisplay, setDeadlineDisplay, showIntervals, setShowIntervals, showPriorities, setShowPriorities } = useUI();
  const [now, setNow] = useState(() => localTick());
  const today = dayOf(now);
  useEffect(() => {
    let timer: number;
    function refresh() {
      window.clearTimeout(timer);
      setNow(localTick());
      const quarter = 15 * 60 * 1000;
      timer = window.setTimeout(refresh, quarter - Date.now() % quarter);
    }
    refresh();
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, []);
  function countdown(days: number) {
    if (!days) return t('Today');
    if (days < 0) return t(days === -1 ? '1 day late' : '{count} days late', { count: -days });
    return t(days === 1 ? '1 day left' : '{count} days left', { count: days });
  }
  const spaceId = space?.index.active;
  const catalogKey = workspaceKey(CATALOG_KEY, spaceId);
  const [initial] = useState(() => {
    try {
      const nodes = host?.initialForest ?? loadForest(localStorage, spaceId);
      const session = space?.sessions.get(space.index.active);
      // Only restore selection and undo if the saved tree still matches this tab.
      const resume = session && serializeForest(session.current.forest) === serializeForest(nodes) ? session : undefined;
      return { nodes, resume, error: false };
    }
    catch { return { nodes: [] as Forest, error: true }; }
  });
  const [documentDue, setDocumentDue] = useState(false);
  const view = space?.view ?? (host && matrixOpen && documentDue ? 'deadlines' : null);
  const previous = view ? undefined : initial.resume?.current;
  const [localForest, setForest] = useState(initial.nodes);
  const kind = panel ?? 'schedule';
  const [revision, refreshQueue] = useState(0);
  const [goalsOpen, setGoalsOpen] = useState(false);
  const [expanded, setExpanded] = useState<Group>();
  const [matrixDrop, setMatrixDrop] = useState<Group | 'clear'>();
  const queue = useQueue(!!view || !!panel || goalsOpen || gantt, localForest, space?.index, revision, kind);
  const combined = useMemo(() => view ? workspaceView(queue.sources, view) : null, [view, queue.sources]);
  const forest = combined?.forest ?? localForest;
  const contexts = useMemo(() => taskContexts(forest), [forest]);
  // Imported JSON can supply arbitrary IDs. Reserve a disjoint row namespace.
  const prefix = useMemo(() => {
    let value = 'matrix:';
    for (const id of contexts.keys()) while (id.startsWith(value)) value += ':';
    return value;
  }, [contexts]);
  const mirror = (row?: string | null) => !!row?.startsWith(prefix);
  const sourceId = (row: string) => combined ? combined.taskId(row) : row;
  const taskId = (row: string) => mirror(row) ? row.slice(prefix.length) : sourceId(row);
  const rowId = (id: string, context: string) => mirror(context) ? prefix + id : combined ? combined.rowId(id, context) : id;
  const pane = (row?: string | null) => row && mirror(row) ? contexts.get(taskId(row))?.group : undefined;
  function projectRows(tree: Forest) {
    const left = combined ? combined.project(tree) : tree;
    if (!matrixOpen) return left;
    const rows = matrixRows(left, sourceId, prefix, taskContexts(tree));
    return left.concat(...Object.values(rows));
  }
  const [catalog, setCatalog] = useState(() => loadCatalog(initial.nodes, catalogKey));
  useEffect(() => {
    if (view || initial.error) return;
    try { localStorage.setItem(catalogKey, JSON.stringify(catalog)); } catch { /* Session choices remain usable. */ }
  }, [catalog, catalogKey, initial.error, view]);
  const toolOptions = useMemo(() => rankedTools(view ? mergeCatalog(catalog, discoverTools(forest)) : catalog, forest),
    [catalog, forest, view]);
  const display = initial.resume?.display;
  const [directoryGuides, setDirectoryGuides] = useState(display?.directoryGuides ?? true);
  const [leafDrawings, setLeafDrawings] = useState(display?.leafDrawings ?? true);
  const [uncheckedBars, setUncheckedBars] = useState(display?.uncheckedBars ?? false);
  const [expandedBars, setExpandedBars] = useState(display?.expandedBars ?? true);
  const [ancestorTitles, setAncestorTitles] = useState(display?.ancestorTitles ?? true);
  const [completionPreview, setCompletionPreview] = useState<string | null>(null);
  const [past, setPast] = useState<HistoryEntry[]>(initial.resume?.past ?? []);
  const [future, setFuture] = useState<HistoryEntry[]>(initial.resume?.future ?? []);
  const [saveError, setSaveError] = useState(false);
  const [revealed, setRevealed] = useState<string | null>(null);
  const filtered = useMemo(() => filterOutline(forest, filters,
    revealed ? new Set(nodePath(forest, revealed).map(node => node.id)) : undefined), [forest, filters, revealed]);
  const left = useMemo(() => combined ? combined.project(filtered) : filtered, [combined, filtered]);
  const quadrantsByGroup = useMemo(() => matrixOpen ? matrixRows(left, sourceId, prefix, contexts) : null,
    [matrixOpen, left, combined, prefix, contexts]);
  const outline = useMemo(() => quadrantsByGroup ? left.concat(...Object.values(quadrantsByGroup)) : left, [left, quadrantsByGroup]);
  const fixedRoot = (id: string) => (!!view || mirror(id)) && outline.some(node => node.id === id);
  const [collapsed, setCollapsed] = useState(() => entryFolds(left, previous?.collapsed));
  const [selectedId, setSelectedId] = useState<string | null>(() => previous ? previous.selectedId : defaultSelection(visibleNodes(outline, collapsed)));
  const [pendingCut, setPendingCut] = useState<{ token: string; text: string; ids: Set<string> } | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => previous?.selectedIds ?? new Set(selectedId ? [selectedId] : []));
  const [selectionAnchor, setSelectionAnchor] = useState<string | null>(() => previous ? previous.selectionAnchor : selectedId);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [viewRootId, setViewRootId] = useState<string | null>(previous?.viewRootId ?? null);
  const [annotation, setAnnotation] = useState<{ id: string; anchor: HTMLElement; kind: 'tools' | 'create' | 'tag' } | null>(null);
  const [action, setAction] = useState<string>();
  const suppressControlClick = useRef<string | null>(null);
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [queueDrag, setQueueDrag] = useState<QueueEntry | null>(null);
  const [queueDrop, setQueueDrop] = useState<QueueTarget | null>(null);
  const [folds, setFolds] = useState({ schedule: new Set<string>(), deadlines: new Set<string>() });
  const foldedDays = folds[kind];
  const [fullPage, setFullPage] = useState(false);
  const [dropSpace, setDropSpace] = useState<string | null>(null);
  const [transfer, setTransfer] = useState<{ destination?: string; error?: string } | null>(null);
  const [drop, setDrop] = useState<Drop | null>(null);
  const lastMove = initial.resume?.past.at(-1)?.move;
  const [focusRequest, setFocusRequest] = useState<{ id: string; edit: boolean } | null>(() =>
    spaceId && selectedId && lastMove && 'to' in lastMove && lastMove.to === spaceId ? { id: selectedId, edit: false } : null);
  const [movedId, setMovedId] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<string | null>(null);
  const [restorePreview, setRestorePreview] = useState<ReturnType<typeof previewRestore>>();
  const [exportAll, setExportAll] = useState(false);
  const [includeGoals, setIncludeGoals] = useState(true);
  const [includeQueue, setIncludeQueue] = useState(true);
  const [includeDeadlines, setIncludeDeadlines] = useState(true);
  const [exportError, setExportError] = useState('');
  const [hasImportedGoals, setHasImportedGoals] = useState(false);
  const [pendingImport, setPendingImport] = useState<Forest | null>(null);
  const [importError, setImportError] = useState('');
  const [importMode, setImportMode] = useState<'replace' | 'append'>('replace');
  const [importFormat, setImportFormat] = useState<'json' | 'md'>('json');
  const [notice, setNotice] = useState('');
  const [pdfScope, setPdfScope] = useState('all');
  const [rendering, setRendering] = useState(false);
  const editor = useRef<HTMLDivElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const markdownInput = useRef<HTMLInputElement>(null);
  const importVersion = useRef(0);
  const editGroup = useRef<string | null>(null);
  const composing = useRef(false);
  const textBackspace = useRef(false);
  const backwardBackspace = useRef(false);
  const pointer = useRef<{ id: string; x: number; y: number; startX: number; startY: number; active: boolean; entry?: QueueEntry } | null>(null);
  const dropRef = useRef<Drop | null>(null);
  // Preview every appearance without removing unfinished rows before release.
  const preview = completionPreview && findNode(forest, taskId(completionPreview));
  const checking = new Set(preview && !preview.done ? flatten([preview]).map(node => node.id) : []);
  const scope = viewRootId ? findNode(outline, viewRootId) : undefined;
  const scopePath = scope ? nodePath(outline, scope.id) : [];
  const shown = scope && !mirror(scope.id) ? [scope] : left;
  const matrix = quadrantsByGroup && { ...quadrantsByGroup };
  const scopedGroup = pane(scope?.id);
  if (matrix && scope && scopedGroup) matrix[scopedGroup] = [scope];
  const displayed = !matrix ? shown : expanded ? matrix[expanded] : shown.concat(...Object.values(matrix));
  const timeline = useTimeline(now, gantt && !goalsOpen && !!shown.length);
  const selectedPath = new Set(selectedId ? nodePath(displayed, selectedId).map(node => node.id) : []);
  const visible = visibleNodes(displayed, collapsed);
  const dragged = draggedId ? findNode(forest, taskId(draggedId)) : undefined;
  const deletion = pendingDelete ? findNode(forest, taskId(pendingDelete)) : undefined;
  const selectedTasks = new Set([...selectedIds].map(taskId));

  // A filter, undo or workspace switch can put the active row out of sight.
  useEffect(() => {
    if (viewRootId && !scope) setViewRootId(null);
    const ids = new Set(visible.map(node => node.id));
    if (selectedId && !ids.has(selectedId)) {
      const parent = nodePath(view || mirror(selectedId) ? outline : forest, selectedId).reverse().find(node => ids.has(node.id));
      const next = parent?.id ?? defaultSelection(visible);
      setSelectedId(next); setSelectedIds(new Set(next ? [next] : []));
      setSelectionAnchor(next); setEditingId(null);
      if (document.activeElement === document.body) setFocusRequest({ id: next ?? '', edit: false });
    } else if (selectedIds.size > 1 && [...selectedIds].some(id => !ids.has(id))) {
      setSelectedIds(new Set([...selectedIds].filter(id => ids.has(id))));
      if (selectionAnchor && !ids.has(selectionAnchor)) setSelectionAnchor(selectedId);
    }
  }, [outline, collapsed, viewRootId, selectedId, selectedIds, expanded]);

  useEffect(() => {
    if (!transfer?.destination) return;
    const timeout = setTimeout(() => setTransfer(null), 8000);
    return () => clearTimeout(timeout);
  }, [transfer]);

  useEffect(() => {
    if (!focusRequest) return;
    const selector = focusRequest.edit ? '[data-node-id]' : '[data-row-id]';
    const element = Array.from(editor.current?.querySelectorAll<HTMLElement>(selector) ?? [])
      .find(item => (focusRequest.edit ? item.dataset.nodeId : item.dataset.rowId) === focusRequest.id);
    if (!focusRequest.id) editor.current?.querySelector<HTMLButtonElement>('.primary')?.focus();
    else element?.focus();
  }, [focusRequest]);

  useEffect(() => {
    if (!draggedId && !queueDrag) return;
    let frame: number;
    const scroll = () => {
      if (pointer.current) {
        const { x, y } = pointer.current;
        const speed = y < 72 ? -Math.ceil((72 - y) / 4) : y > innerHeight - 72 ? Math.ceil((y - innerHeight + 72) / 4) : 0;
        const hit = document.elementFromPoint(x, y);
        const strip = hit?.closest('.space-strip');
        const queue = hit?.closest<HTMLElement>('.queue-days');
        const tabs = strip?.querySelector<HTMLElement>('.space-tabs');
        const tree = hit?.closest<HTMLElement>('.with-gantt .tree-scroll, .with-matrix .tree-scroll');
        const dock = hit?.closest('.drag-actions');
        if (dock) {
          const tools = hit?.closest<HTMLElement>('.drag-tools');
          if (tools && tools.scrollWidth > tools.clientWidth) {
            const { left, right } = tools.getBoundingClientRect();
            if (x < left + 20 || x > right - 20) {
              tools.scrollLeft += x < left + 20 ? -4 : 4;
              previewDrop(x, y);
            }
          }
        } else if (tree) {
          const bounds = tree.getBoundingClientRect();
          const margin = matrixOpen ? 28 : 110;
          if (y < bounds.top + margin || y > bounds.bottom - 28) {
            tree.scrollTop += y < bounds.top + margin ? -5 : 5;
            previewDrop(x, y);
          }
        } else if (queue) {
          const { top, bottom } = queue.getBoundingClientRect();
          const edge = Math.min(36, queue.clientHeight / 5);
          if (y < top + edge || y > bottom - edge) {
            queue.scrollTop += y < top + edge ? -5 : 5;
            previewDrop(x, y);
          }
        } else if (tabs && tabs.scrollWidth > tabs.clientWidth) {
          const { left, right } = tabs.getBoundingClientRect();
          if (x >= left && x <= right && (x < left + 24 || x > right - 24)) {
            tabs.scrollLeft += x < left + 24 ? -5 : 5;
            previewDrop(x, y);
          }
        } else if (speed && !strip && !hit?.closest('.time-queue')) { window.scrollBy(0, speed); previewDrop(x, y); }
      }
      frame = requestAnimationFrame(scroll);
    };
    frame = requestAnimationFrame(scroll);
    return () => cancelAnimationFrame(frame);
  }, [draggedId, queueDrag]);

  function snapshot(): Snapshot {
    // Projection keys never belong to a workspace's own navigation history.
    if (view && space) return {
      viewRootId: null, collapsed: new Set(), selectedId: null, selectedIds: new Set(), selectionAnchor: null,
      ...initial.resume?.current, forest: localForest,
    };
    if (matrixOpen) return {
      forest: localForest, viewRootId: view || mirror(viewRootId) ? null : viewRootId,
      collapsed: view ? new Set() : new Set([...collapsed].filter(id => !mirror(id))),
      selectedId: selectedId && taskId(selectedId), selectedIds: selectedTasks,
      selectionAnchor: selectionAnchor && taskId(selectionAnchor),
    };
    return { forest: localForest, viewRootId, collapsed, selectedId, selectedIds, selectionAnchor };
  }
  function session(): Session {
    return { current: snapshot(), past, future, display: { directoryGuides, leafDrawings, uncheckedBars, expandedBars, ancestorTitles } };
  }
  function switchSpace(next: Workspaces) {
    return !!space && !saveError && space.update(next, session());
  }
  function openSpace(id: string) {
    if (space && id !== spaceId && !switchSpace({ ...space.index, active: id })) {
      setTransfer({ error: 'Workspace changes could not be saved. Export your tasks before reloading.' });
    }
  }
  function revealTask(id: string, workspace?: string) {
    setFullPage(false);
    if (space && workspace && (view || workspace !== spaceId)) {
      if (switchSpace({ ...space.index, active: workspace })) space.setReveal(id);
      else setTransfer({ error: 'Workspace changes could not be saved. Export your tasks before reloading.' });
      return;
    }
    const path = nodePath(forest, id);
    if (!path.length) return;
    setRevealed(findNode(filterOutline(forest, filters), id) ? null : id);
    if (viewRootId && !path.some(node => node.id === viewRootId)) setViewRootId(null);
    expandPath(forest, id);
    focus(id);
  }
  useEffect(() => {
    if (space?.reveal) {
      revealTask(space.reveal);
      space.setReveal(null);
    }
  }, [space?.reveal]);

  function toggleDay(day: string) {
    const next = new Set(foldedDays);
    if (next.has(day)) next.delete(day); else next.add(day);
    setFolds({ ...folds, [kind]: next });
  }
  function arrangeQueue(target?: QueueTarget, entry?: QueueEntry) {
    // A storage event can replace an inactive tree during a drag.
    if (entry && !queue.groups.get(dateFor(entry.node, kind) ?? '')?.includes(entry)) return;
    const items = entry ? [entry] : selectedRoots(forest, selectedTasks).map(node =>
      combined?.entries.get(node.id) ?? { node, source: queue.active });
    const changes = placeInQueue(items, target ? queue.groups.get(target.day) ?? [] : [], target, kind);
    if (target && foldedDays.has(target.day)) toggleDay(target.day);
    applyWorkspaceChanges(changes);
  }
  function completeQueuedTask({ source, node }: QueueEntry) {
    applyWorkspaceChanges(new Map([[source, toggleCompletion(source.forest, node.id)]]));
  }
  function applyWorkspaceChanges(changes: QueueChanges, editId: string | null = null) {
    if (!changes.size) return false;
    if ((host || (!view && !matrixOpen)) && changes.size === 1 && changes.has(queue.active)) {
      return changeLocal(changes.get(queue.active)!, editId);
    } else if (space) {
      try {
        if (saveError) throw new Error();
        const next = editWorkspaces(space.index, space.sessions, session(), changes, !!editId && editGroup.current === editId);
        setPast(next.past); setFuture([]); setForest(next.current.forest);
        setPendingCut(null); setTransfer(null); setNotice(''); editGroup.current = editId;
        refreshQueue(n => n + 1);
      } catch {
        setTransfer({ error: view || matrixOpen ? 'Workspace changes could not be saved. Export your tasks before reloading.' :
          kind === 'deadlines' ? 'Deadline change failed. Check workspace storage and reload before retrying.' : 'Queue change failed. Check workspace storage and reload before retrying.' });
        return false;
      }
    }
    return true;
  }
  function showSession(next: Session) {
    refreshQueue(n => n + 1);
    const state = next.current;
    editGroup.current = null;
    setPast(next.past); setFuture(next.future);
    setForest(state.forest);
    if (view || matrixOpen) {
      setEditingId(null); setPendingDelete(null); setMovedId(null); setPendingCut(null); setTransfer(null);
      setFocusRequest({ id: selectedId ?? '', edit: false });
      return;
    }
    setViewRootId(state.viewRootId); setCollapsed(state.collapsed);
    setSelectedIds(state.selectedIds); setSelectionAnchor(state.selectionAnchor);
    setEditingId(null); setSelectedId(state.selectedId); setMovedId(null); setPendingDelete(null);
    setPendingCut(null); setTransfer(null);
    setFocusRequest({ id: state.selectedId ?? '', edit: false });
  }
  function moveToWorkspace(id: string, destination: string) {
    if (view || mirror(id) || !space || destination === spaceId) return;
    try {
      if (saveError) throw new Error();
      const ids = selectedIds.has(id) ? selectedIds : new Set([id]);
      let index = space.index;
      if (destination === 'new') {
        const base = selectedRoots(forest, ids)[0].title.trim() || t('New workspace');
        const names = new Set(index.spaces.map(item => nameKey(item.name)));
        let name = base;
        for (let suffix = 2; names.has(nameKey(name)); suffix++) name = `${base} (${suffix})`;
        destination = crypto.randomUUID();
        index = { ...index, spaces: [...index.spaces, { id: destination, name }] };
        if (!switchSpace(index)) throw new Error();
      }
      try {
        showSession(moveAcross(index, space.sessions, session(), destination, ids));
      } catch (error) {
        if (index !== space.index) space.update(space.index, session(), index);
        throw error;
      }
      setNotice('');
      setTransfer({ destination });
    } catch {
      setTransfer({ error: 'Could not move tasks. Check browser storage and both workspaces before retrying.' });
    }
  }
  function save(next: Forest) {
    setTransfer(null); setForest(next);
    if (host) { host.onChange(next); return; }
    try { saveForest(localStorage, next, spaceId); setSaveError(false); }
    catch { setSaveError(true); }
  }
  function change(next: Forest, editId: string | null = null) {
    if (next === forest) return false;
    if (matrixOpen && space && !combined) return applyWorkspaceChanges(new Map([[queue.active, next]]), editId);
    return combined ? applyWorkspaceChanges(combined.changes(next), editId) : changeLocal(next, editId);
  }
  function changeLocal(next: Forest, editId: string | null = null) {
    if (next === localForest) return false;
    if (revealed && !editId) setRevealed(null);
    setPendingCut(null);
    if (!editId || editGroup.current !== editId) setPast([...past, snapshot()].slice(-100));
    editGroup.current = editId;
    setFuture([]); save(next); setNotice('');
    return true;
  }
  function focus(id: string, edit = false) {
    setSelectedIds(new Set([id])); setSelectionAnchor(id);
    setSelectedId(id); setEditingId(edit ? id : null); setFocusRequest({ id, edit });
  }
  function restore(direction: 'undo' | 'redo') {
    if (pendingCut) { setPendingCut(null); setNotice('Cut cancelled.'); return; }
    const source = direction === 'undo' ? past : future;
    const next = source.at(-1); if (!next) return;
    if (next.move && space) {
      try {
        if (saveError) throw new Error();
        const restored = restoreMove(space.index, space.sessions, session(), direction);
        showSession(restored);
        if (!view) setCatalog(current => mergeCatalog(current, discoverTools(restored.current.forest)));
      } catch {
        setTransfer({ error: 'Cannot reverse this move. Check for newer changes in the other workspace or a storage problem.' });
        return;
      }
    } else {
      if (view && space) {
        try {
          if (serializeForest(loadForest(localStorage, spaceId)) !== serializeForest(localForest)) throw new Error();
        } catch {
          setTransfer({ error: 'Workspace changes could not be saved. Export your tasks before reloading.' });
          return;
        }
      }
      const restored = stepHistory(session(), direction);
      showSession(restored);
      save(restored.current.forest);
    }
    setNotice(direction === 'undo' ? 'Change undone.' : 'Change redone.');
  }
  function expandPath(next: Forest, id: string) {
    const expanded = new Set(collapsed);
    nodePath(next, id).slice(0, -1).forEach(node => expanded.delete(node.id));
    setCollapsed(expanded);
  }
  function create(parentId: string | null, afterId?: string, first = false) {
    if (!parentId && (view || mirror(afterId) || expanded)) return;
    const id = crypto.randomUUID();
    const parent = parentId && taskId(parentId);
    let next = addNode(forest, parent, id);
    if (first) next = moveNode(next, id, parent, 0);
    if (afterId) {
      const location = nodeLocation(next, taskId(afterId))!;
      next = moveNode(next, id, parent, location.index + 1);
    }
    if (!change(next)) return;
    if (afterId === viewRootId) setViewRootId(parentId);
    const row = parentId ? rowId(id, parentId) : id;
    expandPath(projectRows(next), row); focus(row, true);
  }
  function sibling(id: string) { create(nodeLocation(outline, id)!.parentId, id); }
  function applyMove(next: Forest, id: string, edit = false) {
    if (!change(next)) return;
    const rows = projectRows(next);
    const nextScope = viewRootId && pane(viewRootId) === pane(id) ? findNode(rows, viewRootId) : undefined;
    const inView = visibleNodes(nextScope ? [nextScope] : rows, collapsed).some(n => n.id === id);
    if (inView) { focus(id, edit); setMovedId(null); }
    else {
      setEditingId(null); setMovedId(id);
      const fallback = scope?.id ?? visible.find(n => n.id !== id)?.id;
      if (fallback) focus(fallback);
      setNotice('Moved outside the visible outline. Your view is unchanged.');
    }
  }
  function move(id: string, direction: OutlineMove, edit = false) {
    const parent = nodeLocation(outline, id)?.parentId;
    if (fixedRoot(id) || (direction === 'outdent' && parent && fixedRoot(parent))) return;
    // A hidden completed sibling must not become an indent or reorder target.
    const next = outlineMove(forest, id, direction, mirror(id) ? outline : left, taskId);
    // Indenting while editing should expose the new parent without expanding unrelated branches.
    if (edit && next !== forest) {
      if (!change(next)) return;
      const rows = projectRows(next);
      expandPath(rows, id);
      if (viewRootId && pane(viewRootId) === pane(id) && !findNode(findNode(rows, viewRootId)?.children ?? [], id) && id !== viewRootId) {
        setEditingId(null); setMovedId(id); focus(viewRootId);
      } else focus(id, true);
    } else applyMove(next, id, edit);
  }
  function zoom(id: string | null) {
    setViewRootId(id); setEditingId(null);
    const group = expanded ?? pane(viewRootId);
    const target = id ?? (group ? quadrantsByGroup?.[group][0]?.id : left[0]?.id);
    if (target) focus(target);
  }
  function toggleFold(id: string, close: boolean) {
    const next = new Set(collapsed); if (close) next.add(id); else next.delete(id);
    if (!close) {
      const node = findNode(outline, id);
      if (node) expandToFirstUnchecked(node, next);
    }
    setCollapsed(next);
    if (close && selectedId && findNode(findNode(outline, id)?.children ?? [], selectedId)) focus(id);
  }
  function remove(id: string, preferPrevious = false, keepChildren = false) {
    if (fixedRoot(id) || !findNode(outline, id)) return;
    const path = nodePath(view || mirror(id) ? outline : forest, id);
    const location = nodeLocation(view || mirror(id) ? outline : forest, id)!;
    const next = keepChildren ? deleteCell(forest, taskId(id)) : deleteNode(forest, taskId(id));
    const previous = location.siblings[location.index - 1]?.id;
    const following = (keepChildren ? location.siblings[location.index].children[0]?.id : undefined) ?? location.siblings[location.index + 1]?.id;
    const target = preferPrevious ? previous ?? location.parentId ?? following : following ?? previous ?? location.parentId;
    if (!change(next)) return;
    setPendingDelete(null); setEditingId(null);
    if (viewRootId && !findNode(projectRows(next), viewRootId)) setViewRootId(path.at(-2)?.id ?? null);
    if (target) focus(target); else { setSelectedId(null); setSelectedIds(new Set()); setSelectionAnchor(null); setFocusRequest({ id: '', edit: false }); }
    setNotice(keepChildren ? 'Cell deleted; children promoted in place. Undo restores it.' : 'Subtree deleted. Undo restores it, including descendants.');
  }
  function requestDelete(id: string) {
    if (fixedRoot(id)) return;
    if (findNode(forest, taskId(id))!.children.length) setPendingDelete(id); else remove(id);
  }
  const workspaceName = host?.name ?? space?.index.spaces.find(item => item.id === spaceId)?.name ?? 'backup';
  const pdfSelection = useMemo(() => selectedId && !view ? nodePath(forest, taskId(selectedId)) : [], [forest, selectedId, view]);
  const pdfRoot = pdfScope === 'project' ? pdfSelection[0] : pdfSelection.at(-1);
  async function exportPdf(id?: string) {
    if (rendering || !forest.length) return;
    const root = id ? findNode(forest, id) : undefined;
    if (id && !root) return;
    const name = root ? root.title.trim() || t('Untitled task') : workspaceName;
    const scope = root ? forest.includes(root) ? 'Project' : 'Subtree' : host ? 'Document' : 'Workspace';
    setRendering(true);
    setNotice('Preparing PDF…');
    try {
      const { renderPdf } = await import('./pdf');
      const bytes = await renderPdf(root ? [root] : forest, scope, name, t);
      const file = Array.from(name.replace(/[\\/:*?"<>|\x00-\x1f]/g, '-')).slice(0, 50).join('');
      const buffer = bytes.slice().buffer;
      if (host) host.onExport({ format: 'pdf', bytes: buffer, name: file });
      else download(buffer, 'pdf', file);
      setNotice('');
    } catch { setNotice('PDF export failed. Please try again.'); }
    finally { setRendering(false); }
  }
  function exportTree(format: 'json' | 'md') {
    setExportError('');
    const options = { goals: includeGoals, queue: includeQueue, deadlines: includeDeadlines };
    try {
      if (host) host.onExport({ forest: exportNodes(forest, options), format,
        graph: includeGoals && host.graph ? host.graph : { goals: [] } });
      else if (space) download(browserExport(space.index, forest, catalog, exportAll, options, format),
        format, exportAll ? 'all-workspaces' : workspaceName);
    } catch (error) { setExportError(error instanceof Error ? error.message : 'Export failed.'); }
  }
  async function readBackup(file: File, format: 'json' | 'md') {
    const version = ++importVersion.current; setRestorePreview(undefined); setPendingImport(null); setImportError(''); setImportFormat(format);
    try {
      if (file.size > 16 * 1024 * 1024) throw new Error('Backup exceeds the 16 MB import limit.');
      const source = format === 'md' ? decodeMarkdown(await file.arrayBuffer()) : await file.text();
      if (version !== importVersion.current) return;
      const plan = readBackupFile(source, format, file.size);
      if ('workspaces' in plan) {
        if (!space) throw new Error('Restore this workspace backup in the browser.');
        setRestorePreview(previewRestore(plan, space.index));
      } else {
        setHasImportedGoals(plan.goals.length > 0);
        setPendingImport(plan.forest);
      }
    } catch (error) {
      if (version === importVersion.current) setImportError(error instanceof Error ? error.message : 'Could not read backup.');
    }
  }
  // Firefox can dispatch clipboard events on the body or the last selection container.
  useEffect(() => {
    if (goalsOpen || fullPage) return;
    const copy = (event: ClipboardEvent) => clipboard(event, 'copy');
    const cut = (event: ClipboardEvent) => clipboard(event, 'cut');
    const paste = (event: ClipboardEvent) => clipboard(event, 'paste');
    document.addEventListener('copy', copy);
    document.addEventListener('cut', cut);
    document.addEventListener('paste', paste);
    return () => {
      document.removeEventListener('copy', copy);
      document.removeEventListener('cut', cut);
      document.removeEventListener('paste', paste);
    };
  });
  function inEditor(target: Element) {
    return (editor.current?.contains(target) || !!target.closest('.toolbar'))
      && !target.closest('input, textarea, select, [contenteditable="true"], .settings-panel, .gantt-track, .gantt-heading');
  }
  function clipboard(event: ClipboardEvent, operation: 'copy' | 'cut' | 'paste') {
    const origin = event.target as HTMLElement | null;
    if (document.activeElement?.closest('.space-switcher')) return;
    const target = editor.current?.contains(origin) || origin?.closest('.toolbar') ? origin : document.activeElement;
    if (!target || !event.clipboardData || initial.error || composing.current || pointer.current || annotation || pendingDelete || restorePreview || pendingImport !== null ||
        !inEditor(target)) return;
    const id = target.closest<HTMLElement>('[data-row-id]')?.dataset.rowId ?? selectedId;
    if (operation !== 'paste' && !id) return;
    event.preventDefault();
    try {
      if (operation === 'paste') {
        if (id ? fixedRoot(id) : view || expanded) return;
        const incoming = readClipboardTree(event.clipboardData.getData(TREE_CLIPBOARD_TYPE), event.clipboardData.getData('text/plain'));
        const cutToken = event.clipboardData.getData(CUT_CLIPBOARD_TYPE);
        // Some browsers expose only plain text on paste. Match our exact pending
        // Markdown snapshot in that case; unrelated clipboard contents stay copies.
        const moving = pendingCut && (cutToken ? cutToken === pendingCut.token : event.clipboardData.getData('text/plain') === pendingCut.text);
        const after = id && taskId(id);
        const result = moving ? moveSelection(forest, pendingCut.ids, after) : pasteTree(forest, incoming, after);
        if (!change(result.forest)) return;
        if (!view) setCatalog(current => mergeCatalog(current, discoverTools(incoming)));
        const rows = projectRows(result.forest);
        const ids = result.ids.map(item => id ? rowId(item, id) : item);
        if (id === viewRootId || (moving && viewRootId && pendingCut.ids.has(taskId(viewRootId)))) setViewRootId(nodeLocation(rows, ids[0])?.parentId ?? null);
        else if (viewRootId && !nodePath(rows, ids[0]).some(node => node.id === viewRootId)) setViewRootId(null);
        expandPath(rows, ids[0]);
        focus(ids[0]);
        setSelectedIds(new Set(ids));
        setNotice('Tasks pasted. Undo is available.');
      } else {
        const rows = id && !selectedIds.has(id) ? new Set([id]) : selectedIds;
        if (operation === 'cut' && [...rows].some(fixedRoot)) return;
        const nodes = selectedRoots(forest, new Set([...rows].map(taskId)));
        if (!nodes.length) return;
        // Write both formats before cutting; clipboard failures leave tasks intact.
        const text = exportMarkdown(nodes);
        event.clipboardData.setData('text/plain', text);
        event.clipboardData.setData(TREE_CLIPBOARD_TYPE, serializeForest(nodes));
        if (operation === 'cut') {
          const token = crypto.randomUUID();
          setTransfer(null);
          event.clipboardData.setData(CUT_CLIPBOARD_TYPE, token);
          setPendingCut({ token, text, ids: new Set(nodes.map(node => node.id)) });
          setNotice('Subtrees ready to move. Paste at the destination; Escape cancels.');
        } else {
          setPendingCut(null);
          setNotice('Subtree copied.');
        }
      }
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Clipboard operation failed.');
    }
  }
  function keyboard(event: KeyboardEvent) {
    if (host && (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') { event.preventDefault(); if (!composing.current) host.onSave(); return; }
    if (goalsOpen) return;
    if (pointer.current?.active) {
      if (event.key === 'Escape') { event.preventDefault(); endDrag(); }
      return;
    }
    if (pendingCut && event.key === 'Escape' && !composing.current) { event.preventDefault(); setPendingCut(null); setNotice('Cut cancelled.'); return; }
    if (initial.error || composing.current || event.nativeEvent.isComposing || event.keyCode === 229) return;
    if (expanded && !viewRootId && !editingId && !annotation && event.key === 'Escape') {
      event.preventDefault(); setExpanded(undefined); return;
    }
    if (fullPage && event.key === 'Escape') {
      event.preventDefault(); setFullPage(false); return;
    }
    const target = event.target as HTMLElement;
    const row = target.closest<HTMLElement>('[data-row-id]');
    const id = row?.dataset.rowId;
    const isTitle = target.matches('input[data-node-id]');
    const isRow = target === row;
    if (event.key === 'Backspace') {
      // A physical press that starts with text may erase text, never its task.
      // A fresh keydown resets this even if keyup occurred outside the editor.
      if (!event.repeat) {
        textBackspace.current = isTitle && (target as HTMLInputElement).value !== '';
        backwardBackspace.current = isTitle && !textBackspace.current;
      }
      if (event.repeat && textBackspace.current && (!isTitle || (target as HTMLInputElement).value === '')) {
        event.preventDefault(); return;
      }
    }
    if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === 'z') {
      if ((inEditor(target) || target.closest('.time-queue button, .gantt-lane') || (matrixOpen && !target.matches('input'))) && !annotation) {
        event.preventDefault(); restore(event.shiftKey ? 'redo' : 'undo');
      }
      return; // Text controls retain native undo.
    }
    if (!isTitle && !isRow) {
      // A node control/button can select a node without putting a caret in its title.
      // Ctrl+arrows work here too; other keys retain the control's native behavior.
      if (id && !target.matches('select') && !event.altKey && !event.metaKey) {
        if (event.ctrlKey && arrowMoves[event.key]) {
          event.preventDefault(); move(id, arrowMoves[event.key]);
        } else if (event.key === 'Escape') { event.preventDefault(); focus(id); }
      }
      return;
    }
    if (!id || event.metaKey) return;
    if (isRow && !event.ctrlKey && event.altKey && event.key.toLowerCase() === 'c') {
      event.preventDefault(); create(id); return;
    }
    if (event.altKey) return;
    if (isTitle) {
      if (event.ctrlKey) return;
      if (event.key === 'Backspace' && event.repeat && !event.shiftKey && textBackspace.current) {
        const input = target as HTMLInputElement;
        const end = input.selectionEnd ?? 0;
        if (end > 0 && input.selectionStart === end) {
          // Let native deletion handle the selection, including text undo.
          // Grapheme boundaries keep emoji and combining characters intact.
          const characters = Array.from(titleCharacters.segment(input.value.slice(0, end)));
          input.setSelectionRange(characters[Math.max(0, characters.length - 3)].index, end);
        }
      }
      if (event.key === 'Backspace' && !event.shiftKey && findNode(forest, taskId(id))?.title === '') {
        event.preventDefault();
        if (findNode(forest, taskId(id))!.children.length) requestDelete(id);
        else remove(id, true);
      }
      else if (event.key === 'Enter') {
        event.preventDefault();
        if (!collapsed.has(id) && findNode(outline, id)?.children.length) create(id, undefined, true);
        else sibling(id);
      }
      else if (event.key === 'Tab' && !event.ctrlKey) { event.preventDefault(); move(id, event.shiftKey ? 'outdent' : 'indent', true); }
      else if (event.key === 'Escape') { event.preventDefault(); editGroup.current = null; focus(id); }
      return;
    }
    if (event.ctrlKey) {
      if (arrowMoves[event.key]) { event.preventDefault(); move(id, arrowMoves[event.key]); }
      return;
    }
    const node = findNode(outline, id)!;
    const index = visible.findIndex(n => n.id === id);
    switch (event.key) {
      case 'ArrowUp': case 'ArrowDown': {
        event.preventDefault(); const next = visible[index + (event.key === 'ArrowUp' ? -1 : 1)]; if (next && pane(next.id) === pane(id)) focus(next.id); break;
      }
      case 'ArrowLeft': {
        event.preventDefault();
        if (node.children.length && !collapsed.has(id)) toggleFold(id, true);
        else { const parent = nodeLocation(outline, id)?.parentId; if (parent && visible.some(n => n.id === parent)) focus(parent); }
        break;
      }
      case 'ArrowRight':
        event.preventDefault();
        if (node.children.length && collapsed.has(id)) toggleFold(id, false);
        else if (node.children.length) focus(node.children[0].id);
        break;
      case 'Enter': case 'F2': event.preventDefault(); focus(id, true); break;
      case 'm': case 'M': {
        if (view || mirror(id) || !space || space.index.spaces.length < 2) return;
        event.preventDefault();
        event.currentTarget.querySelector<HTMLButtonElement>('.space-tabs [data-space-id]')?.focus();
        break;
      }
      case 'f': case 'F': event.preventDefault(); zoom(id); break;
      case 'h': case 'H': event.preventDefault(); if (!event.repeat) change(toggleVisibility(forest, taskId(id))); break;
      case 'q': case 'Q': event.preventDefault(); setAnnotation({ id, anchor: target, kind: 'tag' }); break;
      case 't': case 'T': event.preventDefault(); setAnnotation({ id, anchor: target, kind: 'tools' }); break;
      case 'b': case 'B': event.preventDefault(); sibling(id); break;
      case 'c': case 'C': event.preventDefault(); create(id, undefined, true); break;
      case ' ': event.preventDefault(); change(toggleCompletion(forest, taskId(id))); break;
      case 'Backspace': event.preventDefault(); remove(id, backwardBackspace.current); break;
      case 'Delete':
        event.preventDefault();
        if (event.shiftKey) remove(id, false, true); else requestDelete(id);
        break;
      case 'Escape': if (viewRootId) { event.preventDefault(); zoom(nodeLocation(outline, viewRootId)?.parentId ?? null); } break;
    }
  }
  function closeAnnotation(restoreFocus = true) {
    setAnnotation(null);
    if (restoreFocus && annotation) focus(annotation.id);
  }

  function assignTools(id: string, tools: string[]) {
    change(updateNode(forest, taskId(id), node => {
      const { tool, tools: previous, ...rest } = node;
      return { ...rest, ...toolFields(tools) };
    }));
    setAnnotation(null);
    focus(id);
  }

  function dropAction(id: string, action: string, anchor: HTMLElement) {
    if (action === 'focus') zoom(id);
    else if (action === 'pdf') void exportPdf(taskId(id));
    else if (action === 'archive' || action === 'hide') change(toggleVisibility(forest, taskId(id)));
    else if (action === 'cell' || action === 'subtree') remove(id, false, action === 'cell');
    else if (action === 'create' || action === 'tag') setAnnotation({ id, anchor, kind: action });
    else if (action.startsWith('tool:')) {
      const name = action.slice(5);
      const tools = taskTools(findNode(forest, taskId(id))!);
      const rest = tools.filter(tool => toolKey(tool) !== toolKey(name));
      assignTools(id, rest.length === tools.length ? [...tools, name] : rest);
    }
  }
  const selected = matrixOpen && selectedId ? findNode(forest, taskId(selectedId)) : undefined;
  const priority = selected ? contexts.get(selected.id) : undefined;
  const inherited = !!priority?.owner && priority.owner !== selected?.id;
  const available = !!selected && !selected.done && !inherited;
  function place(row: string, group?: Group) {
    const id = taskId(row);
    const context = contexts.get(id);
    if (context?.owner && context.owner !== id) { setNotice('Inherited from an ancestor'); return; }
    if (!change(classify(forest, id, group))) return;
    if (group) {
      const next = new Set(collapsed);
      next.delete(prefix + id);
      setCollapsed(next);
      focus(prefix + id);
    } else if (!expanded) {
      const source = flatten(left).find(node => sourceId(node.id) === id);
      if (source) { expandPath(left, source.id); focus(source.id); }
    }
  }
  function previewDrop(x: number, y: number) {
    const hit = document.elementFromPoint(x, y);
    const target = queueTarget(hit, y);
    setQueueDrop(old => old?.day === target?.day && old?.slot === target?.slot ? old : target);
    if (pointer.current?.entry) return { target };
    const action = hit?.closest<HTMLElement>('[data-task-drop]')?.dataset.taskDrop;
    setAction(action);
    const originId = pointer.current?.id;
    const group = hit?.closest<HTMLElement>('[data-quadrant]')?.dataset.quadrant as Group | undefined;
    const from = pane(originId);
    const assignment: Group | 'clear' | undefined = group && group !== from ? group :
      from && hit?.closest('.matrix-source') && !hit.closest('.space-strip') ? 'clear' : undefined;
    setMatrixDrop(assignment);
    const destination = from ? undefined : hit?.closest<HTMLElement>('[data-space-id]')?.dataset.spaceId;
    setDropSpace(destination && destination !== spaceId ? destination : null);
    const tail = hit?.closest<HTMLElement>('[data-tail-id]');
    const row = hit?.closest<HTMLElement>('[data-row-id]');
    const id = tail?.dataset.tailId ?? row?.dataset.rowId;
    const source = originId ? findNode(forest, taskId(originId)) : undefined;
    let next: Drop | null = null;
    if (id && !assignment && from === group && source && originId && !fixedRoot(originId) && !findNode([source], taskId(id))) {
      const rect = row?.getBoundingClientRect();
      const ratio = rect ? (y - rect.top) / rect.height : 1;
      next = { id, position: tail ? 'after' : ratio < .25 ? 'before' : ratio > .75 ? 'after' : 'inside' };
      if (fixedRoot(id) && next.position !== 'inside') next = null;
    }
    if (next?.id !== dropRef.current?.id || next?.position !== dropRef.current?.position) {
      dropRef.current = next; setDrop(next);
    }
    return { destination, target, action, assignment };
  }
  function pointerDown(event: PointerEvent, id: string, entry?: QueueEntry) {
    if (event.button !== 0) return;
    event.preventDefault();
    suppressControlClick.current = null;
    pointer.current = { id, x: event.clientX, y: event.clientY, startX: event.clientX, startY: event.clientY, active: false, entry };
    event.currentTarget.setPointerCapture(event.pointerId);
    if (entry) {
      (event.currentTarget as HTMLElement).focus({ preventScroll: true });
      return;
    }
    if ((space || panel) && selectedIds.has(id) && selectedIds.size > 1) {
      setEditingId(null); setSelectedId(id); setFocusRequest({ id, edit: false });
    } else focus(id);
  }
  function pointerMove(event: PointerEvent, forceDrag = false) {
    const current = pointer.current; if (!current) return;
    current.x = event.clientX; current.y = event.clientY;
    if (!forceDrag && !current.active && Math.hypot(current.x - current.startX, current.y - current.startY) < 5) return;
    current.active = true;
    suppressControlClick.current = current.id;
    if (current.entry) setQueueDrag(current.entry);
    else setDraggedId(current.id);
    previewDrop(current.x, current.y);
  }
  function endDrag() {
    pointer.current = null; dropRef.current = null;
    setMatrixDrop(undefined); setDraggedId(null); setAction(undefined); setDrop(null); setDropSpace(null); setQueueDrop(null); setQueueDrag(null);
  }
  function pointerUp(event: PointerEvent) {
    const current = pointer.current;
    if (current && !current.entry && !current.active && selectedIds.size > 1) focus(current.id);
    if (current?.active) {
      const { destination, target: date, action, assignment } = previewDrop(event.clientX, event.clientY);
      const target = dropRef.current;
      if (action) dropAction(current.id, action, event.currentTarget as HTMLElement);
      else if (assignment) place(current.id, assignment === 'clear' ? undefined : assignment);
      else if (date) arrangeQueue(date, current.entry);
      else if (destination) moveToWorkspace(current.id, destination);
      else if (!current.entry && target) {
        const id = taskId(current.id);
        applyMove(moveRelative(forest, id, taskId(target.id), target.position), rowId(id, target.id));
      }
    }
    endDrag();
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
  }
  function selectMultiple(id: string, range: boolean) {
    if (pane(id) !== pane(selectedId)) { focus(id); return; }
    const next = range ? selectionRange(visible, selectionAnchor ?? selectedId, id) : new Set(selectedIds);
    if (!range) { if (next.has(id)) next.delete(id); else next.add(id); }
    const primary = next.has(id) ? id : visible.find(node => next.has(node.id))?.id ?? null;
    setSelectedIds(next); setSelectedId(primary); setEditingId(null);
    if (!selectionAnchor) setSelectionAnchor(id);
    setFocusRequest({ id: primary ?? '', edit: false });
  }
  function rowFocused(id: string) {
    setSelectedId(id);
    if (!selectedIds.has(id)) { setSelectedIds(new Set([id])); setSelectionAnchor(id); }
  }
  function renderNodes(nodes: Forest, level = 1) {
    const pathIndex = nodes.findIndex(node => selectedPath.has(node.id));
    return <ul className="nodes" role={level === 1 ? 'tree' : 'group'} aria-label={level === 1 ? t("Outline") : undefined} aria-multiselectable={level === 1 ? true : undefined}>
      {gantt && level === 1 && <GanttCurrent view={timeline} />}
      {nodes.map((node, index) => {
      const id = taskId(node.id);
      const context = contexts.get(id);
      const ancestor = deadlineDisplay === 'hide' ? undefined : context?.ancestorDeadline;
      const ancestorHint = ancestor && t('Earliest ancestor deadline: {day}', { day: ancestor });
      const deadline = deadlineDisplay === 'hide' ? undefined : dateFor(node, 'deadlines');
      const earliest = earliestDeadline(ancestor, deadline);
      const days = earliest && deadlineDisplay === 'days' ? daysBetween(today, earliest) : undefined;
      const ownHint = deadline && t('Due {day}', { day: deadline });
      const deadlineHint = ownHint && ancestorHint ? ownHint + ' · ' + ancestorHint : ownHint || ancestorHint;
      const label = node.title || t("untitled task");
      const tags = view === 'deadlines' || mirror(node.id) ? context?.tags ?? [] : [queueTag(node)].filter(Boolean);
      const priority = showPriorities && context?.group ? quadrants[context.group] : undefined;
      const tools = taskTools(node);
      const entry = combined?.entries.get(id);
      const done = preview && preview.id === id ? !preview.done : checking.has(id) || node.done;
      const project = level === 1 && ((!view && !scope && !mirror(node.id)) || forest.some(root => root.id === id));
      const marked = isMarked(node, project);
      const closed = collapsed.has(node.id);
      const dropClass = drop?.id === node.id ? `drop-${drop.position}` : '';
      const pathClass = selectedPath.has(node.id) ? `on-path ${node.id !== selectedId ? 'path-ancestor' : ''}` : '';
      return <li key={node.id} role="none" style={gantt ? { '--level': level - 1 } as CSSProperties : undefined} className={`branch ${dropClass} ${pathClass} ${level > 1 && index < pathIndex ? 'before-path' : ''}`}>
        <span className="tree-stem" aria-hidden="true" />
        <span className="tree-junction" aria-hidden="true" />
        {gantt && level > 1 && index < nodes.length - 1 && <span className="gantt-stem" aria-hidden="true" />}
        {gantt && <GanttDeadlines node={node} axis={timeline.axis} ancestors={level === 1 ? scopePath.slice(0, -1) : []} />}
        <div className="row-shell">
        <div role="treeitem" aria-label={label} aria-description={deadlineHint} aria-level={level} aria-selected={selectedIds.has(node.id)}
          aria-expanded={node.children.length ? !closed : undefined} data-row-id={node.id}
          tabIndex={selectedId === node.id || (!selectedId && visible[0]?.id === node.id) ? 0 : -1}
          className={`node ${done ? 'done' : ''} ${selectedIds.has(node.id) ? 'active' : ''} ${draggedId === node.id || (dropSpace && selectedIds.has(node.id)) ? 'dragging' : ''} ${pendingCut && nodePath(forest, id).some(ancestor => pendingCut.ids.has(ancestor.id)) ? 'pre-cut' : ''}`}
          onFocusCapture={() => rowFocused(node.id)}
          onPointerDownCapture={event => {
            if (!editingId && (event.ctrlKey || event.metaKey || event.shiftKey)) { event.preventDefault(); event.stopPropagation(); }
          }}
          onClickCapture={event => {
            if (!editingId && (event.ctrlKey || event.metaKey || event.shiftKey)) {
              event.preventDefault(); event.stopPropagation(); selectMultiple(node.id, event.shiftKey);
            }
          }}
          onFocus={event => { if (event.target === event.currentTarget) { setSelectedId(node.id); setEditingId(null); } }}
          onClick={event => { if (event.target === event.currentTarget) focus(node.id); }}
          >
          <NodeControl expansionMarker={expandedBars ? done || uncheckedBars : uncheckedBars && closed} instantMarker={!expandedBars} title={label} displayDone={done}
            onPreview={active => setCompletionPreview(current => active ? node.id : current === node.id ? null : current)}
            expanded={!closed} hasChildren={!!node.children.length}
            setExpanded={expanded => toggleFold(node.id, !expanded)}
            toggleDone={() => change(toggleCompletion(forest, id))}
            ignoreClick={() => suppressControlClick.current === node.id}
            onPointerDown={event => pointerDown(event, node.id)} onPointerMove={pointerMove} onPointerUp={pointerUp}
            onPointerCancel={endDrag} onLostPointerCapture={endDrag} />
          <div className="task-label">
            <input className="title" title={node.title} data-node-id={node.id} aria-label={t("Task title")} placeholder={t("Task title")}
              readOnly={editingId !== node.id} tabIndex={editingId === node.id ? 0 : -1}
              value={node.title} onClick={() => focus(node.id, true)}
              onBlur={() => { editGroup.current = null; setEditingId(current => current === node.id ? null : current); }}
              onCompositionStart={() => { composing.current = true; }} onCompositionEnd={() => { composing.current = false; }}
              onChange={event => change(updateNode(forest, id, n => ({ ...n, title: event.target.value })), node.id)} />
            {level === 1 && entry && <span className="source-workspace" title={entry.source.name}>{entry.source.name}</span>}
            {marked && <span className="visibility-tag">{t(project ? 'Archived' : 'Hidden')}</span>}
            {(tags.length > 0 || priority || tools.length > 0) && <span className="tool-badges">
              {tags.map(tag => <span key={'tag:' + tag} className={`tool-badge tool-color-${toolColor(tag)}`} title={t('Queue tag') + ' · ' + tag}>#{tag}</span>)}
              {priority && priority.slice(1).map(label => <span key={'priority:' + label} className="tool-badge priority-badge"
                data-positive={label === 'Urgent' || label === 'Important'}>{t(label)}</span>)}
              {tools.map(tool => <span key={'tool:' + tool} className={`tool-badge tool-color-${toolColor(tool)}`} title={tool}>{tool}</span>)}
            </span>}
          </div>
          {deadlineHint && <span className={`task-deadline${days !== undefined && days < 0 ? ' overdue' : ''}`} title={deadlineHint} aria-hidden="true">
            <EditorIcon name="flag" />{days !== undefined && countdown(days)}
          </span>}
        </div>
        {gantt && <span className="gantt-junction" aria-hidden="true" />}
        {gantt && <GanttTrack node={node} axis={timeline.axis}
          update={edit => {
            const source = entry?.source ?? queue.active;
            const original = entry?.node ?? findNode(source.forest, id);
            if (original) applyWorkspaceChanges(changePlan(queue.sources, { source, node: original }, edit));
          }} />}
        </div>
        {node.children.length > 0 && !closed && renderNodes(node.children, level + 1)}
        <div className="drop-tail" data-tail-id={node.id} aria-hidden="true" />
      </li>;
    })}</ul>;
  }

  function depth(nodes: Forest): number {
    return nodes.reduce((level, node) => Math.max(level, collapsed.has(node.id) ? 1 : depth(node.children) + 1), 0);
  }
  const annotatedNode = annotation && findNode(forest, taskId(annotation.id));
  const destination = space?.index.spaces.find(item => item.id === transfer?.destination);
  const dropName = space?.index.spaces.find(item => item.id === dropSpace)?.name ?? t('New workspace');
  const movePrompt = selectedIds.size > 1
    ? t('Move {count} selected tasks to {name}', { count: selectedIds.size, name: dropName })
    : t('Move to {name}', { name: dropName });
  function closePage() {
    setGoalsOpen(false); setFullPage(false);
    setFocusRequest({ id: selectedId ?? '', edit: false });
  }
  function revealFromPage(id: string, workspace?: string) {
    setGoalsOpen(false); setMatrixOpen(false); setExpanded(undefined); switchDocument(false);
    revealTask(id, workspace);
  }
  function switchDocument(due: boolean) {
    if (documentDue === due) return;
    setDocumentDue(due); setAnnotation(null); setEditingId(null); setViewRootId(null);
    setSelectedId(null); setSelectedIds(new Set()); setSelectionAnchor(null);
    setPendingDelete(null); setMovedId(null); setPendingCut(null);
  }
  function toggleMatrix(enabled: boolean) {
    setMatrixOpen(enabled); setExpanded(undefined); switchDocument(false);
    if (enabled) { setPanel(null); setGantt(false); }
    if (matrixOpen && !documentDue && mirror(selectedId) && selectedId) {
      const source = flatten(left).find(node => sourceId(node.id) === taskId(selectedId));
      if (source) { expandPath(left, source.id); focus(source.id); }
    }
    if (matrixOpen || enabled) { setAnnotation(null); setEditingId(null); }
  }
  const showTree = !goalsOpen && !fullPage;
  const switcher = space && showTree && <WorkspaceSwitcher index={space.index} tabScroll={space.tabScroll} lastClick={space.lastClick}
      view={space.view} onView={next => { if (!initial.error && !saveError) space.switchView(next, session()); }}
      canDelete={!initial.error && !saveError} onUpdate={switchSpace} receiving={!view && !!draggedId && !mirror(draggedId)} dropSpace={dropSpace}
      onMove={id => { if (selectedId) moveToWorkspace(selectedId, id); }}
      onEscape={() => setFocusRequest({ id: selectedId ?? '', edit: false })} />;
  return <main className={`outline-editor${goalsOpen ? ' with-map' : matrixOpen ? ' with-matrix' : gantt ? ' with-gantt' : fullPage ? ' queue-page' : panel ? ' with-queue' : ''}`} onKeyDown={keyboard}>
    <header>
      <h1 className="brand"><EditorIcon name="branch" />{t("Branchfold")}</h1>
      {!initial.error && <div className="toolbar">
        {!goalsOpen && <>
        <button className="icon-button" title={t("Undo")} disabled={!past.length && !pendingCut} onClick={() => restore('undo')}>
          <EditorIcon name="undo" /><span className="sr-only">{t("Undo")}</span>
        </button>
        <button className="icon-button" title={t("Redo")} disabled={!future.length} onClick={() => restore('redo')}>
          <EditorIcon name="redo" /><span className="sr-only">{t("Redo")}</span>
        </button>
        </>}
        <button className="goals-trigger" aria-label={t(showTree ? 'Goals' : 'Task tree')} title={t(showTree ? 'Long-term goals' : 'Task tree')}
          onClick={() => {
            if (showTree) { setGoalsOpen(true); setAnnotation(null); setEditingId(null); }
            else closePage();
          }}>
          {showTree ? <><EditorIcon name="goals" /><span>{t('Goals')}</span></> : '← ' + t('Task tree')}
        </button>
        {showTree && <>
        <button className="matrix-trigger" aria-label={t('Matrix')} title={t('Eisenhower Matrix')} aria-pressed={matrixOpen} onClick={() => toggleMatrix(!matrixOpen)}>
          <EditorIcon name="matrix" /><span>{t('Matrix')}</span>
        </button>
        <div className="queue-switch">
          <button className="gantt-trigger" aria-label={t('Gantt')} title={t('Gantt chart')} aria-pressed={gantt} onClick={() => { toggleMatrix(false); setGantt(!gantt); }}>
            <EditorIcon name="gantt" /><span>{t('Gantt')}</span>
          </button>
          <button className="queue-trigger" aria-label={t('Queue')} title={t('Time queue')} aria-pressed={!gantt && panel === 'schedule'}
            onClick={() => { toggleMatrix(false); setPanel(!gantt && panel === 'schedule' ? null : 'schedule'); setGantt(false); }}><EditorIcon name="queue" /><span>{t('Queue')}</span></button>
          <button className="deadline-trigger" aria-label={t('Deadlines')} title={t('Deadlines')} aria-pressed={!gantt && panel === 'deadlines'}
            onClick={() => { toggleMatrix(false); setPanel(!gantt && panel === 'deadlines' ? null : 'deadlines'); setGantt(false); }}><EditorIcon name="flag" /><span>{t('Deadlines')}</span></button>
        </div>
        <SettingsPanel tools={!view && <ToolCatalogSettings names={toolOptions} manual={catalog.manual} onChange={setCatalog} />}>
          {!view && <>
          <input ref={markdownInput} type="file" hidden accept=".md,.markdown,text/markdown,text/plain" aria-label={t("Markdown import")} onChange={event => { const file = event.target.files?.[0]; if (file) void readBackup(file, 'md'); event.target.value = ''; }} />
          <input ref={fileInput} type="file" hidden accept=".json,application/json" aria-label={t("JSON backup")} onChange={event => { const file = event.target.files?.[0]; if (file) void readBackup(file, 'json'); event.target.value = ''; }} />
          </>}
          <fieldset><legend>{t("Tree display")}</legend>
            <button aria-pressed={directoryGuides} onClick={() => setDirectoryGuides(current => !current)}>{t("Directory guides")}</button>
            {directoryGuides && <button aria-pressed={ancestorTitles} onClick={() => setAncestorTitles(current => !current)}>{t("Ancestor titles")}</button>}
            <button aria-pressed={uncheckedBars} onClick={() => setUncheckedBars(current => !current)}>{t("Unchecked branch bars")}</button>
            <button aria-pressed={expandedBars} onClick={() => setExpandedBars(current => !current)}>{t("Expanded branch bars")}</button>
            <button aria-pressed={leafDrawings} onClick={() => setLeafDrawings(current => !current)}>{t("Leaf drawings")}</button>
            <button aria-pressed={showPriorities} onClick={() => setShowPriorities(!showPriorities)}>{t('Priority labels')}</button>
            <button aria-pressed={showIntervals} onClick={() => setShowIntervals(!showIntervals)}>{t('Descendant intervals')}</button>
            <label className="deadline-setting">{t('Deadline flags')}
              <select value={deadlineDisplay} onChange={event => setDeadlineDisplay(event.target.value as DeadlineDisplay)}>
                <option value="hide">{t('Hide')}</option>
                <option value="icon">{t('Icon only')}</option>
                <option value="days">{t('Icon with days left')}</option>
              </select>
            </label>
          </fieldset>
          <fieldset className="files finished-work"><legend>{t('Finished work')}</legend>
            {(['projects','tasks'] as const).map(key => <label key={key}>
              {t(key === 'projects' ? 'Finished projects' : 'Finished subtasks')}
              <select value={filters[key]} onChange={e => { setRevealed(null); setFilter(key, e.target.value as Visibility); }}>
                <option value="show">{t('Show all')}</option>
                <option value="manual">{t(key === 'projects' ? 'Hide archived only' : 'Hide marked only')}</option>
                <option value="hide">{t('Hide all')}</option>
              </select>
            </label>)}
          </fieldset>
          {!view && <fieldset className="files"><legend>{t("Import and export")}</legend>
            <label>{t("Import mode")}<select aria-label={t("Import mode")} value={importMode} onChange={event => setImportMode(event.target.value as 'replace' | 'append')}><option value="replace">{t("Replace tree")}</option><option value="append">{t("Append roots")}</option></select></label>
            {space && <label>{t('Export scope')}
              <select aria-label={t('Export scope')} value={exportAll ? 'all' : 'current'} onChange={e => setExportAll(e.target.value === 'all')}>
                <option value="current">{t('Current workspace')}</option>
                <option value="all">{t('All information')}</option>
              </select>
            </label>}
            <label className="setting-toggle">{t(space && !exportAll ? 'Include ancestor goals' : 'Include goals')}
              <input type="checkbox" checked={includeGoals} onChange={e => setIncludeGoals(e.target.checked)} />
            </label>
            <label className="setting-toggle">{t('Include queue')}
              <input type="checkbox" checked={includeQueue} onChange={e => setIncludeQueue(e.target.checked)} />
            </label>
            <label className="setting-toggle">{t('Include deadlines')}
              <input type="checkbox" checked={includeDeadlines} onChange={e => setIncludeDeadlines(e.target.checked)} />
            </label>
            {exportError && <p role="alert" className="warning">{t(exportError)}</p>}
            {(['md', 'json'] as const).map(format => <div key={format}>
              <span>{format === 'md' ? 'Markdown' : 'JSON'}</span>
              <button aria-label={t(format === 'md' ? 'Import Markdown' : 'Import JSON')} onClick={() => (format === 'md' ? markdownInput : fileInput).current?.click()}>{t("Import")}</button>
              <button aria-label={t(format === 'md' ? 'Export Markdown' : 'Export JSON')} onClick={() => exportTree(format)}>{t("Export")}</button>
            </div>)}
            <div className="pdf-export">
              <span>PDF</span>
              <select aria-label={t('PDF scope')} value={pdfScope} onChange={e => setPdfScope(e.target.value)}>
                <option value="all">{t(host ? 'Document' : 'Workspace')}</option>
                <option value="project" disabled={!pdfSelection.length}>{t('Selected project')}</option>
                <option value="branch" disabled={!pdfSelection.length}>{t('Selected subtree')}</option>
              </select>
              <button aria-label={t('Export as PDF')} disabled={rendering || !forest.length || (pdfScope !== 'all' && !pdfRoot)}
                onClick={() => void exportPdf(pdfScope === 'all' ? undefined : pdfRoot?.id)}>{rendering ? '…' : t('Export')}</button>
            </div>
            <small>{t('PDF includes folded and hidden tasks.')}</small>
          </fieldset>}
        </SettingsPanel>
        </>}
      </div>}
    </header>
    {annotation && annotatedNode && (annotation.kind === 'tag' ? <QueueTagEditor key={annotation.id} anchor={annotation.anchor}
      initial={queueTag(annotatedNode)} onClose={closeAnnotation}
      onSave={tag => {
        if (queueTag(annotatedNode) !== tag) change(updateNode(forest, taskId(annotation.id), n => setQueueTag(n, tag)));
        closeAnnotation();
      }} /> : <ToolEditor key={annotation.id} anchor={annotation.anchor} createOnly={annotation.kind === 'create'}
      initial={taskTools(annotatedNode)} options={toolOptions}
      onCreate={name => { if (!view) setCatalog(current => mergeCatalog(current, [name])); }}
      onClose={closeAnnotation}
      onSave={tools => assignTools(annotation.id, tools)} />)}
    {host?.toolbar}
    {goalsOpen ? <GoalMap sources={queue.sources} unavailable={queue.unavailable}
      initial={host ? host.graph ?? { goals: [] } : undefined} onChange={host?.onGoals}
      onRenameProject={(project, title) => {
        const source = queue.sources.find(s => s.id === project.workspace);
        if (!source || !source.forest.some(n => n.id === project.id && n.title === project.title)) return false;
        return applyWorkspaceChanges(new Map([[source, updateNode(source.forest, project.id, node => ({ ...node, title }))]]));
      }}
      onClose={closePage} onReveal={revealFromPage} /> : <>
    {(!matrixOpen || initial.error) && switcher}
    {transfer && <div className="move-feedback" role={transfer.error ? 'alert' : 'status'}>
      {transfer.error && <span>{t(transfer.error)}</span>}
      {space && destination && <>
        <span>{t('Moved to {name}', { name: destination.name })}</span>
        <button onClick={() => openSpace(destination.id)}>{t('Open')}</button>
        <button onClick={() => restore('undo')}>{t('Undo move')}</button>
      </>}
      <button aria-label={t('Dismiss')} onClick={() => setTransfer(null)}>×</button>
    </div>}
    {initial.error ? <section role="alert" className="warning"><h2>{t("Your saved tree could not be opened.")}</h2><p>{t("Editing is paused to protect existing data. Storage may be unavailable, or the saved format may be invalid. No data has been overwritten. Restore browser storage access or recover the original data before reloading.")}</p></section> : <>
      <div className="editor-layout">
      <section hidden={fullPage} className={`workspace ${directoryGuides ? 'directory-guides' : ''} ${leafDrawings ? 'leaf-drawings' : ''} ${ancestorTitles ? 'ancestor-titles' : ''} ${draggedId ? 'is-dragging' : ''}`} aria-label={t("Task tree")} ref={editor}>
        {importError && <p role="alert" className="warning">{t("Backup not imported:")} {t(importError)}</p>}
        {restorePreview && space && <section className="import-preview" aria-label={t('Backup preview')}>
          <h3>{t('Replace all workspaces?')}</h3>
          <p>{t('This replaces all workspaces, tool lists, goals, queue entries and deadlines. Export a backup first. This cannot be undone.')}</p>
          <ul>{restorePreview.summary.map(s => <li key={s.name}>{s.name} · {t('{tasks} tasks in {roots} roots.', { tasks: s.tasks, roots: s.roots })}</li>)}</ul>
          <p>{t('Goals: {goals} · Queue entries: {queued} · Deadlines: {deadlines}', { goals: restorePreview.goals, queued: restorePreview.queued, deadlines: restorePreview.deadlines })}</p>
          <button disabled={saveError} onClick={() => {
            try { space.restored(restorePreview.restore()); }
            catch { setImportError('Restore failed. Check for newer changes or insufficient storage.'); }
          }}>{t('Replace all workspaces')}</button>
          <button onClick={() => { setRestorePreview(undefined); setImportError(''); }}>{t('Cancel import')}</button>
        </section>}
        {pendingImport !== null && <section className="import-preview" aria-label={t("Backup preview")}>
          <h3>{importMode === 'append' ? t("Append these tasks?") : forest.length ? t("Replace the current tree?") : t("Import this tree?")}</h3>
          <p>{t('{tasks} tasks in {roots} roots.', { tasks: flatten(pendingImport).length, roots: pendingImport.length })} {importMode === 'append' ? t("The imported roots will follow the existing roots.") : forest.length ? t("Current work will be replaced. Export it first if needed.") : t("The imported tasks will fill your empty outline.")}{' '}{t("Undo is available until you close this page.")}</p>
          {importFormat === 'md' && <p>{t("Only checklist tasks are imported. Headings, notes, and other unstructured content are omitted; the original file stays unchanged.")}</p>}
          {hasImportedGoals && <p>{t('This imports tasks only. To restore the shared goal map, import an All information backup in the browser.')}</p>}
          <ul>{pendingImport.slice(0, 5).map(node => <li key={node.id}>{node.title || t("Untitled task")}</li>)}</ul>
          <button onClick={() => {
            const next = importMode === 'append' ? appendForest(forest, pendingImport) : pendingImport;
            const folded = completedBranches(next);
            const first = defaultSelection(visibleNodes(filterOutline(next, filters), folded));
            change(next); setCatalog(current => mergeCatalog(current, discoverTools(pendingImport)));
            setPendingImport(null); setViewRootId(null); setCollapsed(folded);
            setMovedId(null); setPendingDelete(null); setEditingId(null);
            setSelectedId(first); setSelectedIds(new Set(first ? [first] : [])); setSelectionAnchor(first);
            setNotice('Backup imported. Undo is available.');
          }}>{importMode === 'append' ? t("Append tasks") : forest.length ? t("Replace tree") : t("Import tree")}</button>
          <button onClick={() => { importVersion.current++; setPendingImport(null); }}>{t("Cancel import")}</button>
        </section>}
        {deletion && pendingDelete && <section className="warning" aria-label={t("Delete confirmation")}><p>{t('Delete “{title}” and its {count} descendants? Undo can recover them during this session.', { title: deletion.title || t('Untitled task'), count: flatten(deletion.children).length })}</p>
          <button onClick={() => remove(pendingDelete)}>{t("Delete with descendants")}</button><button onClick={() => { setPendingDelete(null); focus(pendingDelete); }}>{t("Cancel deletion")}</button></section>}
        {scope && <nav aria-label={t("Subtree navigation")}><button onClick={() => zoom(null)}>{t("All tasks")}</button>
          {scopePath.map(node => <span key={node.id}> / <button aria-current={node.id === viewRootId ? 'page' : undefined} onClick={() => zoom(node.id)}>{node.title || t("Untitled task")}</button></span>)}
        </nav>}
        {movedId && findNode(outline, movedId) && <button className="goto" onClick={() => { setViewRootId(null); expandPath(outline, movedId); focus(movedId); setMovedId(null); }}>{t("Go to moved node")}</button>}
        {view && queue.unavailable.length > 0 && <p role="alert">{t('Could not read {names}', { names: queue.unavailable.join(', ') })}</p>}
        <div className={matrixOpen ? 'matrix-layout' : undefined} data-expanded={expanded}>
        {!expanded && <div className={matrixOpen ? 'matrix-source' : undefined} data-clearing={matrixDrop === 'clear' && !inherited || undefined}>
        {matrixOpen && (switcher || <div className="space-views">
          <button aria-current={!documentDue || undefined} onClick={() => switchDocument(false)}>{t('Document')}</button>
          <button aria-current={documentDue || undefined} onClick={() => switchDocument(true)}>{t('Deadlines')}</button>
        </div>)}
        {!shown.length && (view || forest.length > 0) && <p className="hidden-projects">{t(view === 'deadlines' ? 'No unfinished tasks with deadlines to show.' :
          !forest.length ? 'Create a project in a workspace to see it here.' : 'All projects are hidden. Change Finished projects in Settings to show them.')}</p>}
        {shown.length > 0 && <div className="tree-scroll" ref={timeline.viewport}
          style={gantt ? { '--depth': depth(shown) } as CSSProperties : undefined}>
          {gantt && <GanttHeader view={timeline} />}
          {renderNodes(shown)}
        </div>}
        {!scopedGroup && (!view || scope) && <div className={forest.length ? 'add-task' : 'empty'}>
          {!forest.length && <>
            <svg className="empty-tree" viewBox="0 0 116 86" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M21 22v39q0 6 6 6h14M21 42h20" />
              <circle cx="21" cy="12" r="7" strokeWidth="3" />
              <path d="M41 42q10-1 15-7 0 16-12 9m-3 23q10-1 15-7 0 16-12 9" />
              <path d="M40 12h42m-15 30h35M67 67h20" strokeWidth="5" />
            </svg>
            <h2>{t("Start your task tree")}</h2>
            <p>{t("Start with a project you can finish, then break it into smaller steps.")}</p>
          </>}
          <button className="primary" onClick={() => create(scope?.id ?? null)}>{scope ? t("+ Add task in this subtree") : t("+ Add root task")}</button>
          {!forest.length && <button onClick={() => markdownInput.current?.click()}>{t("Import from Markdown")}</button>}
        </div>}
        </div>}
        {matrix && <Matrix rows={matrix} expanded={expanded} current={priority?.group} inherited={inherited}
          available={available} over={matrixDrop}
          onPlace={group => { if (selectedId) place(selectedId, group); }}
          onExpand={group => {
            setExpanded(group);
            if (group && scope && scopedGroup !== group) setViewRootId(null);
            const target = group && (pane(selectedId) === group ? selectedId : matrix[group][0]?.id);
            if (target) focus(target);
          }}
          render={renderNodes} />}
        </div>
        {dragged && <DragActions node={dragged} fixed={!!draggedId && fixedRoot(draggedId)} project={forest.includes(dragged)} options={toolOptions} target={action}
          above={(pointer.current?.startY ?? 0) > innerHeight - 185}
          status={action === 'tag' ? t('Shown on this task and its descendants in the queue.') :
            action === 'pdf' ? t('PDF includes folded and hidden tasks.') :
            action === 'cell' && dragged.children.length ? t('Keep children in place') :
            action === 'subtree' ? t('Remove {count} tasks', { count: flatten([dragged]).length }) :
            matrixDrop ? inherited ? t('Inherited from an ancestor') : matrixDrop === 'clear' ? t('Clear priority') :
              t('Assign to {name}', { name: t(quadrants[matrixDrop][0]) }) :
            queueDrop ? t(panel === 'deadlines' ? 'Set deadline for {day}' : 'Schedule on {day}', { day: queueDrop.day }) : dropSpace ? movePrompt :
            drop ? t('Drop {position} {title}', { position: t(drop.position), title: findNode(outline, drop.id)?.title || t('untitled task') }) :
            t('Drop to apply · Esc to cancel')} />}
      </section>
      {panel && !gantt && <TimeQueue key={panel} {...queue} view={queueView} drop={queueDrop} dragging={queueDrag}
        today={today} fullPage={fullPage} onResize={() => { setFullPage(!fullPage); setEditingId(null); setAnnotation(null); }}
        draggedTask={queueDrag?.node ?? dragged}
        foldedDays={foldedDays} onToggleDay={toggleDay}
        selected={new Set([...selectedTasks].map(id => combined ? combined.entries.get(id)?.node : findNode(localForest, id)).filter(node => !!node))}
        onArrange={arrangeQueue} onComplete={completeQueuedTask} onReveal={revealTask} leafDrawings={leafDrawings}
        onPointerDown={(event, item) => pointerDown(event, item.node.id, item)}
        onPointerMove={pointerMove} onPointerUp={pointerUp} onCancel={endDrag}
        ignoreClick={id => suppressControlClick.current === id} />}
      </div>
      <footer>
        <div className="editor-status">
          {!!forest.length && <span className="mode" aria-live="polite">{editingId ? t("Editing") : t("Navigation")}</span>}
          <span role="status" className={saveError ? 'warning' : 'save-status'}>{host ? host.status : saveError ? t("Changes are only in memory: browser storage could not save them. Export JSON before leaving.") : t("Saved in this browser")}{notice && ` · ${t(notice)}`}</span>
        </div>
        {!fullPage && <ShortcutGuide />}
      </footer>
    </>}
    </>}
  </main>;
}
