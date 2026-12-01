<p align="center"><a href="https://localaze.com"><img src="https://raw.githubusercontent.com/localaze/localaze-contract/main/assets/localaze.png" alt="Localaze" width="56" height="56"></a></p>

# @localaze/react-native

Localaze for React Native and Expo: typed translations, an AsyncStorage cache, a refresh when the app returns to the foreground, and the device locale. Pure JavaScript, so it works in Expo Go with no native build.

[![npm](https://img.shields.io/npm/v/@localaze/react-native)](https://www.npmjs.com/package/@localaze/react-native) [![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](https://github.com/localaze/localaze-js/blob/main/LICENSE)

<p align="center"><img src="https://raw.githubusercontent.com/localaze/localaze-contract/main/assets/over-the-air.gif" alt="A wording fix in the Localaze web app reaches an installed app moments after it is released, with no new build" width="760"></p>

- **Your compiler checks translations.** Each key is a typed accessor; a plural cannot be called without its count, and generation fails while a translation is missing.
- **Fix a word without an app release.** Publish a release in Localaze and installed apps pick up the new wording over the air, checked against the signature the app was built with.
- **It never crashes your app.** A failed fetch or a bad payload leaves the text the app already has; a fresh install renders the bundled catalog.
- **Set up by your AI assistant.** Localaze is an MCP server: connect Claude Code, Claude, Cursor, VS Code or ChatGPT and ask it to localise your app.

## Install

```sh
npm install @localaze/react-native @localaze/core
npx expo install @react-native-async-storage/async-storage   # optional: keeps updates across launches
npm install --save-dev @localaze/generator
```

Then generate the typed accessors from a release, with an integration key from Localaze:

```sh
npx localaze-generate --key "$LOCALAZE_KEY" --version 1.0.0
```

## Use

```tsx
import { deviceLocale, LocalazeController, LocalazeProvider, nativeConfig, useLocalaze } from '@localaze/react-native';
import { Localaze } from './src/localaze.g';

const config = nativeConfig({ apiKey: 'lz_...' });
const controller = new LocalazeController({
  create: (locale) => Localaze.forLocale(locale, config),
  initialLocale: deviceLocale(Localaze.supportedLocales, Localaze.sourceLocale),
  supportedLocales: Localaze.supportedLocales,
});

function Bag() {
  const t = useLocalaze<Localaze>();
  return <Text>{t.cartItems({ count: 2 })}</Text>;   // without count: a compile error
}

export default function App() {
  return <LocalazeProvider controller={controller}><Bag /></LocalazeProvider>;
}
```

A newer release is checked, cached and applied on the next launch, so text never changes under someone mid-screen; `controller.applyPending()` applies it sooner.

Everything else (generating, configuration, updates, errors) is in the [repository README](https://github.com/localaze/localaze-js#readme).

[localaze.com](https://localaze.com) · [Guide](https://localaze.com/guide) · [REST API](https://localaze.com/docs/api) · MIT licensed
