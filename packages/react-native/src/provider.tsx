/**
 * The React provider, plus what a mobile app wants: a refresh each time the app
 * returns from the background.
 */
import {
  LocalazeProvider as ReactLocalazeProvider,
  type LocalazeProviderProps as ReactProviderProps,
  type LocalazeTranslations,
} from '@localaze/react';
import { useEffect } from 'react';
import { AppState } from 'react-native';

import { watchForeground, type AppStateLike } from './foreground';

export interface LocalazeProviderProps<T extends LocalazeTranslations> extends ReactProviderProps<T> {
  /**
   * Ask the server for anything newer each time the app returns from the
   * background. Default true.
   */
  readonly updateOnForeground?: boolean;
  /**
   * Apply a catalog fetched earlier when the app returns from the background,
   * a seam where changed text surprises nobody. Default false, so text changes
   * on next launch as the contract's `applyImmediately: false` promises.
   */
  readonly applyPendingOnForeground?: boolean;
}

/** Puts the translations into the tree and keeps them fresh. Wrap the app once. */
export function LocalazeProvider<T extends LocalazeTranslations>({
  updateOnForeground = true,
  applyPendingOnForeground = false,
  ...props
}: LocalazeProviderProps<T>) {
  const { controller } = props;
  useEffect(() => {
    if (!updateOnForeground && !applyPendingOnForeground) return;
    return watchForeground(AppState as unknown as AppStateLike, () => {
      if (applyPendingOnForeground) controller.applyPending();
      if (updateOnForeground) void controller.update();
    });
  }, [controller, updateOnForeground, applyPendingOnForeground]);

  return <ReactLocalazeProvider {...props} />;
}
