/**
 * What generated code sits on.
 *
 * A generated `Localaze` object holds one of these and calls `render` from each
 * typed accessor. The type safety lives in the generated signatures; this
 * supplies the content and the update machinery behind them.
 */
import { emptyCatalog, parseCatalog, partsFor, type LocalazeCatalog } from './catalog';
import { resolveConfig, type LocalazeConfig, type ResolvedConfig } from './config';
import { Diagnostics, idleFetchStatus, type LocalazeFetchStatus } from './diagnostics';
import { fetchTransport } from './platform/fetch-transport';
import { localazeRender, type LocalazeArgs } from './renderer';
import type { LocalazeSignature } from './signature';
import { noStorage, type LocalazeStorage } from './storage';
import { LocalazeStore } from './store';
import { LocalazeUpdater } from './updater';

/**
 * Resolves a number to a CLDR plural category for one locale. Generated at
 * build time from the project's locales, so no CLDR data ships. Null means no
 * category, and the catch-all is used.
 */
export type LocalazePluralResolver = (value: number) => string | null;

export interface LocalazeRuntimeOptions {
  readonly locale: string;
  readonly config: LocalazeConfig;
  readonly signature: LocalazeSignature;
  /** The compiled-in catalog, as the generator embedded it. */
  readonly compiledIn: string;
  readonly pluralResolver?: LocalazePluralResolver;
}

export class LocalazeRuntime {
  readonly locale: string;
  readonly config: ResolvedConfig;
  readonly signature: LocalazeSignature;

  private readonly diagnostics: Diagnostics;
  private readonly pluralResolver: LocalazePluralResolver | undefined;
  private readonly storage: LocalazeStorage;
  private readonly store: LocalazeStore;
  private readonly updater: LocalazeUpdater;
  private readonly listeners = new Set<() => void>();

  private status: LocalazeFetchStatus = idleFetchStatus;
  /** Held back until `applyPending` when `applyImmediately` is off. */
  private pending: LocalazeCatalog | undefined;

  constructor(options: LocalazeRuntimeOptions) {
    this.locale = options.locale;
    this.config = resolveConfig(options.config);
    this.signature = options.signature;
    this.diagnostics = new Diagnostics(this.config.onDiagnostic);
    this.pluralResolver = options.pluralResolver;
    this.storage = this.config.storage ?? noStorage;

    const parsed = parseCatalog(options.compiledIn);
    // A compiled-in copy that will not parse is a generator bug. Failing soft
    // keeps the no-throw rule, and rendering key names is loud enough.
    this.store = new LocalazeStore(this.locale, parsed ?? emptyCatalog, this.signature, this.diagnostics);
    if (parsed === null) {
      this.diagnostics.report(`The compiled-in ${this.locale} catalog could not be read`);
    }
    if (this.config.baseUrlProblem !== null) {
      // Reported once here; every fetch then returns failed without a request.
      this.diagnostics.report(`Localaze is misconfigured: ${this.config.baseUrlProblem}`);
    }
    this.updater = new LocalazeUpdater(
      this.config,
      this.signature,
      this.diagnostics,
      this.config.transport ?? fetchTransport({ timeout: this.config.timeout }),
      this.storage,
    );
  }

  /** What happened on the last fetch, so an app can report it rather than guess. */
  get lastFetch(): LocalazeFetchStatus {
    return this.status;
  }

  /** The version currently rendering. */
  get version(): string {
    return this.store.version;
  }

  /** Whether an accepted catalog is waiting for `applyPending`. */
  get hasPending(): boolean {
    return this.pending !== undefined;
  }

  /**
   * Called whenever what `render` returns may have changed: after `load`, and
   * when a catalog is applied. Returns the function that unsubscribes.
   */
  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  /**
   * Reads the bundled asset and any cached catalog. Optional, since everything
   * renders from the compiled-in copy without it, but an app that skips it gets
   * no cached updates. Never rejects.
   */
  async load(): Promise<void> {
    try {
      await this.store.load(this.storage, this.config.cacheNamespace);
    } catch (error) {
      this.diagnostics.report(`Loading the ${this.locale} catalogs failed`, error);
    }
    this.notify();
  }

  /**
   * Fetches, checks and applies a newer catalog if the policy allows one.
   *
   * Never rejects and never blocks a screen: the app renders from what it has
   * throughout. The status is also kept on `lastFetch`.
   */
  async update(options: { pinnedVersion?: string } = {}): Promise<LocalazeFetchStatus> {
    let catalog: LocalazeCatalog | null;
    let status: LocalazeFetchStatus;
    try {
      [catalog, status] = await this.updater.fetchIfAccepted(
        this.locale,
        this.store.version,
        options.pinnedVersion,
      );
    } catch (error) {
      this.diagnostics.report(`Updating the ${this.locale} catalog failed`, error);
      catalog = null;
      status = { outcome: 'failed', detail: `Updating the ${this.locale} catalog failed` };
    }
    this.status = status;
    if (catalog === null) return status;

    if (this.config.applyImmediately) {
      this.store.apply(catalog);
      this.notify();
    } else {
      // Text changing under a user mid-session is worse than text being one
      // launch out of date. It is cached either way, so next launch has it.
      this.pending = catalog;
    }
    return status;
  }

  /**
   * Applies a catalog held back because `applyImmediately` is off. An app with
   * a natural seam, such as a navigation event or a return from the
   * background, can call this rather than wait for a relaunch.
   */
  applyPending(): boolean {
    const pending = this.pending;
    if (pending === undefined) return false;
    this.store.apply(pending);
    this.pending = undefined;
    this.notify();
    return true;
  }

  /**
   * Renders `key`. Called by generated accessors, which supply typed
   * arguments; the loose map here is an internal boundary.
   *
   * Returns the key itself when it is not found anywhere, and reports it. That
   * is a generator bug, since generation fails on a missing translation.
   */
  render(key: string, options: { args?: LocalazeArgs; selector?: number } = {}): string {
    try {
      const message = this.store.lookup(key);
      if (message === undefined) {
        this.diagnostics.report(`No message for "${key}" in ${this.locale}`);
        return key;
      }
      let category: string | null = null;
      if (message.selectors.length > 0 && typeof options.selector === 'number') {
        category = this.resolveCategory(options.selector);
      }
      const parts = partsFor(message, category);
      if (parts === undefined) {
        this.diagnostics.report(`"${key}" has no variants in ${this.locale}`);
        return key;
      }
      return localazeRender(parts, options.args ?? {}, this.config.dateFormatter);
    } catch (error) {
      this.diagnostics.report(`Rendering "${key}" failed`, error);
      return key;
    }
  }

  private resolveCategory(value: number): string | null {
    try {
      return this.pluralResolver?.(value) ?? null;
    } catch {
      return null;
    }
  }

  private notify(): void {
    for (const listener of [...this.listeners]) {
      try {
        listener();
      } catch (error) {
        this.diagnostics.report('A Localaze change listener threw', error);
      }
    }
  }
}
