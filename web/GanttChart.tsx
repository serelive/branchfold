import { useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent, type ButtonHTMLAttributes } from 'react';
import { createPortal } from 'react-dom';
import { DAY, dayOf, dayTick, firstTick, lastTick, localTick, inOrder, interval, shiftInterval, plan, type PlanEdit, stamp, tickOf, timeOf, type Endpoint, type Stamp } from './gantt';
import { offsetDay } from './queue';
import { adjacent, advance, atPosition, combine, deadlinePosition, initialCalendar, intervalDelta, position, scales, snap, timeline, togglePeriod, type Calendar, type Period, type Timeline } from './timeline';
import { useUI } from './preferences';
import { visibleNodes, type TaskNode } from './tree';
import './gantt.css';

const width = 72;
const holdDelay = 450;
const xAt = (axis: Timeline, tick: number) => position(axis, tick) * width;
const contentWidth = (axis: Timeline) => axis.lower.length * width;

export function useTimeline(now: number, enabled: boolean) {
  const [calendar, setCalendar] = useState(() => initialCalendar(dayOf(now)));
  const axis = useMemo(() => timeline(calendar), [calendar]);
  const header = useRef<HTMLDivElement>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const focus = useRef<{ tick: number; offset: number } | null>(null);
  function change(next: Calendar, tick = next.anchor, keep = false) {
    const offset = keep ? xAt(axis, tick) - (header.current?.scrollLeft ?? 0) : width;
    focus.current = { tick, offset };
    setCalendar(next);
  }
  useLayoutEffect(() => {
    const strip = header.current, root = viewport.current;
    if (!enabled || !strip || !root) return;
    const anchor = focus.current ?? { tick: calendar.anchor, offset: width };
    strip.scrollLeft = xAt(axis, anchor.tick) - Math.max(0, anchor.offset);
    const sync = () => {
      root.style.setProperty('--pan', -strip.scrollLeft + 'px');
      focus.current = { tick: atPosition(axis, strip.scrollLeft / width), offset: 0 };
    };
    const wheel = (event: WheelEvent) => {
      if (!event.shiftKey && !event.deltaX) return;
      const target = event.target as HTMLElement;
      if (!target.closest('.gantt-track, .time-header')) return;
      event.preventDefault();
      const delta = event.deltaX || event.deltaY;
      const factor = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? strip.clientWidth : 1;
      strip.scrollLeft += delta * factor * (target.closest('.time-upper') ? 4 : 1);
      sync();
    };
    sync();
    strip.addEventListener('scroll', sync);
    root.addEventListener('wheel', wheel, { passive: false });
    return () => {
      strip.removeEventListener('scroll', sync);
      root.removeEventListener('wheel', wheel);
    };
  }, [axis, enabled, calendar]);
  return { calendar, axis, header, viewport, change };
}

