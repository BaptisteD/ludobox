# Sauvegarde & restauration — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Protéger les données de Ludobox : un bandeau de mise à jour visible (plus de raison de réinstaller), puis un fichier de sauvegarde unique partageable depuis la Collection, sa restauration (remplacement complet), un rappel calme quand la copie vieillit, et le stockage persistant.

**Architecture:** Trois couches, comme le reste du projet. (1) **Domaine pur** (`src/domain/backupFile.ts`, `src/domain/backupReminder.ts`) : sérialisation/vérification du fichier et règles du rappel, sans React ni Dexie. (2) **Persistance** : table Dexie `settings` (schéma v2) + `createBackupRepository(db)` (lecture en masse, `restoreAll` transactionnel, date de dernière sauvegarde, report). (3) **Feature `src/features/backup/`** : read-model à dépendances injectables, view-model français pur, transport partage/repli injectable, flux de restauration partagé (`RestoreFlow`), écran `BackupScreen`, bloc de rappel ; la Collection gagne l'icône d'en-tête, le bloc et le lien de l'état vide. Le kit `src/ui/` reçoit quatre icônes et quatre petits composants présentiels. Le bandeau de mise à jour (spec PWA) est la première tâche et se livre seul.

**Tech Stack:** React 19, TypeScript, Vite 6 + vite-plugin-pwa 0.21, Dexie 4 (IndexedDB), Vitest + Testing Library + fake-indexeddb, Playwright + axe.

**Spec :** `docs/superpowers/specs/2026-10-29-sauvegarde-restauration-design.md` (sauvegarde) et `docs/superpowers/specs/2026-07-01-pwa-update-prompt-design.md` (bandeau ; apportée sur cette branche par la Task 1). Maquettes : `docs/superpowers/mockups/2026-10-29-sauvegarde/`.

## Global Constraints

- Branche de travail : `feat/sauvegarde-restauration`. Deux jalons de livraison : **Jalon 1** après la Task 1 (bandeau) → fusion dans `master` (push = déploiement Vercel) **après accord de Baptiste** ; **Jalon 2** à la fin.
- Rituel par tâche : test rouge → implémentation → tests verts → commit (`type(scope): …`, Co-Authored-By en pied). À la fin de chaque partie : `npm test`, `npm run lint` verts.
- Mobile-first 390 px ; cible principale iOS Safari PWA installée ; Android Chrome ; desktop en repli (Playwright = Chromium, device « Pixel 7 »).
- Couleurs, ombres, rayons : **tokens de `src/styles/tokens.css` uniquement** ; contours/ombres via `composes` depuis `src/ui/styles/signature.module.css`. Polices : `--font-display` (Baloo 2) / `--font-text` (Hanken Grotesk).
- **Jamais de texte coral sur `--bg-cream-raised`** (4,38:1, sous AA) : dans le bloc de rappel, tout texte est `--ink-primary` ou `--ink-muted`.
- Cibles tactiles ≥ 44 px ; jamais la couleur seule (icône + texte) ; `aria-label` complets ; erreurs en `role="alert"`.
- **Invariant projet : compteurs calculés à la lecture, jamais stockés.** Seules persistées : `lastBackupAt` et `reminderSnoozedUntil` (table `settings`, jamais exportées).
- Frontière EN domaine / FR UI : `src/domain/` et `src/db/` ne contiennent aucun texte français ; les textes vivent dans `src/features/backup/*` et `src/ui/*`.
- Copie française avec l'**apostrophe typographique « ’ » (U+2019)**, comme les écrans existants (« Aucun jeu pour l’instant »). Les tests utilisent le même caractère.
- Conventions : feature plate `X.tsx` + `X.module.css` + `X.test.tsx`, barrel `index.ts` ; repos en fabriques `createXRepository(db)` avec singleton par défaut ; read-models à `deps` injectables ; `plural(count, one, many)` pour les accords.
- Formats de fichier : `ludobox-sauvegarde-AAAA-MM-JJ.json` (date **locale**), `format: 'ludobox-backup'`, `version: 1`.
- Seuils : rappel si N ≥ 1 **et** (jamais sauvegardé **ou** `now − lastBackupAt > 14 jours`) ; report = `now + 7 jours`.

## Review Focus

Inputs que la spec implique sans les nommer ; chacun a reçu son test dans la tâche qui possède le code.

