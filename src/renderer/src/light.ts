import { setupAssociations } from './associations';
import { setupFindBar } from './find';
import { initReader, clearReader, setMessage } from './reader';
import { attachmentButton, initReputation, setReputation } from './reputation';
import { routeBadge, initRedirects } from './redirects';
import { refreshLinks, destinations, listLinks, activateControls, clearControls, collectControls, desktop, updateFormatNote } from './light-controls';
import type { LoadResult, MsgDocument } from '@shared/types';
import { sanitizeEmailHtml } from './sanitize';

declare const LIGHT_WORKER: string;
const es = /^es/i.test(navigator.language);
const tr = (a: string, b: string) => es ? a : b;
document.documentElement.lang = tr('es', 'en');
const byId = (id: string) => document.getElementById(id)!;
const picker = byId('file') as HTMLInputElement;
const frame = document.querySelector('iframe')!;
const status = byId('status');
const reading = byId('reading');
const readButton = byId('show-reading');
const formatButton = byId('show-format');
readButton.textContent = tr('Lectura', 'Reader');
formatButton.textContent = tr('Formato original', 'Original layout');
let formatted = '';
initReader();
if (desktop?.onAssociate) desktop.onAssociate(setupAssociations(desktop, 'Light'));
const badgeStyle = document.createElement('style');
badgeStyle.textContent = '#reading ' + routeBadge;
document.head.append(badgeStyle);
let current: MsgDocument | null = null;
const ready = initRedirects(desktop, () => {
  refreshLinks();
  setReputation(current, destinations());
});
initReputation(url => {
  if (desktop) return desktop.openExternal(url);
  window.open(url, '_blank', 'noopener,noreferrer');
});
byId('details').onclick = () => listLinks(true);
byId('btn-find').append(tr('Buscar', 'Find'));
const { closeFindBar, shortcut } = setupFindBar(
  () => byId('reader').hidden ? null : frame.hidden ? reading : frame.contentDocument?.body ?? null,
  (a, n) => a + tr(' de ', ' of ') + n
);
frame.addEventListener('load', () => frame.contentDocument?.addEventListener('keydown', shortcut));

function showFormat(show: boolean): void {
  closeFindBar();
  reading.hidden = show;
  frame.hidden = !show;
  updateFormatNote();
  if (show && !frame.hasAttribute('srcdoc')) frame.srcdoc = formatted;
  readButton.setAttribute('aria-pressed', String(!show));
  formatButton.setAttribute('aria-pressed', String(show));
}
readButton.onclick = () => showFormat(false);
formatButton.onclick = () => showFormat(true);
const workerUrl = URL.createObjectURL(new Blob([LIGHT_WORKER], { type: 'text/javascript' }));
let worker: Worker | null = null;
let timer: number | undefined;
byId('local').textContent = tr('Lectura local', 'Local viewer');
byId('title').textContent = tr('Abre un correo', 'Open an email');
byId('hint').textContent = tr('Arrastra aquí un archivo MSG, EML o EMLX.', 'Drop one MSG, EML or EMLX file here.');
byId('info').textContent = tr('Hasta 50 MiB · Sin historial de mensajes · Enlaces desactivados', 'Up to 50 MiB · No message history · Links disabled');
byId('open').append(tr('Abrir', 'Open'));
byId('close').textContent = tr('Cerrar', 'Close');
byId('choose').textContent = tr('Elegir archivo', 'Choose file');

function stop(): void {
  window.clearTimeout(timer);
  worker?.terminate();
  worker = null;
}

function reset(message = ''): void {
  stop();
  current = null;
  setReputation(null);
  clearReader();
  clearControls();
  formatted = '';
  frame.removeAttribute('srcdoc');
  reading.replaceChildren();
  showFormat(false);
  byId('subject').textContent = '';
  document.querySelector('dl')!.replaceChildren();
  byId('files').replaceChildren();
  byId('landing').hidden = false;
  for (const id of ['open', 'reader', 'close', 'btn-find']) byId(id).hidden = true;
  status.textContent = message;
}

