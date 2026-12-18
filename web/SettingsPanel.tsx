import { useEffect, useRef, useState, type ReactNode } from 'react';
import EditorIcon from './EditorIcon';
import { useUI } from './preferences';

export default function SettingsPanel({ children, tools }: { children: ReactNode; tools: ReactNode }) {
  const { t, dark, chinese, setDark, setChinese } = useUI();
  const [open, setOpen] = useState(false);
  const panel = useRef<HTMLElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const close = () => { setOpen(false); trigger.current?.focus(); };
  useEffect(() => {
    if (!open) return;
    closeButton.current?.focus();
    const key = (event: KeyboardEvent) => { if (event.key === 'Escape' && !event.isComposing && event.keyCode !== 229) { event.preventDefault(); event.stopPropagation(); close(); } };
    const pointer = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!panel.current?.contains(target) && !trigger.current?.contains(target)) setOpen(false);
    };
    document.addEventListener('keydown', key, true);
    document.addEventListener('pointerdown', pointer);
    return () => { document.removeEventListener('keydown', key, true); document.removeEventListener('pointerdown', pointer); };
  }, [open]);
  return <>
    <button ref={trigger} className="settings-trigger" aria-expanded={open} aria-controls="editor-settings" onClick={() => setOpen(value => !value)} title={t('Settings')}>
      <EditorIcon name="settings" /><span>{t('Settings')}</span>
    </button>
    <aside id="editor-settings" className="settings-panel" aria-label={t('Settings')} ref={panel} hidden={!open}
      onChangeCapture={event => {
        if (open && event.target instanceof HTMLInputElement && event.target.type === 'file') close();
      }}>
      <div className="settings-heading"><h2>{t('Settings')}</h2><button className="icon-button" ref={closeButton} aria-label={t('Close settings')} onClick={close}>×</button></div>
      <fieldset><legend>{t('Appearance')}</legend>
        <label className="setting-toggle"><span>{t('Dark mode')}</span><input type="checkbox" checked={dark} onChange={event => setDark(event.target.checked)} /></label>
        <label className="setting-toggle"><span>{chinese ? '中文模式' : 'Chinese / 中文'}</span><input aria-label={t('Chinese mode')} type="checkbox" checked={chinese} onChange={event => setChinese(event.target.checked)} /></label>
      </fieldset>
      {children}
      {tools && <details className="tools-section">
        <summary>{t('Tool list')}<EditorIcon name="down" /></summary>
        {tools}
      </details>}
    </aside>
  </>;
}
