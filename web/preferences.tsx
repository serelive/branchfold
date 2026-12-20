import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { chinese } from './translations';
import type { Filters, Visibility } from './outlineOperations';

export type DeadlineDisplay = 'hide' | 'icon' | 'days';
type Preferences = { showPriorities: boolean; showIntervals: boolean; deadlineDisplay: DeadlineDisplay; dark: boolean; chinese: boolean; showDeadlines: boolean; filters: Filters };
type UI = Preferences & { setDark: (value: boolean) => void; setChinese: (value: boolean) => void;
  setDeadlineDisplay: (value: DeadlineDisplay) => void;
  setShowPriorities: (value: boolean) => void;
  setShowIntervals: (value: boolean) => void;
  setShowDeadlines: (value: boolean) => void;
  setFilter: (key: keyof Filters, mode: Visibility) => void; t: (text: string, values?: Record<string, string | number>) => string };
const Context = createContext<UI | null>(null);
export const PREFERENCES_KEY = 'branchfold.appearance.v1';
function Provider({ children }: { children: ReactNode }) {
  const [preferences, setPreferences] = useState<Preferences>(() => {
    try {
      const stored = JSON.parse(localStorage.getItem(PREFERENCES_KEY) ?? '{}');
      const mode = (value: unknown) => value === 'show' || value === 'hide' ? value : 'manual';
      return { showPriorities: stored?.showPriorities !== false, showIntervals: stored?.showIntervals === true, dark: stored?.dark === true, chinese: stored?.chinese === true, showDeadlines: stored?.showDeadlines === true,
        deadlineDisplay: stored?.deadlineDisplay === 'hide' || stored?.deadlineDisplay === 'days' ? stored.deadlineDisplay : 'icon',
        filters: { projects: mode(stored?.filters?.projects), tasks: mode(stored?.filters?.tasks) } };
    } catch { return { showPriorities: true, showIntervals: false, dark: false, chinese: false, showDeadlines: false, deadlineDisplay: 'icon', filters: { projects: 'manual', tasks: 'manual' } }; }
  });
  useEffect(() => {
    document.documentElement.dataset.theme = preferences.dark ? 'dark' : 'light';
    document.documentElement.lang = preferences.chinese ? 'zh-CN' : 'en';
    try { localStorage.setItem(PREFERENCES_KEY, JSON.stringify(preferences)); } catch { /* Appearance remains usable without storage. */ }
  }, [preferences]);
  const t: UI['t'] = (text, values = {}) => (preferences.chinese ? chinese[text] ?? text : text).replace(/\{(\w+)\}/g, (match, key: string) => String(values[key] ?? match));
  return <Context.Provider value={{ ...preferences, t, setDark: dark => setPreferences(p => ({ ...p, dark })), setChinese: chinese => setPreferences(p => ({ ...p, chinese })),
    setDeadlineDisplay: deadlineDisplay => setPreferences(p => ({ ...p, deadlineDisplay })),
    setShowPriorities: showPriorities => setPreferences(p => ({ ...p, showPriorities })),
    setShowIntervals: showIntervals => setPreferences(p => ({ ...p, showIntervals })),
    setShowDeadlines: showDeadlines => setPreferences(p => ({ ...p, showDeadlines })),
    setFilter: (key, mode) => setPreferences(p => ({ ...p, filters: { ...p.filters, [key]: mode } })) }}>{children}</Context.Provider>;
}
export function PreferencesProvider({ children }: { children: ReactNode }) {
  const existing = useContext(Context);
  return existing ? children : <Provider>{children}</Provider>;
}
export function useUI() {
  const ui = useContext(Context);
  if (!ui) throw new Error('UI preferences provider is missing.');
  return ui;
}
