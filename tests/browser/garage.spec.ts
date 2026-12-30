import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 820, height: 460 } });
test.setTimeout(240_000);

/** Below 15 FPS the simulation slows down. */
const SLOW = { timeout: 80_000 };

test('chooses the RX-01, remembers it and races with it', async ({ page }) => {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (entry) => {
    if (entry.type() === 'error') problems.push(entry.text());
  });
  page.on('requestfailed', (request) => problems.push(request.url()));

  await page.goto('/');
  await page.getByRole('button', { name: 'Garagem: Tiziu' }).click();
  const garage = page.getByRole('dialog', { name: 'Garagem' });
  await garage.getByRole('button', { name: 'Chão Batido RX-01' }).click();
  await expect(garage.getByRole('heading', { name: 'Chão Batido RX-01' })).toBeVisible();
  for (const value of ['320 cv', '450 N·m', '220 km/h', '4,2 s', '1.250 kg', 'Integral 4x4']) {
    await expect(garage).toContainText(value);
  }

  // Dragging turns the car.
  const scene = { x: 0, y: 0, width: 420, height: 460 };
  await page.mouse.move(150, 300);
  await page.mouse.down();
  await page.mouse.move(160, 300);
  await page.waitForTimeout(1000);
  const before = await page.screenshot({ clip: scene });
  await page.mouse.move(340, 300, { steps: 4 });
  await page.waitForTimeout(1000);
  await page.mouse.up();
  const after = await page.screenshot({ clip: scene, path: test.info().outputPath('turned.png') });
  expect(after.equals(before)).toBe(false);

  // Leaving without confirming keeps the old car.
  await garage.getByRole('button', { name: 'Voltar sem trocar' }).click();
  await page.getByRole('button', { name: 'Garagem: Tiziu' }).click();
  await page.getByRole('button', { name: 'Chão Batido RX-01' }).click();
  await expect(page.getByRole('heading', { name: 'Chão Batido RX-01' })).toBeVisible();
  await page.getByRole('button', { name: 'Confirmar escolha' }).click();
  await expect(page.getByRole('button', { name: 'Garagem: Chão Batido RX-01' })).toBeVisible();

  const files: string[] = [];
  page.on('response', (response) => files.push(response.url()));
  await page.reload();
  await expect(page.getByRole('button', { name: 'Garagem: Chão Batido RX-01' })).toBeVisible();
  await page.getByRole('button', { name: 'Olaria, sentido direto' }).click();
  await expect(page.getByTestId('race-message')).toHaveText('Vai!', SLOW);
  expect(files.some((url) => /rx-01-[^/]*\.glb/.test(url))).toBe(true);
  expect(files.some((url) => /tiziu[^/]*\.glb/.test(url))).toBe(false);
  await page.keyboard.down('KeyW');
  await expect
    .poll(async () => Number(await page.getByTestId('speed').textContent()), SLOW)
    .toBeGreaterThan(30);
  await page.keyboard.press('KeyL');
  // The sixth camera is the cabin, with the digital display.
  for (let i = 0; i < 5; i += 1) await page.keyboard.press('KeyC');
  await expect.poll(() => files.some((url) => url.includes('rx-01-cabin'))).toBe(true);
  await page.waitForTimeout(1500);
  await page.screenshot({ path: test.info().outputPath('cabin.png') });
  expect(problems).toEqual([]);
});

test('goes back to the Tiziu', async ({ page }) => {
  await page.addInitScript(() => {
    // As left by the version before the profile.
    localStorage.setItem('chao-batido-car', 'rx-01');
  });
  await page.goto('/');
  await page.getByRole('button', { name: /^Garagem/ }).click();
  await page.getByRole('button', { name: 'Tiziu' }).click();
  await expect(page.getByRole('dialog')).toContainText('Dianteira');
  await page.getByRole('button', { name: 'Confirmar escolha' }).click();
  await expect(page.getByRole('button', { name: 'Garagem: Tiziu' })).toBeVisible();
});