// La lectura no depende del iframe ni de estilos del mensaje. Sólo se crean
// elementos conocidos, sin copiar atributos, eventos, enlaces o CSS del origen.
const safeElements = new Set(['p', 'strong', 'b', 'em', 'i', 'u', 'pre', 'code',
  'br', 'blockquote', 'ul', 'ol', 'li', 'hr', 'div', 'sup', 'sub']);
function buildReading(body: HTMLElement): void {
  const output = document.createDocumentFragment();
  function copy(node: Node, parent: HTMLElement | DocumentFragment): void {
    if (node.nodeType === Node.TEXT_NODE) {
      parent.append(document.createTextNode(node.textContent ?? ''));
      return;
    }
    if (!(node instanceof Element)) return;
    const name = node.localName.toLowerCase();
    if (['script', 'style', 'noscript', 'template', 'title', 'head', 'svg', 'math'].includes(name)) return;
    if (node instanceof HTMLElement && (node.hidden || node.style.display === 'none' ||
        node.style.visibility === 'hidden' || node.style.opacity === '0')) return;
    if (name === 'img') {
      const src = node.getAttribute('src') ?? '';
      if (node.hasAttribute('data-light-image') || /^data:image\/(?:png|gif|jpe?g|webp|bmp|avif);base64,/i.test(src)) {
        const img = document.createElement('img');
        img.alt = node.getAttribute('alt') ?? '';
        img.src = src;
        if (node.hasAttribute('data-light-image')) img.dataset.lightImage = node.getAttribute('data-light-image')!;
        parent.append(img);
      } else if (node.getAttribute('alt')?.trim()) {
        const note = document.createElement('span');
        note.className = 'blocked';
        note.textContent = '[' + node.getAttribute('alt') + ']';
        parent.append(note);
      }
      return;
    }
    const cell = name === 'td' || name === 'th';
    const tag = name === 'a' && node.hasAttribute('data-light-link') ? 'span' : safeElements.has(name) ? name :
      /^h[1-6]$/.test(name) ? 'h3' :
      cell || ['section', 'article', 'header', 'footer', 'address'].includes(name) ? 'div' : '';
    const dest = tag ? document.createElement(tag) : parent;
    for (const child of node.childNodes) copy(child, dest);
    if (dest !== parent && dest instanceof HTMLElement) {
      if (name === 'a') dest.dataset.lightLink = node.getAttribute('data-light-link')!;
      if (cell) {
        if (!dest.textContent?.trim() && !dest.querySelector('img')) return;
        dest.className = 'cell';
      }
      parent.append(dest);
    }
  }
  copy(body, output);
  if (!output.textContent?.trim() && !output.querySelector('img')) {
    // Algunos clientes ocultan todo el cuerpo hasta que se aplican sus estilos.
    const clone = body.cloneNode(true) as HTMLElement;
    clone.querySelectorAll('style,script,noscript,template,title,svg,math').forEach(n => n.remove());
    const plain = clone.textContent?.trim();
    output.replaceChildren(plain || tr('No hay texto visible. Prueba «Formato original».',
      'No visible text. Try “Original layout”.'));
  }
  reading.replaceChildren(output);
}

