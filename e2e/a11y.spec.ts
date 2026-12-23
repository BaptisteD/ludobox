import { expect, test, type Page } from '@playwright/test';
import {
  expectNoLandmarkViolations,
  expectNoSeriousA11yViolations,
} from './axe';

/**
 * Brique 8 — A11y gate. Assert zero serious/critical WCAG 2.1 A/AA violations
 * on the 4 key screens. Uses the dev-only `window.__ludobox` seam for seeding.
 */

async function ready(page: Page) {
  await page.goto('/');
  await page.waitForFunction(() => '__ludobox' in window);
}

async function seed(page: Page, fn: string): Promise<void> {
  await page.evaluate(async (src) => {
    const run = new Function(`return (${src})(window.__ludobox)`);
    return await run();
  }, fn);
  await page.reload();
}

test('Collection (empty) has no serious a11y violations', async ({ page }) => {
  await ready(page);
  await expectNoSeriousA11yViolations(page);
});

test('Fiche jeu compétitive has no serious a11y violations', async ({
  page,
}) => {
  await ready(page);
  await seed(
    page,
    `async ({ gameRepository, playerRepository, playRepository }) => {
      const g = await gameRepository.create({ name: 'Catan', type: 'competitive', minPlayers: 2, maxPlayers: 5, durationMin: 60 });
      const a = await playerRepository.create({ name: 'Camille' });
      const b = await playerRepository.create({ name: 'Léa' });
      await playRepository.create({ gameId: g.id, playedAt: new Date('2026-05-24'), participations: [
        { playerId: a.id, isWinner: true, score: 142 },
        { playerId: b.id, score: 118 },
      ]});
    }`,
  );
  await page.getByRole('button', { name: /^Catan/ }).click();
  await expect(page.getByTestId('game-detail')).toBeVisible();
  await expectNoSeriousA11yViolations(page);
});

test('Fiche joueur has no serious a11y violations', async ({ page }) => {
  await ready(page);
  await seed(
    page,
    `async ({ gameRepository, playerRepository, playRepository }) => {
      const g = await gameRepository.create({ name: 'Catan', type: 'competitive', minPlayers: 2, maxPlayers: 5, durationMin: 60 });
      const a = await playerRepository.create({ name: 'Camille' });
      await playRepository.create({ gameId: g.id, playedAt: new Date('2026-05-24'), participations: [
        { playerId: a.id, isWinner: true, score: 142 },
      ]});
    }`,
  );
  // BottomBar uses role="button", not role="tab"
  await page.getByRole('button', { name: /Joueurs/ }).click();
  await page.getByRole('button', { name: /Camille/ }).click();
  await expect(page.getByTestId('player-detail')).toBeVisible();
  await expectNoSeriousA11yViolations(page);
});

test('Fiche partie (add play form) has no serious a11y violations', async ({
  page,
}) => {
  await ready(page);
  await seed(
    page,
    `async ({ gameRepository, playerRepository }) => {
      await gameRepository.create({ name: 'Catan', type: 'competitive', minPlayers: 2, maxPlayers: 5, durationMin: 60 });
      await playerRepository.create({ name: 'Camille' });
    }`,
  );
  await page.getByRole('button', { name: /^Catan/ }).click();
  await page.getByRole('button', { name: /ajouter une partie/i }).click();
  await expect(page.getByTestId('play-form')).toBeVisible();
  await expectNoSeriousA11yViolations(page);
});

test('Fiche partie with the player suggestions open has no serious a11y violations', async ({
  page,
}) => {
  await ready(page);
  await seed(
    page,
    `async ({ gameRepository, playerRepository }) => {
      await gameRepository.create({ name: 'Catan', type: 'competitive' });
      await playerRepository.create({ name: 'Camille' });
    }`,
  );
  await page.getByRole('button', { name: /^Catan/ }).click();
  await page.getByRole('button', { name: /ajouter une partie/i }).click();
  await page.getByLabel('Ajouter un joueur').click();
  await expect(page.getByRole('option', { name: /Camille/ })).toBeVisible();
  await expectNoSeriousA11yViolations(page);
});

