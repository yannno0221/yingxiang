(async () => {
  const wait = (ms) => new Promise(r => setTimeout(r, ms));
  const tap = (el) => {
    const r = el.getBoundingClientRect();
    const o = { bubbles: true, cancelable: true, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, button: 0, pointerId: 1, pointerType: 'mouse' };
    el.dispatchEvent(new PointerEvent('pointerdown', o));
    window.dispatchEvent(new PointerEvent('pointerup', o));
  };
  const out = {};
  showCanvas(); await wait(120);

  const n2 = document.querySelector(`.node[data-id="${S.ref.n2}"]`);
  tap(n2.querySelector('.node-img'));
  await wait(80);
  out.selected = S.selected.has(S.ref.n2);
  out.panel = document.querySelector('#npanel').classList.contains('is-on');
  out.toolbar = document.querySelector('#nt-toolbar').classList.contains('is-on');
  out.corners = n2.querySelectorAll('.corner').length === 4 && getComputedStyle(n2.querySelector('.corner')).display !== 'none';

  document.querySelector('[data-chip="model"]').click();
  await wait(50);
  out.popModel = document.querySelector('[data-chip="model"] .pop').classList.contains('is-on');
  document.body.click();
  document.querySelector('[data-chip="ratio"]').click();
  await wait(40);
  const beforeW = byId(S.ref.n2).w;
  document.querySelector('#np-chips [data-ratio="1:1"]').click();
  await wait(80);
  out.ratioChanged = byId(S.ref.n2).w !== beforeW && byId(S.ref.n2).ratio === '1:1';

  const v0 = byId(S.ref.n2).variants;
  document.querySelector('#np-run').click();
  await wait(120);
  out.generating = byId(S.ref.n2).status === 'generating';
  await wait(2800);
  out.regenerated = byId(S.ref.n2).status === 'success' && byId(S.ref.n2).variants === v0 + 1;

  const el = document.querySelector(`.node[data-id="${S.ref.n3}"]`);
  const startX = byId(S.ref.n3).x;
  const b = el.getBoundingClientRect();
  el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientX: b.left + 60, clientY: b.top + 30, button: 0, pointerId: 2 }));
  window.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientX: b.left + 160, clientY: b.top + 60, pointerId: 2 }));
  window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, clientX: b.left + 160, clientY: b.top + 60, pointerId: 2 }));
  await wait(80);
  out.dragged = byId(S.ref.n3).x !== startX;
  undo(); await wait(80);
  out.undo = byId(S.ref.n3).x === startX;

  document.querySelector('[data-act="toggle-gallery"]').click(); await wait(60);
  out.galleryOpen = gallery.classList.contains('is-on');
  document.querySelector('[data-act="toggle-sidecar"]').click(); await wait(60);
  out.sidecarOpen = sidecar.classList.contains('is-on') && !gallery.classList.contains('is-on');

  const chat = document.querySelector('#ai-chat');
  const c0 = chat.children.length;
  const input = document.querySelector('#ai-input');
  input.value = '把留白再加大一点';
  input.dispatchEvent(new Event('input', { bubbles: true }));
  document.querySelector('[data-act="ai-send"]').click();
  await wait(120);
  const c1 = chat.children.length;
  await wait(1000);
  out.aiReply = c1 === c0 + 1 && chat.children.length === c0 + 2;

  openModal('search'); await wait(120);
  const si = document.querySelector('#search-input');
  si.value = '环'; si.dispatchEvent(new Event('input', { bubbles: true }));
  await wait(80);
  out.searchHits = document.querySelectorAll('#search-results .res').length > 0;
  document.querySelector('#search-results .res').click();
  await wait(80);
  out.searchGoto = !document.querySelector('[data-modal="search"]').classList.contains('is-on') && S.selected.size === 1;

  const wasLight = document.documentElement.classList.contains('light');
  document.querySelector('[data-act="toggle-theme"]').click();
  await wait(900);
  out.theme = document.documentElement.classList.contains('light') !== wasLight;
  document.querySelector('[data-act="toggle-theme"]').click();

  out.errors = window.__err || [];
  return JSON.stringify(out, null, 1);
})()
