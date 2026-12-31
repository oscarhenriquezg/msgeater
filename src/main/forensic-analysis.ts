import type { Rule } from '@shared/redirects';
import { parseFragment, type DefaultTreeAdapterTypes } from 'parse5';
import type { MessageHop, MsgDocument, Signal } from '@shared/types';
import { buildSignals } from '@shared/forensics';
import {
  extractIocs,
  parseAddressHeaders,
  parseAuthResults,
  parseReceivedChain,
  sameOrganization
} from './headers-analysis';
import type { Iocs } from './headers-analysis';

/**
 * Puente entre el análisis de cabeceras (main) y la agregación de señales
 * (shared). Se ejecuta una sola vez al abrir el documento; es barato porque
 * trabaja sobre texto ya extraído y no toca los bytes de los adjuntos.
 */

/**
 * Lee HTML sin ejecutar scripts ni cargar recursos. El parser reconoce entidades,
 * atributos sin comillas y rótulos repartidos entre etiquetas. Recorrido iterativo
 * para que la profundidad del HTML no determine el tamaño de la pila de JS.
 */
function inspectBody(html: string) {
  type Link = { href: string; text: string; alt?: string };
  type Entry = { node: DefaultTreeAdapterTypes.ChildNode; link?: Link };
  const links: Link[] = [];
  const text: string[] = [];
  const stack: Entry[] = parseFragment(html).childNodes.reverse().map(node => ({ node }));
  while (stack.length) {
    const entry = stack.pop()!;
    const { node } = entry;
    let link = entry.link;
    if ('value' in node) {
      text.push(node.value);
      if (link && link.text.length < 1500) {
        const part = link.text ? node.value : node.value.trimStart();
        link.text += part.slice(0, 1500 - link.text.length);
      }
      continue;
    }
    if (!('tagName' in node) || ['script', 'style', 'template'].includes(node.tagName)) continue;
    for (const attr of node.attrs) {
      if (attr.name === 'href' || attr.name === 'src') {
        const url = attr.value.trim();
        if (!/^data:/i.test(url)) text.push(url.startsWith('//') ? 'https:' + url : url);
        if (node.tagName === 'a' && attr.name === 'href') {
          link = { href: url, text: '' };
          links.push(link);
        }
      } else if (link && node.tagName === 'img' && attr.name === 'alt') {
        link.alt ??= attr.value;
      }
    }
    for (let i = node.childNodes.length - 1; i >= 0; i--) {
      stack.push({ node: node.childNodes[i]!, link });
    }
  }
  for (const link of links) {
    if (!link.text.trim()) link.text = link.alt ?? '';
  }
  return { text: text.join(' '), links };
}

/**
 * Indicadores del mensaje (URLs, dominios, IPs, direcciones). Se calcula
 * aparte de las señales porque la interfaz lo pide bajo demanda: es una lista
 * potencialmente larga que no hace falta tener cargada siempre.
 */
export function documentIocs(doc: MsgDocument): Iocs {
  return extractIocs(doc.rawHeaders ?? '', inspectBody(doc.bodyHtml).text);
}

/**
 * Ruta de entrega del mensaje. Como los indicadores, se pide bajo demanda: es
 * contexto para leer, no entra en las señales.
 *
 * Deliberadamente NO genera ninguna señal de riesgo. La cadena `Received` es
 * ampliable por cualquiera —quien envía puede inventarse los saltos de origen
 * enteros—, así que derivar de ella un veredicto automático sería construir
 * una acusación sobre datos que controla el atacante. Se muestra para que la
 * lea una persona, junto con la advertencia de hasta dónde es fiable.
 */
export function documentRoute(doc: MsgDocument): MessageHop[] {
  return parseReceivedChain(doc.rawHeaders ?? '');
}

/** La consola necesita ambos resultados. Analizar el HTML una sola vez por mensaje. */
export function analyzeDocument(doc: MsgDocument, rules: Rule[] = []): { signals: Signal[]; iocs: Iocs } {
  const headers = doc.rawHeaders ?? '';
  // Sin cabeceras (p. ej. un .msg sin PidTagTransportMessageHeaders) todavía
  // se pueden analizar adjuntos y enlaces del cuerpo.
  const { text, links } = inspectBody(doc.bodyHtml);
  const iocs = extractIocs(headers, text);
  const signals = buildSignals({
    auth: parseAuthResults(headers),
    addresses: parseAddressHeaders(headers),
    attachments: doc.attachments,
    urls: iocs.urls,
    links, rules,
    sameOrganization
  });
  return { signals, iocs };
}

/** Señales de riesgo del documento. Lista vacía = nada detectado (≠ "seguro"). */
export function computeSignals(doc: MsgDocument, rules: Rule[] = []): Signal[] {
  return analyzeDocument(doc, rules).signals;
}
