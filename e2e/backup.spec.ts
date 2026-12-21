import fs from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { expectNoSeriousA11yViolations } from './axe';

/**
 * Sauvegarde / restauration E2E. Seeding goes through the dev-only
 * `window.__ludobox` seam (see main.tsx). Each test starts from a fresh,
 * isolated context (empty IndexedDB, never backed up).
 */

async function ready(page: Page) {
  await page.goto('/');
  await page.waitForFunction(() => '__ludobox' in window);
}

/** Runs a seeding function in the page against the repo seam, then reloads. */
/** The dev seam is installed after dynamic imports: wait for it post-reload. */
async function forceDownload(page: Page) {
  await page.waitForFunction(() => '__ludobox' in window);
  await page.evaluate(() => window.__ludobox.backup.forceDownload());
}

async function seed<T>(page: Page, fn: string): Promise<T> {
  const result = (await page.evaluate(async (src) => {
    const run = new Function(`return (${src})(window.__ludobox)`);
    return await run();
  }, fn)) as T;
  await page.reload();
  return result;
}

const SEED = `async ({ gameRepository, playerRepository, playRepository }) => {
  const g = await gameRepository.create({ name: 'Catan', type: 'competitive' });
  const a = await playerRepository.create({ name: 'Camille' });
  const b = await playerRepository.create({ name: 'Léa' });
  await playRepository.create({ gameId: g.id, playedAt: new Date('2026-05-24'), participations: [{ playerId: a.id, isWinner: true, score: 10 }, { playerId: b.id, score: 5 }] });
  await playRepository.create({ gameId: g.id, playedAt: new Date('2026-05-25'), participations: [{ playerId: b.id, isWinner: true }] });
}`;

const VALID_BACKUP = JSON.stringify({
  format: 'ludobox-backup',
  version: 1,
  exportedAt: '2026-10-29T20:14:03.000Z',
  counts: { games: 1, players: 2, plays: 2, participations: 3 },
  data: {
    games: [{ id: 'g1', name: 'Catan', type: 'competitive' }],
    players: [
      { id: 'p1', name: 'Camille', status: 'active' },
      { id: 'p2', name: 'Léa', status: 'active' },
    ],
    plays: [
      {
        id: 'pl1',
        gameId: 'g1',
        playedAt: '2026-05-24T00:00:00.000Z',
        createdAt: '2026-05-24T20:00:00.000Z',
      },
      {
        id: 'pl2',
        gameId: 'g1',
        playedAt: '2026-05-25T00:00:00.000Z',
        createdAt: '2026-05-25T20:00:00.000Z',
      },
    ],
    participations: [
      { id: 'pa1', playId: 'pl1', playerId: 'p1', score: 10, isWinner: true },
      { id: 'pa2', playId: 'pl1', playerId: 'p2', score: 5, isWinner: false },
      { id: 'pa3', playId: 'pl2', playerId: 'p2', score: null, isWinner: true },
    ],
  },
});

test('export: « Sauvegarder maintenant » downloads a dated JSON with the seeded content', async ({
  page,
}) => {
  await ready(page);
  await seed(page, SEED);
  await forceDownload(page);
  await page.getByRole('button', { name: /^Sauvegarde/ }).click();
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Sauvegarder maintenant' }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(
    /^ludobox-sauvegarde-\d{4}-\d{2}-\d{2}\.json$/,
  );
  const json = JSON.parse(fs.readFileSync((await download.path())!, 'utf8'));
  expect(json).toMatchObject({
    format: 'ludobox-backup',
    version: 1,
    counts: { games: 1, players: 2, plays: 2, participations: 3 },
  });
  await expect(page.getByText('Tout est à l’abri')).toBeVisible();
});

test('import from the empty state: counters in the sheet, then the Collection shows the file', async ({
  page,
}) => {
  await ready(page);
  await page
    .getByRole('button', { name: 'J’ai une sauvegarde à restaurer' })
    .click();
  await page.getByTestId('restore-file-input').setInputFiles({
    name: 'ludobox-sauvegarde-2026-10-29.json',
    mimeType: 'application/json',
    buffer: Buffer.from(VALID_BACKUP),
  });
  const dialog = page.getByRole('dialog', {
    name: 'Restaurer cette sauvegarde ?',
  });
  await expect(dialog).toContainText('Parties');
  await dialog.getByRole('button', { name: 'Restaurer' }).click();
  await expect(
    page.getByRole('button', { name: 'Catan, 2 parties' }),
  ).toBeVisible();
});

test('import of an invalid file: one calm sentence, nothing changes', async ({
  page,
}) => {
  await ready(page);
  await page
    .getByRole('button', { name: 'J’ai une sauvegarde à restaurer' })
    .click();
  await page.getByTestId('restore-file-input').setInputFiles({
    name: 'nope.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{"hello":"world"}'),
  });
  await expect(page.getByRole('alert')).toHaveText(
    'Ce fichier n’est pas une sauvegarde Ludobox.',
  );
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(
    page.getByRole('heading', { name: 'Aucun jeu pour l’instant' }),
  ).toBeVisible();
});

test('reminder: badge + callout when never backed up; snooze hides the callout only; a backup clears both', async ({
  page,
}) => {
  await ready(page);
  await seed(page, SEED);

  const header = page.getByRole('button', { name: /^Sauvegarde/ });
  const callout = page.getByRole('button', {
    name: /Aucune sauvegarde pour l’instant/,
  });
  await expect(header).toHaveAccessibleName(/^Sauvegarde — 2 parties/);
  await expect(callout).toBeVisible();

  await page.getByRole('button', { name: 'Me le rappeler plus tard' }).click();
  await expect(callout).toHaveCount(0);
  await expect(header).toHaveAccessibleName(/^Sauvegarde — /);

  await forceDownload(page);
  await header.click();
  await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Sauvegarder maintenant' }).click(),
  ]);
  await expect(page.getByText('Tout est à l’abri')).toBeVisible();
  await page.getByRole('button', { name: 'Retour' }).click();

  await expect(
    page.getByRole('button', { name: 'Sauvegarde', exact: true }),
  ).toBeVisible();
  await expect(callout).toHaveCount(0);
});

test('a11y: Sauvegarde screen and Collection with reminder have no serious violations', async ({
  page,
}) => {
  await ready(page);
  await seed(page, SEED);
  await expect(
    page.getByRole('button', { name: /Aucune sauvegarde pour l’instant/ }),
  ).toBeVisible();
  await expectNoSeriousA11yViolations(page);

  await page.getByRole('button', { name: /^Sauvegarde/ }).click();
  await expect(
    page.getByRole('button', { name: 'Sauvegarder maintenant' }),
  ).toBeVisible();
  await expectNoSeriousA11yViolations(page);
});
