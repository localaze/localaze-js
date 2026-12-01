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

  /**
   * A catalog written by an earlier run, under the cache entry name `entry`.
   *
   * `entry` is `<namespace>-<language>`: the namespace is a hash of the base URL
   * and the key, so two configurations never share a cache entry
   * (`contract/runtime-contract.md` §7). Store it under exactly that name.
   */
  readCache(entry: string): Promise<string | null>;

  /**
   * Persists `body` under `entry`. False when it could not be written; the
   * update still applies for this session.
   */
  writeCache(entry: string, body: string): Promise<boolean>;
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

/** `<16 hex>-<language>`, capturing the language. */
const LEGACY_ENTRY = /^[0-9a-f]{16}-(.+)$/;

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
    /** Optional. When present, the entry an SDK before 0.2.2 wrote is removed. */
    removeItem?(key: string): Promise<unknown>;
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
    async readCache(entry) {
      try {
        return (await store.getItem(`${namespace}:catalog:${entry}`)) ?? null;
      } catch {
        return null;
      }
    },
    async writeCache(entry, body) {
      try {
        await store.setItem(`${namespace}:catalog:${entry}`, body);
      } catch {
        return false;
      }
      // The un-namespaced entry an earlier SDK wrote is never read again;
      // removing it is cheap here, so it does not linger.
      const legacy = LEGACY_ENTRY.exec(entry)?.[1];
      if (legacy !== undefined && typeof store.removeItem === 'function') {
        try {
          await store.removeItem(`${namespace}:catalog:${legacy}`);
        } catch {
          // Leaving it costs nothing but space: it is never read.
        }
      }
      return true;
    },
  };
}
