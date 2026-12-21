import { useEffect, useRef, useState } from 'react';
import { browserExport, readBackupFile } from './backup';
import { loadForest, loadWorkspaces, workspaceKey } from './storage';
import { CATALOG_KEY, loadCatalog } from './toolCatalog';

type Folder = FileSystemDirectoryHandle & {
  queryPermission(options: { mode: 'readwrite' }): Promise<PermissionState>;
};
type Picker = (options: { mode: 'readwrite' }) => Promise<Folder>;

// Only the permission handle lives in IndexedDB. Read the same saved data as a manual export.
function rememberedFolder(value?: Folder | null) {
  return new Promise<Folder | undefined>((resolve, reject) => {
    const request = indexedDB.open('branchfold.backups', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('settings');
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      const tx = db.transaction('settings', value === undefined ? 'readonly' : 'readwrite');
      db.close();
      const store = tx.objectStore('settings');
      const read = store.get('folder');
      if (value === null) store.delete('folder');
      else if (value) store.put(value, 'folder');
      tx.oncomplete = () => resolve(read.result);
      tx.onabort = () => reject(tx.error);
    };
  });
}

const channelName = 'branchfold.backups';

// Folder changes and final destination checks share a lock across tabs.
async function coordinated<T>(action: () => Promise<T>): Promise<T> {
  return await navigator.locks.request(channelName, action);
}

type WithCurrentFolder = (action: () => Promise<void>) => Promise<boolean>;

function savedJSON() {
  const index = loadWorkspaces(localStorage);
  const tree = loadForest(localStorage, index.active);
  const catalog = loadCatalog(tree, workspaceKey(CATALOG_KEY, index.active));
  const json = browserExport(index, tree, catalog, true, { goals: true, queue: true, deadlines: true }, 'json');
  if (new Blob([json]).size > 16 * 1024 * 1024) throw new Error('Backup too large');
  readBackupFile(json, 'json');
  return json;
}

export function watchBackups(folder: FileSystemDirectoryHandle, status: (message: string) => void,
  withCurrentFolder: WithCurrentFolder = async action => { await action(); return true; }) {
  let revision = 0;
  let stopped = false;
  let running = false;
  let pending = false;
  let file: FileSystemFileHandle | undefined;
  let last = '';
  let timer: number;
  async function write() {
    if (running) { pending = true; return; }
    running = true;
    const snapshot = revision;
    try {
      const json = savedJSON();
      status('Backing up…');
      let opened: FileSystemWritableFileStream | undefined;
      await withCurrentFolder(async () => {
        if (stopped) return;
        if (last === json) {
          if (snapshot === revision) status('Backup up to date');
          return;
        }
        if (!file) {
          const stamp = new Date().toISOString().replace(/:/g, '-');
          file = await folder.getFileHandle('branchfold-' + stamp + '-' + crypto.randomUUID() + '.json', { create: true });
        }
        opened = await file.createWritable();
      });
      const stream = opened;
      if (!stream) return;
      try {
        if (stopped) { await stream.abort(); return; }
        await stream.write(json);
        const current = await withCurrentFolder(async () => {
          if (stopped) await stream.abort();
          else await stream.close();
        });
        if (!current) { await stream.abort(); return; }
      } catch (error) {
        await stream.abort().catch(() => {});
        throw error;
      }
      last = json;
      if (!stopped && snapshot === revision) status('Backup up to date');
    } catch {
      if (!stopped && snapshot === revision) status('Backup failed. Check storage and choose a folder again.');
    } finally {
      running = false;
      if (pending && !stopped) { pending = false; void write(); }
    }
  }
  function schedule() {
    revision++;
    window.clearTimeout(timer);
    if (!running) status('Backing up…');
    timer = window.setTimeout(write, 1000);
  }
  window.addEventListener('branchfold-saved', schedule);
  window.addEventListener('storage', schedule);
  void write();
  return () => {
    stopped = true;
    window.clearTimeout(timer);
    window.removeEventListener('branchfold-saved', schedule);
    window.removeEventListener('storage', schedule);
  };
}

export function useAutomaticBackup(generation: number) {
  const picker = navigator.locks && typeof BroadcastChannel !== 'undefined'
    ? (window as Window & { showDirectoryPicker?: Picker }).showDirectoryPicker : undefined;
  const channel = useRef<BroadcastChannel | null>(null);
  const [settingsVersion, refresh] = useState(0);
  useEffect(() => {
    if (!picker) return;
    const sync = new BroadcastChannel(channelName);
    channel.current = sync;
    const reload = () => refresh(version => version + 1);
    sync.onmessage = reload;
    const restored = (event: PageTransitionEvent) => { if (event.persisted) reload(); };
    window.addEventListener('pageshow', restored);
    return () => {
      window.removeEventListener('pageshow', restored);
      sync.close();
      channel.current = null;
    };
  }, [picker]);
  const [folder, setFolder] = useState<Folder>();
  const [paused, setPaused] = useState(false);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(!!picker);
  useEffect(() => {
    if (!picker) return;
    let cancelled = false;
    setBusy(true);
    setFolder(undefined);
    setPaused(false);
    setMessage('');
    async function resume() {
      try {
        const saved = await rememberedFolder();
        if (!saved) return;
        const permission = await saved.queryPermission({ mode: 'readwrite' });
        if (cancelled) return;
        if (permission === 'granted') setFolder(saved);
        else { setPaused(true); setMessage('Choose the backup folder again to resume.'); }
      } catch {
        if (!cancelled) setMessage('Backup settings unavailable. Use Export JSON.');
      } finally { if (!cancelled) setBusy(false); }
    }
    void resume();
    return () => { cancelled = true; };
  }, [picker, settingsVersion]);
  // Restoring all workspaces starts a new file so the previous snapshot survives.
  useEffect(() => {
    if (!folder) return;
    // Messages can be delayed while a tab is suspended. Check the persisted
    // destination inside the same lock as configuration changes.
    return watchBackups(folder, setMessage, action => coordinated(async () => {
      const saved = await rememberedFolder();
      if (!saved || !await folder.isSameEntry(saved)) {
        refresh(version => version + 1);
        return false;
      }
      await action();
      return true;
    }));
  }, [folder, generation]);
  async function configure(enable: boolean) {
    if (!picker || busy) return;
    setBusy(true);
    try {
      const chosen = enable ? await picker.call(window, { mode: 'readwrite' }) : null;
      await coordinated(() => rememberedFolder(chosen));
      channel.current?.postMessage('changed');
      refresh(version => version + 1);
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError'))
        setMessage('Could not change the backup folder.');
    } finally { setBusy(false); }
  }
  const warning = paused || message === 'Backup failed. Check storage and choose a folder again.';
  return { supported: !!picker, folder, paused, warning, message, busy, configure };
}
