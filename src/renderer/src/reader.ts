import { offerRule } from './redirects';
import type { inspectLink } from '@shared/light-links';
import type { MsgDocument } from '@shared/types';

type Destination = NonNullable<ReturnType<typeof inspectLink>>;
const get = (id: string) => document.getElementById(id)!;
const tr = (es: string, en: string) => document.documentElement.lang === 'es' ? es : en;

export function initReader(): void {
  // Sólo estructura propia. Los datos del correo se insertan como texto.
  get('notice').innerHTML = `
    <span id="alert-title"></span>
    <h3 id="risk-heading"></h3>
    <p id="risk-note"></p>
    <div class="comparison">
      <small id="shown-label"></small><bdi dir="ltr" id="shown-domain"></bdi>
      <small>${tr('Destino real', 'Actual destination')}</small><bdi dir="ltr" id="real-domain"></bdi>
    </div>
    <button id="details">${tr('Revisar sin abrir', 'Review without opening')}</button>`;
  get('reader-status').innerHTML = `<span>${tr('Procesado en este equipo', 'Processed on this device')}</span>
    <span id="file-count"></span><span id="privacy"></span>`;
}

export function setMessage(doc: MsgDocument, name: string): void {
  const sender = doc.metadata.from;
  const initials = (sender.name || sender.email || '?').trim().split(/\s+/).slice(0, 2)
    .map(word => Array.from(word)[0]).join('').toUpperCase();
  get('avatar').textContent = initials;
  get('filename').textContent = name;
  const count = doc.attachments.filter(file => !file.isInline).length;
  get('file-count').textContent = count + ' ' + (count === 1 ? tr('adjunto', 'attachment') : tr('adjuntos', 'attachments'));
  setImages(0);
}

export function setImages(blocked: number): void {
  get('privacy').textContent = blocked
    ? tr('Imágenes bloqueadas', 'Blocked images') + ' · ' + blocked
    : tr('Sin carga automática de imágenes remotas', 'No automatic remote image loading');
}

export function showRisks(risks: Destination[]): void {
  const first = risks[0];
  offerRule(first);
  get('notice').hidden = !first;
  if (!first) {
    for (const id of ['shown-domain', 'real-domain', 'alert-title']) get(id).textContent = '';
    return;
  }
  const n = risks.length;
  get('alert-title').textContent = '⚠ ' + n + (n === 1
    ? tr(' enlace por revisar', ' link to review') : tr(' enlaces por revisar', ' links to review'));
  get('risk-heading').textContent = first.mismatch
    ? tr('El destino es distinto', 'The destination differs')
    : tr('Posible imitación', 'Possible lookalike');
  get('risk-note').textContent = first.mismatch
    ? tr('El texto del correo muestra un dominio diferente al del enlace.', 'The message shows a different domain from the link destination.')
    : tr('El dominio contiene caracteres que pueden confundirse con otros.', 'The domain contains characters that may resemble others.');
  get('shown-label').textContent = first.mismatch
    ? tr('Texto visible', 'Visible text') : tr('Dominio en Unicode', 'Unicode domain');
  get('shown-domain').textContent = first.mismatch ? first.shown : first.lookalike;
  get('real-domain').textContent = first.real;
  if (first.unresolved) {
    get('risk-heading').textContent = tr('Destino sin verificar','Unverified destination');
    get('risk-note').textContent = tr('No se pudo extraer una URL única del intermediario.', 'Could not extract a unique URL from the intermediary.');
    get('shown-label').textContent = tr('Intermediario', 'Intermediary');
    get('shown-domain').textContent = first.via.at(-1)!;
    get('real-domain').textContent = tr('Desconocido','Unknown');
  }
}

export function clearReader(): void {
  (get('redirect-dialog') as HTMLDialogElement).close();
  showRisks([]);
  for (const id of ['filename', 'avatar', 'file-count', 'privacy']) get(id).textContent = '';
}
