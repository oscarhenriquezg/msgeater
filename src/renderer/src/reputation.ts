import type { MsgDocument } from '@shared/types';
import type { inspectLink } from '@shared/light-links';

type Destination = NonNullable<ReturnType<typeof inspectLink>>;
type Hash = { id: number; sha256: string };
const tr = (es: string, en: string) => document.documentElement.lang === 'es' ? es : en;
const byId = (id: string) => document.getElementById(id)!;
let openWeb: (url: string) => void | Promise<boolean>;
let hashes: () => Promise<Hash[]>;
let active: MsgDocument | null = null;
let links: Destination[] = [];
let cache: Promise<Hash[]> | undefined;

function button(text: string, click: () => void) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'btn';
  b.textContent = text;
  b.onclick = click;
  return b;
}

export function initReputation(open: typeof openWeb, load?: typeof hashes): void {
  openWeb = open;
  hashes = load ?? (async () => active?.attachments.flatMap(a => a.sha256 ? [{ id:a.id, sha256:a.sha256 }] : []) ?? []);
  const entry = button('VirusTotal', () => void showList());
  entry.id = 'vt-open';
  byId('reader-status').insertBefore(entry, byId('privacy'));
  document.body.insertAdjacentHTML('beforeend', `
    <dialog class="security-dialog" id="vt-list" aria-labelledby="vt-title">
      <h3 id="vt-title">VirusTotal · ${tr('Adjuntos y enlaces','Attachments and links')}</h3>
      <p>${tr('Los hashes SHA-256 se calculan en este equipo. Elige un elemento para revisar qué compartir.', 'SHA-256 hashes are calculated locally. Choose an item to review what to share.')}</p>
      <div id="vt-items"></div>
      <form method="dialog"><button class="btn" autofocus>${tr('Cerrar','Close')}</button></form>
    </dialog>
    <dialog class="security-dialog" id="vt-confirm" aria-labelledby="vt-heading">
      <h3 id="vt-heading"></h3>
      <p id="vt-warning"></p>
      <textarea id="vt-value" dir="ltr" readonly aria-labelledby="vt-heading"></textarea>
      <p id="vt-status" role="status"></p>
      <form method="dialog">
        <button class="btn" autofocus>${tr('Volver','Back')}</button>
        <button class="btn" type="button" id="vt-copy">${tr('Copiar','Copy')}</button>
        <button class="btn primary" type="button" id="vt-go"></button>
      </form>
    </dialog>`);
  byId('vt-copy').onclick = async () => {
    const field = byId('vt-value') as HTMLTextAreaElement;
    field.select();
    try {
      if (!document.execCommand('copy')) await navigator.clipboard.writeText(field.value);
      byId('vt-status').textContent = tr('Copiado','Copied');
    } catch { byId('vt-status').textContent = tr('Usa Ctrl/Cmd+C para copiar.', 'Press Ctrl/Cmd+C to copy.'); }
  };
}

export function setReputation(doc: MsgDocument | null, destinations: Destination[] = []): void {
  for (const id of ['vt-confirm','vt-list']) (byId(id) as HTMLDialogElement).close();
  byId('vt-items').replaceChildren();
  (byId('vt-value') as HTMLTextAreaElement).value = '';
  byId('vt-go').onclick = null;
  if (doc !== active) cache = undefined;
  active = doc;
  links = destinations;
  byId('vt-open').hidden = !doc?.attachments.length && !links.length;
}

export function reputationButton(value: string, file: boolean): HTMLButtonElement {
  const btn = button('VirusTotal', () => preview(value, file));
  btn.classList.add('vt-link');
  return btn;
}

export function attachmentButton(id: number, name: string): HTMLButtonElement {
  const btn = button('SHA-256', async () => {
    const doc = active;
    if (!doc || btn.disabled) return;
    btn.disabled = true;
    btn.textContent = '…';
    try {
      const result = await (cache ??= hashes());
      const hash = result.find(h => h.id === id)?.sha256;
      if (doc !== active || !btn.isConnected) return;
      if (hash) preview(hash, true);
      else void showList();
    } catch {
      if (active === doc) { cache = undefined; void showList(); }
    } finally {
      btn.disabled = false;
      btn.textContent = 'SHA-256';
    }
  });
  btn.title = 'SHA-256 · VirusTotal · ' + name;
  btn.ariaLabel = btn.title;
  btn.addEventListener('click', e => e.stopPropagation());
  return btn;
}

function preview(value: string, file: boolean) {
  if (file && !/^[a-f0-9]{64}$/i.test(value)) return;
  byId('vt-heading').textContent = file ? 'VirusTotal · SHA-256' : 'VirusTotal · URL';
  byId('vt-warning').textContent = file
    ? tr('Al consultar, VirusTotal recibirá solo esta huella del adjunto. Puede identificar el archivo y quedar disponible para la comunidad. No se subirá su contenido. Si no hay informe, el resultado es desconocido.',
      'The lookup shares only this attachment fingerprint with VirusTotal. It can identify the file and may be shared with the community. No file is uploaded. A missing report means the result is unknown.')
    : tr('Copia la URL y pégala en el formulario de VirusTotal solo si puedes compartirla. Puede hacerse pública. Revisa tokens, datos personales y enlaces internos. Abriremos el formulario vacío.',
      'Copy and paste this URL into VirusTotal only if you can share it. It may become public. Check for tokens, personal data and internal links. We open a blank form.');
  (byId('vt-value') as HTMLTextAreaElement).value = value;
  byId('vt-status').textContent = '';
  byId('vt-go').textContent = file ? tr('Consultar SHA-256','Look up SHA-256') : tr('Abrir formulario','Open form');
  byId('vt-go').onclick = async () => {
    const target = 'https://www.virustotal.com/gui/' + (file ? 'file/' + value + '/detection' : 'home/url');
    try {
      if (await openWeb(target) === false) throw new Error();
    } catch { byId('vt-status').textContent = tr('No se pudo abrir VirusTotal.', 'Could not open VirusTotal.'); }
  };
  (byId('vt-confirm') as HTMLDialogElement).showModal();
}

async function showList() {
  const doc = active;
  if (!doc) return;
  const list = byId('vt-items');
  const files = document.createElement('div');
  list.replaceChildren(files);
  if (doc.attachments.length) files.textContent = tr('Calculando SHA-256…','Calculating SHA-256…');
  const urls = new Set(links.map(l => l.destination ?? l.url));
  for (const url of urls) {
    const row = button(new URL(url).hostname, () => preview(url, false));
    row.title = url;
    const code = document.createElement('code');
    code.textContent = url;
    row.append(code);
    list.append(row);
  }
  (byId('vt-list') as HTMLDialogElement).showModal();
  if (!doc.attachments.length) return;
  let result: Hash[] = [];
  try { result = await (cache ??= hashes()); }
  catch { if (active === doc) cache = undefined; }
  if (doc !== active || !files.isConnected) return;
  const ids = new Map(result.map(h => [h.id,h.sha256]));
  files.replaceChildren();
  for (const a of doc.attachments) {
    const hash = ids.get(a.id);
    const row = button(a.fileName, () => hash && preview(hash, true));
    const code = document.createElement('code');
    code.textContent = hash || tr('SHA-256 no disponible','SHA-256 unavailable');
    row.disabled = !hash;
    row.append(code);
    files.append(row);
  }
}
