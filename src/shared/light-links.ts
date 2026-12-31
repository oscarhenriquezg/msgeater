import type { AssociationApi } from './associations';
import { matchRule, type Rule, type RulesApi } from './redirects';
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
export function inspectLink(raw: string, text: string, rules: Rule[] = []) {
  const url = webUrl(raw);
  if (!url) return null;
  let target = url;
  const via: string[] = [];
  let unresolved = false;
  // Se interpreta el parámetro declarado sin seguir redirecciones ni visitar el sitio.
  while (rules.length) {
    const rule = matchRule(target, rules);
    if (!rule) break;
    via.push(target.hostname);
    const values = target.searchParams.getAll(rule.param);
    const candidate = values[0] ?? '';
    const next = values.length === 1 && /^https?:\/\//i.test(candidate) && !/[\s\\]/.test(candidate)
      ? webUrl(candidate) : null;
    if (!next || via.length > 5 || next.href === target.href) {
      unresolved = true;
      break;
    }
    target = next;
  }
  const real = normalize(target.hostname);
  const label = text.trim().slice(0, 1500);
  const shown = normalize(webUrl(label)?.hostname ??
    label.match(/\b(?:[a-z0-9-]+\.)+[a-z]{2,}\b/i)?.[0] ?? '');
  const unicode = homographRisk(real);
  const mismatch = !unresolved && !!shown && shown !== real &&
    (via.length > 0 || (!real.endsWith('.' + shown) && !shown.endsWith('.' + real)));
  return { url: url.href, real, shown, mismatch, via, unresolved,
    destination: via.length && !unresolved ? target.href : undefined,
    lookalike: unicode.risk ? unicode.decoded : '' };
}

export type LightFile = { name: string; bytes: Uint8Array } | null;
export type LightBridge = RulesApi & AssociationApi & {
  onAssociate(cb: () => void): void;
  onFile(cb: (file: LightFile) => void): void;
  openExternal(url: string): Promise<boolean>;
  image(url: string): Promise<string | null>;
  cancelImages(): void;
};
