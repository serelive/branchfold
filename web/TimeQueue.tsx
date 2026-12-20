import { useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent, type RefObject } from 'react';
import { dateFor, groupByDay, offsetDay, queueTags, validDay, type QueueEntry, type QueueKind, type QueueSource, type QueueTarget } from './queue';
import { loadForest, type Workspaces } from './storage';
import { useUI } from './preferences';
import { visibleNodes, type Forest, type TaskNode } from './tree';
import { toolColor } from './toolAnnotation';
import NodeControl from './NodeControl';
import EditorIcon from './EditorIcon';
import './queue.css';

export type QueueView = { start: string; scroll: number };

// Read inactive trees on opening, storage events and cross-workspace edits.
// The active source always reflects live edits, including unsaved VS Code changes.
export function useQueue(open: boolean, forest: Forest, index: Workspaces | undefined, revision: number, kind: QueueKind) {
  const [version, refresh] = useState(0);
  useEffect(() => {
    if (!open || !index) return;
    const changed = () => refresh(n => n + 1);
    window.addEventListener('storage', changed);
    return () => window.removeEventListener('storage', changed);
  }, [open, index]);
  const { saved, unavailable } = useMemo(() => {
    const saved = new Map<string, Forest>();
    const unavailable: string[] = [];
    if (open && index) for (const { id, name } of index.spaces) {
      if (id === index.active) continue;
      try { saved.set(id, loadForest(localStorage, id)); }
      catch { unavailable.push(name); }
    }
    return { saved, unavailable };
  }, [open, index, version, revision]);

  return useMemo(() => {
    const active: QueueSource = { ...index?.spaces.find(s => s.id === index.active), forest };
    const sources = index?.spaces.map(s => s.id === index.active ? active : { ...s, forest: saved.get(s.id) ?? [] });
    return { active, kind, unavailable, sources: sources ?? [active], groups: groupByDay(open ? sources ?? [active] : [], kind) };
  }, [open, index, forest, saved, unavailable, kind]);
}

export function queueTarget(hit: Element | null, y: number): QueueTarget | null {
  const day = hit?.closest<HTMLElement>('[data-queue-day]')?.dataset.queueDay;
  if (!day) return null;
  const row = hit?.closest<HTMLElement>('[data-queue-index]');
  if (!row) return { day };
  // Expanded descendants belong to their scheduled root. Dropping over
  // them inserts after the whole branch.
  const { top, height } = row.firstElementChild!.getBoundingClientRect();
  return { day, slot: Number(row.dataset.queueIndex) + (y >= top + height / 2 ? 1 : 0) };
}

type Props = ReturnType<typeof useQueue> & {
  fullPage: boolean;
  onResize: () => void;
  today: string;
  view: RefObject<QueueView>;
  drop: QueueTarget | null;
  dragging: QueueEntry | null;
  draggedTask?: TaskNode;
  selected: Set<TaskNode>;
  leafDrawings: boolean;
  foldedDays: Set<string>;
  onToggleDay: (day: string) => void;
  onComplete: (entry: QueueEntry) => void;
  onArrange: (target?: QueueTarget, item?: QueueEntry) => void;
  onReveal: (id: string, workspace?: string) => void;
  onPointerDown: (event: PointerEvent, item: QueueEntry) => void;
  onPointerMove: (event: PointerEvent, forceDrag?: boolean) => void;
  onPointerUp: (event: PointerEvent) => void;
  onCancel: () => void;
  ignoreClick: (id: string) => boolean;
};

const span = 42;

