import { parentPort } from 'node:worker_threads';
import { basename } from 'node:path';
import { lstat, readFile } from 'node:fs/promises';
import { parseAny } from './parser/AnyMessage';
import { MAX_FILE_SIZE } from './parser/limits';
import { computeSignals } from './forensic-analysis';
import type { ReviewRow } from '@shared/review';

export async function summarize(path: string): Promise<ReviewRow> {
  const row: ReviewRow = { file: basename(path), subject: '', from: '', attachments: 0, signals: 0, high: 0 };
  try {
    const info = await lstat(path);
    if (!info.isFile()) return { ...row, error: 'not-found' };
    if (info.size > MAX_FILE_SIZE) return { ...row, error: 'too-large' };
    const result = await parseAny(await readFile(path), path);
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
  } catch {
    return { ...row, error: 'parse-error' };
  }
}

parentPort?.on('message', async (path: string) => parentPort?.postMessage(await summarize(path)));
