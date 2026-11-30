/** Conformance group: generator, the output. generator-contract.md §5–§9. */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

import { run, type Io } from '../src/cli';
import { Localaze } from './golden/localaze.g';
import { fixture, fixtures, generate } from './helpers';

const golden = resolve(__dirname, 'golden/localaze.g.ts');

describe('generator output', () => {
  it('generator.golden', async () => {
    // Twice, from the fixture files as they are: byte-identical every run.
    for (let round = 0; round < 2; round++) {
      let out = '';
      const dir = (await generate()).dir;
      const io: Io = { out: (t) => (out += t), err: () => {}, env: {}, fetch };
      const code = await run(
        ['--manifest', join(fixtures, 'manifest.json'), '--catalogs', join(fixtures, 'catalogs'), '--out', join(dir, 'raw.g.ts'), '--assets', join(dir, 'raw')],
        io,
      );
      expect(code).toBe(0);
      expect(readFileSync(join(dir, 'raw.g.ts'), 'utf8')).toBe(readFileSync(golden, 'utf8'));
      expect(out).toContain('4 keys, 2 languages');
    }
  });

  it('generator.catalogs-written', async () => {
    const dir = (await generate()).dir;
    const io: Io = { out: () => {}, err: () => {}, env: {}, fetch };
    await run(['--manifest', join(fixtures, 'manifest.json'), '--catalogs', join(fixtures, 'catalogs'), '--out', join(dir, 'g.ts'), '--assets', join(dir, 'assets')], io);
    for (const language of ['az', 'ru']) {
      expect(readFileSync(join(dir, `assets/${language}.json`), 'utf8')).toBe(fixture(`catalogs/${language}.json`));
    }
  });

  it('generator.typed-accessors', () => {
    const source = readFileSync(golden, 'utf8');
    expect(source).toContain('readonly authSignOut: string;');
    expect(source).toContain('authWelcome(args: { readonly name: string }): string;');
    expect(source).toContain('billingDue(args: { readonly when: Date }): string;');
    expect(source).toContain('inboxUnread(args: { readonly count: number }): string;');
    expect(source).toContain("selector: args.count");
    // The compile-time half: test/typecheck/usage.ts calls the golden file and
    // expects errors where a call is wrong. The compiler is the test.
    const tsc = resolve(__dirname, '../../../node_modules/typescript/bin/tsc');
    expect(() =>
      execFileSync(process.execPath, [tsc, '--noEmit', '-p', resolve(__dirname, 'typecheck/tsconfig.json')], { stdio: 'pipe' }),
    ).not.toThrow();
  }, 60_000);

  it('generator.renders-all', () => {
    const rows = JSON.parse(fixture('expected-renders.json')).renders as {
      locale: string;
      key: string;
      args: Record<string, unknown>;
      expect: string;
    }[];
    for (const row of rows) {
      const t = Localaze.forLocale(row.locale, { apiKey: 'k' });
      const rendered = {
        'auth.sign_out': () => t.authSignOut,
        'auth.welcome': () => t.authWelcome({ name: row.args.name as string }),
        'billing.due': () => t.billingDue({ when: new Date(row.args.when as string) }),
        'inbox.unread': () => t.inboxUnread({ count: row.args.count as number }),
      }[row.key]!();
      expect(rendered, `${row.locale} ${row.key} ${JSON.stringify(row.args)}`).toBe(row.expect);
    }
  });

  it('generator.plural-guard', () => {
    const t = Localaze.forLocale('ru', { apiKey: 'k' });
    for (const count of [Infinity, -Infinity, Number.NaN, 1e15, 1e21]) {
      expect(t.inboxUnread({ count })).toBe(`У вас ${count} сообщения`);
    }
  });

  it('falls back to the source language for a locale it does not carry, and destructures', () => {
    const { authSignOut, inboxUnread } = Localaze.forLocale('fr', { apiKey: 'k' });
    expect(authSignOut).toBe('Cixis');
    expect(inboxUnread({ count: 1 })).toBe('1 mesaj');
    expect(Localaze.supportedLocales).toEqual(['az', 'ru']);
    expect(Localaze.generatedFrom).toBe('1.0.0');
  });
});
