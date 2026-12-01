# Changelog

Versions follow `contract/RELEASING.md`: every Localaze SDK releases together, at the same version.

## 0.2.1 — 2026-12-01

- The `localaze-generate` path in `package.json` no longer starts with `./`, which npm 11 corrected with a warning at every publish. The command works the same.

## 0.2.0 — 2026-12-01

First public release, at 0.2.0 with the Dart, Swift and Kotlin SDKs.

- `npx localaze-generate`: typed accessors and catalogs from a published release, per `contract/generator-contract.md`.
