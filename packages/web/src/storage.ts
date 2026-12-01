/**
 * The cache in `localStorage`.
 */
import { keyValueStorage, noStorage, type LocalazeStorage } from '@localaze/core';

/** The part of the Web Storage API this needs. `localStorage` has it. */
export interface WebStorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  /** Optional; `localStorage` has it, and it lets an outdated cache entry be removed. */
  removeItem?(key: string): void;
}

export interface WebStorageOptions {
  /** Prefix for the keys, so two apps on one origin do not share a cache. Default `localaze`. */
  readonly namespace?: string;
  /**
   * The bundled level: the catalogs `localaze-generate --assets` wrote, by
   * language. With Vite or webpack, `{ az: azJson, ru: ruJson }` from
   * `import azJson from './assets/localaze/az.json'`.
   */
  readonly assets?: Readonly<Record<string, unknown>>;
  /** Defaults to `globalThis.localStorage`. `sessionStorage` keeps updates for the tab only. */
  readonly storage?: WebStorageLike;
}

/**
 * Storage over `localStorage`: an applied update survives a reload.
 *
 * Reading `localStorage` throws in some browsers — Safari with storage blocked,
 * a sandboxed iframe, a server render with no `window`. Then this keeps
 * nothing, and the bundled and compiled-in catalogs render, as the contract
 * requires. A full quota makes a write report false; the update still applies
 * for the session.
 */
export function webStorage(options: WebStorageOptions = {}): LocalazeStorage {
  const store = options.storage ?? defaultStorage();
  if (store === null) {
    return options.assets === undefined ? noStorage : keyValueStorage(unavailable, { assets: options.assets });
  }
  return keyValueStorage(
    {
      getItem: async (key) => store.getItem(key),
      setItem: async (key, value) => store.setItem(key, value),
      removeItem: async (key) => store.removeItem?.(key),
    },
    { namespace: options.namespace, assets: options.assets },
  );
}

/** Whether `localStorage` can be read and written here. */
export function hasWebStorage(): boolean {
  return defaultStorage() !== null;
}

function defaultStorage(): WebStorageLike | null {
  try {
    const storage = (globalThis as { localStorage?: WebStorageLike }).localStorage;
    if (storage === undefined || storage === null) return null;
    // Some browsers hand out the object and refuse the first use.
    const probe = '__localaze_probe__';
    storage.setItem(probe, probe);
    storage.removeItem?.(probe);
    return storage;
  } catch {
    return null;
  }
}

/** No cache: nothing to read, and every write reports false. */
const unavailable = {
  getItem: async () => null,
  setItem: async (): Promise<never> => {
    throw new Error('localStorage is unavailable');
  },
};
