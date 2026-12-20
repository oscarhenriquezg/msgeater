import { readLight } from '../main/parser/light';

globalThis.onmessage = async event => {
  // El visor usa un DedicatedWorker privado. El canal de un worker dedicado
  // puede entregar el origen vacío, incluso cuando el visor se abre por file://.
  if (event.origin !== '' && event.origin !== globalThis.location.origin) return;
  if (!event.isTrusted || event.source !== null) return;
  const { data } = event;
  if (!(data instanceof ArrayBuffer) || data.byteLength > 50 * 1024 * 1024) {
    globalThis.postMessage({ ok: false, error: { code: 'parse-error' } });
    return;
  }
  try {
    globalThis.postMessage(await readLight(data));
  } catch {
    globalThis.postMessage({ ok: false, error: { code: 'parse-error' } });
  }
};
