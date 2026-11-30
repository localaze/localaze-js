/** Conformance group: failure. Contract section 8. */
import { describe, expect, it, vi } from 'vitest';

import { LocalazeRuntime, LocalazeUpdatePolicy } from '../src';
import { catalogFor, FakeStorage, FakeTransport, fixture, fixtureSignature, ok, offering, Reported, runtimeFor, versionBody } from './fakes';

const catalogBehind = (body: string) =>
  new FakeTransport({ '/api/v1/read/version': ok(versionBody('1.0.1')), '/api/v1/read/translations/': ok(body) });

describe('failure', () => {
  it('failure.network-unreachable', async () => {
    const reported = new Reported();
    const transport = new FakeTransport();
    transport.throwOnGet = new Error('ENETUNREACH');
    const runtime = runtimeFor('ru', { config: { transport, onDiagnostic: reported.sink } });
    expect((await runtime.update()).outcome).toBe('failed');
    expect(runtime.render('auth.sign_out')).toBe('Выход');
    expect(reported.mentions('threw')).toBe(true);
  });

  it('failure.timeout', async () => {
    vi.useFakeTimers();
    try {
      const reported = new Reported();
      const transport = new FakeTransport();
      transport.hang = true;
      const runtime = runtimeFor('ru', { config: { transport, timeout: 50, onDiagnostic: reported.sink } });
      const pending = runtime.update();
      await vi.advanceTimersByTimeAsync(60);
      expect((await pending).outcome).toBe('failed');
      expect(reported.mentions('timed out after 50 ms')).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it('failure.non-200', async () => {
    for (const status of [401, 403, 404, 500]) {
      const reported = new Reported();
      const transport = new FakeTransport({
        '/api/v1/read/version': ok(versionBody('1.0.1')),
        '/api/v1/read/translations/': { status, body: '{}' },
      });
      const runtime = runtimeFor('ru', { config: { transport, onDiagnostic: reported.sink } });
      expect((await runtime.update()).outcome).toBe('failed');
      expect(reported.mentions(String(status))).toBe(true);
    }
  });

  it('failure.malformed-json', async () => {
    const runtime = runtimeFor('ru', { config: { transport: catalogBehind(fixture('updates/malformed-syntax-ru.txt')), applyImmediately: true } });
    expect((await runtime.update()).outcome).toBe('failed');
    expect(runtime.render('auth.sign_out')).toBe('Выход');
  });

  it('failure.missing-messages', async () => {
    const runtime = runtimeFor('ru', { config: { transport: catalogBehind(fixture('updates/malformed-shape-ru.json')), applyImmediately: true } });
    expect((await runtime.update()).outcome).toBe('failed');
    expect(runtime.render('auth.sign_out')).toBe('Выход');
  });

  it('failure.corrupt-cache-ignored', async () => {
    const reported = new Reported();
    const runtime = runtimeFor('ru', {
      compiledIn: catalogFor('ru'),
      config: { storage: new FakeStorage(null, catalogFor('ru').slice(0, 120)), onDiagnostic: reported.sink },
    });
    await runtime.load();
    expect(runtime.render('auth.sign_out')).toBe('Выход');
    expect(reported.mentions('unreadable cached')).toBe(true);
  });

  it('failure.missing-asset', async () => {
    const storage = new FakeStorage();
    storage.throwOnRead = new Error('ENOENT');
    const reported = new Reported();
    const runtime = runtimeFor('ru', { config: { storage, onDiagnostic: reported.sink } });
    await runtime.load();
    expect(runtime.render('auth.sign_out')).toBe('Выход');
    expect(reported.mentions('Could not read the bundled ru catalog')).toBe(true);
  });

  it('failure.unwritable-cache', async () => {
    const storage = new FakeStorage(null, null, false);
    const runtime = runtimeFor('ru', {
      config: { storage, transport: offering('1.0.1', fixture('updates/patch-1.0.1-ru.json')), applyImmediately: true },
    });
    const status = await runtime.update();
    expect(status.outcome).toBe('applied');
    expect(status.detail).toContain('not cached');
    expect(runtime.render('auth.sign_out')).toBe('Выйти');
  });

  it('failure.throwing-diagnostic-caught', async () => {
    const transport = new FakeTransport();
    transport.throwOnGet = new Error('down');
    const runtime = runtimeFor('ru', {
      config: {
        transport,
        onDiagnostic: () => {
          throw new Error('broken diagnostic');
        },
      },
    });
    await expect(runtime.update()).resolves.toMatchObject({ outcome: 'failed' });
    expect(runtime.render('missing.key')).toBe('missing.key');
  });

  it('failure.no-public-api-throws', async () => {
    const hostile = {
      get: () => {
        throw new Error('sync throw');
      },
    };
    const storage = {
      readAsset: () => Promise.reject(new Error('a')),
      readCache: () => {
        throw new Error('b');
      },
      writeCache: () => Promise.reject(new Error('c')),
    };
    const configs = [
      { transport: hostile, storage },
      { transport: { get: async () => null as never }, storage },
      { transport: { get: async () => ({ status: 200 }) }, storage },
      { transport: offering('1.0.1', fixture('updates/patch-1.0.1-ru.json')), storage },
      { transport: offering('1.0.1', fixture('updates/patch-1.0.1-ru.json')), policy: LocalazeUpdatePolicy.range({ from: 'x', to: 'y' }) },
    ];
    for (const config of configs) {
      const runtime = runtimeFor('ru', { config });
      await expect(runtime.load()).resolves.toBeUndefined();
      await expect(runtime.update()).resolves.toBeDefined();
      await expect(runtime.update({ pinnedVersion: 'nonsense' })).resolves.toBeDefined();
      expect(() => runtime.applyPending()).not.toThrow();
      expect(() => runtime.render('auth.welcome', { args: { name: Symbol('x') }, selector: Number.NaN })).not.toThrow();
      expect(() => runtime.render('inbox.unread', { selector: Infinity })).not.toThrow();
      expect(() => runtime.version).not.toThrow();
    }
    const broken = new LocalazeRuntime({
      locale: 'ru',
      config: { apiKey: 'k', transport: hostile, dateFormatter: () => { throw new Error('fmt'); } },
      signature: fixtureSignature,
      compiledIn: 'not json',
      pluralResolver: () => {
        throw new Error('plural');
      },
    });
    expect(broken.render('auth.sign_out')).toBe('auth.sign_out');
    const listener = broken.subscribe(() => {
      throw new Error('listener');
    });
    await expect(broken.load()).resolves.toBeUndefined();
    listener();
  });

  it('failure.last-status-readable', async () => {
    const runtime = runtimeFor('ru', { config: { transport: offering('1.0.1', fixture('updates/patch-1.0.1-ru.json')) } });
    expect(runtime.lastFetch.outcome).toBe('none');
    const status = await runtime.update();
    expect(runtime.lastFetch).toBe(status);
    expect(runtime.lastFetch.outcome).toBe('applied');
  });
});
