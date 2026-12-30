import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 640, height: 480 } });

const profile = JSON.stringify({
  version: 1,
  car: 'rx-01',
  stages: [
    {
      track: 'Olaria',
      direction: 'reverse',
      car: 'rx-01',
      preparation: 'original',
      finished: 7,
      best: { time: 113.4, splitTimes: [30, 60, 90] },
    },
  ],
});

test('shows the results and erases the profile', async ({ page }) => {
  await page.goto('/');
  await page.evaluate((saved) => localStorage.setItem('chao-batido.profile', saved), profile);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Garagem: Chão Batido RX-01' })).toBeVisible();
  await page.getByRole('button', { name: 'Perfil' }).click();
  const window = page.getByRole('dialog', { name: 'Perfil' });
  await expect(window.getByRole('row', { name: 'Olaria, sentido inverso' })).toContainText('7');
  // The profile stays in the browser: there is nothing to take to a file or bring from one.
  await expect(window.getByRole('button')).toHaveText(['Voltar', 'Apagar perfil']);
  await expect(window.getByRole('textbox', { name: 'Nome do piloto' })).toBeVisible();
  // Nothing is cut at the side of the window, even with a wide font.
  await page.addStyleTag({ content: '* { letter-spacing: 0.12em !important }' });
  expect(await window.evaluate((box) => box.scrollWidth - box.clientWidth)).toBe(0);
  await page.screenshot({ path: test.info().outputPath('profile.png') });

  await window.getByRole('button', { name: 'Apagar perfil' }).click();
  await window.getByRole('button', { name: 'Cancelar' }).click();
  await expect(window).toContainText('1:53,400');
  await window.getByRole('button', { name: 'Apagar perfil' }).click();
  await window.getByRole('button', { name: 'Apagar perfil' }).click();
  await expect(window).toContainText('Nenhuma corrida');
  await page.reload();
  await expect(page.getByRole('button', { name: 'Garagem: Tiziu' })).toBeVisible();
});

test('keeps the name of the driver, and shows it at the start', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Perfil' }).click();
  const field = page.getByRole('textbox', { name: 'Nome do piloto' });
  // Letters that are commands of the game are only letters while they are being written.
  await field.pressSequentially('  Rita Celestino  ');
  await field.press('Tab');
  await expect(field).toHaveValue('Rita Celestino');
  await page.getByRole('button', { name: 'Voltar' }).click();
  await expect(page.getByRole('dialog')).toContainText('Piloto: Rita Celestino');
  await page.reload();
  await expect(page.getByRole('dialog')).toContainText('Piloto: Rita Celestino');
});

test('offers the colours of a car in the garage, above its sheet', async ({ page }) => {
  test.setTimeout(240_000);
  await page.setViewportSize({ width: 844, height: 390 });
  await page.goto('/');
  await page.getByRole('button', { name: /^Garagem/ }).click();
  const paint = page.getByRole('button', { name: 'Pintura' });
  await expect(paint).toBeVisible({ timeout: 120_000 });
  const button = await paint.boundingBox();
  const sheet = await page.getByRole('heading', { name: 'Tiziu' }).boundingBox();
  if (!button || !sheet) throw new Error('Not on the screen');
  expect(button.y).toBeLessThan(sheet.y);
});

test('opens with the backup when the profile is damaged', async ({ page }) => {
  await page.goto('/');
  await page.evaluate((backup) => {
    localStorage.setItem('chao-batido.profile', '{"version":1,');
    localStorage.setItem('chao-batido.profile.backup', backup);
  }, profile);
  await page.reload();
  await expect(page.getByRole('alert')).toContainText('A cópia anterior foi recuperada');
  await expect(page.getByRole('button', { name: 'Garagem: Chão Batido RX-01' })).toBeVisible();
});
