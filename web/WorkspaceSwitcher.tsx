import { useLayoutEffect, useRef, useState, type PointerEvent, type RefObject } from 'react';
import { useUI } from './preferences';
import { nameKey, type Workspaces } from './storage';
import { quadrants } from './matrixTasks';
import { alternateViews, quadrantView, type WorkspaceView } from './workspaceViews';

type Props = {
  index: Workspaces;
  view: WorkspaceView | null;
  onView: (view: WorkspaceView) => void;
  tabScroll: RefObject<number>;
  lastClick: RefObject<{ id: string; time: number } | null>;
  onUpdate: (next: Workspaces) => boolean;
  canDelete: boolean;
  receiving: boolean;
  dropSpace: string | null;
  onMove: (destination: string) => void;
  onEscape: () => void;
};
type Target = { id: string; after: boolean } | 'delete' | null;

export function ViewButtons({ view, onView, document = false }: {
  view: WorkspaceView | null; onView: (view: WorkspaceView) => void; document?: boolean;
}) {
  const { t } = useUI();
  const current = quadrantView(view) ? view : 'deadlines';
  const next = alternateViews[(alternateViews.indexOf(current) + 1) % alternateViews.length];
  const label = (key: typeof current) => t(key === 'deadlines' ? 'Deadlines' : quadrants[key][0]);
  const active = view === current;
  return <div className="space-views">
    <button data-view="all" aria-current={view === 'all' || (document && !view) || undefined}
      aria-label={t(document ? 'Document' : 'All workspace view')} onClick={() => onView('all')}>
      {t(document ? 'Document' : 'All')}
    </button>
    <button data-view={current} aria-current={active || undefined}
      aria-label={!document && current === 'deadlines' ? t('Deadlines workspace view') : label(current)}
      title={active ? t('Switch to {name}', { name: label(next) }) : label(current)}
      onClick={() => onView(active ? next : current)}>{label(current)}</button>
  </div>;
}

