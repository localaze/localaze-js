/**
 * The default transport, over the platform's `fetch`.
 *
 * `fetch` is the one network API React Native, browsers and Node 18+ share, so
 * a single default serves them all. It lives under `platform/`, the only place
 * the core touches the network, and an app or a test can replace it.
 */
import { failedResponse, type LocalazeTransport } from '../transport';

/** A transport over `fetch`, aborting after `timeout` milliseconds. */
export function fetchTransport(options: { timeout?: number } = {}): LocalazeTransport {
  const timeout = options.timeout ?? 10_000;
  return {
    async get(url, headers) {
      const doFetch = globalThis.fetch;
      if (typeof doFetch !== 'function') {
        return failedResponse(new Error('fetch is not available on this platform'));
      }
      const controller = typeof AbortController === 'function' ? new AbortController() : undefined;
      const timer = setTimeout(() => controller?.abort(), timeout);
      try {
        const response = await doFetch(url, {
          method: 'GET',
          headers: { ...headers },
          signal: controller?.signal,
        });
        const body = response.status === 304 ? null : await response.text();
        return { status: response.status, body, etag: response.headers.get('etag') };
      } catch (error) {
        return failedResponse(error);
      } finally {
        clearTimeout(timer);
      }
    },
  };
}
