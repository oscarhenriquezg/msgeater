import { currentRules } from './redirects';
import { Worker } from 'node:worker_threads';
import { basename, join } from 'node:path';
import { opendir, writeFile } from 'node:fs/promises';
import { BrowserWindow, dialog, ipcMain } from 'electron';
import type { BatchSelection, ReviewRow } from '@shared/review';
import type { LoadResult } from '@shared/types';

const LIMIT = 5000;

// Una cola por ventana. Una sola lectura en curso y un worker independiente
// del visor para poder detener un lote sin interrumpir el mensaje abierto.
class Batch {
  readonly rows: ReviewRow[] = [];
  private worker?: Worker;
  private rules = currentRules();
  private stopped = false;
  private busy = false;
  constructor(readonly paths: string[]) {}

  stop(): void {
    this.stopped = true;
    void this.worker?.terminate();
    this.worker = undefined;
  }

  async next(): Promise<ReviewRow | null> {
    const path = this.paths[this.rows.length];
    if (this.stopped || this.busy || !path) return null;
    this.busy = true;
    try {
      const worker = this.worker ??= new Worker(join(import.meta.dirname, 'review-worker.js'));
      const row = await new Promise<ReviewRow>((resolve) => {
        function finish(value: ReviewRow): void {
          clearTimeout(timeout);
          worker.off('message', finish);
          worker.off('error', failed);
          worker.off('exit', failed);
          resolve(value);
        }
        const failed = () => fail('parse-error');
        const fail = (error: ReviewRow['error']) => {
          this.worker = undefined;
          void worker.terminate();
          finish({ file: basename(path), subject: '', from: '', attachments: 0, signals: 0, high: 0, error });
        };
        const timeout = setTimeout(() => fail('timeout'), 30000);
        worker.once('message', finish);
        worker.once('error', failed);
        worker.once('exit', failed);
        worker.postMessage({ path, rules: this.rules });
      });
      if (this.stopped) return null;
      this.rows.push(row);
      if (this.rows.length === this.paths.length) this.stop();
      return row;
    } finally {
      this.busy = false;
    }
  }
}

const batches = new Map<number, Batch>();

export function clearBatch(id: number): void {
  batches.get(id)?.stop();
  batches.delete(id);
}

export function registerReview(open: (path: string, win: BrowserWindow) => Promise<LoadResult>): void {
  ipcMain.handle('review:select', async (event, folder: boolean): Promise<BatchSelection> => {
    const win = BrowserWindow.fromWebContents(event.sender);
    if (!win) return null;
    const { id } = event.sender;
    const choice = await dialog.showOpenDialog(win, folder ? { properties: ['openDirectory'] } : {
      filters: [{ name: 'MSG / EML / EMLX', extensions: ['msg', 'eml', 'emlx'] }],
      properties: ['openFile', 'multiSelections']
    });
    if (choice.canceled || !choice.filePaths.length) return null;
    let files = choice.filePaths;
    if (folder) {
      const dir = files[0]!;
      files = [];
      for await (const entry of await opendir(dir)) {
        if (entry.isFile() && /\.(msg|eml|emlx)$/i.test(entry.name)) files.push(join(dir, entry.name));
        if (files.length > LIMIT) break;
      }
      files.sort();
    }
    if (win.isDestroyed()) return null;
    clearBatch(id);
    const batch = new Batch(files.slice(0, LIMIT));
    batches.set(id, batch);
    return { count: batch.paths.length, limited: files.length > LIMIT };
  });
  ipcMain.handle('review:next', async e => {
    const batch = batches.get(e.sender.id);
    if (!batch) return null;
    return await batch.next();
  });
  ipcMain.handle('review:stop', e => batches.get(e.sender.id)?.stop());
  ipcMain.handle('review:clear', e => clearBatch(e.sender.id));
  ipcMain.handle('review:open', (e, index: number) => {
    const batch = batches.get(e.sender.id);
    const win = BrowserWindow.fromWebContents(e.sender);
    if (!win || !Number.isInteger(index) || !batch?.rows[index] || batch.rows[index].error) return null;
    return open(batch.paths[index]!, win);
  });
  ipcMain.handle('review:save', async e => {
    const win = BrowserWindow.fromWebContents(e.sender);
    const batch = batches.get(e.sender.id);
    if (!win || !batch?.rows.length) return false;
    const target = await dialog.showSaveDialog(win, {
      defaultPath: 'MsgEater-review.json', filters: [{ name: 'JSON', extensions: ['json'] }]
    });
    if (!target.filePath || target.canceled) return false;
    if (!target.filePath.toLowerCase().endsWith('.json') || batch.paths.includes(target.filePath)) {
      throw new Error('Invalid JSON destination');
    }
    await writeFile(target.filePath, JSON.stringify({
      total: batch.paths.length, processed: batch.rows.length, rows: batch.rows
    }, null, 2), { mode: 0o600 });
    return true;
  });
}
