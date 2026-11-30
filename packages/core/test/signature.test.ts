/** Conformance group: signature. Contract section 4. */
import { describe, expect, it } from 'vitest';

import { LocalazeSignature, parseCatalog } from '../src';
import { catalogFor, FakeStorage, fixture, fixtureSignature, offering, Reported, runtimeFor } from './fakes';

function edited(edit: (messages: Record<string, { params: { name: string; type: string }[] }>) => void, version = '1.0.1') {
  const catalog = JSON.parse(catalogFor('ru'));
  catalog.version = version;
  edit(catalog.messages);
  return JSON.stringify(catalog);
}

describe('signature', () => {
  it('signature.retyped-parameter-refused', async () => {
    const reported = new Reported();
    const storage = new FakeStorage();
    const runtime = runtimeFor('ru', {
      config: {
        transport: offering('1.0.2', fixture('updates/retyped-1.0.2-ru.json')),
        storage,
        onDiagnostic: reported.sink,
        applyImmediately: true,
      },
    });
    const status = await runtime.update();
    expect(status.outcome).toBe('refusedBySignature');
    expect(reported.mentions('inbox.unread.count')).toBe(true);
    expect(storage.writes).toBe(0);
    expect(runtime.version).toBe('1.0.0');
  });

  it('a names-only check would have accepted it, so the case is real', () => {
    const retyped = parseCatalog(fixture('updates/retyped-1.0.2-ru.json'))!;
    const names = [...fixtureSignature.keys].every(([key, params]) =>
      params.every((p) => retyped.messages.get(key)?.params.some((q) => q.name === p.name)),
    );
    expect(names).toBe(true);
    expect(fixtureSignature.accepts(retyped)).toBe(false);
  });

  it('signature.missing-key-refused', () => {
    const catalog = parseCatalog(edited((m) => delete m['auth.sign_out']))!;
    expect(fixtureSignature.incompatibilities(catalog)).toEqual(['auth.sign_out is missing']);
  });

  it('signature.added-key-ignored', () => {
    expect(fixtureSignature.accepts(parseCatalog(fixture('updates/minor-1.1.0-ru.json'))!)).toBe(true);
  });

  it('signature.extra-parameter-ignored', () => {
    const catalog = parseCatalog(edited((m) => m['auth.welcome']!.params.push({ name: 'extra', type: 'STRING' })))!;
    expect(fixtureSignature.accepts(catalog)).toBe(true);
  });

  it('signature.refusal-is-whole', async () => {
    const body = edited((m) => {
      m['billing.due']!.params[0]!.type = 'STRING';
      (m['auth.sign_out'] as unknown as { variants: unknown }).variants = { '*': [{ text: 'CHANGED' }] };
    });
    const runtime = runtimeFor('ru', { config: { transport: offering('1.0.1', body), applyImmediately: true } });
    expect((await runtime.update()).outcome).toBe('refusedBySignature');
    expect(runtime.render('auth.sign_out')).toBe('Выход');
  });

  it('signature.rechecked-after-upgrade', async () => {
    const reported = new Reported();
    const stricter = LocalazeSignature.of([
      ...[...fixtureSignature.keys].map(([key, params]) => [key, params.map((p) => [p.name, p.type] as const)] as const),
      ['settings.title', []],
    ]);
    const cached = edited((m) => {
      (m['auth.sign_out'] as unknown as { variants: unknown }).variants = { '*': [{ text: 'CACHED' }] };
    });
    const runtime = new (await import('../src')).LocalazeRuntime({
      locale: 'ru',
      config: { apiKey: 'k', storage: new FakeStorage(null, cached), onDiagnostic: reported.sink },
      signature: stricter,
      compiledIn: catalogFor('ru'),
    });
    await runtime.load();
    expect(runtime.render('auth.sign_out')).toBe('Выход');
    expect(reported.mentions('Dropping the cached ru catalog')).toBe(true);
  });
});
