<p align="center"><a href="https://localaze.com"><img src="https://raw.githubusercontent.com/localaze/localaze-contract/main/assets/localaze.png" alt="Localaze" width="56" height="56"></a></p>

# @localaze/generator

`npx localaze-generate` writes your app's typed accessors and bundled catalogs from a published Localaze release. It fails, naming every gap, while a translation is missing, so an untranslated key never reaches a screen.

[![npm](https://img.shields.io/npm/v/@localaze/generator)](https://www.npmjs.com/package/@localaze/generator) [![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](https://github.com/localaze/localaze-js/blob/main/LICENSE)

<p align="center"><img src="https://raw.githubusercontent.com/localaze/localaze-contract/main/assets/over-the-air.gif" alt="A wording fix in the Localaze web app reaches an installed app moments after it is released, with no new build" width="760"></p>

- **Your compiler checks translations.** Each key is a typed accessor; a plural cannot be called without its count, and generation fails while a translation is missing.
- **Fix a word without an app release.** Publish a release in Localaze and installed apps pick up the new wording over the air, checked against the signature the app was built with.
- **It never crashes your app.** A failed fetch or a bad payload leaves the text the app already has; a fresh install renders the bundled catalog.
- **Set up by your AI assistant.** Localaze is an MCP server: connect Claude Code, Claude, Cursor, VS Code or ChatGPT and ask it to localise your app.

## Install

```sh
npm install --save-dev @localaze/generator
```

## Use

```sh
LOCALAZE_KEY=... npx localaze-generate --version 1.0.0
# Generated src/localaze.g.ts from 1.0.0 (staging): 7 keys, 3 languages. Catalogs in assets/localaze/.
```

| Option | Default |
|---|---|
| `--key` | `LOCALAZE_KEY` from the environment, which keeps the key out of the process list; `--key` wins when both are set |
| `--version` | The environment's live release; pin it in a build |
| `--base-url` | `https://localaze.com`; a self-hosted installation passes its own. Must be `https`, except to localhost, 127.0.0.1, ::1 or 10.0.2.2 |
| `--out` | `src/localaze.g.ts` |
| `--assets` | `assets/localaze` |

Commit both outputs. Node 22+ runs the generator; the generated file needs TypeScript 5+.

Everything else (generating, configuration, updates, errors) is in the [repository README](https://github.com/localaze/localaze-js#readme).

[localaze.com](https://localaze.com) · [Guide](https://localaze.com/guide) · [REST API](https://localaze.com/docs/api) · MIT licensed
