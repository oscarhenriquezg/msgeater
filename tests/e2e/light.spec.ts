import { test, expect } from '@playwright/test';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = join(import.meta.dirname, '..', '..');
const fixture = (file: string) => join(root, 'tests', 'fixtures', file);

test('Light: HTML local, formatos, aislamiento y cierre', async ({ page }) => {
  const requests: string[] = [];
  page.on('request', r => { if (/^https?:/i.test(r.url())) requests.push(r.url()); });
  await page.goto(pathToFileURL(join(root, 'dist', 'MsgEater-Light.html')).href);
  await expect(page.locator('#associate-welcome')).toBeHidden();
  const input = page.locator('#file');
  const frame = page.frameLocator('iframe');
  await input.setInputFiles(fixture('html-basic.msg'));
  await expect(page.locator('#subject')).toHaveText('Informe trimestral Q2');
  await expect(page.locator('#files span')).toHaveCount(2);
  await expect(page.locator('#reading')).toContainText('Resultados del Q2');
  await expect(page.locator('#reading a, #reading [href]')).toHaveCount(0);
  await expect(page.locator('#show-format')).toHaveAttribute('aria-pressed','true');
  const original = await page.locator('#show-format').boundingBox();
  const reading = await page.locator('#show-reading').boundingBox();
  expect(original!.x + original!.width).toBeLessThanOrEqual(reading!.x);
  await expect(page.locator('iframe')).toBeVisible();
  await expect(page.locator('#reading')).toBeHidden();
  await expect(frame.locator('h1')).toHaveText('Informe');
  await expect(frame.locator('a[href]')).toHaveCount(0);
  await page.click('#show-reading');
  await expect(page.locator('#reading')).toBeVisible();
  await input.setInputFiles(fixture('sample.emlx'));
  await expect(page.locator('#subject')).toHaveText('Correo EML de prueba');
  await expect(page.locator('#reading img')).toHaveAttribute('src', /^data:image\/png;base64,/);
  await expect(page.locator('#show-format')).toHaveAttribute('aria-pressed','true');
  await expect(frame.locator('img')).toHaveAttribute('src', /^data:image\/png;base64,/);
  await input.setInputFiles(fixture('hostile-script.msg'));
  await expect(page.locator('#reading')).toContainText('Hola');
  await expect(page.locator('#reading script, #reading [onerror], #reading [style]')).toHaveCount(0);
  await expect(page.locator('#formatted')).toBeVisible();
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
  await page.click('#show-reading');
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
  await page.click('#show-reading');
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
    await page.click('#suspects button:not(.vt-link)');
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

test('Light: comparar sin navegar y buscar en lectura y formato original', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 660 });
  await page.goto(pathToFileURL(join(root, 'dist', 'MsgEater-Light.html')).href);
  await page.setInputFiles('#file', fixture('phishing-link.msg'));
  await expect(page.locator('#shown-domain')).toHaveText('paypal.com');
  await expect(page.locator('#real-domain')).toHaveText('evil-phish.example');
  expect(await page.locator('#notice').evaluate(el =>
    el.scrollHeight <= el.clientHeight && document.body.scrollWidth <= innerWidth)).toBe(true);
  await page.click('#details');
  await expect(page.locator('#suspects')).toContainText('evil-phish.example');
  await page.keyboard.press('Escape');
  await expect(page.locator('#details')).toBeFocused();
  await expect(page.locator('#links-on')).not.toBeChecked();

  await page.setInputFiles('#file', fixture('html-basic.msg'));
  await expect(page.locator('#subject')).toHaveText('Informe trimestral Q2');
  await expect(page.locator('#notice')).toBeHidden();
  await expect(page.locator('#shown-domain')).toBeEmpty();
  await page.click('#show-reading');
  await page.click('#btn-find');
  await page.fill('#find-input', 'resultados');
  await expect(page.locator('#reading mark.__find-active')).toHaveText('Resultados');
  await page.click('#show-format');
  await expect(page.locator('#findbar')).toBeHidden();
  await expect(page.locator('#reading mark')).toHaveCount(0);
  const body = page.frameLocator('#formatted').locator('body');
  await expect(body).toContainText('Resultados');
  await body.press('Control+f');
  await page.fill('#find-input', 'resultados');
  await expect(body.locator('mark.__find-active')).toHaveText('Resultados');
  await page.keyboard.press('Escape');
  await expect(page.locator('#btn-find')).toBeFocused();
});

