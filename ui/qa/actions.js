(async () => {
  const wait = (ms) => new Promise(r => setTimeout(r, ms));
  const out = {};
  showCanvas(); await wait(120);
  const tap = (el) => { const r = el.getBoundingClientRect(); const o = { bubbles: true, cancelable: true, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, button: 0, pointerId: 1 }; el.dispatchEvent(new PointerEvent('pointerdown', o)); window.dispatchEvent(new PointerEvent('pointerup', o)); };

  selectOnly(S.ref.n2);
  const c0 = S.nodes.length;
  doAct('tb-outpaint'); await wait(100);
  out.outpaint = S.nodes.length === c0 + 1;

  selectOnly(S.ref.n2);
  openModal('matrix'); await wait(100);
  const c1 = S.nodes.length;
  doAct('expand-matrix'); await wait(160);
  out.matrix = S.nodes.length - c1;

  selectOnly(S.ref.n2);
  openModal('motion'); await wait(80);
  const c2 = S.nodes.length;
  doAct('make-motion'); await wait(120);
  out.motion = S.nodes.length === c2 + 1 && S.nodes.some(n => n.type === 'video' && n.title !== '视频节点 1');

  selectOnly(S.ref.n2);
  openModal('palette'); await wait(80);
  const c3 = S.nodes.length;
  doAct('palette-sticky'); await wait(100);
  out.paletteSticky = S.nodes.length === c3 + 1;
  doAct('palette-evolve'); await wait(100);
  out.paletteEvolve = S.nodes.some(n => (n.prompt || '').includes('color grading'));

  selectOnly(S.ref.n3);
  openModal('inpaint'); await wait(100);
  const c4 = S.nodes.length;
  doAct('ip-confirm'); await wait(100);
  out.inpaint = S.nodes.length === c4 + 1;

  const f = byId(S.ref.frame), kidX = byId(S.ref.n2).x;
  frameAct('layout', f); await wait(100);
  out.frameLayout = byId(S.ref.n2).x !== kidX;

  const before = S.nodes.length;
  const conn = document.querySelector(`.node[data-id="${S.ref.n1}"] [data-conn="out"]`);
  const r = conn.getBoundingClientRect();
  conn.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientX: r.left + 4, clientY: r.top + 4, button: 0, pointerId: 5 }));
  window.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientX: r.left + 240, clientY: r.top + 150, pointerId: 5 }));
  window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, clientX: r.left + 240, clientY: r.top + 150, pointerId: 5 }));
  await wait(80);
  out.picker = document.querySelector('#picker').classList.contains('is-on');
  document.querySelector('#picker [data-pick="image"]').click(); await wait(120);
  out.pickerCreate = S.nodes.length === before + 1;

  const before2 = S.nodes.length;
  const shellR = document.querySelector('#canvas-shell').getBoundingClientRect();
  document.querySelector('#canvas-shell').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: shellR.left + 420, clientY: shellR.top + 260 }));
  await wait(60);
  out.menu = document.querySelector('#cmenu').classList.contains('is-on');
  document.querySelector('#cmenu [data-cm="new-text"]').click(); await wait(100);
  out.menuCreate = S.nodes.length === before2 + 1;

  const c5 = S.nodes.length;
  deleteNodes([S.nodes[S.nodes.length - 1].id]); await wait(80);
  out.deleted = S.nodes.length === c5 - 1;
  undo(); await wait(80);
  out.undoDelete = S.nodes.length === c5;

  out.total = S.nodes.length;
  out.errors = window.__err || [];
  return JSON.stringify(out, null, 1);
})()
