<p align="center"><a href="https://localaze.com"><img src="https://raw.githubusercontent.com/localaze/localaze-contract/main/assets/localaze.png" alt="Localaze" width="56" height="56"></a></p>

# @localaze/web

Localaze in the browser, with any framework or none: typed translations, a `localStorage` cache, a refresh when the tab comes back into view, and the browser's language. React apps add [`@localaze/react`](https://www.npmjs.com/package/@localaze/react).

[![npm](https://img.shields.io/npm/v/@localaze/web)](https://www.npmjs.com/package/@localaze/web) [![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](https://github.com/localaze/localaze-js/blob/main/LICENSE)

<p align="center"><img src="https://raw.githubusercontent.com/localaze/localaze-contract/main/assets/over-the-air.gif" alt="A wording fix in the Localaze web app reaches an installed app moments after it is released, with no new build" width="760"></p>

- **Your compiler checks translations.** Each key is a typed accessor; a plural cannot be called without its count, and generation fails while a translation is missing.
- **Fix a word without an app release.** Publish a release in Localaze and installed apps pick up the new wording over the air, checked against the signature the app was built with.
- **It never crashes your app.** A failed fetch or a bad payload leaves the text the app already has; a fresh install renders the bundled catalog.
- **Set up by your AI assistant.** Localaze is an MCP server: connect Claude Code, Claude, Cursor, VS Code or ChatGPT and ask it to localise your app.

## Install

```sh
npm install @localaze/web @localaze/core
npm install --save-dev @localaze/generator
```

Then generate the typed accessors from a release, with an integration key from Localaze:

```sh
npx localaze-generate --key "$LOCALAZE_KEY" --version 1.0.0
```

## Use

```ts
import { browserLocale, refreshWhenVisible, webConfig } from '@localaze/web';
import { Localaze } from './localaze.g';

const t = Localaze.forLocale(
  browserLocale(Localaze.supportedLocales, Localaze.sourceLocale),
  webConfig({ apiKey: 'lz_...' }),
);

t.cartItems({ count: 2 });   // "2 drinks in your bag"
t.cartItems();               // compile error: count is required

t.runtime.subscribe(draw);                       // redraw when a catalog is applied
refreshWhenVisible(() => t.runtime.update());    // check for a newer release
```



Everything else (generating, configuration, updates, errors) is in the [repository README](https://github.com/localaze/localaze-js#readme).

[localaze.com](https://localaze.com) · [Guide](https://localaze.com/guide) · [REST API](https://localaze.com/docs/api) · MIT licensed
