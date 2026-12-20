import { parseAuthResults } from '@shared/auth-results';
import { filterHeaders, type ReviewRow } from '@shared/review';
import { MAX_RAW_HEADERS_BYTES, type MsgDocument } from '@shared/types';
import { t } from './i18n';

const api = window.msgEater;
const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const btn = (id: string) => el<HTMLButtonElement>(id);
const label = (key: string) => t('review.' + key);
const PAGE_SIZE = 50;

export function setupReview(current: () => MsgDocument | null): void {
  for (const node of document.querySelectorAll<HTMLElement>('[data-review]')) {
    node.textContent = label(node.dataset.review!);
  }
  for (const button of document.querySelectorAll<HTMLButtonElement>('[data-dismiss]')) {
    button.onclick = () => button.closest('dialog')!.close();
  }
  setupHeaders(current);
  setupBatch();
}

function setupHeaders(current: () => MsgDocument | null): void {
  const dialog = el<HTMLDialogElement>('headers-panel');
  const input = el<HTMLInputElement>('header-search');
  const fields = el('header-fields');
  const copy = btn('copy-headers');
  input.placeholder = label('headerSearch');
  input.setAttribute('aria-label', input.placeholder);

  const update = () => {
    const raw = current()?.rawHeaders ?? '';
    const text = filterHeaders(raw, input.value);
    fields.textContent = text || label(raw ? 'empty' : 'noHeaders');
    copy.disabled = !text;
    copy.textContent = label('copy');
    fields.scrollTop = 0;
  };
  input.oninput = update;
  // Chromium usa Escape para vaciar un campo de búsqueda con texto.
  // En Cabeceras debe volver al mensaje con una sola pulsación.
  input.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || event.isComposing) return;
    event.preventDefault();
    event.stopPropagation();
    dialog.close();
  });
  copy.onclick = () => {
    api.copyText(fields.textContent ?? '');
    copy.textContent = label('copied');
  };
  dialog.onclose = () => {
    fields.replaceChildren();
    el('auth-summary').replaceChildren();
    input.value = '';
  };
  btn('btn-headers').onclick = () => {
    const raw = current()?.rawHeaders ?? '';
    const summary = el('auth-summary');
    summary.replaceChildren();
    for (const auth of parseAuthResults(raw).slice(0, 16)) {
      const item = document.createElement('span');
      item.textContent = auth.mechanism.toUpperCase() + ' · ' + auth.result.slice(0, 32);
      summary.append(item);
    }
    el('header-limit').hidden = raw.length < MAX_RAW_HEADERS_BYTES;
    update();
    dialog.showModal();
    input.focus();
  };
}

