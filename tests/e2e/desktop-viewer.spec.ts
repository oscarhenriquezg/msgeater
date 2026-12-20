import { _electron as electron, expect, test } from '@playwright/test';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

test('Light en Electron: apertura mediante URI y confirmación con el puente nativo', async () => {
  const cwd = join(import.meta.dirname, '..', '..');
  const profile = mkdtempSync(join(tmpdir(), 'light-e2e-'));
  const fixture = pathToFileURL(join(cwd, 'tests/fixtures/html-basic.msg')).href;
  const app = await electron.launch({
    cwd, args: ['--user-data-dir=' + profile, 'dist/light-app', fixture]
  });
  try {
    const page = await app.firstWindow();
    await expect(page.locator('#reading')).toContainText('Resultados del Q2');
    await app.evaluate(({ shell }) => {
      shell.openExternal = async url => { Reflect.set(globalThis, 'testDestination', url); };
    });
    const destination = 'https://otro.example/check';
    await page.setInputFiles('#file', {name:'test.eml', mimeType:'message/rfc822',
      buffer:Buffer.from('Subject: Test\r\nContent-Type: text/html\r\n\r\n' +
        '<a href="' + destination + '">banco.example</a><img src="https://cdn.example/image">')});
    await expect(page.locator('#notice')).toBeVisible();
    await page.click('#images');
    await expect(page.locator('#choices input')).toBeEnabled();
    await page.click('#remote-dialog [data-cancel]');
    await page.check('#links-on');
    await page.click('#reading [data-light-link]');
    await expect(page.locator('#link-address')).toHaveText(destination);
    const opened = () => app.evaluate(() => Reflect.get(globalThis, 'testDestination'));
    expect(await opened()).toBeUndefined();
    await page.click('#visit');
    await expect.poll(opened).toBe(destination);
  } finally {
    await app.close();
    rmSync(profile, {recursive:true, force:true});
  }
});
