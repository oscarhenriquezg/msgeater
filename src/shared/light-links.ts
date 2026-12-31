import { homographRisk } from './homograph';

export function webUrl(raw: string): URL | null {
  if (typeof raw !== 'string' || raw.length > 8192) return null;
  try {
    const url = new URL(raw.startsWith('//') ? 'https:' + raw : raw);
    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) return null;
    return url;
  } catch { return null; }
}

const normalize = (value: string) => value.toLowerCase().replace(/^www\./, '').replace(/\.$/, '');

/** Regla única en ambos visores, el informe del lote y la consola. */
export function inspectLink(raw: string, text: string) {
  const url = webUrl(raw);
  if (!url) return null;
  const real = normalize(url.hostname);
  const label = text.trim().slice(0, 1500);
  const shown = normalize(webUrl(label)?.hostname ??
    label.match(/\b(?:[a-z0-9-]+\.)+[a-z]{2,}\b/i)?.[0] ?? '');
  const unicode = homographRisk(real);
  const mismatch = !!shown && shown !== real &&
    !real.endsWith('.' + shown) && !shown.endsWith('.' + real);
  return { url: url.href, real, shown, mismatch,
    lookalike: unicode.risk ? unicode.decoded : '' };
}

export type LightFile = { name: string; bytes: Uint8Array } | null;
export type LightBridge = {
  onFile(cb: (file: LightFile) => void): void;
  openExternal(url: string): Promise<boolean>;
  image(url: string): Promise<string | null>;
  cancelImages(): void;
};
