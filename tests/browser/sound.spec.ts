import { expect, type Page, test } from '@playwright/test';

test.use({ viewport: { width: 844, height: 390 } });
test.setTimeout(420_000);
const SLOW = { timeout: 160_000 };

const body = (page: Page) => page.locator('body');
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name });

test('plays in the menu and in the race, and obeys each volume', async ({ page }) => {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (message) => message.type() === 'error' && problems.push(message.text()));
  await page.goto('/');
  await button(page, 'Configurações').click();
  // The tune of the menus, after the first click.
  await expect(body(page)).toHaveAttribute('data-sound', 'playing', SLOW);

  await button(page, 'Áudio').click();
  await button(page, 'Música: 50%').click();
  await expect(button(page, 'Música: 25%')).toBeFocused();
  await button(page, 'Música: 25%').click();
  await expect(body(page)).toHaveAttribute('data-sound', 'silent', SLOW);
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');

  await button(page, /^Correr/).click();
  await expect(page.getByTestId('track-map')).toBeVisible(SLOW);
  await page.keyboard.down('ArrowUp');
  await expect(body(page)).toHaveAttribute('data-sound', 'playing', SLOW);
  await page.keyboard.up('ArrowUp');

  // The pause silences the car.
  await page.keyboard.press('Escape');
  await expect(body(page)).toHaveAttribute('data-sound', 'silent', SLOW);
  await button(page, 'Áudio').click();
  await expect(button(page, 'Música: desligado')).toBeVisible();
  expect(problems).toEqual([]);
});

test('gives each kind of touch its own sound', async ({ page }) => {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  await page.goto('/');
  const heard = (kind: string) => expect(body(page)).toHaveAttribute('data-click', kind);
  await button(page, 'Configurações').click();
  await heard('confirm');
  await button(page, 'Voltar').click();
  await heard('back');
  await button(page, /^Garagem/).click();
  await heard('garage');
  await expect(button(page, 'Confirmar escolha')).toBeVisible(SLOW);
  await button(page, /RX-01/).click();
  await heard('car');
  await button(page, 'Frente').click();
  await heard('select');
  await expect(button(page, 'Confirmar escolha')).toBeVisible(SLOW);
  await button(page, 'Pintura').click();
  await button(page, 'Vermelho').click();
  await heard('select');
  await button(page, 'Aplicar pintura').click();
  await heard('apply');
  expect(problems).toEqual([]);
});
