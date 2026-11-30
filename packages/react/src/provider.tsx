/**
 * The controller in React context, and the hooks that read it.
 */
import { createContext, useContext, useEffect, useSyncExternalStore, type ReactNode } from 'react';

import type { LocalazeController, LocalazeState, LocalazeTranslations } from './controller';

const LocalazeContext = createContext<LocalazeController<LocalazeTranslations> | null>(null);

export interface LocalazeProviderProps<T extends LocalazeTranslations> {
  readonly controller: LocalazeController<T>;
  /**
   * On mount, read the cache and then ask the server for anything newer.
   * Default true. Turn it off to call `load` and `update` yourself.
   */
  readonly autoUpdate?: boolean;
  readonly children?: ReactNode;
}

/** Puts the current locale's translations into the tree. Wrap the app once. */
export function LocalazeProvider<T extends LocalazeTranslations>({
  controller,
  autoUpdate = true,
  children,
}: LocalazeProviderProps<T>) {
  useEffect(() => {
    if (!autoUpdate) return;
    let active = true;
    void controller.load().then(() => (active ? controller.update() : undefined));
    return () => {
      active = false;
    };
  }, [controller, autoUpdate]);

  return (
    <LocalazeContext.Provider value={controller as unknown as LocalazeController<LocalazeTranslations>}>
      {children}
    </LocalazeContext.Provider>
  );
}

/**
 * The controller from the nearest provider.
 *
 * Throws when there is none, deliberately: that is a wiring mistake caught on
 * the first render, not a runtime condition the no-throw rule is about.
 */
export function useLocalazeController<T extends LocalazeTranslations>(): LocalazeController<T> {
  const controller = useContext(LocalazeContext);
  if (controller === null) {
    throw new Error('useLocalaze needs a <LocalazeProvider> above it in the tree.');
  }
  return controller as unknown as LocalazeController<T>;
}

/** Locale, version and last fetch, re-rendering when any changes. */
export function useLocalazeState<T extends LocalazeTranslations>(): LocalazeState<T> {
  const controller = useLocalazeController<T>();
  return useSyncExternalStore(controller.subscribe, controller.getSnapshot, controller.getSnapshot);
}

/**
 * The generated accessors, re-rendering when the locale changes or a catalog is
 * applied. Wrap it once with your type: `export const useT = () => useLocalaze<Localaze>()`.
 */
export function useLocalaze<T extends LocalazeTranslations>(): T {
  return useLocalazeState<T>().translations;
}
