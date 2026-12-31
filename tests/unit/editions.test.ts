import { tmpdir } from 'node:os';
import { mkdtempSync, rmSync, symlinkSync, truncateSync, writeFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { readLight } from '../../src/main/parser/light';
import { summarize } from '../../src/main/review-worker';
import { filterHeaders } from '@shared/review';

const fixture = (name: string) => join(import.meta.dirname, '..', 'fixtures', name);
const light = (name: string) => readLight(Uint8Array.from(readFileSync(fixture(name))).buffer);

describe('MsgEater Light', () => {
  it.each([
    ['html-basic.msg', 'Informe trimestral Q2'],
    ['renamed-msg.eml', 'Informe trimestral Q2'],
    ['sample.eml', 'Correo EML de prueba'],
    ['sample.emlx', 'Correo EML de prueba'],
    ['rtf-encapsulated.msg', 'Cuerpo RTF con HTML encapsulado']
  ])('abre %s sin exponer el análisis', async (name, subject) => {
    const r = await light(name);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.document.metadata.subject).toBe(subject);
    expect(r.document.rawHeaders).toBeUndefined();
    expect(r.document.signals).toBeUndefined();
    expect(r.document.bodyHtml).not.toContain('<plist');
  });
  it('lista adjuntos sin inspección de macros', async () => {
    const r = await light('office-macros.msg');
    expect(r.ok && r.document.attachments.length).toBeGreaterThan(0);
    if (r.ok) expect(r.document.attachments.every(a => !a.hasMacros)).toBe(true);
  });
  it('rechaza archivos dañados', async () => {
    expect((await light('random-bytes.msg')).ok).toBe(false);
  });
});

describe('MsgEater Full', () => {
  it('cuenta el enlace engañoso del visor en el resumen del lote', async () => {
    expect(await summarize(fixture('phishing-link.msg'))).toMatchObject({
      signals: 1, kinds: ['link-mismatch']
    });
  });

  it('conserva campos plegados y repetidos en orden', () => {
    const raw = 'Received: from a\r\n by b\r\nSubject: X\r\nReceived: from c';
    expect(filterHeaders(raw, 'RECEIVED')).toBe('Received: from a\r\n by b\r\nReceived: from c');
    expect(filterHeaders(raw, 'a by b')).toBe('Received: from a\r\n by b');
    expect(filterHeaders(raw, '')).toBe(raw);
    expect(filterHeaders(raw, 'unknown')).toBe('');
  });
  it('un error no impide resumir el siguiente archivo', async () => {
    expect((await summarize(fixture('random-bytes.msg'))).error).toBe('not-cfbf');
    const row = await summarize(fixture('spoofed.eml'));
    expect(row.high).toBeGreaterThan(0);
    expect(row.kinds).toContain('auth-fail');
    expect(row.file).toBe('spoofed.eml');
    expect(row).not.toHaveProperty('bodyHtml');
    expect(row).not.toHaveProperty('rawHeaders');
    expect(JSON.stringify(row)).not.toContain(fixture(''));
  });
  it('rechaza enlaces simbólicos y archivos que superan el límite antes de leer', async () => {
    const folder = mkdtempSync(join(tmpdir(), 'msgeater-lote-'));
    try {
      const link = join(folder, 'link.eml');
      symlinkSync(fixture('sample.eml'), link);
      expect((await summarize(link)).error).toBe('not-found');
      const large = join(folder, 'large.msg');
      writeFileSync(large, '');
      truncateSync(large, 501 * 1024 * 1024);
      expect((await summarize(large)).error).toBe('too-large');
      expect((await summarize(fixture('sample.emlx'))).error).toBeUndefined();
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
  });
  it('conserva las señales de macros y los errores de lectura', async () => {
    expect((await summarize(fixture('office-macros.msg'))).kinds).toContain('office-macro');
    expect((await summarize(fixture('missing.eml'))).error).toBeDefined();
  });
});
