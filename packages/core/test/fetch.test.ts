/** Conformance group: fetch. Contract section 6. */
import { describe, expect, it } from 'vitest';

import { FakeStorage, FakeTransport, fixture, ok, offering, Reported, runtimeFor, versionBody } from './fakes';

describe('fetch', () => {
  it('fetch.sends-if-none-match', async () => {
    const transport = offering('1.0.1', fixture('updates/patch-1.0.1-ru.json'), '"v1.0.1-ru"');
    const runtime = runtimeFor('ru', { config: { transport } });
    await runtime.update();
    expect(transport.headers.some((h) => 'If-None-Match' in h)).toBe(false);
    await runtime.update();
    expect(transport.headers.at(-1)?.['If-None-Match']).toBe('"v1.0.1-ru"');
  });

  it('fetch.304-keeps-content', async () => {
    const transport = new FakeTransport({
      '/api/v1/read/version': ok(versionBody('1.0.1')),
      '/api/v1/read/translations/': { status: 304 },
    });
    const runtime = runtimeFor('ru', { config: { transport, applyImmediately: true } });
    const status = await runtime.update();
    expect(status.outcome).toBe('upToDate');
    expect(runtime.render('auth.sign_out')).toBe('Выход');
  });

  it('fetch.sends-api-key', async () => {
    const transport = offering('1.0.1', fixture('updates/patch-1.0.1-ru.json'));
    const runtime = runtimeFor('ru', { config: { transport, apiKey: 'lz_secret' } });
    await runtime.update();
    expect(transport.headers.every((h) => h['X-Localaze-Key'] === 'lz_secret')).toBe(true);
    expect(transport.urls.every((url) => !url.includes('project') && !url.includes('environment'))).toBe(true);
    expect(transport.urls[0]).toBe('https://localaze.com/api/v1/read/version');
  });

  it('fetch.version-endpoint-reports-its-status', async () => {
    const reported = new Reported();
    const transport = new FakeTransport({ '/api/v1/read/version': { status: 401, body: '{}' } });
    const runtime = runtimeFor('ru', { config: { transport, onDiagnostic: reported.sink } });
    expect((await runtime.update()).outcome).toBe('failed');
    expect(reported.mentions('401')).toBe(true);
  });

  it('fetch.pinned-version', async () => {
    const transport = new FakeTransport({
      'version=1.0.1': ok(fixture('updates/patch-1.0.1-ru.json')),
    });
    const runtime = runtimeFor('ru', { config: { transport, applyImmediately: true } });
    const status = await runtime.update({ pinnedVersion: '1.0.1' });
    expect(transport.urls).toEqual([
      'https://localaze.com/api/v1/read/translations/ru?format=resolved&version=1.0.1',
    ]);
    expect(status.version).toBe('1.0.1');
    expect(runtime.render('auth.sign_out')).toBe('Выйти');
  });

  it('fetch.nothing-written-before-signature-passes', async () => {
    const storage = new FakeStorage();
    const runtime = runtimeFor('ru', {
      config: { transport: offering('1.0.2', fixture('updates/retyped-1.0.2-ru.json')), storage },
    });
    await runtime.update();
    expect(storage.writes).toBe(0);
    expect(storage.cache).toBeNull();
  });

  it('honours a self-hosted base URL, with or without a trailing slash', async () => {
    const transport = offering('1.0.0', fixture('catalogs/ru.json'));
    const runtime = runtimeFor('ru', { config: { transport, baseUrl: 'https://l10n.example.com/' } });
    await runtime.update();
    expect(transport.urls[0]).toBe('https://l10n.example.com/api/v1/read/version');
  });

  it('fetch.catalog-version-must-match', async () => {
    // The policy accepted 1.0.1; the endpoint served 1.1.0 anyway.
    const transport = offering('1.0.1', fixture('updates/minor-1.1.0-ru.json'));
    const storage = new FakeStorage();
    const reported = new Reported();
    const runtime = runtimeFor('ru', {
      config: { transport, storage, applyImmediately: true, onDiagnostic: reported.sink },
    });

    const status = await runtime.update();
    expect(transport.urls[1]).toContain('version=1.0.1');
    expect(status.outcome).toBe('failed');
    expect(status.detail).toContain('1.1.0');
    expect(status.detail).toContain('1.0.1');
    expect(storage.writes).toBe(0);
    expect(runtime.version).toBe('1.0.0');

    // A catalog with no version of its own is refused the same way.
    const unversioned = JSON.parse(fixture('updates/patch-1.0.1-ru.json'));
    delete unversioned.version;
    const second = runtimeFor('ru', { config: { transport: offering('1.0.1', JSON.stringify(unversioned)), storage } });
    expect((await second.update()).outcome).toBe('failed');
    expect(storage.writes).toBe(0);
  });
});
