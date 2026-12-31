import { renderAddress } from './link-address';
import { reputationButton } from './reputation';
import { rules, markRoute, warningNeeded } from './redirects';
import { setImages, showRisks } from './reader';
import { inspectLink, webUrl, type LightBridge } from '@shared/light-links';

export const desktop = (window as Window & { lightDesktop?: LightBridge }).lightDesktop;
const tr = (es: string, en: string) => /^es/i.test(navigator.language) ? es : en;
const el = (id: string) => document.getElementById(id)!;
const dialog = (id: string) => el(id) as HTMLDialogElement;
const linksOn = el('links-on') as HTMLInputElement;
const selectAll = el('select-all') as HTMLInputElement;
const download = el('download') as HTMLButtonElement;
const images = el('images') as HTMLButtonElement;
const frame = el('formatted') as HTMLIFrameElement;
const imageDialog = dialog('remote-dialog');
const leaveDialog = dialog('leave-dialog');
type Destination = NonNullable<ReturnType<typeof inspectLink>>;
type ImageInfo = { url: string; alt: string; data?: string };
let links: Destination[] = [];
export const destinations = () => links;
let resources: ImageInfo[] = [];
let pending: Destination | null = null;
let epoch = 0;
let loading = false;
let used = 0;
const maxTotal = 24 * 1024 * 1024;

el('image-title').textContent = tr('Elegir imágenes remotas', 'Choose remote images');
el('image-warning').textContent = tr(
  'Las descargas pueden revelar tu dirección IP y confirmar que abriste el correo. La selección se aplica solo a este mensaje.',
  'Downloads may reveal your IP address and confirm that you opened the email. This choice applies to this message only.');
el('all-label').textContent = tr('Seleccionar todas las disponibles', 'Select all available images');
el('leave-title').textContent = tr('¿Abrir en el navegador?', 'Open in browser?');
el('leave-note').textContent = tr('Comprueba el dominio subrayado antes de continuar.', 'Check the underlined domain before continuing.');
el('visit').textContent = tr('Abrir enlace', 'Open link');
el('format-note').textContent = tr('En este navegador, usa «Ver enlaces» para abrir un destino en esta vista.',
  'In this browser, use “View links” to open a destination in this view.');
el('risks-note').textContent = tr('El texto visible y el destino pueden diferir. Estas señales no determinan si el sitio es legítimo.',
  'Link text and destination can differ. These signals do not establish whether a site is legitimate.');
el('dismiss').textContent = tr('Cerrar', 'Close');
el('dismiss').onclick = () => dialog('risk-dialog').close();
for (const button of document.querySelectorAll<HTMLButtonElement>('[data-cancel]')) {
  button.textContent = tr('Cancelar', 'Cancel');
  button.onclick = () => button.closest('dialog')?.close();
}

function report(message = ''): void {
  el('action-state').textContent = message;
  el('action-state').hidden = !message;
}

function warning(link: Destination): string {
  const reasons = [];
  if (link.unresolved) reasons.push(tr('Destino sin verificar.', 'Unverified destination.'));
  if (link.mismatch) reasons.push(tr('El texto muestra ', 'The text shows ') + link.shown +
    tr(' y el destino es ', ' but the destination is ') + link.real + '.');
  if (link.lookalike) reasons.push(tr('Posible imitación con caracteres similares en ', 'Possible lookalike characters in ') + link.lookalike + '.');
  return reasons.join(' ');
}

function confirmLink(index: number): void {
  const link = links[index];
  if (!link || !linksOn.checked) return;
  pending = link;
  el('link-warning').hidden = !warning(link);
  el('link-warning').textContent = warning(link);
  renderAddress(el('link-address'), link, el('link-host'));
  leaveDialog.showModal();
  leaveDialog.querySelector('button')?.focus();
}

el('visit').onclick = () => {
  const url = pending?.url;
  leaveDialog.close();
  if (!url || !linksOn.checked) return;
  if (desktop) {
    const original = epoch;
    void desktop.openExternal(url).then(ok => {
      if (!ok && original === epoch) report(tr('No se pudo abrir el enlace.', 'Could not open the link.'));
    });
  } else {
    window.open(url, '_blank', 'noopener,noreferrer');
  }
};
leaveDialog.onclose = () => { pending = null; };

