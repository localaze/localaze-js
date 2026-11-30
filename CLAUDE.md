# localaze-react-native

The Localaze SDK for React Native and React: four npm packages in one npm workspace.

**Read `contract/CLAUDE.md` first.** It holds the rules every Localaze SDK follows; this file records only what is specific to this one.

| | |
|---|---|
| Language | TypeScript 5.9 for development, strict, `noUncheckedIndexedAccess` |
| Baselines | React Native 0.74+, React 18+, TypeScript 5+ for generated code, Node 22+ for the generator |
| Packages | `@localaze/core`, `@localaze/react`, `@localaze/react-native`, `@localaze/generator` (`packages/`) |
| Build | `react-native-builder-bob`: ESM, CommonJS and types for the three runtime packages; `tsc` for the generator |
| Tests | Vitest. `npm run verify` runs everything CI runs |
| Example | `examples/expo-app`, against `contract/stub-server` |
| Published to | npm, scope `@localaze`, by `.github/workflows/release.yml` with trusted publishing and provenance |

## Rules specific to this SDK

- **`@localaze/core` imports nothing platform-specific.** `fetch` is reached only in `src/platform/`; the purity tests enforce it.
- **Dependencies point one way:** core ← react ← react-native. Core never imports React.
- **Pure JavaScript.** No native module, so the SDK runs in Expo Go. AsyncStorage stays an optional peer, required lazily inside `try`.
- **No `instanceof` across packages.** CommonJS and ESM copies can coexist in one app.
- **Maps, not objects, for anything keyed by content.** A key named `__proto__` must stay a key.
- **Every `contract/conformance.json` case is a test named by its id.** `npm run conformance` fails otherwise.
- **The generated file is API.** A change to `packages/generator/test/golden/localaze.g.ts` is a change every app sees in its diff; the changelog says so.

## Commits

Commit as `39755477+sharabiddin@users.noreply.github.com`, not a work address. The repository is public.