// Keep clock updates local to the header and marker, outside the task tree.
function useClock() {
  const [now, setNow] = useState(() => localTick());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(localTick()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  return now;
}

export function GanttCurrent({ view }: { view: ReturnType<typeof useTimeline> }) {
  const { t } = useUI();
  const now = useClock();
  if (now < view.axis.start || now >= view.axis.end) return null;
  return <li className="gantt-deadlines" role="none">
    <div className="gantt-current" role="img" aria-label={t('Current time')}
      style={{ left: xAt(view.axis, now) }} />
  </li>;
}

export function GanttHeader({ view }: { view: ReturnType<typeof useTimeline> }) {
  const { t, chinese } = useUI();
  const { calendar, axis, header, change } = view;
  const { scale, expanded } = calendar;
  const now = useClock();
  const [bounds, setBounds] = useState({ left: 0, right: 0 });
  const point = xAt(axis, now);
  const outside = now < axis.start || point < bounds.left ? 'left'
    : now >= axis.end || point >= bounds.right ? 'right' : undefined;
  useLayoutEffect(() => {
    const strip = header.current!;
    const gutter = parseFloat(getComputedStyle(strip.firstElementChild!).paddingLeft || '0');
    const update = () => {
      const left = strip.scrollLeft - gutter;
      setBounds({ left, right: left + strip.clientWidth });
    };
    const observer = typeof ResizeObserver !== 'undefined' && new ResizeObserver(update);
    if (observer) observer.observe(strip);
    strip.addEventListener('scroll', update);
    update();
    return () => {
      if (observer) observer.disconnect();
      strip.removeEventListener('scroll', update);
    };
  }, [axis, header]);
  const locate = () => change({ ...calendar, anchor: Math.floor(now) }, now);
  const gesture = useRef<{ period: Period; x: number; y: number; moved: boolean; timer?: number } | null>(null);
  const [over, setOver] = useState<Period>();
  const skip = useRef(false);
  const pendingClick = useRef<number>(undefined);
  const format = new Intl.DateTimeFormat(chinese ? 'zh-CN' : 'en-US', { timeZone: 'UTC', day: 'numeric', month: 'short' });
  const short = (tick: number) => format.format(new Date(tick * 900000));
  function label(p: Period): string {
    const date = dayOf(p.start);
    if (p.combined) return p.scale === 'Hour' || p.scale === 'Quarter hour'
      ? timeOf(p.start) + '–' + timeOf(p.end) : short(p.start) + '–' + short(p.end - 1);
    switch (p.scale) {
      case 'Year': return date.slice(0, 4);
      case 'Month': return date.slice(0, 7);
      case 'Week': return short(p.start) + '–' + short(p.end - 1);
      case 'Day': return short(p.start);
      default: return timeOf(p.start);
    }
  }
  function zoom(level: number, tick: number) {
    change({ scale: level, anchor: tick, expanded: [], combined: [] });
  }
  function toggle(p: Period) {
    change(togglePeriod(calendar, p), p.start, true);
  }
  function reset() {
    clearTimeout(gesture.current?.timer);
    gesture.current = null; setOver(undefined);
  }
  useEffect(() => () => clearTimeout(gesture.current?.timer), []);
  useEffect(() => () => clearTimeout(pendingClick.current), [calendar]);
  function destination(event: PointerEvent, upper: boolean) {
    const el = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>('[data-period]');
    if (!el || !!el.closest('.time-upper') !== upper) return;
    const p = (upper ? axis.upper : axis.lower)[Number(el.dataset.period)];
    if (p && gesture.current && adjacent(gesture.current.period, p)) return p;
  }
  function cell(p: Period, i: number, upper: boolean) {
    const text = label(p);
    const parent = !upper && expanded.find(period => period.start <= p.start && p.start < period.end &&
      scales[scales.indexOf(period.scale) + 1] === p.scale);
    const compact = !upper && (p.combined || p.scale === 'Week') && p.scale !== 'Hour' && p.scale !== 'Quarter hour';
    const canExpand = !upper && !p.combined && p.scale !== 'Quarter hour';
    const canZoom = upper ? scale > 0 : scale < scales.length - 2;
    const zoomAxis = () => zoom(scale + (upper ? -1 : 1), p.start);
    const hint = [
      t(p.scale), (p.scale === 'Hour' || p.scale === 'Quarter hour' ? dayOf(p.start) + ' ' : '') + text,
      p.combined ? t('Separate') : parent && t('Click to fold') + ' ' + label(parent),
      canExpand && t('Hold to expand'),
      canZoom && t(upper ? 'Double-click for coarser scale' : 'Double-click for finer scale'),
    ].filter(Boolean).join(' · ');
    const active = p.start <= now && p.end > now;
    return <button key={p.start} data-period={i} data-scale={p.scale} data-date={dayOf(p.start)}
      data-depth={upper ? 0 : scales.indexOf(p.scale) - scale - 1} data-combined={p.combined} title={hint} aria-label={hint}
      className={'period' + (active ? ' today' : '') + (over === p ? ' joining' : '')}
      style={{ width: upper ? xAt(axis, p.end) - xAt(axis, p.start) : width }}
      onPointerDown={event => {
        if (event.button !== 0 || event.isPrimary === false) return;
        skip.current = false;
        clearTimeout(pendingClick.current);
        event.currentTarget.setPointerCapture?.(event.pointerId);
        const timer = canExpand ? window.setTimeout(() => {
          skip.current = true; reset(); toggle(p);
        }, holdDelay) : undefined;
        gesture.current = { period: p, x: event.clientX, y: event.clientY, moved: false, timer };
      }}
      onPointerMove={event => {
        const g = gesture.current;
        if (!g || Math.hypot(event.clientX - g.x, event.clientY - g.y) < 5) return;
        clearTimeout(g.timer);
        skip.current = true; g.moved = true; setOver(destination(event, upper));
      }}
      onPointerUp={event => {
        if (gesture.current?.moved) {
          const dest = destination(event, upper);
          if (dest) change(combine(calendar, p, dest), Math.min(p.start, dest.start), true);
        }
        reset();
      }}
      onPointerCancel={reset} onLostPointerCapture={reset}
      onKeyDown={event => {
        if (event.key === 'Escape') { event.stopPropagation(); clearTimeout(pendingClick.current); reset(); }
      }}
      onClick={event => {
        if (!event.detail) {
          if (p.combined || canExpand) toggle(p);
          else if (parent) toggle(parent);
          else if (upper && canZoom) zoomAxis();
          return;
        }
        const single = p.combined ? p : parent;
        if (!single || skip.current || event.detail > 1) return;
        // Only defer a local fold or split when the same cell can also zoom.
        if (canZoom) pendingClick.current = window.setTimeout(() => toggle(single), 300);
        else toggle(single);
      }}
      onDoubleClick={() => {
        clearTimeout(pendingClick.current);
        if (!skip.current && canZoom) zoomAxis();
      }}>
      <span className={'task-anchor parent' + (canExpand || p.combined ? ' folded' : '')}
        title={parent && !p.combined ? t('Collapse') + ' · ' + label(parent) : undefined} />
      <span>{compact ? dayOf(p.start).slice(-2) + '–' + dayOf(p.end - 1).slice(-2) : text}</span>
    </button>;
  }
  const anchor = dayOf(calendar.anchor);
  function step(by: number) {
    const origin = axis.upper.find(p => p.start <= calendar.anchor && calendar.anchor < p.end);
    const tick = by > 0 ? origin?.end ?? axis.end : advance(origin?.start ?? axis.start, scales[scale], -1);
    change({ ...calendar, anchor: Math.max(firstTick, Math.min(lastTick - 1, tick)) });
  }
  function jump(date: string) {
    if (stamp(date)) change({ ...calendar, anchor: dayTick(date) + calendar.anchor % DAY });
  }
  return <div className="gantt-heading" role="group" aria-label={t('Gantt chart')}>
    <div className="time-controls">
      <div>
        <button title={t('Previous period')} aria-label={t('Previous period')} onClick={() => step(-1)}>‹</button>
        <input type="date" aria-label={t('Jump to date')} value={anchor} min="0001-01-01" max="9999-12-31" onChange={e => jump(e.target.value)} />
        <button title={t('Next period')} aria-label={t('Next period')} onClick={() => step(1)}>›</button>
        <button onClick={locate}>{t('Today')}</button>
      </div>
      <div className="time-scale">
        <button disabled={!scale} title={t('Coarser scale')} aria-label={t('Coarser scale')} onClick={() => zoom(scale - 1, calendar.anchor)}>−</button>
        <strong>{t(scales[scale])}</strong>
        <button disabled={scale === scales.length - 2} title={t('Finer scale')} aria-label={t('Finer scale')} onClick={() => zoom(scale + 1, dayOf(now) === anchor ? Math.floor(now) : calendar.anchor)}>+</button>
        <strong>{t(scale === 4 ? 'Quarter' : scales[scale + 1])}</strong>
      </div>
    </div>
    <div className="time-axis">
      <div className="time-header" ref={header}>
        <div className="time-upper">{axis.upper.map((p, i) => cell(p, i, true))}</div>
        <div className="time-lower">{axis.lower.map((p, i) => cell(p, i, false))}</div>
      </div>
      {outside && <button className={'time-locate ' + outside} onClick={locate}
        title={t('Show current time')} aria-label={t('Show current time')}>{outside === 'left' ? '←' : '→'}</button>}
    </div>
    {!!expanded.length && <div className="time-expanded">{expanded.map(p =>
      <button key={p.scale + p.start} onClick={() => toggle(p)} title={t('Collapse')}>
        <span className="task-anchor parent" />{p.scale === 'Hour' && short(p.start) + ' '}{label(p)} ×
      </button>)}</div>}
  </div>;
}

// A branch owns its deadline line, so row height, folds and reordering
// determine its vertical extent without measuring or duplicating child rows.
export function GanttDeadlines({ node, axis, ancestors }: { node: TaskNode; axis: Timeline; ancestors: TaskNode[] }) {
  const { t } = useUI();
  const bars = [node, ...ancestors].flatMap(owner => {
    const { due, start, end } = plan(owner);
    if (!due) return [];
    const tick = dayTick(due) + DAY;
    const point = deadlinePosition(axis, tick);
    if (point === undefined) return [];
    const late = (start && tickOf(start, 'start') >= tick) || (end && tickOf(end, 'end') > tick);
    return <div key={owner.id} className={'gantt-deadline' + (late ? ' late' : '')}
      aria-label={owner.title + ' · ' + t('Due {day}', { day: due })} role="img"
      style={{ left: point * width }} />;
  });
  return bars.length ? <div className="gantt-deadlines">{bars}</div> : null;
}

function descendantIntervals(node: TaskNode, axis: Timeline, close: boolean) {
  const spans = visibleNodes(node.children, new Set()).flatMap(child => {
    const { start, end } = plan(child);
    if (!start || !end) return [];
    const a = tickOf(start, 'start'), b = tickOf(end, 'end');
    if (b <= a || b <= axis.start || a >= axis.end) return [];
    return [{ child, left: xAt(axis, a), right: xAt(axis, b) }];
  });
  // Share a lane for disjoint intervals. Keep overlaps individually visible.
  const ends: number[] = [];
  const bars = spans.sort((a, b) => a.left - b.left).map(({ child, left, right }) => {
    const free = ends.findIndex(end => end + 6 <= left);
    const lane = free < 0 ? ends.length : free;
    ends[lane] = right;
    return <div key={child.id} title={child.title} className="gantt-descendant"
      style={{ left, width: right - left, top: `calc(50% + ${(close ? 29 : 14) + lane * 5}px)` }} />;
  });
  return { bars, height: (close ? 56 : 26) + ends.length * 10 };
}

type Target = Endpoint | 'interval';
type TrackProps = {
  node: TaskNode;
  axis: Timeline;
  update: (edit: PlanEdit) => void;
};

export function GanttTrack({ node, axis, update }: TrackProps) {
  const { t, showIntervals } = useUI();
  const title = node.title || t('Untitled task');
  const original = plan(node);
  const [preview, setPreview] = useState<PlanEdit>();
  const [field, setField] = useState<{ side: Endpoint; x: number; y: number; value: Stamp }>();
  const drag = useRef<{ part: Target; origin: number; column: number; id: number } | null>(null);
  const start = preview?.start ?? original.start;
  const end = preview?.end ?? original.end;
  const due = original.due;
  const date = start?.date ?? end?.date;
  const left = start && tickOf(start, 'start');
  const right = end && tickOf(end, 'end');
  const show = (tick: number) => tick >= axis.start && tick <= axis.end;
  const line = start && end && inOrder(start, end) && left !== undefined && right !== undefined && left < axis.end && right > axis.start;
  const label = (side: Endpoint) => t(side === 'start' ? 'Queue start for {title}' : 'Planned end for {title}', { title });
  const read = (value: Stamp) => value.date + (value.time ? ' ' + value.time : '');
  const x = (tick: number) => xAt(axis, tick);
  const begin = typeof left === 'number' ? x(left) : 0;
  const finish = right === undefined ? 0 : x(right);
  const close = left !== undefined && right !== undefined && Math.abs(finish - begin) < 36;
  const descendants = useMemo(() => showIntervals && node.children.length ? descendantIntervals(node, axis, close) : null,
    [node, axis, showIntervals, close]);
  const drawing = useRef<{ id: number; index: number } | null>(null);
  const [range, setRange] = useState<[number, number]>();
  function stopDrawing() {
    drawing.current = null;
    setRange(undefined);
  }
  useEffect(stopDrawing, [axis]);
  function targetIndex(event: PointerEvent) {
    const rect = event.currentTarget.getBoundingClientRect();
    const track = event.currentTarget.parentElement!.getBoundingClientRect();
    if (event.clientY < rect.top || event.clientY > rect.bottom || event.clientX < track.left || event.clientX > track.right) return;
    const index = Math.round((event.clientX - rect.left) / width);
    if (index >= 0 && index <= axis.lower.length) return index;
  }
  const boundary = (index: number) => axis.lower[index]?.start ?? axis.end;
  const drawHint = t('Drag to another square to set an interval');
  function cancel() { drag.current = null; setPreview(undefined); }
  function edit(side: Endpoint, rect: DOMRect, date: string) {
    setField({ side, x: rect.left, y: rect.bottom + 3, value: original[side] ?? { date } });
  }
  function moved(event: PointerEvent): PlanEdit | undefined {
    const d = drag.current;
    if (!d || d.id !== event.pointerId || Math.abs(event.clientX - d.origin) < 3) return;
    const target = d.column + (event.clientX - d.origin) / width;
    if (d.part === 'interval') {
      if (!original.start || !original.end) return;
      const delta = intervalDelta(axis, d.column, target);
      return delta ? shiftInterval(original.start, original.end, delta) : undefined;
    }
    const value = snap(axis, target, d.part, original[d.part]);
    if (valid(d.part, value)) return { [d.part]: value };
  }
  function valid(side: Endpoint, value: Stamp) {
    return side === 'start' ? inOrder(value, original.end) : inOrder(original.start, value);
  }
  function updateSide(side: Endpoint, value?: Stamp) { update({ [side]: value }); }
  function controls(part: Target, pos: number): ButtonHTMLAttributes<HTMLButtonElement> {
    return {
      onFocus(event) {
        const header = event.currentTarget.closest('.tree-scroll')?.querySelector<HTMLElement>('.time-header');
        if (!header || drag.current) return;
        const center = pos + event.currentTarget.parentElement!.offsetLeft;
        if (center < header.scrollLeft + 12 || center > header.scrollLeft + header.clientWidth - 12) {
          header.scrollLeft = center - header.clientWidth / 2;
        }
      },
      onPointerDown(event) {
        if (event.button !== 0 || event.isPrimary === false) return;
        const button = event.currentTarget;
        const column = part === 'interval' ? (event.clientX - button.parentElement!.getBoundingClientRect().left) / width : pos / width;
        drag.current = { part, origin: event.clientX, column, id: event.pointerId };
        button.setPointerCapture?.(event.pointerId);
        button.focus({ preventScroll: true });
      },
      onPointerMove(event) {
        if (drag.current?.id === event.pointerId) setPreview(moved(event));
      },
      onPointerUp(event) {
        if (drag.current?.id !== event.pointerId) return;
        const next = moved(event);
        cancel();
        if (next) update(next);
      },
      onLostPointerCapture: cancel,
      onPointerCancel: cancel,
      onKeyDown(event) {
        if (event.key === 'Escape' && drag.current) { event.stopPropagation(); cancel(); }
        if (drag.current) return;
        if (event.key === 'Delete' && part !== 'interval') { event.preventDefault(); updateSide(part); }
        if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
        event.preventDefault();
        const by = event.key === 'ArrowLeft' ? -1 : 1;
        if (part === 'interval') {
          if (!start || !end) return;
          const next = shiftInterval(start, end, by * (event.shiftKey ? 1 : DAY));
          if (next) update(next);
        } else {
          const value = original[part];
          if (!value) return;
          const tick = tickOf(value, part) + by;
          updateSide(part, event.shiftKey ? { date: dayOf(tick), time: timeOf(tick) }
            : { ...value, date: offsetDay(value.date, by) });
        }
      },
      onClick(event) { event.currentTarget.focus({ preventScroll: true }); },
    };
  }
  function grip(side: Endpoint, tick: number, pos: number, value: Stamp) {
    if (!show(tick)) return null;
    return <button className={'drag-handle gantt-grip ' + side} {...controls(side, pos)}
      aria-label={label(side)} title={label(side) + ' · ' + read(value)}
      style={{ left: pos, top: close ? (side === 'start' ? 'calc(50% - 14px)' : 'calc(50% + 14px)') : undefined }}>
      <span className="task-anchor parent folded" />
    </button>;
  }
  const conflict = !inOrder(start, end);
  const details = [start && label('start') + ' · ' + read(start), end && label('end') + ' · ' + read(end),
    due && t('Due {day}', { day: due }), conflict && t('End precedes start')].filter(Boolean).join(' · ');
  return <div className="gantt-track" data-track={node.id} title={details} style={{ minHeight: Math.max(close ? 52 : 42, descendants?.height ?? 0) }}>
    <div className="gantt-lane" style={{ width: contentWidth(axis) }} tabIndex={-1}
      onContextMenu={event => { if (drawing.current) event.preventDefault(); }}
      onKeyDown={event => {
        if (event.key === 'Escape' && drawing.current) { event.stopPropagation(); stopDrawing(); }
        if (event.key !== 'Backspace' || event.altKey || event.ctrlKey || event.metaKey) return;
        event.preventDefault();
        event.stopPropagation();
        if (event.repeat || drawing.current || drag.current || !(start || end)) return;
        event.currentTarget.focus({ preventScroll: true });
        update({ start: undefined, end: undefined });
      }}
      onPointerDown={event => {
        const point = (event.target as HTMLElement).dataset.point;
        if (point === undefined || event.button !== 0 || event.isPrimary === false) return;
        const index = Number(point);
        event.currentTarget.focus({ preventScroll: true });
        event.currentTarget.setPointerCapture?.(event.pointerId);
        drawing.current = { id: event.pointerId, index };
      }}
      onPointerMove={event => {
        const d = drawing.current;
        if (!d || d.id !== event.pointerId) return;
        setRange([d.index, targetIndex(event) ?? d.index]);
      }}
      onPointerUp={event => {
        const d = drawing.current;
        if (!d || d.id !== event.pointerId) return;
        const target = targetIndex(event);
        if (target !== undefined && target !== d.index) {
          update(interval(boundary(d.index), boundary(target)));
        }
        stopDrawing();
      }}
      onLostPointerCapture={stopDrawing} onPointerCancel={stopDrawing}>
      {Array.from({ length: axis.lower.length + 1 }, (_, i) => {
        const point = width * i;
        if (!range && ((line && begin <= point && point <= finish) ||
            (left !== undefined && show(left) && Math.abs(begin - point) < 10) ||
            (right !== undefined && show(right) && Math.abs(finish - point) < 10))) return null;
        if (range && Math.min(...range) < i && i < Math.max(...range)) return null;
        return <i className="gantt-dot" key={i} data-point={i} title={drawHint} style={{ left: point }} />;
      })}
      {descendants?.bars}
      {range ? <div className="gantt-bar drawing" style={{ left: Math.min(...range) * width, width: Math.abs(range[1] - range[0]) * width }} /> : <>
        {line && finish > begin && <button className={'gantt-bar' + (close ? ' compact' : '')} style={{ left: begin, width: finish - begin }}
          aria-label={t('Interval for {title}', { title })} aria-keyshortcuts="ArrowLeft ArrowRight Shift+ArrowLeft Shift+ArrowRight Backspace"
          title={details + ' · ' + t('Backspace clears the interval')}
          {...controls('interval', (begin + finish) / 2)} />}
        {start && left !== undefined && grip('start', left, begin, start)}
        {end && right !== undefined && grip('end', right, finish, end)}
        {preview && <output style={{ left: preview.start && preview.end ? (begin + finish) / 2 : preview.start ? begin : finish }}>
          {[preview.start, preview.end].flatMap(value => value ? [read(value)] : []).join(' – ')}
        </output>}
      </>}
    </div>
    {date && <button className={'gantt-add' + (conflict ? ' danger' : '')} title={t('Edit dates for {title}', { title })}
      aria-label={t('Edit dates for {title}', { title })} onClick={event => {
        const side = start && !end ? 'end' : 'start';
        edit(side, event.currentTarget.getBoundingClientRect(), date);
      }}>{conflict ? '!' : '…'}</button>}
    {field && createPortal(<form className="gantt-field" role="dialog" aria-label={title}
      style={{ left: Math.max(6, Math.min(field.x, innerWidth - 298)), top: Math.max(6, Math.min(field.y, innerHeight - 192)) }}
      onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setField(undefined); }}
      onKeyDown={event => { event.stopPropagation(); if (event.key === 'Escape') setField(undefined); }}
      onSubmit={event => { event.preventDefault(); updateSide(field.side, field.value); setField(undefined); }}>
      <div>{(['start', 'end'] as const).map(side =>
        <button type="button" key={side} aria-pressed={field.side === side}
          onClick={() => setField({ ...field, side, value: original[side] ?? { date: field.value.date } })}>{t(side === 'start' ? 'Start' : 'End')}</button>)}</div>
      <div>
        <input type="date" autoFocus required min="0001-01-01" max="9999-12-31" aria-label={label(field.side)} value={field.value.date}
          onChange={event => setField({ ...field, value: { ...field.value, date: event.target.value } })} />
        <input type="time" step="900" aria-label={t('Time')} value={field.value.time ?? ''}
          onChange={event => setField({ ...field, value: { ...field.value, time: event.target.value || undefined } })} />
      </div>
      {!valid(field.side, field.value) && <span className="danger">{t('End precedes start')}</span>}
      <div>
        <button type="button" disabled={!original[field.side]} onClick={() => { updateSide(field.side); setField(undefined); }}>{t('Clear')}</button>
        <button type="button" onClick={() => setField(undefined)}>{t('Cancel')}</button>
        <button className="primary" disabled={!valid(field.side, field.value)}>{t('Save')}</button>
      </div>
    </form>, document.body)}
  </div>;
}
