import { expect, type Page, test } from '@playwright/test';

test.use({ viewport: { width: 960, height: 540 } });
test.setTimeout(420_000);
const SLOW = { timeout: 120_000 };

const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name });

function watch(page: Page): string[] {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (message) => message.type() === 'error' && problems.push(message.text()));
  return problems;
}

async function garage(page: Page): Promise<void> {
  await page.goto('/');
  await button(page, /^Garagem/).click();
  await expect(button(page, 'Confirmar escolha')).toBeVisible(SLOW);
}

test('installs a part, measures it, keeps it and races with it', async ({ page }) => {
  const problems = watch(page);
  await garage(page);
  await button(page, 'Motor').click();
  const engine = page.getByRole('dialog', { name: 'Motor' });
  await expect(engine).toContainText('Nível 0 de 3');
  await expect(engine).toContainText('Próximo nível: +');
  await button(page, 'Turbo: instalar o próximo nível').click();
  await expect(button(page, 'Turbo: instalar o próximo nível')).toBeFocused();
  await button(page, 'Turbo: instalar o próximo nível').click();
  await button(page, 'Turbo: instalar o próximo nível').click();
  // At the last level the focus goes to the other button.
  await expect(button(page, 'Turbo: retirar um nível')).toBeFocused();
  await expect(engine).toContainText('Nível 3 de 3');
  await page.screenshot({ path: test.info().outputPath('engine.png') });

  await button(page, 'Voltar à garagem').click();
  const home = page.getByRole('dialog', { name: 'Garagem' });
  await expect(home).toContainText('Carro preparado');
  await expect(home).toContainText('1.000 kg');
  await button(page, 'Desempenho').click();
  const zero = page.getByRole('row', { name: /^0 a 100 km\/h/ }).getByRole('cell');
  await expect(zero.nth(1)).toHaveText(/^\d,\d s$/, SLOW);
  expect(
    Number((await zero.nth(1).textContent())?.replace(/[^\d,]/g, '').replace(',', '.')),
  ).toBeLessThan(9);
  await page.screenshot({ path: test.info().outputPath('performance.png') });

  await page.reload();
  await garage(page);
  await expect(page.getByRole('dialog')).toContainText('Carro preparado');
  await button(page, 'Voltar sem trocar').click();
  await button(page, /^Correr/).click();
  await expect(page.getByTestId('remaining')).toBeVisible(SLOW);
  expect(problems).toEqual([]);
});

test('shows the car from every side, closer and from inside', async ({ page }) => {
  const problems = watch(page);
  await garage(page);
  const views = page.getByRole('toolbar', { name: 'Vistas do carro' });
  for (const [name, file] of [
    ['Frente', 'front'],
    ['Traseira', 'rear'],
    ['Lado esq.', 'left'],
    ['Roda', 'wheel'],
    ['Cockpit', 'cockpit'],
  ] as const) {
    await views.getByRole('button', { name }).click();
    await expect(views.getByRole('button', { name })).toHaveAttribute('aria-pressed', 'true');
    await page.waitForTimeout(1500);
    await page.screenshot({ path: test.info().outputPath(`${file}.png`) });
  }
  await views.getByRole('button', { name: 'Aproximar' }).click();
  await button(page, 'Voltar sem trocar').click();
  await expect(views).toBeHidden();
  expect(problems).toEqual([]);
});

test('works on a phone', async ({ browser }) => {
  const context = await browser.newContext({
    viewport: { width: 844, height: 390 },
    hasTouch: true,
    isMobile: true,
    locale: 'pt-BR',
  });
  const page = await context.newPage();
  const problems = watch(page);
  await garage(page);
  await button(page, 'Suspensão').tap();
  await button(page, 'Molas e amortecedores: instalar o próximo nível').tap();
  await expect(page.getByRole('slider', { name: 'Altura dianteira' })).toBeVisible();
  await page.screenshot({ path: test.info().outputPath('phone.png') });
  expect(problems).toEqual([]);
  await context.close();
});
