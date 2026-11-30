/** Conformance group: rendering. Contract section 3. */
import { describe, expect, it } from 'vitest';

import { localazeIsoUtc, localazeRender, parseCatalog, partsFor } from '../src';
import { fixture, runtimeFor } from './fakes';

interface Row {
  locale: string;
  key: string;
  args: Record<string, unknown>;
  expect: string;
}

const rows = (JSON.parse(fixture('expected-renders.json')) as { renders: Row[] }).renders;

describe('rendering', () => {
  it('render.all', () => {
    expect(rows.length).toBeGreaterThan(20);
    for (const row of rows) {
      const runtime = runtimeFor(row.locale);
      const args: Record<string, unknown> = {};
      for (const [name, value] of Object.entries(row.args)) {
        args[name] = name === 'when' ? new Date(value as string) : value;
      }
      const selector = typeof args.count === 'number' ? args.count : undefined;
      expect(runtime.render(row.key, { args, selector }), `${row.locale} ${row.key} ${JSON.stringify(row.args)}`).toBe(
        row.expect,
      );
    }
  });

  it('render.missing-category-falls-back', () => {
    const catalog = parseCatalog(
      JSON.stringify({
        version: '1.0.0',
        messages: {
          'inbox.unread': {
            selectors: ['count'],
            params: [{ name: 'count', type: 'NUMBER' }],
            variants: { one: [{ text: 'one' }], '*': [{ text: 'other' }] },
          },
        },
      }),
    )!;
    const message = catalog.messages.get('inbox.unread')!;
    expect(localazeRender(partsFor(message, 'many')!, {})).toBe('other');
  });

  it('render.malformed-part-skipped', () => {
    const catalog = parseCatalog(
      JSON.stringify({
        version: '1.0.0',
        messages: { k: { variants: { '*': [{ text: 'a' }, { nothing: true }, { text: 'b' }] } } },
      }),
    )!;
    expect(localazeRender(partsFor(catalog.messages.get('k')!, null)!, {})).toBe('ab');
  });

  it('formats dates as ISO-8601 UTC to the second, the same on every platform', () => {
    expect(localazeIsoUtc(new Date(Date.UTC(2026, 2, 1, 4, 5, 6, 789)))).toBe('2026-03-01T04:05:06Z');
  });

  it('renders an integral number without a decimal point', () => {
    expect(localazeRender([{ variable: 'n', type: 'NUMBER' }], { n: 3.0 })).toBe('3');
    expect(localazeRender([{ variable: 'n', type: 'NUMBER' }], { n: 2.5 })).toBe('2.5');
  });

  it('renders a missing argument as nothing, and never an inherited property', () => {
    expect(localazeRender([{ variable: 'toString', type: 'STRING' }], {})).toBe('');
  });
});
