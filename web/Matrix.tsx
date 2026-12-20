import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { createPortal } from 'react-dom';
import { dateFor, type QueueSource } from './queue';
import { matrixEntries, quadrants, type Group, type MatrixEntry } from './matrixTasks';
import { useUI } from './preferences';
import EditorIcon from './EditorIcon';
import './matrix.css';

type Props = {
  sources: QueueSource[];
  unavailable: string[];
  onPlace: (entry: MatrixEntry, target: Group) => boolean;
  onReveal: (id: string, workspace?: string) => void;
};
const groups = ['unsorted', ...Object.keys(quadrants)] as Group[];

function destination(event: PointerEvent) {
  return document.elementFromPoint(event.clientX, event.clientY)
    ?.closest<HTMLElement>('[data-quadrant]')?.dataset.quadrant as Group | undefined;
}

export default function Matrix({ sources, unavailable, onPlace, onReveal }: Props) {
  const { t } = useUI();
  const entries = useMemo(() => matrixEntries(sources), [sources]);
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState<string>();
  const [drag, setDrag] = useState<{ x: number; y: number; over?: Group }>();
  const press = useRef<{ id: number; x: number; y: number; moved: boolean } | null>(null);
  const board = useRef<HTMLElement>(null);
  const selected = entries.find(item => item.key === picked);
  const search = query.trim().toLowerCase();
  const matches = entries.filter(({ node, context }) => (context + ' ' + node.title).toLowerCase().includes(search));
  const name = (group: Group) => t(group === 'unsorted' ? 'Unsorted' : quadrants[group][0]);
  const title = (item: MatrixEntry) => item.node.title || t('Untitled task');

  function cancel() {
    press.current = null;
    setPicked(undefined);
    setDrag(undefined);
  }
  useEffect(() => {
    board.current?.focus();
    window.addEventListener('blur', cancel);
    return () => window.removeEventListener('blur', cancel);
  }, []);
  useEffect(() => {
    cancel();
    if (document.activeElement === document.body) board.current?.focus({ preventScroll: true });
  }, [sources]);

  function place(item: MatrixEntry, target?: Group) {
    cancel();
    if (!target || item.group === target || !onPlace(item, target)) return;
    requestAnimationFrame(() => {
      const handles = board.current?.querySelectorAll<HTMLButtonElement>('[data-matrix-key]');
      Array.from(handles ?? []).find(el => el.dataset.matrixKey === item.key)?.focus();
    });
  }

  function card(item: MatrixEntry) {
    const due = dateFor(item.node, 'deadlines');
    const label = title(item);
    const context = item.context ? item.context + ' / ' + label : label;
    return <li key={item.key} className="matrix-card" data-picked={picked === item.key || undefined}>
      <button className="drag-handle" aria-pressed={picked === item.key}
        data-matrix-key={item.key} aria-label={t('Classify {title}', { title: context })}
        title={t('Drag a circle to a quadrant, or select it and choose a heading.')}
        onPointerDown={event => {
          if (event.button !== 0 || !event.isPrimary) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          press.current = { id: event.pointerId, x: event.clientX, y: event.clientY, moved: false };
        }}
        onPointerMove={event => {
          const start = press.current;
          if (!start || start.id !== event.pointerId) return;
          const { clientX: x, clientY: y } = event;
          if (!start.moved && Math.hypot(x - start.x, y - start.y) < 5) return;
          start.moved = true;
          setPicked(item.key);
          setDrag({ x, y, over: destination(event) });
        }}
        onPointerUp={event => {
          const start = press.current;
          if (!start || start.id !== event.pointerId) return;
          press.current = null;
          if (start.moved) place(item, destination(event));
          else setPicked(picked === item.key ? undefined : item.key);
        }}
        onLostPointerCapture={() => { if (press.current) cancel(); }}
        onPointerCancel={cancel}
        onClick={event => { if (!event.detail) setPicked(picked === item.key ? undefined : item.key); }}>
        <span className={'task-anchor' + (item.node.children.length ? ' parent folded' : '')} />
      </button>
      <button className="matrix-link" title={context} aria-label={t('Show {title} in task tree', { title: context })}
        onClick={() => onReveal(item.node.id, item.source.id)}>
        {item.context && <small>{item.context}</small>}
        <span>{label}</span>
        {due && <time dateTime={due} title={t('Due {day}', { day: due })}><EditorIcon name="flag" />{due}</time>}
      </button>
    </li>;
  }

  return <section className="matrix" ref={board} tabIndex={-1} aria-label={t('Eisenhower Matrix')}
    onKeyDown={event => {
      if (event.nativeEvent.isComposing) return;
      if (event.key === 'Escape' && (picked || press.current)) {
        event.stopPropagation(); cancel();
      }
    }}>
    <div className="matrix-intro">
      <div><h2>{t('Eisenhower Matrix')}</h2>
        <p aria-live="polite">{selected && !drag ? t('Choose a heading for {title}', { title: title(selected) })
          : t('Drag a circle to a quadrant, or select it and choose a heading.')}</p></div>
      <input type="search" aria-label={t('Find tasks')} placeholder={t('Find tasks')} value={query}
        onChange={event => { cancel(); setQuery(event.target.value); }} />
    </div>
    {!!unavailable.length && <p role="alert">{t('Could not read {names}', { names: unavailable.join(', ') })}</p>}
    <div className="matrix-grid">
      {groups.map(group => {
        const items = matches.filter(item => item.group === group);
        const available = !!selected && selected.group !== group;
        return <section key={group} data-quadrant={group} aria-label={name(group)}
          data-over={available && drag?.over === group || undefined}>
          <h3><button disabled={!available} onClick={() => selected && place(selected, group)}>
            <span>{name(group)} <small>{items.length}</small></span>
            {group !== 'unsorted' && <span>{t(quadrants[group][1])} · {t(quadrants[group][2])}</span>}
          </button></h3>
          {items.length ? <ul>{items.map(card)}</ul> :
            <p>{search ? t('No matches') : group !== 'unsorted' ? t('Drop tasks here') :
              entries.length ? t('All tasks sorted') : t('No unfinished tasks')}</p>}
        </section>;
      })}
    </div>
    {drag && selected && createPortal(<div className="matrix-ghost" style={{ left: drag.x, top: drag.y }}>
      {title(selected)}</div>, document.body)}
  </section>;
}
