import type { AssociationApi, AssociationStatus } from '@shared/associations';

const tr = (es: string, en: string) => document.documentElement.lang === 'es' ? es : en;
const get = (id: string) => document.getElementById(id)!;
const types = ['msg','eml','emlx'];

export function setupAssociations(api: AssociationApi, edition: 'Light' | 'Full') {
  const name = 'MsgEater ' + edition;
  const title = tr('Asociar archivos', 'Associate files');
  const cancel = tr('Cancelar', 'Cancel');
  const close = tr('Cerrar', 'Close');
  const intro = tr(`Elige qué archivos abrir con ${name} al hacer doble clic. Los demás conservarán su visor actual.`,
    `Choose which files to open with ${name} on double-click. Other formats keep their current viewer.`);
  document.body.insertAdjacentHTML('beforeend', `
    <dialog id="associate-dialog" class="security-dialog" aria-labelledby="associate-title">
      <h3 id="associate-title">${title} · ${name}</h3>
      <p id="associate-intro"></p>
      <div id="associate-types">
        ${types.map((ext,i) => `<label><input type="checkbox" value="${ext}">
          <b>.${ext}</b> ${['Outlook',tr('Correo estándar','Standard email'),'Apple Mail'][i]}<small></small></label>`).join('')}
      </div>
      <p id="associate-status" role="status"></p>
      <div class="rule-actions">
        <button id="btn-associate-cancel" autofocus>${cancel}</button>
        <button id="btn-associate-confirm" class="primary">${tr('Asociar seleccionados','Associate selected')}</button>
      </div>
    </dialog>`);
  const dialog = get('associate-dialog') as HTMLDialogElement;
  const confirm = get('btn-associate-confirm') as HTMLButtonElement;
  const back = get('btn-associate-cancel') as HTMLButtonElement;
  const result = get('associate-status');
  const boxes = [...dialog.querySelectorAll<HTMLInputElement>('input')];
  let busy = false;
  const chosen = () => boxes.filter(b => !b.disabled && b.checked).map(b => b.value);
  function update() {
    confirm.disabled = busy || chosen().length === 0;
  }
  function display(status: AssociationStatus) {
    const mac = status.platform === 'darwin';
    const fallback = mac
      ? tr(`En Finder, selecciona un archivo y pulsa ⌘I. En «Abrir con», elige ${name} y pulsa «Cambiar todo…». Repite para cada extensión.`,
        `In Finder, select a file and press ⌘I. Under “Open with”, choose ${name} and click “Change All…”. Repeat for each extension.`)
      : tr('Usa el menú «Abrir con» del gestor de archivos para elegir el visor predeterminado.',
        'Use “Open with” in your file manager to select the default viewer.');
    get('associate-intro').textContent = status.available ? intro + (mac
      ? tr(' macOS puede pedirte confirmación.', ' macOS may ask for confirmation.') : '') : fallback;
    for (const box of boxes) {
      const associated = status.associated.includes(box.value);
      box.checked = associated;
      box.disabled = associated || !status.available;
      box.parentElement!.querySelector('small')!.textContent = associated ? tr('Ya asociado','Already associated') : '';
    }
    confirm.hidden = !status.available || boxes.every(b => b.disabled);
    back.textContent = confirm.hidden ? close : cancel;
    result.textContent = '';
    if (status.available && confirm.hidden) result.textContent = tr('Los tres formatos ya usan este visor.', 'All three formats use this viewer.');
  }
  async function refresh(requested: string[] = []) {
    busy = true;
    back.disabled = !!requested.length;
    confirm.disabled = true;
    for (const box of boxes) box.disabled = true;
    result.textContent = requested.length ? tr('Aplicando cambios…','Applying changes…') : tr('Comprobando asociaciones…','Checking associations…');
    try {
      const status = await (requested.length ? api.associateTypes(requested) : api.associationStatus());
      display(status);
      if (requested.length) {
        const failed = requested.filter(ext => !status.associated.includes(ext));
        result.textContent = failed.length
          ? tr('No se pudo confirmar la asociación de ', 'Could not verify the association for ') + failed.map(ext => '.' + ext).join(', ') +
            (status.platform === 'darwin' ? tr('. Prueba desde Finder con ⌘I → Abrir con → Cambiar todo…', '. Try Finder → Get Info → Open with → Change All…') : '.')
          : tr('Asociados con ', 'Associated with ') + name + ' · ' + requested.map(ext => '.' + ext).join(', ');
        back.textContent = close;
      }
    } catch {
      result.textContent = tr('No se pudieron comprobar las asociaciones. Vuelve a intentarlo.', 'Could not check associations. Please try again.');
      back.textContent = close;
    } finally {
      busy = false;
      back.disabled = false;
      update();
    }
  }
  function open() {
    if (dialog.open || busy || document.querySelector('dialog[open]')) return;
    get('associate-intro').textContent = intro;
    for (const box of boxes) box.checked = false;
    dialog.showModal();
    void refresh();
  }
  dialog.oncancel = e => { if (back.disabled) e.preventDefault(); };
  back.onclick = () => dialog.close();
  confirm.onclick = () => { if (chosen().length) void refresh(chosen()); };
  dialog.onchange = update;
  for (const id of ['associate-welcome','btn-associate']) {
    get(id).textContent = title;
    get(id).hidden = false;
    get(id).onclick = open;
  }
  return open;
}
