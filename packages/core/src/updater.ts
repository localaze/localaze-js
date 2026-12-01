/**
 * Fetching, checking and applying catalogs.
 *
 * Nothing here throws. Every failure leaves the app on the catalog it already
 * had, because a translation outage must never become a crash.
 *
 * See `contract/runtime-contract.md` sections 5, 6 and 8.
 */
import { parseCatalog, type LocalazeCatalog } from './catalog';
import type { ResolvedConfig } from './config';
import { cacheEntry } from './connection';
import type { Diagnostics, LocalazeFetchStatus } from './diagnostics';
import type { LocalazeSignature } from './signature';
import type { LocalazeStorage } from './storage';
import type { LocalazeResponse, LocalazeTransport } from './transport';
import { versionAccepts } from './version';

type FetchResult = readonly [LocalazeCatalog | null, LocalazeFetchStatus];

/** @internal */
export class LocalazeUpdater {
  /**
   * Held per language, so an unchanged catalog costs a round trip and nothing
   * else. The server's ETag is version-scoped.
   */
  private readonly etags = new Map<string, string>();

  constructor(
    private readonly config: ResolvedConfig,
    private readonly signature: LocalazeSignature,
    private readonly diagnostics: Diagnostics,
    private readonly transport: LocalazeTransport,
    private readonly storage: LocalazeStorage,
  ) {}

  /** What the key currently serves, or null if it cannot be read. */
  async currentVersion(): Promise<string | null> {
    const path = '/api/v1/read/version';
    if (this.config.baseUrlProblem !== null) {
      this.diagnostics.report(`${path} not requested: ${this.config.baseUrlProblem}`);
      return null;
    }
    const response = await this.get(path);
    if (response === null) return null;

    if (response.status !== 200) {
      // A 401 is a wrong key, and must be distinguishable from a quiet network.
      this.diagnostics.report(`${path} returned ${response.status}`);
      return null;
    }
    const version = stringField(response.body ?? '', 'version');
    if (version === null) this.diagnostics.report(`${path} carried no version`);
    return version;
  }

  /**
   * Downloads `language` if the server has something this build accepts.
   *
   * The order is policy, version, download, signature, persist. The signature
   * is checked before anything is written, so a refused catalog leaves no
   * trace.
   */
  async fetchIfAccepted(language: string, held: string, pinnedVersion?: string): Promise<FetchResult> {
    const policy = this.config.policy;
    if (!policy.fetches) {
      return [null, { outcome: 'refusedByPolicy', detail: 'policy none makes no request' }];
    }
    // A configuration error, not an exception: no request is made at all.
    if (this.config.baseUrlProblem !== null) {
      return [null, this.failed(`No request made: ${this.config.baseUrlProblem}`)];
    }

    const available = pinnedVersion ?? (await this.currentVersion());
    if (available === null) return [null, this.failed('The published version could not be read')];

    // Nothing new is not a refusal: the server and the app already agree.
    if (available === held) {
      return [null, { outcome: 'upToDate', detail: `already on ${held}`, version: held }];
    }

    if (!versionAccepts(held, available, policy)) {
      const detail = `Version ${available} refused by policy ${policy.name}, staying on ${held}`;
      this.diagnostics.report(detail);
      return [null, { outcome: 'refusedByPolicy', detail, version: available }];
    }

    // Always pinned to the version the policy just accepted, so what arrives is
    // what was judged rather than whatever the endpoint serves a moment later.
    const path =
      `/api/v1/read/translations/${encodeURIComponent(language)}?format=resolved` +
      `&version=${encodeURIComponent(available)}`;

    const response = await this.get(path, this.etags.get(language));
    if (response === null) return [null, this.failed(`The ${language} catalog could not be fetched`)];

    if (response.status === 304) {
      return [null, { outcome: 'upToDate', detail: 'not modified', version: held }];
    }
    if (response.status !== 200) {
      return [null, this.failed(`${path} returned ${response.status}`)];
    }

    const body = response.body ?? '';
    const catalog = parseCatalog(body);
    if (catalog === null || catalog.messages.size === 0) {
      return [null, this.failed(`The ${language} catalog had no readable messages`)];
    }
    if (!hasVersion(body, available)) {
      return [
        null,
        this.failed(
          `The ${language} catalog is version ${stringField(body, 'version') ?? '(none)'}, ` +
            `but ${available} was the version accepted; not applied`,
        ),
      ];
    }

    // LZ-62 guarantees a minor or patch is signature-compatible, so a failure
    // here is a platform bug, reported as its own outcome.
    const problems = this.signature.incompatibilities(catalog);
    if (problems.length > 0) {
      const detail = `Catalog ${catalog.version} is not compatible: ${problems.join(', ')}`;
      this.diagnostics.report(detail);
      return [null, { outcome: 'refusedBySignature', detail, version: catalog.version }];
    }

    if (typeof response.etag === 'string' && response.etag !== '') {
      this.etags.set(language, response.etag);
    }
    const persisted = await this.persist(language, body);
    return [
      catalog,
      persisted
        ? { outcome: 'applied', version: catalog.version }
        : {
            outcome: 'applied',
            version: catalog.version,
            detail: 'applied for this session only, not cached',
          },
    ];
  }

