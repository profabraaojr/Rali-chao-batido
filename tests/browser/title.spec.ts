import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 844, height: 390 }, storageState: { cookies: [], origins: [] } });
test.setTimeout(420_000);

const INVITATION = 'Pressione Start para jogar';

test('opens with the film and goes to the menu with a key or a click', async ({ page }) => {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (message) => message.type() === 'error' && problems.push(message.text()));
  await page.goto('/');
  const title = page.locator('#title');
  await expect(page.getByRole('button', { name: INVITATION })).toBeVisible();
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(title).toHaveClass(/film/, { timeout: 160_000 });
  await page.waitForTimeout(2000);
  await page.screenshot({ path: test.info().outputPath('film.png') });
  await page.waitForTimeout(4000);
  await page.screenshot({ path: test.info().outputPath('film2.png') });
  await page.keyboard.press('Enter');
  await expect(title).toBeHidden();
  await expect(page.locator('body')).toHaveAttribute('data-click', 'start');
  await expect(page.getByRole('button', { name: /^Correr/ })).toBeFocused();

  // A touch before the film is ready also starts, and the choice to skip it is kept.
  await page.reload();
  await page.locator('#title').click();
  await expect(page.getByRole('button', { name: /^Correr/ })).toBeVisible();
  await page.getByRole('button', { name: 'Configurações' }).click();
  await page.getByRole('button', { name: 'Abertura: ligado' }).click();
  await page.reload();
  await expect(page.getByRole('button', { name: /^Correr/ })).toBeVisible();
  await expect(page.locator('#title')).toHaveCount(0);
  expect(problems).toEqual([]);
});
