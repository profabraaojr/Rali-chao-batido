import { expect, type Page, test } from '@playwright/test';

test.use({ viewport: { width: 960, height: 540 } });
test.setTimeout(420_000);
const SLOW = { timeout: 120_000 };

const button = (page: Page, name: string | RegExp) =>
  page.getByRole('button', { name, exact: typeof name === 'string' });

async function paintShop(page: Page): Promise<void> {
  await page.goto('/');
  await button(page, /^Garagem/).click();
  await expect(button(page, 'Confirmar escolha')).toBeVisible(SLOW);
}

const group = (page: Page, name: string | RegExp) => page.getByRole('group', { name });

test('tries a paint, discards it, applies another and keeps it', async ({ page }) => {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (message) => message.type() === 'error' && problems.push(message.text()));
  await paintShop(page);
  await button(page, 'Pintura').click();
  await button(page, 'Vermelho').click();
  await expect(button(page, 'Vermelho')).toBeFocused();
  await expect(page.getByRole('dialog')).toContainText('Pré-visualização');
  await button(page, 'Descartar e voltar').click();
  await button(page, 'Pintura').click();
  await expect(button(page, 'Vermelho')).toHaveAttribute('aria-pressed', 'false');

  await button(page, 'Vermelho').click();
  await button(page, 'Capô').click();
  await button(page, 'Amarelo').click();
  await button(page, 'Teto').click();
  await button(page, 'Preto').click();
  await button(page, 'Rodas').click();
  await button(page, 'Laranja').click();
  await button(page, 'Aplicar pintura').click();
  await expect(page.getByRole('dialog')).toContainText('pintura guardada');
  await page.waitForTimeout(2000);
  await page.screenshot({ path: test.info().outputPath('tiziu.png') });

  await page.reload();
  await paintShop(page);
  await button(page, 'Pintura').click();
  await expect(button(page, 'Vermelho')).toHaveAttribute('aria-pressed', 'true');
  // The race takes the same paint.
  await button(page, 'Voltar à garagem').click();
  await button(page, 'Voltar sem trocar').click();
  await button(page, /^Correr/).click();
  await expect(page.getByTestId('track-map')).toBeVisible(SLOW);
  await page.screenshot({ path: test.info().outputPath('race.png') });
  expect(problems).toEqual([]);
});

test('paints every part of the RX-01, plain and with finish', async ({ page }) => {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (message) => message.type() === 'error' && problems.push(message.text()));
  await paintShop(page);
  await button(page, /RX-01/).click();
  await expect(button(page, 'Confirmar escolha')).toBeVisible(SLOW);
  await button(page, 'Pintura').click();
  for (const [area, colour] of [
    ['Carroceria', 'Verde'],
    ['Capô', 'Branco'],
    ['Para-choques', 'Vermelho'],
    ['Retrovisores', 'Amarelo'],
    ['Aerofólio', 'Laranja'],
    ['Pinças de freio', 'Roxo'],
  ] as const) {
    await button(page, area).click();
    await button(page, colour).click();
  }
  await page.waitForTimeout(2000);
  await page.screenshot({ path: test.info().outputPath('rx01.png') });
  await button(page, 'Pintura lisa').click();
  await button(page, 'Metálico').click();
  await page.waitForTimeout(2000);
  await page.screenshot({ path: test.info().outputPath('rx01-plain.png') });
  await expect(group(page, 'Parte do carro').getByRole('button')).toHaveCount(10);
  expect(problems).toEqual([]);
});

const CARS = [
  ['tiziu', /Tiziu/, 'cinco raios', 'faixas no topo'],
  ['rx-01', /RX-01/, 'multirraios', 'faixa lateral'],
  ['xt-01', /XT-01/, 'fechada', null],
] as const;

test('changes wheels, stripes and lamps of each car, and keeps them', async ({ page }) => {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (message) => message.type() === 'error' && problems.push(message.text()));
  await paintShop(page);
  for (const [id, car, wheels, stripes] of CARS) {
    await button(page, car).click();
    await expect(button(page, 'Confirmar escolha')).toBeVisible(SLOW);
    await button(page, 'Pintura').click();
    await button(page, wheels).click();
    if (stripes) await button(page, stripes).click();
    else await expect(group(page, 'Adesivos')).toHaveCount(0);
    if (id !== 'tiziu') {
      await button(page, 'Luzes').click();
      await button(page, 'Amarelo').click();
    }
    await button(page, 'Aplicar pintura').click();
    await expect(page.getByRole('dialog')).toContainText('pintura guardada');
    await page.waitForTimeout(2000);
    await page.screenshot({ path: test.info().outputPath(`${id}.png`) });
    await button(page, 'Voltar à garagem').click();
  }
  await page.reload();
  await paintShop(page);
  await button(page, /Tiziu/).click();
  await expect(button(page, 'Confirmar escolha')).toBeVisible(SLOW);
  await button(page, 'Pintura').click();
  await expect(button(page, 'cinco raios')).toHaveAttribute('aria-pressed', 'true');
  await expect(button(page, 'faixas no topo')).toHaveAttribute('aria-pressed', 'true');
  expect(problems).toEqual([]);
});
