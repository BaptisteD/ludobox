/**
 * The app's single toast host (audit P3). Its `role="status"` live region is
 * mounted — empty — for the whole life of the app, so assistive tech is
 * already watching it when a toast lands. A live region that mounts with its
 * text already inside is announced inconsistently, and that was exactly the
 * Fiche jeu case: it remounts on the way back from the play form, the moment
 * the celebration shows. Screens ask for a toast through `useToast().show()`;
 * the host renders it inside the region, fixed at the bottom of the screen
 * (DESIGN.md §Saved confirmation), and empties the region once it has left.
 * The default context value is a no-op so screens render fine without the
 * provider (isolated unit tests).
 */
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { Toast, type ToastProps } from '@/ui';
import styles from './ToastProvider.module.css';

/** What a screen provides: the toast's content, never its lifecycle. */
export type ToastContent = Omit<ToastProps, 'onDismiss' | 'className'>;

interface ToastApi {
  /** Shows a toast in the shell's live region, replacing one still visible. */
  show: (toast: ToastContent) => void;
}

const noop: ToastApi = { show: () => {} };
const ToastContext = createContext<ToastApi>(noop);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<(ToastContent & { id: number }) | null>(
    null,
  );
  const nextId = useRef(0);
  const show = useCallback((next: ToastContent) => {
    nextId.current += 1;
    setToast({ ...next, id: nextId.current });
  }, []);
  const api = useMemo(() => ({ show }), [show]);

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div role="status" aria-live="polite" className={styles.region}>
        {toast ? (
          <Toast key={toast.id} {...toast} onDismiss={() => setToast(null)} />
        ) : null}
      </div>
    </ToastContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useToast(): ToastApi {
  return useContext(ToastContext);
}
