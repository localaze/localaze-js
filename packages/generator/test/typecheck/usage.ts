/**
 * Compiled, never run. Every `@ts-expect-error` is a call the generated types
 * must refuse; if one compiles, tsc reports the directive as unused and the
 * generator.typed-accessors case fails.
 */
import { Localaze, type LocalazeLocale } from '../golden/localaze.g';

declare const t: Localaze;

export const ok: string[] = [
  t.authSignOut,
  t.authWelcome({ name: 'Ayan' }),
  t.billingDue({ when: new Date() }),
  t.inboxUnread({ count: 3 }),
  t.inboxUnread({ count: 2.5 }),
];

const { inboxUnread } = t;
export const destructured: string = inboxUnread({ count: 1 });
export const locale: LocalazeLocale = Localaze.sourceLocale;

// @ts-expect-error a message that selects on a count cannot be called without one
t.inboxUnread({});
// @ts-expect-error nor with a string for it
t.inboxUnread({ count: '3' });
// @ts-expect-error a key with no parameters is a property, not a call
t.authSignOut();
// @ts-expect-error a DATETIME takes a Date
t.billingDue({ when: '2026-03-01' });
// @ts-expect-error parameters are named and required
t.authWelcome();
// @ts-expect-error only the release's locales
export const notALocale: LocalazeLocale = 'fr';
