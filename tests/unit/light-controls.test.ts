import { fileArgument } from "../../src/main/light-file";
import { describe, expect, it } from 'vitest';
import { inspectLink, webUrl } from '../../src/shared/light-links';
import { imageUrl, publicAddress, readImage, MAX_IMAGE, fetchImage } from '../../src/main/remote-images';

describe('Light · selección de imágenes y revisión de enlaces', () => {
  it('compara el dominio anunciado con el destino real antes de navegar', () => {
    expect(inspectLink('https://otro.example/a', 'https://banco.example/login')).toMatchObject({
      shown:'banco.example', real:'otro.example', mismatch:true
    });
    expect(inspectLink('https://www.banco.example', 'Banco.example')).toMatchObject({ mismatch:false });
    expect(inspectLink('https://bаnco.example', 'Ir')?.lookalike).toBeTruthy(); // a cirílica
    expect(inspectLink('https://otro.example', 'Abrir informe')?.mismatch).toBe(false);
  });
  it('solo deja abrir enlaces web sin credenciales', () => {
    for (const url of ['file:///a', 'javascript:alert(1)', 'https://a.com@b.net/', 'mailto:test@example.org']) {
      expect(webUrl(url)).toBeNull();
    }
    expect(webUrl('//www.example.org/')?.protocol).toBe('https:');
  });
  it('excluye destinos privados, reservados y protocolos ajenos a HTTPS en imágenes', async () => {
    for (const address of ['127.0.0.1', '::1', '::ffff:10.1.0.1', 'fc00::1', 'fe80::1',
      '192.168.0.5', '169.254.169.254', '172.18.0.1', '100.64.0.1', '0.0.0.0']) {
      expect(publicAddress(address)).toBe(false);
    }
    expect(publicAddress('8.8.8.8')).toBe(true);
    for (const url of ['https://localhost/a','https://127.1/a','https://[::1]/a',
      'https://a.local/', 'https://example.org:3000/a', 'http://example.org/a']) {
      expect(imageUrl(url)).toBeNull();
    }
    expect(imageUrl('https://example.org/a')?.host).toBe('example.org');
    expect(await fetchImage('https://example.org/a', AbortSignal.abort())).toEqual({ ok: false, reason: 'error' });
  });
  it('rechaza SVG, documentos y descargas grandes incluso si llegan por partes', async () => {
    async function* bytes(big = false) {
      yield Buffer.from('abc');
      if (big) yield Buffer.alloc(MAX_IMAGE);
    }
    expect(await readImage('text/html', bytes())).toEqual({ ok: false, reason: 'not-image' });
    expect(await readImage('image/svg+xml', bytes())).toEqual({ ok: false, reason: 'not-image' });
    expect(await readImage('image/png', bytes(true))).toEqual({ ok: false, reason: 'too-large' });
    expect(await readImage('image/png', bytes())).toEqual({ ok: true, dataUri: 'data:image/png;base64,YWJj' });
  });
});

it('acepta rutas y URI locales del lanzador, sin descargar URLs remotas', () => {
  expect(fileArgument(['file:///tmp/mi%20correo.msg'], '/home')).toBe('/tmp/mi correo.msg');
  expect(fileArgument(['--flag','a.emlx'], '/tmp')).toBe('/tmp/a.emlx');
  expect(fileArgument(['https://example.org/a.eml'], '/tmp')).toBeUndefined();
});
