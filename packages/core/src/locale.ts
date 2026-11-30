/**
 * Choosing which supported locale to show.
 */

/**
 * The first of `preferred` that the project carries, matched exactly and then
 * by language alone (`ru-RU` takes `ru`, `pt` takes `pt-BR` only if nothing
 * closer exists), or `fallback`.
 */
export function matchLocale(
  preferred: readonly string[],
  supported: readonly string[],
  fallback: string,
): string {
  const normalise = (tag: string) => tag.replace(/_/g, '-').toLowerCase();
  const byTag = new Map(supported.map((tag) => [normalise(tag), tag] as const));
  const language = (tag: string) => normalise(tag).split('-')[0] ?? '';

  for (const tag of preferred) {
    const exact = byTag.get(normalise(tag));
    if (exact !== undefined) return exact;
    const base = byTag.get(language(tag));
    if (base !== undefined) return base;
    const sibling = supported.find((candidate) => language(candidate) === language(tag));
    if (sibling !== undefined) return sibling;
  }
  return fallback;
}
