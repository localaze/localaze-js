/**
 * Which base URLs the SDK will talk to, and the cache namespace a
 * configuration owns.
 *
 * See `contract/runtime-contract.md` §6 (the connection) and §7 (the cache
 * namespace). The generator applies the same base-URL rule.
 */
import { sha256Hex } from './sha256';

/**
 * Hosts that never leave the machine, so `http` to them sends the key nowhere.
 * `10.0.2.2` is how the Android emulator reaches its host.
 */
const LOCAL_HOSTS: ReadonlySet<string> = new Set(['localhost', '127.0.0.1', '[::1]', '::1', '10.0.2.2']);

/** The largest response body the SDK reads: 5 MiB. */
export const maxBodyBytes = 5 * 1024 * 1024;

/**
 * Why `baseUrl` is refused, or null when it may be used.
 *
 * It must be `https`, except `http` to a local host. The key travels in a
 * header on every request, so a cleartext URL hands it to anyone on the path.
 */
export function baseUrlProblem(baseUrl: string): string | null {
  let url: URL;
  try {
    url = new URL(baseUrl);
  } catch {
    return `baseUrl "${baseUrl}" is not a URL`;
  }
  if (url.hostname === '') return `baseUrl "${baseUrl}" has no host`;
  if (url.protocol === 'https:') return null;
  if (url.protocol === 'http:' && LOCAL_HOSTS.has(url.hostname.toLowerCase())) return null;
  return `baseUrl "${baseUrl}" must use https (http is allowed only to localhost, 127.0.0.1, ::1 and 10.0.2.2)`;
}

/** Scheme, host and port, for comparing a redirect with the request. */
export function originOf(url: string): string | null {
  try {
    return new URL(url).origin;
  } catch {
    return null;
  }
}

/**
 * The first 16 lowercase hex characters of SHA-256(`baseUrl + "\n" + apiKey`).
 * A hash, so the key never appears in a storage key, and spelled the same on
 * every platform. `baseUrl` arrives with trailing slashes already removed.
 */
export function cacheNamespace(baseUrl: string, apiKey: string): string {
  return sha256Hex(`${baseUrl}\n${apiKey}`).slice(0, 16);
}

/** The cache entry name for `language` under `namespace`. */
export function cacheEntry(namespace: string, language: string): string {
  return `${namespace}-${language}`;
}