function setupBatch(): void {
  const dialog = el<HTMLDialogElement>('review-panel');
  const input = el<HTMLInputElement>('review-search');
  const filter = el<HTMLSelectElement>('review-filter');
  const rows = el('review-rows');
  const scroll = el('review-scroll');
  const progress = el<HTMLProgressElement>('review-progress');
  const status = el('review-status');
  const stop = btn('review-stop');
  const items: ReviewRow[] = [];
  let busy = false, stopped = false, limited = false;
  let total = 0, page = 0, errors = 0, flags = 0;
  let notice = '';
  input.placeholder = label('search');
  input.setAttribute('aria-label', input.placeholder);
  filter.setAttribute('aria-label', label('filter'));

  function matches(item: ReviewRow, query: string): boolean {
    if (query && ![item.file, item.subject, item.from].some(s => s.toLowerCase().includes(query))) return false;
    switch (filter.value) {
      case 'errors': return !!item.error;
      case 'high': return item.high > 0;
      case 'signals': return item.signals > 0;
      case 'attachments': return item.attachments > 0;
      default: return true;
    }
  }

  function row(item: ReviewRow, index: number): HTMLTableRowElement {
    const tr = document.createElement('tr');
    const title = tr.insertCell();
    if (item.error) title.textContent = item.file;
    else {
      const link = document.createElement('button');
      link.textContent = item.subject || t('header.noSubject');
      link.onclick = async () => {
        link.disabled = true;
        try {
          if (await api.openBatch(index)) dialog.close();
          else status.textContent = label('failed');
        } catch { status.textContent = label('failed'); }
        finally { link.disabled = false; }
      };
      const filename = document.createElement('small');
      filename.textContent = item.file;
      title.append(link, filename);
    }
    tr.insertCell().textContent = item.from || '—';
    tr.insertCell().textContent = item.error ? '—' : String(item.attachments);
    const result = tr.insertCell();
    if (item.error) {
      result.textContent = item.error === 'timeout' ? label('timeout') :
        item.error === 'not-cfbf' ? label('invalid') : t('error.' + item.error, {detail: '—'});
    } else {
      result.textContent = item.signals ? t('review.flagged', { n: item.signals }) : label('none');
      if (item.high) {
        result.dataset.high = '';
        result.textContent += ' · ' + label('high') + ' (' + item.high + ')';
      }
      if (item.kinds?.length) {
        const kinds = document.createElement('small');
        kinds.textContent = item.kinds.map(k => label(k)).join(' · ');
        result.append(kinds);
      }
    }
    return tr;
  }

  function render(): void {
    for (const id of ['review-pick', 'review-folder']) btn(id).disabled = busy;
    for (const id of ['review-clear', 'review-save']) btn(id).disabled = busy || !items.length;
    stop.hidden = !busy || !total;
    progress.max = total || 1;
    progress.value = items.length;
    const counts = total ? t('review.counts', { n: items.length, total, errors, flags }) : '';
    status.textContent = [notice, stopped ? label('stopped') : '', counts, limited ? label('limited') : ''].filter(Boolean).join(' · ');

    const query = input.value.toLowerCase().trim();
    const indexes: number[] = [];
    items.forEach((item, i) => { if (matches(item, query)) indexes.push(i); });
    const start = page * PAGE_SIZE;
    const visible = indexes.slice(start, start + PAGE_SIZE);
    rows.replaceChildren(...visible.map(i => row(items[i]!, i)));
    el('review-none').hidden = !!indexes.length;
    el('review-none').textContent = items.length ? label('empty') : busy ? '…' : total ? '' : label('ready');
    el('review-pages').hidden = indexes.length <= PAGE_SIZE;
    el('review-range').textContent = (start + 1) + '–' + (start + visible.length) + ' / ' + indexes.length;
    btn('review-prev').disabled = !start;
    btn('review-next').disabled = start + visible.length >= indexes.length;
  }

  function reset(): void {
    items.length = page = total = errors = flags = 0;
    limited = stopped = false;
    input.value = notice = '';
    filter.value = 'all';
    scroll.scrollTop = 0;
  }
  async function choose(folder: boolean): Promise<void> {
    if (busy) return;
    busy = true;
    render();
    try {
      const selection = await api.selectBatch(folder);
      if (!selection) return;
      reset();
      total = selection.count;
      limited = selection.limited;
      if (!total) notice = label('noFiles');
      render();
      let lastUpdate = performance.now();
      while (items.length < total && !stopped) {
        const item = await api.nextBatch();
        if (!item) break;
        items.push(item);
        if (item.error) errors++;
        if (item.signals) flags++;
        if (performance.now() - lastUpdate > 250) {
          render();
          lastUpdate = performance.now();
        }
      }
    } catch {
      notice = label('failed');
      await api.stopBatch();
    } finally {
      busy = false;
      render();
    }
  }
  btn('review-pick').onclick = () => void choose(false);
  btn('review-folder').onclick = () => void choose(true);
  btn('review-clear').onclick = () => { void api.clearBatch(); reset(); render(); };
  stop.onclick = () => { stopped = true; void api.stopBatch(); };
  btn('review-save').onclick = async () => {
    try { if (await api.saveBatch()) notice = label('saved'); }
    catch { notice = label('failed'); }
    render();
  };
  input.oninput = filter.onchange = () => { page = 0; scroll.scrollTop = 0; render(); };
  btn('review-prev').onclick = () => { page--; scroll.scrollTop = 0; render(); };
  btn('review-next').onclick = () => { page++; scroll.scrollTop = 0; render(); };
  btn('btn-review').onclick = btn('review-welcome').onclick = () => {
    render();
    dialog.showModal();
  };
}
