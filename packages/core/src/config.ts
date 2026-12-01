/**
 * How an app configures the SDK.
 *
 * See `contract/runtime-contract.md` section 9. Every option has a working
 * default except the key.
 */
import { baseUrlProblem, cacheNamespace } from './connection';
import type { LocalazeDiagnostic } from './diagnostics';
import { localazeIsoUtc, type LocalazeDateFormatter } from './renderer';
import type { LocalazeStorage } from './storage';
import type { LocalazeTransport } from './transport';
import { LocalazeUpdatePolicy } from './version';

export interface LocalazeConfig {
  /** The integration key. Carries the project and the environment. */
  readonly apiKey: string;
  /**
   * Default `https://localaze.com`. A self-hosted installation sets its own.
   * Must be `https`, except `http` to localhost, 127.0.0.1, ::1 or 10.0.2.2;
   * any other is reported and no request is made.
   */
  readonly baseUrl?: string;
  /** Default `LocalazeUpdatePolicy.minorAndPatch`. */
  readonly policy?: LocalazeUpdatePolicy;
  /** Milliseconds a request may take. Default 10 000. */
  readonly timeout?: number;
  /**
   * Default false: a catalog accepted mid-session takes effect on next launch,
   * or when the app calls `applyPending`. Text changing under a user
   * mid-session is worse than text being a launch out of date.
   */
  readonly applyImmediately?: boolean;
  /** How a `DATETIME` parameter becomes text. Default ISO-8601 UTC. */
  readonly dateFormatter?: LocalazeDateFormatter;
  /** Told about every failure the SDK swallows. Default nothing. */
  readonly onDiagnostic?: LocalazeDiagnostic;
  /** Default: over `fetch`. */
  readonly transport?: LocalazeTransport;
  /**
   * Where the bundled asset is read and the cache kept. Default none, so
   * updates last for the session. `@localaze/react-native` defaults it to
   * AsyncStorage.
   */
  readonly storage?: LocalazeStorage;
}

export const defaultBaseUrl = 'https://localaze.com';
export const defaultTimeout = 10_000;

/** A config with every default filled in. @internal */
export interface ResolvedConfig {
  readonly apiKey: string;
  readonly baseUrl: string;
  readonly policy: LocalazeUpdatePolicy;
  readonly timeout: number;
  readonly applyImmediately: boolean;
  readonly dateFormatter: LocalazeDateFormatter;
  readonly onDiagnostic: LocalazeDiagnostic | undefined;
  readonly transport: LocalazeTransport | undefined;
  readonly storage: LocalazeStorage | undefined;
  /** Why `baseUrl` is refused, or null. A refused one makes no request. */
  readonly baseUrlProblem: string | null;
  /** The prefix of every cache entry this configuration owns. */
  readonly cacheNamespace: string;
}

/** @internal */
export function resolveConfig(config: LocalazeConfig): ResolvedConfig {
  const baseUrl = (config.baseUrl ?? defaultBaseUrl).replace(/\/+$/, '');
  const timeout =
    typeof config.timeout === 'number' && config.timeout > 0 ? config.timeout : defaultTimeout;
  return {
    apiKey: config.apiKey,
    baseUrl,
    policy: config.policy ?? LocalazeUpdatePolicy.minorAndPatch,
    timeout,
    applyImmediately: config.applyImmediately ?? false,
    dateFormatter: config.dateFormatter ?? localazeIsoUtc,
    onDiagnostic: config.onDiagnostic,
    transport: config.transport,
    storage: config.storage,
    baseUrlProblem: baseUrlProblem(baseUrl),
    cacheNamespace: cacheNamespace(baseUrl, config.apiKey),
  };
}
