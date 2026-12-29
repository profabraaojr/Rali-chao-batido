import { expect, test } from '@playwright/test';

test('opens the scene and advances the simulation without errors', async ({ page }) => {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(message.text());
  });
  page.on('requestfailed', (request) => problems.push(request.url()));

  await page.goto('/');
  await expect(page.getByRole('status')).toContainText('Fundação do projeto');

  const simulated = page.getByTestId('simulated-time');
  await expect(simulated).toHaveText(/^\d+,\d s$/);
  const before = await simulated.textContent();
  await expect(simulated).not.toHaveText(before ?? '');
  await expect(page.getByTestId('frame-rate')).toHaveText(/^[1-9]\d*$/);

  await page.screenshot({ path: test.info().outputPath('foundation.png') });
  expect(problems).toEqual([]);
});

test('follows the window size', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('status')).toContainText('Fundação do projeto');
  await page.setViewportSize({ width: 700, height: 900 });
  await expect(page.locator('#scene')).toHaveAttribute('width', '700');
  await expect(page.locator('#scene')).toHaveAttribute('height', '900');
});

test('explains the problem when WebGL 2 is missing', async ({ page }) => {
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
  });
  await page.goto('/');
  await expect(page.getByRole('alert')).toContainText('WebGL 2');
});

test.describe('in another language', () => {
  test.use({ locale: 'en-US' });
  test('shows the English text', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('status')).toContainText('Project foundation');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  });
});
