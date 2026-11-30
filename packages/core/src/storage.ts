/**
 * The persistence seam.
 *
 * Two concerns behind one interface: reading the asset that shipped with the
 * app, and reading or writing the cache that survives a launch.
 *
 * See `contract/runtime-contract.md` sections 7 and 10.
 */

/** Implementations must not throw or reject. Anything unreadable is null. */
export interface LocalazeStorage {
  /**
   * The catalog that shipped with the app, for `language`. Null when there is
   * none: the compiled-in copy is behind it.
   */
  readAsset(language: string): Promise<string | null>;

  /** A catalog written by an earlier run. */
  readCache(language: string): Promise<string | null>;

  /**
   * Persists `body`. False when it could not be written; the update still
   * applies for this session.
   */
  writeCache(language: string, body: string): Promise<boolean>;
}

/**
 * Storage that has nothing and keeps nothing: updates last for the session.
 * The default when an app configures none.
 */
export const noStorage: LocalazeStorage = Object.freeze({
  readAsset: async () => null,
  readCache: async () => null,
  writeCache: async () => false,
});

/**
 * Storage over any string key-value store with async `getItem` and `setItem`:
 * AsyncStorage on React Native, `localStorage` wrapped in promises on the web.
 *
 * `assets` supplies the bundled level, since JavaScript has no portable way to
 * read a file shipped with the app: pass the catalogs `--assets` wrote, for
 * example `{ az: require('./assets/localaze/az.json') }`. An object is
 * serialised; a string is used as is.
 */
export function keyValueStorage(
  store: {
    getItem(key: string): Promise<string | null | undefined>;
    setItem(key: string, value: string): Promise<unknown>;
  },
  options: { namespace?: string; assets?: Readonly<Record<string, unknown>> } = {},
): LocalazeStorage {
  const namespace = options.namespace ?? 'localaze';
  const assets = options.assets;
  return {
    async readAsset(language) {
      if (assets === undefined || !Object.prototype.hasOwnProperty.call(assets, language)) {
        return null;
      }
      const asset = assets[language];
      if (typeof asset === 'string') return asset;
      try {
        return asset == null ? null : JSON.stringify(asset);
      } catch {
        return null;
      }
    },
    async readCache(language) {
      try {
        return (await store.getItem(`${namespace}:catalog:${language}`)) ?? null;
      } catch {
        return null;
      }
    },
    async writeCache(language, body) {
      try {
        await store.setItem(`${namespace}:catalog:${language}`, body);
        return true;
      } catch {
        return false;
      }
    },
  };
}
