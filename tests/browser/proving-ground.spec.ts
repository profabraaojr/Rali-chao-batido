import { expect, type Page, test } from '@playwright/test';

/** Small windows keep the page fast without a graphics card. */
test.use({ viewport: { width: 640, height: 400 } });
test.setTimeout(240_000);

/** Below 15 FPS the simulation slows down. */
const SLOW = { timeout: 80_000 };

const speed = async (page: Page) => Number(await page.getByTestId('speed').textContent());

/** Opens the page and collects anything that a player should never cause. */
async function open(page: Page): Promise<string[]> {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(message.text());
  });
  page.on('requestfailed', (request) => problems.push(request.url()));
  await page.goto('/');
  await page.getByRole('button', { name: 'Campo de provas' }).click();
  await expect(page.locator('#drive')).toContainText('Campo de provas');
  return problems;
}

test('drives and brakes without errors', async ({ page }) => {
  const problems = await open(page);
  await expect(page.getByTestId('frame-rate')).toHaveText(/^[1-9]\d*$/);

  await page.keyboard.down('KeyW');
  await expect.poll(() => speed(page), SLOW).toBeGreaterThan(15);
  await page.screenshot({ path: test.info().outputPath('driving.png') });
  await page.keyboard.up('KeyW');
  await page.keyboard.down('Space');
  await expect.poll(() => speed(page), SLOW).toBeLessThan(3);
  await page.keyboard.up('Space');
  expect(problems).toEqual([]);
});

test('visits every place and changes the camera without errors', async ({ page }) => {
  const problems = await open(page);
  const places = page.getByRole('group', { name: 'Ir para' }).getByRole('button');
  await expect(places).toHaveCount(8);
  for (const place of await places.all()) {
    await place.click();
    await expect.poll(() => speed(page), SLOW).toBeLessThan(2);
    await page.screenshot({
      path: test.info().outputPath(`${(await place.textContent())?.toLowerCase()}.png`),
    });
  }

  await page.keyboard.press('KeyC');
  await page.screenshot({ path: test.info().outputPath('hood.png') });
  await page.keyboard.press('KeyR');
  expect(problems).toEqual([]);
});

test('changes and restores the tuning, and hides the panels', async ({ page }) => {
  // The two panels need more room than the other tests.
  await page.setViewportSize({ width: 1280, height: 720 });
  await open(page);
  const grip = page.getByRole('slider', { name: 'Aderência dos pneus' });
  await grip.fill('1.2');
  await expect(grip).toHaveValue('1.2');
  await page.getByRole('checkbox', { name: 'Câmbio automático' }).uncheck();
  await page.keyboard.press('KeyE');
  await expect(page.getByTestId('gear')).toHaveText('2');

  await page.getByRole('button', { name: 'Restaurar' }).click();
  await expect(grip).toHaveValue('1');
  await expect(page.getByRole('checkbox', { name: 'Câmbio automático' })).toBeChecked();

  await page.keyboard.press('KeyT');
  await expect(grip).toBeHidden();
  await expect(page.getByRole('table')).toBeHidden();
});

test('installs parts, adjusts them and goes back to the original car', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  const problems = await open(page);
  const panel = page.locator('.preparation');
  await expect(panel.getByRole('status')).toHaveText('120 cv · 150 N·m · 980 kg');

  await panel.getByText('Motor', { exact: true }).click();
  await panel.getByRole('combobox', { name: 'Turbo' }).selectOption('Nível 3');
  await expect(panel.getByRole('status')).toHaveText(/^1[3-6]\d cv · 1\d\d N·m · 1000 kg$/);

  await panel.getByText('Tração e diferenciais').click();
  const center = panel.getByRole('combobox', { name: 'Diferencial central' });
  await expect(center).toBeDisabled();
  await panel.getByRole('combobox', { name: 'Conversão de tração' }).selectOption('4x4');
  await expect(panel.getByRole('status')).toContainText('1075 kg');
  const share = panel.getByRole('slider', { name: 'Torque na dianteira' });
  await expect(share).toBeDisabled();
  await center.selectOption('Competição');
  await share.fill('0.4');
  await expect(share).toHaveValue('0.4');
  await page.screenshot({ path: test.info().outputPath('preparation.png') });

  await page.keyboard.down('KeyW');
  await expect.poll(() => speed(page), SLOW).toBeGreaterThan(10);
  await page.keyboard.up('KeyW');
  await expect(page.getByTestId('engine-temperature')).toHaveText(/^9\d °C$/);

  await panel.getByRole('button', { name: 'Voltar ao original' }).click();
  await expect(panel.getByRole('status')).toHaveText('120 cv · 150 N·m · 980 kg');
  await expect(share).toBeDisabled();
  expect(problems).toEqual([]);
});

test('follows the window size', async ({ page }) => {
  await open(page);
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
    await expect(page.getByRole('button', { name: 'Proving ground' })).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  });
});
