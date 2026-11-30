/**
 * Noticing the app coming back to the foreground.
 */

/** The part of React Native's `AppState` this needs. */
export interface AppStateLike {
  readonly currentState: string | null | undefined;
  addEventListener(
    type: 'change',
    listener: (state: string) => void,
  ): { remove(): void } | undefined;
}

/**
 * Calls `onForeground` each time the app returns to `active` from the
 * background. Not on launch, and not for `inactive` flickers such as the iOS
 * notification shade, which never left the foreground.
 */
export function watchForeground(appState: AppStateLike, onForeground: () => void): () => void {
  let previous = appState.currentState ?? 'active';
  const subscription = appState.addEventListener('change', (next) => {
    const returned = previous === 'background' && next === 'active';
    previous = next;
    if (returned) {
      try {
        onForeground();
      } catch {
        // A refresh must never take the app down.
      }
    }
  });
  return () => subscription?.remove();
}
