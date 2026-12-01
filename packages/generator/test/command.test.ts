/**
 * Conformance group: generator, the checks. generator-contract.md §4: every
 * problem fails generation, every problem is reported, and nothing is written.
 */
import { existsSync, mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { catalogPath, maxBodyBytes, run, type Io } from '../src/cli';
import { literal } from '../src/emitter';
import { lowerCamel } from '../src/plan';
import { fixture, generate } from './helpers';

/** A fetch that serves the fixture release, recording every request. */
function fixtureServer(overrides: Record<string, () => Response> = {}) {
  const requests: { url: string; key: string | null }[] = [];
  const fake = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    const headers = new Headers(init?.headers);
    requests.push({ url, key: headers.get('X-Localaze-Key') });
    for (const [fragment, respond] of Object.entries(overrides)) if (url.includes(fragment)) return respond();
    if (url.includes('/manifest')) return new Response(fixture('manifest.json'));
    const language = /translations\/([^?]+)/.exec(url)?.[1];
    if (language !== undefined) return new Response(fixture(`catalogs/${language}.json`));
    return new Response('{}', { status: 404 });
  }) as typeof fetch;
  return { fetch: fake, requests };
}

async function online(args: string[], options: { env?: Record<string, string>; fetch: typeof fetch }) {
  const dir = mkdtempSync(join(tmpdir(), 'localaze-gen-'));
  let err = '';
  const io: Io = { out: () => {}, err: (t) => (err += t), env: options.env ?? {}, fetch: options.fetch };
  const code = await run(['--out', join(dir, 'out/localaze.g.ts'), '--assets', join(dir, 'out/assets'), ...args], io);
  return { code, err, dir, wrote: existsSync(join(dir, 'out')) };
}

function refused(outcome: { code: number; written: string[] }) {
  expect(outcome.code).toBe(1);
  expect(outcome.written, 'nothing written').toEqual([]);
}

