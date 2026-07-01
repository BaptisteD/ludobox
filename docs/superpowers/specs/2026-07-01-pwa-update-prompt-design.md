# PWA — prompt de mise à jour (« Nouvelle version disponible »)

> Design doc. Racine : `/Users/baptiste/Documents/DEV/Ludobox`.
> Cible : `vite.config.ts`, `src/ui/`, `src/app/`. Contexte : PWA React + Vite + `vite-plugin-pwa` (Workbox), déployée sur Vercel avec auto-deploy sur push `master`.

## But

Aujourd'hui l'app utilise `registerType: 'autoUpdate'` : le service worker précache tout le shell et se met à jour **silencieusement**, si bien qu'un utilisateur déjà installé continue de voir l'**ancienne** version tant qu'il ne recharge pas — sans aucun signal. (C'est exactement ce qui a masqué la feature « suggestions récentes » après son déploiement.)

Objectif : rendre la mise à jour **visible et volontaire** — un petit bandeau **« Nouvelle version disponible — Recharger »** quand un nouveau SW est prêt, pour que les déploiements arrivent de façon prévisible.

## Décisions (validées)

1. `registerType: 'autoUpdate'` → **`'prompt'`** : l'app contrôle *quand* appliquer la MAJ.
2. Bandeau avec **« Recharger »** + une **croix « Ignorer »** (masque sans recharger ; réapparaît à la MAJ suivante). Persistant (pas d'auto-dismiss).
3. **Pas** de toast « prêt hors-ligne » (bruit pour un utilisateur qui revient).

## Architecture (3 unités)

### 1. Config — `vite.config.ts`

`registerType: 'autoUpdate'` → `'prompt'`. Rien d'autre ne change (globPatterns, navigateFallback, manifest, `devOptions.enabled: true` conservés). En mode `prompt`, `vite-plugin-pwa` **n'auto-injecte plus** de rechargement : l'app doit enregistrer le SW et réagir à `needRefresh` elle-même.

### 2. `UpdateBanner` — présentiel (`src/ui/UpdateBanner.tsx` + `.module.css`)

Pur, sans dépendance au SW. Props :

```ts
export interface UpdateBannerProps {
  onReload: () => void;
  onDismiss: () => void;
  className?: string;
}
```

- Bandeau **fixe en bas**, au-dessus de la bottom-bar, sans bloquer l'interaction (largeur contrainte, centré).
- Style design-system : surface **crème-raised**, contour **signature** (`composes: outlineThin from ./styles/signature.module.css`), texte `--font-display`.
- Contenu : titre court « Nouvelle version disponible », action coral **« Recharger »** (→ `onReload`), et une **croix** « Ignorer » (`aria-label="Ignorer"` → `onDismiss`).
- `role="status"` / `aria-live="polite"` pour l'annonce polie. Cible tactile ≥44px sur les deux boutons.
- Aucune animation essentielle (OK `prefers-reduced-motion`).
- Exporté depuis le barrel `src/ui/index.ts`.

### 3. `UpdatePrompt` — conteneur (`src/app/UpdatePrompt.tsx`)

Fin wrapper qui isole le module virtuel (pour garder `UpdateBanner` testable) :

```tsx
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
```

- `updateServiceWorker(true)` : skip-waiting + activation + rechargement de la page.
- Monté **une fois** à la racine dans `App.tsx`, en frère de `<AppShell />` (n'a besoin ni de la nav ni de la célébration). Le chemin `#/ui-gallery` (dev) reste inchangé.

## Flux

Déploiement → navigateur récupère le nouveau `sw.js` (Vercel `no-cache`) → nouveau SW **installé en attente** → `useRegisterSW` passe `needRefresh` à `true` → `UpdatePrompt` rend `UpdateBanner` → **Recharger** → `updateServiceWorker(true)` → nouvelle version ; **Ignorer** → `setNeedRefresh(false)` masque le bandeau (réapparaît à la prochaine MAJ).

## Types

`src/vite-env.d.ts` référence déjà `/// <reference types="vite-plugin-pwa/react" />`, donc `virtual:pwa-register/react` et `useRegisterSW` sont typés — aucun ajout nécessaire.

## Tests

- **Unitaire (`UpdateBanner.test.tsx`)** : rend le titre ; clic « Recharger » → `onReload` appelé ; clic « Ignorer » → `onDismiss` appelé ; présence du `role="status"`.
- **Non testé unitairement** : `UpdatePrompt` (import de `virtual:pwa-register/react`, non résoluble hors bundler Vite) — l'isolation présentiel/conteneur garde toute la logique d'UI testable. Vérification : `npm run build` (le module virtuel se résout, la stratégie `prompt` compile) + revue preview.
- Non-régression : `npm test` + `npm run lint` verts.

## Recette (checklist de sortie)

- [ ] `registerType: 'prompt'` ; `npm run build` produit `dist/sw.js` + registration `prompt`.
- [ ] `UpdateBanner` testé (unit) ; barrel exporté.
- [ ] `UpdatePrompt` monté dans `App.tsx`.
- [ ] `npm test` + `npm run lint` verts.
- [ ] Revue preview : le bandeau s'affiche quand un SW est en attente (ou via simulation), « Recharger » recharge, « Ignorer » masque.

## Hors-périmètre

- Toast « prêt hors-ligne » (`onOfflineReady`).
- Changement des règles de cache Workbox (globPatterns / navigateFallback) — inchangées.
- Toute autre évolution de la Fiche partie / des suggestions récentes (feature séparée déjà livrée).
