import { parentPort } from 'node:worker_threads';
import { basename } from 'node:path';
import { constants } from 'node:fs';
import { open } from 'node:fs/promises';
import { parseAny } from './parser/AnyMessage';
import { MAX_FILE_SIZE } from './parser/limits';
import { computeSignals } from './forensic-analysis';
import type { ReviewRow } from '@shared/review';

export async function summarize(path: string): Promise<ReviewRow> {
  const row: ReviewRow = { file: basename(path), subject: '', from: '', attachments: 0, signals: 0, high: 0 };
  try {
    // El tamaño y los bytes corresponden al mismo archivo abierto. No seguir
    // enlaces ni esperar a un escritor si la ruta se sustituyó por una FIFO.
    const file = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
    let bytes: Buffer;
    try {
      const info = await file.stat();
      if (!info.isFile()) return { ...row, error: 'not-found' };
      if (info.size > MAX_FILE_SIZE) return { ...row, error: 'too-large' };
      bytes = Buffer.alloc(info.size);
      let offset = 0;
      while (offset < info.size) {
        const part = await file.read(bytes, offset, info.size - offset, offset);
        if (!part.bytesRead) return { ...row, error: 'parse-error' };
        offset += part.bytesRead;
      }
      const after = await file.stat();
      if (after.size !== info.size || after.mtimeMs !== info.mtimeMs) {
        return { ...row, error: 'parse-error' };
      }
    } finally {
      await file.close();
    }
    const result = await parseAny(bytes, path);
    if (!result.ok) return { ...row, error: result.error.code };
    const { metadata, attachments } = result.document;
    const signals = computeSignals(result.document);
    return {
      file: row.file,
      subject: metadata.subject.slice(0, 512),
      from: (metadata.from.email || metadata.from.name).slice(0, 320),
      date: metadata.sentDate,
      attachments: attachments.filter(a => !a.isInline).length,
      signals: signals.length,
      kinds: [...new Set(signals.map(signal => signal.kind))],
      high: signals.filter(signal => signal.severity === 'high').length
    };
  } catch (err) {
    const code = (err as NodeJS.ErrnoException)?.code;
    const missing = code === 'ENOENT' || code === 'ELOOP' || code === 'EACCES';
    return { ...row, error: missing ? 'not-found' : 'parse-error' };
  }
}

parentPort?.on('message', async (path: string) => parentPort?.postMessage(await summarize(path)));
