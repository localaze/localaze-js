/** Conformance group: config. Contract section 9. */
import { describe, expect, it } from 'vitest';

import { defaultBaseUrl, defaultTimeout, LocalazeRuntime, LocalazeUpdatePolicy, localazeIsoUtc } from '../src';
import { catalogFor, fixture, fixtureSignature, offering, runtimeFor } from './fakes';

describe('config', () => {
  it('config.key-only-works', () => {
    const runtime = new LocalazeRuntime({
      locale: 'az',
      config: { apiKey: 'only-a-key' },
      signature: fixtureSignature,
      compiledIn: catalogFor('az'),
    });
    expect(runtime.config.baseUrl).toBe(defaultBaseUrl);
    expect(defaultBaseUrl).toBe('https://localaze.com');
    expect(runtime.config.policy).toBe(LocalazeUpdatePolicy.minorAndPatch);
    expect(runtime.config.timeout).toBe(defaultTimeout);
    expect(defaultTimeout).toBe(10_000);
    expect(runtime.config.applyImmediately).toBe(false);
    expect(runtime.config.dateFormatter).toBe(localazeIsoUtc);
    expect(runtime.config.onDiagnostic).toBeUndefined();
    expect(runtime.render('auth.sign_out')).toBe('Cixis');
  });

  it('config.apply-immediately-off-by-default', async () => {
    const runtime = runtimeFor('ru', { config: { transport: offering('1.0.1', fixture('updates/patch-1.0.1-ru.json')) } });
    let changes = 0;
    runtime.subscribe(() => changes++);
    expect((await runtime.update()).outcome).toBe('applied');
    expect(runtime.render('auth.sign_out')).toBe('Выход');
    expect(runtime.hasPending).toBe(true);
    expect(changes).toBe(0);

    expect(runtime.applyPending()).toBe(true);
    expect(runtime.render('auth.sign_out')).toBe('Выйти');
    expect(changes).toBe(1);
    expect(runtime.applyPending()).toBe(false);
  });

  it('config.version-in-use-readable', async () => {
    const runtime = runtimeFor('ru', {
      config: { transport: offering('1.0.1', fixture('updates/patch-1.0.1-ru.json')), applyImmediately: true },
    });
    expect(runtime.version).toBe('1.0.0');
    await runtime.update();
    expect(runtime.version).toBe('1.0.1');
  });
});
