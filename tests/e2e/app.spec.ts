import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { _electron as electron, expect, test, type ElectronApplication, type Page } from '@playwright/test';

/**
 * E2E sobre la app construida (out/) con el corpus de fixtures.
 * Requiere `npm run build && npm run fixtures` previos.
 */

const ROOT = join(import.meta.dirname, '..', '..');
const FIXTURES = join(ROOT, 'tests', 'fixtures');
/**
 * Binario REAL de Electron para invocar el modo consola.
 *
 * A propósito no se usa `node_modules/.bin/electron`: ese envoltorio hace
 * `process.exit(1)` cuando el proceso muere por una señal, el mismo código que
 * el analizador usa para «se detectaron señales». Con él, una caída se
 * confunde con un análisis correcto.
 */
const electronPath = createRequire(import.meta.url)('electron') as string;

let app: ElectronApplication;
let page: Page;
let userData: string;

async function launchWithEnv(extraEnv: Record<string, string>, ...args: string[]): Promise<void> {
  // userData aislado: no colisiona con una instancia del usuario en marcha.
  userData = mkdtempSync(join(tmpdir(), 'msgeater-userdata-'));
  app = await electron.launch({
    args: ['.', ...args],
    cwd: ROOT,
    env: { ...process.env, MSGEATER_USER_DATA: userData, ...extraEnv }
  });
  page = await app.firstWindow();
}

async function launch(...args: string[]): Promise<void> {
  // El ofrecimiento de asociación al inicio se omite salvo en su propio test.
  await launchWithEnv({ MSGEATER_NO_ASSOC_PROMPT: '1' }, ...args);
}

test.afterEach(async () => {
  await app?.close();
  if (userData) rmSync(userData, { recursive: true, force: true });
});

/** Sustituye los diálogos nativos para que devuelvan una ruta fija. */
async function stubSaveDialog(filePath: string): Promise<void> {
  await app.evaluate(({ dialog }, path) => {
    dialog.showSaveDialog = async () => ({ canceled: false, filePath: path });
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [path] });
  }, filePath);
}

test('arranque sin archivo muestra el estado de bienvenida (FR-04)', async () => {
  await launch();
  await expect(page.locator('#drop-zone')).toBeVisible();
  await expect(page.locator('#btn-welcome-open')).toBeVisible();
});

test('apertura por argv renderiza metadatos, cuerpo y adjuntos (FR-02a, FR-06)', async () => {
  await launch(join(FIXTURES, 'html-basic.msg'));
  await expect(page.locator('#subject')).toHaveText('Informe trimestral Q2');
  await expect(page.locator('#meta-table')).toContainText('ana.perez@example.com');
  await expect(page.locator('#meta-table')).toContainText('oscar@example.com');
  await expect(page.locator('.chip')).toHaveCount(2);

  const frame = page.frameLocator('#body-frame');
  await expect(frame.locator('h1')).toHaveText('Informe');
});

test('correo hostil: sin ejecución de scripts en el iframe (criterio 2, FR-08)', async () => {
  await launch(join(FIXTURES, 'hostile-script.msg'));
  await expect(page.locator('#subject')).toHaveText('XSS attempt');

  // El contenido visible sí se muestra (degradación con gracia). Se espera
  // primero a que el iframe termine de navegar (srcdoc pasa por about:blank
  // antes del contenido real); si no, `page.frame()` puede devolver un
  // handle que Chromium invalida un instante después ("Execution context
  // was destroyed") y el test sale flaky.
  await expect(page.frameLocator('#body-frame').locator('p')).toContainText('Hola');

  const frame = page.frame({ url: /about:srcdoc/ }) ?? page.mainFrame().childFrames()[0];
  expect(frame).toBeTruthy();
  const pwned = await frame!.evaluate(() => (window as { PWNED?: boolean }).PWNED);
  expect(pwned).toBeUndefined();
});

test('imagen inline cid: renderizada como data: URI (FR-09)', async () => {
  await launch(join(FIXTURES, 'inline-image.msg'));
  const img = page.frameLocator('#body-frame').locator('img');
  await expect(img).toHaveAttribute('src', /^data:image\/png;base64/);
});

test('archivo corrupto muestra error descriptivo y la app sigue operativa (FR-05)', async () => {
  await launch(join(FIXTURES, 'random-bytes.msg'));
  await expect(page.locator('#error-state')).toBeVisible();
  await expect(page.locator('#error-message')).toContainText('CFBF');
  await expect(page.locator('#btn-error-open')).toBeEnabled();
});

test('una apertura fallida descarta el correo previo, incluso en el menú y tras recargar', async () => {
  await launch(join(FIXTURES, 'html-basic.msg'));
  await expect(page.locator('#subject')).toHaveText('Informe trimestral Q2');
  const invalid = join(userData, 'invalid.msg');
  writeFileSync(invalid, readFileSync(join(FIXTURES, 'random-bytes.msg')));
  await stubSaveDialog(invalid);
  await page.click('#btn-open');
  await expect(page.locator('#error-state')).toBeVisible();
  await expect(page.locator('#btn-export')).toBeDisabled();
  await expect(page.locator('#body-frame')).not.toHaveAttribute('srcdoc', /Informe/);
  expect(await app.evaluate(({ Menu }) => {
    const menu = Menu.getApplicationMenu();
    return ['save-as', 'export-json', 'print', 'view-source'].map(id => menu?.getMenuItemById(id)?.enabled);
  })).toEqual([false, false, false, false]);
  expect(await page.evaluate(() => window.msgEater.getCurrentDocument())).toBeNull();
  expect(await page.evaluate(() => window.msgEater.exportDocument({ format: 'json' })))
    .toMatchObject({ ok: false, reason: 'error' });
  await page.reload();
  await expect(page.locator('#empty-state')).toBeVisible();
});

