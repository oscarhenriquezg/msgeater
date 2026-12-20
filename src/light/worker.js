import { readLight } from '../main/parser/light';

globalThis.onmessage = async ({ data }) => {
  try {
    globalThis.postMessage(await readLight(data));
  } catch {
    globalThis.postMessage({ ok: false, error: { code: 'parse-error' } });
  }
};
