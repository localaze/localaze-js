# Localaze for React Native and React

Typed, over-the-air translations for React Native and React apps. A translation is a typed accessor that the compiler checks, a plural message cannot be called without its count, and a translation outage can never crash the app.

```tsx
const t = useT();
<Text>{t.inboxUnread({ count: 3 })}</Text>   // "У вас 3 сообщения"
<Text>{t.authSignOut}</Text>                 // a key with no parameters is a property
t.inboxUnread({})                            // compile error: count is required
```

Pure JavaScript: it works in Expo Go and needs no native build. MIT licensed.

| Package | What it is |
|---|---|
| [`@localaze/react-native`](packages/react-native) | The one to install in a React Native or Expo app. Everything below, plus an AsyncStorage cache, a refresh when the app returns from the background, and the device locale |
| [`@localaze/react`](packages/react) | Provider and hooks for React on the web, re-rendering when the locale changes or a catalog is applied |
| [`@localaze/core`](packages/core) | The runtime, with no platform dependency: fetching, checking, caching and rendering catalogs. Generated code imports it |
| [`@localaze/generator`](packages/generator) | `npx localaze-generate`: writes the typed accessors from a published release |

**Requires** React Native 0.74+ or React 18+, TypeScript 5+ for the generated file, and Node 22+ to run the generator.

## Install

```sh
npm install @localaze/react-native @localaze/core
npx expo install @react-native-async-storage/async-storage   # optional: keeps updates across launches
npm install --save-dev @localaze/generator
```

Without AsyncStorage everything works, and an update lasts until the app closes.

## Generate

```sh
npx localaze-generate --key "$LOCALAZE_KEY" --version 1.4.0
```

This writes `src/localaze.g.ts`, with one typed accessor per key, and `assets/localaze/<language>.json`. Commit both. **Pin `--version` in a build**: generation then always produces the same file, and the app ships with a known release. Generation fails, naming every problem, when a translation is missing (`--allow-gaps` to generate anyway), when two keys would produce the same accessor, or when a key collides with a reserved name.

| Option | Default |
|---|---|
| `--key` | `LOCALAZE_KEY` from the environment |
| `--version` | The environment's live release |
| `--base-url` | `https://localaze.com`. A self-hosted installation passes its own address |
| `--out` | `src/localaze.g.ts` |
| `--assets` | `assets/localaze` |
| `--manifest`, `--catalogs` | Generate offline from saved files instead of the server |

Add `src/localaze.g.ts` to `.prettierignore` and your linter's ignore list: it is generated, deterministic, and reviewed as a diff.

## Use

```tsx
import {
  deviceLocale, LocalazeController, LocalazeProvider, nativeConfig, useLocalaze,
} from '@localaze/react-native';
import { Localaze } from './src/localaze.g';

const config = nativeConfig({ apiKey: 'lz_...' });   // the AsyncStorage cache, when installed

const controller = new LocalazeController({
  create: (locale) => Localaze.forLocale(locale, config),
  initialLocale: deviceLocale(Localaze.supportedLocales, Localaze.sourceLocale),
  supportedLocales: Localaze.supportedLocales,
});

export const useT = () => useLocalaze<Localaze>();

export default function App() {
  return (
    <LocalazeProvider controller={controller}>
      <Home />
    </LocalazeProvider>
  );
}

function Home() {
  const t = useT();
  return <Text>{t.authWelcome({ name: 'Ayan' })}</Text>;
}
```

On mount the provider reads the cache and asks the server whether there is anything newer, and it asks again each time the app returns from the background. A newer catalog is checked, cached, and **applied on the next launch**, so text never changes under someone mid-screen. To apply it sooner, call `controller.applyPending()` at a moment of your choosing, or pass `applyPendingOnForeground` to the provider.

`deviceLocale` reads the language from `Intl`, without a native module. iOS reports only the languages an app declares, so list yours: in Expo, `"ios": { "infoPlist": { "CFBundleLocalizations": ["az", "ru"] } }` in `app.json`. (Expo Go declares only English, so there it falls back to the source language.) For the device's full preference list, pass `expo-localization`'s `getLocales()` tags to `matchLocale`.

`controller.setLocale('ru')` switches language without a restart. `useLocalazeState()` gives the locale, the release rendering (`version`), the last fetch's outcome, and whether a catalog is waiting.

For React on the web, the same code works with `@localaze/react`. Its default storage keeps nothing, so pass `storage: keyValueStorage(...)` over `localStorage` to persist updates.

## What it guarantees

These hold on every Localaze SDK (Dart, Swift, Kotlin and this one), and the shared contract's conformance suite checks them here on every commit.

- **No public API throws or rejects.** Every failure reaches `onDiagnostic` (default: nothing) and the app keeps the text it had.
- **An update is checked before it is used.** The policy decides which versions are taken: `minorAndPatch` (the default), `patchOnly`, `none`, or `LocalazeUpdatePolicy.range({ from, to })`. A major release is never taken. Then the catalog must still fit the generated code, every key and every parameter's name and type, or it is refused whole.
- **Text resolves key by key**, from the newest level that has it: the applied update, the cache, the bundled asset, then the catalog compiled into `localaze.g.ts`. A fresh install with no network still has every string.
- **No MessageFormat parser and no CLDR data ship to the device.** The server resolves messages, and the generator compiles each language's plural rules into the generated file.

## Configuration

| Option | Default |
|---|---|
| `apiKey` | **Required.** The integration key, which carries the project and environment |
| `baseUrl` | `https://localaze.com`. A self-hosted installation sets its own address |
| `policy` | `LocalazeUpdatePolicy.minorAndPatch` |
| `timeout` | 10 000 ms |
| `applyImmediately` | `false`: a new catalog applies on next launch, or on `applyPending()` |
| `dateFormatter` | ISO-8601 UTC, identical on every platform. Pass your own, for example `(d) => d.toLocaleDateString(locale)` |
| `onDiagnostic` | Nothing |
| `transport` | `fetch` |
| `storage` | None in `@localaze/core` (session only); AsyncStorage through `nativeConfig` |

**Asset path.** JavaScript cannot read a file shipped inside the app without a native module, so the bundled level is opt-in: `asyncStorage({ assets: { az: require('./assets/localaze/az.json') } })`. Without it, the catalog compiled into `localaze.g.ts` is the floor, which is what it exists for.

## Example

[`examples/expo-app`](examples/expo-app) runs against the contract's stub server, which can offer a patch, a minor, a major, or a catalog with a retyped parameter on demand:

```sh
cd examples/expo-app
npm run stub-server      # needs Dart
npm run ios              # or android, or web
```

## Developing

```sh
git clone --recurse-submodules https://github.com/localaze/localaze-react-native
npm install
npm run verify           # conformance coverage, typecheck, tests, build
```

`contract/` is [`localaze-contract`](https://github.com/localaze/localaze-contract): the runtime and generator contracts, the shared fixtures, and the conformance cases. Releasing is described in `contract/RELEASING.md`.
