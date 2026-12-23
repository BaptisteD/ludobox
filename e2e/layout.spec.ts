import { expect, test, type Page } from '@playwright/test';

/**
 * Layout guard — a screen scrolls vertically, never sideways. This spec also
 * runs on WebKit (see playwright.config.ts): the two engines size a scroll
 * container's scrollable area differently, and the sideways pan this guards
 * against only ever showed up in Safari. There, a tilted card's rotated
 * bounding box plus its own end margin reached 2px past the screen edge.
 */

async function ready(page: Page) {
  await page.goto('/');
  await page.waitForFunction(() => '__ludobox' in window);
}

/** Runs a seeding function in the page against the repo seam, then reloads. */
async function seed(page: Page, fn: string) {
  await page.evaluate(async (src) => {
    const run = new Function(`return (${src})(window.__ludobox)`);
    await run();
  }, fn);
  await page.reload();
}

/**
 * Every scroll container whose content is wider than its box, plus the page
 * itself: anything listed here can be dragged sideways.
 */
async function sidewaysScrollers(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const label = (el: Element) =>
      (el as HTMLElement).dataset.testid ?? `${el.tagName}.${el.className}`;
    const found = [...document.querySelectorAll('*')]
      .filter((el) => {
        const { overflowX } = getComputedStyle(el);
        return (
          (overflowX === 'auto' || overflowX === 'scroll') &&
          el.scrollWidth > el.clientWidth
        );
      })
      .map(label);
    const root = document.documentElement;
    if (root.scrollWidth > root.clientWidth) found.unshift('document');
    return found;
  });
}

const SEED = `async ({ gameRepository, playerRepository, playRepository }) => {
  const catan = await gameRepository.create({ name: 'Catan', type: 'competitive', minPlayers: 3, maxPlayers: 4, durationMin: 90 });
  const pandemic = await gameRepository.create({ name: 'Pandémie', type: 'cooperative' });
  const camille = await playerRepository.create({ name: 'Camille' });
  const lea = await playerRepository.create({ name: 'Léa' });
  await playRepository.create({ gameId: catan.id, playedAt: new Date('2026-05-24'), participations: [
    { playerId: camille.id, isWinner: true, score: 142 },
    { playerId: lea.id, score: 118 },
  ]});
  await playRepository.create({ gameId: pandemic.id, coopResult: 'success', participations: [{ playerId: camille.id }, { playerId: lea.id }] });
  await playRepository.create({ gameId: pandemic.id, coopResult: 'failure', participations: [{ playerId: camille.id }] });
}`;

test('competitive game sheet (tilted record card) does not scroll sideways', async ({
  page,
}) => {
  await ready(page);
  await seed(page, SEED);

  await page.getByRole('button', { name: /^Catan/ }).click();
  await expect(page.getByText('Record')).toBeVisible();

  expect(await sidewaysScrollers(page)).toEqual([]);
});

test('cooperative game sheet (tilted success-rate card) does not scroll sideways', async ({
  page,
}) => {
  await ready(page);
  await seed(page, SEED);

  await page.getByRole('button', { name: /^Pandémie/ }).click();
  await expect(page.getByText('Taux de réussite')).toBeVisible();

  expect(await sidewaysScrollers(page)).toEqual([]);
});

test('player sheet does not scroll sideways', async ({ page }) => {
  await ready(page);
  await seed(page, SEED);

  await page
    .getByRole('navigation', { name: 'Navigation principale' })
    .getByRole('button', { name: /Joueurs/ })
    .click();
  await page.getByRole('button', { name: /^Camille/ }).click();
  await expect(page.getByTestId('player-detail')).toBeVisible();

  expect(await sidewaysScrollers(page)).toEqual([]);
});
