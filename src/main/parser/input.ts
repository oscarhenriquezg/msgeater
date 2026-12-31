import { constants } from 'node:fs';
import { open } from 'node:fs/promises';
import type { LoadError } from '@shared/types';
import { MAX_FILE_SIZE } from './limits';

type Input = { ok: true; buffer: Buffer<ArrayBuffer> } | { ok: false; error: LoadError };

/** Un solo descriptor y una sola lectura para analizar, mostrar y volver a exportar. */
export async function readMessageFile(path: string, noFollow = false): Promise<Input> {
  try {
    const flags = constants.O_RDONLY | constants.O_NONBLOCK | (noFollow ? constants.O_NOFOLLOW : 0);
    const file = await open(path, flags);
    try {
      const info = await file.stat();
      if (!info.isFile()) return { ok: false, error: { code: 'not-found' } };
      if (info.size > MAX_FILE_SIZE) return { ok: false, error: { code: 'too-large' } };
      // Sin pool compartido: el worker puede transferir el ArrayBuffer completo.
      const buffer = Buffer.alloc(info.size);
      let offset = 0;
      while (offset < info.size) {
        const part = await file.read(buffer, offset, info.size - offset, offset);
        if (!part.bytesRead) return { ok: false, error: { code: 'truncated' } };
        offset += part.bytesRead;
      }
      const after = await file.stat();
      if (after.size !== info.size || after.mtimeMs !== info.mtimeMs) {
        return { ok: false, error: { code: 'parse-error' } };
      }
      return { ok: true, buffer };
    } finally {
      await file.close();
    }
  } catch (e) {
    const err = e as NodeJS.ErrnoException;
    const missing = ['ENOENT', 'ELOOP', 'EACCES', 'ENOTDIR'].includes(err.code ?? '');
    return { ok: false, error: { code: missing ? 'not-found' : 'parse-error', detail: err.message } };
  }
}
