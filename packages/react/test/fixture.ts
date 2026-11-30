/**
 * The fixture project, shaped the way the generator shapes it, so the binding
 * is exercised through the surface generated code exposes.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { LocalazeRuntime, LocalazeSignature, type LocalazeConfig, type LocalazeResponse, type LocalazeTransport } from '@localaze/core';

export const fixture = (path: string) =>
  readFileSync(resolve(__dirname, '../../../contract/fixtures', path), 'utf8');

const signature = LocalazeSignature.of([
  ['auth.sign_out', []],
  ['auth.welcome', [['name', 'STRING']]],
  ['billing.due', [['when', 'DATETIME']]],
  ['inbox.unread', [['count', 'NUMBER']]],
]);

export interface Postbox {
  readonly runtime: LocalazeRuntime;
  readonly authSignOut: string;
  authWelcome(args: { readonly name: string }): string;
}

export function postbox(locale: string, config: LocalazeConfig): Postbox {
  const runtime = new LocalazeRuntime({
    locale,
    config,
    signature,
    compiledIn: fixture(`catalogs/${locale}.json`),
  });
  return {
    runtime,
    get authSignOut() {
      return runtime.render('auth.sign_out');
    },
    authWelcome: (args) => runtime.render('auth.welcome', { args: { name: args.name } }),
  };
}

/** Offers the ru 1.0.1 patch, which turns "Выход" into "Выйти". */
export function patchServer(): LocalazeTransport & { urls: string[] } {
  const urls: string[] = [];
  return {
    urls,
    async get(url): Promise<LocalazeResponse> {
      urls.push(url);
      if (url.includes('/version')) return { status: 200, body: '{"version":"1.0.1"}' };
      if (url.includes('/translations/ru')) return { status: 200, body: fixture('updates/patch-1.0.1-ru.json') };
      return { status: 404 };
    },
  };
}
