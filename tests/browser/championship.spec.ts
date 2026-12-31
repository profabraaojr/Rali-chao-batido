import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 960, height: 540 } });
test.setTimeout(420_000);
const SLOW = { timeout: 160_000 };

test('starts a championship, races the first round and can give it up', async ({ page }) => {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (message) => message.type() === 'error' && problems.push(message.text()));
  const button = (name: string | RegExp) => page.getByRole('button', { name });
  await page.goto('/');
  await button('Campeonato').click();
  const menu = page.getByRole('dialog', { name: 'Campeonato' });
  await expect(menu).toContainText('Tiziu');
  await button('Carros no grid: 6').click();
  await button('Carros no grid: 4').click();
  await button('Começar campeonato').click();
  await expect(menu).toContainText('Etapa 1/6: Olaria');
  await expect(menu.getByRole('row')).toHaveCount(7);
  await page.screenshot({ path: test.info().outputPath('table.png') });

  await button('Correr etapa').click();
  const place = page.getByTestId('race-place');
  await expect(place).toHaveText('6º / 6', SLOW);
  await page.keyboard.down('ArrowUp');
  await expect
    .poll(async () => Number(await page.getByTestId('speed').textContent()), SLOW)
    .toBeGreaterThan(20);
  await page.screenshot({ path: test.info().outputPath('grid.png') });
  await page.keyboard.up('ArrowUp');

  await page.keyboard.press('Escape');
  await button('Abandonar prova').click();
  // The round was not finished, so the championship is still at the first.
  await page.reload();
  await button('Campeonato').click();
  await expect(menu).toContainText('Etapa 1/6');
  await button('Abandonar campeonato').click();
  await expect(button('Começar campeonato')).toBeVisible();
  expect(problems).toEqual([]);
});

test('offers each track in the free race', async ({ page }) => {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  await page.goto('/');
  await page.getByRole('button', { name: 'Escolher corrida' }).click();
  await page.getByRole('button', { name: 'Pista: Olaria' }).click();
  await page.getByRole('button', { name: 'Pista: Serra de São Jerônimo' }).click();
  await expect(page.getByRole('button', { name: 'Pista: Chapada' })).toBeFocused();
  await page.getByRole('button', { name: 'Largar' }).click();
  await expect(page.getByTestId('track-map')).toBeVisible(SLOW);
  await expect(page.getByTestId('race-place')).toBeHidden();
  await page.waitForTimeout(3000);
  await page.screenshot({ path: test.info().outputPath('chapada.png') });
  expect(problems).toEqual([]);
});
