/**
 * Application root. Brique 3 mounts the navigation shell — two first-level
 * spaces (Collection, Joueurs) and the detail stack — wrapped in the
 * `NavigationProvider` (stack logic + history/back-gesture sync).
 *
 * The dev-only UI-kit gallery stays reachable at `#/ui-gallery`, deliberately
 * outside the nav system as a living reference under `npm run dev`. It is
 * loaded on demand and fenced behind `import.meta.env.DEV`, so production
 * builds carry neither the route nor the code.
 */
import { lazy, Suspense } from 'react';
import { AppShell } from './AppShell';
import { NavigationProvider } from './navigation/NavigationProvider';
import { PlayCelebrationProvider } from './PlayCelebration';
import { ToastProvider } from './ToastProvider';
import { UpdatePrompt } from './UpdatePrompt';

const Gallery = import.meta.env.DEV
  ? lazy(() =>
      import('@/ui/gallery/Gallery').then((m) => ({ default: m.Gallery })),
    )
  : null;

export default function App() {
  if (Gallery && window.location.hash === '#/ui-gallery') {
    return (
      <Suspense fallback={null}>
        <Gallery />
      </Suspense>
    );
  }
  return (
    <NavigationProvider>
      <PlayCelebrationProvider>
        <ToastProvider>
          <AppShell />
          <UpdatePrompt />
        </ToastProvider>
      </PlayCelebrationProvider>
    </NavigationProvider>
  );
}
