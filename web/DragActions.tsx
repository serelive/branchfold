import { useUI } from './preferences';
import { taskTools, toolColor, toolKey, uniqueTools } from './toolAnnotation';
import { visibilityKey, type TaskNode } from './tree';
import EditorIcon from './EditorIcon';

type Props = {
  node: TaskNode;
  project: boolean;
  fixed: boolean;
  options: string[];
  target?: string;
  above: boolean;
  status: string;
};

export default function DragActions({ node, project, fixed, options, target, above, status }: Props) {
  const { t } = useUI();
  const mark = visibilityKey(node, project);
  const assigned = new Set(taskTools(node).map(toolKey));
  const tools = uniqueTools([...options, ...taskTools(node)]);
  const zone = (action: string) => ({
    'data-task-drop': action,
    'data-over': target === action || undefined,
  });
  return <div className={`drag-actions${above ? ' above' : ''}`} role="group" aria-label={t('Drop targets')}>
    <div className="drag-tools">
      {tools.map(name => {
        const remove = assigned.has(toolKey(name));
        return <span key={name} {...zone('tool:' + name)} className={`tool-badge tool-color-${toolColor(name)}`}
          title={name}>{remove ? '−' : '+'} {name}</span>;
      })}
      <span {...zone('create')} className="create-tool"><EditorIcon name="tool" />{t('New tool')}</span>
    </div>
    <div className="drag-commands">
      <span {...zone('focus')}>↗ {t('Focus subtree')}</span>
      <span {...zone('tag')}>{t('Queue tag')}</span>
      <span {...zone('pdf')}>{t('Export as PDF')}</span>
      {mark && (project
        ? <span {...zone('archive')}>{t(node.metadata?.archived === true ? 'Unarchive' : 'Archive')}</span>
        : <span {...zone('hide')}>{t(node.metadata?.hidden === true ? 'Unhide' : 'Hide')}</span>)}
      {!fixed && <span {...zone('cell')} className="danger">{t('Delete cell')}</span>}
      {!fixed && !!node.children.length && <span {...zone('subtree')} className="danger">{t('Delete subtree')}</span>}
    </div>
    <p className="drag-status" role="status">{status}</p>
  </div>;
}
