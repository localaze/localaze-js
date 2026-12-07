/**
 * Localaze in the browser: a `localStorage` cache, a refresh when the page
 * comes back into view, and the browser's language, over `@localaze/core`.
 *
 * Framework-agnostic: the runtime's `subscribe` tells any view layer when to
 * re-render. React apps add `@localaze/react` for a provider and hooks.
 */
export { webConfig } from './config';
export { browserLocale, browserLocaleTags } from './locale';
export { hasWebStorage, webStorage, type WebStorageLike, type WebStorageOptions } from './storage';
export { refreshWhenVisible, type DocumentLike } from './visibility';

export {
  keyValueStorage,
  LocalazeUpdatePolicy,
  createLocaleMatcher,
  matchLocale,
  type LocaleMatchOptions,
  noStorage,
  type LocalazeConfig,
  type LocalazeFetchOutcome,
  type LocalazeFetchStatus,
  type LocalazeResponse,
  type LocalazeRuntime,
  type LocalazeStorage,
  type LocalazeTransport,
} from '@localaze/core';
