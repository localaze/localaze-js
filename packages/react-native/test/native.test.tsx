import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const appState = vi.hoisted(() => {
  const listeners = new Set<(state: string) => void>();
  return {
    currentState: 'active' as string,
    addEventListener: (_type: 'change', listener: (state: string) => void) => {
      listeners.add(listener);
      return { remove: () => listeners.delete(listener) };
    },
    emit(state: string) {
      this.currentState = state;
      for (const listener of [...listeners]) listener(state);
    },
    get listenerCount() {
      return listeners.size;
    },
  };
});

vi.mock('react-native', () => ({ AppState: appState }));

import { LocalazeRuntime, LocalazeSignature } from '@localaze/core';

import { asyncStorage, deviceLocale, LocalazeController, LocalazeProvider, nativeConfig, useLocalaze, watchForeground } from '../src';
import { loader } from '../src/async-storage';

afterEach(cleanup);

const signature = LocalazeSignature.of([['greeting', []]]);
const catalog = (version: string, text: string) =>
  JSON.stringify({ version, messages: { greeting: { selectors: [], params: [], variants: { '*': [{ text }] } } } });

function translations(locale: string, transport: { get: (url: string) => Promise<{ status: number; body?: string }> }) {
  const runtime = new LocalazeRuntime({
    locale,
    config: { apiKey: 'k', transport },
    signature,
    compiledIn: catalog('1.0.0', 'hello'),
  });
  return {
    runtime,
    get greeting() {
      return runtime.render('greeting');
    },
  };
}

describe('@localaze/react-native', () => {
  it('stores the cache in AsyncStorage 3 under its own database', async () => {
    const data = new Map<string, string>();
    const databases: string[] = [];
    vi.spyOn(loader, 'load').mockReturnValue({
      createAsyncStorage: (name) => {
        databases.push(name);
        return { getItem: async (k) => data.get(k) ?? null, setItem: async (k, v) => void data.set(k, v) };
      },
    });
    const storage = asyncStorage();
    expect(databases).toEqual(['localaze']);
    expect(await storage.writeCache('ru', '{"a":1}')).toBe(true);
    expect(await storage.readCache('ru')).toBe('{"a":1}');
    expect(await storage.readAsset('ru')).toBeNull();
    vi.restoreAllMocks();
  });

  it('falls back to the AsyncStorage 1 and 2 default export', async () => {
    const data = new Map<string, string>();
    vi.spyOn(loader, 'load').mockReturnValue({
      default: { getItem: async (k) => data.get(k) ?? null, setItem: async (k, v) => void data.set(k, v) },
    });
    const storage = asyncStorage({ namespace: 'app', assets: { az: { version: '1.0.0', messages: {} } } });
    await storage.writeCache('az', 'x');
    expect([...data.keys()]).toEqual(['app:catalog:az']);
    expect(await storage.readAsset('az')).toBe('{"version":"1.0.0","messages":{}}');
    vi.restoreAllMocks();
  });

  it('keeps nothing, and still serves assets, without AsyncStorage installed', async () => {
    vi.spyOn(loader, 'load').mockReturnValue(null);
    expect(await asyncStorage().writeCache('az', 'x')).toBe(false);
    const withAssets = asyncStorage({ assets: { az: 'bundled' } });
    expect(await withAssets.readAsset('az')).toBe('bundled');
    expect(await withAssets.readCache('az')).toBeNull();
    expect(await withAssets.writeCache('az', 'x')).toBe(false);
    expect(nativeConfig({ apiKey: 'k' }).storage).toBeDefined();
    vi.restoreAllMocks();
  });

  it('a storage that throws reads as nothing', async () => {
    vi.spyOn(loader, 'load').mockReturnValue({
      default: {
        getItem: () => Promise.reject(new Error('disk')),
        setItem: () => Promise.reject(new Error('disk')),
      },
    });
    const storage = asyncStorage();
    expect(await storage.readCache('az')).toBeNull();
    expect(await storage.writeCache('az', 'x')).toBe(false);
    vi.restoreAllMocks();
  });

  it('notices a return from the background, and ignores inactive flickers', () => {
    const calls: string[] = [];
    const stop = watchForeground(appState, () => calls.push('fg'));
    appState.emit('inactive');
    appState.emit('active');
    expect(calls).toEqual([]);
    appState.emit('background');
    appState.emit('active');
    expect(calls).toEqual(['fg']);
    stop();
    appState.emit('background');
    appState.emit('active');
    expect(calls).toEqual(['fg']);
  });

  it('refreshes on foreground and can apply the pending catalog there', async () => {
    let version = '1.0.0';
    const transport = {
      get: async (url: string) =>
        url.includes('/version')
          ? { status: 200, body: JSON.stringify({ version }) }
          : { status: 200, body: catalog(version, `hello ${version}`) },
    };
    const controller = new LocalazeController({
      create: (locale) => translations(locale, transport),
      initialLocale: 'en',
      supportedLocales: ['en'],
    });
    function Greeting() {
      return <span data-testid="greeting">{useLocalaze<ReturnType<typeof translations>>().greeting}</span>;
    }
    render(
      <LocalazeProvider controller={controller} autoUpdate={false} applyPendingOnForeground>
        <Greeting />
      </LocalazeProvider>,
    );
    expect(appState.listenerCount).toBe(1);

    version = '1.0.1';
    await act(async () => {
      appState.emit('background');
      appState.emit('active');
      await vi.waitFor(() => expect(controller.getSnapshot().hasPending).toBe(true));
    });
    expect(screen.getByTestId('greeting').textContent).toBe('hello');

    await act(async () => {
      appState.emit('background');
      appState.emit('active');
    });
    expect(screen.getByTestId('greeting').textContent).toBe('hello 1.0.1');

    cleanup();
    expect(appState.listenerCount).toBe(0);
  });

  it('picks the supported locale closest to the device', () => {
    const spy = vi.spyOn(Intl, 'DateTimeFormat').mockImplementation(function () {
      return { resolvedOptions: () => ({ locale: 'ru-RU' }) } as Intl.DateTimeFormat;
    });
    expect(deviceLocale(['az', 'ru'], 'az')).toBe('ru');
    spy.mockImplementation(() => {
      throw new Error('no Intl');
    });
    expect(deviceLocale(['az', 'ru'], 'az')).toBe('az');
    spy.mockRestore();
  });
});
