/**
 * Modal-dialog behaviour for the bottom sheets (WCAG 2.4.3 / ARIA dialog
 * pattern). While `open`: focus moves into the dialog, Tab and Shift+Tab stay
 * inside it, Escape closes it, and the app shell (`#root`) is `inert` so
 * nothing behind the scrim is reachable by keyboard or assistive tech. On
 * close, focus goes back to `returnFocusRef` or to whatever had it before.
 * Hosts render the dialog through a portal so it lives outside the inert shell.
 */
import { useEffect, useRef, type RefObject } from 'react';

// Dialogs can overlap (the back guard opens over a delete sheet): the shell
// stays inert until the last one closes.
let openDialogs = 0;

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), ' +
  'textarea:not([disabled]), select:not([disabled]), ' +
  '[tabindex]:not([tabindex="-1"])';

export interface ModalDialogOptions {
  dialogRef: RefObject<HTMLElement | null>;
  /** Called on Escape. */
  onClose: () => void;
  /** Element to focus on open; defaults to the dialog's first focusable. */
  initialFocusRef?: RefObject<HTMLElement | null>;
  /**
   * Element to hand focus back to on close. Defaults to the element focused
   * when the dialog opened, when it is still in the document — pass this when
   * that element is gone by then (e.g. an overflow-menu item).
   */
  returnFocusRef?: RefObject<HTMLElement | null>;
}

export function useModalDialog(
  open: boolean,
  { dialogRef, onClose, initialFocusRef, returnFocusRef }: ModalDialogOptions,
): void {
  // Latest onClose, read inside the listener without re-running the effect.
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const dialog = dialogRef.current;
    if (!dialog) return;

    const previouslyFocused =
      document.activeElement instanceof HTMLElement &&
      document.activeElement !== document.body
        ? document.activeElement
        : null;
    // Captured now: by cleanup time the ref may already point elsewhere.
    const returnTarget = returnFocusRef?.current ?? previouslyFocused;
    const shell = document.getElementById('root');
    openDialogs += 1;
    shell?.setAttribute('inert', '');

    const focusables = () =>
      Array.from(dialog.querySelectorAll<HTMLElement>(FOCUSABLE));
    (initialFocusRef?.current ?? focusables()[0] ?? dialog).focus();

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCloseRef.current();
        return;
      }
      if (event.key !== 'Tab') return;
      const list = focusables();
      if (list.length === 0) {
        event.preventDefault();
        return;
      }
      const first = list[0];
      const last = list[list.length - 1];
      const active = document.activeElement;
      if (!(active instanceof Node) || !dialog!.contains(active)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      } else if (event.shiftKey && active === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    }
    document.addEventListener('keydown', onKeyDown);

    return () => {
      document.removeEventListener('keydown', onKeyDown);
      openDialogs -= 1;
      if (openDialogs === 0) shell?.removeAttribute('inert');
      if (returnTarget?.isConnected) returnTarget.focus();
    };
  }, [open, dialogRef, initialFocusRef, returnFocusRef]);
}
