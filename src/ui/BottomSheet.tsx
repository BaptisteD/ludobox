/**
 * Destructive/confirm bottom sheet (DESIGN.md §Destructive sheet, §Confirm
 * sheets). Dimmed warm scrim + grabber + 64px coral icon disc + Baloo title +
 * Hanken body + coral action button + quiet text cancel. Open state and both
 * callbacks belong to the caller. Renders nothing when closed.
 *
 * A modal dialog in the ARIA sense: portaled to `document.body` so the app
 * shell can go `inert` behind it, focus lands on the quiet cancel action (the
 * safe choice for a destructive sheet), Tab stays inside, Escape cancels, and
 * focus returns to `returnFocusRef` (or the previously focused element) on
 * close — see `useModalDialog`.
 */
import { useRef, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { Button } from './Button';
import { IconDisc } from './IconDisc';
import { useModalDialog } from './useModalDialog';
import styles from './BottomSheet.module.css';

export interface BottomSheetProps {
  open: boolean;
  /** Glyph shown in the 64px coral disc (e.g. <Trash/>, <Undo/>). */
  icon: ReactNode;
  title: string;
  /** A string renders as a paragraph; any other node renders as-is. */
  body: ReactNode;
  actionLabel: string;
  onAction: () => void;
  onCancel: () => void;
  cancelLabel?: string;
  /**
   * Where focus goes back on close. Defaults to the element focused when the
   * sheet opened; pass the trigger explicitly when that element unmounts
   * meanwhile (an overflow-menu item, typically).
   */
  returnFocusRef?: RefObject<HTMLElement | null>;
}

export function BottomSheet({
  open,
  icon,
  title,
  body,
  actionLabel,
  onAction,
  onCancel,
  cancelLabel = 'Annuler',
  returnFocusRef,
}: BottomSheetProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  useModalDialog(open, {
    dialogRef,
    onClose: onCancel,
    initialFocusRef: cancelRef,
    returnFocusRef,
  });

  if (!open) return null;
  return createPortal(
    <div className={styles.scrim} onClick={onCancel}>
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        className={styles.sheet}
        onClick={(e) => e.stopPropagation()}
      >
        <span className={styles.grabber} aria-hidden="true" />
        <IconDisc size={64} className={styles.disc}>
          {icon}
        </IconDisc>
        <h2 className={styles.title}>{title}</h2>
        {typeof body === 'string' ? (
          <p className={styles.body}>{body}</p>
        ) : (
          <div className={styles.rich}>{body}</div>
        )}
        <Button label={actionLabel} onClick={onAction} />
        <button
          ref={cancelRef}
          type="button"
          className={styles.cancel}
          onClick={onCancel}
        >
          {cancelLabel}
        </button>
      </div>
    </div>,
    document.body,
  );
}
