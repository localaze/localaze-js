/** Conformance group: resolution. Contract section 7. */
import { describe, expect, it } from 'vitest';

import { catalogFor, FakeStorage, FakeTransport, fixture, offering, runtimeFor } from './fakes';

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
});
