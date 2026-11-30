/**
 * Defaults for React Native.
 */
import type { LocalazeConfig } from '@localaze/core';

import { asyncStorage } from './async-storage';

/**
 * `config` with React Native's defaults filled in: the cache in AsyncStorage
 * when it is installed. Everything else is the contract's default.
 *
 * ```ts
 * const config = nativeConfig({ apiKey: 'lz_...' });
 * ```
 */
export function nativeConfig(config: LocalazeConfig): LocalazeConfig {
  return config.storage === undefined ? { ...config, storage: asyncStorage() } : config;
}
