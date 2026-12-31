import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, test } from '@playwright/test';

const site = pathToFileURL(join(import.meta.dirname, '../../site/index.html')).href;
const full = 'bash -c "$(curl -fsSL https://raw.githubusercontent.com/oscarhenriquezg/msgeater/main/scripts/install.sh)"';

test('el sitio copia el one-liner de la edición elegida en español e inglés', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: async (text: string) => { document.body.dataset.copied = text; } }
    });
  });
  await page.goto(site);
  const command = page.locator('#cmdtext');
  const copy = page.locator('#copy');
  await expect(command).toHaveText(full);
  await copy.click();
  await expect(page.locator('body')).toHaveAttribute('data-copied', full);
  await page.locator('input[value="light"]').check();
  await page.click('#lang');
  await expect(command).toHaveText(full + ' -- --light');
  await copy.click();
  await expect(page.locator('body')).toHaveAttribute('data-copied', full + ' -- --light');
  await page.locator('input[value="full"]').check();
  await expect(command).toHaveText(full);
});

test('el comando cabe en móvil y se selecciona si se deniega el portapapeles', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', { value: undefined }));
  await page.goto(site);
  await page.locator('input[value="light"]').check();
  await page.click('#copy');
  expect(await page.evaluate(() => window.getSelection()?.toString())).toBe(full + ' -- --light');
  expect(await page.locator('.install').evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
});
