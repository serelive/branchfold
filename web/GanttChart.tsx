import { useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { createPortal } from 'react-dom';
import { DAY, dayOf, dayTick, inOrder, plan, stamp, tickOf, timeOf, type Endpoint, type Stamp } from './gantt';
import { offsetDay } from './queue';
import { adjacent, advance, atPosition, combine, deadlinePosition, initialCalendar, position, scales, snap, timeline, togglePeriod, type Calendar, type Period, type Timeline } from './timeline';
import { useUI } from './preferences';
import type { TaskNode } from './tree';
import './gantt.css';

const width = 72;
const xAt = (axis: Timeline, tick: number) => position(axis, tick) * width;
const contentWidth = (axis: Timeline) => axis.lower.length * width;

export function useTimeline(today: string, enabled: boolean) {
  const [calendar, setCalendar] = useState(() => initialCalendar(today));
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

export function GanttHeader({ view, today }: { view: ReturnType<typeof useTimeline>; today: string }) {
  const { t, chinese } = useUI();
  const { calendar, axis, header, change } = view;
  const { scale, expanded } = calendar;
  const gesture = useRef<{ period: Period; x: number; y: number; moved: boolean; timer?: number } | null>(null);
  const [over, setOver] = useState<Period>();
  const skip = useRef(false);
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
  function destination(event: PointerEvent, upper: boolean) {
    const el = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>('[data-period]');
    if (!el || !!el.closest('.time-upper') !== upper) return;
    const p = (upper ? axis.upper : axis.lower)[Number(el.dataset.period)];
    if (p && gesture.current && adjacent(gesture.current.period, p)) return p;
  }
  function cell(p: Period, i: number, upper: boolean) {
    const text = label(p);
    const compact = !upper && (p.combined || p.scale === 'Week') && p.scale !== 'Hour' && p.scale !== 'Quarter hour';
    const canToggle = p.combined || (upper ? scale > 0 : p.scale !== 'Quarter hour');
    const action = p.combined ? 'Separate' : upper ? 'Coarser scale' : 'Expand';
    const hint = t(p.scale) + ' · ' + (p.scale === 'Hour' || p.scale === 'Quarter hour' ? dayOf(p.start) + ' ' : '') + text + (canToggle ? ' · ' + t(action) : '');
    const active = p.start <= dayTick(today) && p.end > dayTick(today);
    const activate = () => {
      if (upper && !p.combined && scale > 0) zoom(scale - 1, p.start);
      else if (canToggle) toggle(p);
    };
    return <button key={p.start} data-period={i} data-scale={p.scale} data-date={dayOf(p.start)}
      data-combined={p.combined} title={hint} aria-label={hint}
      className={'period' + (active ? ' today' : '') + (over === p ? ' joining' : '')}
      style={{ width: upper ? xAt(axis, p.end) - xAt(axis, p.start) : width }}
      onPointerDown={event => {
        if (event.button !== 0 || event.isPrimary === false) return;
        skip.current = false;
        event.currentTarget.setPointerCapture?.(event.pointerId);
        const timer = p.scale === 'Hour' ? window.setTimeout(() => {
          skip.current = true; reset(); activate();
        }, 450) : undefined;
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
      onKeyDown={event => { if (event.key === 'Escape') { event.stopPropagation(); reset(); } }}
      onClick={event => { if (!event.detail || !skip.current) activate(); }}>
      <span className={'task-anchor parent' + (canToggle && (!upper || p.combined) ? ' folded' : '')} />
      <span>{compact ? dayOf(p.start).slice(-2) + '–' + dayOf(p.end - 1).slice(-2) : text}</span>
    </button>;
  }
  const anchor = dayOf(calendar.anchor);
  const previous = axis.start;
  const next = advance(axis.start, scales[scale], 2);
  function jump(date: string) { if (stamp(date)) change({ ...calendar, anchor: dayTick(date) }); }
  return <div className="gantt-heading" role="group" aria-label={t('Gantt chart')}>
    <div className="time-controls">
      <div>
        <button title={t('Previous period')} aria-label={t('Previous period')} onClick={() => jump(dayOf(previous))}>‹</button>
        <input type="date" aria-label={t('Jump to date')} value={anchor} min="0001-01-01" max="9999-12-31" onChange={e => jump(e.target.value)} />
        <button title={t('Next period')} aria-label={t('Next period')} onClick={() => jump(dayOf(next))}>›</button>
        <button onClick={() => jump(today)}>{t('Today')}</button>
      </div>
      <div>
        <button disabled={!scale} title={t('Coarser scale')} aria-label={t('Coarser scale')} onClick={() => zoom(scale - 1, calendar.anchor)}>−</button>
        <strong>{t(scales[scale])} / {t(scales[scale + 1])}</strong>
        <button disabled={scale === 2} title={t('Finer scale')} aria-label={t('Finer scale')} onClick={() => zoom(scale + 1, calendar.anchor)}>+</button>
      </div>
    </div>
    <div className="time-header" ref={header}>
      <div className="time-upper">{axis.upper.map((p, i) => cell(p, i, true))}</div>
      <div className="time-lower">{axis.lower.map((p, i) => cell(p, i, false))}</div>
    </div>
    {!!expanded.length && <div className="time-expanded">{expanded.map(p =>
      <button key={p.scale + p.start} onClick={() => toggle(p)} title={t('Collapse')}>
        <span className="task-anchor parent" />{p.scale === 'Hour' && short(p.start) + ' '}{label(p)} ×
      </button>)}</div>}
  </div>;
}

type TrackProps = {
  node: TaskNode;
  axis: Timeline;
  today: string;
  update: (side: Endpoint, value?: Stamp) => void;
};

export function GanttTrack({ node, axis, today, update }: TrackProps) {
  const { t } = useUI();
  const title = node.title || t('Untitled task');
  const original = plan(node);
  const [preview, setPreview] = useState<{ side: Endpoint; value: Stamp }>();
  const [field, setField] = useState<{ side: Endpoint; x: number; y: number; value: Stamp }>();
  const drag = useRef<{ side: Endpoint; origin: number; tick: number; id: number } | null>(null);
  const start = preview?.side === 'start' ? preview.value : original.start;
  const end = preview?.side === 'end' ? preview.value : original.end;
  const due = original.due;
  const date = start?.date ?? end?.date ?? due;
  const startTick = start && tickOf(start, 'start');
  const endTick = end && tickOf(end, 'end');
  const dueTick = due ? dayTick(due) + DAY : undefined;
  const left = startTick ?? (endTick !== undefined ? endTick - (end?.time ? 0 : DAY) : date ? dayTick(date) : undefined);
  const right = endTick ?? (left !== undefined ? left + (start?.time ? 0 : DAY) : undefined);
  const show = (tick: number) => tick >= axis.start && tick <= axis.end;
  const line = start && end && inOrder(start, end) && left !== undefined && right !== undefined && left < axis.end && right > axis.start;
  const label = (side: Endpoint) => t(side === 'start' ? 'Queue start for {title}' : 'Planned end for {title}', { title });
  const read = (value: Stamp) => value.date + (value.time ? ' ' + value.time : '');
  const x = (tick: number) => xAt(axis, tick);
  const begin = typeof left === 'number' ? x(left) : 0;
  const finish = right === undefined ? 0 : x(right);
  const duePosition = dueTick === undefined ? undefined : deadlinePosition(axis, dueTick);
  const dueX = duePosition === undefined ? undefined : duePosition * width;
  // Timed grips sit on their instant. Untimed grips sit just inside the
  // calendar day. Separate nearby handles without changing their drag origin.
  let gripStart = begin + (start?.time ? 0 : 13);
  let gripEnd = finish - (end?.time ? 0 : 13);
  if (gripEnd - gripStart < 26 && finish >= begin) {
    const center = (begin + finish) / 2;
    gripStart = center - 13;
    gripEnd = center + 13;
  }
  if (dueX !== undefined) {
    if (Math.abs(gripStart - dueX) < 12) gripStart = dueX - 13;
    if (Math.abs(gripEnd - dueX) < 12) gripEnd = dueX + 13;
  }
  if (gripStart < 12) gripStart = 12;
  if (gripEnd > contentWidth(axis) - 12) gripEnd = contentWidth(axis) - 12;
  const barStart = left !== undefined && left < axis.start ? 0 : gripStart;
  const barEnd = right !== undefined && right > axis.end ? contentWidth(axis) : gripEnd;
  function cancel() { drag.current = null; setPreview(undefined); }
  function edit(side: Endpoint, rect: DOMRect, date: string) {
    setField({ side, x: rect.left, y: rect.bottom + 3, value: original[side] ?? { date } });
  }
  function moved(event: PointerEvent) {
    const d = drag.current;
    if (!d || d.id !== event.pointerId) return;
    const target = (x(d.tick) + event.clientX - d.origin) / width;
    return snap(axis, target, d.side, original[d.side]);
  }
  function valid(side: Endpoint, value: Stamp) {
    return side === 'start' ? inOrder(value, original.end) : inOrder(original.start, value);
  }
  function grip(side: Endpoint, tick: number, pos: number) {
    if (!show(tick)) return null;
    const value = original[side];
    const fallback = value ?? { date: date! };
    return <button className={'drag-handle gantt-grip ' + side + (value ? ' set' : '')}
      aria-label={label(side)} title={label(side) + (value ? ' · ' + read(value) : '')} style={{ left: pos }}
      onFocus={event => {
        const header = event.currentTarget.closest('.tree-scroll')?.querySelector<HTMLElement>('.time-header');
        if (!header || drag.current) return;
        if (pos < header.scrollLeft + 12 || pos > header.scrollLeft + header.clientWidth - 12) {
          header.scrollLeft = pos - header.clientWidth / 2;
        }
      }}
      onPointerDown={event => {
        if (event.button !== 0 || event.isPrimary === false) return;
        event.currentTarget.setPointerCapture?.(event.pointerId);
        event.currentTarget.focus({ preventScroll: true });
        drag.current = { side, origin: event.clientX, tick, id: event.pointerId };
      }}
      onPointerMove={event => {
        const next = moved(event);
        if (next && valid(side, next)) setPreview({ side, value: next });
      }}
      onPointerUp={event => {
        const next = moved(event);
        if (next && drag.current) {
          if (Math.abs(event.clientX - drag.current.origin) < 3) edit(side, event.currentTarget.getBoundingClientRect(), fallback.date);
          else if (valid(side, next)) update(side, next);
        }
        cancel();
      }}
      onLostPointerCapture={cancel} onPointerCancel={cancel}
      onKeyDown={event => {
        if (event.key === 'Escape' && drag.current) { event.stopPropagation(); cancel(); }
        if (event.key === 'Delete' || event.key === 'Backspace') { event.preventDefault(); update(side); }
        if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
          event.preventDefault();
          const by = event.key === 'ArrowLeft' ? -1 : 1;
          const tick = tickOf(fallback, side) + by;
          update(side, event.shiftKey ? { date: dayOf(tick), time: timeOf(tick) }
            : { ...fallback, date: offsetDay(fallback.date, by) });
        }
      }}
      onClick={event => { if (!event.detail) edit(side, event.currentTarget.getBoundingClientRect(), fallback.date); }}>
      <span className={'task-anchor parent' + (value ? ' folded' : '')} />
    </button>;
  }
  const late = dueTick !== undefined && ((startTick !== undefined && startTick >= dueTick) || (endTick !== undefined && endTick > dueTick));
  const conflict = !inOrder(start, end);
  const details = [start && label('start') + ' · ' + read(start), end && label('end') + ' · ' + read(end),
    due && t('Due {day}', { day: due }), conflict && t('End precedes start')].filter(Boolean).join(' · ');
  return <div className="gantt-track" data-track={node.id} title={details}>
    <div className="gantt-lane" style={{ width: contentWidth(axis) }}>
      {axis.lower.map((p, i) => {
        const center = width * (i + .5);
        if ((line && barStart <= center && center <= barEnd) ||
            (date && (Math.abs(gripStart - center) < 13 || Math.abs(gripEnd - center) < 13)) ||
            (duePosition !== undefined && Math.floor(duePosition) === i)) return null;
        return <i className="gantt-dot" key={p.start} style={{ left: center }} />;
      })}
      {line && finish > begin && <div className="gantt-bar" style={{ left: barStart, width: barEnd - barStart }} />}
      {dueX !== undefined && <div className={'gantt-deadline' + (late ? ' late' : '')}
        title={t('Due {day}', { day: due! })} style={{ left: dueX }} />}
      {typeof left === 'number' && right !== undefined && <>
        {grip('start', left, gripStart)}{grip('end', right, gripEnd)}
      </>}
      {preview && <output style={{ left: preview.side === 'start' ? gripStart : gripEnd }}>{read(preview.value)}</output>}
    </div>
    <button className={'gantt-add' + (conflict ? ' danger' : '')} title={t('Edit dates for {title}', { title })}
      aria-label={t('Edit dates for {title}', { title })} onClick={event => {
        const side = start && !end ? 'end' : 'start';
        edit(side, event.currentTarget.getBoundingClientRect(), date ?? today);
      }}>{conflict ? '!' : date ? '…' : '+'}</button>
    {field && createPortal(<form className="gantt-field" role="dialog" aria-label={title}
      style={{ left: Math.max(6, Math.min(field.x, innerWidth - 298)), top: Math.max(6, Math.min(field.y, innerHeight - 192)) }}
      onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setField(undefined); }}
      onKeyDown={event => { event.stopPropagation(); if (event.key === 'Escape') setField(undefined); }}
      onSubmit={event => { event.preventDefault(); update(field.side, field.value); setField(undefined); }}>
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
        <button type="button" disabled={!original[field.side]} onClick={() => { update(field.side); setField(undefined); }}>{t('Clear')}</button>
        <button type="button" onClick={() => setField(undefined)}>{t('Cancel')}</button>
        <button className="primary" disabled={!valid(field.side, field.value)}>{t('Save')}</button>
      </div>
    </form>, document.body)}
  </div>;
}
