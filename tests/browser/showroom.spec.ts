import { expect, type Page, test } from '@playwright/test';

test.setTimeout(420_000);
const SLOW = { timeout: 160_000 };

type Box = { x: number; y: number; width: number; height: number };
const apart = (a: Box, b: Box) =>
  a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y;

async function boxOf(page: Page, selector: string): Promise<Box> {
  const box = await page.locator(selector).boundingBox();
  if (!box) throw new Error(`${selector} is not on the screen`);
  return box;
}

for (const [name, size] of Object.entries({
  phone: { width: 844, height: 390 },
  desktop: { width: 1280, height: 720 },
  upright: { width: 390, height: 844 },
})) {
  test(`shows the car with its profile beside it and a row of cars below: ${name}`, async ({
    page,
  }) => {
    const problems: string[] = [];
    page.on('pageerror', (error) => problems.push(error.message));
    await page.setViewportSize(size);
    await page.goto('/');
    await page.getByRole('button', { name: /^Garagem/ }).click();
    const confirm = page.getByRole('button', { name: 'Confirmar escolha' });
    await expect(confirm).toBeAttached(SLOW);
    await page.waitForTimeout(2000);

    // Nothing covers the middle of the screen, where the car stands.
    const stats = await boxOf(page, '#menu .stats');
    const cars = await boxOf(page, '#menu .cars');
    const views = await boxOf(page, '.views');
    const logo = await boxOf(page, '#menu .brand-mark');
    for (const [a, b] of [
      [stats, cars],
      [stats, views],
      [views, cars],
      [stats, logo],
    ] as const) {
      expect(apart(a, b), JSON.stringify([a, b])).toBe(true);
    }
    expect(stats.width).toBeLessThan(size.width / 2);
    expect(cars.y).toBeGreaterThan(size.height * 0.45);
    await page.screenshot({ path: test.info().outputPath(`${name}.png`) });

    // The choices slide sideways, never up and down.
    const row = page.locator('#menu .options');
    expect(await row.evaluate((node) => node.scrollHeight - node.clientHeight)).toBeLessThan(2);
    await confirm.scrollIntoViewIfNeeded();
    await expect(confirm).toBeInViewport({ ratio: 1 });
    await page.getByRole('button', { name: /XT-01/ }).click();
    await expect(page.getByRole('heading', { name: 'Chão Batido XT-01' })).toBeVisible(SLOW);
    await page.getByRole('button', { name: 'Pintura' }).click();
    await page.screenshot({ path: test.info().outputPath(`${name}-paint.png`) });
    expect(problems).toEqual([]);
  });
}
