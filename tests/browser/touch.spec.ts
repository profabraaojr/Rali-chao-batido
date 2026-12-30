import { type CDPSession, expect, type Locator, type Page, test } from '@playwright/test';

test.use({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
test.setTimeout(420_000);
const SLOW = { timeout: 80_000 };
/** The countdown and the start take long on the machine of the repository. */
const DRIVING = { timeout: 160_000 };

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const pressed = (page: Page, name: string) =>
  expect(button(page, name)).toHaveAttribute('data-pressed');
const released = (page: Page, name: string) =>
  expect(button(page, name)).not.toHaveAttribute('data-pressed');

async function centre(target: Locator) {
  const box = await target.boundingBox();
  if (!box) throw new Error('The button is not on the screen');
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

/** Real fingers, several at once: the list has every finger that is on the screen. */
const fingers = async (
  session: CDPSession,
  type: 'touchStart' | 'touchMove' | 'touchEnd',
  points: { x: number; y: number; id: number }[],
) => session.send('Input.dispatchTouchEvent', { type, touchPoints: points });

async function race(page: Page): Promise<string[]> {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (message) => message.type() === 'error' && problems.push(message.text()));
  await page.goto('/');
  await page.getByRole('button', { name: /^Correr/ }).tap();
  await expect(button(page, 'Acelerar')).toBeVisible(SLOW);
  return problems;
}

test('drives with two thumbs, pauses and changes the camera', async ({ page, context }) => {
  const problems = await race(page);
  const session = await context.newCDPSession(page);
  const gas = { ...(await centre(button(page, 'Acelerar'))), id: 1 };
  const left = { ...(await centre(button(page, 'Esquerda'))), id: 2 };
  const right = { ...(await centre(button(page, 'Direita'))), id: 2 };

  await fingers(session, 'touchStart', [gas]);
  await fingers(session, 'touchStart', [gas, left]);
  await pressed(page, 'Acelerar');
  await pressed(page, 'Esquerda');
  // Nothing on the screen changes under the thumb.
  const look = (name: string) =>
    button(page, name).evaluate((node) => {
      const { backgroundColor, borderColor, transform } = getComputedStyle(node);
      return { backgroundColor, borderColor, transform };
    });
  expect(await look('Esquerda')).toEqual(await look('Direita'));
  // The thumb slides to the other arrow without lifting.
  await fingers(session, 'touchMove', [gas, right]);
  await pressed(page, 'Direita');
  await released(page, 'Esquerda');
  await pressed(page, 'Acelerar');
  await fingers(session, 'touchMove', [gas, { ...left }]);
  await fingers(session, 'touchEnd', []);
  await released(page, 'Acelerar');
  await released(page, 'Esquerda');

  await fingers(session, 'touchStart', [gas]);
  await expect
    .poll(async () => Number(await page.getByTestId('speed').textContent()), DRIVING)
    .toBeGreaterThan(5);
  // The drawn wheel turns with the car, and the dial follows it.
  await fingers(session, 'touchStart', [gas, right]);
  await expect(page.locator('#touch .wheel')).toHaveAttribute('style', /rotate\(\d+deg\)/, SLOW);
  await fingers(session, 'touchEnd', []);
  await fingers(session, 'touchStart', [gas]);
  await expect
    .poll(async () => Number(await page.getByTestId('cluster-speed').textContent()), SLOW)
    .toBeGreaterThan(5);
  await expect(page.getByTestId('cluster-gear')).toHaveText(/^[1-6]$/);
  await page.screenshot({ path: test.info().outputPath('landscape.png') });
  await fingers(session, 'touchEnd', []);

  await button(page, 'Trocar câmera').tap();
  await button(page, 'Pausar').tap();
  await expect(page.getByRole('dialog', { name: 'Pausa' })).toBeVisible();
  await expect(button(page, 'Acelerar')).toBeHidden();
  await page.getByRole('button', { name: 'Retomar corrida' }).tap();
  await expect(button(page, 'Acelerar')).toBeVisible();
  await released(page, 'Acelerar');
  expect(problems).toEqual([]);
});

for (const [name, size] of Object.entries({
  landscape: { width: 844, height: 390 },
  portrait: { width: 390, height: 844 },
  small: { width: 640, height: 360 },
})) {
  test(`keeps the buttons apart and on the screen: ${name}`, async ({ page }) => {
    await page.setViewportSize(size);
    await race(page);
    const parts = [
      ...[
        'Esquerda',
        'Direita',
        'Frear',
        'Acelerar',
        'Freio de mão',
        'Pausar',
        'Trocar câmera',
      ].map((label) => button(page, label)),
      page.locator('.cluster .gauge'),
      page.locator('.cluster .map'),
      page.locator('#touch .wheel'),
      page.getByTestId('remaining'),
      page.getByTestId('race-time'),
    ];
    const boxes = [];
    for (const part of parts) {
      await expect(part).toBeInViewport({ ratio: 1 });
      const box = await part.boundingBox();
      if (box) boxes.push(box);
    }
    for (const [i, a] of boxes.entries()) {
      for (const b of boxes.slice(i + 1)) {
        const apart =
          a.x + a.width <= b.x ||
          b.x + b.width <= a.x ||
          a.y + a.height <= b.y ||
          b.y + b.height <= a.y;
        expect(apart, JSON.stringify([a, b])).toBe(true);
      }
    }
    // The frames per second stay away until they are asked for.
    await expect(page.getByTestId('frame-rate')).toBeHidden();
    // The dial is on the left side and the pedals have their shapes.
    const dial = await page.locator('.cluster .gauge').boundingBox();
    const brake = await button(page, 'Frear').boundingBox();
    const gas = await button(page, 'Acelerar').boundingBox();
    if (!dial || !brake || !gas) throw new Error('Not on the screen');
    expect(dial.x + dial.width / 2).toBeLessThan(size.width / 3 + 30);
    expect(brake.width).toBeGreaterThan(brake.height);
    expect(gas.height).toBeGreaterThan(gas.width);
    await page.screenshot({ path: test.info().outputPath(`${name}.png`) });
  });
}

test('shows the proving ground with the panel closed until it is asked for', async ({ page }) => {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  await page.goto('/');
  await page.getByRole('button', { name: 'Campo de provas' }).tap();
  await expect(button(page, 'Acelerar')).toBeVisible(SLOW);
  await expect(page.locator('.cluster')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Preparação' })).toBeHidden();
  await expect(page.getByRole('group', { name: 'Ir para' })).toBeHidden();
  await expect(page.locator('#drive')).toBeHidden();
  await expect(page.locator('#scene')).toHaveCSS('position', 'fixed');
  await page.screenshot({ path: test.info().outputPath('ground.png') });

  await button(page, 'Painel de preparação').tap();
  await expect(page.getByRole('heading', { name: 'Preparação' })).toBeVisible();
  await expect(button(page, 'Acelerar')).toBeHidden();
  await page.screenshot({ path: test.info().outputPath('ground-panel.png') });
  await button(page, 'Painel de preparação').tap();
  await expect(button(page, 'Acelerar')).toBeVisible();
  expect(problems).toEqual([]);
});

test('has no buttons on the screen of a computer', async ({ browser }) => {
  const page = await browser.newPage({
    viewport: { width: 960, height: 540 },
    hasTouch: false,
    isMobile: false,
    locale: 'pt-BR',
  });
  await page.goto('/');
  await page.getByRole('button', { name: /^Correr/ }).click();
  await expect(page.getByTestId('remaining')).toBeVisible(SLOW);
  await expect(page.locator('#touch')).toBeHidden();
  await page.close();
});
