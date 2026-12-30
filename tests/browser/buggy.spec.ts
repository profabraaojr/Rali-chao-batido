import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 960, height: 540 } });
test.setTimeout(420_000);
const SLOW = { timeout: 120_000 };

test('chooses the XT-01, dresses it, keeps it and races with it from inside too', async ({
  page,
}) => {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (message) => message.type() === 'error' && problems.push(message.text()));
  const button = (name: string | RegExp) =>
    page.getByRole('button', { name, exact: typeof name === 'string' });
  await page.goto('/');
  await button(/^Garagem/).click();
  await button(/XT-01/).click(SLOW);
  await expect(page.getByRole('heading', { name: 'Chão Batido XT-01' })).toBeVisible(SLOW);
  await expect(page.getByRole('dialog')).toContainText('36 cm');
  await page.waitForTimeout(2000);
  await page.screenshot({ path: test.info().outputPath('garage.png') });

  await button('Pintura').click();
  await button('Chassi').click();
  await button('Vermelho').click();
  await button('Rodas').click();
  await button('Branco').click();
  await button('Amortecedores e pinças').click();
  await button('Verde').click();
  await button('Bancos').click();
  await button('Azul').click();
  for (const extra of ['Faróis auxiliares', 'Proteções tubulares', 'Adesivos']) {
    await button(extra).click();
  }
  await button('Aplicar pintura').click();
  await page.waitForTimeout(2000);
  await page.screenshot({ path: test.info().outputPath('painted.png') });

  await button('Voltar à garagem').click();
  await button('Confirmar escolha').click();
  await page.reload();
  await expect(button('Garagem: Chão Batido XT-01')).toBeVisible();
  await button(/^Correr/).click();
  await expect(page.getByTestId('track-map')).toBeVisible(SLOW);
  await page.keyboard.down('ArrowUp');
  await expect
    .poll(async () => Number(await page.getByTestId('speed').textContent()), SLOW)
    .toBeGreaterThan(20);
  await page.screenshot({ path: test.info().outputPath('race.png') });
  await page.keyboard.up('ArrowUp');
  // Six cameras: from chase, two presses reach the one from above and three more the cockpit.
  await page.keyboard.press('KeyC');
  await page.keyboard.press('KeyC');
  await page.waitForTimeout(2500);
  await page.screenshot({ path: test.info().outputPath('above.png') });
  for (let i = 0; i < 3; i += 1) await page.keyboard.press('KeyC');
  await page.waitForTimeout(6000);
  await page.screenshot({ path: test.info().outputPath('cockpit.png') });
  expect(problems).toEqual([]);
});
