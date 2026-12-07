/**
 * React Native binding for Localaze: everything `@localaze/react` has, plus an
 * AsyncStorage cache, a refresh on return from the background, and the device
 * locale. Pure JavaScript, so it works in Expo Go and needs no native build.
 */
export { asyncStorage, hasAsyncStorage, type AsyncStorageOptions } from './async-storage';
export { nativeConfig } from './config';
export { watchForeground, type AppStateLike } from './foreground';
export { deviceLocale, deviceLocaleTag } from './locale';
export { LocalazeProvider, type LocalazeProviderProps } from './provider';

export {
  LocalazeController,
  useLocalaze,
  useLocalazeController,
  useLocalazeState,
  type LocalazeControllerOptions,
  type LocalazeState,
  type LocalazeTranslations,
} from '@localaze/react';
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
