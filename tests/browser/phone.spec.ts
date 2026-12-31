import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
test.setTimeout(420_000);
const SLOW = { timeout: 160_000 };

test('steers with a dragged wheel, with bigger buttons, and remembers it', async ({
  page,
  context,
}) => {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  await page.goto('/');
  const button = (name: string | RegExp) => page.getByRole('button', { name });
  await button('Configurações').tap();
  await button('Celular').tap();
  await button('Direção: setas').tap();
  await button('Tamanho dos botões: médio').tap();
  await page.reload();
  await button(/^Correr/).tap();
  const wheel = page.locator('#touch .wheel');
  await expect(wheel).toBeVisible(SLOW);
  await expect(button('Esquerda')).toBeHidden();
  await expect(page.locator('body')).toHaveAttribute('data-buttons', 'large');

  const box = await wheel.boundingBox();
  if (!box) throw new Error('No wheel');
  const at = (dx: number) => [{ x: box.x + box.width / 2 + dx, y: box.y + box.height / 2, id: 1 }];
  const session = await context.newCDPSession(page);
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', points: ReturnType<typeof at>) =>
    session.send('Input.dispatchTouchEvent', { type, touchPoints: points });
  await touch('touchStart', at(0));
  await touch('touchMove', at(box.width));
  // The drawn wheel follows the car, which turns to the right.
  await expect(wheel).toHaveAttribute('style', /rotate\(\d+deg\)/, SLOW);
  await page.screenshot({ path: test.info().outputPath('wheel.png') });
  await touch('touchEnd', []);
  await expect(wheel).toHaveAttribute('style', /rotate\(0deg\)/, SLOW);
  expect(problems).toEqual([]);
});
