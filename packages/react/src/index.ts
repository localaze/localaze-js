/**
 * React binding for the Localaze runtime: a provider, hooks, and a controller
 * that re-renders the tree when the locale changes or a catalog is applied.
 *
 * Depends on `@localaze/core`, never the reverse.
 */
export {
  LocalazeController,
  type LocalazeControllerOptions,
  type LocalazeState,
  type LocalazeTranslations,
} from './controller';
export {
  LocalazeProvider,
  useLocalaze,
  useLocalazeController,
  useLocalazeState,
  type LocalazeProviderProps,
} from './provider';

// Re-exported so an app configuring the SDK needs one import.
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
