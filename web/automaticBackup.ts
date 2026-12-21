import { useEffect, useState } from 'react';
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

function savedJSON() {
  const index = loadWorkspaces(localStorage);
  const tree = loadForest(localStorage, index.active);
  const catalog = loadCatalog(tree, workspaceKey(CATALOG_KEY, index.active));
  const json = browserExport(index, tree, catalog, true, { goals: true, queue: true, deadlines: true }, 'json');
  if (new Blob([json]).size > 16 * 1024 * 1024) throw new Error('Backup too large');
  readBackupFile(json, 'json');
  return json;
}

export function watchBackups(folder: FileSystemDirectoryHandle, status: (message: string) => void) {
  let stopped = false;
  let running = false;
  let pending = false;
  let file: FileSystemFileHandle | undefined;
  let last = '';
  let timer: number;
  async function write() {
    if (running) { pending = true; return; }
    running = true;
    try {
      const json = savedJSON();
      if (last === json) { status('Backup up to date'); return; }
      status('Backing up…');
      const stamp = new Date().toISOString().replace(/:/g, '-');
      file ??= await folder.getFileHandle('branchfold-' + stamp + '-' + crypto.randomUUID() + '.json', { create: true });
      if (stopped) return;
      const stream = await file.createWritable();
      try {
        await stream.write(json);
        if (stopped) { await stream.abort(); return; }
        await stream.close();
      } catch (error) {
        await stream.abort().catch(() => {});
        throw error;
      }
      last = json;
      if (!stopped) status('Backup up to date');
    } catch {
      if (!stopped) status('Backup failed. Check storage and choose a folder again.');
    } finally {
      running = false;
      if (pending && !stopped) { pending = false; void write(); }
    }
  }
  function schedule() {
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
  const picker = (window as Window & { showDirectoryPicker?: Picker }).showDirectoryPicker;
  const [folder, setFolder] = useState<Folder>();
  const [paused, setPaused] = useState(false);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(!!picker);
  useEffect(() => {
    if (!picker) return;
    let cancelled = false;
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
  }, [picker]);
  // Restoring all workspaces starts a new file so the previous snapshot survives.
  useEffect(() => folder && watchBackups(folder, setMessage), [folder, generation]);
  async function configure(enable: boolean) {
    if (!picker || busy) return;
    setBusy(true);
    try {
      const chosen = enable ? await picker.call(window, { mode: 'readwrite' }) : null;
      await rememberedFolder(chosen);
      setPaused(false);
      setFolder(chosen ?? undefined);
      setMessage('');
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError'))
        setMessage('Could not change the backup folder.');
    } finally { setBusy(false); }
  }
  const warning = paused || message === 'Backup failed. Check storage and choose a folder again.';
  return { supported: !!picker, folder, paused, warning, message, busy, configure };
}
