/**
 * The default transport, over the platform's `fetch`.
 *
 * `fetch` is the one network API React Native, browsers and Node 18+ share, so
 * a single default serves them all. It lives under `platform/`, the only place
 * the core touches the network, and an app or a test can replace it.
 *
 * It holds the connection rules of `contract/runtime-contract.md` §6: a
 * redirect to another origin is not followed, a body over 5 MiB is refused,
 * and the timeout covers the whole request, the body included.
 */
import { maxBodyBytes, originOf } from '../connection';
import { failedResponse, type LocalazeResponse, type LocalazeTransport } from '../transport';

/** Same-origin redirects followed before giving up. */
const MAX_REDIRECTS = 5;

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
      // Cleared only once the body is read, so a body that trickles in is a
      // timeout rather than a hang.
      const timer = setTimeout(() => controller?.abort(), timeout);
      try {
        return await follow(doFetch, url, headers, controller);
      } catch (error) {
        return failedResponse(error);
      } finally {
        clearTimeout(timer);
      }
    },
  };
}

async function follow(
  doFetch: typeof fetch,
  url: string,
  headers: Readonly<Record<string, string>>,
  controller: AbortController | undefined,
): Promise<LocalazeResponse> {
  const origin = originOf(url);
  let current = url;
  for (let hop = 0; ; hop++) {
    // Manual, so the key is never carried to another origin by the platform.
    // Browsers answer a manual redirect with an opaque response we cannot
    // inspect, so there every redirect is refused, which the contract allows.
    const response = await doFetch(current, {
      method: 'GET',
      headers: { ...headers },
      redirect: 'manual',
      signal: controller?.signal,
    });

    if (response.type === 'opaqueredirect') {
      return failedResponse(new Error(`${current} redirected, and the redirect was not followed`));
    }
    // A platform that ignores `redirect: 'manual'` (React Native) follows on its
    // own; refuse the result when it landed on another origin.
    if (response.redirected && originOf(response.url) !== origin) {
      controller?.abort();
      return failedResponse(new Error(`${url} redirected to another origin, ${originOf(response.url)}`));
    }
    if (response.status >= 300 && response.status < 400 && response.status !== 304) {
      const location = response.headers.get('location');
      const next = location === null ? null : resolve(location, current);
      if (next === null || originOf(next) !== origin) {
        controller?.abort();
        return failedResponse(
          new Error(`${current} redirected to ${next === null ? 'nowhere' : originOf(next)}, another origin`),
        );
      }
      if (hop >= MAX_REDIRECTS) {
        controller?.abort();
        return failedResponse(new Error(`${url} redirected more than ${MAX_REDIRECTS} times`));
      }
      await response.body?.cancel().catch(() => undefined);
      current = next;
      continue;
    }

    const etag = response.headers.get('etag');
    if (response.status === 304) return { status: 304, body: null, etag };
    const body = await readCapped(response, controller);
    if (body === null) {
      return failedResponse(new Error(`The response from ${current} is larger than ${maxBodyBytes} bytes`));
    }
    return { status: response.status, body, etag };
  }
}

function resolve(location: string, base: string): string | null {
  try {
    return new URL(location, base).toString();
  } catch {
    return null;
  }
}

/**
 * The body as text, or null when it is larger than the cap. Read as a stream
 * where the platform offers one, so an oversized body is abandoned as soon as
 * it crosses the cap rather than buffered whole.
 */
async function readCapped(response: Response, controller: AbortController | undefined): Promise<string | null> {
  const declared = Number(response.headers.get('content-length'));
  if (Number.isFinite(declared) && declared > maxBodyBytes) {
    controller?.abort();
    return null;
  }

  const stream = response.body;
  if (stream === null || stream === undefined || typeof stream.getReader !== 'function') {
    // React Native has no response streams. The cap still holds, after the fact.
    const text = await response.text();
    return utf8Length(text) > maxBodyBytes ? null : text;
  }

  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBodyBytes) {
      await reader.cancel().catch(() => undefined);
      controller?.abort();
      return null;
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder('utf-8').decode(bytes);
}

/** Bytes `text` takes in UTF-8, without encoding it. */
function utf8Length(text: string): number {
  let length = 0;
  for (let index = 0; index < text.length; index++) {
    const code = text.charCodeAt(index);
    if (code < 0x80) length += 1;
    else if (code < 0x800) length += 2;
    else if (code >= 0xd800 && code <= 0xdbff) {
      length += 4;
      index++;
    } else length += 3;
  }
  return length;
}
