/**
 * Conformance group: purity. Contract sections 2, 3 and 10.
 *
 * These assert on the source itself, because the properties are about what the
 * package does not contain.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = resolve(__dirname, '../src');

function sources(dir = root): Record<string, string> {
  const out: Record<string, string> = {};
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) Object.assign(out, sources(path));
    else if (name.endsWith('.ts')) out[relative(root, path)] = readFileSync(path, 'utf8');
  }
  return out;
}

/** Code only: a comment explaining why no CLDR ships is documentation working. */
function codeOnly(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('\n')
    .map((line) => line.replace(/(^|[^:])\/\/.*$/, '$1'))
    .join('\n');
}

const all = sources();
const code = Object.fromEntries(Object.entries(all).map(([path, source]) => [path, codeOnly(source)]));

describe('purity', () => {
  it('has source to check, and the comment stripper works', () => {
    expect(Object.keys(all)).toContain('index.ts');
    expect(code['signature.ts']).not.toContain('/**');
  });

  it('purity.no-mf2-parser', () => {
    for (const [path, source] of Object.entries(code)) {
      for (const marker of ['.match', '.input', '{{']) {
        expect(source.includes(marker), `${path} contains ${marker}`).toBe(false);
      }
    }
  });

  it('purity.no-cldr-data', () => {
    for (const [path, source] of Object.entries(code)) {
      expect(/\b(zero|two|few|many)\b/.test(source), `${path} names a CLDR category`).toBe(false);
      expect(/PluralRules/.test(source), `${path} uses Intl.PluralRules`).toBe(false);
    }
  });

  it('purity.no-translations-in-package', () => {
    for (const [path, source] of Object.entries(code)) {
      for (const fixtureText of ['auth.sign_out', 'inbox.unread', 'Postbox', 'Выход', 'Cixis']) {
        expect(source.includes(fixtureText), `${path} contains ${fixtureText}`).toBe(false);
      }
    }
  });

  it('purity.core-has-no-platform-io', () => {
    for (const [path, source] of Object.entries(code)) {
      if (path.startsWith('platform/')) continue;
      expect(/\bfetch\s*\(|XMLHttpRequest|require\(|from 'node:|from 'react/.test(source), `${path} reaches for I/O`).toBe(false);
    }
  });
});