1. **Fichier JSON avec BOM (U+FEFF)** — certains éditeurs/apps l'ajoutent ; `JSON.parse` échoue et on dirait à tort « n’est pas une sauvegarde ». Attendu : le BOM est ignoré, le fichier est reconnu. → Task 3.
2. **Reprendre deux fois le même fichier** dans le sélecteur (après une erreur, l'utilisateur rechoisit le même `.json` corrigé ou non) — `change` ne se déclenche pas si `input.value` n'a pas été remis à vide. Attendu : chaque choix est traité. → Task 11.
3. **Date de sauvegarde dans le futur** (horloge du téléphone changée, fichier venu d'un autre appareil) — « Il y a -1 jours » serait absurde et N compterait zéro partie. Attendu : « Aujourd’hui » ; les règles restent calmes. → Task 6.
4. **Passage de minuit** — sauvegarde à 23 h 50, lecture à 0 h 10 : moins de 24 h mais un jour civil plus tard. Attendu : « Hier », pas « Aujourd’hui » (différence en jours civils, robuste à l'heure d'été). → Task 6.
5. **Navigateur avec `navigator.share` mais sans `canShare`** (anciens Safari) ou `share` qui rejette autrement qu'en annulation (geste expiré, `NotAllowedError`). Attendu : repli téléchargement, date enregistrée. → Task 10.

---

## Structure des fichiers

**Partie A — bandeau de mise à jour**
- Modifier `vite.config.ts` — `registerType: 'prompt'`.
- Créer `src/ui/UpdateBanner.tsx` + `.module.css` + `.test.tsx` — bandeau présentiel.
- Créer `src/app/UpdatePrompt.tsx` — conteneur `useRegisterSW`.
- Modifier `src/app/App.tsx`, `src/ui/index.ts`, `src/ui/styles/signature.module.css` (base `.calloutBase`).

**Partie B — données**
- Modifier `src/db/db.ts` — table `settings`, schéma v2 ; créer `src/db/db.test.ts` (migration).
- Créer `src/domain/backupFile.ts` + `.test.ts` — types `BackupSnapshot`/`Backup`, `serializeBackup`, `parseBackup`.
- Créer `src/domain/backupReminder.ts` + `.test.ts` — `countUnsavedPlays`, `backupReminder`, constantes.
- Créer `src/db/backupRepository.ts` + `.test.ts` — `readAll`, `restoreAll`, `getLastBackupAt`, `markBackedUp`, `getReminderSnoozedUntil`, `snoozeReminder`.
- Créer `src/features/backup/backupDates.ts` + `.test.ts` — formats relatif/absolu/fichier.
- Créer `src/features/backup/backupData.ts` + `.test.ts` — read-model `loadBackupStatus`.
- Créer `src/features/backup/backupStatus.ts` + `.test.ts` — view-model `backupScreenState`, `reminderCopy`, `footerLine`.

**Partie C — kit**
- Modifier `src/ui/icons/index.tsx` — `Gear`, `Share`, `FolderRestore`, `Info`.
- Créer `src/ui/StatusChip.tsx`, `src/ui/SecondaryButton.tsx`, `src/ui/Counters.tsx`, `src/ui/HeaderIconButton.tsx` (+ `.module.css`, + un `src/ui/BackupKit.test.tsx` commun).
- Modifier `src/ui/ScreenHeader.tsx` (`trailing`), `src/ui/CancelLink.tsx` (`icon`), `src/ui/BottomSheet.tsx` (`body: ReactNode`), `src/ui/index.ts`, `src/ui/gallery/Gallery.tsx`.

**Partie D — flux et écrans**
- Créer `src/features/backup/backupTransport.ts` + `.test.ts` — `buildBackupFile`, `deliverBackup`, `browserTransport`, `forceDownloadTransport`.
- Créer `src/features/backup/backupMessages.ts` — codes → phrases.
- Créer `src/features/backup/RestoreFlow.tsx` + `.module.css` + `.test.tsx` — sélecteur + vérification + feuille + erreur.
- Créer `src/features/backup/BackupScreen.tsx` + `.module.css` + `.test.tsx` — l'écran Sauvegarde.
- Créer `src/features/backup/BackupReminder.tsx` + `.module.css` + `.test.tsx` — le bloc de rappel.
- Créer `src/features/backup/index.ts` — barrel.
- Modifier `src/app/navigation/types.ts` (kind `backup`), `src/app/AppShell.tsx` (+ test), `src/features/collection/CollectionScreen.tsx` (+ `.module.css`, + test).
- Créer `src/db/persistentStorage.ts` + `.test.ts` ; modifier `src/main.tsx` (persist + seam dev).
- Créer `e2e/backup.spec.ts`.
- Modifier `DESIGN.md`, `README.md`.

---

# Partie A — Bandeau « Nouvelle version disponible »

### Task 1 : UpdateBanner + UpdatePrompt + `registerType: 'prompt'`

**Files:**
- Modify: `vite.config.ts:15`
- Create: `src/ui/UpdateBanner.tsx`, `src/ui/UpdateBanner.module.css`, `src/ui/UpdateBanner.test.tsx`
- Create: `src/app/UpdatePrompt.tsx`
- Modify: `src/ui/styles/signature.module.css`, `src/ui/index.ts`, `src/app/App.tsx`

**Interfaces:**
- Produces: `UpdateBanner({ onReload, onDismiss, className? })` ; classe CSS `calloutBase` dans `signature.module.css` (réutilisée par `BackupReminder`, Task 13).

- [ ] **Step 1: Apporter la spec du bandeau sur cette branche**

```bash
git cherry-pick f48ff7c
```
Expected: `docs/superpowers/specs/2026-07-01-pwa-update-prompt-design.md` présent, commit `docs(pwa): spec — prompt de mise à jour « Nouvelle version disponible »` au sommet.

- [ ] **Step 2: Écrire le test qui échoue** — `src/ui/UpdateBanner.test.tsx`

```tsx
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { UpdateBanner } from './UpdateBanner';

describe('UpdateBanner', () => {
  it('announces the new version politely and exposes both actions', () => {
    render(<UpdateBanner onReload={() => {}} onDismiss={() => {}} />);
    expect(screen.getByRole('status')).toHaveTextContent('Nouvelle version disponible');
    expect(screen.getByRole('button', { name: 'Recharger' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Ignorer' })).toBeInTheDocument();
  });

  it('calls onReload on « Recharger » and onDismiss on « Ignorer »', async () => {
    const onReload = vi.fn();
    const onDismiss = vi.fn();
    render(<UpdateBanner onReload={onReload} onDismiss={onDismiss} />);
    await userEvent.click(screen.getByRole('button', { name: 'Recharger' }));
    await userEvent.click(screen.getByRole('button', { name: 'Ignorer' }));
    expect(onReload).toHaveBeenCalledTimes(1);
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });
});
```

- [ ] **Step 3: Lancer, vérifier l'échec**

Run: `npx vitest run src/ui/UpdateBanner.test.tsx`
Expected: FAIL — module `./UpdateBanner` introuvable.

- [ ] **Step 4: Ajouter la base partagée du bloc d'information** dans `src/ui/styles/signature.module.css`, section « Composite bases »

```css
/* An inline/floating callout: raised cream, thin ink outline, CTA radius.
   Shared by UpdateBanner and the backup reminder. */
.calloutBase {
  composes: outlineThin;
  border-radius: var(--radius-cta);
  background: var(--bg-cream-raised);
}
```

- [ ] **Step 5: Implémenter `UpdateBanner`** dans `src/ui/UpdateBanner.tsx` + `.module.css`

`export interface UpdateBannerProps { onReload: () => void; onDismiss: () => void; className?: string }`. Rendu : `<div role="status" aria-live="polite" className={banner}>` contenant le titre « Nouvelle version disponible » (Baloo `--weight-display-extrabold` 15 px, `--ink-primary`), un `<button>` « Recharger » (coral plein, texte `--on-dark-cream`, Baloo 15 px, radius `--radius-round`, contour `outlineThin`, min 44 px) et un `<button aria-label="Ignorer">` avec `<Cross size={20} />` (44 × 44, sans fond, `--ink-muted`).
CSS `.banner` : `composes: calloutBase from './styles/signature.module.css'` ; `position: fixed; left: 50%; transform: translateX(-50%); bottom: calc(62px + max(var(--space-5), env(safe-area-inset-bottom)) + var(--space-3)); z-index: 90;` (62 px = hauteur de la barre du bas hors son padding bas, qui vaut `max(20px, safe-area)`) ; width: min(calc(100% - 2 * var(--space-5)), 350px); display: flex; align-items: center; gap: var(--space-3); padding: var(--space-2) var(--space-2) var(--space-2) var(--space-4)`. Aucune animation.

- [ ] **Step 6: Exporter** depuis `src/ui/index.ts` : `export { UpdateBanner, type UpdateBannerProps } from './UpdateBanner';`

- [ ] **Step 7: Lancer, vérifier le succès**

Run: `npx vitest run src/ui/UpdateBanner.test.tsx`
Expected: PASS.

- [ ] **Step 8: Créer le conteneur** `src/app/UpdatePrompt.tsx` — exactement le composant de la spec PWA §3 (`useRegisterSW` depuis `virtual:pwa-register/react`, rend `UpdateBanner` quand `needRefresh`, `onReload={() => void updateServiceWorker(true)}`, `onDismiss={() => setNeedRefresh(false)}`).

- [ ] **Step 9: Monter et configurer**

Dans `src/app/App.tsx`, rendre `<UpdatePrompt />` en frère de `<AppShell />` à l'intérieur des providers (pas sur le chemin `#/ui-gallery`). Dans `vite.config.ts`, `registerType: 'autoUpdate'` → `'prompt'`. **Pas d'entrée Gallery** pour ce composant (bandeau fixe plein écran, pas une pièce de kit) ; retirer `src/ui/gallery/Gallery.tsx` de la liste des fichiers de cette tâche.

- [ ] **Step 10: Vérifier la suite complète et le build**

Run: `npx vitest run && npm run lint && npm run build`
Expected: tout vert ; `dist/sw.js` produit. **Si** `src/test/smoke.test.tsx` échoue sur `virtual:pwa-register/react`, ajouter dans `src/test/setup.ts` :
```ts
vi.mock('virtual:pwa-register/react', () => ({
  useRegisterSW: () => ({
    needRefresh: [false, () => {}],
    offlineReady: [false, () => {}],
    updateServiceWorker: async () => {},
  }),
}));
```
(avec `import { vi } from 'vitest'`), puis relancer.

- [ ] **Step 11: Commit**

```bash
git add vite.config.ts src/ui/UpdateBanner.tsx src/ui/UpdateBanner.module.css src/ui/UpdateBanner.test.tsx src/ui/styles/signature.module.css src/ui/index.ts src/app/UpdatePrompt.tsx src/app/App.tsx src/test/setup.ts
git commit -m "feat(pwa): bandeau « Nouvelle version disponible » (registerType prompt)"
```

- [ ] **Step 12: Jalon 1 — livraison du bandeau (avec l'accord de Baptiste)**

Demander à Baptiste de valider la livraison. Sur son oui :
```bash
git checkout master && git merge --ff-only feat/sauvegarde-restauration && git push && git checkout feat/sauvegarde-restauration
```
Expected: déploiement Vercel automatique ; la branche `feat/pwa-update-prompt` (spec seule, désormais dans master) peut être supprimée (`git branch -d feat/pwa-update-prompt`). Vérifier sur l'URL de prod, après un second déploiement ultérieur, que le bandeau apparaît.

---

# Partie B — Couche données

### Task 2 : table `settings`, schéma Dexie v2

**Files:**
- Modify: `src/db/db.ts`
- Create: `src/db/db.test.ts`

**Interfaces:**
- Produces: `interface Setting { key: string; value: string }` ; `LudoboxDB.settings: Table<Setting, string>` ; clés utilisées : `'lastBackupAt'`, `'reminderSnoozedUntil'` (valeurs ISO 8601).

- [ ] **Step 1: Écrire le test qui échoue** — `src/db/db.test.ts`

```ts
import Dexie from 'dexie';
import { afterEach, describe, expect, it } from 'vitest';
import { LudoboxDB } from './db';

const name = `test-${crypto.randomUUID()}`;
afterEach(() => Dexie.delete(name));

describe('LudoboxDB schema v2', () => {
  it('upgrades a v1 database in place: data kept, settings table added', async () => {
    const v1 = new Dexie(name);
    v1.version(1).stores({
      games: 'id', players: 'id, status', plays: 'id, gameId', participations: 'id, playId, playerId',
    });
    await v1.table('games').add({ id: 'g1', name: 'Catan', type: 'competitive' });
    v1.close();

    const db = new LudoboxDB(name);
    expect(db.verno).toBe(2);
    expect(await db.games.get('g1')).toMatchObject({ name: 'Catan' });
    await db.settings.put({ key: 'lastBackupAt', value: '2026-10-29T20:14:03.000Z' });
    expect((await db.settings.get('lastBackupAt'))?.value).toBe('2026-10-29T20:14:03.000Z');
    db.close();
  });
});
```

- [ ] **Step 2: Lancer, vérifier l'échec**

Run: `npx vitest run src/db/db.test.ts`
Expected: FAIL — `db.verno` vaut 1 / `db.settings` undefined.

- [ ] **Step 3: Implémenter** dans `src/db/db.ts`

Ajouter `export interface Setting { key: string; value: string }`, le champ `settings!: Table<Setting, string>;`, et après le `version(1)` existant :
```ts
    // v2: additive key/value settings table (backup bookkeeping). Dexie keeps
    // the four data tables untouched across the upgrade.
    this.version(2).stores({ settings: 'key' });
```
Mettre à jour l'en-tête du fichier (cinq tables).

- [ ] **Step 4: Lancer, vérifier le succès**

Run: `npx vitest run src/db`
Expected: PASS (les tests de repos existants restent verts).

- [ ] **Step 5: Commit**

```bash
git add src/db/db.ts src/db/db.test.ts
git commit -m "feat(db): table settings — schéma v2 additif"
```

---

### Task 3 : domaine — `serializeBackup` / `parseBackup`

**Files:**
- Create: `src/domain/backupFile.ts`, `src/domain/backupFile.test.ts`

**Interfaces:**
- Produces:
```ts
export const BACKUP_FORMAT = 'ludobox-backup';
export const BACKUP_VERSION = 1;
export interface BackupSnapshot { games: Game[]; players: Player[]; plays: Play[]; participations: Participation[] }
export interface Backup { exportedAt: Date; data: BackupSnapshot }
export type BackupErrorCode = 'INVALID_FORMAT' | 'UNSUPPORTED_VERSION' | 'CORRUPT';
export type ParseBackupResult = { ok: true; backup: Backup } | { ok: false; code: BackupErrorCode };
export function serializeBackup(snapshot: BackupSnapshot, exportedAt: Date): string;
export function parseBackup(text: string): ParseBackupResult;
```

- [ ] **Step 1: Écrire les tests qui échouent** — `src/domain/backupFile.test.ts`

Fixture `snapshot` : 1 jeu compétitif (`id:'g1'`, avec `minPlayers: 3, maxPlayers: 4, durationMin: 90`), 2 joueurs (`p1` active, `p2` archived), 2 parties de `g1` (`createdAt`/`playedAt` en `Date`, l'une avec `note`, l'autre `coopResult` absent), 3 participations (`score: 10`, `score: null`, `isWinner`). Tests :

```ts
it('round-trips exactly, dates included', () => {
  const text = serializeBackup(snapshot, new Date('2026-10-29T20:14:03.000Z'));
  const res = parseBackup(text);
  expect(res).toEqual({ ok: true, backup: { exportedAt: new Date('2026-10-29T20:14:03.000Z'), data: snapshot } });
});
it('writes the envelope: format, version, exportedAt, counts', () => {
  const json = JSON.parse(serializeBackup(snapshot, new Date('2026-10-29T20:14:03.000Z')));
  expect(json).toMatchObject({ format: 'ludobox-backup', version: 1, exportedAt: '2026-10-29T20:14:03.000Z',
    counts: { games: 1, players: 2, plays: 2, participations: 3 } });
});
it('accepts a leading BOM', () => { expect(parseBackup('﻿' + valid).ok).toBe(true); });
it('accepts records with only the required fields and score: null', ...);   // game sans min/max/durée, play sans note/coopResult
it.each(['not json', '{"format":"other","version":1}', '[]'])('INVALID_FORMAT for %s', ...);
it.each([{ version: 2 }, { version: undefined }])('UNSUPPORTED_VERSION when version is %j', ...);
it.each([
  'data.plays missing', 'game without name', 'player status "gone"', 'play createdAt "hier"',
  'participation score "10"', 'participation isWinner missing',
])('CORRUPT: %s', ...);
it('CORRUPT on a broken reference (participation → unknown play / player, play → unknown game)', ...);
it('CORRUPT on a duplicate id within a table', ...);
it('drops unknown keys instead of carrying them into the app', () => { /* un jeu avec `extra: 1` → absent après parse */ });
```
(`valid` = `serializeBackup(snapshot, …)` ; les cas « CORRUPT » se construisent en mutant `JSON.parse(valid)` puis `JSON.stringify`.)

- [ ] **Step 2: Lancer, vérifier l'échec**

Run: `npx vitest run src/domain/backupFile.test.ts`
Expected: FAIL — module introuvable.

- [ ] **Step 3: Implémenter** `src/domain/backupFile.ts`

`serializeBackup` : `JSON.stringify({ format, version, exportedAt: exportedAt.toISOString(), counts, data: snapshot }, null, 2)` (les `Date` se sérialisent en ISO d'elles-mêmes).
`parseBackup`, dans l'ordre : retirer un `﻿` initial → `JSON.parse` en try/catch → objet non-null **et** `format === BACKUP_FORMAT`, sinon `INVALID_FORMAT` → `version` non-nombre ou `> BACKUP_VERSION` ⇒ `UNSUPPORTED_VERSION`, `≠ 1` sinon ⇒ `CORRUPT` → `exportedAt` chaîne parseable → `data` objet aux quatre tableaux → chaque enregistrement reconstruit **champ par champ** (clés inconnues ignorées) : Game `{ id, name, type ∈ competitive|cooperative, minPlayers?, maxPlayers?, durationMin? }` (optionnels : `undefined` ou nombre fini) ; Player `{ id, name, status ∈ active|archived }` ; Play `{ id, gameId, playedAt, createdAt, note?, coopResult? ∈ success|failure }` (dates : chaîne → `new Date`, `Number.isNaN(getTime())` ⇒ CORRUPT) ; Participation `{ id, playId, playerId, score: null | nombre fini, isWinner: boolean }` ; `id`/chaînes obligatoires non vides → ids uniques par table (`Set`) → références : `play.gameId ∈ games`, `participation.playId ∈ plays`, `participation.playerId ∈ players`. Toute violation ⇒ `{ ok: false, code: 'CORRUPT' }`. Les clés optionnelles absentes ne sont **pas** écrites (`...(note !== undefined ? { note } : {})`, pattern de `playRepository`) pour que le round-trip soit `toEqual`.

- [ ] **Step 4: Lancer, vérifier le succès**

Run: `npx vitest run src/domain/backupFile.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/domain/backupFile.ts src/domain/backupFile.test.ts
git commit -m "feat(domain): format de sauvegarde — serializeBackup / parseBackup"
```

---

### Task 4 : domaine — comptage de N et règle du rappel

**Files:**
- Create: `src/domain/backupReminder.ts`, `src/domain/backupReminder.test.ts`

**Interfaces:**
- Produces:
```ts
export const REMINDER_AFTER_DAYS = 14;
export const SNOOZE_DAYS = 7;
export const DAY_MS = 86_400_000;
export function countUnsavedPlays(plays: Pick<Play, 'createdAt'>[], lastBackupAt: Date | null): number;
export interface ReminderInput { lastBackupAt: Date | null; unsavedCount: number; snoozedUntil: Date | null; now: Date }
export function backupReminder(input: ReminderInput): { dot: boolean; callout: boolean };
export function addDays(date: Date, days: number): Date;
```

- [ ] **Step 1: Écrire les tests qui échouent** — `src/domain/backupReminder.test.ts`

```ts
const now = new Date('2026-10-29T12:00:00Z');
const daysAgo = (d: number) => new Date(now.getTime() - d * DAY_MS);

describe('countUnsavedPlays', () => {
  it('counts every play when never backed up', ...);                      // 3 plays → 3
  it('counts only plays created strictly after the last backup', ...);   // createdAt == lastBackupAt → not counted
});
describe('backupReminder', () => {
  const base = { snoozedUntil: null, now };
  it.each([
    ['never, N≥1', { lastBackupAt: null, unsavedCount: 1 }, true],
    ['never, N=0', { lastBackupAt: null, unsavedCount: 0 }, false],
    ['13 days, N≥1', { lastBackupAt: daysAgo(13), unsavedCount: 5 }, false],
    ['exactly 14 days', { lastBackupAt: daysAgo(14), unsavedCount: 5 }, false],
    ['15 days, N≥1', { lastBackupAt: daysAgo(15), unsavedCount: 5 }, true],
    ['15 days, N=0', { lastBackupAt: daysAgo(15), unsavedCount: 0 }, false],
  ])('%s → dot %s', (_, input, expected) => {
    expect(backupReminder({ ...base, ...input })).toEqual({ dot: expected, callout: expected });
  });
  it('snoozed: dot stays, callout hides, until the snooze passes', () => {
    const active = { ...base, lastBackupAt: null, unsavedCount: 3 };
    expect(backupReminder({ ...active, snoozedUntil: addDays(now, 7) })).toEqual({ dot: true, callout: false });
    expect(backupReminder({ ...active, snoozedUntil: new Date(now.getTime() - 1) })).toEqual({ dot: true, callout: true });
  });
  it('a snooze never shows anything when the base rule is false', ...);  // N=0 + snooze → { false, false }
});
describe('addDays', () => { it('adds whole days', () => expect(addDays(now, 7)).toEqual(new Date('2026-11-05T12:00:00Z'))); });
```

- [ ] **Step 2: Lancer, vérifier l'échec**

Run: `npx vitest run src/domain/backupReminder.test.ts`
Expected: FAIL — module introuvable.

- [ ] **Step 3: Implémenter** `src/domain/backupReminder.ts`

`dot = unsavedCount >= 1 && (lastBackupAt === null || now.getTime() - lastBackupAt.getTime() > REMINDER_AFTER_DAYS * DAY_MS)` ; `callout = dot && !(snoozedUntil !== null && snoozedUntil.getTime() > now.getTime())`. `countUnsavedPlays` : `lastBackupAt === null ? plays.length : plays.filter(p => p.createdAt.getTime() > lastBackupAt.getTime()).length`. `addDays` : `new Date(date.getTime() + days * DAY_MS)`.

- [ ] **Step 4: Lancer, vérifier le succès**

Run: `npx vitest run src/domain/backupReminder.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/domain/backupReminder.ts src/domain/backupReminder.test.ts
git commit -m "feat(domain): règle du rappel de sauvegarde et comptage des parties non sauvegardées"
```

---

### Task 5 : `backupRepository`

**Files:**
- Create: `src/db/backupRepository.ts`, `src/db/backupRepository.test.ts`

**Interfaces:**
- Consumes: `LudoboxDB` (Task 2), `Backup`/`BackupSnapshot` (Task 3).
- Produces: `createBackupRepository(db = defaultDb)` renvoyant
```ts
{
  readAll(): Promise<BackupSnapshot>;                 // les quatre tables, telles quelles (archivés compris)
  restoreAll(backup: Backup): Promise<void>;          // transaction rw : clear ×4, bulkAdd ×4, lastBackupAt = exportedAt, snooze effacé
  getLastBackupAt(): Promise<Date | null>;
  markBackedUp(at: Date): Promise<void>;              // lastBackupAt = at, snooze effacé
  getReminderSnoozedUntil(): Promise<Date | null>;
  snoozeReminder(until: Date): Promise<void>;
}
```
et le singleton `export const backupRepository = createBackupRepository();`.

- [ ] **Step 1: Écrire les tests qui échouent** — `src/db/backupRepository.test.ts` (même squelette `beforeEach`/`afterEach` que `playRepository.test.ts`, avec les quatre repos + `createBackupRepository(db)`)

```ts
it('readAll returns the four tables, archived players included', ...);   // créer 1 jeu, 2 joueurs dont 1 archivé, 1 partie → longueurs 1/2/1/n
it('restoreAll replaces everything: previous rows are gone, file rows are in', async () => {
  // seed via repos (Catan + 1 partie), puis restoreAll({ exportedAt, data: { games:[{id:'x', name:'Azul', type:'competitive'}], players:[], plays:[], participations:[] } })
  expect((await db.games.toArray()).map(g => g.name)).toEqual(['Azul']);
  expect(await db.plays.count()).toBe(0);
  expect(await db.participations.count()).toBe(0);
});
it('restoreAll sets lastBackupAt to the file date and clears a pending snooze', ...);
it('restoreAll is atomic: a write failure leaves the previous content intact', async () => {
  // backup dont participations contient deux lignes avec le même id → bulkAdd rejette
  await expect(backup.restoreAll(broken)).rejects.toBeDefined();
  expect((await db.games.toArray()).map(g => g.name)).toEqual(['Catan']);   // le seed d'origine
  expect(await backup.getLastBackupAt()).toBeNull();
});
it('getLastBackupAt is null until markBackedUp, then round-trips the date', ...);
it('markBackedUp clears the snooze; snoozeReminder round-trips', ...);
```

- [ ] **Step 2: Lancer, vérifier l'échec**

Run: `npx vitest run src/db/backupRepository.test.ts`
Expected: FAIL — module introuvable.

- [ ] **Step 3: Implémenter** `src/db/backupRepository.ts`

Clés : `const LAST_BACKUP_AT = 'lastBackupAt'; const SNOOZED_UNTIL = 'reminderSnoozedUntil';`. Lecture d'une date : `settings.get(key)` → `value ? new Date(value) : null`. `restoreAll` : `db.transaction('rw', db.games, db.players, db.plays, db.participations, db.settings, async () => { await Promise.all([games.clear(), …]); await games.bulkAdd(data.games); … ; await settings.put({ key: LAST_BACKUP_AT, value: exportedAt.toISOString() }); await settings.delete(SNOOZED_UNTIL); })`.

- [ ] **Step 4: Lancer, vérifier le succès**

Run: `npx vitest run src/db/backupRepository.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/db/backupRepository.ts src/db/backupRepository.test.ts
git commit -m "feat(db): backupRepository — lecture en masse, restoreAll transactionnel, date de sauvegarde et report"
```

---

### Task 6 : formats de date

**Files:**
- Create: `src/features/backup/backupDates.ts`, `src/features/backup/backupDates.test.ts`

**Interfaces:**
- Produces:
```ts
export function calendarDaysBetween(from: Date, to: Date): number;          // jours civils locaux, to − from, peut être ≤ 0
export function formatRelativeDay(date: Date, now: Date): string;           // « Aujourd’hui » | « Hier » | « Il y a N jours »
export function formatBackupDate(date: Date, now: Date): string;            // « Le 29 octobre à 21 h 14 » (même jour) | « Le 25 septembre » | « Le 25 septembre 2025 »
export function formatBackupFileDate(date: Date): string;                   // « 25 septembre 2026 »
export function backupFileName(date: Date): string;                         // ludobox-sauvegarde-2026-10-29.json (date locale)
```

- [ ] **Step 1: Écrire les tests qui échouent** — `src/features/backup/backupDates.test.ts` (dates construites en **local** : `new Date(2026, 9, 29, 21, 14)`)

```ts
const now = new Date(2026, 9, 29, 12, 0);
it.each([
  [new Date(2026, 9, 29, 8, 0), 'Aujourd’hui'],
  [new Date(2026, 9, 28, 23, 50), 'Hier'],              // < 24 h mais jour civil précédent (Review Focus 4)
  [new Date(2026, 8, 25, 12, 0), 'Il y a 34 jours'],
  [new Date(2026, 9, 30, 9, 0), 'Aujourd’hui'],         // futur → clampé (Review Focus 3)
])('formatRelativeDay(%s) → %s', ...);
it('formatBackupDate: same day shows the time, same year omits it, other year adds it', () => {
  expect(formatBackupDate(new Date(2026, 9, 29, 21, 14), now)).toBe('Le 29 octobre à 21 h 14');
  expect(formatBackupDate(new Date(2026, 9, 29, 9, 5), now)).toBe('Le 29 octobre à 9 h 05');
  expect(formatBackupDate(new Date(2026, 8, 25), now)).toBe('Le 25 septembre');
  expect(formatBackupDate(new Date(2025, 11, 31), now)).toBe('Le 31 décembre 2025');
});
it('formatBackupFileDate always carries the year', () => expect(formatBackupFileDate(new Date(2026, 8, 25))).toBe('25 septembre 2026'));
it('backupFileName uses the local date', () => expect(backupFileName(new Date(2026, 9, 30, 0, 30))).toBe('ludobox-sauvegarde-2026-10-30.json'));
```

- [ ] **Step 2: Lancer, vérifier l'échec**

Run: `npx vitest run src/features/backup/backupDates.test.ts`
Expected: FAIL — module introuvable.

- [ ] **Step 3: Implémenter** `src/features/backup/backupDates.ts`

`calendarDaysBetween` : `Math.round((startOfDay(to) - startOfDay(from)) / DAY_MS)` avec `startOfDay = new Date(d.getFullYear(), d.getMonth(), d.getDate())` (robuste à l'heure d'été). Relatif : `d ≤ 0` → Aujourd’hui ; `1` → Hier ; sinon `Il y a ${d} jours`. Absolu : `new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long' })` (+ `year: 'numeric'` si année ≠ `now`), préfixe « Le » ; même jour civil → `Le ${dayMonth} à ${getHours()} h ${String(getMinutes()).padStart(2, '0')}`. Nom de fichier : `AAAA-MM-JJ` depuis `getFullYear/getMonth+1/getDate` avec `padStart(2, '0')`.

- [ ] **Step 4: Lancer, vérifier le succès**

Run: `npx vitest run src/features/backup/backupDates.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/features/backup/backupDates.ts src/features/backup/backupDates.test.ts
git commit -m "feat(backup): formats de date relatifs, absolus et nom de fichier"
```

---

### Task 7 : read-model `loadBackupStatus` et view-model de l'écran

**Files:**
- Create: `src/features/backup/backupData.ts`, `src/features/backup/backupData.test.ts`
- Create: `src/features/backup/backupStatus.ts`, `src/features/backup/backupStatus.test.ts`

**Interfaces:**
- Consumes: `countUnsavedPlays` (Task 4), `backupRepository` (Task 5), formats (Task 6), `plural` (`@/ui`).
- Produces:
```ts
// backupData.ts
export interface BackupTotals { games: number; players: number; plays: number }
export interface BackupStatus { lastBackupAt: Date | null; snoozedUntil: Date | null; unsavedCount: number; totals: BackupTotals }
export interface BackupStatusDeps {
  games: Pick<typeof gameRepository, 'getAll'>;
  players: Pick<typeof playerRepository, 'getAll'>;      // tous statuts
  plays: Pick<typeof playRepository, 'listAll'>;
  backup: Pick<typeof backupRepository, 'getLastBackupAt' | 'getReminderSnoozedUntil'>;
}
export async function loadBackupStatus(deps?: BackupStatusDeps): Promise<BackupStatus>;

// backupStatus.ts
export interface BackupScreenView {
  headline: string; subline: string;
  chip: { tone: 'coral' | 'teal'; label: string } | null;
  ctaDormant: boolean; footer: string;
}
export function backupScreenState(status: BackupStatus, now: Date): BackupScreenView;
export function reminderCopy(status: Pick<BackupStatus, 'lastBackupAt' | 'unsavedCount'>, now: Date): { title: string; subline: string };
export function headerIconLabel(unsavedCount: number, dot: boolean): string;   // « Sauvegarde » | « Sauvegarde — 12 parties pas encore à l’abri »
```

- [ ] **Step 1: Écrire les tests qui échouent**

`backupData.test.ts` (fakes en mémoire pour les quatre deps) :
```ts
it('counts games, all players (archived included) and plays, and N against the last backup', async () => {
  // 2 jeux, 3 joueurs (1 archivé), plays createdAt [09-01, 10-20, 10-28], lastBackupAt 10-15 → unsavedCount 2, totals {2,3,3}
});
it('never backed up: every play is unsaved, dates are null', ...);
```
`backupStatus.test.ts` (`now = new Date(2026, 9, 29, 12, 0)`, helpers `status({...})`) — une ligne par ligne du tableau §4.2 :
```ts
it('app vide → Jamais, nothing to shelter, no chip, dormant CTA', () => expect(view).toEqual({
  headline: 'Jamais', subline: 'Rien à mettre à l’abri pour l’instant', chip: null, ctaDormant: true,
  footer: 'Dans l’app aujourd’hui : 0 jeu · 0 joueur · 0 partie' }));
it('app vide but backed up before → relative headline', ...);                     // headline 'Il y a 34 jours'
it('never, games/players, 0 play → coral « Pas encore à l’abri »', ...);          // subline 'Tes jeux et joueurs ne vivent que sur ce téléphone'
it('never, N=40 → coral « 40 parties pas encore à l’abri »', ...);                // subline '40 parties ne vivent que sur ce téléphone'
it('never, N=1 → singular everywhere', ...);                                      // '1 partie ne vit que sur ce téléphone' / '1 partie pas encore à l’abri'
it('saved 34 days ago, N=12 → « Le 25 septembre · 12 parties ajoutées depuis »', ...);   // headline 'Il y a 34 jours', chip coral '12 parties pas encore à l’abri'
it('saved today, N=0 → teal « Tout est à l’abri » with the time', ...);           // subline 'Le 29 octobre à 9 h 05 · rien d’ajouté depuis'
it('footer agrees: 5 jeux · 12 joueurs · 40 parties', ...);
it('reminderCopy: never → « Aucune sauvegarde pour l’instant » / « 40 parties ne vivent que sur ce téléphone. »', ...);
it('reminderCopy: saved → « Dernière sauvegarde il y a 34 jours » / « 12 parties ajoutées depuis. »', ...);
it('headerIconLabel adds the count only when the dot shows', ...);
```

- [ ] **Step 2: Lancer, vérifier l'échec**

Run: `npx vitest run src/features/backup`
Expected: FAIL — modules introuvables.

- [ ] **Step 3: Implémenter**

`loadBackupStatus` : `Promise.all` des quatre lectures + `countUnsavedPlays(plays, lastBackupAt)`. `backupScreenState` : `empty = totals.games === 0 && totals.players === 0 && totals.plays === 0` ; `headline = lastBackupAt ? formatRelativeDay(lastBackupAt, now) : 'Jamais'` ; puis les cinq branches du tableau, textes **exactement** ceux des tests ; `chip` coral pour toute branche « pas à l'abri », teal pour « Tout est à l’abri » ; `footer` avec `plural` (jeu/jeux, joueur/joueurs, partie/parties). `reminderCopy` : titre « Dernière sauvegarde » + relatif en minuscule initiale (`il y a 34 jours`) ou « Aucune sauvegarde pour l’instant » ; sous-ligne avec point final.

- [ ] **Step 4: Lancer, vérifier le succès**

Run: `npx vitest run src/features/backup`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/features/backup/backupData.ts src/features/backup/backupData.test.ts src/features/backup/backupStatus.ts src/features/backup/backupStatus.test.ts
git commit -m "feat(backup): read-model loadBackupStatus et view-model de l'écran Sauvegarde"
```

---

# Partie C — Kit

### Task 8 : icônes, `StatusChip`, `SecondaryButton`, `Counters`

**Files:**
- Modify: `src/ui/icons/index.tsx`, `src/ui/index.ts`, `src/ui/gallery/Gallery.tsx`
- Create: `src/ui/StatusChip.tsx` + `.module.css`, `src/ui/SecondaryButton.tsx` + `.module.css`, `src/ui/Counters.tsx` + `.module.css`, `src/ui/BackupKit.test.tsx`

**Interfaces:**
- Produces: icônes `Gear`, `Share`, `FolderRestore`, `Info` (mêmes props `IconProps`) ;
```ts
export interface StatusChipProps { tone: 'coral' | 'teal'; icon: ReactNode; label: string; className?: string }
export interface SecondaryButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> { label: string; icon?: ReactNode }
export interface CountersProps { items: ReadonlyArray<{ value: number; label: string }>; className?: string }  // 2 à 3 compteurs
```

- [ ] **Step 1: Écrire les tests qui échouent** — `src/ui/BackupKit.test.tsx`

```tsx
it('StatusChip renders icon + text (never color alone)', () => { render(<StatusChip tone="teal" icon={<Check />} label="Tout est à l’abri" />); expect(screen.getByText('Tout est à l’abri')).toBeInTheDocument(); });
it('SecondaryButton is a button with its label and forwards onClick', ...);
it('Counters renders each value over its label', () => {
  render(<Counters items={[{ value: 5, label: 'Jeux' }, { value: 12, label: 'Joueurs' }, { value: 40, label: 'Parties' }]} />);
  expect(screen.getByText('40')).toBeInTheDocument(); expect(screen.getByText('Parties')).toBeInTheDocument();
});
```

- [ ] **Step 2: Lancer, vérifier l'échec**

Run: `npx vitest run src/ui/BackupKit.test.tsx`
Expected: FAIL — modules introuvables.

- [ ] **Step 3: Ajouter les quatre icônes** dans `src/ui/icons/index.tsx` (tracés `stroke`, `currentColor`, viewBox 24, comme les autres) :
  - `Gear` : `<circle cx="12" cy="12" r="3" />` + le tracé engrenage de la maquette `1-emplacement.html` (ligne du `.iconbtn`).
  - `Share` : `<path d="M12 15V4M8 8l4-4 4 4M5 12v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6" />`.
  - `FolderRestore` : `<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM12 17v-6M9.5 13.5 12 11l2.5 2.5" />`.
  - `Info` : `<circle cx="12" cy="12" r="9" /><path d="M12 11v5" /><circle cx="12" cy="7.5" r="0.9" fill="currentColor" />`.

- [ ] **Step 4: Implémenter les trois composants**

`StatusChip` : `<span>` pilule, `display:inline-flex; gap: var(--space-1); padding: var(--space-1) var(--space-3); border-radius: var(--radius-round); color: var(--on-dark-cream); font: --font-text bold 13px; line-height: 1` ; `.coral`/`.teal` en fond (mêmes valeurs que `ResultChip.module.css`).
`SecondaryButton` : `<button type="button">` plein-largeur, `composes: outlineThin from './styles/signature.module.css'`, `min-height: 52px; border-radius: var(--radius-cta); background: var(--surface-white); color: var(--ink-primary); font: --font-display --weight-display-bold 16px; gap: var(--space-2)`, **aucune ombre** ; icône optionnelle devant.
`Counters` : `display:flex; align-items:stretch` ; chaque item `flex:1; flex-direction:column; align-items:center; gap: var(--space-1)` ; nombre Baloo `--weight-display-extrabold` 34 px, `line-height: var(--type-counter-lh)`, `letter-spacing: var(--type-counter-tracking)`, `--ink-primary` ; libellé Hanken `--weight-text-extrabold` 11 px, `letter-spacing: var(--type-section-label-tracking)`, `text-transform: uppercase`, `--ink-muted` ; `.item + .item { border-left: var(--outline-thin) solid var(--ink-primary) }`.

- [ ] **Step 5: Exporter et exposer** — `src/ui/index.ts` (trois composants + leurs types) ; `Gallery.tsx` section `15 · Sauvegarde · chips / bouton secondaire / compteurs` montrant un `StatusChip` coral (`<Info size={14} />`, « 12 parties pas encore à l’abri ») et teal (`<Check size={14} />`, « Tout est à l’abri »), un `SecondaryButton` « Restaurer depuis un fichier… » avec `<FolderRestore size={20} />`, et `Counters` 5 / 12 / 40.

- [ ] **Step 6: Lancer, vérifier le succès**

Run: `npx vitest run src/ui && npm run lint`
Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add src/ui/icons/index.tsx src/ui/StatusChip.tsx src/ui/StatusChip.module.css src/ui/SecondaryButton.tsx src/ui/SecondaryButton.module.css src/ui/Counters.tsx src/ui/Counters.module.css src/ui/BackupKit.test.tsx src/ui/index.ts src/ui/gallery/Gallery.tsx
git commit -m "feat(ui): icônes sauvegarde, StatusChip, SecondaryButton, Counters"
```

---

### Task 9 : `HeaderIconButton`, `ScreenHeader.trailing`, `CancelLink.icon`, `BottomSheet` à contenu riche

**Files:**
- Create: `src/ui/HeaderIconButton.tsx` + `.module.css`
- Modify: `src/ui/ScreenHeader.tsx` + `.module.css`, `src/ui/CancelLink.tsx` + `.module.css`, `src/ui/BottomSheet.tsx` + `.module.css`, `src/ui/BackupKit.test.tsx`, `src/ui/index.ts`, `src/ui/gallery/Gallery.tsx`

**Interfaces:**
- Produces:
```ts
export interface HeaderIconButtonProps { label: string; icon: ReactNode; badge?: boolean; onClick: () => void; className?: string }
export interface ScreenHeaderProps { title: string; subtitle?: string; trailing?: ReactNode }
export interface CancelLinkProps { onClick: () => void; label?: string; icon?: ReactNode }
export interface BottomSheetProps { …; body: ReactNode }   // string → <p>, sinon rendu tel quel
```

- [ ] **Step 1: Ajouter les tests qui échouent** à `src/ui/BackupKit.test.tsx`

```tsx
it('HeaderIconButton exposes its full label and an aria-hidden badge when asked', () => {
  const { container } = render(<HeaderIconButton label="Sauvegarde — 12 parties pas encore à l’abri" icon={<Gear />} badge onClick={() => {}} />);
  expect(screen.getByRole('button', { name: 'Sauvegarde — 12 parties pas encore à l’abri' })).toBeInTheDocument();
  expect(container.querySelector('[data-badge]')).toHaveAttribute('aria-hidden', 'true');
});
it('HeaderIconButton renders no badge by default', ...);
it('ScreenHeader renders the trailing slot beside the title', () => { render(<ScreenHeader title="Collection" trailing={<button>x</button>} />); expect(screen.getByRole('button', { name: 'x' })).toBeInTheDocument(); });
it('CancelLink renders an optional leading icon', ...);          // icône avec title → getByRole('img')
it('BottomSheet accepts rich body content', () => { render(<BottomSheet open icon={<Trash />} title="T" body={<div data-testid="rich" />} actionLabel="Ok" onAction={() => {}} onCancel={() => {}} />); expect(screen.getByTestId('rich')).toBeInTheDocument(); });
```

- [ ] **Step 2: Lancer, vérifier l'échec**

Run: `npx vitest run src/ui/BackupKit.test.tsx`
Expected: FAIL.

- [ ] **Step 3: Implémenter**

`HeaderIconButton` : `<button type="button" aria-label={label}>` 44 × 44, `composes: outlineThin shadowSoft`, `border-radius: var(--radius-round); background: var(--surface-white); color: var(--ink-primary); position: relative; display:inline-flex; align-items:center; justify-content:center` ; badge `<span data-badge aria-hidden="true">` absolu `top: -2px; right: -2px; width: 12px; height: 12px; border-radius: var(--radius-round); background: var(--coral); border: var(--outline-thin) solid var(--bg-cream)`.
`ScreenHeader` : envelopper `<h1>` + `trailing` dans `<div className={styles.row}>` (`display:flex; align-items:center; justify-content:space-between; gap: var(--space-3)`) ; le sous-titre reste dessous.
`CancelLink` : `{icon ? <span className={styles.icon}>{icon}</span> : null}` avant le libellé, `gap: var(--space-2)`.
`BottomSheet` : `body: ReactNode` ; `typeof body === 'string' ? <p className={styles.body}>{body}</p> : <div className={styles.rich}>{body}</div>` avec `.rich { width: 100%; display:flex; flex-direction:column; align-items:center; gap: var(--space-3) }`.

- [ ] **Step 4: Exporter et exposer** — `index.ts` (`HeaderIconButton`) ; `Gallery.tsx` : ajouter à la section 15 un `HeaderIconButton` avec et sans `badge`, et un `CancelLink` avec `<FolderRestore size={18} />` « J’ai une sauvegarde à restaurer ».

- [ ] **Step 5: Lancer la suite UI + app** (les écrans existants consomment `ScreenHeader`, `CancelLink`, `BottomSheet`)

Run: `npx vitest run && npm run lint`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add src/ui
git commit -m "feat(ui): HeaderIconButton, ScreenHeader.trailing, CancelLink.icon, BottomSheet à contenu riche"
```

---

# Partie D — Flux et écrans

### Task 10 : transport — partage ou téléchargement

**Files:**
- Create: `src/features/backup/backupTransport.ts`, `src/features/backup/backupTransport.test.ts`

**Interfaces:**
- Consumes: `serializeBackup` (Task 3), `backupFileName` (Task 6).
- Produces:
```ts
export interface BackupTransport {
  canShare: (file: File) => boolean;
  share: (file: File) => Promise<void>;
  download: (file: File) => void;
}
export type DeliveryResult = 'shared' | 'downloaded' | 'cancelled';
export function buildBackupFile(snapshot: BackupSnapshot, exportedAt: Date): File;   // name = backupFileName, type 'application/json'
export async function deliverBackup(file: File, transport?: BackupTransport): Promise<DeliveryResult>;
export function browserTransport(): BackupTransport;    // navigator.canShare?.({ files }) / navigator.share / <a download>
export function forceDownloadTransport(): void;          // couture de test (seam dev) : browserTransport().canShare renvoie false ensuite
```

- [ ] **Step 1: Écrire les tests qui échouent** — `src/features/backup/backupTransport.test.ts`

```ts
const file = () => new File(['{}'], 'ludobox-sauvegarde-2026-10-29.json', { type: 'application/json' });
const transport = (over: Partial<BackupTransport>): BackupTransport => ({ canShare: () => true, share: vi.fn(async () => {}), download: vi.fn(), ...over });

it('shares when the browser can share files', async () => { expect(await deliverBackup(file(), transport({}))).toBe('shared'); });
it('downloads when files cannot be shared', async () => { const t = transport({ canShare: () => false }); expect(await deliverBackup(file(), t)).toBe('downloaded'); expect(t.download).toHaveBeenCalledOnce(); });
it('a cancelled share (AbortError) changes nothing', async () => {
  const t = transport({ share: async () => { throw new DOMException('cancel', 'AbortError'); } });
  expect(await deliverBackup(file(), t)).toBe('cancelled'); expect(t.download).not.toHaveBeenCalled();
});
it('any other share failure falls back to download', async () => {      // Review Focus 5
  const t = transport({ share: async () => { throw new DOMException('gesture', 'NotAllowedError'); } });
  expect(await deliverBackup(file(), t)).toBe('downloaded');
});
it('browserTransport: share without canShare (old Safari) means download', () => {   // Review Focus 5
  vi.stubGlobal('navigator', { share: async () => {} });
  expect(browserTransport().canShare(file())).toBe(false);
  vi.unstubAllGlobals();
});
it('forceDownloadTransport disables sharing', () => {
  vi.stubGlobal('navigator', { share: async () => {}, canShare: () => true });
  forceDownloadTransport();
  expect(browserTransport().canShare(file())).toBe(false);
  vi.unstubAllGlobals();
});
it('buildBackupFile names the file by local date and types it as JSON', ...);
```
(`forceDownloadTransport` pose un drapeau de module non réinitialisable : garder ce test **en dernier** dans le fichier.)

- [ ] **Step 2: Lancer, vérifier l'échec**

Run: `npx vitest run src/features/backup/backupTransport.test.ts`
Expected: FAIL — module introuvable.

- [ ] **Step 3: Implémenter** `src/features/backup/backupTransport.ts`

`deliverBackup` : si `!transport.canShare(file)` → `download` → `'downloaded'` ; sinon `try { await share(file); return 'shared' } catch (e) { if (e instanceof DOMException && e.name === 'AbortError') return 'cancelled'; transport.download(file); return 'downloaded'; }`.
`browserTransport` : `canShare: f => !downloadOnly && typeof navigator.canShare === 'function' && typeof navigator.share === 'function' && navigator.canShare({ files: [f] })` ; `share: f => navigator.share({ files: [f], title: 'Sauvegarde Ludobox' })` ; `download` : `const url = URL.createObjectURL(file); const a = document.createElement('a'); a.href = url; a.download = file.name; document.body.append(a); a.click(); a.remove(); URL.revokeObjectURL(url)`. `let downloadOnly = false` au niveau module, posé par `forceDownloadTransport`.

- [ ] **Step 4: Lancer, vérifier le succès**

Run: `npx vitest run src/features/backup/backupTransport.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/features/backup/backupTransport.ts src/features/backup/backupTransport.test.ts
git commit -m "feat(backup): transport — feuille de partage avec repli téléchargement"
```

---

### Task 11 : `RestoreFlow` — sélecteur, vérification, feuille de confirmation, erreurs

**Files:**
- Create: `src/features/backup/backupMessages.ts`
- Create: `src/features/backup/RestoreFlow.tsx`, `src/features/backup/RestoreFlow.module.css`, `src/features/backup/RestoreFlow.test.tsx`

**Interfaces:**
- Consumes: `parseBackup` (Task 3), `backupRepository.restoreAll` (Task 5), `formatBackupFileDate` (Task 6), `BottomSheet` riche + `Counters` + `FolderRestore` + `Info` (Tasks 8–9).
- Produces:
```ts
// backupMessages.ts
export function backupErrorMessage(code: BackupErrorCode): string;
export const RESTORE_FAILED_MESSAGE = 'La restauration n’a pas abouti. Rien n’a été modifié.';   // [rédacteur] échec d'écriture

// RestoreFlow.tsx
export interface RestoreFlowHandle { open: () => void }
export interface RestoreFlowProps {
  ref?: Ref<RestoreFlowHandle>;
  onRestored: () => void;
  restore?: (backup: Backup) => Promise<void>;   // défaut : backupRepository.restoreAll
}
export function RestoreFlow(props: RestoreFlowProps): JSX.Element;
```
Rendu : `<input type="file" accept=".json,application/json" hidden data-testid="restore-file-input" />`, puis `{error && <p role="alert" className={styles.error}>{error}</p>}`, puis la feuille `BottomSheet` (`icon={<FolderRestore size={30} />}`, `title="Restaurer cette sauvegarde ?"`, `actionLabel="Restaurer"`, corps = ligne « Sauvegarde du 25 septembre 2026 » (Baloo 600 17 px) + `Counters` Jeux/Joueurs/Parties + avertissement `<p>` avec `<Info size={18} />` coral + « Tout ce qui est dans l’app aujourd’hui sera remplacé par ce contenu. » (Hanken 14 px `--ink-primary`, aligné à gauche, `gap: var(--space-2)`)).

- [ ] **Step 1: Écrire les tests qui échouent** — `src/features/backup/RestoreFlow.test.tsx`

Helpers : `const pick = (text: string) => fireEvent.change(screen.getByTestId('restore-file-input'), { target: { files: [new File([text], 'b.json', { type: 'application/json' })] } });` ; un harnais `<Host />` qui rend `<RestoreFlow ref={ref} onRestored={onRestored} restore={restore} />` et un bouton « ouvrir » appelant `ref.current?.open()` ; `valid = serializeBackup(snapshot, new Date(2026, 8, 25))` avec 5 jeux / 12 joueurs / 40 parties (fabriqués en boucle, références cohérentes).

```tsx
it('an invalid file shows a calm alert and never opens the sheet', async () => {
  pick('{"hello":1}');
  expect(await screen.findByRole('alert')).toHaveTextContent('Ce fichier n’est pas une sauvegarde Ludobox.');
  expect(screen.queryByRole('dialog')).toBeNull();
});
it('a newer version and a corrupt file each get their own sentence', ...);
it('a valid file opens the sheet with the file date, counters and the warning', async () => {
  pick(valid);
  const dialog = await screen.findByRole('dialog', { name: 'Restaurer cette sauvegarde ?' });
  expect(within(dialog).getByText('Sauvegarde du 25 septembre 2026')).toBeInTheDocument();
  expect(within(dialog).getByText('40')).toBeInTheDocument();
  expect(within(dialog).getByText('Parties')).toBeInTheDocument();
  expect(within(dialog).getByText('Tout ce qui est dans l’app aujourd’hui sera remplacé par ce contenu.')).toBeInTheDocument();
});
it('« Restaurer » writes through `restore` then calls onRestored; « Annuler » does neither', ...);
it('a failed write shows RESTORE_FAILED_MESSAGE and keeps the sheet closed', ...);
it('open() clears the input value before opening the picker, so the same file can be chosen again', async () => {   // Review Focus 2
  const input = screen.getByTestId('restore-file-input') as HTMLInputElement;
  const valueSet = vi.spyOn(HTMLInputElement.prototype, 'value', 'set');
  const click = vi.spyOn(input, 'click').mockImplementation(() => {});
  await userEvent.click(screen.getByRole('button', { name: 'ouvrir' }));
  expect(valueSet).toHaveBeenCalledWith('');
  expect(valueSet.mock.invocationCallOrder[0]).toBeLessThan(click.mock.invocationCallOrder[0]);
  valueSet.mockRestore();
});
```

- [ ] **Step 2: Lancer, vérifier l'échec**

Run: `npx vitest run src/features/backup/RestoreFlow.test.tsx`
Expected: FAIL — modules introuvables.

- [ ] **Step 3: Implémenter**

`backupErrorMessage` : `INVALID_FORMAT` → « Ce fichier n’est pas une sauvegarde Ludobox. » ; `UNSUPPORTED_VERSION` → « Cette sauvegarde vient d’une version plus récente de Ludobox. » ; `CORRUPT` → « Cette sauvegarde est incomplète ou abîmée. ».
`RestoreFlow` : état `{ error: string | null; pending: Backup | null }` ; `useImperativeHandle(ref, () => ({ open: () => { const el = inputRef.current; if (!el) return; el.value = ''; el.click(); } }))` ; `onChange` : `const file = e.target.files?.[0]; if (!file) return;` → lecture par **`FileReader.readAsText`** (jsdom n'a pas `Blob.text()`) dans une promesse → `parseBackup(text)` → `ok` ⇒ `setPending(backup); setError(null)` ; sinon `setError(backupErrorMessage(code))` ; erreur de lecture ⇒ message `CORRUPT`. Action : `try { await restore(pending); setPending(null); onRestored(); } catch { setPending(null); setError(RESTORE_FAILED_MESSAGE); }`. Annuler : `setPending(null)`. `.error` : Hanken 14 px, `color: var(--coral)`, `display:flex; gap: var(--space-2)` avec `<Info size={18} />` — sur fond `--bg-cream` (4,96:1, conforme).

- [ ] **Step 4: Lancer, vérifier le succès**

Run: `npx vitest run src/features/backup/RestoreFlow.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/features/backup/backupMessages.ts src/features/backup/RestoreFlow.tsx src/features/backup/RestoreFlow.module.css src/features/backup/RestoreFlow.test.tsx
git commit -m "feat(backup): RestoreFlow — sélecteur, vérification, feuille de confirmation, erreurs"
```

---

### Task 12 : écran `BackupScreen` + navigation

**Files:**
- Create: `src/features/backup/BackupScreen.tsx`, `src/features/backup/BackupScreen.module.css`, `src/features/backup/BackupScreen.test.tsx`, `src/features/backup/index.ts`
- Modify: `src/app/navigation/types.ts`, `src/app/AppShell.tsx`, `src/app/AppShell.test.tsx`

**Interfaces:**
- Consumes: `loadBackupStatus`, `backupScreenState` (Task 7), `backupRepository.readAll`/`markBackedUp` (Task 5), `buildBackupFile`/`deliverBackup` (Task 10), `RestoreFlow` (Task 11), `StatusChip`/`SecondaryButton`/`Share`/`Info`/`Check` (Task 8), `BackHeader`, `Button`.
- Produces: `Screen` kind `{ kind: 'backup'; id: 'backup'; depth: number }` ; `BackupScreen({ transport?: BackupTransport; now?: () => Date })` (défauts : `browserTransport()`, `() => new Date()`) ; barrel `src/features/backup/index.ts` exportant exactement : `BackupScreen`, `type BackupScreenProps`, `BackupReminder` (ajouté en Task 13), `RestoreFlow`, `type RestoreFlowHandle`, `loadBackupStatus`, `type BackupStatus`, `reminderCopy`, `headerIconLabel`, `forceDownloadTransport`.

- [ ] **Step 1: Écrire les tests qui échouent** — `src/features/backup/BackupScreen.test.tsx`

Harnais : singleton `db` vidé avant/après (comme `CollectionScreen.test.tsx`) ; rendu dans un **faux** `NavigationContext.Provider` (`import { NavigationContext, type NavigationApi } from '@/app/navigation/NavigationContext'`) : `nav = { state: initialNavState, push: vi.fn(), pop: vi.fn(), selectTab: vi.fn(), resetToRoot: vi.fn(), registerBackGuard: vi.fn(() => () => {}) }` ; `transport` injecté `{ canShare: () => false, share: async () => {}, download: vi.fn() }` ; horloge **réelle** (les parties seedées ont un `createdAt` réel, la date de sauvegarde doit lui être postérieure).

```tsx
it('empty app: « Jamais », nothing to shelter, dormant CTA, no chip', async () => {
  renderScreen();
  expect(await screen.findByRole('heading', { name: 'Sauvegarde' })).toBeInTheDocument();
  expect(screen.getByText('Jamais')).toBeInTheDocument();
  expect(screen.getByText('Rien à mettre à l’abri pour l’instant')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Sauvegarder maintenant' })).toBeDisabled();
  expect(screen.getByText('Dans l’app aujourd’hui : 0 jeu · 0 joueur · 0 partie')).toBeInTheDocument();
});
it('never backed up with plays: coral chip counts them; footer counts archived players too', ...);  // 1 jeu, 2 joueurs (1 archivé), 3 parties
it('saving builds the file, delivers it, records the date and flips to « Tout est à l’abri »', async () => {
  // seed, click CTA → transport.download appelé avec un File nommé /^ludobox-sauvegarde-2026-10-29\.json$/
  // puis findByText('Tout est à l’abri'), headline 'Aujourd’hui', backupRepository.getLastBackupAt() non null
});
it('a cancelled share leaves the screen as it was', ...);        // transport.share rejette AbortError, canShare true ; getLastBackupAt() reste null
it('back calls pop', ...);                                        // click « Retour » → nav.pop appelé
it('a successful restore resets to the root', async () => {
  // fireEvent.change sur 'restore-file-input' avec un fichier valide (Azul, 0 partie) → click « Restaurer »
  await waitFor(() => expect(nav.resetToRoot).toHaveBeenCalledOnce());
  expect((await db.games.toArray()).map((g) => g.name)).toEqual(['Azul']);
});
```
`src/app/AppShell.test.tsx`, ajouter :
```tsx
it('opens Sauvegarde from the Collection header icon, hides the bottom bar, pops back', async () => {
  renderShell();
  await user.click(await screen.findByRole('button', { name: /^Sauvegarde/ }));
  expect(await screen.findByRole('heading', { name: 'Sauvegarde' })).toBeInTheDocument();
  expect(bottomBar()).toBeNull();
  await user.click(screen.getByRole('button', { name: 'Retour' }));
  await waitFor(() => expect(bottomBar()).toBeInTheDocument());
});
```
(Ce test ne passe qu'après la Task 14 pour le clic sur l'icône ; écrire le test maintenant avec `it.todo` puis l'activer en Task 14, **ou** pousser directement l'écran via un `push` de test. Choix retenu : `it.todo` ici, activé en Task 14.)

- [ ] **Step 2: Lancer, vérifier l'échec**

Run: `npx vitest run src/features/backup/BackupScreen.test.tsx`
Expected: FAIL — module introuvable.

- [ ] **Step 3: Navigation** — `src/app/navigation/types.ts` : ajouter `| { kind: 'backup'; id: 'backup'; depth: number }` ; `AppShell.renderDetail` : `case 'backup': return <BackupScreen />;`.

- [ ] **Step 4: Implémenter `BackupScreen`**

État : `status: BackupStatus | null`, `snapshot: BackupSnapshot | null`, `reloadNonce`. Au montage et à chaque `reloadNonce` : `Promise.all([loadBackupStatus(), backupRepository.readAll()])` (le snapshot est lu **au montage** pour que le partage parte du geste sans attente IndexedDB — iOS). `view = backupScreenState(status, now())`.
Structure (`.screen` : `height:100%; overflow-y:auto; display:flex; flex-direction:column; gap: var(--space-6); padding-bottom: var(--space-6); background: var(--bg-cream)` ; contenu en `padding: 0 var(--space-5)`) :
1. `<BackHeader title="Sauvegarde" onBack={pop} />`.
2. Zone « Dernière sauvegarde » : libellé de section (styles de `GameForm.module.css .label`), `<p className={styles.headline}>` Baloo `--weight-display-extrabold` 30 px `line-height: 1`, `<p className={styles.subline}>` Hanken 14 px `--ink-muted`, puis `view.chip && <StatusChip tone icon={tone === 'teal' ? <Check size={14} /> : <Info size={14} />} label />`.
3. `<Button label="Sauvegarder maintenant" icon={<Share />} disabled={view.ctaDormant} onClick={save} />` + aide « Crée un fichier avec tous tes jeux, joueurs et parties, puis ouvre le partage du téléphone : Fichiers, iCloud Drive, ou un mail à toi-même. » (Hanken 14 `--ink-muted`, `line-height: 1.45`).
4. Section « RESTAURER » : libellé, `<SecondaryButton label="Restaurer depuis un fichier…" icon={<FolderRestore size={20} />} onClick={() => restoreRef.current?.open()} />`, `<RestoreFlow ref={restoreRef} onRestored={resetToRoot} />`, aide « Remplace tout le contenu de l’app par celui du fichier. Pour un nouveau téléphone, ou après une réinstallation. ».
5. `<p className={styles.footer}>{view.footer}</p>` (Hanken 14 `--ink-muted`, `margin-top: auto`).
`save` : `const exportedAt = now(); const file = buildBackupFile(snapshot, exportedAt); const result = await deliverBackup(file, transport); if (result !== 'cancelled') { await backupRepository.markBackedUp(exportedAt); setReloadNonce(n => n + 1); }`. Pas de toast.

- [ ] **Step 5: Barrel** `src/features/backup/index.ts` (exports listés dans Interfaces ; `BackupReminder` ajouté en Task 13).

- [ ] **Step 6: Lancer, vérifier le succès**

Run: `npx vitest run src/features/backup src/app && npm run lint`
Expected: PASS (le `it.todo` reste en attente).

- [ ] **Step 7: Commit**

```bash
git add src/features/backup src/app/navigation/types.ts src/app/AppShell.tsx src/app/AppShell.test.tsx
git commit -m "feat(backup): écran Sauvegarde — état, partage/repli, restauration, kind de navigation"
```

---

### Task 13 : bloc de rappel `BackupReminder`

**Files:**
- Create: `src/features/backup/BackupReminder.tsx`, `src/features/backup/BackupReminder.module.css`, `src/features/backup/BackupReminder.test.tsx`
- Modify: `src/features/backup/index.ts`

**Interfaces:**
- Consumes: `reminderCopy` (Task 7), `calloutBase` (Task 1), `IconDisc`, `Share`, `Cross`.
- Produces: `BackupReminder({ lastBackupAt: Date | null; unsavedCount: number; now?: Date; onOpen: () => void; onSnooze: () => void })`.

- [ ] **Step 1: Écrire les tests qui échouent** — `src/features/backup/BackupReminder.test.tsx`

```tsx
it('never backed up: title, subline and the SAUVEGARDER action in one main button', async () => {
  render(<BackupReminder lastBackupAt={null} unsavedCount={40} onOpen={onOpen} onSnooze={() => {}} />);
  const main = screen.getByRole('button', { name: /Aucune sauvegarde pour l’instant/ });
  expect(main).toHaveTextContent('40 parties ne vivent que sur ce téléphone.');
  expect(main).toHaveTextContent('Sauvegarder');
  await userEvent.click(main); expect(onOpen).toHaveBeenCalledOnce();
});
it('backed up 34 days ago: « Dernière sauvegarde il y a 34 jours » / « 12 parties ajoutées depuis. »', ...);
it('the cross is a 2nd button labelled « Me le rappeler plus tard » and calls onSnooze only', ...);
```

- [ ] **Step 2: Lancer, vérifier l'échec**

Run: `npx vitest run src/features/backup/BackupReminder.test.tsx`
Expected: FAIL — module introuvable.

- [ ] **Step 3: Implémenter**

`<div className={styles.callout}>` (`composes: calloutBase from '@/ui/styles/signature.module.css'` — l'alias fonctionne dans `composes`, cf. `AddPlayerSheet.module.css` ; `display:flex; align-items:center; gap: var(--space-3); padding: var(--space-2) var(--space-2) var(--space-2) var(--space-3)`). Dedans : `<button type="button" className={styles.main} onClick={onOpen}>` (`flex:1; display:flex; align-items:center; gap: var(--space-3); min-height: 44px; border:none; background:none; text-align:left; padding: var(--space-1) 0`) contenant `<IconDisc size={36}><Share size={18} /></IconDisc>`, une colonne texte (titre Baloo `--weight-display-extrabold` 15 px `line-height: 1.1` `--ink-primary` ; sous-ligne Hanken 13 px `--ink-muted` ; intitulé « Sauvegarder » Hanken `--weight-text-extrabold` 12 px `letter-spacing: var(--type-section-label-tracking)` `text-transform: uppercase` **`--ink-primary`**) ; puis `<button type="button" aria-label="Me le rappeler plus tard" className={styles.close} onClick={onSnooze}>` 44 × 44, `--ink-muted`, `<Cross size={18} />`. Textes via `reminderCopy({ lastBackupAt, unsavedCount }, now ?? new Date())`.

- [ ] **Step 4: Lancer, vérifier le succès**

Run: `npx vitest run src/features/backup/BackupReminder.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/features/backup/BackupReminder.tsx src/features/backup/BackupReminder.module.css src/features/backup/BackupReminder.test.tsx src/features/backup/index.ts
git commit -m "feat(backup): bloc de rappel avec report « Me le rappeler plus tard »"
```

---

### Task 14 : Collection — icône d'en-tête, rappel, lien de l'état vide

**Files:**
- Modify: `src/features/collection/CollectionScreen.tsx`, `src/features/collection/CollectionScreen.module.css`, `src/features/collection/CollectionScreen.test.tsx`, `src/app/AppShell.test.tsx` (activer le `it.todo`)

**Interfaces:**
- Consumes: `loadBackupStatus`, `backupReminder`, `headerIconLabel`, `BackupReminder`, `RestoreFlow` (barrel `@/features/backup`), `backupRepository.snoozeReminder`, `addDays`/`SNOOZE_DAYS` (Task 4), `HeaderIconButton`, `Gear`, `FolderRestore`, `CancelLink.icon`.

- [ ] **Step 1: Écrire les tests qui échouent** — ajouter à `CollectionScreen.test.tsx`

```tsx
it('header icon « Sauvegarde » without badge when there is nothing to shelter', async () => {
  renderScreen();
  const btn = await screen.findByRole('button', { name: 'Sauvegarde' });
  expect(btn.querySelector('[data-badge]')).toBeNull();
});
it('never backed up with plays: badge, full label, reminder callout under the CTA', async () => {
  // seed 1 jeu + 2 parties
  expect(await screen.findByRole('button', { name: 'Sauvegarde — 2 parties pas encore à l’abri' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /Aucune sauvegarde pour l’instant/ })).toBeInTheDocument();
});
it('a fresh backup (today) hides both badge and callout', async () => {
  // seed + backupRepository.markBackedUp(new Date())
  expect(await screen.findByRole('button', { name: 'Sauvegarde' })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /Dernière sauvegarde/ })).toBeNull();
});
it('« Me le rappeler plus tard » hides the callout for 7 days and keeps the badge', async () => {
  await user.click(screen.getByRole('button', { name: 'Me le rappeler plus tard' }));
  await waitFor(() => expect(screen.queryByRole('button', { name: /Aucune sauvegarde/ })).toBeNull());
  expect(screen.getByRole('button', { name: /^Sauvegarde — / })).toBeInTheDocument();
  const until = await backupRepository.getReminderSnoozedUntil();
  expect(until!.getTime() - Date.now()).toBeGreaterThan(6.9 * DAY_MS);
});
it('empty state offers « J’ai une sauvegarde à restaurer », and a restore refreshes the list in place', async () => {
  renderScreen();
  await screen.findByRole('button', { name: 'J’ai une sauvegarde à restaurer' });
  fireEvent.change(screen.getByTestId('restore-file-input'), { target: { files: [new File([valid], 'b.json')] } });
  await user.click(await screen.findByRole('button', { name: 'Restaurer' }));
  expect(await screen.findByRole('button', { name: 'Catan, 2 parties' })).toBeInTheDocument();
});
```
Activer le `it.todo` d'`AppShell.test.tsx` (Task 12).

- [ ] **Step 2: Lancer, vérifier l'échec**

Run: `npx vitest run src/features/collection/CollectionScreen.test.tsx`
Expected: FAIL — pas de bouton « Sauvegarde ».

- [ ] **Step 3: Implémenter** dans `CollectionScreen.tsx`

- État : `backup: BackupStatus | null`, `reloadNonce`. L'effet de chargement charge `loadCollection()` **et** `loadBackupStatus()` (`Promise.all`), déclenché par `[focusNonce, reloadNonce]`.
- `const reminder = backup ? backupReminder({ ...backup, now: new Date() }) : { dot: false, callout: false }`.
- `<ScreenHeader title="Collection" subtitle={subtitle} trailing={<HeaderIconButton label={headerIconLabel(backup?.unsavedCount ?? 0, reminder.dot)} icon={<Gear />} badge={reminder.dot} onClick={() => push({ kind: 'backup', id: 'backup', depth: 1 })} />} />`.
- Liste non vide : sous `.cta`, `{reminder.callout && backup ? <BackupReminder lastBackupAt={backup.lastBackupAt} unsavedCount={backup.unsavedCount} onOpen={…push backup…} onSnooze={snooze} /> : null}` avec `snooze = async () => { await backupRepository.snoozeReminder(addDays(new Date(), SNOOZE_DAYS)); setReloadNonce(n => n + 1); }`. Le bloc ne pousse pas le CTA : il vient **après** lui, avec `margin-bottom: var(--space-2)`.
- État vide : sous le `Button`, `<CancelLink icon={<FolderRestore size={18} />} label="J’ai une sauvegarde à restaurer" onClick={() => restoreRef.current?.open()} />` ; `<RestoreFlow ref={restoreRef} onRestored={() => setReloadNonce(n => n + 1)} />` rendu une fois, hors du `isEmpty ? :` (l'input doit exister dans les deux branches pour le test e2e ; la feuille est `position: fixed`).

- [ ] **Step 4: Lancer, vérifier le succès**

Run: `npx vitest run && npm run lint`
Expected: PASS, `AppShell` inclus.

- [ ] **Step 5: Commit**

```bash
git add src/features/collection src/app/AppShell.test.tsx
git commit -m "feat(collection): icône Sauvegarde avec point, bloc de rappel, lien de restauration de l'état vide"
```

---

### Task 15 : stockage persistant + couture dev

**Files:**
- Create: `src/db/persistentStorage.ts`, `src/db/persistentStorage.test.ts`
- Modify: `src/main.tsx`

**Interfaces:**
- Produces: `requestPersistentStorage(storage?: Pick<StorageManager, 'persist'>): Promise<boolean>` ; seam dev `window.__ludobox` gagne `backupRepository` et `backup: { forceDownload: () => void }`.

- [ ] **Step 1: Écrire les tests qui échouent**

```ts
it('asks the storage manager once and returns its answer', async () => { const persist = vi.fn(async () => true); expect(await requestPersistentStorage({ persist })).toBe(true); expect(persist).toHaveBeenCalledOnce(); });
it('is silent when the API is missing or throws', async () => {
  expect(await requestPersistentStorage(undefined)).toBe(false);
  expect(await requestPersistentStorage({ persist: async () => { throw new Error('no'); } })).toBe(false);
});
```

- [ ] **Step 2: Lancer, vérifier l'échec** — `npx vitest run src/db/persistentStorage.test.ts` → FAIL.

- [ ] **Step 3: Implémenter** : `export async function requestPersistentStorage(storage: Pick<StorageManager, 'persist'> | undefined = globalThis.navigator?.storage): Promise<boolean> { try { return storage ? await storage.persist() : false; } catch { return false; } }`. Dans `main.tsx`, avant `createRoot` : `void requestPersistentStorage();`. Dans le bloc `import.meta.env.DEV`, ajouter aux imports dynamiques `'@/db/backupRepository'` et `'@/features/backup'`, puis `backupRepository` et `backup: { forceDownload: forceDownloadTransport }` dans l'objet `__ludobox`.

- [ ] **Step 4: Vérifier** — `npx vitest run src/db && npm run lint && npm run build` → PASS.

- [ ] **Step 5: Commit**

```bash
git add src/db/persistentStorage.ts src/db/persistentStorage.test.ts src/main.tsx
git commit -m "feat(db): stockage persistant au démarrage ; seam dev pour la sauvegarde"
```

---

### Task 16 : E2E `e2e/backup.spec.ts`

**Files:**
- Create: `e2e/backup.spec.ts`

**Interfaces:**
- Consumes: seam `window.__ludobox` (`gameRepository`, `playerRepository`, `playRepository`, `backupRepository`, `backup.forceDownload`), `expectNoSeriousA11yViolations` (`./axe`). Helpers `ready`/`seed` copiés localement (convention par fichier).

- [ ] **Step 1: Écrire les tests** (ils échouent tant que l'app ne tourne pas ; Playwright lance le dev server)

```ts
const SEED = `async ({ gameRepository, playerRepository, playRepository }) => {
  const g = await gameRepository.create({ name: 'Catan', type: 'competitive' });
  const a = await playerRepository.create({ name: 'Camille' });
  const b = await playerRepository.create({ name: 'Léa' });
  await playRepository.create({ gameId: g.id, participations: [{ playerId: a.id, isWinner: true, score: 10 }, { playerId: b.id, score: 5 }] });
  await playRepository.create({ gameId: g.id, participations: [{ playerId: b.id, isWinner: true }] });
}`;

test('export: « Sauvegarder maintenant » downloads a dated JSON with the seeded content', async ({ page }) => {
  await ready(page); await seed(page, SEED);
  await page.evaluate(() => window.__ludobox.backup.forceDownload());
  await page.getByRole('button', { name: /^Sauvegarde/ }).click();
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Sauvegarder maintenant' }).click()]);
  expect(download.suggestedFilename()).toMatch(/^ludobox-sauvegarde-\d{4}-\d{2}-\d{2}\.json$/);
  const json = JSON.parse(fs.readFileSync((await download.path())!, 'utf8'));
  expect(json).toMatchObject({ format: 'ludobox-backup', version: 1, counts: { games: 1, players: 2, plays: 2, participations: 3 } });
  await expect(page.getByText('Tout est à l’abri')).toBeVisible();
});
test('import from the empty state: counters in the sheet, then the Collection shows the file', async ({ page }) => {
  await ready(page);
  await page.getByRole('button', { name: 'J’ai une sauvegarde à restaurer' }).click();
  await page.getByTestId('restore-file-input').setInputFiles({ name: 'ludobox-sauvegarde-2026-10-29.json', mimeType: 'application/json', buffer: Buffer.from(VALID_BACKUP) });
  const dialog = page.getByRole('dialog', { name: 'Restaurer cette sauvegarde ?' });
  await expect(dialog).toContainText('Parties');
  await dialog.getByRole('button', { name: 'Restaurer' }).click();
  await expect(page.getByRole('button', { name: 'Catan, 2 parties' })).toBeVisible();
});
test('import of an invalid file: one calm sentence, nothing changes', ...);     // alert « Ce fichier n’est pas une sauvegarde Ludobox. », état vide toujours là
test('reminder: badge + callout when never backed up; snooze hides the callout only; a backup clears both', ...);
test('a11y: Sauvegarde screen and Collection with reminder have no serious violations', ...);
```
`VALID_BACKUP` : chaîne JSON construite dans le fichier (1 jeu `Catan`, 2 joueurs, 2 parties, 3 participations, ids fixes, dates ISO).

- [ ] **Step 2: Lancer** — `npx playwright test e2e/backup.spec.ts` → PASS (5 tests). En cas d'échec sur `navigator.share` encore actif, vérifier que `forceDownload` est appelé **après** le dernier `reload`.

- [ ] **Step 3: Lancer toute la suite e2e** — `npm run test:e2e` → PASS (aucune régression sur `collection`/`navigation`/`a11y`).

- [ ] **Step 4: Commit**

```bash
git add e2e/backup.spec.ts
git commit -m "test(e2e): sauvegarde — export, import, rappel, a11y"
```

---

### Task 17 : documentation et recette finale

**Files:**
- Modify: `DESIGN.md`, `README.md`

- [ ] **Step 1: `DESIGN.md`** — sous « Components (as built) », après « Formulaire de jeu components », ajouter `### Sauvegarde components` décrivant, une puce chacun : le bouton d'en-tête rond (44 px, blanc, 2 px, `2px 2px 0`, point coral 12 px cerclé crème), le bloc de rappel (crème-rehaussé, 2 px, rayon 16, disque coral 36 px + titre Baloo 15 + sous-ligne Hanken 13 + intitulé uppercase ink + croix 44 px ; **jamais de coral texte sur crème-rehaussé**), la pastille d'état (pilule teal/coral, icône + texte), les compteurs (34 px / 11 px, traits d'encre 2 px), le bouton secondaire (blanc, 2 px, rayon 16, Baloo 16, sans ombre, ≥ 52 px — distinct du CTA dormant putty), la feuille de restauration (coquille des feuilles de confirmation + date + compteurs + avertissement « i » coral), et le tableau des cinq états de l'écran Sauvegarde (copier le tableau §4.2 de la spec). Ajouter aussi une puce « Update banner » (bandeau fixe bas, `calloutBase`, « Recharger » + croix « Ignorer »). Ne pas toucher à « Screens in the file » (le fichier Paper n'est pas mis à jour par ce chantier).

- [ ] **Step 2: `README.md`** — dans « PWA & hors-ligne », une phrase : la mise à jour est volontaire (bandeau « Nouvelle version disponible » → « Recharger ») ; ajouter une courte section « Sauvegarde & restauration » (où : icône en haut de la Collection ; fichier `ludobox-sauvegarde-AAAA-MM-JJ.json` ; restauration = remplacement complet ; rappel au-delà de 14 jours). Dans l'arborescence, ajouter `features/backup`.

- [ ] **Step 3: Recette automatique**

Run: `npm test && npm run lint && npm run build && npm run test:e2e`
Expected: tout vert, `dist/sw.js` produit.

- [ ] **Step 4: Recette manuelle (checklist de sortie de la spec §10)** — à faire par Baptiste sur iPhone (PWA installée), Android, desktop ; cocher dans la spec. Le bâtisseur signale les points qu'il n'a pas pu vérifier lui-même (notamment le geste utilisateur iOS pour `navigator.share`).

- [ ] **Step 5: Commit, puis Jalon 2**

```bash
git add DESIGN.md README.md
git commit -m "docs: section Sauvegarde dans DESIGN.md et README"
```
Puis factorisation (`/code-review`, `/simplify`), et proposer à Baptiste la PR `feat/sauvegarde-restauration` → `master`.

---

## Self-review (fait à la rédaction)

- **Couverture spec** : §4.1 → T13–T14 ; §4.2 → T7, T12 ; §4.3 → T10, T12 ; §4.4 → T3, T5, T11 ; §4.5 → T4, T7, T13–T14 ; §4.6 → T14 ; §4.7 → T15 ; §5.1–5.2 → T3 ; §5.3 → T2, T5, T7 ; §5.4 → T10 ; §5.5 → T12 ; §5.6 → T6 ; §6 → T1, T8, T9 ; §7 → T7, T11, T13 ; §8 → tests RTL + e2e axe (T16) ; §9 ordre respecté (T1 livrée seule) ; §10 → tests par tâche + T16 + checklist T17 ; §11–12 : hors périmètre.
- **Cohérence des noms** : `BackupSnapshot`/`Backup` (T3) consommés par T5, T10, T11 ; `BackupStatus` (T7) par T12, T14 ; `BackupTransport`/`deliverBackup` (T10) par T12 ; `RestoreFlowHandle` (T11) par T12, T14 ; `calloutBase` (T1) par T13 ; `data-badge` (T9) par T14 ; `restore-file-input` (T11) par T14, T16.
- **Review Focus** : 1 → T3 (BOM) ; 2 → T11 (re-pick) ; 3 et 4 → T6 (futur, minuit) ; 5 → T10 (canShare absent, NotAllowedError).
