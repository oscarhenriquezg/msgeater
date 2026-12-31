import { parentPort } from 'node:worker_threads';
import type { LoadResult } from '@shared/types';
import { computeSignals } from '../forensic-analysis';
import { parseAny } from './AnyMessage';
import { readMessageFile } from './input';

export interface ParseJob {
  rules?: import('@shared/redirects').Rule[];
  id: number;
  path: string;
  /** Contenido ya disponible cuando se abre un mensaje adjunto. */
  bytes?: Uint8Array;
}

/** El original se transfiere al proceso principal, nunca al renderer. */
export interface ParseReply {
  id: number;
  result: LoadResult;
  original?: ArrayBuffer;
}

parentPort?.on('message', async ({ id, path, bytes, rules }: ParseJob) => {
  try {
    const input = bytes ? { ok: true, buffer: Buffer.from(bytes) } as const : await readMessageFile(path);
    const result = input.ok ? await parseAny(input.buffer, path) : input;
    if (result.ok) result.document.signals = computeSignals(result.document, rules);
    const original = input.ok && result.ok && !bytes ? input.buffer.buffer : undefined;
    parentPort?.postMessage({ id, result, original } satisfies ParseReply, original ? [original] : []);
  } catch (e) {
    const detail = e instanceof Error ? e.message : String(e);
    parentPort?.postMessage({
      id, result: { ok: false, error: { code: 'parse-error', detail } }
    } satisfies ParseReply);
  }
});
