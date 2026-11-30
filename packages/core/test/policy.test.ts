/** Conformance group: policy. Contract section 5. */
import { describe, expect, it } from 'vitest';

import { LocalazeUpdatePolicy, versionAccepts } from '../src';
import { fixture, FakeStorage, offering, Reported, runtimeFor, withVersion } from './fakes';

const { none, patchOnly, minorAndPatch } = LocalazeUpdatePolicy;

describe('policy', () => {
  it('policy.patch-accepted', async () => {
    const runtime = runtimeFor('ru', {
      config: { transport: offering('1.0.1', fixture('updates/patch-1.0.1-ru.json')), applyImmediately: true },
    });
    const status = await runtime.update();
    expect(status.outcome).toBe('applied');
    expect(runtime.render('auth.sign_out')).toBe('Выйти');
  });

  it('policy.patch-accepted-under-patch-only', () => {
    expect(versionAccepts('1.0.0', '1.0.1', patchOnly)).toBe(true);
  });

  it('policy.minor-accepted', async () => {
    const runtime = runtimeFor('ru', {
      config: { transport: offering('1.1.0', fixture('updates/minor-1.1.0-ru.json')), applyImmediately: true },
    });
    expect((await runtime.update()).outcome).toBe('applied');
    expect(runtime.version).toBe('1.1.0');
    // settings.title is in the catalog but has no accessor; rendering it is
    // possible only through the loose runtime boundary.
    expect(runtime.render('settings.title')).not.toBe('settings.title');
  });

  it('policy.minor-refused-under-patch-only', async () => {
    const reported = new Reported();
    const runtime = runtimeFor('ru', {
      config: {
        transport: offering('1.1.0', fixture('updates/minor-1.1.0-ru.json')),
        policy: patchOnly,
        applyImmediately: true,
        onDiagnostic: reported.sink,
      },
    });
    const status = await runtime.update();
    expect(status.outcome).toBe('refusedByPolicy');
    expect(runtime.version).toBe('1.0.0');
    expect(reported.mentions('patchOnly')).toBe(true);
  });

  it('policy.major-refused-always', async () => {
    for (const policy of [none, patchOnly, minorAndPatch, LocalazeUpdatePolicy.range({ from: '1.0.0', to: '9.9.9' })]) {
      expect(versionAccepts('1.0.0', '2.0.0', policy), policy.name).toBe(false);
      const storage = new FakeStorage();
      const runtime = runtimeFor('ru', {
        config: { transport: offering('2.0.0', fixture('updates/major-2.0.0-ru.json')), policy, storage },
      });
      expect((await runtime.update()).outcome).toBe('refusedByPolicy');
      expect(storage.writes).toBe(0);
    }
  });

  it('policy.none-fetches-nothing', async () => {
    const transport = offering('1.0.1', fixture('updates/patch-1.0.1-ru.json'));
    const runtime = runtimeFor('ru', { config: { transport, policy: none } });
    expect((await runtime.update()).outcome).toBe('refusedByPolicy');
    expect(transport.urls).toEqual([]);
  });

  it('policy.downgrade-refused', () => {
    expect(versionAccepts('1.1.0', '1.0.1', minorAndPatch)).toBe(false);
  });

  it('policy.same-version-is-up-to-date', async () => {
    const runtime = runtimeFor('ru', { config: { transport: offering('1.0.0', fixture('catalogs/ru.json')) } });
    const status = await runtime.update();
    expect(status.outcome).toBe('upToDate');
    expect(status.version).toBe('1.0.0');
  });

  it('policy.numeric-comparison', async () => {
    expect(versionAccepts('1.9.0', '1.10.0', minorAndPatch)).toBe(true);
    const runtime = runtimeFor('ru', {
      compiledIn: withVersion(fixture('catalogs/ru.json'), '1.9.0'),
      config: { transport: offering('1.10.0', withVersion(fixture('catalogs/ru.json'), '1.10.0')) },
    });
    expect((await runtime.update()).outcome).toBe('applied');
  });

  it('policy.malformed-version-refused', async () => {
    expect(versionAccepts('1.0.0', 'latest', minorAndPatch)).toBe(false);
    const reported = new Reported();
    const runtime = runtimeFor('ru', {
      config: { transport: offering('latest', fixture('catalogs/ru.json')), onDiagnostic: reported.sink },
    });
    expect((await runtime.update()).outcome).toBe('refusedByPolicy');
    expect(reported.mentions('latest')).toBe(true);
  });

  it('range accepts inside its bounds and nothing outside', () => {
    const range = LocalazeUpdatePolicy.range({ from: '1.0.2', to: '1.3.0' });
    expect(versionAccepts('1.0.0', '1.0.1', range)).toBe(false);
    expect(versionAccepts('1.0.0', '1.2.5', range)).toBe(true);
    expect(versionAccepts('1.0.0', '1.3.1', range)).toBe(false);
  });
});
