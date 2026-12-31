import { currentRules } from './redirects';
import { join } from 'node:path';
import { Worker } from 'node:worker_threads';
import type { LoadResult } from '@shared/types';
import type { ParseJob, ParseReply } from './parser/worker';

/**
 * Puente al worker de parsing (NFR-01): un único worker reutilizado;
 * si crashea se recrea en la siguiente petición.
 */

let worker: Worker | null = null;
let nextId = 1;
const pending = new Map<number, (reply: ParseReply) => void>();

function getWorker(): Worker {
  if (worker) return worker;
  const active = new Worker(join(import.meta.dirname, 'parser/worker.js'));
  worker = active;
  active.on('message', (reply: ParseReply) => {
    pending.get(reply.id)?.(reply);
    pending.delete(reply.id);
  });
  function failed(detail: string): void {
    if (worker !== active) return;
    worker = null;
    for (const [id, resolve] of pending) {
      resolve({ id, result: { ok: false, error: { code: 'parse-error', detail } } });
    }
    pending.clear();
  }
  active.on('error', (err: Error) => failed(err.message));
  active.on('exit', () => failed('Worker terminado'));
  return active;
}

function submit(job: Omit<ParseJob, 'id'>): Promise<ParseReply> {
  return new Promise((resolve) => {
    const id = nextId++;
    pending.set(id, resolve);
    try {
      getWorker().postMessage({ ...job, id, rules: currentRules() });
    } catch (err) {
      pending.delete(id);
      resolve({ id, result: { ok: false, error: { code: 'parse-error', detail: String(err) } } });
    }
  });
}

/**
 * Precalentado (NFR-01, perf): crea el worker y dispara la carga de sus
 * librerías en su propio hilo, en paralelo al arranque de la ventana/renderer,
 * para que el parseo del primer mensaje no pague ese coste en el camino crítico.
 */
export function warmupParser(): void {
  getWorker();
}

export function parseFile(path: string): Promise<ParseReply> {
  return submit({ path });
}

export async function parseBytes(bytes: Uint8Array, path: string): Promise<LoadResult> {
  return (await submit({ bytes, path })).result;
}

export function shutdownParser(): void {
  void worker?.terminate();
}