export default function WorkspaceSwitcher({ index, view, onView, tabScroll, lastClick, onUpdate, canDelete, receiving, dropSpace, onMove, onEscape }: Props) {
  const { t } = useUI();
  const { active, spaces } = index;
  const [editing, setEditing] = useState<string>();
  const [removing, setRemoving] = useState<Workspaces['spaces'][number]>();
  const [value, setValue] = useState('');
  const [error, setError] = useState('');
  const tabs = useRef<HTMLDivElement>(null);
  const current = useRef<HTMLButtonElement>(null);
  const suppress = useRef(false);
  const pointer = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const [dragging, setDragging] = useState<string>();
  const [target, setTarget] = useState<Target>(null);
  const allowDelete = canDelete && spaces.length > 1;

  useLayoutEffect(() => {
    const strip = tabs.current!;
    strip.scrollLeft = tabScroll.current;
    current.current?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
    return () => { tabScroll.current = strip.scrollLeft; };
  }, [tabScroll]);

  const restoreFocus = useRef(false);
  useLayoutEffect(() => {
    if (restoreFocus.current) { current.current?.focus(); restoreFocus.current = false; }
  });
  function stop() {
    pointer.current = null;
    setDragging(undefined); setTarget(null);
  }
  function close() {
    stop(); setEditing(undefined); setRemoving(undefined); setError('');
    restoreFocus.current = true;
  }
  function update(next: Workspaces) {
    if (onUpdate(next)) close();
    else setError('Workspace changes could not be saved. Export your tasks before reloading.');
  }
  function edit(id: string, name: string) {
    lastClick.current = null;
    setEditing(id); setValue(name); setRemoving(undefined); setError('');
  }
  function submit() {
    const name = value.trim();
    if (!name) return;
    if (spaces.some(space => space.id !== editing && nameKey(space.name) === nameKey(name))) {
      setError('A workspace with this name already exists.'); return;
    }
    if (editing === '') {
      const id = crypto.randomUUID();
      update({ active: id, spaces: [...spaces, { id, name }] });
    } else update({ active, spaces: spaces.map(space => space.id === editing ? { ...space, name } : space) });
  }
  function hit(event: PointerEvent): Target {
    const el = document.elementFromPoint(event.clientX, event.clientY);
    if (allowDelete && el?.closest('.space-delete')) return 'delete';
    const tab = el?.closest<HTMLElement>('.space-tab');
    if (!tab) return null;
    const rect = tab.getBoundingClientRect();
    return { id: tab.dataset.tab!, after: event.clientX >= rect.left + rect.width / 2 };
  }
  function reorder(id: string, at: number) {
    const next = [...spaces];
    const from = next.findIndex(s => s.id === id);
    const [item] = next.splice(from, 1);
    next.splice(at > from ? at - 1 : at, 0, item);
    if (next[from] !== item) update({ active, spaces: next });
  }
  const input = <form className="space-edit" onSubmit={event => { event.preventDefault(); submit(); }}>
    <input autoFocus aria-label={t('Workspace name')} value={value} placeholder={t('New workspace')}
      onFocus={event => event.target.select()} onChange={event => { setValue(event.target.value); setError(''); }} />
    <button aria-label={t(editing === '' ? 'Create workspace' : 'Rename')} disabled={!value.trim()}>✓</button>
    <button type="button" aria-label={t('Cancel')} onClick={close}>×</button>
  </form>;

  return <div className={'space-strip space-switcher' + (receiving ? ' receiving' : '')} role="group" aria-label={t('Switch workspace')}
    onKeyDown={event => {
      event.stopPropagation();
      if (event.nativeEvent.isComposing || event.keyCode === 229) {
        if (event.key === 'Enter') event.preventDefault();
      } else if (event.key === 'Escape') {
        event.preventDefault();
        if (dragging || editing !== undefined || removing || error) close();
        else onEscape();
      }
    }}>
    <ViewButtons view={view} onView={next => { if (!receiving && view !== next) onView(next); }} />
    <div className="space-tabs" ref={tabs}>
      {spaces.map((item, i) => {
        const { id, name } = item;
        if (editing === id) return <div key={id}>{input}</div>;
        const selected = !view && id === active;
        const insertion = target && target !== 'delete' && target.id === id && dragging !== id
          ? target.after ? ' insert-after' : ' insert-before' : '';
        return <button key={id} ref={selected ? current : undefined} data-tab={id} data-name={name}
          data-space-id={view || selected ? undefined : id} aria-current={selected || undefined}
          className={'space-tab' + (selected ? ' space-trigger' : '') + (dropSpace === id ? ' drop-space' : '') + (dragging === id ? ' dragging' : '') + insertion}
          aria-label={selected ? t('Workspace') + ' ' + name : t('Switch to {name}', { name })}
          title={receiving ? t('Drop a subtree here to move it to {name}', { name }) : name}
          onPointerDown={event => {
            if (view || receiving || event.button !== 0 || event.isPrimary === false) return;
            suppress.current = false; pointer.current = { x: event.clientX, y: event.clientY, moved: false };
            event.currentTarget.setPointerCapture?.(event.pointerId);
          }}
          onPointerMove={event => {
            const p = pointer.current;
            if (!p || (!p.moved && Math.hypot(event.clientX - p.x, event.clientY - p.y) < 5)) return;
            suppress.current = true; p.moved = true; lastClick.current = null; setDragging(id); setTarget(hit(event));
            const strip = tabs.current!;
            const bounds = strip.getBoundingClientRect();
            if (event.clientX < bounds.left + 24) strip.scrollLeft -= 16;
            if (event.clientX > bounds.right - 24) strip.scrollLeft += 16;
          }}
          onPointerUp={event => {
            if (!pointer.current?.moved) { stop(); return; }
            const dest = hit(event);
            stop();
            if (dest === 'delete') { setRemoving(item); setEditing(undefined); setError(''); }
            else if (dest) reorder(id, spaces.findIndex(s => s.id === dest.id) + Number(dest.after));
          }}
          onLostPointerCapture={stop} onPointerCancel={stop}
          onKeyDown={event => {
            if (view || event.nativeEvent.isComposing) return;
            if (event.key === 'F2') edit(id, name);
            if (event.key === 'Delete' && allowDelete) setRemoving(item);
            if (event.shiftKey && event.key === 'Enter' && !selected) { event.preventDefault(); onMove(id); }
            if (event.altKey && ['ArrowLeft','ArrowRight'].includes(event.key)) {
              event.preventDefault(); reorder(id, event.key === 'ArrowLeft' ? Math.max(0, i - 1) : i + 2);
            }
          }}
          onDoubleClick={() => { if (!view && !suppress.current) edit(id, name); }}
          onClick={event => {
            if (suppress.current && event.detail) return;
            // Switching an inactive tab remounts this component between clicks.
            const previous = lastClick.current;
            if (event.detail && previous?.id === id && event.timeStamp - previous.time < 400) { edit(id, name); return; }
            lastClick.current = event.detail ? { id, time: event.timeStamp } : null;
            if (!selected) update({ ...index, active: id });
          }}>{selected ? <strong>{name}</strong> : <span>{name}</span>}</button>;
      })}
    </div>
    {view ? null : editing === '' ? input : <button className={'space-new' + (dropSpace === 'new' ? ' drop-space' : '')}
      title={t('+ New workspace')} aria-label={t('+ New workspace')} data-space-id="new" onClick={() => edit('', '')}>+</button>}
    {dragging && allowDelete && <div className={'space-delete' + (target === 'delete' ? ' over' : '')}>{t('Delete workspace')}</div>}
    {(removing || error) && <section className="space-panel">
      {removing && <>
        <p>{t('Permanently delete “{name}” and all its tasks? Export a backup first if needed.', { name: removing.name })}</p>
        <div className="space-actions">
          <button autoFocus onClick={close}>{t('Cancel')}</button>
          <button className="danger" onClick={() => {
            const remaining = spaces.filter(space => space.id !== removing.id);
            if (allowDelete) update({ active: active === removing.id ? remaining[0].id : active, spaces: remaining });
          }}>{t('Delete permanently')}</button>
        </div>
      </>}
      {error && <p role="alert">{t(error)}</p>}
    </section>}
  </div>;
}