test('mensaje cifrado S/MIME informa sin crash (FR-05, §1.2)', async () => {
  await launch(join(FIXTURES, 'smime-encrypted.msg'));
  await expect(page.locator('#error-state')).toBeVisible();
  await expect(page.locator('#error-message')).toContainText(/cifrado|encrypted/i);
});

test.describe('exportaciones (FR-11/12/13, criterio 4)', () => {
  let dir: string;
  test.beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'msgeater-e2e-'));
  });
  test.afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  test('exportar PDF produce un PDF válido', async () => {
    await launch(join(FIXTURES, 'html-basic.msg'));
    const out = join(dir, 'mensaje.pdf');
    await stubSaveDialog(out);
    await page.locator('#btn-export').click();
    await page.locator('#export-opt-pdf').click();
    await expect(page.locator('.toast')).toContainText('PDF');
    expect(readFileSync(out).subarray(0, 5).toString()).toBe('%PDF-');
  });

  test('exportar ZIP empaqueta el correo con sus adjuntos', async () => {
    await launch(join(FIXTURES, 'html-basic.msg'));
    await expect(page.locator('#subject')).toHaveText('Informe trimestral Q2');
    const out = join(dir, 'caso.zip');
    await stubSaveDialog(out);
    await app.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()[0]?.webContents.send('menu-action', {
        type: 'export',
        format: 'zip'
      })
    );
    await expect(page.locator('.toast')).toContainText('ZIP', { timeout: 15000 });
    const raw = readFileSync(out);
    expect(raw.subarray(0, 2).toString()).toBe('PK');
    expect(raw.toString('latin1')).toContain('attachments/informe.pdf');
  });

  test('exportar EML produce MIME con cabeceras estándar', async () => {
    await launch(join(FIXTURES, 'html-basic.msg'));
    const out = join(dir, 'mensaje.eml');
    await stubSaveDialog(out);
    await page.locator('#btn-export').click();
    await page.locator('#export-opt-eml').click();
    await expect(page.locator('.toast')).toContainText('EML');
    const eml = readFileSync(out, 'utf-8');
    expect(eml).toContain('From: ');
    expect(eml).toContain('Subject: ');
    expect(eml).toContain('MIME-Version: 1.0');
  });

  test('EMLX exporta el correo exacto en EML y conserva el original en Guardar como', async () => {
    await launch(join(FIXTURES, 'sample.emlx'));
    await expect(page.locator('#subject')).toHaveText('Correo EML de prueba');
    const eml = join(dir, 'correo.eml');
    await stubSaveDialog(eml);
    await page.click('#btn-export');
    await page.click('#export-opt-eml');
    await expect(page.locator('.toast').first()).toContainText('EML');
    expect(readFileSync(eml)).toEqual(readFileSync(join(FIXTURES, 'sample.eml')));
    const original = join(dir, 'correo.emlx');
    await stubSaveDialog(original);
    expect(await page.evaluate(() => window.msgEater.saveAs())).toMatchObject({ ok: true });
    expect(readFileSync(original)).toEqual(readFileSync(join(FIXTURES, 'sample.emlx')));
  });

  test('la ruta local del JSON es opcional y se restablece al cambiar de correo', async () => {
    const input = join(FIXTURES, 'html-basic.msg');
    await launch(input);
    await expect(page.locator('#subject')).toHaveText('Informe trimestral Q2');
    const json = join(dir, 'simple.json');
    await stubSaveDialog(json);
    await page.click('#btn-export');
    const optIn = page.locator('#export-include-path');
    await expect(optIn).not.toBeChecked();
    await page.click('#export-opt-json');
    await expect(page.locator('.toast').first()).toContainText('JSON');
    expect(JSON.parse(readFileSync(json, 'utf8'))).not.toHaveProperty('sourcePath');
    const withPath = join(dir, 'ruta.json');
    await stubSaveDialog(withPath);
    await page.click('#btn-export');
    await optIn.check();
    await page.click('#export-opt-json');
    await expect.poll(() => {
      try { return JSON.parse(readFileSync(withPath, 'utf8')).sourcePath; }
      catch { return null; }
    }).toBe(input);
    await stubSaveDialog(join(FIXTURES, 'sample.eml'));
    await page.click('#btn-open');
    await expect(page.locator('#subject')).toHaveText('Correo EML de prueba');
    await page.click('#btn-export');
    await expect(optIn).not.toBeChecked();
  });

  test('Guardar todos preserva el contenido que ya existe en la carpeta', async () => {
    await launch(join(FIXTURES, 'html-basic.msg'));
    writeFileSync(join(dir, 'datos.csv'), 'archivo anterior');
    await stubSaveDialog(dir);
    await page.getByRole('button', { name: /Guardar todos|Save all/i }).click();
    await expect(page.locator('.toast')).toBeVisible();
    expect(readFileSync(join(dir, 'datos.csv'), 'utf8')).toBe('archivo anterior');
    expect(readFileSync(join(dir, 'datos (2).csv'), 'utf8')).toBe('a;b;c\n1;2;3\n');
  });

  test('exportar PNG produce una imagen PNG', async () => {
    await launch(join(FIXTURES, 'html-basic.msg'));
    const out = join(dir, 'mensaje.png');
    await stubSaveDialog(out);
    // El menú Exportar → PNG abre un diálogo (archivo/portapapeles): se elige "archivo".
    await page.locator('#btn-export').click();
    await page.locator('#export-opt-png').click();
    await page.locator('#btn-png-target-file').click();
    await expect(page.locator('.toast')).toContainText('PNG', { timeout: 20_000 });
    const sig = readFileSync(out).subarray(0, 8);
    expect([...sig]).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  });

  test('guardar adjunto conserva integridad binaria (criterio 3)', async () => {
    await launch(join(FIXTURES, 'html-basic.msg'));
    const out = join(dir, 'datos.csv');
    await stubSaveDialog(out);
    await page.locator('.chip', { hasText: 'datos.csv' }).locator('button').last().click();
    await expect(page.locator('.toast')).toBeVisible();
    expect(readFileSync(out, 'utf-8')).toBe('a;b;c\n1;2;3\n');
  });

  test('exportar Markdown produce cabecera y cuerpo en sintaxis MD', async () => {
    await launch(join(FIXTURES, 'html-basic.msg'));
    const out = join(dir, 'mensaje.md');
    await stubSaveDialog(out);
    await page.locator('#btn-export').click();
    await page.locator('#export-opt-md').click();
    await expect(page.locator('.toast')).toContainText('MD');
    const md = readFileSync(out, 'utf-8');
    expect(md).toContain('# Informe trimestral Q2');
    expect(md).toContain('[Ver detalle](https://intranet.example.com/q2)');
  });

  test('Guardar como ofrece los formatos de exportación (Markdown)', async () => {
    await launch(join(FIXTURES, 'html-basic.msg'));
    const out = join(dir, 'guardado.md');
    await stubSaveDialog(out);
    await expect(page.locator('#subject')).toHaveText('Informe trimestral Q2');
    await page.click('#more');
    await page.locator('#btn-save-as').click();
    await expect(page.locator('.toast')).toBeVisible();
    // El formato se decide por la extensión elegida → congruente con Exportar.
    expect(readFileSync(out, 'utf-8')).toContain('# Informe trimestral Q2');
  });
});