const wired = new WeakSet<HTMLElement>();
function wireLinks(root: HTMLElement | Document): void {
  for (const node of root.querySelectorAll<HTMLElement>('[data-light-link]')) {
    const index = Number(node.dataset.lightLink);
    const link = links[index];
    if (!link) continue;
    const reason = warning(link);
    node.title = (reason ? reason + '\n' : '') + link.url;
    markRoute(node, link);
    node.setAttribute('role', 'link');
    node.setAttribute('aria-disabled', String(!linksOn.checked));
    node.tabIndex = linksOn.checked ? 0 : -1;
    node.toggleAttribute('data-alert', !!reason);
    if (wired.has(node)) continue;
    wired.add(node);
    node.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); confirmLink(index); });
    node.addEventListener('keydown', e => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); confirmLink(index); }
    });
  }
}

function syncLinks(): void {
  updateFormatNote();
  el('link-label').textContent = tr('Habilitar enlaces', 'Enable links');
  wireLinks(el('reading'));
  if (frame.contentDocument) wireLinks(frame.contentDocument);
}
linksOn.onchange = syncLinks;
el('destinations').onclick = () => listLinks(false);
export function listLinks(riskyOnly: boolean): void {
  el('risks-title').textContent = riskyOnly ? tr('Enlaces que conviene revisar', 'Links worth checking') :
    tr('Enlaces del correo', 'Message links');
  const list = el('suspects');
  list.replaceChildren();
  for (const [index, link] of links.entries()) {
    if (riskyOnly && !warning(link)) continue;
    const item = document.createElement('section');
    const reason = document.createElement('p');
    reason.textContent = warning(link) || new URL(link.url).host;
    if (warning(link)) reason.className = 'risk';
    const url = document.createElement('code');
    url.className = 'preview-url';
    renderAddress(url, link);
    item.append(reason, url);
    if (linksOn.checked) {
      const review = document.createElement('button');
      review.textContent = tr('Revisar y abrir…', 'Review and open…');
      review.onclick = () => { dialog('risk-dialog').close(); confirmLink(index); };
      item.append(review);
    }
    item.append(reputationButton(link.destination ?? link.url, false));
    list.append(item);
  }
  dialog('risk-dialog').showModal();
}

function updateButton(): void {
  const remaining = resources.filter(r => !r.data).length;
  setImages(remaining);
  images.hidden = !resources.length;
  images.disabled = loading || !remaining;
  images.textContent = loading ? tr('Cargando…', 'Loading…') : remaining
    ? tr('Elegir imágenes', 'Choose images') + ' (' + remaining + ')'
    : tr('Imágenes cargadas', 'Images loaded');
}

function selectImage(e: MouseEvent): void {
  e.preventDefault();
  e.stopPropagation();
  images.click();
}
function placeImages(root: HTMLElement | Document): void {
  for (const node of root.querySelectorAll<HTMLImageElement>('img[data-light-image]')) {
    const item = resources[Number(node.dataset.lightImage)];
    if (!item) continue;
    if (item.data) {
      node.src = item.data;
      node.removeAttribute('data-light-image');
      node.removeAttribute('title');
      node.removeEventListener('click', selectImage);
    } else {
      node.title = tr('Imagen bloqueada · ', 'Blocked image · ') + new URL(item.url).hostname;
      node.addEventListener('click', selectImage);
    }
  }
}

let directLinks = true;
export function updateFormatNote(): void {
  el('format-note').hidden = directLinks || frame.hidden || !links.length || !linksOn.checked;
}
frame.onload = () => {
  if (frame.contentDocument) {
    // WebKit limita también los listeners del visor en marcos sin scripts.
    // Comprobar sin navegar y ofrecer la lista externa sin relajar el sandbox.
    const probe = frame.contentDocument.createElement('span');
    directLinks = false;
    probe.addEventListener('light-probe', () => { directLinks = true; });
    probe.dispatchEvent(new Event('light-probe'));
    updateFormatNote();
    wireLinks(frame.contentDocument);
    placeImages(frame.contentDocument);
  }
};

