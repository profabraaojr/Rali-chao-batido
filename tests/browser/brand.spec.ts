import { expect, type Locator, test } from '@playwright/test';

test.setTimeout(240_000);

/** Width and height on the screen keep the proportion of the file. */
const distortion = (image: Locator) =>
  image.evaluate((node: HTMLImageElement) => {
    // The size of the box, which the slant of the entrance does not change.
    const { width, height } = getComputedStyle(node);
    const shown = Number.parseFloat(width) / Number.parseFloat(height);
    return Math.abs(shown / (node.naturalWidth / node.naturalHeight) - 1);
  });

for (const [name, size] of Object.entries({
  desktop: { width: 1280, height: 720 },
  phone: { width: 390, height: 844 },
  small: { width: 640, height: 400 },
})) {
  test(`shows the logo without stretching it: ${name}`, async ({ page }) => {
    await page.setViewportSize(size);
    await page.goto('/');
    const menu = page.getByRole('dialog');
    const logo = menu.getByRole('img', { name: 'Rali Chão Batido' });
    await expect(logo).toHaveClass(/brand-full/);
    await expect.poll(() => logo.evaluate((node: HTMLImageElement) => node.naturalWidth)).toBe(720);
    expect(await distortion(logo)).toBeLessThan(0.02);
    await expect(menu.getByRole('heading', { name: 'Chão Batido' })).toBeAttached();
    // Nothing is cut at the side of the window.
    expect(await menu.evaluate((box) => box.scrollWidth - box.clientWidth)).toBe(0);
    // Every choice is in sight without scrolling.
    for (const button of await menu.getByRole('button').all()) {
      await expect(button).toBeInViewport({ ratio: 1 });
    }
    await page.screenshot({ path: test.info().outputPath(`start-${name}.png`) });

    await menu.getByRole('button', { name: 'Perfil' }).click();
    const mark = menu.getByRole('img', { name: 'Rali Chão Batido' });
    await expect(mark).toHaveClass(/brand-mark/);
    await expect.poll(() => mark.evaluate((node: HTMLImageElement) => node.naturalWidth)).toBe(480);
    expect(await distortion(mark)).toBeLessThan(0.02);
    await expect(menu.getByRole('heading', { name: 'Perfil' })).toBeVisible();
    await page.screenshot({ path: test.info().outputPath(`profile-${name}.png`) });
  });
}

test('keeps the logo in the race, the pause and the garage, and has an icon', async ({ page }) => {
  await page.setViewportSize({ width: 960, height: 540 });
  await page.goto('/');
  const icon = await page
    .locator('link[rel="icon"]')
    .evaluate((link: HTMLLinkElement) => link.href);
  expect((await page.request.get(icon)).ok()).toBe(true);

  await page.getByRole('button', { name: /^Garagem/ }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('button', { name: 'Confirmar escolha' })).toBeVisible({
    timeout: 80_000,
  });
  await expect(dialog.getByRole('img', { name: 'Rali Chão Batido' })).toBeVisible();
  await expect(dialog.getByRole('img', { name: 'Rali Chão Batido' })).toBeInViewport({ ratio: 1 });
  await page.screenshot({ path: test.info().outputPath('garage.png') });
  await dialog.getByRole('button', { name: 'Voltar sem trocar' }).click();

  await page.getByRole('button', { name: /sentido direto/ }).click();
  const hud = page.locator('#hud');
  await expect(hud.getByRole('img', { name: 'Rali Chão Batido' })).toBeVisible({ timeout: 80_000 });
  await page.screenshot({ path: test.info().outputPath('race.png') });
  await page.keyboard.press('Escape');
  await expect(dialog.getByRole('img', { name: 'Rali Chão Batido' })).toBeVisible();
  await page.screenshot({ path: test.info().outputPath('pause.png') });
});
