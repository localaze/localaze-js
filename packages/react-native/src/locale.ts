/**
 * The device's language, without a native module.
 */
import { matchLocale } from '@localaze/core';

/**
 * The device locale as Hermes and JavaScriptCore report it through `Intl`, or
 * null when `Intl` is unavailable.
 */
export function deviceLocaleTag(): string | null {
  try {
    const tag = new Intl.DateTimeFormat().resolvedOptions().locale;
    return typeof tag === 'string' && tag !== '' ? tag : null;
  } catch {
    return null;
  }
}

/**
 * The supported locale closest to the device's, or `fallback`. Pass
 * `Localaze.supportedLocales` and `Localaze.sourceLocale`.
 *
 * iOS reports only languages the app declares in `CFBundleLocalizations`, so
 * an app lists its languages there (in Expo, `ios.infoPlist` in `app.json`).
 * `Intl` reports one locale; for the device's whole preference list, pass
 * `expo-localization`'s tags to `matchLocale`.
 */
export function deviceLocale(supported: readonly string[], fallback: string): string {
  const tag = deviceLocaleTag();
  return tag === null ? fallback : matchLocale([tag], supported, fallback);
}
