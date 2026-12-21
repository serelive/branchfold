import { parseForest, serializeForest, type Forest } from './tree';

export const STORAGE_KEY = 'branchfold.tree.v1';
export const WORKSPACES_KEY = 'branchfold.workspaces.v1';
export type Workspaces = { active: string; spaces: { id: string; name: string }[] };

// The original tree and tool list stay at their existing keys, even after a rename.
export function workspaceKey(key: string, id = 'main') {
  return id === 'main' ? key : `${key}:${id}`;
}

export function loadForest(storage: Pick<Storage, 'getItem'>, id?: string): Forest {
  const raw = storage.getItem(workspaceKey(STORAGE_KEY, id));
  return raw === null ? [] : parseForest(raw);
}
export function saveForest(storage: Pick<Storage, 'setItem'>, forest: Forest, id?: string): void {
  storage.setItem(workspaceKey(STORAGE_KEY, id), serializeForest(forest));
  if (typeof window !== 'undefined' && storage === window.localStorage) notifySaved();
}

export function notifySaved() {
  window.dispatchEvent(new Event('branchfold-saved'));
}

export const nameKey = (name: string) => name.trim().normalize().toLowerCase();

export function loadWorkspaces(storage: Pick<Storage, 'getItem'>): Workspaces {
  const raw = storage.getItem(WORKSPACES_KEY);
  if (raw === null) return { active: 'main', spaces: [{ id: 'main', name: 'Main' }] };
  return validateWorkspaces(JSON.parse(raw));
}

export function validateWorkspaces(index: Workspaces): Workspaces {
  const ids = new Set<string>();
  const names = new Set<string>();
  if (!Array.isArray(index?.spaces)) throw new Error('Invalid workspace list.');
  for (const space of index.spaces) {
    if (typeof space?.id !== 'string' || !space.id || ids.has(space.id) ||
        typeof space.name !== 'string' || !space.name.trim() || names.has(nameKey(space.name))) {
      throw new Error('Invalid workspace entry.');
    }
    ids.add(space.id);
    names.add(nameKey(space.name));
  }
  if (!ids.has(index.active)) throw new Error('Unknown workspace.');
  return index;
}

// Roll back earlier writes on failure, without overwriting newer edits from another tab.
export function applyWrites(writes: { key: string; original: string | null; value: string | null }[]) {
  const written = [];
  try {
    for (const write of writes) {
      if (write.original === write.value) continue;
      if (localStorage.getItem(write.key) !== write.original) throw new Error('Workspace changed.');
      if (write.value === null) localStorage.removeItem(write.key);
      else localStorage.setItem(write.key, write.value);
      written.push(write);
    }
    if (written.length) notifySaved();
  } catch (error) {
    for (const { key, original, value } of written.reverse()) {
      if (localStorage.getItem(key) !== value) continue;
      if (original === null) localStorage.removeItem(key);
      else localStorage.setItem(key, original);
    }
    throw error;
  }
}
