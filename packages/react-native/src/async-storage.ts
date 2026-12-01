/**
 * The React Native cache, over AsyncStorage.
 *
 * AsyncStorage is an optional peer dependency: it is required lazily, so an app
 * without it still builds and runs, with updates lasting for the session as the
 * contract specifies for an app with no cache.
 */
import { keyValueStorage, noStorage, type LocalazeStorage } from '@localaze/core';

interface KeyValue {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<unknown>;
  removeItem?(key: string): Promise<unknown>;
}

interface AsyncStorageModule {
  default?: KeyValue;
  createAsyncStorage?: (databaseName: string) => KeyValue;
}

declare const require: (id: string) => unknown;

/** @internal Replaced in tests. */
export const loader = {
  load(): AsyncStorageModule | null {
    try {
      // A literal require inside try/catch is how Metro marks an optional
      // dependency: a missing package becomes a caught error, not a red screen.
      return require('@react-native-async-storage/async-storage') as AsyncStorageModule;
    } catch {
      return null;
    }
  },
};

export interface AsyncStorageOptions {
  /**
   * Keeps Localaze's entries apart from the app's. Default `localaze`. With
   * AsyncStorage 3 this names a separate database; with 1 and 2 it prefixes
   * the keys.
   */
  readonly namespace?: string;
  /**
   * The bundled level. JavaScript cannot read a file shipped with the app, so
   * pass the catalogs `--assets` wrote:
   * `{ az: require('./assets/localaze/az.json') }`. Optional: without it the
   * compiled-in copy is the floor, as the contract intends.
   */
  readonly assets?: Readonly<Record<string, unknown>>;
}

/**
 * Storage over AsyncStorage, or storage that keeps nothing when AsyncStorage is
 * not installed.
 */
export function asyncStorage(options: AsyncStorageOptions = {}): LocalazeStorage {
  const namespace = options.namespace ?? 'localaze';
  const module = loader.load();
  let store: KeyValue | undefined;
  try {
    store =
      typeof module?.createAsyncStorage === 'function'
        ? module.createAsyncStorage(namespace)
        : module?.default;
  } catch {
    store = module?.default;
  }
  if (store === undefined || typeof store.getItem !== 'function') {
    return options.assets === undefined
      ? noStorage
      : { ...keyValueStorage(nothingStored, { assets: options.assets }), writeCache: noStorage.writeCache };
  }
  return keyValueStorage(store, { namespace, assets: options.assets });
}

/** Whether AsyncStorage is installed, so an app can say why nothing persists. */
export function hasAsyncStorage(): boolean {
  return loader.load() !== null;
}

const nothingStored: KeyValue = {
  getItem: async () => null,
  setItem: async () => false,
};
