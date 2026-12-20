import type { ReactNode } from 'react';
import { groups, quadrants, type Group, type MatrixRows } from './matrixTasks';
import type { Forest } from './tree';
import { useUI } from './preferences';
import EditorIcon from './EditorIcon';
import './matrix.css';

type Props = {
  rows: MatrixRows;
  render: (nodes: Forest) => ReactNode;
  expanded?: Group;
  onExpand: (group?: Group) => void;
  onPlace: (group?: Group) => void;
  current?: Group;
  available: boolean;
  inherited: boolean;
  over?: Group | 'clear';
};

export default function Matrix({ rows, render, expanded, onExpand, onPlace, current, available, inherited, over }: Props) {
  const { t } = useUI();
  return <section className="matrix" aria-label={t('Eisenhower Matrix')}>
    <div className="matrix-intro">
      <span>{t(inherited ? 'Inherited from an ancestor' : expanded ? 'Return to the matrix to reassign tasks.' :
        'Drag a circle to a quadrant, or select it and choose a heading.')}</span>
      <button disabled={!current || inherited} onClick={() => onPlace()}>{t('Clear priority')}</button>
    </div>
    <div className="matrix-grid" data-expanded={expanded}>
      {(expanded ? [expanded] : groups).map(group => {
        const [title, importance, urgency] = quadrants[group];
        const name = t(title);
        const resize = t(expanded ? 'Show four quadrants' : 'Expand {name}', { name });
        return <section key={group} data-quadrant={group} aria-label={name}
          data-over={over === group ? available ? 'yes' : 'no' : undefined}>
          <h3>
            <button className="matrix-place" disabled={!available || group === current} onClick={() => onPlace(group)}>
              <span>{name}</span><small>{t(importance)} · {t(urgency)}</small>
            </button>
            <button className="icon-button" aria-label={resize} title={resize} onClick={() => onExpand(expanded ? undefined : group)}>
              <EditorIcon name={expanded ? 'shrink' : 'expand'} />
            </button>
          </h3>
          {rows[group].length ? <div className="tree-scroll">{render(rows[group])}</div> : <p>{t(expanded ? 'No tasks in this quadrant' : 'Drop tasks here')}</p>}
        </section>;
      })}
    </div>
  </section>;
}
