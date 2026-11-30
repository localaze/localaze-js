/**
 * Turning a resolved message and its arguments into a string.
 *
 * The whole algorithm is: pick a variant, walk its parts, concatenate. If an
 * implementation needs more than that, the payload is wrong.
 *
 * See `contract/runtime-contract.md` section 3.
 */
import type { LocalazePart } from './catalog';

/** How a `DATETIME` parameter becomes text. */
export type LocalazeDateFormatter = (value: Date) => string;

function pad(value: number, width = 2): string {
  return String(value).padStart(width, '0');
}

/**
 * ISO-8601, UTC, second precision: `2026-03-01T00:00:00Z`.
 *
 * Locale-aware formatting is usually what an app wants, but the platforms do
 * not produce the same string for a given locale, so making it the default
 * would break the one guarantee these SDKs exist to make. This one is
 * identical on every platform. Written out rather than `toISOString`, which
 * appends milliseconds.
 */
export const localazeIsoUtc: LocalazeDateFormatter = (value) =>
  `${pad(value.getUTCFullYear(), 4)}-${pad(value.getUTCMonth() + 1)}-${pad(value.getUTCDate())}` +
  `T${pad(value.getUTCHours())}:${pad(value.getUTCMinutes())}:${pad(value.getUTCSeconds())}Z`;

/** The values generated accessors pass. */
export type LocalazeArgs = Readonly<Record<string, unknown>>;

/**
 * Renders `parts`, substituting from `args`.
 *
 * A missing argument cannot happen through generated code, which requires every
 * parameter at the call site. It is handled anyway, as the empty string,
 * because the alternative is throwing and nothing in this package throws.
 */
export function localazeRender(
  parts: readonly LocalazePart[],
  args: LocalazeArgs,
  dateFormatter: LocalazeDateFormatter = localazeIsoUtc,
): string {
  let out = '';
  for (const part of parts) {
    if ('text' in part) {
      out += part.text;
      continue;
    }
    const value = Object.prototype.hasOwnProperty.call(args, part.variable)
      ? args[part.variable]
      : undefined;
    out += substitute(value, dateFormatter);
  }
  return out;
}

function substitute(value: unknown, dateFormatter: LocalazeDateFormatter): string {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return '';
    try {
      return dateFormatter(value);
    } catch {
      return localazeIsoUtc(value);
    }
  }
  // An integral number renders without a decimal point on every platform, so
  // a count passed as 3.0 reads as "3". JavaScript's String() already does.
  return String(value);
}
