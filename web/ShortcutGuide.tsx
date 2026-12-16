import EditorIcon from './EditorIcon';
import { useUI } from './preferences';

const groups = [
  ['Navigation', [
    ['Enter / F2', 'Edit title'], ['B', 'Add sibling'], ['C / Alt+C', 'First / last child'],
    ['↑ ↓', 'Select task'], ['← →', 'Fold / expand'], ['Space', 'Toggle completion'],
    ['Ctrl+↑ ↓', 'Move up / down'], ['Ctrl+← →', 'Outdent / indent'], ['Backspace', 'Delete subtree'],
    ['T', 'Assign tools'], ['Q', 'Queue tag'], ['F', 'Focus subtree'], ['Shift+Delete', 'Delete cell'],
    ['H', 'Archive, hide or restore finished work'],
  ]],
  ['Editing', [
    ['Enter', 'New task directly below'],
    ['Tab / Shift+Tab', 'Indent / outdent'], ['Esc', 'Finish editing'],
  ]],
  ['Selection', [
    ['Ctrl+Click', 'Select multiple'], ['Shift+Click', 'Select range'],
    ['Ctrl+C / X / V', 'Copy / cut / paste'], ['Ctrl+Z / Ctrl+Shift+Z', 'Undo / redo'],
  ]],
] as const;

export default function ShortcutGuide() {
  const { t } = useUI();
  return <details className="help">
    <summary><EditorIcon name="keyboard" />{t('Shortcuts')}</summary>
    <div className="shortcut-guide">
      {groups.map(([group, shortcuts]) => <section key={group}>
        <h3>{t(group)}</h3>
        <dl>{shortcuts.map(([keys, label]) => <div key={keys}><dt>{t(label)}</dt><dd><kbd>{keys}</kbd></dd></div>)}</dl>
      </section>)}
      <p>{t('Drag a handle to move a subtree, assign tools, focus or delete. Hold to check it and its descendants. Unchecking affects only the task itself.')}</p>
      <p>{t('Cut moves tasks on paste. Esc cancels the cut. Use Cmd on Mac for selection, clipboard and undo. Undo keeps the last 100 changes in this session.')}</p>
    </div>
  </details>;
}
