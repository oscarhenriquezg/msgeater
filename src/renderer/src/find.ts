/** Busca sólo dentro del cuerpo activo, sin incluir la interfaz ni otros correos. */
export function setupFindBar(body: () => HTMLElement | null, count: (a: number, n: number) => string) {
  const $ = (id: string) => document.getElementById(id)!;
  const el = {
    findbar: $('findbar'),
    findInput: $('find-input') as HTMLInputElement,
    findCount: $('find-count')
  };
  const es = document.documentElement.lang === 'es';
  el.findInput.placeholder = es ? 'Buscar en el mensaje' : 'Find in message';
  el.findInput.setAttribute('aria-label', el.findInput.placeholder);
  el.findCount.setAttribute('aria-live', 'polite');
  $('find-prev').ariaLabel = es ? 'Anterior' : 'Previous';
  $('find-next').ariaLabel = es ? 'Siguiente' : 'Next';
  $('find-close').ariaLabel = es ? 'Cerrar búsqueda' : 'Close search';
  let findDebounce: ReturnType<typeof setTimeout> | undefined;
  let findMarks: HTMLElement[] = [];
  let findActive = -1;

  function openFindBar(): void {
    if (!body() || document.querySelector('dialog[open]')) return;
    el.findbar.hidden = false;
    el.findInput.focus();
    el.findInput.select();
  }

  function closeFindBar(): void {
    clearTimeout(findDebounce);
    if (el.findbar.contains(document.activeElement)) $('btn-find').focus();
    el.findbar.hidden = true;
    el.findInput.value = '';
    el.findCount.textContent = '';
    clearSearch();
  }

  /** Deshace los <mark> dejando el DOM del cuerpo como estaba. */
  function clearSearch(): void {
    const root = body();
    findMarks = [];
    findActive = -1;
    if (!root) return;
    const doc = root.ownerDocument;
    for (const mark of Array.from(root.querySelectorAll('mark.__find'))) {
      const parent = mark.parentNode;
      if (!parent) continue;
      parent.replaceChild(doc.createTextNode(mark.textContent ?? ''), mark);
      parent.normalize();
    }
  }

  /**
   * Búsqueda propia en el cuerpo: envuelve coincidencias en <mark> y desplaza
   * la activa a la vista (el findInPage nativo no garantiza el scroll dentro
   * del iframe). Coincidencias por nodo de texto, sin cruzar etiquetas.
   */
  function searchInBody(query: string): void {
    clearSearch();
    const root = body();
    if (!root || !query) {
      el.findCount.textContent = '';
      return;
    }
    const doc = root.ownerDocument;
    const needle = query.toLowerCase();
    const walker = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const textNodes: Text[] = [];
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      if (!n.parentElement?.closest('style,script,noscript')) textNodes.push(n as Text);
    }

    for (const node of textNodes) {
      if (findMarks.length >= 5000) break;
      const text = node.textContent ?? '';
      const lower = text.toLowerCase();
      let from = 0;
      let idx = lower.indexOf(needle, from);
      if (idx === -1) continue;
      const frag = doc.createDocumentFragment();
      let last = 0;
      while (idx !== -1 && findMarks.length < 5000) {
        frag.append(doc.createTextNode(text.slice(last, idx)));
        const mark = doc.createElement('mark');
        mark.className = '__find';
        mark.textContent = text.slice(idx, idx + query.length);
        frag.append(mark);
        findMarks.push(mark);
        last = idx + query.length;
        from = last;
        idx = lower.indexOf(needle, from);
      }
      frag.append(doc.createTextNode(text.slice(last)));
      node.parentNode?.replaceChild(frag, node);
    }
    if (findMarks.length > 0) setActiveMatch(0);
    else el.findCount.textContent = count(0, 0);
  }

  /** Activa la coincidencia i, la resalta y la centra en el visor. */
  function setActiveMatch(i: number): void {
    if (findMarks.length === 0) return;
    if (findActive >= 0) findMarks[findActive]?.classList.remove('__find-active');
    findActive = ((i % findMarks.length) + findMarks.length) % findMarks.length;
    const mark = findMarks[findActive]!;
    mark.classList.add('__find-active');
    mark.scrollIntoView({ block: 'center', behavior: 'smooth' });
    el.findCount.textContent = count(findActive + 1, findMarks.length);
  }

  // Además del acelerador del menú: garantiza Ctrl/Cmd+F aunque el foco
  // esté en cualquier parte del documento.
  function shortcut(e: KeyboardEvent): void {
    if (document.querySelector('dialog[open]')) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
      e.preventDefault();
      openFindBar();
    } else if (e.key === 'Escape' && !el.findbar.hidden) {
      closeFindBar();
    }
  }
  document.addEventListener('keydown', shortcut);
  el.findInput.addEventListener('input', () => {
    clearTimeout(findDebounce);
    const text = el.findInput.value;
    findDebounce = setTimeout(() => searchInBody(text), 150);
  });
  el.findInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') setActiveMatch(findActive + (e.shiftKey ? -1 : 1));
  });
  $('find-next').addEventListener('click', () => setActiveMatch(findActive + 1));
  $('find-prev').addEventListener('click', () => setActiveMatch(findActive - 1));
  $('find-close').addEventListener('click', closeFindBar);
  $('btn-find').onclick = () => el.findbar.hidden ? openFindBar() : closeFindBar();
  return { openFindBar, closeFindBar, shortcut };
}