  private failed(detail: string): LocalazeFetchStatus {
    this.diagnostics.report(detail);
    return { outcome: 'failed', detail };
  }

  private async persist(language: string, body: string): Promise<boolean> {
    try {
      const entry = cacheEntry(this.config.cacheNamespace, language);
      const written = (await this.storage.writeCache(entry, body)) === true;
      if (!written) {
        this.diagnostics.report(
          `Could not cache the ${language} catalog; it applies for this session only`,
        );
      }
      return written;
    } catch (error) {
      this.diagnostics.report(`Could not cache the ${language} catalog`, error);
      return false;
    }
  }

  private async get(path: string, etag?: string): Promise<LocalazeResponse | null> {
    const headers: Record<string, string> = {
      'X-Localaze-Key': this.config.apiKey,
      Accept: 'application/json',
    };
    if (etag !== undefined) headers['If-None-Match'] = etag;

    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      // Enforced here as well as in the default transport, so an app's own
      // transport cannot hang an update past the configured timeout.
      const timedOut = new Promise<'timeout'>((resolve) => {
        timer = setTimeout(() => resolve('timeout'), this.config.timeout);
      });
      const response = await Promise.race([
        this.transport.get(`${this.config.baseUrl}${path}`, headers),
        timedOut,
      ]);
      if (response === 'timeout') {
        this.diagnostics.report(`${path} timed out after ${this.config.timeout} ms`);
        return null;
      }
      if (response === null || typeof response !== 'object' || typeof response.status !== 'number') {
        this.diagnostics.report(`${path} returned no response`);
        return null;
      }
      if (response.status === 0 || (response.error !== undefined && response.error !== null)) {
        this.diagnostics.report(`${path} failed`, response.error);
        return null;
      }
      if (response.status === 200 && typeof response.body !== 'string') {
        this.diagnostics.report(`${path} returned 200 with no body`);
        return null;
      }
      return response;
    } catch (error) {
      // A transport is not supposed to throw. One supplied by an app might.
      this.diagnostics.report(`${path} threw`, error);
      return null;
    } finally {
      clearTimeout(timer);
    }
  }
}

/** Whether the body's own `version` field is exactly `version`. */
function hasVersion(body: string, version: string): boolean {
  return stringField(body, 'version') === version;
}

/** One top-level string field, or null for anything unreadable. */
function stringField(body: string, field: string): string | null {
  try {
    const decoded: unknown = JSON.parse(body);
    if (decoded !== null && typeof decoded === 'object' && !Array.isArray(decoded)) {
      const value = (decoded as Record<string, unknown>)[field];
      if (typeof value === 'string') return value;
    }
  } catch {
    // Malformed JSON is a null, not an exception.
  }
  return null;
}
