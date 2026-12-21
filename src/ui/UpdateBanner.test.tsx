import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { UpdateBanner } from './UpdateBanner';

describe('UpdateBanner', () => {
  it('announces the new version politely and exposes both actions', () => {
    render(<UpdateBanner onReload={() => {}} onDismiss={() => {}} />);
    expect(screen.getByRole('status')).toHaveTextContent(
      'Nouvelle version disponible',
    );
    expect(
      screen.getByRole('button', { name: 'Recharger' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Ignorer' })).toBeInTheDocument();
  });

  it('calls onReload on « Recharger » and onDismiss on « Ignorer »', async () => {
    const onReload = vi.fn();
    const onDismiss = vi.fn();
    render(<UpdateBanner onReload={onReload} onDismiss={onDismiss} />);
    await userEvent.click(screen.getByRole('button', { name: 'Recharger' }));
    await userEvent.click(screen.getByRole('button', { name: 'Ignorer' }));
    expect(onReload).toHaveBeenCalledTimes(1);
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });
});