describe('generator checks', () => {
  it('generator.missing-catalog', async () => {
    const outcome = await generate({ catalogs: (c) => delete c.ru });
    refused(outcome);
    expect(outcome.err).toContain('No catalog for language "ru"');
  });

  it('generator.missing-key', async () => {
    const outcome = await generate({ catalogs: (c) => delete c.ru.messages['billing.due'] });
    refused(outcome);
    expect(outcome.err).toContain('billing.due is missing in ru');
  });

  it('generator.allow-gaps', async () => {
    const outcome = await generate({ catalogs: (c) => delete c.ru.messages['billing.due'], args: ['--allow-gaps'] });
    expect(outcome.code).toBe(0);
    expect(outcome.err).toContain('warning: billing.due is missing in ru');
    expect(outcome.written).toContain('localaze.g.ts');
  });

  it('generator.version-mismatch', async () => {
    const outcome = await generate({ catalogs: (c) => (c.ru.version = '1.0.1') });
    refused(outcome);
    expect(outcome.err).toContain('1.0.1');
    expect(outcome.err).toContain('1.0.0');
  });

  it('generator.unsupported-operand', async () => {
    const outcome = await generate({ manifest: (m) => (m.pluralRules.ru.few = 'f == 0') });
    refused(outcome);
    expect(outcome.err).toMatch(/"ru".*uses f\b/);
  });

  it('generator.accessor-collision', async () => {
    const outcome = await generate({
      manifest: (m) => m.keys.push({ key: 'a.b_c', params: [] }, { key: 'a_b.c', params: [] }),
      args: ['--allow-gaps'],
    });
    refused(outcome);
    expect(outcome.err).toContain('"a.b_c" and "a_b.c"');
  });

  it('generator.reserved-member', async () => {
    const outcome = await generate({ manifest: (m) => m.keys.push({ key: 'runtime', params: [] }), args: ['--allow-gaps'] });
    refused(outcome);
    expect(outcome.err).toContain('Key "runtime" would generate "runtime", which is reserved');
  });

  it('generator.all-problems-reported', async () => {
    const outcome = await generate({
      manifest: (m) => {
        m.pluralRules.ru.few = 'f == 0';
        m.keys.push({ key: 'runtime', params: [] });
      },
      catalogs: (c) => (c.az.version = '9.9.9'),
    });
    refused(outcome);
    expect(outcome.err).toContain('uses f');
    expect(outcome.err).toContain('"runtime"');
    expect(outcome.err).toContain('9.9.9');
  });

  it('generator.non-number-selector', async () => {
    const outcome = await generate({
      manifest: (m) => m.keys.find((k: { key: string }) => k.key === 'auth.welcome').selects = true,
      catalogs: (c) => {
        for (const language of ['az', 'ru']) c[language].messages['auth.welcome'].selectors = ['name'];
      },
    });
    refused(outcome);
    expect(outcome.err).toContain('"auth.welcome" selects on $name, a STRING');
  });

  it('generator.unrecognised-rule', async () => {
    const outcome = await generate({ manifest: (m) => (m.pluralRules.az.one = 'n == 1; n') });
    refused(outcome);
    expect(outcome.err).toContain('"az" rule for "one" is not a recognised condition');
  });

  it('refuses a key that gives no identifier, and a bad parameter name', async () => {
    const outcome = await generate({
      manifest: (m) => m.keys.push({ key: '9lives', params: [{ name: 'a b', type: 'STRING' }] }),
      args: ['--allow-gaps'],
    });
    refused(outcome);
    expect(outcome.err).toContain('Key "9lives" gives no valid accessor name');
    expect(outcome.err).toContain('Parameter "a b"');
  });

  it('answers usage errors with 64', async () => {
    expect((await generate({ args: ['--nope'] })).code).toBe(64);
    expect((await generate({ args: ['positional'] })).code).toBe(64);
  });

  it('names accessors the same way on every platform', () => {
    expect(lowerCamel('auth.sign_out')).toBe('authSignOut');
    expect(lowerCamel('user_name')).toBe('userName');
    expect(lowerCamel('a--b..c')).toBe('aBC');
    expect(lowerCamel('Inbox.Unread')).toBe('inboxUnread');
  });

  it('writes string literals that hold exactly their value', () => {
    const tricky = "it's \\ a\nb\r\tc \u0001 \u2028 \u{1F600} ${x} `q` \ud800";
    // eslint-disable-next-line no-eval
    expect((0, eval)(literal(tricky))).toBe(tricky);
    expect(literal(tricky)).not.toMatch(/[\n\r\u2028]/);
  });

  it('generator.bad-language', async () => {
    for (const bad of ['pt_BR', 'EN']) {
      const outcome = await generate({
        manifest: (m) => m.languages.push(bad),
        catalogs: (c) => (c[bad] = JSON.parse(fixture('catalogs/ru.json'))),
      });
      refused(outcome);
      expect(outcome.err).toContain(`Language "${bad}" is not a language tag`);
    }
  });

  it('generator.path-traversal', async () => {
    const outcome = await generate({
      manifest: (m) => m.languages.push('../../package'),
      catalogs: (c) => (c['x'] = JSON.parse(fixture('catalogs/ru.json'))),
    });
    refused(outcome);
    expect(outcome.err).toContain('Language "../../package" is not a language tag');
    expect(readdirSync(outcome.dir).sort(), 'nothing beside the inputs either').toEqual(['in']);
  });

  it('refuses a catalog path outside --assets even past the plan', () => {
    // The plan refuses such a language first; the command's own check holds
    // without it.
    expect(catalogPath('out/assets', '../../package')).toBeNull();
    expect(catalogPath('out/assets', 'a/../../b')).toBeNull();
    expect(catalogPath('out/assets', 'sub/ru')).toBeNull();
    expect(catalogPath('/tmp/x', '/etc/passwd')).toBeNull();
    expect(catalogPath('out/assets', 'pt-BR')).toBe(join(process.cwd(), 'out/assets/pt-BR.json'));
  });

  it('generator.source-language-missing', async () => {
    const outcome = await generate({ manifest: (m) => (m.sourceLanguage = 'en') });
    refused(outcome);
    expect(outcome.err).toContain('The source language "en" is not one of the manifest\'s languages');
  });

  it('generator.http-base-url-refused', async () => {
    const server = fixtureServer();
    const refusedRun = await online(['--key', 'k', '--base-url', 'http://example.com'], server);
    expect(refusedRun.code).toBe(1);
    expect(refusedRun.err).toContain('http://example.com');
    expect(refusedRun.wrote).toBe(false);
    expect(server.requests, 'no request made').toEqual([]);

    const local = await online(['--key', 'k', '--base-url', 'http://localhost:8787'], server);
    expect(local.code).toBe(0);
    expect(server.requests[0]!.url).toContain('http://localhost:8787/api/v1/read/manifest');
  });

  it('generator.key-from-env', async () => {
    const fromEnv = fixtureServer();
    expect((await online([], { env: { LOCALAZE_KEY: 'env-key' }, fetch: fromEnv.fetch })).code).toBe(0);
    expect(fromEnv.requests.length).toBe(3);
    expect(new Set(fromEnv.requests.map((r) => r.key))).toEqual(new Set(['env-key']));

    const both = fixtureServer();
    expect((await online(['--key', 'flag-key'], { env: { LOCALAZE_KEY: 'env-key' }, fetch: both.fetch })).code).toBe(0);
    expect(new Set(both.requests.map((r) => r.key))).toEqual(new Set(['flag-key']));
  });

  it('generator.bidi-escaped', async () => {
    const outcome = await generate({
      catalogs: (c) => {
        c.az.messages['auth.sign_out'].variants['*'] = [{ text: 'Çıxış\u202E\u200Bevil' }];
      },
    });
    expect(outcome.code).toBe(0);
    const source = readFileSync(join(outcome.dir, 'out/localaze.g.ts'), 'utf8');
    expect(source).not.toMatch(/[\u200B-\u200F\u202A-\u202E\u2066-\u2069]/);
    expect(source).toContain('\\u202e\\u200b');
    expect(source).toContain('/** `Çıxışevil` */');
    // The literal still holds the exact value, so the compiled-in copy equals the asset.
    const asset = readFileSync(join(outcome.dir, 'out/assets/az.json'), 'utf8');
    expect(asset).toContain('\u202E\u200B');
    // eslint-disable-next-line no-eval
    expect((0, eval)(literal(asset))).toBe(asset);
  });

  it('does not follow a redirect to another origin, and caps the body', async () => {
    const redirected = fixtureServer({
      '/manifest': () => new Response(null, { status: 302, headers: { Location: 'https://evil.example.com/m' } }),
    });
    const run1 = await online(['--key', 'k'], redirected);
    expect(run1.code).toBe(1);
    expect(run1.err).toContain('another origin');
    expect(redirected.requests.map((r) => r.url).some((u) => u.includes('evil'))).toBe(false);

    const sameOrigin = fixtureServer({
      '/manifest?': () => new Response(null, { status: 307, headers: { Location: '/api/v1/read/manifest-moved' } }),
      '/manifest-moved': () => new Response(fixture('manifest.json')),
    });
    expect((await online(['--key', 'k'], sameOrigin)).code).toBe(0);

    const huge = fixtureServer({ '/manifest': () => new Response('x'.repeat(maxBodyBytes + 1)) });
    const run3 = await online(['--key', 'k'], huge);
    expect(run3.code).toBe(1);
    expect(run3.err).toContain(`more than ${maxBodyBytes} bytes`);
  });
});

