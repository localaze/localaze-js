# Changelog

Versions follow `contract/RELEASING.md`: every Localaze SDK releases together, at the same version.

## 0.4.0 — 2026-12-07

- Re-exports `createLocaleMatcher` and `LocaleMatchOptions` from `@localaze/core`, whose `matchLocale` now follows the contract's rule for choosing a locale (section 13) and takes aliases for an app's own language codes.

## 0.3.0 — 2026-12-01

- No changes of its own. Depends on `@localaze/core` 0.2.2, whose updates are pinned to the accepted version, whose cache is namespaced per configuration, and which requires an `https` base URL.

## 0.2.1 — 2026-12-01

- The README is the package's page on npm: what it is for, a recording of Localaze at work, install and a first use. No code changes.

## 0.2.0 — 2026-12-01

First public release, at 0.2.0 with the Dart, Swift and Kotlin SDKs.

- `LocalazeProvider`, `useLocalaze`, `useLocalazeState` and `LocalazeController`: the tree re-renders when the locale changes or a catalog is applied.