function render(doc: MsgDocument, name: string): void {
  current = doc;
  setMessage(doc, name);
  document.querySelector('header')!.scrollTop = 0;
  const { subject, from, recipients, sentDate } = doc.metadata;
  const list = document.querySelector('dl')!;
  function row(key: string, value: string): void {
    if (!value) return;
    const label = document.createElement('dt');
    const text = document.createElement('dd');
    label.textContent = key;
    text.textContent = value;
    list.append(label, text);
  }
  const address = (a: typeof from) => [a.name, a.email && '<' + a.email + '>'].filter(Boolean).join(' ');
  byId('subject').textContent = subject || tr('(sin asunto)', '(no subject)');
  row(tr('De', 'From'), address(from));
  for (const type of ['to', 'cc', 'bcc']) {
    row(type === 'to' ? tr('Para', 'To') : type.toUpperCase(),
      recipients.filter(a => a.type === type).map(address).join(', '));
  }
  if (sentDate && Number.isFinite(Date.parse(sentDate))) row(tr('Fecha', 'Date'), new Date(sentDate).toLocaleString());
  for (const a of doc.attachments.filter(a => !a.isInline)) {
    const chip = document.createElement('span');
    chip.textContent = a.fileName + ' · ' + a.size.toLocaleString() + ' B';
    chip.append(attachmentButton(a.id, a.fileName));
    byId('files').append(chip);
  }
  // El documento se mantiene inerte mientras quitamos también enlaces SVG y mapas.
  const clean = new DOMParser().parseFromString(sanitizeEmailHtml(doc.bodyHtml), 'text/html');
  collectControls(clean);
  for (const node of clean.querySelectorAll('*')) {
    node.removeAttribute('href');
    node.removeAttribute('xlink:href');
    node.removeAttribute('target');
  }
  buildReading(clean.body);
  activateControls();
  setReputation(doc, destinations());
  for (const img of clean.querySelectorAll('img[data-blocked-src]')) {
    img.replaceWith(document.createTextNode(tr('[Imagen remota bloqueada]', '[Remote image blocked]')));
  }
  formatted = `<!doctype html><meta http-equiv="Content-Security-Policy"
    content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
    <style>body{margin:24px;color:#172135;font:15px/1.55 system-ui;overflow-wrap:anywhere}img{max-width:100%}
    mark.__find-active{background:#ff9632;color:black}
    [data-light-link]{cursor:pointer;text-decoration:underline!important;color:#125ac5!important}
    [data-light-link][aria-disabled=true]{cursor:text;text-decoration:underline dotted!important}
    ${routeBadge}
    [data-alert]{color:#973706!important;background:#fff3db!important}img[data-light-image]{cursor:pointer}</style>` +
    clean.head.innerHTML + clean.body.outerHTML;
  showFormat(true);
  byId('landing').hidden = true;
  for (const id of ['open', 'reader', 'close', 'btn-find']) byId(id).hidden = false;
}

function open(files: FileList | File[] | null): void {
  if (!files?.length) return;
  if (files.length !== 1) return reset(tr('Elige un solo correo.', 'Choose one email.'));
  const file = files[0]!;
  if (file.size > 50 * 1024 * 1024) return reset(tr('El archivo supera los 50 MiB.', 'The file exceeds 50 MiB.'));
  reset(tr('Leyendo…', 'Reading…'));
  const failure = tr('No se pudo leer este correo. Prueba con otro archivo.', 'Cannot read this message. Try a different file.');
  try {
    const active = worker = new Worker(workerUrl);
    active.onmessage = async ({ data }: MessageEvent<LoadResult>) => {
      await ready;
      if (worker !== active) return;
      stop();
      if (data.ok) {
        status.textContent = '';
        try { render(data.document, file.name); } catch { reset(failure); }
      }
      else reset(data.error.code === 'encrypted' ? tr('El mensaje está cifrado.', 'This message is encrypted.') : failure);
    };
    active.onerror = () => { if (worker === active) reset(failure); };
    timer = window.setTimeout(() => reset(tr('Se agotó el tiempo de lectura.', 'Reading timed out.')), 30000);
    // Evita depender de que el worker pueda reabrir el File en file:// (WebKit).
    void file.arrayBuffer().then(bytes => {
      if (worker === active) active.postMessage(bytes, [bytes]);
    }).catch(() => { if (worker === active) reset(failure); });
  } catch { reset(failure); }
}

new ResizeObserver(() => {
  frame.style.setProperty('--meta', document.querySelector('header')!.offsetHeight + 'px');
}).observe(document.querySelector('header')!);
byId('choose').onclick = byId('open').onclick = () => picker.click();
byId('close').onclick = () => { reset(); byId('choose').focus(); };
picker.onchange = () => { open(picker.files); picker.value = ''; };
window.ondragover = e => { e.preventDefault(); document.body.classList.add('drag'); };
window.ondragleave = () => document.body.classList.remove('drag');
window.ondrop = e => {
  e.preventDefault();
  document.body.classList.remove('drag');
  open(e.dataTransfer?.files ?? null);
};

desktop?.onFile(file => {
  if (!file) return reset(tr('No se pudo leer el archivo. Máximo 50 MiB.', 'Cannot read file. Maximum 50 MiB.'));
  open([new File([Uint8Array.from(file.bytes)], file.name)]);
});
