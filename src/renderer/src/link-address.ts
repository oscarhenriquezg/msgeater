import { getDomain } from 'tldts';
import type { inspectLink } from '@shared/light-links';

type Link = NonNullable<ReturnType<typeof inspectLink>>;

// Sólo para URL web ya normalizadas por inspectLink, que excluye credenciales.
// Calcular el intervalo desde el host evita marcar imitaciones en ruta o consulta.
function highlight(container: HTMLElement, url: URL, hostOnly = false): void {
  const host = url.hostname.replace(/\.$/, '');
  const domain = getDomain(host, { allowPrivateDomains: true }) || host;
  const value = hostOnly ? url.host : url.href;
  const end = (hostOnly ? 0 : url.protocol.length + 2) + host.length;
  const start = end - domain.length;
  const mark = document.createElement('strong');
  mark.className = 'url-domain';
  mark.textContent = value.slice(start, end);
  container.append(value.slice(0, start), mark, value.slice(end));
}

export function renderAddress(box: HTMLElement, link: Link, heading?: HTMLElement): void {
  const es = document.documentElement.lang === 'es';
  const address = new URL(link.url);
  const target = link.destination ? new URL(link.destination) : address;
  if (heading) {
    heading.replaceChildren();
    highlight(heading, target, true);
  }
  box.replaceChildren();
  box.dir = 'ltr';
  if (link.via.length) {
    if (link.destination) {
      box.append(es ? 'Destino declarado\n' : 'Declared destination\n');
      highlight(box, target);
    } else {
      box.append(es ? 'Destino sin verificar' : 'Unverified destination');
    }
    box.append(es ? '\n\nIntermediario autorizado por ti\n' : '\n\nIntermediary you authorized\n');
    if (link.via.length > 1) box.append(link.via.join(' → '), '\n');
  }
  highlight(box, address);
  box.scrollTop = 0;
}
