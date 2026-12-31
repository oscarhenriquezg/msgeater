import { mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { expect, it } from 'vitest';
import { saveUniqueAttachment } from '../../src/main/attachment-save';

it('reserva nombres sin sobrescribir archivos, enlaces ni extracciones simultáneas', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'msgeater-save-'));
  try {
    const original = join(dir, 'datos.csv');
    await writeFile(original, 'original');
    await symlink(original, join(dir, 'datos (2).csv'));
    const paths = await Promise.all(['uno', 'dos'].map(value =>
      saveUniqueAttachment(dir, '../datos.csv', Buffer.from(value))
    ));
    expect(paths.map(path => basename(path)).sort()).toEqual(['datos (3).csv', 'datos (4).csv']);
    expect(await Promise.all(paths.map(path => readFile(path, 'utf8')))).toEqual(['uno', 'dos']);
    expect(await readFile(original, 'utf8')).toBe('original');
    await saveUniqueAttachment(dir, 'sinext', Buffer.alloc(0));
    expect(await saveUniqueAttachment(dir, 'sinext', Buffer.alloc(0))).toBe(join(dir, 'sinext (2)'));
    await expect(saveUniqueAttachment(join(dir, 'ausente'), 'a', Buffer.alloc(0)))
      .rejects.toMatchObject({ code: 'ENOENT' });
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
