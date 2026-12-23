import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { ToastProvider, useToast } from './ToastProvider';

/** A screen that asks for the celebration toast on demand. */
function Screen({ duration }: { duration?: number }) {
  const { show } = useToast();
  return (
    <button
      type="button"
      onClick={() =>
        show({
          name: 'Camille',
          headline: 'Nouveau record, Camille',
          subline: 'Partie enregistrée · 142 pts',
          duration,
        })
      }
    >
      fêter
    </button>
  );
}

describe('ToastProvider — one persistent live region', () => {
  it('mounts an empty polite status region before any toast is shown', () => {
    render(
      <ToastProvider>
        <p>écran</p>
      </ToastProvider>,
    );
    const region = screen.getByRole('status');
    expect(region).toHaveAttribute('aria-live', 'polite');
    expect(region).toBeEmptyDOMElement();
  });

  it('fills that same region with the toast text when a screen shows one', async () => {
    const user = userEvent.setup();
    render(
      <ToastProvider>
        <Screen />
      </ToastProvider>,
    );
    const region = screen.getByRole('status');

    await user.click(screen.getByRole('button', { name: 'fêter' }));

    expect(region).toHaveTextContent('Nouveau record, Camille');
    expect(region).toHaveTextContent('142 pts');
    // The region itself never remounts, and the toast is not a second one.
    expect(screen.getAllByRole('status')).toEqual([region]);
  });

  it('empties the region once the toast has slid out', async () => {
    const user = userEvent.setup();
    render(
      <ToastProvider>
        <Screen duration={0} />
      </ToastProvider>,
    );
    const region = screen.getByRole('status');
    await user.click(screen.getByRole('button', { name: 'fêter' }));
    expect(region).toHaveTextContent('Nouveau record, Camille');

    const toast = region.firstElementChild!;
    await waitFor(() => expect(toast).toHaveAttribute('data-phase', 'leave'));
    fireEvent.animationEnd(toast);

    expect(region).toBeEmptyDOMElement();
  });

  it('is a safe no-op without a provider (isolated screens)', async () => {
    const user = userEvent.setup();
    render(<Screen />);
    await user.click(screen.getByRole('button', { name: 'fêter' }));
    expect(screen.queryByRole('status')).toBeNull();
  });
});
