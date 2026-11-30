import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  browserLocale,
  browserLocaleTags,
  hasWebStorage,
  refreshWhenVisible,
  webConfig,
  webStorage,
  type DocumentLike,
} from '../src';

afterEach(() => {
  // Globals first: a test may have taken localStorage away.
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
});

describe('webStorage', () => {
  it('keeps a written catalog in localStorage, under its namespace', async () => {
    const storage = webStorage({ namespace: 'shop' });
    expect(await storage.writeCache('ru', '{"version":"1.0.1"}')).toBe(true);
    expect(localStorage.getItem('shop:catalog:ru')).toBe('{"version":"1.0.1"}');
    // A reload: a fresh instance reads what the last one wrote.
    expect(await webStorage({ namespace: 'shop' }).readCache('ru')).toBe('{"version":"1.0.1"}');
    expect(await webStorage({ namespace: 'other' }).readCache('ru')).toBeNull();
  });

  it('serves bundled catalogs given as imported JSON or as text', async () => {
    const storage = webStorage({ assets: { az: { version: '1.0.0' }, ru: '{"version":"1.0.0"}' } });
    expect(await storage.readAsset('az')).toBe('{"version":"1.0.0"}');
    expect(await storage.readAsset('ru')).toBe('{"version":"1.0.0"}');
    expect(await storage.readAsset('en')).toBeNull();
    expect(await storage.readAsset('__proto__')).toBeNull();
  });

  it('reports a full quota as a failed write, without throwing', async () => {
    const full = {
      getItem: () => null,
      setItem: () => {
        throw new DOMException('full', 'QuotaExceededError');
      },
    };
    expect(await webStorage({ storage: full }).writeCache('ru', '{}')).toBe(false);
  });

  it('keeps nothing where localStorage is blocked, and still serves bundled catalogs', async () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('blocked', 'SecurityError');
    });
    expect(hasWebStorage()).toBe(false);
    const storage = webStorage({ assets: { az: { version: '1.0.0' } } });
    expect(await storage.writeCache('az', '{}')).toBe(false);
    expect(await storage.readCache('az')).toBeNull();
    expect(await storage.readAsset('az')).toBe('{"version":"1.0.0"}');
    expect(await webStorage().readAsset('az')).toBeNull();
  });

  it('keeps nothing where there is no localStorage at all, as in a server render', async () => {
    vi.stubGlobal('localStorage', undefined);
    expect(hasWebStorage()).toBe(false);
    expect(await webStorage().writeCache('az', '{}')).toBe(false);
  });
});

describe('webConfig', () => {
  it('fills in the localStorage cache, and keeps a storage the app chose', () => {
    expect(webConfig({ apiKey: 'k' }).storage).toBeDefined();
    const own = webStorage({ namespace: 'mine' });
    expect(webConfig({ apiKey: 'k', storage: own }).storage).toBe(own);
  });
});

describe('refreshWhenVisible', () => {
  function fakeDocument(state: string) {
    const listeners = new Set<() => void>();
    const doc = {
      visibilityState: state,
      addEventListener: (_: 'visibilitychange', l: () => void) => listeners.add(l),
      removeEventListener: (_: 'visibilitychange', l: () => void) => listeners.delete(l),
      become(next: string) {
        doc.visibilityState = next;
        listeners.forEach((l) => l());
      },
      listeners,
    };
    return doc satisfies DocumentLike;
  }

  it('fires when a hidden page becomes visible, not on load', () => {
    const doc = fakeDocument('visible');
    const onVisible = vi.fn();
    const stop = refreshWhenVisible(onVisible, doc);
    expect(onVisible).not.toHaveBeenCalled();
    doc.become('visible');
    expect(onVisible).not.toHaveBeenCalled();
    doc.become('hidden');
    doc.become('visible');
    expect(onVisible).toHaveBeenCalledTimes(1);
    stop();
    expect(doc.listeners.size).toBe(0);
  });

  it('fires for a page that loaded hidden, such as a background tab', () => {
    const doc = fakeDocument('hidden');
    const onVisible = vi.fn();
    refreshWhenVisible(onVisible, doc);
    doc.become('visible');
    expect(onVisible).toHaveBeenCalledTimes(1);
  });

  it('survives a callback that throws', () => {
    const doc = fakeDocument('hidden');
    refreshWhenVisible(() => {
      throw new Error('boom');
    }, doc);
    expect(() => doc.become('visible')).not.toThrow();
  });

  it('does nothing without a document', () => {
    expect(() => refreshWhenVisible(() => {}, undefined)()).not.toThrow();
  });
});

describe('browserLocale', () => {
  it('takes the first supported language of the browser', () => {
    vi.stubGlobal('navigator', { languages: ['en-GB', 'ru-RU', 'az'] });
    expect(browserLocaleTags()).toEqual(['en-GB', 'ru-RU', 'az']);
    expect(browserLocale(['az', 'ru'], 'az')).toBe('ru');
  });

  it('falls back when no preference is supported, or none is known', () => {
    vi.stubGlobal('navigator', { languages: ['fr-FR'] });
    expect(browserLocale(['az', 'ru'], 'az')).toBe('az');
    vi.stubGlobal('navigator', undefined);
    expect(browserLocaleTags()).toEqual([]);
    expect(browserLocale(['az', 'ru'], 'az')).toBe('az');
  });
});
