/** Conformance group: resolution. Contract section 7. */
import { describe, expect, it } from 'vitest';

import { keyValueStorage } from '../src';
import { catalogFor, FakeStorage, FakeTransport, fixture, offering, Reported, runtimeFor } from './fakes';

/** The ru fixture with auth.sign_out reading `text`, at `version`. */
function signOutAs(text: string, version = '1.0.0'): string {
  const catalog = JSON.parse(catalogFor('ru'));
  catalog.version = version;
  catalog.messages['auth.sign_out'].variants = { '*': [{ text }] };
  return JSON.stringify(catalog);
}

describe('resolution', () => {
  it('resolution.applied-over-cached-over-bundled', async () => {
    const storage = new FakeStorage(signOutAs('bundled'), signOutAs('cached', '1.0.1'));
    const runtime = runtimeFor('ru', {
      compiledIn: signOutAs('compiled-in'),
      config: { storage, transport: offering('1.0.2', signOutAs('applied', '1.0.2')), applyImmediately: true },
    });
    expect(runtime.render('auth.sign_out')).toBe('compiled-in');
    await runtime.load();
    expect(runtime.render('auth.sign_out')).toBe('cached');
    await runtime.update();
    expect(runtime.render('auth.sign_out')).toBe('applied');

    const bundledOnly = runtimeFor('ru', { compiledIn: signOutAs('compiled-in'), config: { storage: new FakeStorage(signOutAs('bundled')) } });
    await bundledOnly.load();
    expect(bundledOnly.render('auth.sign_out')).toBe('bundled');
  });

  it('resolution.per-key-fallback', async () => {
    const runtime = runtimeFor('ru', {
      compiledIn: signOutAs('compiled-in'),
      config: { storage: new FakeStorage(fixture('bundled/partial-ru.json')) },
    });
    await runtime.load();
    expect(runtime.render('billing.due', { args: { when: new Date('2026-03-01T00:00:00Z') } })).toBe(
      'Оплата до 2026-03-01T00:00:00Z',
    );
    expect(runtime.render('auth.sign_out')).not.toBe('compiled-in');
  });

  it('resolution.cache-survives-launch', async () => {
    const storage = new FakeStorage();
    const first = runtimeFor('ru', { config: { storage, transport: offering('1.0.1', fixture('updates/patch-1.0.1-ru.json')) } });
    expect((await first.update()).outcome).toBe('applied');

    const next = runtimeFor('ru', { config: { storage } });
    await next.load();
    expect(next.render('auth.sign_out')).toBe('Выйти');
    expect(next.version).toBe('1.0.1');
  });

  it('resolution.no-cache-directory-is-session-only', async () => {
    const first = runtimeFor('ru', {
      config: { transport: offering('1.0.1', fixture('updates/patch-1.0.1-ru.json')), applyImmediately: true },
    });
    const status = await first.update();
    expect(status.outcome).toBe('applied');
    expect(status.detail).toContain('session only');
    expect(first.render('auth.sign_out')).toBe('Выйти');

    const next = runtimeFor('ru');
    await next.load();
    expect(next.render('auth.sign_out')).toBe('Выход');
  });

  it('resolution.offline-first-launch', async () => {
    const transport = new FakeTransport();
    const runtime = runtimeFor('ru', { config: { transport, storage: new FakeStorage(catalogFor('ru')) } });
    await runtime.load();
    expect(runtime.render('auth.sign_out')).toBe('Выход');
    expect(transport.urls).toEqual([]);
  });

  it('resolution.cache-namespaced', async () => {
    const entries = new Map<string, string>();
    const store = {
      getItem: async (key: string) => entries.get(key) ?? null,
      setItem: async (key: string, value: string) => void entries.set(key, value),
      removeItem: async (key: string) => void entries.delete(key),
    };
    // An entry an SDK before the namespace wrote, under the bare language.
    entries.set('localaze:catalog:ru', signOutAs('legacy', '1.0.3'));

    const production = runtimeFor('ru', {
      config: {
        apiKey: 'demo-key',
        baseUrl: 'https://localaze.com/',
        storage: keyValueStorage(store),
        transport: offering('1.0.1', fixture('updates/patch-1.0.1-ru.json')),
      },
    });
    await production.load();
    expect(production.render('auth.sign_out'), 'the bare-language entry is never read').toBe('Выход');
    expect((await production.update()).outcome).toBe('applied');
    expect([...entries.keys()]).toEqual(['localaze:catalog:85935ec9ad72b055-ru']);

    const sameAgain = runtimeFor('ru', { config: { apiKey: 'demo-key', storage: keyValueStorage(store) } });
    await sameAgain.load();
    expect(sameAgain.render('auth.sign_out')).toBe('Выйти');

    for (const config of [
      { apiKey: 'staging-key' },
      { apiKey: 'demo-key', baseUrl: 'https://self-hosted.example.com' },
    ]) {
      const other = runtimeFor('ru', { config: { ...config, storage: keyValueStorage(store) } });
      await other.load();
      expect(other.render('auth.sign_out'), JSON.stringify(config)).toBe('Выход');
      expect(other.version).toBe('1.0.0');
    }
  });

  it('resolution.bundled-newer-than-cache', async () => {
    const reported = new Reported();
    const runtime = runtimeFor('ru', {
      compiledIn: signOutAs('compiled-in'),
      config: {
        storage: new FakeStorage(signOutAs('bundled', '1.1.0'), signOutAs('cached', '1.0.1')),
        onDiagnostic: reported.sink,
      },
    });
    await runtime.load();
    expect(runtime.render('auth.sign_out')).toBe('bundled');
    expect(runtime.version).toBe('1.1.0');
    expect(reported.mentions('1.0.1')).toBe(true);

    // With no bundled asset, the compiled-in copy is what the build shipped.
    const noAsset = runtimeFor('ru', {
      compiledIn: signOutAs('compiled-in', '1.2.0'),
      config: { storage: new FakeStorage(null, signOutAs('cached', '1.0.1')) },
    });
    await noAsset.load();
    expect(noAsset.render('auth.sign_out')).toBe('compiled-in');

    // An equal or newer cache still wins.
    const equal = runtimeFor('ru', {
      config: { storage: new FakeStorage(signOutAs('bundled', '1.1.0'), signOutAs('cached', '1.1.0')) },
    });
    await equal.load();
    expect(equal.render('auth.sign_out')).toBe('cached');
  });
});

