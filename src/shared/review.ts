import type { LoadErrorCode, LoadResult } from './types';

export type ReviewRow = {
  file: string;
  subject: string;
  from: string;
  date?: string;
  attachments: number;
  signals: number;
  high: number;
  kinds?: import('./forensics').SignalKind[];
  error?: LoadErrorCode | 'timeout';
};

export type BatchSelection = { count: number; limited: boolean } | null;
export type ReviewApi = {
  selectBatch(folder: boolean): Promise<BatchSelection>;
  nextBatch(): Promise<ReviewRow | null>;
  stopBatch(): Promise<void>;
  clearBatch(): Promise<void>;
  openBatch(index: number): Promise<LoadResult | null>;
  saveBatch(): Promise<boolean>;
};

/** Conserva el orden, repeticiones y líneas plegadas, incluso al filtrar. */
export function filterHeaders(raw: string, query: string): string {
  const needle = query.trim().toLowerCase();
  if (!needle) return raw;
  return raw.split(/\r?\n(?![ \t])/)
    .filter(field => field.replace(/\r?\n[ \t]+/g, ' ').toLowerCase().includes(needle))
    .join('\r\n');
}
