import { test, expect } from '@playwright/test';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = join(import.meta.dirname, '..', '..');
const fixture = (file: string) => join(root, 'tests', 'fixtures', file);

test('Light: HTML local, formatos, aislamiento y cierre', async ({ page }) => {
  const requests: string[] = [];
  page.on('request', r => { if (/^https?:/i.test(r.url())) requests.push(r.url()); });
  await page.goto(pathToFileURL(join(root, 'dist', 'MsgEater-Light.html')).href);
  const input = page.locator('#file');
  const frame = page.frameLocator('iframe');
  await input.setInputFiles(fixture('html-basic.msg'));
  await expect(page.locator('#subject')).toHaveText('Informe trimestral Q2');
  await expect(page.locator('#files span')).toHaveCount(2);
  await expect(page.locator('#reading')).toContainText('Resultados del Q2');
  await expect(page.locator('#reading a, #reading [href]')).toHaveCount(0);
  await expect(page.locator('iframe')).toBeHidden();
  await page.click('#show-format');
  await expect(frame.locator('h1')).toHaveText('Informe');
  await expect(frame.locator('a[href]')).toHaveCount(0);
  await input.setInputFiles(fixture('sample.emlx'));
  await expect(page.locator('#subject')).toHaveText('Correo EML de prueba');
  await expect(page.locator('#reading img')).toHaveAttribute('src', /^data:image\/png;base64,/);
  await page.click('#show-format');
  await expect(frame.locator('img')).toHaveAttribute('src', /^data:image\/png;base64,/);
  await input.setInputFiles(fixture('hostile-script.msg'));
  await expect(page.locator('#reading')).toContainText('Hola');
  await expect(page.locator('#reading script, #reading [onerror], #reading [style]')).toHaveCount(0);
  await page.click('#show-format');
  await expect(frame.locator('p').first()).toContainText('Hola');
  await expect(frame.locator('script, [onerror], [onclick], a[href]')).toHaveCount(0);
  await expect(page.locator('iframe')).toHaveAttribute('sandbox', 'allow-same-origin');
  await page.click('#close');
  await expect(page.locator('#subject')).toBeEmpty();
  await expect(page.locator('#reading')).toBeEmpty();
  expect(await page.locator('iframe').getAttribute('srcdoc')).toBeNull();
  await expect(page.locator('#reader')).toBeHidden();
  expect(requests).toEqual([]);
});

test('Light: el cuerpo se lee aunque el formato o el iframe queden ocultos', async ({page}) => {
  await page.goto(pathToFileURL(join(root, 'dist', 'MsgEater-Light.html')).href);
  await page.setViewportSize({width: 390, height: 760});
  await page.emulateMedia({colorScheme:'dark'});
  const html = '<html><head><style>body{visibility:hidden} li{color:white}</style></head>' +
    '<body><table role="presentation"><tr><td><strong>Instrucciones</strong>' +
    '<ol><li>Leer el informe</li><li>Revisar el detalle</li></ol></td></tr></table></body></html>';
  await page.setInputFiles('#file', {
    name:'template.eml', mimeType:'message/rfc822',
    buffer:Buffer.from('Subject: Test\r\nContent-Type: text/html; charset=utf-8\r\n\r\n' + html)
  });
  await expect(page.locator('#reading li')).toHaveCount(2);
  await expect(page.locator('#reading li').first()).toBeVisible();
  await expect(page.locator('#reading')).toContainText('Revisar el detalle');
  await expect(page.locator('#reading style')).toHaveCount(0);
  await expect(page.locator('#formatted')).toBeHidden();
  await page.click('#show-format');
  await page.click('#show-reading');
  await expect(page.locator('#reading')).toBeVisible();
});

test('Light de escritorio: permisos por correo y confirmación en ambas vistas', async ({ page }) => {
  let network = 0;
  await page.route(/^https?:/, r => { network++; return r.abort(); });
  await page.addInitScript(() => {
    const calls: string[] = [];
    Object.assign(window, { calls, lightDesktop: {
      onFile() {}, cancelImages() {},
      async image(url: string) {
        calls.push('img ' + url);
        return 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==';
      },
      async openExternal(url: string) { calls.push('open ' + url); return true; }
    } });
  });
  const calls = () => page.evaluate(() => Reflect.get(window,'calls'));
  await page.goto(pathToFileURL(join(root, 'dist', 'light-app', 'viewer.html')).href);
  const html = '<p><a href="https://otro.example/login">banco.example</a></p>' +
    '<img src="https://cdn.example/a.png"><img src="https://cdn.example/b.png">' +
    '<img src="http://off.example/c.jpg"><img src="https://cdn.example/a.png">';
  const email = {name:'ejemplo.eml', mimeType:'message/rfc822',
    buffer:Buffer.from('Subject: Test\r\nContent-Type: text/html; charset=utf-8\r\n\r\n' + html)};
  await page.setInputFiles('#file', email);
  await expect(page.locator('#notice')).toBeVisible();
  await page.click('#details');
  await expect(page.locator('#suspects')).toContainText('otro.example/login');
  await page.click('#dismiss');
  await page.click('#reading [data-light-link]', {force:true});
  await expect(page.locator('#leave-dialog')).toBeHidden();
  await page.check('#links-on');
  await page.click('#reading [data-light-link]');
  await expect(page.locator('#link-warning')).toContainText('banco.example');
  await expect(page.locator('#link-host')).toHaveText('otro.example');
  await page.click('#leave-dialog [data-cancel]');
  await page.click('#images');
  await expect(page.locator('#choices input')).toHaveCount(3);
  await expect(page.locator('#download')).toBeDisabled();
  await page.check('#select-all');
  await expect(page.locator('#choices input:checked')).toHaveCount(2);
  await page.uncheck('#select-all');
  await page.locator('#choices input').first().check();
  expect(await calls()).toEqual([]);
  await page.click('#download');
  await expect(page.locator('#reading img[src^="data:image/gif"]')).toHaveCount(2);
  await page.click('#show-format');
  const frame = page.frameLocator('iframe');
  await expect(frame.locator('img[src^="data:image/gif"]')).toHaveCount(2);
  if (await page.isVisible('#format-note')) {
    await page.click('#destinations');
    await page.click('#suspects button');
  } else {
    await frame.locator('[data-light-link]').click();
  }
  await expect(page.locator('#leave-dialog')).toBeVisible();
  expect(await calls()).toEqual(['img https://cdn.example/a.png']);
  await page.click('#visit');
  await page.uncheck('#links-on');
  await frame.locator('[data-light-link]').click({force:true});
  await expect(page.locator('#leave-dialog')).toBeHidden();
  await page.check('#links-on');
  await page.setInputFiles('#file', email);
  await expect(page.locator('#links-on')).not.toBeChecked();
  await expect(page.locator('#reading img[data-light-image]')).toHaveCount(4);
  expect(await calls()).toEqual(['img https://cdn.example/a.png', 'open https://otro.example/login']);
  expect(network).toBe(0);
});
