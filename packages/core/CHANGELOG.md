# Changelog

Versions follow `contract/RELEASING.md`: every Localaze SDK releases together, at the same version.

## 0.4.0 — 2026-12-07

- `matchLocale` follows the contract's rule for choosing a locale (section 13): surrounding whitespace in a preferred tag is ignored, so `" ru "` takes `ru`. Every other result is unchanged.
- Aliases map an app's own codes to languages, such as `{ AZE: 'az' }` for a value stored in a database: `matchLocale(tags, supported, fallback, { aliases })`, or `createLocaleMatcher(supported, fallback, { aliases, onDiagnostic })` to check them once and match many times. An alias whose language the release does not carry is ignored and reported through `onDiagnostic`.
- A preferred tag that is not a string matches nothing instead of throwing.

## 0.3.0 — 2026-12-01

- An update downloads the version the policy accepted (`version=` is always sent) and is refused unless the catalog that arrives carries exactly that version.
- The cache belongs to one configuration: each entry is named `<namespace>-<language>`, the namespace a hash of the base URL and key, so a staging key's catalog never reaches a production build. **`LocalazeStorage.readCache` and `writeCache` now receive that entry name rather than the bare language**; a custom storage that stores under the name it is given needs no change. Entries written by 0.2.1 are not read, so the first launch after upgrading starts from the bundled catalog. `keyValueStorage` removes the old entry when the store has `removeItem`.
- A cached catalog older than the bundled one (or the compiled-in copy, with no asset) is ignored, so an app upgrade's newer text wins.
- `baseUrl` must be `https`, except `http` to localhost, 127.0.0.1, ::1 or 10.0.2.2. Any other is reported at construction and no request is made; nothing throws.
- The default transport does not follow a redirect to another origin, refuses a response body over 5 MiB, and its timeout covers reading the body.

## 0.2.1 — 2026-12-01

- The README is the package's page on npm: what it is for, a recording of Localaze at work, install and a first use. No code changes.

## 0.2.0 — 2026-12-01

First public release, at 0.2.0 with the Dart, Swift and Kotlin SDKs.

- The runtime: fetches, caches and applies catalogs under an update policy and a names-and-types signature check, renders messages, and never throws. Pure TypeScript; the default transport is `fetch`.