function choices(): HTMLInputElement[] {
  return [...el('choices').querySelectorAll<HTMLInputElement>('input:not(:disabled)')];
}
function count(): void {
  const inputs = choices();
  const n = inputs.filter(i => i.checked).length;
  selectAll.checked = !!n && n === inputs.length;
  selectAll.indeterminate = !!n && n !== inputs.length;
  selectAll.disabled = !inputs.length;
  download.disabled = !n;
  download.textContent = tr('Cargar selección', 'Load selected') + ' (' + n + ')';
}
selectAll.onchange = () => {
  for (const input of choices()) input.checked = selectAll.checked;
  count();
};
images.onclick = () => {
  const list = el('choices');
  list.replaceChildren();
  resources.forEach(({url, alt, data}, index) => {
    if (data) return;
    const parsed = new URL(url);
    const label = document.createElement('label');
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.value = String(index);
    input.disabled = !desktop || parsed.protocol !== 'https:' || !!parsed.port;
    input.onchange = count;
    const text = document.createElement('span');
    const title = document.createElement('strong');
    title.textContent = parsed.host;
    const detail = document.createElement('small');
    detail.textContent = (alt ? alt.slice(0, 80) + ' · ' : '') + url;
    detail.title = url;
    text.append(title, detail);
    label.append(input, text);
    list.append(label);
  });
  el('remote-summary').textContent = desktop
    ? tr('Solo HTTPS público. Hasta 5 MiB por imagen, sin redirecciones.', 'Public HTTPS only. Up to 5 MiB per image, no redirects.')
    : tr('La descarga selectiva requiere la aplicación de escritorio.', 'Selective downloads require the desktop app.');
  count();
  imageDialog.showModal();
};
download.onclick = async () => {
  if (!desktop || loading) return;
  const selected = choices().filter(i => i.checked).map(i => resources[Number(i.value)]!);
  if (!selected.length) return;
  imageDialog.close();
  const original = epoch;
  let loaded = 0;
  loading = true;
  updateButton();
  for (const item of selected) {
    if (original !== epoch || used >= maxTotal) break;
    const data = await desktop.image(item.url).catch(() => null);
    if (original !== epoch) return;
    if (!data || used + data.length > maxTotal) continue;
    item.data = data;
    used += data.length;
    loaded++;
    placeImages(el('reading'));
    if (frame.contentDocument) placeImages(frame.contentDocument);
  }
  if (original !== epoch) return;
  loading = false;
  updateButton();
  report(tr('Imágenes cargadas', 'Images loaded') + ' · ' + loaded + ' / ' + selected.length +
    (loaded < selected.length ? tr(' · Algunas imágenes no estaban disponibles o excedieron los límites.', ' · Some images were unavailable or over the limit.') : ''));
};

export function clearControls(): void {
  epoch++;
  desktop?.cancelImages();
  for (const d of document.querySelectorAll('dialog')) d.close();
  for (const id of ['suspects', 'choices', 'link-address', 'link-host', 'link-warning']) el(id).replaceChildren();
  pending = null;
  resources = [];
  links = [];
  used = 0;
  loading = false;
  linksOn.checked = false;
  el('notice').hidden = true;
  report();
}

// Primero se capturan los destinos, luego el lector elimina todos los href.
// Sólo los índices de estas tablas se trasladan a las dos vistas.
export function collectControls(doc: Document): void {
  for (const node of doc.querySelectorAll('[data-light-link],[data-light-image],[data-alert],[data-redirect-ok]')) {
    for (const attr of ['data-light-link', 'data-light-image', 'data-alert', 'data-redirect-ok']) node.removeAttribute(attr);
  }
  for (const a of doc.querySelectorAll('a[href]')) {
    const link = inspectLink(a.getAttribute('href')!, a.textContent?.trim() || a.querySelector('img')?.alt || '', rules);
    if (link) a.setAttribute('data-light-link', String(links.push(link) - 1));
  }
  const indexes = new Map<string, number>();
  for (const img of doc.querySelectorAll('img')) {
    const source = img.getAttribute('data-blocked-src') || img.getAttribute('src') || '';
    const url = webUrl(source);
    if (!url) continue;
    let index = indexes.get(url.href);
    if (index === undefined) {
      index = resources.push({url:url.href, alt:img.getAttribute('alt') ?? ''}) - 1;
      indexes.set(url.href, index);
    }
    img.setAttribute('data-light-image', String(index));
    img.removeAttribute('data-blocked-src');
    img.removeAttribute('title');
    img.setAttribute('src', 'data:image/svg+xml,' + encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" width="148" height="26"><rect width="148" height="26" rx="5" fill="#e8eef8"/><text x="74" y="17" text-anchor="middle" font-family="sans-serif" font-size="12" fill="#30568a">' +
      tr('Imagen bloqueada','Image blocked') + '</text></svg>'));
  }
  el('destinations').hidden = !links.length;
  el('destinations').textContent = tr('Ver enlaces', 'View links') + ' (' + links.length + ')';
  showRisks(links.filter(warningNeeded));
  updateButton();
}

export function refreshLinks() {
  links = links.map(link => inspectLink(link.url, link.shown, rules)!);
  showRisks(links.filter(warningNeeded));
  syncLinks();
}

export function activateControls(): void {
  syncLinks();
  placeImages(el('reading'));
}