test('Ver→Recargar conserva el documento (pull get-current-document)', async () => {
  await launch(join(FIXTURES, 'html-basic.msg'));
  await expect(page.locator('#subject')).toHaveText('Informe trimestral Q2');
  await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0]?.webContents.reload()
  );
  await expect(page.locator('#subject')).toHaveText('Informe trimestral Q2', { timeout: 10000 });
  await expect(page.locator('#empty-state')).toBeHidden();
});

test('abre archivos .eml (RFC 5322)', async () => {
  await launch(join(FIXTURES, 'sample.eml'));
  await expect(page.locator('#subject')).toHaveText('Correo EML de prueba');
  await expect(page.frameLocator('#body-frame').locator('h1')).toHaveText('EML');
  await expect(page.locator('.chip', { hasText: 'datos.csv' })).toBeVisible();
});

test('búsqueda en el mensaje (Ctrl+F) con contador', async () => {
  await launch(join(FIXTURES, 'html-basic.msg'));
  await expect(page.locator('#subject')).toHaveText('Informe trimestral Q2');
  await page.keyboard.press('Control+f');
  await expect(page.locator('#findbar')).toBeVisible();
  await page.locator('#find-input').fill('Informe');
  await expect(page.locator('#find-count')).toContainText(/\d+ (de|of) \d+/, { timeout: 5000 });
  await page.keyboard.press('Escape');
  await expect(page.locator('#findbar')).toBeHidden();
});

test('clic en enlace: advertencia (diálogo propio) antes de salir del visor', async () => {
  await launch(join(FIXTURES, 'html-basic.msg'));
  await expect(page.locator('#subject')).toHaveText('Informe trimestral Q2');
  await app.evaluate(({ shell }) => {
    (globalThis as { __opened?: string }).__opened = '';
    shell.openExternal = (async (url: string) => {
      (globalThis as { __opened?: string }).__opened = url;
    }) as never;
  });
  await page.frameLocator('#body-frame').locator('a', { hasText: 'Ver detalle' }).click();
  // El diálogo propio muestra la URL en una caja (no se abre nada todavía).
  await expect(page.locator('#leave-dialog')).toBeVisible();
  await expect(page.locator('#leave-url')).toHaveText('https://intranet.example.com/q2');
  await expect(page.locator('#leave-url strong')).toHaveText('example.com');
  await expect(page.locator('#link-host strong')).toHaveText('example.com');
  expect(await app.evaluate(() => (globalThis as { __opened?: string }).__opened)).toBe('');
  // Confirmar abre el enlace en el navegador.
  await page.locator('#btn-leave-open').click();
  await expect
    .poll(() => app.evaluate(() => (globalThis as { __opened?: string }).__opened))
    .toBe('https://intranet.example.com/q2');
});

test('el menú Exportar se cierra al hacer clic en el cuerpo del mensaje', async () => {
  await launch(join(FIXTURES, 'html-basic.msg'));
  await expect(page.locator('#subject')).toHaveText('Informe trimestral Q2');
  await page.locator('#btn-export').click();
  await expect(page.locator('#export-menu')).toBeVisible();
  // Interacción dentro del iframe del cuerpo: el menú debe ocultarse.
  await page.frameLocator('#body-frame').locator('body').dispatchEvent('mousedown');
  await expect(page.locator('#export-menu')).toBeHidden();
});

test('búsqueda propia desplaza hasta la coincidencia activa', async () => {
  await launch(join(FIXTURES, 'html-basic.msg'));
  await expect(page.locator('#subject')).toHaveText('Informe trimestral Q2');
  // El asunto se pinta antes de que el marco termine de cargar el mensaje.
  await expect(page.frameLocator('#body-frame').locator('body')).toContainText('detalle');
  await page.locator('#btn-find').focus();
  await page.keyboard.press('Control+f');
  await page.locator('#find-input').fill('detalle');
  await expect(page.locator('#find-count')).toContainText(/1 (de|of) 1/);
  // La coincidencia queda marcada como activa dentro del iframe.
  await expect(
    page.frameLocator('#body-frame').locator('mark.__find-active')
  ).toHaveText('detalle');
});

