import { useState, useRef, useEffect, type PointerEvent, type ReactNode } from 'react';
import { groups, quadrants, type Group, type MatrixRows } from './matrixTasks';
import type { Forest } from './tree';
import { useUI } from './preferences';
import EditorIcon from './EditorIcon';
import NodeControl from './NodeControl';
import './matrix.css';

type Props = {
  rows: MatrixRows;
  onExpand: (group: Group) => void;
  onPlace: (group?: Group) => void;
  onMove: (row: string, group?: Group, slot?: number) => void;
  onReveal: (row: string) => void;
  onToggle: (row: string) => void;
  context: (node: Forest[number], level: number) => { badges: ReactNode; deadline: ReactNode; inherited: boolean; selected: boolean };
  current?: Group;
  available: boolean;
  inherited: boolean;
  over?: Group;
};

type Target = { group?: Group; slot?: number; clear?: boolean };
function destination(event: PointerEvent, origin: Group): Target {
  const hit = document.elementFromPoint(event.clientX, event.clientY);
  const section = hit?.closest<HTMLElement>('[data-quadrant]');
  const group = section?.dataset.quadrant as Group | undefined;
  if (!section || !group) return { clear: !!hit?.closest('.matrix-source') && !hit.closest('.space-strip') };
  if (group !== origin) return { group };
  const roots = Array.from(section.querySelectorAll('[data-matrix-root]'));
  const index = roots.findIndex(root => {
    const box = root.getBoundingClientRect();
    return event.clientY < box.top + box.height / 2;
  });
  return { group, slot: index < 0 ? roots.length : index };
}

export default function Matrix({ rows, onExpand, onPlace, onMove, onReveal, onToggle, context, current, available, inherited, over }: Props) {
  const { t } = useUI();
  const [folded, setFolded] = useState(new Set<string>());
  const [preview, setPreview] = useState<string>();
  const press = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const [drag, setDrag] = useState<Target>();
  const suppress = useRef(false);
  function cancel() {
    press.current = null;
    setDrag(undefined);
  }
  useEffect(() => {
    function escape(event: KeyboardEvent) {
      if (event.key === 'Escape') cancel();
    }
    window.addEventListener('blur', cancel);
    window.addEventListener('keydown', escape);
    return () => {
      window.removeEventListener('blur', cancel);
      window.removeEventListener('keydown', escape);
    };
  }, []);

  function render(nodes: Forest, group: Group, level = 1, checking = false) {
    return <ul className="nodes">
      {nodes.map((node, index) => {
        const { id, title, children, done } = node;
        const closed = folded.has(id);
        const displayDone = preview === id ? !done : checking || done;
        const info = context(node, level);
        const root = level === 1;
        const slot = root && drag?.group === group ? drag.slot : undefined;
        const insertion = slot === index ? 'drop-before' : slot === nodes.length && index === slot - 1 ? 'drop-after' : '';
        const name = title || t('Untitled task');
        return <li key={id} className={'branch ' + insertion} data-matrix-root={root || undefined}>
          <span className="tree-stem" aria-hidden="true" /><span className="tree-junction" aria-hidden="true" />
          <div className="row-shell">
            <div className={'node' + (displayDone ? ' done' : '') + (info.selected ? ' active' : '')}
              role="group" aria-label={name} data-children={!closed && children.length || undefined}
              onClick={event => { if (!(event.target as Element).closest('.node-control')) onReveal(id); }}>
              <NodeControl title={name} displayDone={displayDone} expanded={!closed} hasChildren={!!children.length}
                expansionMarker={done && !!children.length}
                setExpanded={open => setFolded(previous => {
                  const next = new Set(previous);
                  if (open) next.delete(id); else next.add(id);
                  return next;
                })}
                onPreview={active => setPreview(previous => active ? id : previous === id ? undefined : previous)}
                toggleDone={() => onToggle(id)} ignoreClick={() => suppress.current}
                onKeyDown={event => {
                  if (!root || !(event.ctrlKey || event.metaKey) || !['ArrowUp', 'ArrowDown'].includes(event.key)) return;
                  event.preventDefault();
                  onMove(id, group, event.key === 'ArrowUp' ? Math.max(0, index - 1) : Math.min(nodes.length, index + 2));
                }}
                onPointerDown={event => {
                  if (event.button || !event.isPrimary) return;
                  suppress.current = false;
                  event.currentTarget.setPointerCapture(event.pointerId);
                  press.current = { x: event.clientX, y: event.clientY, moved: false };
                }}
                onPointerMove={(event, force) => {
                  const start = press.current;
                  if (!start || (!force && !start.moved && Math.hypot(event.clientX - start.x, event.clientY - start.y) < 5)) return;
                  start.moved = suppress.current = true;
                  if (!root) return;
                  const target = destination(event, group);
                  setDrag(info.inherited && target.group !== group ? {} : target);
                }}
                onPointerUp={event => {
                  if (root && press.current?.moved) {
                    const target = destination(event, group);
                    if (target.group === group || (!info.inherited && (target.group || target.clear))) {
                      onMove(id, target.group, target.slot);
                    }
                  }
                  cancel();
                }}
                onPointerCancel={cancel} onLostPointerCapture={cancel} />
              <button className="matrix-link" title={name}>
                <span>{name}</span>
                {info.badges}
              </button>
              {info.deadline}
            </div>
          </div>
          {!!children.length && !closed && render(children, group, level + 1, checking || (preview === id && !done))}
        </li>;
      })}
    </ul>;
  }
  return <section className="matrix" aria-label={t('Eisenhower Matrix')}>
    <div className="matrix-intro">
      <span>{t(drag?.clear ? 'Clear priority' : inherited ? 'Inherited from an ancestor' :
        'Drag a circle to a quadrant, or select it and choose a heading.')}</span>
      <button disabled={!current || inherited} onClick={() => onPlace()}>{t('Clear priority')}</button>
    </div>
    <div className="matrix-grid">
      {groups.map(group => {
        const name = t(quadrants[group][0]);
        const resize = t('Expand {name}', { name });
        return <section key={group} data-quadrant={group} aria-label={name}
          data-over={drag?.group === group ? 'yes' : over === group ? available ? 'yes' : 'no' : undefined}>
          <h3>
            <button className="matrix-place" disabled={!available || group === current} onClick={() => onPlace(group)}>{name}</button>
            <button className="icon-button" aria-label={resize} title={resize} onClick={() => onExpand(group)}>
              <EditorIcon name="expand" />
            </button>
          </h3>
          {rows[group].length ? <div className="tree-scroll">{render(rows[group], group)}</div> : <p>{t('Drop tasks here')}</p>}
        </section>;
      })}
    </div>
  </section>;
}
