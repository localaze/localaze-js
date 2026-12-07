/**
 * Choosing which supported locale to show.
 *
 * See `contract/runtime-contract.md` section 13.
 */
import { Diagnostics, type LocalazeDiagnostic } from './diagnostics';

/** Options for {@link createLocaleMatcher} and {@link matchLocale}. */
export interface LocaleMatchOptions {
  /**
   * The app's own codes for languages, such as `{ AZE: 'az' }` for a value a
   * database stores. Compared like tags, and only as whole values.
   */
  readonly aliases?: Readonly<Record<string, string>>;
  /** Told once about each alias whose language the release does not carry. */
  readonly onDiagnostic?: LocalazeDiagnostic;
}

/** Surrounding whitespace ignored, `_` read as `-`, case ignored. */
const normalise = (tag: string): string => tag.trim().replace(/_/g, '-').toLowerCase();

/** The first subtag: `az` for `az-Latn-AZ`. */
const language = (tag: string): string => normalise(tag).split('-')[0] ?? '';

/**
 * A matcher for one release's languages, for an app that matches often.
 *
 * Each preferred tag, in order, is matched exactly, then by its language alone
 * (`ru-RU` takes `ru`), then by another region of that language (`pt` takes
 * `pt-BR`). The first to find a language wins; with none, `fallback`. Aliases
 * are checked here, once, so an alias the release cannot honour is reported
 * once rather than on every match.
 */
export function createLocaleMatcher(
  supported: readonly string[],
  fallback: string,
  options: LocaleMatchOptions = {},
): (preferred: readonly string[]) => string {
  const byTag = new Map(supported.map((tag) => [normalise(tag), tag] as const));

  const find = (tag: string): string | undefined => {
    const exact = byTag.get(normalise(tag));
    if (exact !== undefined) return exact;
    const base = byTag.get(language(tag));
    if (base !== undefined) return base;
    return supported.find((candidate) => language(candidate) === language(tag));
  };

  const diagnostics = new Diagnostics(options.onDiagnostic);
  const aliases = new Map<string, string>();
  for (const [name, target] of Object.entries(options.aliases ?? {})) {
    if (typeof target === 'string' && find(target) !== undefined) {
      aliases.set(normalise(name), target);
    } else {
      diagnostics.report(`The alias "${name}" names ${JSON.stringify(target)}, which matches no language this release carries`);
    }
  }

  return (preferred) => {
    // A value from JavaScript rather than TypeScript may be anything. A tag
    // that is not a string matches nothing, like any other malformed tag.
    for (const tag of Array.isArray(preferred) ? preferred : []) {
      if (typeof tag !== 'string') continue;
      const match = find(aliases.get(normalise(tag)) ?? tag);
      if (match !== undefined) return match;
    }
    return fallback;
  };
}

/**
 * The first of `preferred` that the project carries, matched exactly and then
 * by language alone (`ru-RU` takes `ru`, `pt` takes `pt-BR` only if nothing
 * closer exists), or `fallback`.
 *
 * With aliases, prefer {@link createLocaleMatcher}: this checks them, and
 * reports any it cannot honour, on every call.
 */
export function matchLocale(
  preferred: readonly string[],
  supported: readonly string[],
  fallback: string,
  options?: LocaleMatchOptions,
): string {
  return createLocaleMatcher(supported, fallback, options)(preferred);
}
