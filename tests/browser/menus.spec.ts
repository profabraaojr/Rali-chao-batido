import { expect, type Page, test } from '@playwright/test';

test.use({ viewport: { width: 960, height: 540 } });
test.setTimeout(240_000);
const SLOW = { timeout: 80_000 };

const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name });

test('prepares a rainy race, changes preferences in the pause and remembers them', async ({
  page,
}) => {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (message) => message.type() === 'error' && problems.push(message.text()));
  await page.goto('/');
  await button(page, 'Escolher corrida').click();
  await button(page, 'Horário: dia').click();
  await button(page, 'Clima: seco').click();
  // The button that was used keeps the focus, for who plays with a gamepad.
  await expect(button(page, 'Clima: chuva')).toBeFocused();
  await expect(page.getByRole('dialog')).toContainText('vira lama');
  await page.screenshot({ path: test.info().outputPath('setup.png') });
  await button(page, 'Largar').click();

  const map = page.getByTestId('track-map');
  await expect(page.getByTestId('travelled')).toHaveText(/^\d,\d km$/, SLOW);
  await page.keyboard.down('ArrowUp');
  await expect
    .poll(async () => Number(await page.getByTestId('speed').textContent()), SLOW)
    .toBeGreaterThan(20);
  await page.screenshot({ path: test.info().outputPath('rain.png') });
  await page.keyboard.up('ArrowUp');

  await page.keyboard.press('Escape');
  const pause = page.getByRole('dialog', { name: 'Pausa' });
  await expect(pause.getByRole('button')).toHaveText([
    'Retomar corrida',
    'Reiniciar prova',
    'Configurações',
    'Áudio',
    'Controles',
    'Abandonar prova',
  ]);
  await page.screenshot({ path: test.info().outputPath('pause.png') });
  await button(page, 'Configurações').click();
  await button(page, 'Câmera: próxima').click();
  await button(page, 'Painel: completo').click();
  await button(page, 'Barro e água na lente: ligado').click();
  await page.screenshot({ path: test.info().outputPath('settings.png') });
  // Esc goes back one step each time.
  await page.keyboard.press('Escape');
  await expect(pause).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeHidden();
  // The essential panel keeps the map, which is the only mark of progress.
  await expect(map).toBeVisible();
  await page.keyboard.press('KeyC');

  await page.reload();
  await expect(page.getByRole('dialog')).toContainText('Horário: entardecer. Clima: chuva.');
  await button(page, 'Configurações').click();
  await expect(button(page, 'Câmera: aérea')).toBeVisible();
  await expect(button(page, 'Painel: essencial')).toBeVisible();
  await expect(button(page, 'Barro e água na lente: desligado')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(button(page, 'Escolher corrida')).toBeVisible();
  expect(problems).toEqual([]);
});