test('Light: consulta manual de huellas y redirecciones de confianza persistentes', async ({ page }) => {
  const requests: string[] = [];
  page.on('request', r => { if (/^https?:/.test(r.url())) requests.push(r.url()); });
  await page.addInitScript(() => {
    window.open = url => { Reflect.set(window,'lastOpened',url); return null; };
  });
  await page.goto(pathToFileURL(join(root, 'dist', 'MsgEater-Light.html')).href);
  await page.setInputFiles('#file',fixture('html-basic.msg'));
  await page.click('#vt-open');
  await page.locator('#vt-items button').first().click();
  const hash = await page.inputValue('#vt-value');
  expect(hash).toMatch(/^[0-9a-f]{64}$/);
  expect(await page.evaluate(() => Reflect.get(window,'lastOpened'))).toBeUndefined();
  await page.click('#vt-go');
  expect(await page.evaluate(() => Reflect.get(window,'lastOpened'))).toBe('https://www.virustotal.com/gui/file/' + hash + '/detection');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  const email = { name:'redirect.eml', mimeType:'message/rfc822',
    buffer:Buffer.from('Subject: Redirect\r\nContent-Type: text/html\r\n\r\n<a href="https://nam01.safelinks.protection.outlook.com/?url=https%3A%2F%2Fbanco.example%2Fa&amp;data=private">banco.example</a>') };
  await page.setInputFiles('#file',email);
  await page.click('#offer-rule');
  await page.click('#outlook-rule');
  await page.click('#rule-save');
  await expect(page.locator('#notice')).toBeHidden();
  await page.reload();
  await page.setInputFiles('#file',email);
  await expect(page.locator('#reading [data-redirect-ok]')).toHaveAttribute('title',/banco.example\/a/);
  await expect(page.locator('#links-on')).not.toBeChecked();
  await page.click('#vt-open');
  await page.click('#vt-items button');
  await expect(page.locator('#vt-value')).toHaveValue('https://banco.example/a');
  await page.click('#vt-go');
  expect(await page.evaluate(() => Reflect.get(window,'lastOpened'))).toBe('https://www.virustotal.com/gui/home/url');
  expect(requests).toEqual([]);
});

test('Light: destaca solo el dominio registrable dentro de la dirección completa', async ({page}) => {
  await page.goto(pathToFileURL(join(root,'dist','MsgEater-Light.html')).href);
  const cases = [
    ['https://track.atlassian.com/tracking/' + 'a'.repeat(500), 'atlassian.com'],
    ['https://atlassian.com.otro.example:8443/atlassian.com?next=atlassian.com', 'otro.example'],
    ['https://sub.oficina.co.uk/acceso', 'oficina.co.uk'],
    ['https://a.cuenta.github.io/informe', 'cuenta.github.io'],
    ['https://127.0.0.1:8080/ejemplo.com', '127.0.0.1'],
    ['https://[::1]/ejemplo.com', '[::1]']
  ] as const;
  const html = cases.map(([url]) => '<p><a href="' + url + '">Detalle</a></p>').join('');
  await page.setInputFiles('#file',{name:'urls.eml',mimeType:'message/rfc822',
    buffer:Buffer.from('Subject: Test\r\nContent-Type: text/html\r\n\r\n'+html)});
  await page.check('#links-on');
  for (const [i,[url,domain]] of cases.entries()) {
    await page.frameLocator('#formatted').locator('[data-light-link]').nth(i).click();
    await expect(page.locator('#link-host strong')).toHaveText(domain);
    await expect(page.locator('#link-address strong')).toHaveText(domain);
    await expect(page.locator('#link-address strong')).toHaveCSS('text-decoration-line','underline');
    await expect(page.locator('#link-address')).toHaveText(url);
    await page.keyboard.press('Escape');
  }
});
