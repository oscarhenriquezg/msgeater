import { domainName, outlook, validRules, type Rule, type RulesApi } from '@shared/redirects';
import type { inspectLink } from '@shared/light-links';

type Link = NonNullable<ReturnType<typeof inspectLink>>;
const tr = (es: string, en: string) => document.documentElement.lang === 'es' ? es : en;
const get = (id: string) => document.getElementById(id)!;
export let rules: Rule[] = [];
const key = 'msgeater.redirects.v1';
const browser: RulesApi = {
  async getRules() { return JSON.parse(localStorage.getItem(key) ?? '[]'); },
  async saveRules(data) { localStorage.setItem(key, JSON.stringify(data)); return true; }
};

// El mismo distintivo en ambos marcos de correo. Sin fuentes ni imágenes remotas.
export const routeBadge = `[data-redirect-ok]::after {
  content:'↗'; display:inline-block; margin-inline-start:4px; vertical-align:middle;
  text-align:center; width:17px; height:19px; font:bold 13px/16px system-ui;
  color:white!important; background:#086858!important;
  clip-path:polygon(50% 0,100% 15%,94% 65%,75% 85%,50% 100%,25% 85%,6% 65%,0 15%);
}`;

export function warningNeeded(link: Link) {
  return !!(link.unresolved || link.mismatch || link.lookalike);
}

export function routeInfo(link: Link): string {
  if (!link.via.length) return '';
  return tr('Intermediario autorizado por ti', 'Intermediary you authorized') + ' · ' +
    link.via.join(' → ') + '\n' + (link.destination ?? tr('Destino sin verificar', 'Unverified destination'));
}

export function markRoute(node: Element, link: Link) {
  // Ignorar atributos similares procedentes del HTML del remitente.
  const recognized = link.via.length > 0 && !warningNeeded(link);
  node.toggleAttribute('data-redirect-ok', recognized);
  if (link.via.length) node.setAttribute('title', routeInfo(link));
}

export function offerRule(link?: Link) {
  const b = get('offer-rule');
  const url = link && new URL(link.url);
  const host = url?.hostname ?? '';
  b.hidden = !url || !!link?.via.length || url.protocol !== 'https:' || !!url.port || !domainName(host) ||
    !url.search || rules.some(r => r.domain === host);
  b.onclick = () => openRules(host);
}

function openRules(host = '') {
  const dialog = get('redirect-dialog') as HTMLDialogElement;
  const field = get('rule-domain') as HTMLInputElement;
  const param = get('rule-param') as HTMLInputElement;
  field.value = host;
  param.value = 'url';
  get('rule-feedback').textContent = '';
  const json = get('rule-json') as HTMLTextAreaElement | null;
  if (json) json.value = '';
  draftBase = rules;
  draft = rules.map(rule => ({...rule}));
  render();
  dialog.showModal();
  field.focus();
}

let draftBase: Rule[] = [];
let draft: Rule[] = [];
function render() {
  const list = get('rule-list');
  list.replaceChildren();
  if (!draft.length) list.textContent = tr('Aún no has autorizado ningún dominio.', 'No domains authorized yet.');
  for (const rule of draft) {
    const item = document.createElement('div');
    const label = document.createElement('label');
    const toggle = document.createElement('input');
    toggle.type = 'checkbox';
    toggle.checked = rule.enabled;
    toggle.onchange = () => { rule.enabled = toggle.checked; };
    label.append(toggle, rule.domain + ' · ' + rule.param);
    const remove = document.createElement('button');
    remove.textContent = tr('Eliminar', 'Remove');
    remove.onclick = () => { draft = draft.filter(r => r !== rule); render(); };
    item.append(label,remove);
    list.append(item);
  }
}