test('delete sheet is a real modal: focus inside, Tab trapped, Escape closes, focus returns', async ({
  page,
}) => {
  await ready(page);
  await seed(
    page,
    `async ({ gameRepository }) => {
      await gameRepository.create({ name: 'Catan', type: 'competitive' });
    }`,
  );
  await page.getByRole('button', { name: /^Catan/ }).click();
  const options = page.getByRole('button', { name: 'Options du jeu' });
  await options.click();
  await page.getByRole('menuitem', { name: 'Supprimer le jeu' }).click();

  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  const cancel = dialog.getByRole('button', { name: 'Annuler' });
  const action = dialog.getByRole('button', { name: 'Supprimer le jeu' });
  await expect(cancel).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(action).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(cancel).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(action).toBeFocused();

  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(options).toBeFocused();
  // Nothing was deleted.
  await expect(page.getByTestId('game-detail')).toBeVisible();
});

test('landmarks: one main and no stray banner on Collection, Fiche jeu and Fiche partie', async ({
  page,
}) => {
  await ready(page);
  await seed(
    page,
    `async ({ gameRepository, playerRepository }) => {
      await gameRepository.create({ name: 'Catan', type: 'competitive' });
      await playerRepository.create({ name: 'Camille' });
    }`,
  );
  await expectNoLandmarkViolations(page);

  await page.getByRole('button', { name: /^Catan/ }).click();
  await expect(page.getByTestId('game-detail')).toBeVisible();
  await expectNoLandmarkViolations(page);

  await page.getByRole('button', { name: /ajouter une partie/i }).click();
  await expect(page.getByText('Nouvelle partie')).toBeVisible();
  await expectNoLandmarkViolations(page);
});

/**
 * The Options button is anchored to the back-nav row, not the header midpoint,
 * so it stays below the status bar once the header grows by the safe-area
 * inset. Chromium reports a zero inset, so this checks the anchoring itself:
 * level with the back chevron, and the full 44px tall.
 */
test('Options button sits level with the back chevron on Fiche jeu, Fiche joueur and Fiche partie', async ({
  page,
}) => {
  await ready(page);
  await seed(
    page,
    `async ({ gameRepository, playerRepository, playRepository }) => {
      const g = await gameRepository.create({ name: 'Catan', type: 'competitive' });
      const a = await playerRepository.create({ name: 'Camille' });
      await playRepository.create({ gameId: g.id, playedAt: new Date('2026-05-24'), participations: [
        { playerId: a.id, isWinner: true, score: 142 },
      ]});
    }`,
  );
  async function expectLevelWithBack(optionsName: string) {
    const back = await page
      .getByRole('button', { name: 'Retour' })
      .boundingBox();
    const options = await page
      .getByRole('button', { name: optionsName })
      .boundingBox();
    expect(back).not.toBeNull();
    expect(options).not.toBeNull();
    const backCentre = back!.y + back!.height / 2;
    const optionsCentre = options!.y + options!.height / 2;
    expect(Math.abs(backCentre - optionsCentre)).toBeLessThanOrEqual(1);
    expect(options!.height).toBeGreaterThanOrEqual(44);
  }

  await page.getByRole('button', { name: /^Catan/ }).click();
  await expect(page.getByTestId('game-detail')).toBeVisible();
  await expectLevelWithBack('Options du jeu');

  // Fiche partie: the Options button only exists when editing a play.
  await page.getByTestId('history').getByRole('button').first().click();
  await expect(page.getByText('Modifier la partie')).toBeVisible();
  await expectLevelWithBack('Options de la partie');

  await page.getByRole('button', { name: 'Retour' }).click();
  await page.getByRole('button', { name: 'Retour' }).click();
  await page.getByRole('button', { name: /Joueurs/ }).click();
  await page.getByRole('button', { name: /Camille/ }).click();
  await expect(page.getByTestId('player-detail')).toBeVisible();
  await expectLevelWithBack('Options du joueur');
});

test('overflow menu: Escape closes it and gives focus back to its trigger', async ({
  page,
}) => {
  await ready(page);
  await seed(
    page,
    `async ({ gameRepository }) => {
      await gameRepository.create({ name: 'Catan', type: 'competitive' });
    }`,
  );
  await page.getByRole('button', { name: /^Catan/ }).click();
  const options = page.getByRole('button', { name: 'Options du jeu' });
  await expect(options).toHaveAttribute('aria-expanded', 'false');

  await options.click();
  await expect(options).toHaveAttribute('aria-expanded', 'true');
  await expect(
    page.getByRole('menuitem', { name: 'Modifier le jeu' }),
  ).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(
    page.getByRole('menuitem', { name: 'Supprimer le jeu' }),
  ).toBeFocused();

  await page.keyboard.press('Escape');
  await expect(page.getByRole('menu')).toBeHidden();
  await expect(options).toHaveAttribute('aria-expanded', 'false');
  await expect(options).toBeFocused();
});
