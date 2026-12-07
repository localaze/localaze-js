/**
 * The Localaze runtime: typed, over-the-air translations that never throw.
 *
 * Pure TypeScript with no platform dependency. `@localaze/react` and
 * `@localaze/react-native` build on it; generated code imports it.
 */
export {
  emptyCatalog,
  parseCatalog,
  partsFor,
  parseParamType,
  type LocalazeCatalog,
  type LocalazeMessage,
  type LocalazeParam,
  type LocalazeParamType,
  type LocalazePart,
} from './catalog';
export { defaultBaseUrl, defaultTimeout, type LocalazeConfig } from './config';
export {
  idleFetchStatus,
  type LocalazeDiagnostic,
  type LocalazeFetchOutcome,
  type LocalazeFetchStatus,
} from './diagnostics';
export { createLocaleMatcher, matchLocale, type LocaleMatchOptions } from './locale';
export { fetchTransport } from './platform/fetch-transport';
export { localazeIsoUtc, localazeRender, type LocalazeArgs, type LocalazeDateFormatter } from './renderer';
export { LocalazeRuntime, type LocalazePluralResolver, type LocalazeRuntimeOptions } from './runtime';
export { LocalazeSignature } from './signature';
export { keyValueStorage, noStorage, type LocalazeStorage } from './storage';
export { failedResponse, type LocalazeResponse, type LocalazeTransport } from './transport';
export {
  compareVersions,
  LocalazeUpdatePolicy,
  parseVersion,
  versionAccepts,
  type LocalazeVersion,
} from './version';
