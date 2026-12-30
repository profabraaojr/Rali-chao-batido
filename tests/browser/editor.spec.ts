import { readFile } from 'node:fs/promises';
import { expect, type Page, test } from '@playwright/test';
import { parseTrack } from '../../src/track/track';

test.setTimeout(240_000);

async function open(page: Page): Promise<string[]> {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(message.text());
  });
  page.on('dialog', (dialog) => dialog.accept());
  await page.goto('/editor/');
  await expect(page.getByText('Nenhum problema encontrado.')).toBeVisible();
  return problems;
}

const exported = async (page: Page) => {
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Exportar' }).click();
  const file = await download;
  const content = await readFile(await file.path(), 'utf8');
  return { name: file.suggestedFilename(), track: parseTrack(JSON.parse(content)) };
};

test('draws, edits, undoes and exports a track', async ({ page }) => {
  const problems = await open(page);
  await page.screenshot({ path: test.info().outputPath('editor.png') });
  await page.getByRole('button', { name: 'Nova pista' }).click();
  await expect(page.getByText('Sem notas do copiloto no sentido direto.')).toBeVisible();

  // The new road is a vertical line in the middle of the map.
  const map = page.locator('#map');
  const box = await map.boundingBox();
  if (!box) throw new Error('no map');
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 40, y, { steps: 5 });
  await page.mouse.up();
  await expect(page.getByRole('heading', { name: 'Ponto 4' })).toBeVisible();
  const positionX = page.getByRole('spinbutton', { name: 'Posição X (m)' });
  // Right on the map is -X in the world, as seen by a driver who goes up.
  expect(Number(await positionX.inputValue())).toBeLessThan(-30);
  const moved = await positionX.inputValue();
  await map.press('ArrowRight');
  await expect(positionX).toHaveValue(String(Number(moved) - 1));
  await page.keyboard.press('Control+z');
  await expect(positionX).toHaveValue(moved);

  await page.getByRole('spinbutton', { name: 'Largura (m)' }).fill('9');
  await page.getByRole('spinbutton', { name: 'Largura (m)' }).press('Tab');
  await expect(page.getByRole('spinbutton', { name: 'Elevação extra (m)' })).toBeFocused();

  await page.getByRole('button', { name: 'Acrescentar ponto' }).click();
  await map.click({ position: { x: box.width / 2, y: 20 } });
  await expect(page.getByRole('heading', { name: 'Ponto 8' })).toBeVisible();
  await page.getByRole('button', { name: 'Acrescentar construção' }).click();
  await map.click({ position: { x: 60, y: box.height / 2 } });
  await expect(page.getByRole('heading', { name: 'Construção 1' })).toBeVisible();

  await page.getByRole('button', { name: 'Acrescentar trecho' }).click();
  await page.getByRole('button', { name: 'Distribuir por igual' }).click();
  await page.getByRole('button', { name: 'Gerar rascunho' }).click();
  await expect(page.getByText('Sem notas do copiloto no sentido direto.')).toBeHidden();
  await page.getByRole('textbox', { name: 'Nome' }).fill('Estação Água');
  await page.getByRole('textbox', { name: 'Nome' }).press('Enter');

  const { name, track } = await exported(page);
  expect(name).toBe('estacao-agua.json');
  expect(track.points).toHaveLength(8);
  expect(track.points[3]?.width).toBe(9);
  expect(track.buildings).toHaveLength(1);
  expect(track.sections).toEqual([{ from: 0, to: 100, surface: 'gravel' }]);
  expect(track.notes.forward.length).toBeGreaterThan(0);

  // The draft survives a reload.
  await page.reload();
  await expect(page.getByRole('textbox', { name: 'Nome' })).toHaveValue('Estação Água');
  expect(problems).toEqual([]);
});

test('reports a track that cannot be built and a file that is not a track', async ({ page }) => {
  await open(page);
  const split = page.getByRole('spinbutton', { name: 'Parciais 1' });
  await split.fill('3000');
  await split.press('Enter');
  await expect(page.getByText('A pista não pode ser montada:')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Exportar' })).toBeDisabled();
  await page.getByRole('button', { name: 'Desfazer' }).click();
  await expect(page.getByText('Nenhum problema encontrado.')).toBeVisible();

  await page.locator('input[type=file]').setInputFiles({
    name: 'other.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{"name": "x"}'),
  });
  await expect(page.getByText('Não foi possível abrir o arquivo.')).toBeVisible();
});

test('completes both directions with the test driver', async ({ page }) => {
  const problems = await open(page);
  await page.getByRole('button', { name: 'Percorrer com piloto de teste' }).click();
  const done = (direction: string) =>
    page.getByText(new RegExp(`Sentido ${direction}: completou em 2:.*com 0 penalidade`));
  await expect(done('direto')).toBeVisible({ timeout: 100_000 });
  await expect(done('inverso')).toBeVisible({ timeout: 100_000 });
  expect(problems).toEqual([]);
});

test('opens the edited track in the game', async ({ page, context }) => {
  await open(page);
  await page.getByRole('textbox', { name: 'Nome' }).fill('Minha pista');
  await page.getByRole('textbox', { name: 'Nome' }).press('Enter');
  const opened = context.waitForEvent('page');
  await page.getByRole('button', { name: 'Dirigir, sentido inverso' }).click();
  const game = await opened;
  await game.setViewportSize({ width: 480, height: 300 });
  await expect(game.getByTestId('race-message')).toHaveText(/^[1-5]$/, { timeout: 60_000 });
  await game.keyboard.press('Escape');
  await game.getByRole('button', { name: 'Abandonar prova' }).click();
  await expect(
    game.getByRole('button', { name: 'Correr: Minha pista, sentido inverso' }),
  ).toBeVisible();

  await game.evaluate(() => localStorage.setItem('chao-batido.editor.track', '{}'));
  await game.reload();
  await expect(game.getByRole('alert')).toContainText('rascunho do editor');
});
