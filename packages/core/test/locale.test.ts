/** Conformance group: locale. Contract section 13. */
import { describe, expect, it } from 'vitest';

import { createLocaleMatcher, matchLocale } from '../src';
import { fixture } from './fakes';

interface Row {
  preferred: string[];
  expect: string;
  why: string;
}

interface Table {
  supported: string[];
  fallback: string;
  rows: Row[];
}

const tables = JSON.parse(fixture('locale-matching.json')) as {
  matching: Table;
  aliases: Table & { map: Record<string, string>; reportedOnce: string[] };
};

describe('locale', () => {
  it('locale.matching', () => {
    const { supported, fallback, rows } = tables.matching;
    for (const row of rows) {
      expect(matchLocale(row.preferred, supported, fallback), `${JSON.stringify(row.preferred)}: ${row.why}`).toBe(
        row.expect,
      );
    }
  });

  it('locale.aliases', () => {
    const { supported, fallback, map, rows } = tables.aliases;
    const match = createLocaleMatcher(supported, fallback, { aliases: map });
    for (const row of rows) {
      expect(match(row.preferred), `${JSON.stringify(row.preferred)}: ${row.why}`).toBe(row.expect);
    }
  });

  it('locale.alias-to-nothing-reported', () => {
    const { supported, fallback, map, reportedOnce } = tables.aliases;
    const reported: string[] = [];
    const match = createLocaleMatcher(supported, fallback, { aliases: map, onDiagnostic: (m) => reported.push(m) });
    for (let i = 0; i < 5; i++) match(['KLINGON', 'ru']);

    expect(reported).toHaveLength(reportedOnce.length);
    for (const name of reportedOnce) expect(reported.some((m) => m.includes(name))).toBe(true);
  });

  it('locale.never-throws', () => {
    const { supported, fallback } = tables.matching;
    const throwing = () => {
      throw new Error('a broken diagnostic');
    };
    const odd: unknown[][] = [[], [''], ['   '], ['ру'], ['🙂'], ['x'.repeat(10_000)], [null, undefined, 42, {}]];

    for (const preferred of odd) {
      expect(() => matchLocale(preferred as string[], supported, fallback)).not.toThrow();
      expect(matchLocale(preferred as string[], supported, fallback)).toBe(fallback);
    }
    expect(matchLocale([null, 'ru'] as unknown as string[], supported, fallback)).toBe('ru');
    expect(matchLocale(null as unknown as string[], supported, fallback)).toBe(fallback);
    expect(() =>
      createLocaleMatcher(supported, fallback, { aliases: { KLINGON: 'tlh' }, onDiagnostic: throwing }),
    ).not.toThrow();
  });
});
