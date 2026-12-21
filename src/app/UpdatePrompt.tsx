/**
 * Container for the PWA update banner. Isolates the `virtual:pwa-register`
 * module (unresolvable outside the Vite bundler) so `UpdateBanner` stays a pure,
 * testable component. Reload applies the waiting service worker; dismiss hides
 * the banner until the next update.
 */
import { useRegisterSW } from 'virtual:pwa-register/react';
import { UpdateBanner } from '@/ui';

export function UpdatePrompt() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW();

  if (!needRefresh) return null;
  return (
    <UpdateBanner
      onReload={() => void updateServiceWorker(true)}
      onDismiss={() => setNeedRefresh(false)}
    />
  );
}
