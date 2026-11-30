/**
 * Owns the current locale's translations and tells React when they change.
 *
 * Two things change what an app renders, and both have to reach the tree: the
 * **locale**, which `LZ-55` requires be switchable without a restart, and the
 * **catalog**, when an over-the-air update is applied. Framework-free, so it
 * can be created outside React and tested without it. Nothing here throws.
 */
import type { LocalazeFetchStatus, LocalazeRuntime } from '@localaze/core';

/** What generated code returns from `Localaze.forLocale`. */
export interface LocalazeTranslations {
  readonly runtime: LocalazeRuntime;
}

/** One immutable view of the controller, replaced whenever anything changes. */
export interface LocalazeState<T extends LocalazeTranslations> {
  /**
   * The generated accessors for the current locale. A fresh object after every
   * change, so `memo`, `useMemo` and the React Compiler see the new text.
   */
  readonly translations: T;
  readonly locale: string;
  /** The release currently rendering. */
  readonly version: string;
  readonly lastFetch: LocalazeFetchStatus;
  /** An accepted catalog is waiting for `applyPending`. */
  readonly hasPending: boolean;
}

export interface LocalazeControllerOptions<T extends LocalazeTranslations> {
  /** Usually `(locale) => Localaze.forLocale(locale, config)`. */
  readonly create: (locale: string) => T;
  readonly initialLocale: string;
  /** Usually `Localaze.supportedLocales`. Other locales are ignored. */
  readonly supportedLocales: readonly string[];
}

export class LocalazeController<T extends LocalazeTranslations> {
  readonly supportedLocales: readonly string[];

  private readonly create: (locale: string) => T;
  private readonly listeners = new Set<() => void>();
  private current: T;
  private locale: string;
  private state: LocalazeState<T>;
  private unsubscribe: () => void;
  private loaded: LocalazeRuntime | undefined;

  constructor(options: LocalazeControllerOptions<T>) {
    this.create = options.create;
    this.supportedLocales = options.supportedLocales;
    this.locale = options.initialLocale;
    this.current = this.create(this.locale);
    this.unsubscribe = this.current.runtime.subscribe(this.refresh);
    this.state = this.snapshot();
  }

  /** For `useSyncExternalStore`. Stable between changes. */
  readonly getSnapshot = (): LocalazeState<T> => this.state;

  /** For `useSyncExternalStore`. Returns the function that unsubscribes. */
  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  get runtime(): LocalazeRuntime {
    return this.current.runtime;
  }

  /**
   * Reads the bundled asset and any cached catalog for the current locale.
   * Once per locale; calling it again does nothing.
   */
  async load(): Promise<void> {
    const runtime = this.current.runtime;
    if (this.loaded === runtime) return;
    this.loaded = runtime;
    await runtime.load();
  }

  /**
   * Switches locale without a restart. A locale the project does not carry is
   * ignored. The new locale gets a fresh runtime, so it starts from its own
   * content rather than inheriting the old one's applied catalog.
   */
  async setLocale(locale: string): Promise<void> {
    if (locale === this.locale || !this.supportedLocales.includes(locale)) return;
    this.unsubscribe();
    this.locale = locale;
    this.current = this.create(locale);
    this.unsubscribe = this.current.runtime.subscribe(this.refresh);
    this.refresh();
    await this.load();
  }

  /** Fetches and, per policy, applies a newer catalog. Never rejects. */
  async update(options: { pinnedVersion?: string } = {}): Promise<LocalazeFetchStatus> {
    const status = await this.current.runtime.update(options);
    this.refresh();
    return status;
  }

  /** Applies a catalog held back because `applyImmediately` is off. */
  applyPending(): boolean {
    return this.current.runtime.applyPending();
  }

  /** Stops listening to the runtime. The controller is unusable afterwards. */
  dispose(): void {
    this.unsubscribe();
    this.listeners.clear();
  }

  private snapshot(): LocalazeState<T> {
    const runtime = this.current.runtime;
    return {
      // A new identity over the same accessors: generated members close over
      // the runtime rather than `this`, so they work through the prototype.
      translations: Object.create(this.current) as T,
      locale: this.locale,
      version: runtime.version,
      lastFetch: runtime.lastFetch,
      hasPending: runtime.hasPending,
    };
  }

  private readonly refresh = (): void => {
    this.state = this.snapshot();
    for (const listener of [...this.listeners]) listener();
  };
}
