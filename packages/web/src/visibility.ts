/**
 * Noticing the page coming back into view.
 */

/** The part of `document` this needs. */
export interface DocumentLike {
  readonly visibilityState: string;
  addEventListener(type: 'visibilitychange', listener: () => void): void;
  removeEventListener(type: 'visibilitychange', listener: () => void): void;
}

/**
 * Calls `onVisible` each time the page becomes visible after being hidden: a
 * tab brought back to the front, a window restored, a phone unlocked. Not on
 * load. The web's counterpart of React Native's return from the background.
 * Returns a function that stops watching.
 *
 * ```ts
 * const stop = refreshWhenVisible(() => translations.runtime.update());
 * ```
 */
export function refreshWhenVisible(
  onVisible: () => unknown,
  document: DocumentLike | undefined = (globalThis as { document?: DocumentLike }).document,
): () => void {
  if (document === undefined) return () => {};
  let hidden = document.visibilityState === 'hidden';
  const listener = () => {
    const returned = hidden && document.visibilityState === 'visible';
    hidden = document.visibilityState === 'hidden';
    if (!returned) return;
    try {
      // A promise is not awaited: the runtime's update never rejects.
      void onVisible();
    } catch {
      // A refresh must never take the page down.
    }
  };
  document.addEventListener('visibilitychange', listener);
  return () => document.removeEventListener('visibilitychange', listener);
}