test('zoom y modo oscuro afectan solo al cuerpo; copiar vuelca su texto', async () => {
  await launch(join(FIXTURES, 'html-basic.msg'));
  await expect(page.locator('#subject')).toHaveText('Informe trimestral Q2');
  const body = page.frameLocator('#body-frame').locator('body');

  // Zoom: acercar/alejar cambian el zoom del cuerpo, no el de la ventana.
  await page.click('#more');
  await page.locator('#btn-zoom-in').click();
  await page.click('#more');
  await page.locator('#btn-zoom-in').click();
  await expect(body).toHaveCSS('zoom', '1.2');
  await expect.poll(() => app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0]?.webContents.getZoomLevel()
  )).toBe(0);

  // Modo oscuro (accesibilidad): clase __dark y estado aria-pressed.
  await page.click('#more');
  await page.locator('#btn-dark-body').click();
  await expect(body).toHaveClass(/__dark/);
  // Fondo oscuro y texto claro forzados (legibilidad WCAG 1.4.3), incluso para
  // texto con color inline propio.
  await expect(body).toHaveCSS('background-color', 'rgb(28, 28, 30)');
  await expect(body).toHaveCSS('color', 'rgb(230, 230, 230)');
  const para = page.frameLocator('#body-frame').locator('p').first();
  await expect(para).toHaveCSS('color', 'rgb(230, 230, 230)');
  await expect(page.locator('#btn-dark-body')).toHaveAttribute('aria-pressed', 'true');

  // Copiar sin selección: vuelca todo el cuerpo conservando el formato (HTML).
  await page.click('#more');
  await page.locator('#btn-copy').click();
  expect(await app.evaluate(({ clipboard }) => clipboard.readText())).toContain('Informe');
  expect(await app.evaluate(({ clipboard }) => clipboard.readHTML())).toMatch(/<(b|h1|p)\b/i);

  // Copiar con selección: solo lo seleccionado, también con su formato.
  await page.evaluate(() => {
    const frame = document.querySelector('iframe') as HTMLIFrameElement;
    const doc = frame.contentDocument!;
    const b = doc.querySelector('b')!; // <b>Q2</b>
    const range = doc.createRange();
    range.selectNode(b);
    const sel = frame.contentWindow!.getSelection()!;
    sel.removeAllRanges();
    sel.addRange(range);
  });
  await page.click('#more');
  await page.locator('#btn-copy').click();
  expect((await app.evaluate(({ clipboard }) => clipboard.readText())).trim()).toBe('Q2');
  expect(await app.evaluate(({ clipboard }) => clipboard.readHTML())).toMatch(/<b\b/i);
});

test('copiar: asunto y direcciones copiables con aviso inmediato', async () => {
  await launch(join(FIXTURES, 'html-basic.msg'));
  const subject = page.locator('#subject');
  await expect(subject).toHaveText('Informe trimestral Q2');
  // El asunto es "Clic para copiar": clase copyable + tooltip data-tip inmediato.
  await expect(subject).toHaveClass(/copyable/);
  await expect(subject).toHaveAttribute('data-tip', /copiar|copy/i);
  await subject.click();
  expect(await app.evaluate(({ clipboard }) => clipboard.readText())).toBe('Informe trimestral Q2');
  // Dirección: clase copyable + tooltip data-tip inmediato; clic copia el email.
  const from = page.locator('#meta-table .email-copy').first();
  await expect(from).toHaveClass(/copyable/);
  await expect(from).toHaveAttribute('data-tip', /copiar|copy/i);
  await from.click();
  expect(await app.evaluate(({ clipboard }) => clipboard.readText())).toBe('ana.perez@example.com');
});

test('la fecha de envío es copiable con aviso inmediato', async () => {
  await launch(join(FIXTURES, 'sample.eml'));
  await expect(page.locator('#subject')).toHaveText('Correo EML de prueba');
  const sent = page.locator('#meta-table tr', { hasText: /Enviado|Sent/ }).locator('.copyable');
  await expect(sent).toHaveAttribute('data-tip', /copiar|copy/i);
  await sent.click();
  expect(await app.evaluate(({ clipboard }) => clipboard.readText())).toMatch(/2024/);
});

test('toggle de enlaces engañosos con diálogo tipo Unlink', async () => {
  await launch(join(FIXTURES, 'phishing-link.msg'));
  const body = page.frameLocator('#body-frame');
  // Desactivado por defecto: sin resaltado.
  await expect(body.locator('a#bad')).not.toHaveClass(/__link-mismatch/);
  await expect(page.locator('#btn-link-warn')).toHaveAttribute('aria-pressed', 'false');
  // Activar: botón → diálogo de confirmación → confirmar.
  await page.click('#more');
  await page.locator('#btn-link-warn').click();
  await expect(page.locator('#linkwarn-dialog')).toBeVisible();
  await page.locator('#btn-linkwarn-confirm').click();
  await expect(body.locator('a#bad')).toHaveClass(/__link-mismatch/);
  await expect(page.locator('#btn-link-warn')).toHaveAttribute('aria-pressed', 'true');
  // Desactivar de la misma forma.
  await page.click('#more');
  await page.locator('#btn-link-warn').click();
  await page.locator('#btn-linkwarn-confirm').click();
  await expect(body.locator('a#bad')).not.toHaveClass(/__link-mismatch/);
  await expect(page.locator('#btn-link-warn')).toHaveAttribute('aria-pressed', 'false');
});

test('Acerca de: diálogo in-app con la versión', async () => {
  await launch(join(FIXTURES, 'html-basic.msg'));
  await page.click('#more');
  await page.locator('#btn-about').click();
  await expect(page.locator('#about-dialog')).toBeVisible();
  await expect(page.locator('#about-version')).toHaveText(/^v\d/);
  await page.locator('#btn-about-close').click();
  await expect(page.locator('#about-dialog')).toBeHidden();
});

