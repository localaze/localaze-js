# Changelog

Versions follow `contract/RELEASING.md`: every Localaze SDK releases together, at the same version.

## Unreleased

First public release, at 0.2.0 with the Dart, Swift and Kotlin SDKs.

- The browser over `@localaze/core`: a `localStorage` cache (`webStorage`, `webConfig`) that keeps nothing rather than failing where storage is blocked, `refreshWhenVisible`, and `browserLocale` from `navigator.languages`. Framework-agnostic.
