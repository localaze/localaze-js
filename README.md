<p align="center">
  <a href="https://localaze.com"><img src="https://raw.githubusercontent.com/localaze/localaze-contract/main/assets/localaze.png" alt="Localaze" width="72" height="72"></a>
</p>

<h1 align="center">Localaze for JavaScript</h1>

Typed, over-the-air translations for web pages, React and React Native apps. A translation is a typed accessor that the compiler checks, a plural message cannot be called without its count, and a translation outage can never crash the app.

[![CI](https://github.com/localaze/localaze-js/actions/workflows/ci.yml/badge.svg)](https://github.com/localaze/localaze-js/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/@localaze/core?label=npm)](https://www.npmjs.com/org/localaze)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
![TypeScript 5+](https://img.shields.io/badge/typescript-5%2B-3178C6)

<p align="center">
  <img src="https://raw.githubusercontent.com/localaze/localaze-contract/main/assets/web-app.gif" alt="A web page built with Localaze 0.4.0, in the browser beside its code and a terminal. Release 1.0.1 rewords the checkout button, and the running app shows Order for pickup. Release 2.0.0 gives order.ready a third parameter, counter: the platform marks it major, and the app refuses it and keeps working. Pulling 2.0.0 makes the call site a compile error, Property 'counter' is missing, and once the argument is passed the app shows: Sam, your flat white is ready at counter 3" width="880">
</p>

<p align="center"><a href="https://localaze.com"><b>localaze.com</b></a> · <a href="https://localaze.com/guide">Guide</a> · <a href="https://localaze.com/docs/api">REST API</a> · <a href="https://github.com/localaze">All SDKs</a></p>

```tsx
const t = useT();
<Text>{t.inboxUnread({ count: 3 })}</Text>   // "У вас 3 сообщения"
<Text>{t.authSignOut}</Text>                 // a key with no parameters is a property
t.inboxUnread({})                            // compile error: count is required
```

Pure JavaScript: it works in any browser, in Expo Go, and needs no native build. MIT licensed.

| Package | What it is |
|---|---|
| [`@localaze/react-native`](packages/react-native) | The one to install in a React Native or Expo app. Everything below, plus an AsyncStorage cache, a refresh when the app returns from the background, and the device locale |
| [`@localaze/web`](packages/web) | The one to install in a web page, with any framework or none: a `localStorage` cache, a refresh when the tab comes back into view, and the browser's language |
| [`@localaze/react`](packages/react) | Provider and hooks for React, re-rendering when the locale changes or a catalog is applied. With `@localaze/web` on the web |
| [`@localaze/core`](packages/core) | The runtime, with no platform dependency: fetching, checking, caching and rendering catalogs. Generated code imports it |
| [`@localaze/generator`](packages/generator) | `npx localaze-generate`: writes the typed accessors from a published release |

**Requires** a browser with `fetch` (every current one), React Native 0.74+ or React 18+ where used, TypeScript 5+ for the generated file, and Node 22+ to run the generator.

## See it work

**Let your AI assistant set it up.** Localaze is an MCP server. Connect Claude Code, Claude, Cursor, VS Code or
ChatGPT with your own sign-in and ask it to localise your app: it creates the project and the keys, writes every
plural form each language needs, releases, and hands you a key for this SDK. Your link is in Localaze under
*Workspace → Connect your AI*.

```sh
claude mcp add --transport http localaze <your link>
```

<p align="center">
  <img src="https://raw.githubusercontent.com/localaze/localaze-contract/main/assets/ai-setup.gif" alt="An AI assistant connected over MCP creates a project, adds German and Spanish, creates six keys, translates and confirms them, and releases, while the Localaze web app fills up beside it" width="880">
</p>

**Fix a word in Localaze, and installed apps update.** Edit it, confirm it and release: apps take the new wording on their next check, with no store review and no rebuild. The recording shows the web app beside a page built with the web SDK; every SDK takes updates the same way.

<p align="center">
  <img src="https://raw.githubusercontent.com/localaze/localaze-contract/main/assets/over-the-air.gif" alt="A wording fix in the Localaze web app: edited, confirmed and released, and an installed app built with the SDK shows the new text moments later" width="880">
</p>

**Your compiler checks translations.** Generation fails while a translation is missing, and a mistake in a call
site is a compile error, not a blank screen. The recording shows TypeScript.

<p align="center">
  <img src="https://raw.githubusercontent.com/localaze/localaze-contract/main/assets/type-safety.gif" alt="The generator refuses a release with two missing translations, then succeeds; calling a plural accessor without its count, and misspelling an accessor, are compile errors" width="880">
</p>

## Install

```sh
# a web page
npm install @localaze/web @localaze/core
npm install @localaze/react          # if it is a React app

# React Native or Expo
npm install @localaze/react-native @localaze/core
npx expo install @react-native-async-storage/async-storage   # optional: keeps updates across launches
npm install --save-dev @localaze/generator
```

Without AsyncStorage everything works, and an update lasts until the app closes.

Every app: `npm install --save-dev @localaze/generator`.

## Generate

```sh
LOCALAZE_KEY=... npx localaze-generate --version 1.4.0
```

This writes `src/localaze.g.ts`, with one typed accessor per key, and `assets/localaze/<language>.json`. Commit both. **Pin `--version` in a build**: generation then always produces the same file, and the app ships with a known release. Generation fails, naming every problem, when a translation is missing (`--allow-gaps` to generate anyway), when two keys would produce the same accessor, or when a key collides with a reserved name.

| Option | Default |
|---|---|
| `--key` | `LOCALAZE_KEY` from the environment, which keeps the key out of the process list; `--key` wins when both are set |
| `--version` | The environment's live release |
| `--base-url` | `https://localaze.com`. A self-hosted installation passes its own address |
| `--out` | `src/localaze.g.ts` |
| `--assets` | `assets/localaze` |
| `--manifest`, `--catalogs` | Generate offline from saved files instead of the server |

Add `src/localaze.g.ts` to `.prettierignore` and your linter's ignore list: it is generated, deterministic, and reviewed as a diff.

## Use in React Native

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

`deviceLocale` reads the language from `Intl`, without a native module. iOS reports only the languages an app declares, so list yours: in Expo, `"ios": { "infoPlist": { "CFBundleLocalizations": ["az", "ru"] } }` in `app.json`. (Expo Go declares only English, so there it falls back to the source language.) For the device's full preference list, pass `expo-localization`'s `getLocales()` tags to `matchLocale`. When a language comes from your own data spelt your own way, such as `AZE` in a database, give `matchLocale` aliases: `matchLocale([stored], Localaze.supportedLocales, Localaze.sourceLocale, { aliases: { AZE: 'az', RUS: 'ru' } })`.

`controller.setLocale('ru')` switches language without a restart. `useLocalazeState()` gives the locale, the release rendering (`version`), the last fetch's outcome, and whether a catalog is waiting.

## Use in a web page

Without a framework, the runtime's `subscribe` says when to redraw:

```ts
import { browserLocale, refreshWhenVisible, webConfig } from '@localaze/web';
import az from '../assets/localaze/az.json';
import ru from '../assets/localaze/ru.json';
import { Localaze } from './localaze.g';

const t = Localaze.forLocale(
  browserLocale(Localaze.supportedLocales, Localaze.sourceLocale),
  webConfig({ apiKey: 'lz_...' }, { assets: { az, ru } }),   // the localStorage cache
);

const draw = () => { document.querySelector('#sign-out')!.textContent = t.authSignOut; };
t.runtime.subscribe(draw);                         // a catalog was applied
await t.runtime.load();                            // what an earlier visit cached
draw();
void t.runtime.update();                           // anything newer?
refreshWhenVisible(() => t.runtime.update());      // and when the tab comes back
```

An update is checked and saved to `localStorage`, and applied on the next page load, or on `t.runtime.applyPending()`. Where storage is blocked (Safari with storage off, a sandboxed iframe, a server render) nothing is cached and the bundled text renders. Vue, Svelte, Angular or Lit call `subscribe` the same way.

**React on the web** uses the React Native code above with two imports changed: `LocalazeController`, `LocalazeProvider` and `useLocalaze` come from `@localaze/react`, and the config from `@localaze/web`:

```tsx
import { LocalazeController, LocalazeProvider, useLocalaze } from '@localaze/react';
import { browserLocale, webConfig } from '@localaze/web';

const config = webConfig({ apiKey: 'lz_...' }, { assets: { az, ru } });
const controller = new LocalazeController({
  create: (locale) => Localaze.forLocale(locale, config),
  initialLocale: browserLocale(Localaze.supportedLocales, Localaze.sourceLocale),
  supportedLocales: Localaze.supportedLocales,
});
```

**Which websites may use the key** is a workspace setting in Localaze: *Workspace, Web origins*. Any website by default; an owner or admin can list origins (`https://app.example.com`, `https://*.example.com`, `http://localhost:5173`) or allow none. A page on an origin the workspace refuses gets a 403 that names the origin and the setting, and `onDiagnostic` reports it. Apps on a device and servers are never affected.

**The integration key is in the page.** That is the same as inside a mobile app, and it is fine: an integration key only reads the releases its environment has published. Never put an API token with write access in a web page.

**Server rendering.** Importing the packages touches no browser global, so a Next.js or Remix server can render with the compiled-in and bundled text. Fetching and caching happen in the browser.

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
| `baseUrl` | `https://localaze.com`. A self-hosted installation sets its own address. Must be `https`, except `http` to localhost, 127.0.0.1, ::1 or 10.0.2.2; any other is reported and nothing is fetched |
| `policy` | `LocalazeUpdatePolicy.minorAndPatch` |
| `timeout` | 10 000 ms |
| `applyImmediately` | `false`: a new catalog applies on next launch, or on `applyPending()` |
| `dateFormatter` | ISO-8601 UTC, identical on every platform. Pass your own, for example `(d) => d.toLocaleDateString(locale)` |
| `onDiagnostic` | Nothing |
| `transport` | `fetch` |
| `storage` | None in `@localaze/core` (session only); AsyncStorage through `nativeConfig`; `localStorage` through `webConfig` |

**Asset path.** JavaScript cannot read a file shipped inside the app without a native module, so the bundled level is opt-in: `asyncStorage({ assets: { az: require('./assets/localaze/az.json') } })`. Without it, the catalog compiled into `localaze.g.ts` is the floor, which is what it exists for.

## Examples

Both run against the contract's stub server, which can offer a patch, a minor, a major, or a catalog with a retyped parameter on demand. Start it first, with `npm run stub-server` in either (it needs Dart).

- [`examples/web-app`](examples/web-app): a plain web page, Vite and no framework. `npm run dev`, then open http://localhost:5180.
- [`examples/expo-app`](examples/expo-app): React Native with Expo. `npm run ios`, `android` or `web`.

## Developing

```sh
git clone --recurse-submodules https://github.com/localaze/localaze-js
npm install
npm run verify           # conformance coverage, typecheck, tests, build
```

`contract/` is [`localaze-contract`](https://github.com/localaze/localaze-contract): the runtime and generator contracts, the shared fixtures, and the conformance cases. Releasing is described in `contract/RELEASING.md`.
