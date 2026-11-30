import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { memo } from 'react';
import { afterEach, describe, expect, it } from 'vitest';

afterEach(cleanup);

import { LocalazeController, LocalazeProvider, useLocalaze, useLocalazeController, useLocalazeState } from '../src';
import { patchServer, postbox, type Postbox } from './fixture';

function SignOut() {
  const t = useLocalaze<Postbox>();
  return <span data-testid="sign-out">{t.authSignOut}</span>;
}

const MemoWelcome = memo(function MemoWelcome({ t }: { t: Postbox }) {
  return <span data-testid="welcome">{t.authWelcome({ name: 'Ayan' })}</span>;
});

function Welcome() {
  return <MemoWelcome t={useLocalaze<Postbox>()} />;
}

function Status() {
  const state = useLocalazeState<Postbox>();
  return <span data-testid="status">{`${state.locale} ${state.version} ${state.lastFetch.outcome} ${state.hasPending}`}</span>;
}

function controllerFor(locale: string, applyImmediately = false) {
  const transport = patchServer();
  const controller = new LocalazeController({
    create: (l) => postbox(l, { apiKey: 'k', transport, applyImmediately }),
    initialLocale: locale,
    supportedLocales: ['az', 'ru'],
  });
  return { controller, transport };
}

describe('@localaze/react', () => {
  it('renders the current locale, and switches without a restart', async () => {
    const { controller } = controllerFor('az');
    render(
      <LocalazeProvider controller={controller} autoUpdate={false}>
        <SignOut />
        <Welcome />
      </LocalazeProvider>,
    );
    expect(screen.getByTestId('sign-out').textContent).toBe('Cixis');
    await act(() => controller.setLocale('ru'));
    expect(screen.getByTestId('sign-out').textContent).toBe('Выход');
    expect(screen.getByTestId('welcome').textContent).toBe('Добро пожаловать, Ayan');
  });

  it('ignores a locale the project does not carry', async () => {
    const { controller } = controllerFor('az');
    await controller.setLocale('fr');
    expect(controller.getSnapshot().locale).toBe('az');
  });

  it('re-renders memoised children when a catalog is applied', async () => {
    const { controller } = controllerFor('ru', true);
    render(
      <LocalazeProvider controller={controller} autoUpdate={false}>
        <SignOut />
        <Welcome />
      </LocalazeProvider>,
    );
    const before = controller.getSnapshot().translations;
    await act(() => controller.update());
    expect(screen.getByTestId('sign-out').textContent).toBe('Выйти');
    expect(controller.getSnapshot().translations).not.toBe(before);
  });

  it('loads and fetches on mount, and holds the catalog back by default', async () => {
    const { controller, transport } = controllerFor('ru');
    render(
      <LocalazeProvider controller={controller}>
        <SignOut />
        <Status />
      </LocalazeProvider>,
    );
    await waitFor(() => expect(screen.getByTestId('status').textContent).toBe('ru 1.0.0 applied true'));
    expect(transport.urls.length).toBe(2);
    expect(screen.getByTestId('sign-out').textContent).toBe('Выход');

    act(() => {
      controller.applyPending();
    });
    expect(screen.getByTestId('sign-out').textContent).toBe('Выйти');
    expect(screen.getByTestId('status').textContent).toBe('ru 1.0.1 applied false');
  });

  it('throws a wiring error without a provider', () => {
    function Orphan() {
      useLocalazeController();
      return null;
    }
    const error = console.error;
    console.error = () => {};
    try {
      expect(() => render(<Orphan />)).toThrow(/LocalazeProvider/);
    } finally {
      console.error = error;
    }
  });
});