test('Asociar tipos muestra las opciones de la plataforma sin cambiar el sistema', async () => {
  await launch(join(FIXTURES, 'html-basic.msg'));
  await expect(page.locator('#subject')).toHaveText('Informe trimestral Q2');
  await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0]?.webContents.send('menu-action', { type: 'associate' })
  );
  await expect(page.locator('#associate-dialog')).toBeVisible();
  await expect(page.locator('#associate-types input:visible')).toHaveCount(3);
  if (process.platform === 'darwin') {
    // Electron sin empaquetar no puede convertirse en el visor de los correos.
    await expect(page.locator('#associate-intro')).toContainText('Finder');
    await expect(page.locator('#btn-associate-confirm')).toBeHidden();
  }
  await page.locator('#btn-associate-cancel').click();
  await page.click('#more');
  await page.click('#btn-associate');
  await expect(page.locator('#associate-title')).toContainText('MsgEater Full');
  await page.keyboard.press('Escape');
  await expect(page.locator('#associate-dialog')).toBeHidden();
});

test('Nuevo: vuelve al estado inicial sin mensaje', async () => {
  await launch(join(FIXTURES, 'html-basic.msg'));
  await expect(page.locator('#subject')).toHaveText('Informe trimestral Q2');
  await page.click('#more');
  await page.locator('#btn-new').click();
  await expect(page.locator('#empty-state')).toBeVisible();
  await expect(page.locator('#header')).toBeHidden();
  // Los botones que requieren documento quedan deshabilitados.
  await expect(page.locator('#btn-save-as')).toBeDisabled();
  await expect(page.locator('#btn-export')).toBeDisabled();
});

test('vista de código fuente: resaltado y búsqueda propios', async () => {
  await launch(join(FIXTURES, 'sample.eml'));
  await expect(page.locator('#subject')).toHaveText('Correo EML de prueba');
  const winPromise = app.waitForEvent('window', { timeout: 15000 });
  await page.click('#more');
  await page.locator('#btn-source').click();
  const src = await winPromise;
  // Cabeceras del .eml visibles y con resaltado de clave.
  await expect(src.locator('#hdr .hk').first()).toBeVisible();
  await expect(src.locator('#hdr')).toContainText('MIME-Version');
  // Análisis de ruta: 2 saltos con demora calculada y chips de autenticación.
  await expect(src.locator('table tbody tr')).toHaveCount(2);
  await expect(src.locator('table tbody tr').nth(1).locator('td').last()).toHaveText('+40 s');
  await expect(src.locator('.chip.ok').first()).toContainText('SPF=pass');
  // Búsqueda interna con contador y marca activa.
  await src.locator('#q').fill('boundary');
  await expect(src.locator('#count')).toContainText('1/');
  await expect(src.locator('mark.act').first()).toBeVisible();
});

test('menú Ver → código fuente abre la ventana de source', async () => {
  await launch(join(FIXTURES, 'sample.eml'));
  await expect(page.locator('#subject')).toHaveText('Correo EML de prueba');
  const winPromise = app.waitForEvent('window', { timeout: 15000 });
  // La opción de menú envía la acción 'source' al renderer (igual que el menú real).
  await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0]?.webContents.send('menu-action', { type: 'source' })
  );
  const src = await winPromise;
  await expect(src.locator('#hdr')).toContainText('MIME-Version');
});

test('resalta enlaces cuyo texto aparenta otro dominio (anti-phishing)', async () => {
  await launch(join(FIXTURES, 'phishing-link.msg'));
  await expect(page.locator('#subject')).toHaveText('Verifica tu cuenta');
  await expect(page.locator('#forensics')).toBeVisible();
  await page.click('#btn-forensics');
  await expect(page.locator('#forensics-list')).toContainText('paypal.com → evil-phish.example');
  await page.click('#btn-forensics-close');
  const body = page.frameLocator('#body-frame');
  // El resaltado está desactivado por defecto: activarlo primero.
  await page.click('#more');
  await page.locator('#btn-link-warn').click();
  await page.locator('#btn-linkwarn-confirm').click();
  // El texto dice paypal.com pero el href va a evil-phish.example → marcado.
  await expect(body.locator('a#bad')).toHaveClass(/__link-mismatch/);
  await expect(body.locator('a#bad')).toHaveAttribute('title', /paypal\.com.*evil-phish\.example/);
  // Enlace honesto (texto y host coinciden) y enlace sin dominio en el texto: sin marca.
  await expect(body.locator('a#ok')).not.toHaveClass(/__link-mismatch/);
  await expect(body.locator('a#plain')).not.toHaveClass(/__link-mismatch/);
});

test('arrastrar un adjunto fuera inicia el drag nativo con el archivo extraído', async () => {
  await launch(join(FIXTURES, 'html-basic.msg'));
  await expect(page.locator('#subject')).toHaveText('Informe trimestral Q2');
  // Intercepta startDrag para capturar la ruta temporal del adjunto extraído.
  await app.evaluate(({ BrowserWindow }) => {
    const wc = BrowserWindow.getAllWindows()[0]!.webContents;
    (globalThis as { __dragFile?: string }).__dragFile = '';
    wc.startDrag = ((item: { file: string }) => {
      (globalThis as { __dragFile?: string }).__dragFile = item.file;
    }) as never;
  });
  const chip = page.locator('.chip', { hasText: 'datos.csv' });
  await chip.dispatchEvent('dragstart');
  await expect
    .poll(() => app.evaluate(() => (globalThis as { __dragFile?: string }).__dragFile), { timeout: 5000 })
    .not.toBe('');
  const file = await app.evaluate(() => (globalThis as { __dragFile?: string }).__dragFile);
  expect(file).toMatch(/datos\.csv$/);
  expect(readFileSync(file!, 'utf-8')).toBe('a;b;c\n1;2;3\n');
});

test('sin tráfico de red saliente durante apertura (NFR-03)', async () => {
  await launch(join(FIXTURES, 'hostile-script.msg'));
  await expect(page.locator('#subject')).toHaveText('XSS attempt');
  // La petición del tracker debe haberse cancelado en capa de sesión:
  // ninguna imagen del documento apunta a un host remoto.
  const remoteImgs = await page
    .frameLocator('#body-frame')
    .locator('img')
    .evaluateAll((imgs) => imgs.map((i) => (i as HTMLImageElement).src).filter((s) => /^https?:/.test(s)));
  expect(remoteImgs).toEqual([]);
});

