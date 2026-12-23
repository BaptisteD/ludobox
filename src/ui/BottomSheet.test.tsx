import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BottomSheet } from './BottomSheet';
import { Trash } from './icons';

/**
 * The sheet is a modal dialog: it must take focus, keep Tab inside, close on
 * Escape, make the app shell inert while open, and hand focus back on close.
 */
function Harness({ onAction = vi.fn() }: { onAction?: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Ouvrir
      </button>
      <button type="button">Autre bouton</button>
      <BottomSheet
        open={open}
        icon={<Trash />}
        title="Supprimer « Catan » ?"
        body="Ses parties seront aussi supprimées."
        actionLabel="Supprimer le jeu"
        onAction={() => {
          onAction();
          setOpen(false);
        }}
        onCancel={() => setOpen(false)}
      />
    </>
  );
}

/** Two sheets open at once (e.g. the back guard over a delete sheet). */
function TwoSheets() {
  const [a, setA] = useState(false);
  const [b, setB] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setA(true)}>
        Ouvrir A
      </button>
      <button type="button" onClick={() => setB(true)}>
        Ouvrir B
      </button>
      <BottomSheet
        open={a}
        icon={<Trash />}
        title="Feuille A"
        body="Première feuille."
        actionLabel="Action A"
        onAction={() => setA(false)}
        onCancel={() => setA(false)}
      />
      <BottomSheet
        open={b}
        icon={<Trash />}
        title="Feuille B"
        body="Seconde feuille."
        actionLabel="Action B"
        onAction={() => setB(false)}
        onCancel={() => setB(false)}
      />
    </>
  );
}

function renderInRoot(ui: React.ReactElement) {
  const root = document.createElement('div');
  root.id = 'root';
  document.body.appendChild(root);
  return render(ui, { container: root });
}

afterEach(() => {
  document.getElementById('root')?.remove();
});

describe('BottomSheet — focus management', () => {
  it('moves focus to the cancel action on open and back to the trigger on close', async () => {
    const user = userEvent.setup();
    renderInRoot(<Harness />);

    const trigger = screen.getByRole('button', { name: 'Ouvrir' });
    await user.click(trigger);

    const cancel = screen.getByRole('button', { name: 'Annuler' });
    await waitFor(() => expect(cancel).toHaveFocus());

    await user.click(cancel);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await waitFor(() => expect(trigger).toHaveFocus());
  });

  it('closes on Escape without running the action', async () => {
    const onAction = vi.fn();
    const user = userEvent.setup();
    renderInRoot(<Harness onAction={onAction} />);

    await user.click(screen.getByRole('button', { name: 'Ouvrir' }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(onAction).not.toHaveBeenCalled();
  });

  it('keeps Tab and Shift+Tab inside the sheet', async () => {
    const user = userEvent.setup();
    renderInRoot(<Harness />);

    await user.click(screen.getByRole('button', { name: 'Ouvrir' }));
    const action = screen.getByRole('button', { name: 'Supprimer le jeu' });
    const cancel = screen.getByRole('button', { name: 'Annuler' });
    await waitFor(() => expect(cancel).toHaveFocus());

    await user.tab();
    expect(action).toHaveFocus();
    await user.tab();
    expect(cancel).toHaveFocus();
    await user.tab({ shift: true });
    expect(action).toHaveFocus();
    expect(
      screen.getByRole('button', { name: 'Autre bouton' }),
    ).not.toHaveFocus();
  });

  it('makes the app shell inert while open and releases it on close', async () => {
    const user = userEvent.setup();
    renderInRoot(<Harness />);
    const root = document.getElementById('root')!;

    expect(root).not.toHaveAttribute('inert');
    await user.click(screen.getByRole('button', { name: 'Ouvrir' }));
    expect(root).toHaveAttribute('inert');
    // The dialog itself lives outside the inert shell.
    expect(root.contains(screen.getByRole('dialog'))).toBe(false);

    await user.click(screen.getByRole('button', { name: 'Annuler' }));
    expect(root).not.toHaveAttribute('inert');
  });

  it('keeps the shell inert until the last of two overlapping sheets closes', async () => {
    const user = userEvent.setup();
    renderInRoot(<TwoSheets />);
    const root = document.getElementById('root')!;

    await user.click(screen.getByRole('button', { name: 'Ouvrir A' }));
    await user.click(screen.getByRole('button', { name: 'Ouvrir B' }));
    expect(root).toHaveAttribute('inert');

    const sheetB = screen.getByRole('dialog', { name: 'Feuille B' });
    await user.click(within(sheetB).getByRole('button', { name: 'Annuler' }));
    expect(
      screen.queryByRole('dialog', { name: 'Feuille B' }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole('dialog', { name: 'Feuille A' }),
    ).toBeInTheDocument();
    // Sheet A is still open: the shell behind it must stay inert.
    expect(root).toHaveAttribute('inert');

    const sheetA = screen.getByRole('dialog', { name: 'Feuille A' });
    await user.click(within(sheetA).getByRole('button', { name: 'Annuler' }));
    expect(root).not.toHaveAttribute('inert');
  });
});
