# Changelog

Versions follow `contract/RELEASING.md`: every Localaze SDK releases together, at the same version.

## 0.4.0 — 2026-12-07

- No changes of its own. Released with every Localaze SDK at one version.

## 0.3.0 — 2026-12-01

- Generation fails, naming the value, when `sourceLanguage` or a manifest language does not match the platform's tag pattern `^[a-z]{2}(-[A-Za-z0-9]{2,8})*$`, or when `sourceLanguage` is not among the languages. Every catalog path is resolved and refused unless it is inside `--assets`, so no server-supplied value decides where a file is written. Plural resolver names keep only ASCII letters and digits.
- `--base-url` must be `https`, except to localhost, 127.0.0.1, ::1 or 10.0.2.2; the check runs before any request. A redirect to another origin is not followed, a response over 5 MiB is refused, and the 30-second timeout covers the body.
- Generated string literals escape U+200B–U+200F, U+202A–U+202E and U+2066–U+2069, and comments drop them, so a translation cannot hide bidirectional or zero-width characters in the generated file. The fixture's golden output is unchanged; a project whose text contains such characters sees them escaped in its next diff.
- `LOCALAZE_KEY` is documented as the way to pass the key in CI; `--key` still wins when both are set.

## 0.2.1 — 2026-12-01

- The `localaze-generate` path in `package.json` no longer starts with `./`, which npm 11 corrected with a warning at every publish. The command works the same.

## 0.2.0 — 2026-12-01

First public release, at 0.2.0 with the Dart, Swift and Kotlin SDKs.

- `npx localaze-generate`: typed accessors and catalogs from a published release, per `contract/generator-contract.md`.