test('imagen remota bloqueada: clic ofrece cargarla con aviso de rastreo', async () => {
  await launch(join(FIXTURES, 'hostile-script.msg'));
  await expect(page.locator('#subject')).toHaveText('XSS attempt');
  const body = page.frameLocator('#body-frame');
  const blocked = body.locator('img[data-blocked-src]').first();
  await expect(blocked).toHaveCount(1);
  // Clic en el placeholder: aparece el aviso con la URL y la advertencia.
  await blocked.click();
  await expect(page.locator('#remote-img-dialog')).toBeVisible();
  await expect(page.locator('#remote-img-url')).toHaveValue(/^https?:/);
  await expect(page.locator('#remote-img-warn')).not.toBeEmpty();
  // Cancelar: nada se descarga, la imagen sigue bloqueada.
  await page.locator('#btn-remote-img-cancel').click();
  await expect(page.locator('#remote-img-dialog')).toBeHidden();
  await expect(blocked).toHaveCount(1);
});

test('al inicio ofrece asociar los tipos de correo si no están asociados', async () => {
  await launchWithEnv({ MSGEATER_FORCE_ASSOC_PROMPT: '1' });
  // El ofrecimiento aparece tras la carga inicial.
  await expect(page.locator('#assoc-offer-dialog')).toBeVisible();
  await expect(page.locator('#btn-assoc-offer-yes')).toBeVisible();
  // "Ahora no" lo cierra sin asociar nada.
  await page.locator('#btn-assoc-offer-no').click();
  await expect(page.locator('#assoc-offer-dialog')).toBeHidden();
});

test('asociar desde el ofrecimiento registra los tres tipos de correo', async () => {
  await launchWithEnv({ MSGEATER_FORCE_ASSOC_PROMPT: '1' });
  // Captura las extensiones que el renderer pide asociar.
  await app.evaluate(({ ipcMain }) => {
    (globalThis as { __assoc?: string[] }).__assoc = [];
    ipcMain.removeHandler('associate-types');
    ipcMain.handle('associate-types', (_e, exts: string[]) => {
      (globalThis as { __assoc?: string[] }).__assoc = exts;
      return { platform:'linux', available:true, associated:exts };
    });
  });
  await expect(page.locator('#assoc-offer-dialog')).toBeVisible();
  await page.locator('#btn-assoc-offer-yes').click();
  await expect(page.locator('#assoc-offer-dialog')).toBeHidden();
  await expect
    .poll(() => app.evaluate(() => (globalThis as { __assoc?: string[] }).__assoc))
    .toEqual(['msg', 'eml', 'emlx']);
});

test('triaje: el aviso de señales aparece solo en el correo sospechoso', async () => {
  await launch(join(FIXTURES, 'spoofed.eml'));
  await expect(page.locator('#forensics')).toBeVisible();
  await page.click('#btn-forensics');
  await expect(page.locator('#forensics-dialog')).toBeVisible();
  // Al menos las señales de autenticación, suplantación y enlaces.
  expect(await page.locator('#forensics-list li').count()).toBeGreaterThanOrEqual(4);

  // Los indicadores se cargan bajo demanda al abrir el diálogo; vienen en una
  // sección plegada, así que se despliega como haría el usuario.
  await page.click('#forensics-iocs-title');
  await expect(page.locator('.ioc-group').first()).toBeVisible();
  await expect(page.locator('#forensics-iocs')).toContainText('bit.ly');

  // Ruta de entrega: los tres saltos de la cadena Received, en orden
  // cronológico y con la IP del origen declarado.
  await page.click('#forensics-route-title');
  await expect(page.locator('.route-hop')).toHaveCount(3);
  const first = page.locator('.route-hop').first();
  await expect(first).toContainText('evil.example');
  await expect(first.locator('.route-ip')).toHaveText('203.0.113.45');
  await expect(page.locator('.route-hop').last()).toContainText('buzon.empresa.example');

  // El aviso de que los primeros saltos los puede escribir quien envía es
  // parte de la información, no un adorno: sin él la ruta se lee como un
  // origen comprobado.
  await expect(page.locator('#forensics-route-hint')).toContainText(/comprobar|verify/i);
});

test('triaje: sin cadena Received la sección de ruta no se muestra vacía', async () => {
  await launch(join(FIXTURES, 'html-basic.msg'));
  await page.click('#more');
  await page.click('#btn-analysis');
  await expect(page.locator('#forensics-dialog')).toBeVisible();
  await expect(page.locator('#forensics-hashes-box')).toBeVisible();
  await expect(page.locator('#forensics-route-box')).toBeHidden();
});

test('triaje: no se muestra nada en un correo sin señales (NFR: no dar falso "seguro")', async () => {
  await launch(join(FIXTURES, 'legit-bounce.eml'));
  await expect(page.locator('#header')).toBeVisible();
  await expect(page.locator('#forensics')).toBeHidden();
});

test('triaje: el panel es accesible desde la barra aunque no haya señales', async () => {
  await launch(join(FIXTURES, 'html-basic.msg'));
  // Sin señales no hay alerta, pero el botón de análisis debe estar disponible:
  // los indicadores y los hashes sirven igual en un correo normal.
  await expect(page.locator('#forensics')).toBeHidden();
  await page.click('#more');
  await page.click('#btn-analysis');
  await expect(page.locator('#forensics-dialog')).toBeVisible();

  // El texto no debe declarar el correo seguro, solo que no se detectó nada.
  await expect(page.locator('#forensics-list')).toContainText(/no.*detect|none of the signals/i);

  // Y los hashes de los adjuntos se calculan igualmente.
  await page.click('#forensics-hashes-title');
  await expect(page.locator('.hash-row').first()).toBeVisible();
});

