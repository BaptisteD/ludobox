import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Counters } from './Counters';
import { SecondaryButton } from './SecondaryButton';
import { StatusChip } from './StatusChip';
import { BottomSheet } from './BottomSheet';
import { CancelLink } from './CancelLink';
import { HeaderIconButton } from './HeaderIconButton';
import { ScreenHeader } from './ScreenHeader';
import { Check, FolderRestore, Gear, Trash } from './icons';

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

describe('HeaderIconButton', () => {
  it('exposes its full label and an aria-hidden badge when asked', () => {
    const { container } = render(
      <HeaderIconButton
        label="Sauvegarde — 12 parties pas encore à l’abri"
        icon={<Gear />}
        badge
        onClick={() => {}}
      />,
    );
    expect(
      screen.getByRole('button', {
        name: 'Sauvegarde — 12 parties pas encore à l’abri',
      }),
    ).toBeInTheDocument();
    expect(container.querySelector('[data-badge]')).toHaveAttribute(
      'aria-hidden',
      'true',
    );
  });

  it('renders no badge by default and forwards onClick', async () => {
    const onClick = vi.fn();
    const { container } = render(
      <HeaderIconButton label="Sauvegarde" icon={<Gear />} onClick={onClick} />,
    );
    expect(container.querySelector('[data-badge]')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Sauvegarde' }));
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});

describe('ScreenHeader', () => {
  it('renders the trailing slot beside the title', () => {
    render(<ScreenHeader title="Collection" trailing={<button>x</button>} />);
    expect(
      screen.getByRole('heading', { name: 'Collection' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'x' })).toBeInTheDocument();
  });
});

describe('CancelLink', () => {
  it('renders an optional leading icon', () => {
    render(
      <CancelLink
        onClick={() => {}}
        label="J’ai une sauvegarde à restaurer"
        icon={<FolderRestore title="Dossier" />}
      />,
    );
    expect(screen.getByRole('img')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /J’ai une sauvegarde à restaurer/ }),
    ).toBeInTheDocument();
  });
});

describe('BottomSheet', () => {
  it('accepts rich body content', () => {
    render(
      <BottomSheet
        open
        icon={<Trash />}
        title="T"
        body={<div data-testid="rich" />}
        actionLabel="Ok"
        onAction={() => {}}
        onCancel={() => {}}
      />,
    );
    expect(screen.getByTestId('rich')).toBeInTheDocument();
  });
});
