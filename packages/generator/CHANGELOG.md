# Changelog

Versions follow `contract/RELEASING.md`: every Localaze SDK releases together, at the same version.

## Unreleased

- The `localaze-generate` command is installed again. npm 11 dropped it from 0.2.0 at publish, because its path began with `./`; until this release, run it as `node node_modules/@localaze/generator/lib/bin.js`.

## 0.2.0 — 2026-12-01

First public release, at 0.2.0 with the Dart, Swift and Kotlin SDKs.

- `npx localaze-generate`: typed accessors and catalogs from a published release, per `contract/generator-contract.md`.