test('la barra de herramientas no desborda en el ancho mínimo de ventana', async () => {
  await launch(join(FIXTURES, 'html-basic.msg'));
  await expect(page.locator('#header')).toBeVisible();

  // 640 px es el minWidth que la propia app impone (createAppWindow). Antes de
  // permitir que la barra envuelva, a ese ancho quedaban fuera de la pantalla
  // Exportar y Acerca de: visibles en el DOM pero inalcanzables con el ratón.
  for (const width of [640, 800, 1100]) {
    await app.evaluate(({ BrowserWindow }, w) =>
      BrowserWindow.getAllWindows()[0]?.setBounds({ width: w, height: 700 }), width);
    await page.waitForTimeout(300);

    const fuera = await page.evaluate(() => {
      const tb = document.getElementById('toolbar')!;
      const vw = document.documentElement.clientWidth;
      return [...tb.children]
        .filter((c) => {
          const r = c.getBoundingClientRect();
          return r.right > vw + 1 || r.left < -1;
        })
        .map((c) => c.id || c.className);
    });
    expect(fuera, `elementos fuera de pantalla a ${width}px`).toEqual([]);
  }
});

// `--analyze` corre en el binario ya empaquetado, así que se ejercita
// lanzándolo como lo haría quien lo use, no a través del helper de Playwright.
test('modo consola: analiza con la ventana abierta y sin perder salida', async () => {
  // Con una instancia gráfica en marcha: el lock de instancia única no debe
  // tragarse la invocación y dejar el comando sin imprimir nada.
  await launch(join(FIXTURES, 'html-basic.msg'));
  await expect(page.locator('#header')).toBeVisible();

  const result = spawnSync(
    electronPath,
    [
      // `--no-sandbox` es una necesidad del binario de node_modules en CI, donde
      // `chrome-sandbox` no queda con root:4755 y Electron aborta con SIGTRAP
      // antes de ejecutar nada. Los paquetes .deb/.rpm/AppImage sí lo instalan
      // bien, así que no es algo que tenga que hacer quien usa la aplicación.
      // Va ANTES de la bandera: al analizador solo le llega lo que la sigue.
      '.',
      '--no-sandbox',
      '--analyze',
      '--json',
      join(FIXTURES, 'spoofed.eml'),
      join(FIXTURES, 'office-macros.msg')
    ],
    // Con timeout a propósito: si la bandera dejara de atenderse, esto abriría
    // una ventana que no termina nunca y el test colgaría CI en vez de fallar.
    { cwd: ROOT, encoding: 'utf-8', env: { ...process.env }, timeout: 60_000 }
  );
  // Cualquier fallo debe explicarse solo: sin esto, una caída del proceso se
  // manifestaba como un `JSON.parse('')` sin pista de la causa.
  const debug = `status=${result.status} signal=${result.signal} stderr=${result.stderr}`;
  expect(result.error, `el modo consola debe terminar solo — ${debug}`).toBeUndefined();
  expect(result.signal, `no debe morir por una señal — ${debug}`).toBeNull();

  // Código 1 = se detectaron señales (contrato con quien lo use en un script).
  expect(result.status, debug).toBe(1);

  // La salida llega entera: `app.exit()` trunca lo que quede en el buffer
  // cuando stdout es una tubería, que es justo el caso de `… | jq`.
  expect(result.stdout, `stdout vacío — ${debug}`).not.toBe('');
  const parsed = JSON.parse(result.stdout) as { file: string; signals: unknown[] }[];
  expect(parsed).toHaveLength(2);
  expect(parsed[0]!.signals.length).toBeGreaterThan(0);
  expect(parsed[1]!.file).toContain('office-macros.msg');

  // Y la ventana sigue en pie: el análisis no interfiere con la instancia viva.
  await expect(page.locator('#header')).toBeVisible();
});

test('Full: revisión por lote, cabeceras y resumen sin rutas', async () => {
  await launch();
  const dir = mkdtempSync(join(tmpdir(), 'msgeater-review-'));
  try {
    const report = join(dir, 'review.json');
    const paths = ['random-bytes.msg', 'spoofed.eml', 'sample.emlx'].map(f => join(FIXTURES, f));
    await app.evaluate(({dialog}, {paths, report}) => {
      dialog.showOpenDialog = async () => ({canceled:false, filePaths:paths});
      dialog.showSaveDialog = async () => ({canceled:false, filePath:report});
    }, {paths, report});
    await page.click('#review-welcome');
    await page.click('#review-pick');
    await expect(page.locator('#review-rows tr')).toHaveCount(3);
    await page.selectOption('#review-filter', 'signals');
    await expect(page.locator('#review-rows tr')).toHaveCount(1);
    await page.click('#review-save');
    await expect(page.locator('#review-status')).toContainText(/guardado|saved/i);
    const text = readFileSync(report, 'utf8');
    expect(JSON.parse(text).processed).toBe(3);
    expect(text).not.toContain('bodyHtml');
    expect(text).not.toContain(FIXTURES);
    await page.click('#review-rows button');
    await expect(page.locator('#subject')).toHaveText('Verifica tu cuenta');
    await page.click('#more');
    await page.click('#btn-headers');
    await expect(page.locator('#auth-summary')).toContainText('DMARC');
    await page.fill('#header-search','received');
    await expect(page.locator('#header-fields')).toContainText('Received:');
    await expect(page.locator('#header-fields')).not.toContainText('Subject:');
    await page.keyboard.press('Escape');
    await expect(page.locator('#headers-panel')).toBeHidden();
    await page.click('#btn-review');
    await page.click('#review-clear');
    await expect(page.locator('#review-rows tr')).toHaveCount(0);
  } finally { rmSync(dir, {recursive:true, force:true}); }
});

