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
    await expect(page.locator('#show-format')).toHaveAttribute('aria-pressed','true');
    await expect(page.frameLocator('#formatted').locator('body')).toContainText('Resultados del Q2');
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
    await page.click('#show-reading');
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

test('Light de escritorio: SHA-256 del adjunto y persistencia local sin abrir la web', async () => {
  const cwd = join(import.meta.dirname, '..', '..');
  const profile = mkdtempSync(join(tmpdir(), 'light-vt-'));
  const fixture = pathToFileURL(join(cwd, 'tests/fixtures/html-basic.msg')).href;
  const app = await electron.launch({cwd, args:['--user-data-dir=' + profile, 'dist/light-app',fixture]});
  try {
    const page = await app.firstWindow();
    await page.locator('#files button').first().click();
    await expect(page.locator('#vt-value')).toHaveValue(/^[a-f0-9]{64}$/);
    await page.keyboard.press('Escape');
    await page.click('#redirect-settings');
    await page.fill('#rule-domain','nam01.safelinks.protection.outlook.com');
    await page.click('#rule-save');
    await expect(page.locator('#redirect-dialog')).toBeHidden();
    await page.reload();
    await page.setInputFiles('#file',join(cwd, 'tests/fixtures/html-basic.msg'));
    await page.click('#redirect-settings');
    await expect(page.locator('#rule-list')).toContainText('nam01.safelinks.protection.outlook.com');
  } finally {
    await app.close();
    rmSync(profile,{recursive:true,force:true});
  }
});

for (const light of [true,false]) {
  const name = light ? 'Light' : 'Full';
  test(name + ': el usuario elige las asociaciones y confirma antes del cambio', async () => {
    const cwd = join(import.meta.dirname, '..', '..');
    const profile = mkdtempSync(join(tmpdir(), 'msg-assoc-'));
    const app = await electron.launch({
      cwd, args:light ? ['--user-data-dir=' + profile, 'dist/light-app'] : ['.'],
      env:{...process.env, MSGEATER_USER_DATA:profile, MSGEATER_NO_ASSOC_PROMPT:'1'}
    });
    try {
      const page = await app.firstWindow();
      await app.evaluate(({ipcMain}) => {
        ipcMain.removeHandler('association-status');
        ipcMain.removeHandler('associate-types');
        ipcMain.handle('association-status', () => ({platform:'darwin',available:true,associated:['eml']}));
        ipcMain.handle('associate-types', (_e, exts: string[]) => {
          Reflect.set(globalThis,'requestedTypes',exts);
          return {platform:'darwin',available:true,associated:['eml',...exts]};
        });
      });
      const requested = () => app.evaluate(() => Reflect.get(globalThis,'requestedTypes'));
      await page.click('#associate-welcome');
      await expect(page.locator('#associate-title')).toContainText('MsgEater ' + name);
      await expect(page.locator('#associate-types input[value=eml]')).toBeChecked();
      await expect(page.locator('#associate-types input[value=eml]')).toBeDisabled();
      await expect(page.locator('#btn-associate-confirm')).toBeDisabled();
      await page.check('#associate-types input[value=msg]');
      await page.click('#btn-associate-cancel');
      expect(await requested()).toBeUndefined();
      await page.click('#associate-welcome');
      await page.check('#associate-types input[value=emlx]');
      await page.click('#btn-associate-confirm');
      await expect.poll(requested).toEqual(['emlx']);
      await expect(page.locator('#associate-status')).toContainText('.emlx');
      await page.keyboard.press('Escape');
      if (light) {
        await page.setInputFiles('#file',join(cwd,'tests/fixtures/html-basic.msg'));
        await page.click('#btn-associate');
        await expect(page.locator('#associate-dialog')).toBeVisible();
      }
    } finally {
      await app.close();
      rmSync(profile,{recursive:true,force:true});
    }
  });
}
