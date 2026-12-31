import { expect, type Page, test } from '@playwright/test';

/** Small windows keep the page fast without a graphics card. */
test.use({ viewport: { width: 480, height: 300 } });
test.setTimeout(240_000);

/** Below 15 FPS the simulation slows down, so the countdown can take much longer than 5 s. */
const SLOW = { timeout: 80_000 };

const time = (page: Page) => page.getByTestId('race-time').textContent();
const message = (page: Page) => page.getByTestId('race-message');

function collectProblems(page: Page): string[] {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (entry) => {
    if (entry.type() === 'error') problems.push(entry.text());
  });
  return problems;
}

test('starts Olaria, pauses and restarts', async ({ page }) => {
  const problems = collectProblems(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Olaria, sentido direto' }).click();
  await expect(message(page)).toHaveText(/^[1-5]$/);
  expect(await time(page)).toBe('0:00,000');
  await page.screenshot({ path: test.info().outputPath('countdown.png') });
  await expect(message(page)).toHaveText('Vai!', SLOW);

  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'Pausa' })).toBeVisible();
  const paused = await time(page);
  await page.waitForTimeout(1500);
  expect(await time(page)).toBe(paused);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect.poll(() => time(page)).not.toBe(paused);

  await page.keyboard.press('Backspace');
  await expect(message(page)).toHaveText(/^[1-5]$/);
  expect(await time(page)).toBe('0:00,000');
  expect(problems).toEqual([]);
});

test('leaves a race and starts Olaria in the other direction', async ({ page }) => {
  const problems = collectProblems(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Olaria, sentido direto' }).click();
  await expect(message(page)).toHaveText(/^[1-5]$/);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Abandonar prova' }).click();
  await page.getByRole('button', { name: 'Escolher corrida' }).click();
  await page.getByRole('button', { name: 'Sentido: direto' }).click();
  await page.getByRole('button', { name: 'Largar' }).click();
  await expect(message(page)).toHaveText(/^[1-5]$/);
  await page.screenshot({ path: test.info().outputPath('reverse.png') });
  expect(problems).toEqual([]);
});

test('finishes a short stage, shows sectors and compares the next attempt', async ({ page }) => {
  const problems = collectProblems(page);
  const track = {
    name: 'Test',
    points: [0, 80, 160, 240, 320].map((z) => ({ x: 0, z, width: 9, lift: 0, bank: 0 })),
    runOff: 110,
    surface: 'packedDirt',
    sections: [],
    splits: { forward: [25, 50, 75], reverse: [25, 50, 75] },
    notes: { forward: [], reverse: [] },
    terrain: { seed: 1, hillHeight: 0, hillSize: 200 },
    vegetation: { seed: 1, trees: 1, bushes: 1 },
    fences: [],
    buildings: [],
  };
  await page.route('**/content/tracks/olaria.json*', (route) =>
    route.fulfill({
      contentType: 'text/javascript',
      body: `export default ${JSON.stringify(track)};`,
    }),
  );
  await page.goto('http://127.0.0.1:4174/');
  await page.getByRole('button', { name: 'Test, sentido direto' }).click();
  await expect(message(page)).toHaveText(/^[1-5]$/);
  await page.keyboard.down('KeyW');
  const result = page.getByRole('dialog', { name: 'Resultado' });
  await expect(result).toBeVisible(SLOW);
  await page.keyboard.up('KeyW');
  await expect(result.getByRole('row')).toHaveCount(6);
  await expect(result).toContainText('Primeiro tempo sem penalidade');

  // Second attempt with a penalty: slower than the first and not a record.
  await result.getByRole('button', { name: 'Repetir' }).click();
  await expect(message(page)).toHaveText(/^[1-5]$/);
  await page.keyboard.down('KeyW');
  await expect(message(page)).toHaveText('Vai!', SLOW);
  await page.keyboard.press('KeyR');
  await expect(page.locator('.notice')).toContainText('Reposicionamento');
  await expect(result).toBeVisible(SLOW);
  await expect(result.locator('.total .slower')).toHaveText(/^\+/);
  await expect(result).toContainText('Reposicionamento: +5,000 s');
  await expect(result).toContainText('não contam como melhor tempo');
  await page.screenshot({ path: test.info().outputPath('result.png') });

  // Both races are in the profile after the page is opened again, and only the clean time.
  await page.reload();
  await page.getByRole('button', { name: 'Perfil' }).click();
  const row = page.getByRole('row', { name: 'Test, sentido direto Tiziu' });
  await expect(row.getByRole('cell')).toHaveText(['2', /^0:\d\d,\d{3}$/]);
  expect(problems).toEqual([]);
});

test('starts a changing day dry and runs without errors', async ({ page }) => {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (message) => message.type() === 'error' && problems.push(message.text()));
  await page.goto('/');
  await page.evaluate(() =>
    localStorage.setItem(
      'chao-batido.settings',
      '{"intro":false,"race":{"track":"jaciara","direction":"forward","time":"day","weather":"changing"}}',
    ),
  );
  await page.goto('/?direction=forward');
  await expect(page.getByTestId('track-map')).toBeVisible({ timeout: 160_000 });
  await page.keyboard.down('ArrowUp');
  await expect
    .poll(async () => Number(await page.getByTestId('speed').textContent()), { timeout: 160_000 })
    .toBeGreaterThan(20);
  expect(problems).toEqual([]);
});

test('marks the car when it hits a tree, and mends it on a restart', async ({ page }) => {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (message) => message.type() === 'error' && problems.push(message.text()));
  await page.goto('/?direction=forward');
  const damage = page.getByTestId('damage');
  await expect(page.getByTestId('track-map')).toBeVisible({ timeout: 160_000 });
  await expect(damage).toBeHidden();
  // Full throttle and full lock: off the road, into the trees and posts.
  await page.keyboard.down('ArrowUp');
  await expect
    .poll(async () => Number(await page.getByTestId('speed').textContent()), { timeout: 160_000 })
    .toBeGreaterThan(30);
  await page.keyboard.down('ArrowLeft');
  await page.waitForTimeout(700);
  await page.keyboard.up('ArrowLeft');
  await expect(damage).toContainText('Avaria', { timeout: 200_000 });
  await page.keyboard.up('ArrowUp');
  await page.keyboard.press('Backspace');
  await expect(damage).toBeHidden();
  expect(problems).toEqual([]);
});
