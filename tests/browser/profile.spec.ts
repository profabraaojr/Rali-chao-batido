import { readFile } from 'node:fs/promises';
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
const file = (text: string) => ({
  name: 'profile.json',
  mimeType: 'application/json',
  buffer: Buffer.from(text),
});

test('imports, exports and erases the profile', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Perfil' }).click();
  const window = page.getByRole('dialog', { name: 'Perfil' });
  await expect(window).toContainText('Nenhuma corrida');

  const choose = async (text: string) => {
    const chooser = page.waitForEvent('filechooser');
    await window.getByRole('button', { name: 'Importar' }).click();
    await (await chooser).setFiles(file(text));
  };
  await choose('{"other": true}');
  await expect(window).toContainText('Nada mudou');
  await choose(profile);
  await expect(window).toContainText('1:53,400');
  await window.getByRole('button', { name: 'Substituir perfil' }).click();
  await expect(window.getByRole('button', { name: 'Exportar' })).toBeVisible();

  await page.reload();
  await expect(page.getByRole('button', { name: 'Garagem: Chão Batido RX-01' })).toBeVisible();
  await page.getByRole('button', { name: 'Perfil' }).click();
  await expect(window.getByRole('row', { name: 'Olaria, sentido inverso' })).toContainText('7');
  // Nothing is cut at the side of the window, even with a wide font.
  await page.addStyleTag({ content: '* { letter-spacing: 0.12em !important }' });
  expect(await window.evaluate((box) => box.scrollWidth - box.clientWidth)).toBe(0);
  await page.screenshot({ path: test.info().outputPath('profile.png') });

  const download = page.waitForEvent('download');
  await window.getByRole('button', { name: 'Exportar' }).click();
  const saved = await readFile(await (await download).path(), 'utf8');
  expect(JSON.parse(saved)).toEqual(JSON.parse(profile));

  await window.getByRole('button', { name: 'Apagar perfil' }).click();
  await window.getByRole('button', { name: 'Cancelar' }).click();
  await expect(window).toContainText('1:53,400');
  await window.getByRole('button', { name: 'Apagar perfil' }).click();
  await window.getByRole('button', { name: 'Apagar perfil' }).click();
  await expect(window).toContainText('Nenhuma corrida');
  await page.reload();
  await expect(page.getByRole('button', { name: 'Garagem: Tiziu' })).toBeVisible();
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
