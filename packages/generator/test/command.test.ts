/**
 * Conformance group: generator, the checks. generator-contract.md §4: every
 * problem fails generation, every problem is reported, and nothing is written.
 */
import { describe, expect, it } from 'vitest';

import { literal } from '../src/emitter';
import { lowerCamel } from '../src/plan';
import { generate } from './helpers';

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
});
