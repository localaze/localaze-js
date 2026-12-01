/**
 * Where content comes from, and in what order.
 *
 * See `contract/runtime-contract.md` section 7.
 */
import { parseCatalog, type LocalazeCatalog, type LocalazeMessage } from './catalog';
import { cacheEntry } from './connection';
import type { Diagnostics } from './diagnostics';
import type { LocalazeSignature } from './signature';
import type { LocalazeStorage } from './storage';
import { compareVersions, parseVersion } from './version';

/**
 * Holds the four levels of content for one language and answers lookups from
 * the highest that has the key.
 *
 * **Per key, not per catalog.** A partial or stale catalog degrades key by key,
 * so one missing key does not cost an app every string it has.
 *
 * @internal
 */
export class LocalazeStore {
  private bundled: LocalazeCatalog | undefined;
  private cached: LocalazeCatalog | undefined;
  private applied: LocalazeCatalog | undefined;

  constructor(
    readonly language: string,
    /** Level 4, the floor, shipped inside the generated source. */
    private readonly compiledIn: LocalazeCatalog,
    private readonly signature: LocalazeSignature,
    private readonly diagnostics: Diagnostics,
  ) {}

  /** The version currently rendering. */
  get version(): string {
    return (this.applied ?? this.cached ?? this.bundled ?? this.compiledIn).version;
  }

  /**
   * Reads the bundled asset and any cached catalog. Neither failing is an
   * error. The cached catalog is checked against the signature again, because
   * an app upgrade can leave yesterday's catalog next to code that now promises
   * something else.
   *
   * The cache is read under this configuration's namespace only, so a staging
   * key's catalog never reaches a production build. A cached catalog older than
   * the bundled one is dropped: an app upgrade ships newer text, and
   * yesterday's cache must not win over it.
   */
  async load(storage: LocalazeStorage, cacheNamespace: string): Promise<void> {
    const asset = await this.read(() => storage.readAsset(this.language), 'bundled');
    if (asset != null) {
      const parsed = parseCatalog(asset);
      if (parsed === null) {
        this.diagnostics.report(`The bundled ${this.language} catalog could not be read`);
      } else {
        this.bundled = parsed;
      }
    }

    const entry = cacheEntry(cacheNamespace, this.language);
    const cached = await this.read(() => storage.readCache(entry), 'cached');
    if (cached == null) return;

    const parsed = parseCatalog(cached);
    if (parsed === null) {
      this.diagnostics.report(`Ignoring an unreadable cached ${this.language} catalog`);
      return;
    }
    // Against the bundled catalog, or the compiled-in copy when no asset was
    // readable: either way, what this build shipped with.
    const shipped = (this.bundled ?? this.compiledIn).version;
    const cachedVersion = parseVersion(parsed.version);
    const shippedVersion = parseVersion(shipped);
    if (cachedVersion === null || (shippedVersion !== null && compareVersions(cachedVersion, shippedVersion) < 0)) {
      this.diagnostics.report(
        `Ignoring the cached ${this.language} catalog ${parsed.version}: older than the ${shipped} this build shipped with`,
      );
      return;
    }

    const problems = this.signature.incompatibilities(parsed);
    if (problems.length > 0) {
      this.diagnostics.report(
        `Dropping the cached ${this.language} catalog ${parsed.version}: ${problems.join(', ')}`,
      );
      return;
    }
    this.cached = parsed;
  }

  /** Storage is told not to throw; one supplied by an app might anyway. */
  private async read(read: () => Promise<string | null>, what: string): Promise<string | null> {
    try {
      const value = await read();
      return typeof value === 'string' ? value : null;
    } catch (error) {
      this.diagnostics.report(`Could not read the ${what} ${this.language} catalog`, error);
      return null;
    }
  }

  /** Takes a catalog that has already passed policy and signature. */
  apply(catalog: LocalazeCatalog): void {
    this.applied = catalog;
  }

  /** The message for `key`, from the highest level that has it. */
  lookup(key: string): LocalazeMessage | undefined {
    return (
      this.applied?.messages.get(key) ??
      this.cached?.messages.get(key) ??
      this.bundled?.messages.get(key) ??
      this.compiledIn.messages.get(key)
    );
  }
}