test('Full: revisar el destino sin salir y volver al mensaje con Escape', async () => {
  await launch(join(FIXTURES, 'phishing-link.msg'));
  await expect(page.locator('#shown-domain')).toHaveText('paypal.com');
  await expect(page.locator('#real-domain')).toHaveText('evil-phish.example');
  await page.click('#details');
  await expect(page.locator('#dest-links code').first()).toContainText('evil-phish.example');
  await expect(page.locator('#dest-links a')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(page.locator('#details')).toBeFocused();
  await page.click('#details');
  await page.click('#dest-analysis');
  await expect(page.locator('#forensics-dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.click('#more');
  await page.keyboard.press('Escape');
  await expect(page.locator('#more')).toBeFocused();
  await page.click('#more');
  await page.click('#btn-new');
  await expect(page.locator('#notice')).toBeHidden();
  await expect(page.locator('#dest-links')).toBeEmpty();
  await expect(page.locator('#filename')).toBeEmpty();
});

test('Full: Safe Links en visor y lote, revisión externa solo tras confirmación', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'msgeater-safe-'));
  const file = join(dir,'sample.eml');
  const host = 'nam01.safelinks.protection.outlook.com';
  const target = 'https://empresa.example/report?id=private';
  const wrapper = 'https://' + host + '/?url=' + encodeURIComponent(target) + '&data=token';
  writeFileSync(file, 'Subject: Test\r\nContent-Type: text/html\r\n\r\n<a href="' + wrapper + '">empresa.example</a>');
  try {
    await launch(file);
    await app.evaluate(({shell,dialog}, path) => {
      shell.openExternal = async url => { Reflect.set(globalThis, 'lastOpened',url); };
      dialog.showOpenDialog = async () => ({canceled:false,filePaths:[path]});
    },file);
    const opened = () => app.evaluate(() => Reflect.get(globalThis,'lastOpened'));
    await expect(page.locator('#real-domain')).toHaveText(host);
    await page.click('#offer-rule');
    await expect(page.locator('#rule-domain')).toHaveValue(host);
    await page.click('#rule-save');
    await expect(page.locator('#notice')).toBeHidden();
    await expect(page.locator('#forensics')).toBeHidden();
    const a = page.frameLocator('#body-frame').locator('a');
    await expect(a).toHaveAttribute('data-redirect-ok','');
    await a.click();
    await expect(page.locator('#leave-dialog')).toContainText('empresa.example/report');
    await expect(page.locator('#link-host strong')).toHaveText('empresa.example');
    await expect(page.locator('#leave-url strong')).toHaveText(['empresa.example','outlook.com']);
    await page.keyboard.press('Escape');
    await page.click('#vt-open');
    await page.click('#vt-items button');
    await expect(page.locator('#vt-value')).toHaveValue(target);
    expect(await opened()).toBeUndefined();
    await page.click('#vt-go');
    await expect.poll(opened).toBe('https://www.virustotal.com/gui/home/url');
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    await page.click('#btn-review');
    await page.click('#review-pick');
    await expect(page.locator('#review-rows tr')).toHaveCount(1);
    await page.selectOption('#review-filter','signals');
    await expect(page.locator('#review-rows tr')).toHaveCount(0);
    await page.keyboard.press('Escape');
    await page.reload();
    await expect(page.frameLocator('#body-frame').locator('a')).toHaveAttribute('data-redirect-ok','');
    await page.click('#more');
    await page.click('#redirect-settings');
    await page.uncheck('#rule-list input');
    await page.click('#rule-save');
    await expect(page.locator('#notice')).toBeVisible();
    await expect(page.locator('#forensics')).toBeVisible();
  } finally { rmSync(dir, {recursive:true,force:true}); }
});

test('Full: el informe externo solo recibe el SHA-256 tras confirmar', async () => {
  await launch(join(FIXTURES,'html-basic.msg'));
  await app.evaluate(({shell}) => {
    shell.openExternal = async url => { Reflect.set(globalThis,'lastOpened',url); };
  });
  await page.click('#vt-open');
  await page.locator('#vt-items button').first().click();
  const hash = await page.inputValue('#vt-value');
  expect(hash).toMatch(/^[0-9a-f]{64}$/);
  const opened = () => app.evaluate(() => Reflect.get(globalThis,'lastOpened'));
  expect(await opened()).toBeUndefined();
  await page.click('#vt-go');
  await expect.poll(opened).toBe('https://www.virustotal.com/gui/file/' + hash + '/detection');
});

test('Full: revocar confianza actualiza otras ventanas e impide guardar una lista obsoleta', async () => {
  await launch(join(FIXTURES,'html-basic.msg'));
  await expect(page.locator('#subject')).toHaveText('Informe trimestral Q2');
  await page.click('#more');
  await page.click('#redirect-settings');
  await page.click('#outlook-rule');
  await page.click('#rule-save');
  await expect(page.locator('#redirect-dialog')).toBeHidden();
  const old = await page.evaluate(() => window.msgEater.getRules());
  expect(old).toHaveLength(1);
  await page.click('#more');
  await page.click('#redirect-settings');
  await expect(page.locator('#rule-list input')).toBeChecked();
  const opened = app.waitForEvent('window');
  await app.evaluate(async ({BrowserWindow}, preload) => {
    const url = BrowserWindow.getAllWindows()[0].webContents.getURL();
    const second = new BrowserWindow({show:false, webPreferences:{sandbox:false, contextIsolation:true, preload}});
    await second.loadURL(url);
  }, join(ROOT,'out/preload/index.mjs'));
  const other = await opened;
  expect(await other.evaluate(previous => window.msgEater.saveRules([], previous), old)).toBe(true);
  await expect(page.locator('#rule-list input')).toHaveCount(0);
  await expect(page.locator('#rule-feedback')).not.toBeEmpty();
  expect(await page.evaluate(previous => window.msgEater.saveRules(previous, previous), old)).toBe(false);
  expect(await page.evaluate(() => window.msgEater.getRules())).toEqual([]);
});
