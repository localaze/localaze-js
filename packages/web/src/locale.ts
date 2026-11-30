/**
 * The browser's language.
 */
import { matchLocale } from '@localaze/core';

/** The browser's preferred languages, most preferred first; empty when unknown. */
export function browserLocaleTags(): readonly string[] {
  try {
    const nav = (globalThis as { navigator?: { languages?: readonly string[]; language?: string } }).navigator;
    if (nav?.languages && nav.languages.length > 0) return nav.languages;
    if (nav?.language) return [nav.language];
  } catch {
    // Fall through.
  }
  return [];
}

/**
 * The supported locale closest to the browser's preferences, or `fallback`.
 * Pass `Localaze.supportedLocales` and `Localaze.sourceLocale`.
 */
export function browserLocale(supported: readonly string[], fallback: string): string {
  return matchLocale(browserLocaleTags(), supported, fallback);
}
