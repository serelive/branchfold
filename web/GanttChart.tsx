import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { changePlan, ganttAxis, ganttProjects, type Endpoint, type Plan } from './gantt';
import { daysBetween, offsetDay, type QueueChanges, type QueueSource } from './queue';
import { useUI } from './preferences';
import EditorIcon from './EditorIcon';
import './gantt.css';

type Props = {
  sources: QueueSource[];
  unavailable: string[];
  today: string;
  onChange: (changes: QueueChanges) => boolean;
  onReveal: (id: string, workspace?: string) => void;
};

export default function GanttChart({ sources, unavailable, today, onChange, onReveal }: Props) {
  const { t, chinese } = useUI();
  const projects = useMemo(() => ganttProjects(sources), [sources]);
  const [initial] = useState(() => ganttAxis(projects));
  const axis = ganttAxis(projects, initial);
  const chart = useRef<HTMLElement>(null);
  useEffect(() => { chart.current?.focus({ preventScroll: true }); }, []);
  const dayAt = (i: number) => offsetDay(axis.start, i * axis.step);
  const short = new Intl.DateTimeFormat(chinese ? 'zh-CN' : 'en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
  const weekday = new Intl.DateTimeFormat(chinese ? 'zh-CN' : 'en-US', { weekday: 'short', timeZone: 'UTC' });
  const format = (day: string) => short.format(new Date(day));
  const todayIndex = daysBetween(axis.start, today);
  return <section ref={chart} tabIndex={-1} className="gantt" aria-label={t('Gantt chart')}>
    <div className="gantt-heading">
      <h2>{t('Gantt chart')}</h2>
      {!!projects.length && <>
        <span>{axis.start} – {offsetDay(axis.start, axis.days - 1)}</span>
        <div className="gantt-key"><i />{t('Planned work')}<b />{t('Deadline')}</div>
      </>}
    </div>
    {unavailable.length > 0 && <p role="alert">{t('Could not read {names}', { names: unavailable.join(', ') })}</p>}
    {!projects.length ? <p className="empty">{t('Set a deadline in Deadlines to see a task here.')}</p> : <>
      <p className="gantt-hint">{t('Drag the left handle to reschedule in Queue and the right handle to set an end date. The deadline stays fixed.')}</p>
      <div className="gantt-scroll" tabIndex={0}>
        <div className="gantt-grid" style={{ minWidth: 'calc(var(--labels) + ' + axis.count * 52 + 'px)' }}>
          <div className="gantt-row gantt-head">
            <strong>{t('Project')}</strong>
            <div className="gantt-ticks">
              {Array.from({ length: axis.count }, (_, i) => {
                const day = dayAt(i);
                const current = Math.floor(todayIndex / axis.step) === i;
                return <time dateTime={day} key={day} className={current ? 'current' : ''}>
                  {format(day)}<small>{axis.step === 1 ? current ? t('Today') : weekday.format(new Date(day)) : day.slice(0, 4)}</small>
                </time>;
              })}
            </div>
          </div>
          {projects.map(({ root, source, rows }) => <div key={JSON.stringify([source.id, root.id])} className="gantt-project">
            <h3>{source.name && <span>{source.name}</span>}{root.title || t('Untitled task')}</h3>
            {rows.map(row => <PlanRow key={row.node.id} row={row} axis={axis} format={format} todayIndex={todayIndex}
              reveal={() => onReveal(row.node.id, source.id)}
              update={(side, day) => onChange(changePlan(sources, row, side, day))} />)}
          </div>)}
        </div>
      </div>
    </>}
  </section>;
}

type RowProps = {
  row: Plan;
  axis: ReturnType<typeof ganttAxis>;
  format: (day: string) => string;
  todayIndex: number;
  reveal: () => void;
  update: (side: Endpoint, day?: string) => void;
};

function PlanRow({ row, axis, format, todayIndex, reveal, update }: RowProps) {
  const { t } = useUI();
  const title = row.node.title || t('Untitled task');
  const [field, setField] = useState<{ row: Plan; side: Endpoint }>();
  const editing = field?.row === row ? field.side : undefined;
  const drag = useRef<{ row: Plan; side: Endpoint; origin: number; unit: number; id: number } | null>(null);
  const [preview, setPreview] = useState<{ side: Endpoint; day: string }>();
  const track = useRef<HTMLDivElement>(null);
  function cancel() {
    drag.current = null;
    setPreview(undefined);
  }
  const start = preview?.side === 'start' ? preview.day : row.start;
  const end = preview?.side === 'end' ? preview.day : row.end;
  const overdue = (end ?? '') > row.due || (start ?? '') > row.due;
  const reversed = start && end && end < start;
  const percent = (n: number) => n / axis.days * 100 + '%';
  const index = (day: string) => daysBetween(axis.start, day);
  // Missing endpoints have hollow grips. A placeholder never writes a date.
  const anchor = (side: Endpoint) => row[side] ?? row.start ?? row.end ?? row.due;
  const left = start ?? end ?? row.due;
  const right = end ?? start ?? row.due;
  const label = (side: Endpoint) => t(side === 'start' ? 'Queue start for {title}' : 'Planned end for {title}', { title });
  function moved(event: PointerEvent) {
    if (!drag.current || drag.current.row !== row || drag.current.id !== event.pointerId) return;
    const { origin, unit, side } = drag.current;
    const day = offsetDay(anchor(side), Math.round((event.clientX - origin) / unit));
    if (side === 'start' && row.end && day > row.end) return row.end;
    if (side === 'end' && row.start && day < row.start) return row.start;
    return day;
  }
  function handle(side: Endpoint) {
    const value = side === 'start' ? start : end;
    return <button className={'gantt-grip ' + side + (value ? ' set' : '')}
      aria-label={label(side)} title={label(side) + (value ? ' · ' + value : '')}
      style={{ left: percent(index(side === 'start' ? left : right) + (side === 'end' ? 1 : 0)) }}
      onPointerDown={event => {
        if (!event.isPrimary || event.button !== 0) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        event.currentTarget.focus({ preventScroll: true });
        drag.current = { row, side, origin: event.clientX, unit: track.current!.getBoundingClientRect().width / axis.days, id: event.pointerId };
      }}
      onPointerMove={event => {
        const day = moved(event);
        if (day && preview?.day !== day) setPreview({ side, day });
      }}
      onPointerUp={event => {
        const day = moved(event);
        if (day && drag.current) {
          if (Math.abs(event.clientX - drag.current.origin) >= 3) update(side, day);
          else setField({ row, side });
        }
        cancel();
      }}
      onPointerCancel={cancel}
      onLostPointerCapture={cancel}
      onKeyDown={event => {
        if (event.key === 'Escape' && drag.current) { event.stopPropagation(); cancel(); }
        if (event.key === 'Delete' || event.key === 'Backspace') { event.preventDefault(); update(side); }
        if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
          event.preventDefault();
          update(side, offsetDay(anchor(side), event.key === 'ArrowLeft' ? -1 : 1));
        }
      }}
      onClick={event => { if (!event.detail) setField({ row, side }); }} />;
  }
  function dateButton(side: Endpoint, value?: string) {
    return <button title={label(side)} onClick={() => setField({ row, side })}>{value ? format(value) : t(side === 'start' ? 'Start' : 'End')}</button>;
  }
  return <div className={'gantt-row gantt-item' + (row.node.done ? ' completed' : '')}>
    <div className="gantt-label">
      <button className="gantt-title" onClick={reveal} title={title} aria-label={t('Show {title} in task tree', { title })}>{title}</button>
      <div className="gantt-dates">
        {editing ?
          <input type="date" autoFocus aria-label={label(editing)} defaultValue={row[editing]}
            min={editing === 'end' && row.start ? row.start : '0001-01-01'}
            max={editing === 'start' && row.end ? row.end : '9999-12-31'}
            onKeyDown={event => {
              if (event.key === 'Escape') { event.stopPropagation(); setField(undefined); }
              if (event.key === 'Enter') event.currentTarget.blur();
            }}
            onBlur={event => {
              if (event.target.validity.valid) update(editing, event.target.value || undefined);
              setField(undefined);
            }} />
        : <>{dateButton('start', start)}<span>→</span>{dateButton('end', end)}</>}
        <time dateTime={row.due} title={t('Due {day}', { day: row.due })} className={overdue ? 'late' : ''}>
          <EditorIcon name="flag" />{format(row.due)}
        </time>
      </div>
      {reversed && <small className="danger">{t('End precedes start')}</small>}
    </div>
    <div ref={track} className={'gantt-track' + (axis.step > 1 ? ' compact' : '')} style={{ backgroundSize: 100 / axis.count + '% 100%' }}>
      {todayIndex >= 0 && todayIndex < axis.days && <div className="gantt-today" style={{ left: percent(todayIndex), width: percent(1) }} />}
      {!reversed && <div className={start && end ? 'gantt-bar' : 'gantt-bar tentative'}
        style={{ left: percent(index(left)), width: percent(daysBetween(left, right) + 1) }} />}
      <div className={'gantt-deadline' + (overdue ? ' late' : '')} title={t('Due {day}', { day: row.due })}
        style={{ left: percent(index(row.due) + 1) }} />
      {handle('start')}{handle('end')}
      {preview && <output style={{ left: percent(index(preview.day) + .5) }}>{preview.day}</output>}
    </div>
  </div>;
}
