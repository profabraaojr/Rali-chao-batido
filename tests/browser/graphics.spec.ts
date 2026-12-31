import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 844, height: 390 } });
test.setTimeout(420_000);
const SLOW = { timeout: 160_000 };

test('lowers the quality, keeps it and races with it', async ({ page }) => {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (message) => message.type() === 'error' && problems.push(message.text()));
  const button = (name: string | RegExp) => page.getByRole('button', { name });
  await page.goto('/');
  await button('Configurações').click();
  await button('Gráficos').click();
  await button('Qualidade: alta').click();
  await expect(button('Qualidade: baixa')).toBeFocused();
  await expect(button('Sombras: desligadas')).toBeVisible();
  await button('Distância visível: baixa').click();
  await expect(button('Qualidade: personalizada')).toBeVisible();

  await page.reload();
  await button(/^Correr/).click();
  await expect(page.getByTestId('track-map')).toBeVisible(SLOW);
  await page.screenshot({ path: test.info().outputPath('low.png') });

  // From the pause, in the middle of the race.
  await page.keyboard.press('Escape');
  await button('Configurações').click();
  await button('Gráficos').click();
  await button('Qualidade: personalizada').click();
  await expect(button('Qualidade: alta')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeHidden(SLOW);
  await page.screenshot({ path: test.info().outputPath('high.png') });
  expect(problems).toEqual([]);
});

test('blurs the edges when the car is fast, and can be turned off', async ({ page }) => {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (message) => message.type() === 'error' && problems.push(message.text()));
  await page.goto('/');
  // The Pantanal starts with a long flat straight.
  await page.evaluate(() =>
    localStorage.setItem(
      'chao-batido.settings',
      '{"intro":false,"race":{"track":"pantanal","direction":"forward","time":"day","weather":"dry"}}',
    ),
  );
  await page.goto('/?direction=forward');
  await expect(page.getByTestId('track-map')).toBeVisible(SLOW);
  const body = page.locator('body');
  await expect(body).toHaveAttribute('data-blur', 'off', SLOW);
  await page.keyboard.down('ArrowUp');
  await expect(body).toHaveAttribute('data-blur', 'on', SLOW);
  await page.screenshot({ path: test.info().outputPath('fast.png') });
  await page.keyboard.up('ArrowUp');

  await page.keyboard.press('Escape');
  await expect(body).toHaveAttribute('data-blur', 'off', SLOW);
  await page.getByRole('button', { name: 'Configurações' }).click();
  await page.getByRole('button', { name: 'Gráficos' }).click();
  await page.getByRole('button', { name: 'Borrão de velocidade: ligado' }).click();
  await expect(page.getByRole('button', { name: 'Borrão de velocidade: desligado' })).toBeFocused();
  expect(problems).toEqual([]);
});