export default function TimeQueue({ fullPage, onResize, today, kind, sources, draggedTask, groups, unavailable, view, drop, dragging, selected, leafDrawings, foldedDays, onToggleDay,
  onArrange, onComplete, onReveal, onPointerDown, onPointerMove, onPointerUp, onCancel, ignoreClick }: Props) {
  const { t, chinese, showDeadlines, setShowDeadlines } = useUI();
  const deadlines = kind === 'deadlines';
  // Deadline references never occupy a scheduled slot or change drag ordering.
  const overlay = useMemo(() => showDeadlines && !deadlines ? groupByDay(sources, 'deadlines') : null,
    [showDeadlines, deadlines, sources]);
  const due = !deadlines && draggedTask ? dateFor(draggedTask, 'deadlines') : undefined;
  const late = due && drop && drop.day > due;
  const resizeLabel = t(fullPage ? 'Return to sidebar' : deadlines ? 'Expand Deadlines' : 'Expand Queue');
  const [start, setStart] = useState(view.current.start);
  const [expanded, setExpanded] = useState(new Set<string>());
  const [preview, setPreview] = useState<TaskNode | null>(null);
  // A descendant can appear under a branch and on its own date.
  const checking = useMemo(() => new Set(preview && !preview.done ? visibleNodes([preview], new Set()) : []), [preview]);
  const list = useRef<HTMLDivElement>(null);
  const format = useMemo(() => new Intl.DateTimeFormat(chinese ? 'zh-CN' : 'en-US',
    { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' }), [chinese]);


  const days = new Set(groups.keys());
  overlay?.forEach((_, day) => days.add(day));
  for (let i = 0; i < span; i++) days.add(offsetDay(start, i));
  const ordered = Array.from(days).sort();
  function jump(day: string) {
    if (!validDay(day)) return;
    setStart(day);
    view.current = { start: day, scroll: 0 };
    if (day === start) scrollToStart();
  }
  function scrollToStart() {
    const target = list.current?.querySelector<HTMLElement>(`[data-queue-day="${start}"]`);
    if (list.current && target) list.current.scrollTop = target.offsetTop;
  }
  useLayoutEffect(() => {
    const element = list.current!;
    if (view.current.scroll) element.scrollTop = view.current.scroll;
    else scrollToStart();
    return () => { if (view.current.start === start) view.current.scroll = element.scrollTop; };
  }, [start, view]);

  function toggle(key: string) {
    const next = new Set(expanded);
    if (next.has(key)) next.delete(key); else next.add(key);
    setExpanded(next);
  }

  function taskLabel({ node, source, tags = [] }: QueueEntry, day: string, done: boolean, nested = false) {
    const label = node.title || t('Untitled task');
    const deadline = overlay && dateFor(node, 'deadlines');
    const title = [...tags, label].join(' · ');
    const dueLabel = deadline && t('Due {day}', { day: deadline });
    return <button className="queue-link" onClick={() => onReveal(node.id, source.id)}
      title={dueLabel || t('Show in task tree')} aria-label={t('Show {title} in task tree', { title }) + (dueLabel ? ', ' + dueLabel : '')}>
      {!nested && source.name && <span className="queue-space">{source.name}</span>}
      {tags.map(tag => <span key={tag} className={`queue-tag tool-color-${toolColor(tag)}`}>#{tag}</span>)}
      <span className={done ? 'queue-done' : ''}>{label}</span>
      {deadline && <time className="queue-due" dateTime={deadline}>
        <EditorIcon name="flag" />{deadline === day ? t('Due') : deadline}
      </time>}
    </button>;
  }

  function entry(item: QueueEntry, day: string, position?: number, parent = '') {
    const { node, source, tags = [] } = item;
    const key = JSON.stringify([source.id, node.id]);
    const path = parent + key;
    const label = node.title || t('Untitled task');
    const contextLabel = [...tags, label].join(' · ');
    const open = expanded.has(path);
    const nested = position === undefined;
    const siblings = groups.get(day)!;
    const slot = drop?.day === day ? drop.slot ?? siblings.length : -1;
    let marker = '';
    if (slot === position) marker = 'drop-before';
    if (slot === siblings.length && position === slot - 1) marker = 'drop-after';
    const done = preview === node ? !node.done : node.done || checking.has(node);
    const click = t(node.children.length ? 'Click: expand/collapse' : 'Click: complete/reopen');
    return <li key={key} data-queue-index={position} className={marker}>
      <div className={`queue-item ${selected.has(node) ? 'current' : ''} ${dragging?.node === node ? 'dragging' : ''}`}>
        <NodeControl className={nested ? 'queue-child' : 'queue-handle drag-handle'} title={label}
          label={t(nested ? 'Subtask control {title}' : deadlines ? 'Move deadline for {title}' : 'Move {title} in queue', { title: contextLabel })}
          hint={t('{click} · Hold or press Space to complete/reopen', { click }) +
            (nested ? '' : ' · ' + t('Drag to move · Ctrl + ↑ / ↓ to reorder'))}
          expanded={open} hasChildren={!!node.children.length} setExpanded={() => toggle(path)}
          displayDone={done} expansionMarker={done} toggleDone={() => onComplete(item)}
          onPreview={show => setPreview(current => show ? node : current === node ? null : current)}
          ignoreClick={nested ? undefined : () => ignoreClick(node.id)}
          onPointerDown={nested ? undefined : event => onPointerDown(event, item)}
          onPointerMove={nested ? undefined : onPointerMove} onPointerUp={nested ? undefined : onPointerUp}
          onLostPointerCapture={nested ? undefined : onCancel} onPointerCancel={nested ? undefined : onCancel}
          onKeyDown={event => {
            if (event.key === ' ' && !event.ctrlKey && !event.metaKey && !event.altKey) {
              event.preventDefault();
              if (!event.repeat && !dragging) onComplete(item);
              return;
            }
            if (nested || !(event.ctrlKey || event.metaKey)) return;
            const delta = event.key === 'ArrowUp' ? -1 : event.key === 'ArrowDown' ? 1 : 0;
            if (!delta) return;
            event.preventDefault();
            if (position + delta >= 0 && position + delta < siblings.length)
              onArrange({ day, slot: position + (delta > 0 ? 2 : -1) }, item);
          }} />
        {taskLabel(item, day, done, nested)}
        {!nested && <button className="queue-remove" title={t(deadlines ? 'Remove deadline' : 'Remove from queue')}
          aria-label={t(deadlines ? 'Remove deadline for {title}' : 'Remove {title} from queue', { title: contextLabel })} onClick={() => onArrange(undefined, item)}>×</button>}
      </div>
      {open && <ul>{node.children.map(child => entry({ node: child, source, tags: queueTags(child, tags) }, day, undefined, path))}</ul>}
    </li>;
  }

  return <aside className={`time-queue ${leafDrawings ? "leaf-drawings" : ""}`} aria-label={t(deadlines ? 'Deadlines' : 'Time queue')}>
    <div className="queue-head">
      {fullPage && <h2>{t(deadlines ? 'Deadlines' : 'Queue')}</h2>}
      <button onClick={() => jump(today)}>{t('Today')}</button>
      <input type="date" aria-label={t('Jump to date')} min="0001-01-01" max="9999-12-31" value={start}
        onChange={event => jump(event.target.value)} />
      <button aria-label={t('Previous week')} title={t('Previous week')} onClick={() => jump(offsetDay(start, -7))}>‹</button>
      <button aria-label={t('Next week')} title={t('Next week')} onClick={() => jump(offsetDay(start, 7))}>›</button>
      <button className="queue-resize" aria-label={resizeLabel} title={resizeLabel} onClick={onResize}>
        <EditorIcon name={fullPage ? 'shrink' : 'expand'} />
      </button>
    </div>
    <div className="queue-hint">
      {deadlines ? <p>{t(fullPage ? 'Drag to reorder or change dates' : 'Drag to set a deadline. + sets it for the selection.')}</p> :
        <div className="queue-options" style={{ visibility: due ? 'hidden' : 'visible' }}>
          <span>{t(fullPage ? 'Drag to reorder or change dates' : 'Drag to schedule or use +')}</span>
          <label className="setting-toggle">{t('Show deadlines')}
            <input type="checkbox" checked={showDeadlines} onChange={e => setShowDeadlines(e.target.checked)} />
          </label>
        </div>}
      <div className="due-hint" role="status">
        {due && <><EditorIcon name="flag" />{t('Due {day}', { day: due })}{late && <strong>{t('After deadline')}</strong>}</>}
      </div>
    </div>
    {unavailable.length > 0 && <p role="alert">{t('Could not read {names}', { names: unavailable.join(', ') })}</p>}
    <div className="queue-days" ref={list}>
      {ordered.map((day, i) => {
        const entries = groups.get(day);
        const references = overlay?.get(day)?.filter(({ node }) => dateFor(node, 'schedule') !== day);
        const count = (entries?.length ?? 0) + (references?.length ?? 0);
        const folded = foldedDays.has(day);
        const label = format.format(new Date(day));
        const gap = i > 0 && offsetDay(ordered[i - 1], 1) !== day;
        const marked = day === due;
        return <section className={`queue-day${drop?.day === day ? ' queue-target' : ''}${marked ? ' due-day' : ''}`} key={day} data-queue-day={day}>
          {(gap || (i > 0 && day.slice(0, 4) !== ordered[i - 1].slice(0, 4))) &&
            <div className="queue-year">{gap && '··· '}{day.slice(0, 4)}</div>}
          {day === today && <div className="queue-today-line" aria-hidden="true" />}
          <div className="queue-date">
            <button className="queue-date-toggle" disabled={!count} aria-expanded={count ? !folded : undefined}
              onClick={() => onToggleDay(day)}>
              <EditorIcon name="down" />
              <time dateTime={day} aria-current={day === today ? 'date' : undefined}>{label}</time>
              {day === today && <span>{t('Today')}</span>}
              {folded && count > 0 && <span>{count}</span>}
            </button>
            {marked && <span className="due-marker"><EditorIcon name="flag" />{t('Due')}</span>}
            {!fullPage && <button disabled={!selected.size} title={t(deadlines ? 'Set deadline for selection' : 'Schedule selected tasks')}
              aria-label={t(deadlines ? 'Set deadline for {day}' : 'Schedule selection on {day}', { day })}
              onClick={() => onArrange({ day })}>+</button>}
          </div>
          {entries && !folded && <ul>{entries.map((item, i) => entry(item, day, i))}</ul>}
          {!folded && !!references?.length && <div className="queue-deadlines">
            {references.map(item => <div className="queue-item" key={JSON.stringify([item.source.id, item.node.id])}>
              {taskLabel(item, day, item.node.done)}
            </div>)}
          </div>}
        </section>;
      })}
      <button className="queue-more" onClick={() => jump(offsetDay(start, span))}>{t('Next six weeks')} ↓</button>
    </div>
  </aside>;
}
