import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Counters } from './Counters';
import { SecondaryButton } from './SecondaryButton';
import { StatusChip } from './StatusChip';
import { Check, FolderRestore } from './icons';

describe('StatusChip', () => {
  it('renders icon + text (never color alone)', () => {
    const { container } = render(
      <StatusChip tone="teal" icon={<Check />} label="Tout est à l’abri" />,
    );
    expect(screen.getByText('Tout est à l’abri')).toBeInTheDocument();
    expect(container.querySelector('svg')).not.toBeNull();
  });
});

describe('SecondaryButton', () => {
  it('is a button with its label and forwards onClick', async () => {
    const onClick = vi.fn();
    render(
      <SecondaryButton
        label="Restaurer une sauvegarde"
        icon={<FolderRestore />}
        onClick={onClick}
      />,
    );
    const button = screen.getByRole('button', {
      name: 'Restaurer une sauvegarde',
    });
    await userEvent.click(button);
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});

describe('Counters', () => {
  it('renders each value over its label', () => {
    render(
      <Counters
        items={[
          { value: 5, label: 'Jeux' },
          { value: 12, label: 'Joueurs' },
          { value: 40, label: 'Parties' },
        ]}
      />,
    );
    expect(screen.getByText('40')).toBeInTheDocument();
    expect(screen.getByText('Parties')).toBeInTheDocument();
    expect(screen.getByText('5')).toBeInTheDocument();
    expect(screen.getByText('Joueurs')).toBeInTheDocument();
  });
});
