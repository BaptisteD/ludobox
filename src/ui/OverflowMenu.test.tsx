import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useRef, useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { OverflowMenu } from './OverflowMenu';
import { Pencil, Trash } from './icons';

/**
 * The ARIA menu-button contract: the trigger reports `aria-expanded`, focus
 * moves to the first item on open, arrows move between items (wrapping),
 * Escape / Tab / an outside pointer close it, and focus returns to the trigger.
 */
function Harness({ onPick = vi.fn() }: { onPick?: (label: string) => void }) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  return (
    <>
      <h1>Titre</h1>
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        Options
      </button>
      {open ? (
        <OverflowMenu
          onClose={() => setOpen(false)}
          triggerRef={triggerRef}
          items={[
            {
              label: 'Modifier',
              icon: <Pencil />,
              onSelect: () => {
                onPick('Modifier');
                setOpen(false);
              },
            },
            {
              label: 'Supprimer',
              icon: <Trash />,
              tone: 'destructive',
              onSelect: () => {
                onPick('Supprimer');
                setOpen(false);
              },
            },
          ]}
        />
      ) : null}
      <button type="button">Après</button>
    </>
  );
}

const trigger = () => screen.getByRole('button', { name: 'Options' });
const item = (name: string) => screen.getByRole('menuitem', { name });

describe('OverflowMenu — menu button contract', () => {
  it('moves focus to the first item on open', async () => {
    const user = userEvent.setup();
    render(<Harness />);

    await user.click(trigger());
    await waitFor(() => expect(item('Modifier')).toHaveFocus());
  });

  it('ArrowDown/ArrowUp wrap through the items; Home/End jump', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(trigger());
    await waitFor(() => expect(item('Modifier')).toHaveFocus());

    await user.keyboard('{ArrowDown}');
    expect(item('Supprimer')).toHaveFocus();
    await user.keyboard('{ArrowDown}');
    expect(item('Modifier')).toHaveFocus();
    await user.keyboard('{ArrowUp}');
    expect(item('Supprimer')).toHaveFocus();
    await user.keyboard('{Home}');
    expect(item('Modifier')).toHaveFocus();
    await user.keyboard('{End}');
    expect(item('Supprimer')).toHaveFocus();
  });

  it('Escape closes the menu and hands focus back to the trigger', async () => {
    const onPick = vi.fn();
    const user = userEvent.setup();
    render(<Harness onPick={onPick} />);
    await user.click(trigger());
    await waitFor(() => expect(item('Modifier')).toHaveFocus());

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(trigger()).toHaveFocus();
    expect(onPick).not.toHaveBeenCalled();
  });

  it('a pointer down outside closes the menu', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(trigger());
    expect(screen.getByRole('menu')).toBeInTheDocument();

    await user.click(screen.getByText('Titre'));
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('clicking the trigger while open closes it without reopening', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(trigger());
    expect(trigger()).toHaveAttribute('aria-expanded', 'true');

    await user.click(trigger());
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(trigger()).toHaveAttribute('aria-expanded', 'false');
  });

  it('Tab leaves and closes the menu', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(trigger());
    await waitFor(() => expect(item('Modifier')).toHaveFocus());

    await user.tab();
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('selecting an item with Enter runs it and closes the menu', async () => {
    const onPick = vi.fn();
    const user = userEvent.setup();
    render(<Harness onPick={onPick} />);
    await user.click(trigger());
    await waitFor(() => expect(item('Modifier')).toHaveFocus());

    await user.keyboard('{ArrowDown}{Enter}');
    expect(onPick).toHaveBeenCalledWith('Supprimer');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('stays a static list when no onClose is given (gallery specimen)', () => {
    render(
      <OverflowMenu
        items={[{ label: 'Modifier', icon: <Pencil />, onSelect: () => {} }]}
      />,
    );
    expect(
      screen.getByRole('menuitem', { name: 'Modifier' }),
    ).not.toHaveFocus();
  });

  it('without onClose it adds no document listeners and ignores the keyboard', async () => {
    const user = userEvent.setup();
    const addListener = vi.spyOn(document, 'addEventListener');
    render(
      <OverflowMenu
        items={[{ label: 'Modifier', icon: <Pencil />, onSelect: vi.fn() }]}
      />,
    );
    const registered = addListener.mock.calls.map(([type]) => type);
    expect(registered).not.toContain('keydown');
    expect(registered).not.toContain('pointerdown');
    addListener.mockRestore();

    await user.keyboard('{ArrowDown}{Escape}');
    expect(screen.getByRole('menu')).toBeInTheDocument();
    expect(
      screen.getByRole('menuitem', { name: 'Modifier' }),
    ).not.toHaveFocus();
  });
});
