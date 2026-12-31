import type { Rule } from '@shared/redirects';
import { parentPort } from 'node:worker_threads';
import { basename } from 'node:path';
import { parseAny } from './parser/AnyMessage';
import { readMessageFile } from './parser/input';
import { computeSignals } from './forensic-analysis';
import type { ReviewRow } from '@shared/review';

export async function summarize(path: string, rules: Rule[] = []): Promise<ReviewRow> {
  const row: ReviewRow = { file: basename(path), subject: '', from: '', attachments: 0, signals: 0, high: 0 };
  try {
    const input = await readMessageFile(path, true);
    if (!input.ok) return { ...row, error: input.error.code };
    const result = await parseAny(input.buffer, path);
    if (!result.ok) return { ...row, error: result.error.code };
    const { metadata, attachments } = result.document;
    const signals = computeSignals(result.document, rules);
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

parentPort?.on('message', async ({path, rules}: {path:string; rules:Rule[]}) => parentPort?.postMessage(await summarize(path, rules)));
