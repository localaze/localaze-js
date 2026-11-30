/**
 * Localaze in a plain web page: no framework, the DOM, and the runtime's
 * `subscribe` to know when to redraw.
 *
 * Run the contract's stub server (`npm run stub-server`), then `npm run dev`,
 * and use the Server buttons to put a patch, a major or a retyped catalog on
 * offer. An accepted update is held back until Apply now, or the next load:
 * reload the page and it renders from the localStorage cache.
 */
import {
  browserLocale,
  refreshWhenVisible,
  webConfig,
  type LocalazeFetchStatus,
} from '@localaze/web';

import az from '../assets/localaze/az.json';
import ru from '../assets/localaze/ru.json';
import { Localaze } from './localaze.g';

const baseUrl: string = import.meta.env.VITE_LOCALAZE_BASE_URL ?? 'http://localhost:8787';
const scenarios = ['base', 'patch', 'minor', 'retyped', 'major', 'malformed', 'down'] as const;

const diagnostics: string[] = [];
let scenario = 'base';
let count = 1;
let status: LocalazeFetchStatus | null = null;

// ?locale=ru picks one; otherwise the browser's preference decides.
let locale = new URLSearchParams(location.search).get('locale') ?? browserLocale(Localaze.supportedLocales, Localaze.sourceLocale);
let t = create(locale);
let unsubscribe = t.runtime.subscribe(draw);

function create(next: string): Localaze {
  const translations = Localaze.forLocale(
    next,
    webConfig(
      {
        apiKey: 'demo-key',
        baseUrl,
        onDiagnostic: (message, error) => {
          diagnostics.unshift(error === undefined ? message : `${message} — ${String(error)}`);
          draw();
        },
      },
      { assets: { az, ru } },
    ),
  );
  // Applies whatever an earlier visit cached, then redraws.
  void translations.runtime.load().then(draw);
  return translations;
}

function setLocale(next: string): void {
  if (next === locale) return;
  locale = next;
  unsubscribe();
  t = create(locale);
  unsubscribe = t.runtime.subscribe(draw);
  status = null;
  draw();
}

async function check(): Promise<void> {
  status = await t.runtime.update();
  draw();
}

async function serve(name: string): Promise<void> {
  try {
    await fetch(`${baseUrl}/control/serve/${name}`);
    scenario = name;
  } catch {
    diagnostics.unshift(`The stub server at ${baseUrl} did not answer`);
  }
  draw();
}

// A tab brought back to the front checks for an update, as an app does on
// return from the background.
refreshWhenVisible(check);

fetch(`${baseUrl}/control/scenarios`)
  .then((response) => response.json() as Promise<{ current: string }>)
  .then((body) => {
    scenario = body.current;
    draw();
  })
  .catch(() => undefined);

// ── drawing ────────────────────────────────────────────────────────────────

type Child = Node | string;

function h(tag: string, attributes: Record<string, string> = {}, ...children: Child[]): HTMLElement {
  const element = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
  // Text nodes: catalog strings are text, never markup.
  element.append(...children);
  return element;
}

function button(label: string, onClick: () => unknown, attributes: Record<string, string> = {}): HTMLElement {
  const element = h('button', { type: 'button', ...attributes }, label);
  element.addEventListener('click', () => void onClick());
  return element;
}

function line(call: string, rendered: string, id: string): HTMLElement {
  return h('div', { class: 'row' }, h('code', {}, call), h('span', { 'data-testid': id }, rendered));
}

const outcomes: Record<LocalazeFetchStatus['outcome'], string> = {
  none: '—',
  applied: 'Accepted',
  upToDate: 'Already up to date',
  refusedByPolicy: 'Refused by policy',
  refusedBySignature: 'Refused by signature',
  failed: 'Failed',
};

function draw(): void {
  const runtime = t.runtime;
  document.getElementById('app')!.replaceChildren(
    h('h1', {}, 'Localaze in a web page'),
    h(
      'section',
      {},
      h('h2', {}, 'Rendered strings'),
      line('authSignOut', t.authSignOut, 'authSignOut'),
      line('authWelcome({ name })', t.authWelcome({ name: 'Ayan' }), 'authWelcome'),
      line('billingDue({ when })', t.billingDue({ when: new Date(Date.UTC(2026, 2, 1)) }), 'billingDue'),
      line('inboxUnread({ count })', t.inboxUnread({ count }), 'inboxUnread'),
      h(
        'div',
        { class: 'buttons' },
        ...[0, 1, 2, 5, 11, 21, 101, 111].map((value) =>
          button(String(value), () => ((count = value), draw()), { 'aria-pressed': String(count === value) }),
        ),
      ),
    ),
    h(
      'section',
      {},
      h('h2', {}, 'Locale'),
      h(
        'div',
        { class: 'buttons' },
        ...Localaze.supportedLocales.map((tag) =>
          button(tag === 'az' ? 'Azərbaycan' : 'Русский', () => setLocale(tag), {
            'aria-pressed': String(tag === locale),
          }),
        ),
      ),
    ),
    h(
      'section',
      {},
      h('h2', {}, `Server — offering ${scenario}`),
      h(
        'div',
        { class: 'buttons' },
        ...scenarios.map((name) =>
          button(name, () => serve(name), { 'aria-pressed': String(name === scenario), 'data-testid': `serve-${name}` }),
        ),
      ),
      h('p', { class: 'muted' }, `Stub server: ${baseUrl}`),
    ),
    h(
      'section',
      {},
      h('h2', {}, `Update — v${runtime.version}`),
      h(
        'div',
        { class: 'buttons' },
        button('Check for update', check, { 'data-testid': 'check' }),
        button('Apply now', () => (runtime.applyPending(), draw()), { 'data-testid': 'apply' }),
        button('Forget the cache', () => (localStorage.clear(), location.reload())),
      ),
      h(
        'p',
        { 'data-testid': 'status' },
        status === null ? '—' : `${outcomes[status.outcome]}${status.version ? ` ${status.version}` : ''}`,
      ),
      h('p', { class: 'muted', 'data-testid': 'pending' }, runtime.hasPending ? 'Held back: applies on Apply now or the next load.' : 'Nothing held back.'),
      h('p', { class: 'muted' }, status?.detail ?? ''),
    ),
    h(
      'section',
      {},
      h('h2', {}, 'Diagnostics'),
      diagnostics.length === 0
        ? h('p', { class: 'muted' }, 'Nothing reported.')
        : h('ul', {}, ...diagnostics.slice(0, 20).map((message) => h('li', {}, message))),
    ),
  );
}

draw();
