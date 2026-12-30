import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
test.setTimeout(420_000);
const SLOW = { timeout: 200_000 };

test('warns off the road with a small sign at the upper right', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /^Correr/ }).tap();
  const sign = page.getByTestId('race-warning');
  await expect(page.getByRole('button', { name: 'Acelerar', exact: true })).toBeVisible(SLOW);
  await expect(sign).toBeHidden();
  // Full throttle and full lock leave the road soon after the start.
  await page.keyboard.down('ArrowUp');
  await page.keyboard.down('ArrowLeft');
  await expect(sign).toBeVisible(SLOW);
  await page.screenshot({ path: test.info().outputPath('warning.png') });

  const box = await sign.boundingBox();
  if (!box) throw new Error('No sign on the screen');
  expect(box.height).toBeLessThan(40);
  expect(box.width).toBeLessThan(844 / 3);
  expect(box.x).toBeGreaterThan(844 / 2);
  expect(box.y).toBeLessThan(390 / 4);
});
