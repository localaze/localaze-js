/**
 * Fakes for transport and storage, and the fixture project wired the way
 * generated code wires it. Every failure row in contract section 8 is reachable
 * with a fake and unreachable without one.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import {
  LocalazeRuntime,
  LocalazeSignature,
  type LocalazeConfig,
  type LocalazeResponse,
  type LocalazeStorage,
  type LocalazeTransport,
} from '../src';

const contract = resolve(__dirname, '../../../contract');

/** A file from `contract/fixtures`, the one fixture all SDKs share. */
export function fixture(path: string): string {
  return readFileSync(resolve(contract, 'fixtures', path), 'utf8');
}

export function contractFile(path: string): string {
  return readFileSync(resolve(contract, path), 'utf8');
}

export class FakeTransport implements LocalazeTransport {
  readonly urls: string[] = [];
  readonly headers: Record<string, string>[] = [];
  throwOnGet: unknown = undefined;
  /** Never answers, to exercise the timeout. */
  hang = false;

  /** Path fragment to response, matched by `includes`. */
  constructor(readonly responses: Record<string, LocalazeResponse> = {}) {}

  async get(url: string, headers: Readonly<Record<string, string>>): Promise<LocalazeResponse> {
    this.urls.push(url);
    this.headers.push({ ...headers });
    if (this.throwOnGet !== undefined) throw this.throwOnGet;
    if (this.hang) return new Promise(() => {});
    for (const [fragment, response] of Object.entries(this.responses)) {
      if (url.includes(fragment)) return response;
    }
    return { status: 404 };
  }

  headerValue(name: string): string | undefined {
    return this.headers.find((h) => name in h)?.[name];
  }
}

export class FakeStorage implements LocalazeStorage {
  writes = 0;
  throwOnRead: unknown = undefined;

  constructor(
    public asset: string | null = null,
    public cache: string | null = null,
    public writable = true,
  ) {}

  async readAsset(): Promise<string | null> {
    if (this.throwOnRead !== undefined) throw this.throwOnRead;
    return this.asset;
  }

  async readCache(): Promise<string | null> {
    if (this.throwOnRead !== undefined) throw this.throwOnRead;
    return this.cache;
  }

  async writeCache(_language: string, body: string): Promise<boolean> {
    if (!this.writable) return false;
    this.writes++;
    this.cache = body;
    return true;
  }
}

/** Collects diagnostics so a test can assert something was reported. */
export class Reported {
  readonly messages: string[] = [];
  readonly errors: unknown[] = [];
  readonly sink = (message: string, error?: unknown) => {
    this.messages.push(message);
    this.errors.push(error);
  };
  mentions(fragment: string): boolean {
    return this.messages.some((message) => message.includes(fragment));
  }
}

/** Compiled CLDR rules for Russian, as the server publishes them. */
export function russianPlural(value: number): string | null {
  const n = Math.abs(value);
  const i = Math.floor(n);
  const v = n === i ? 0 : 1;
  if (v === 0 && i % 10 === 1 && !(i % 100 === 11)) return 'one';
  if (v === 0 && i % 10 >= 2 && i % 10 <= 4 && !(i % 100 >= 12 && i % 100 <= 14)) return 'few';
  if (v === 0 && (i % 10 === 0 || (i % 10 >= 5 && i % 10 <= 9) || (i % 100 >= 11 && i % 100 <= 14))) {
    return 'many';
  }
  return null;
}

export const azerbaijaniPlural = (value: number): string | null => (value === 1 ? 'one' : null);

export const fixtureSignature = LocalazeSignature.of([
  ['auth.sign_out', []],
  ['auth.welcome', [['name', 'STRING']]],
  ['billing.due', [['when', 'DATETIME']]],
  ['inbox.unread', [['count', 'NUMBER']]],
]);

export const catalogFor = (locale: string) => fixture(`catalogs/${locale}.json`);

export function runtimeFor(
  locale: string,
  options: { config?: Partial<LocalazeConfig>; compiledIn?: string } = {},
): LocalazeRuntime {
  return new LocalazeRuntime({
    locale,
    config: { apiKey: 'test-key', transport: new FakeTransport(), ...options.config },
    signature: fixtureSignature,
    compiledIn: options.compiledIn ?? catalogFor(locale),
    pluralResolver: locale === 'ru' ? russianPlural : azerbaijaniPlural,
  });
}

export const ok = (body: string, etag?: string): LocalazeResponse => ({ status: 200, body, etag: etag ?? null });

/** The `/version` body. It carries no `messages`. */
export const versionBody = (version: string) =>
  JSON.stringify({
    environment: 'production',
    version,
    bump: 'PATCH',
    note: null,
    publishedAt: '2026-08-01T00:00:00Z',
    keyCount: 4,
    available: ['1.0.0', version],
  });

/** A transport offering `version` with `catalog` behind it. */
export function offering(version: string, catalog: string, etag?: string): FakeTransport {
  return new FakeTransport({
    '/api/v1/read/version': ok(versionBody(version)),
    '/api/v1/read/translations/': ok(catalog, etag),
  });
}

/** A catalog fixture with `version` swapped in, for policy cases. */
export const withVersion = (catalog: string, version: string) =>
  catalog.replace(/"version": *"[^"]*"/, `"version": "${version}"`);
