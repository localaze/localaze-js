/**
 * The connection rules of contract §6: https only, no cross-origin redirect,
 * a 5 MiB body cap, and a timeout that covers the body. The transport cases run
 * the default transport against real local servers, because what they guard is
 * what the platform's `fetch` does on the wire.
 */
import { createServer, type IncomingHttpHeaders, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';

import { fetchTransport, LocalazeRuntime } from '../src';
import { baseUrlProblem, cacheNamespace, maxBodyBytes } from '../src/connection';
import { sha256Hex } from '../src/sha256';
import { catalogFor, FakeStorage, FakeTransport, fixtureSignature, Reported } from './fakes';

type Handler = (url: string, headers: IncomingHttpHeaders, respond: import('node:http').ServerResponse) => void;

const servers: Server[] = [];

async function serve(handler: Handler): Promise<{ base: string; seen: IncomingHttpHeaders[] }> {
  const seen: IncomingHttpHeaders[] = [];
  const server = createServer((request, response) => {
    seen.push(request.headers);
    handler(request.url ?? '/', request.headers, response);
  });
  servers.push(server);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  return { base: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, seen };
}

afterEach(async () => {
  for (const server of servers.splice(0)) {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  }
});

describe('connection', () => {
  it('fetch.cross-origin-redirect-refused', async () => {
    const elsewhere = await serve((_url, _headers, response) => response.end('{"version":"9.9.9"}'));
    const origin = await serve((_url, _headers, response) => {
      response.writeHead(302, { Location: `${elsewhere.base}/api/v1/read/version` });
      response.end();
    });

    const response = await fetchTransport().get(`${origin.base}/api/v1/read/version`, { 'X-Localaze-Key': 'secret' });
    expect(response.status).toBe(0);
    expect(String(response.error)).toContain('another origin');
    expect(elsewhere.seen, 'the other origin never saw the key, or anything').toEqual([]);

    // And through the runtime: a failure, reported, content kept, no throw.
    const reported = new Reported();
    const runtime = new LocalazeRuntime({
      locale: 'ru',
      config: { apiKey: 'secret', baseUrl: origin.base, onDiagnostic: reported.sink },
      signature: fixtureSignature,
      compiledIn: catalogFor('ru'),
    });
    expect((await runtime.update()).outcome).toBe('failed');
    expect(runtime.render('auth.sign_out')).toBe('Выход');
    expect(elsewhere.seen).toEqual([]);
  });

  it('follows a redirect within the same origin', async () => {
    const server = await serve((url, _headers, response) => {
      if (url === '/old') {
        response.writeHead(307, { Location: '/new' });
        response.end();
      } else {
        response.end('moved here');
      }
    });
    const response = await fetchTransport().get(`${server.base}/old`, {});
    expect(response.status).toBe(200);
    expect(response.body).toBe('moved here');
    expect(server.seen.map((h) => h['x-localaze-key'])).toEqual([undefined, undefined]);
  });

  it('fetch.body-capped', async () => {
    // Streamed without a Content-Length, so only reading can find the size.
    const chunk = 'x'.repeat(64 * 1024);
    const streamed = await serve((_url, _headers, response) => {
      response.writeHead(200, { 'Content-Type': 'application/json' });
      const write = (left: number) => {
        if (left <= 0 || response.destroyed) return response.end();
        response.write(chunk, () => write(left - chunk.length));
      };
      write(maxBodyBytes + 2 * chunk.length);
    });
    const response = await fetchTransport().get(`${streamed.base}/x`, {});
    expect(response.status).toBe(0);
    expect(String(response.error)).toContain(`${maxBodyBytes} bytes`);

    const declared = await serve((_url, _headers, response) => {
      response.writeHead(200, { 'Content-Length': String(maxBodyBytes + 1) });
      response.end();
    });
    expect((await fetchTransport().get(`${declared.base}/x`, {})).status).toBe(0);

    // Through the runtime: kept, nothing written, no throw.
    const storage = new FakeStorage();
    const runtime = new LocalazeRuntime({
      locale: 'ru',
      config: { apiKey: 'k', baseUrl: streamed.base, storage, applyImmediately: true },
      signature: fixtureSignature,
      compiledIn: catalogFor('ru'),
    });
    expect((await runtime.update({ pinnedVersion: '1.0.1' })).outcome).toBe('failed');
    expect(storage.writes).toBe(0);
    expect(runtime.render('auth.sign_out')).toBe('Выход');
  });

  it('accepts a body of exactly the cap', async () => {
    const server = await serve((_url, _headers, response) => response.end('y'.repeat(maxBodyBytes)));
    const response = await fetchTransport().get(`${server.base}/x`, {});
    expect(response.status).toBe(200);
    expect(response.body?.length).toBe(maxBodyBytes);
  });

  it('times out a body that trickles in after prompt headers', async () => {
    const server = await serve((_url, _headers, response) => {
      response.writeHead(200);
      response.write('{');
      // Never finishes.
    });
    const started = Date.now();
    const response = await fetchTransport({ timeout: 200 }).get(`${server.base}/x`, {});
    expect(response.status).toBe(0);
    expect(Date.now() - started).toBeLessThan(2_000);
  });

  it('config.https-required', async () => {
    const transport = new FakeTransport();
    const reported = new Reported();
    const runtime = new LocalazeRuntime({
      locale: 'ru',
      config: { apiKey: 'k', baseUrl: 'http://example.com', transport, onDiagnostic: reported.sink },
      signature: fixtureSignature,
      compiledIn: catalogFor('ru'),
    });
    expect(reported.mentions('http://example.com')).toBe(true);
    const status = await runtime.update();
    expect(status.outcome).toBe('failed');
    expect(status.detail).toContain('http://example.com');
    expect(await runtime.update({ pinnedVersion: '1.0.1' })).toMatchObject({ outcome: 'failed' });
    expect(transport.urls, 'no request at all').toEqual([]);

    for (const local of ['http://localhost:8787', 'http://127.0.0.1', 'http://[::1]', 'http://10.0.2.2:8787', 'HTTP://LOCALHOST']) {
      expect(baseUrlProblem(local), local).toBeNull();
    }
    for (const refused of ['http://example.com', 'http://10.0.2.3', 'ftp://localhost', 'localhost:8787', 'not a url', 'http://localhost.example.com']) {
      expect(baseUrlProblem(refused), refused).not.toBeNull();
    }
    expect(baseUrlProblem('https://localaze.com')).toBeNull();
  });

  it('hashes the cache namespace the same way on every platform', () => {
    expect(sha256Hex('')).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
    expect(sha256Hex('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
    expect(sha256Hex('a'.repeat(1000))).toBe('41edece42d63e8d9bf515a9ba6932e1c20cbc9f5a5d134645adb5db1b9737ea3');
    expect(sha256Hex('Выход 😀')).toBe('7a994cbf060f7b937fc0a1823b5b21890515518e7304ae1bcca79e0639cbf3a0');
    expect(cacheNamespace('https://localaze.com', 'demo-key')).toBe('85935ec9ad72b055');
  });
});
