# Changelog

Versions follow `contract/RELEASING.md`: every Localaze SDK releases together, at the same version.

## 0.4.0 — 2026-12-07

- Re-exports `createLocaleMatcher` and `LocaleMatchOptions` from `@localaze/core`, whose `matchLocale` now follows the contract's rule for choosing a locale (section 13) and takes aliases for an app's own language codes.

## 0.3.0 — 2026-12-01

- `webStorage` removes a cache entry left by 0.2.1, which is no longer read now that the cache is namespaced per configuration (see `@localaze/core`). After upgrading, the first load starts from the bundled catalog.

## 0.2.1 — 2026-12-01

- The README is the package's page on npm: what it is for, a recording of Localaze at work, install and a first use. No code changes.

## 0.2.0 — 2026-12-01

First public release, at 0.2.0 with the Dart, Swift and Kotlin SDKs.

- The browser over `@localaze/core`: a `localStorage` cache (`webStorage`, `webConfig`) that keeps nothing rather than failing where storage is blocked, `refreshWhenVisible`, and `browserLocale` from `navigator.languages`. Framework-agnostic.
