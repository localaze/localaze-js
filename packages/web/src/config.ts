/**
 * Defaults for the browser.
 */
import type { LocalazeConfig } from '@localaze/core';

import { webStorage, type WebStorageOptions } from './storage';

/**
 * `config` with the browser's defaults filled in: the cache in `localStorage`.
 * Everything else is the contract's default, and `fetch` is the transport.
 *
 * ```ts
 * const config = webConfig({ apiKey: 'lz_...' }, { assets: { az, ru } });
 * ```
 */
export function webConfig(config: LocalazeConfig, storage: WebStorageOptions = {}): LocalazeConfig {
  return config.storage === undefined ? { ...config, storage: webStorage(storage) } : config;
}