export async function initRedirects(api: RulesApi | undefined, changed: () => void, full = false) {
  const store = api?.getRules ? api : browser;
  const title = tr('Redirecciones de confianza', 'Trusted redirects');
  document.body.insertAdjacentHTML('beforeend', `
    <dialog class="security-dialog" id="redirect-dialog" aria-labelledby="rule-title">
      <h3 id="rule-title">${title}</h3>
      <p>${tr('Autoriza solo intermediarios HTTPS que conozcas. Comparamos el dominio mostrado con el destino declarado en la URL, sin visitar la web. No verificamos el sitio ni seguimos redirecciones reales.',
        'Only authorize known HTTPS intermediaries. We compare the displayed domain with the destination declared in the URL, without visiting the site. We cannot verify the site or follow live redirects.')}</p>
      <div id="rule-list"></div>
      <form id="rule-add">
        <label>${tr('Dominio exacto','Exact domain')}<input required id="rule-domain" maxlength="261" placeholder="nam01.safelinks.protection.outlook.com" spellcheck="false"></label>
        <label>${tr('Parámetro','Parameter')}<input id="rule-param" required maxlength="40" value="url" spellcheck="false"></label>
        <button class="btn">${tr('Agregar','Add')}</button>
      </form>
      <button id="outlook-rule">${tr('Usar todas las regiones de Safe Links','Use all Safe Links regions')}</button>
      <p id="rule-feedback" role="status"></p>
      ${full ? `<details><summary>${tr('Importar o exportar reglas en JSON','Import or export JSON rules')}</summary>
        <textarea id="rule-json" aria-label="JSON"></textarea>
        <button id="rule-export">${tr('Exportar al cuadro','Export to field')}</button>
        <button id="rule-import">${tr('Reemplazar borrador','Replace draft')}</button></details>` : ''}
      <div class="rule-actions"><button id="rule-cancel">${tr('Cancelar','Cancel')}</button>
        <button class="primary" id="rule-save">${tr('Guardar cambios','Save changes')}</button></div>
    </dialog>`);
  const entry = document.createElement('button');
  entry.className = 'btn';
  entry.id = 'redirect-settings';
  entry.textContent = full ? title : tr('Redirecciones','Redirects');
  entry.title = title;
  entry.onclick = () => openRules();
  (full ? get('more-panel') : get('reader-status')).append(entry);
  const offer = document.createElement('button');
  offer.hidden = true;
  offer.id = 'offer-rule';
  offer.textContent = tr('Agregar intermediario…','Add intermediary…');
  get('notice').append(offer);
  const dialog = get('redirect-dialog') as HTMLDialogElement;
  const field = get('rule-domain') as HTMLInputElement;
  const param = get('rule-param') as HTMLInputElement;
  const feedback = get('rule-feedback');
  const invalid = tr('Revisa el dominio y el parámetro. Máximo 100 dominios sin repetir.','Check the domain and parameter. Up to 100 unique domains.');
  function add() {
    const domain = domainName(field.value);
    const next = [...draft, {domain, param:param.value.trim(), enabled:true}];
    if (!validRules(next)) { feedback.textContent = invalid; return false; }
    draft = next;
    field.value = '';
    param.value = 'url';
    feedback.textContent = tr('Revisa la lista y guarda los cambios.', 'Review the list and save your changes.');
    render();
    return true;
  }
  get('rule-add').onsubmit = e => { e.preventDefault(); add(); };
  get('outlook-rule').onclick = () => { field.value = outlook; param.value = 'url'; add(); };
  get('rule-cancel').onclick = () => dialog.close();
  if (full) {
    const json = get('rule-json') as HTMLTextAreaElement;
    get('rule-export').onclick = () => { json.value = JSON.stringify(draft,null,2); json.select(); };
    get('rule-import').onclick = () => {
      try {
        const data = JSON.parse(json.value);
        if (!validRules(data)) throw new Error();
        draft = data;
        field.value = '';
        feedback.textContent = tr('Revisa las reglas antes de guardar.', 'Review the rules before saving.');
        render();
      } catch { feedback.textContent = tr('Lista JSON no válida.', 'Invalid JSON list.'); }
    };
  }
  get('rule-save').onclick = async () => {
    if (field.value.trim() && !add()) return;
    const next = draft.map(r => ({...r}));
    try {
      if (!await store.saveRules(next, draftBase)) throw new Error();
      rules = next;
      dialog.close();
      changed();
    } catch { feedback.textContent = tr('No se pudieron guardar las reglas.', 'Could not save rules.'); }
  };
  store.onRulesChanged?.(async () => {
    try { rules = await store.getRules(); } catch { rules = []; }
    if (dialog.open) {
      draftBase = rules;
      draft = rules.map(rule => ({...rule}));
      render();
      feedback.textContent = tr('Otra ventana actualizó la lista. Revisa los cambios antes de guardar.',
        'Another window updated the list. Review the changes before saving.');
    }
    changed();
  });
  try {
    const saved = await store.getRules();
    if (validRules(saved)) rules = saved;
  } catch { rules = []; }
}
