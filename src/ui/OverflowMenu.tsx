/**
 * Overflow "⋮" popover (DESIGN.md §Overflow menu). White rounded surface, 2.5px
 * outline + record shadow, rows split by a hairline divider. Destructive rows
 * carry the coral tone. Generic `items` — presentational, no positioning logic.
 *
 * Given `onClose`, it also honours the ARIA menu-button contract: focus lands
 * on the first item, ArrowDown/ArrowUp (wrapping) and Home/End move between
 * items, Escape and Tab close, so does a pointer down outside the menu and its
 * trigger, and focus goes back to `triggerRef` on close. Without `onClose` it
 * is a static specimen (the gallery). The host keeps `aria-expanded` on the
 * trigger in step with whether the menu is mounted.
 */
import { useEffect, useRef, type ReactNode, type RefObject } from 'react';
import styles from './OverflowMenu.module.css';

export interface OverflowMenuItem {
  label: string;
  icon: ReactNode;
  onSelect: () => void;
  tone?: 'default' | 'destructive';
}

export interface OverflowMenuProps {
  items: ReadonlyArray<OverflowMenuItem>;
  /** Asked to close: Escape, Tab, or a pointer down outside menu and trigger. */
  onClose?: () => void;
  /** The "⋮" button: excluded from outside-dismissal, focused again on close. */
  triggerRef?: RefObject<HTMLElement | null>;
  className?: string;
}

export function OverflowMenu({
  items,
  onClose,
  triggerRef,
  className,
}: OverflowMenuProps) {
  const menuRef = useRef<HTMLDivElement>(null);
  // Latest onClose, read inside the listeners without re-running the effect.
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const interactive = Boolean(onClose);

  useEffect(() => {
    if (!interactive) return;
    const menu = menuRef.current;
    if (!menu) return;
    const trigger = triggerRef?.current ?? null;
    const menuItems = () =>
      Array.from(menu.querySelectorAll<HTMLElement>('[role="menuitem"]'));
    menuItems()[0]?.focus();

    // Arrow functions: a hoisted declaration would lose the `menu` narrowing.
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCloseRef.current?.();
        return;
      }
      if (event.key === 'Tab') {
        // Focus moves on naturally; the menu just goes away.
        onCloseRef.current?.();
        return;
      }
      const list = menuItems();
      if (list.length === 0) return;
      const current = list.indexOf(document.activeElement as HTMLElement);
      let next: number;
      switch (event.key) {
        case 'ArrowDown':
          next = current < 0 ? 0 : (current + 1) % list.length;
          break;
        case 'ArrowUp':
          next =
            current < 0
              ? list.length - 1
              : (current - 1 + list.length) % list.length;
          break;
        case 'Home':
          next = 0;
          break;
        case 'End':
          next = list.length - 1;
          break;
        default:
          return;
      }
      event.preventDefault();
      list[next].focus();
    };
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (menu.contains(target) || trigger?.contains(target)) return;
      onCloseRef.current?.();
    };
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onPointerDown);

    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onPointerDown);
      // Hand focus back unless it already moved on (Tab) or the host is gone.
      const active = document.activeElement;
      if (
        trigger?.isConnected &&
        (active === null || active === document.body || menu.contains(active))
      ) {
        trigger.focus();
      }
    };
  }, [interactive, triggerRef]);

  return (
    <div
      ref={menuRef}
      className={[styles.menu, className].filter(Boolean).join(' ')}
      role="menu"
    >
      {items.map(({ label, icon, onSelect, tone = 'default' }) => (
        <button
          key={label}
          type="button"
          role="menuitem"
          onClick={onSelect}
          className={[
            styles.item,
            tone === 'destructive' ? styles.destructive : null,
          ]
            .filter(Boolean)
            .join(' ')}
        >
          <span className={styles.icon}>{icon}</span>
          {label}
        </button>
      ))}
    </div>
  );
}
