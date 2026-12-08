(async () => {
  const wait = (ms) => new Promise(r => setTimeout(r, ms));
  const out = {};
  showCanvas();
  await wait(120);

  // A. 扩图
  selectOnly(S.ref.n2);
  const c0 = S.nodes.length;
  handleAct('ctx-outpaint');
  await wait(120);
  out.outpaintAdded = S.nodes.length === c0 + 1;
  out.outpaintEdge = S.edges.some(e => e.from === S.ref.n2 && S.nodes.find(n => n.id === e.to)?.ratio === '21:9');

  // B. 矩阵展开
  selectOnly(S.ref.n2);
  openModal('matrix');
  await wait(120);
  const c1 = S.nodes.length;
  handleAct('expand-matrix');
  await wait(180);
  out.matrixAdded = S.nodes.length - c1; // 4 变体 + 1 画框
  out.matrixModalClosed = !document.querySelector('[data-modal="matrix"]').classList.contains('is-on');

  // C. 运镜视频
  selectOnly(S.ref.n2);
  openModal('motion');
  await wait(80);
  const c2 = S.nodes.length;
  handleAct('make-motion');
  await wait(140);
  out.motionAdded = S.nodes.length === c2 + 1 && S.nodes.some(n => n.type === 'video' && n.title.includes('视频节点'));

  // D. 色板便签 + 注入下游
  selectOnly(S.ref.n2);
  openModal('palette');
  await wait(80);
  const c3 = S.nodes.length;
  handleAct('palette-sticky');
  await wait(120);
  out.paletteSticky = S.nodes.length === c3 + 1 && S.nodes.some(n => n.type === 'sticky' && n.text.includes('#7FE3E0'));
  handleAct('palette-evolve');
  await wait(120);
  out.paletteEvolve = S.nodes.some(n => n.prompt && n.prompt.includes('color grading'));

  // E. 标注确认
  selectOnly(S.ref.n3);
  openModal('inpaint');
  await wait(120);
  const c4 = S.nodes.length;
  handleAct('inpaint-confirm');
  await wait(120);
  out.inpaintAdded = S.nodes.length === c4 + 1;

  // F. 画框自动排版
  const frame = byId(S.ref.frame);
  const kidBefore = byId(S.ref.n2).x;
  handleFrameAct('layout', frame);
  await wait(120);
  out.frameLayout = byId(S.ref.n2).x !== kidBefore;

  // G. 拉线到空白 → 类型选择
  const beforeLink = S.nodes.length;
  const handle = document.querySelector(`.node[data-id="${S.ref.n1}"] .handle--out`);
  const hr = handle.getBoundingClientRect();
  handle.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientX: hr.left + 4, clientY: hr.top + 4, button: 0, pointerId: 5 }));
  window.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientX: hr.left + 260, clientY: hr.top + 160, pointerId: 5 }));
  window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, clientX: hr.left + 260, clientY: hr.top + 160, pointerId: 5 }));
  await wait(80);
  out.pickerOpened = document.querySelector('#picker').classList.contains('is-on');
  document.querySelector('#picker [data-pick="image"]').click();
  await wait(120);
  out.pickerCreated = S.nodes.length === beforeLink + 1 && S.edges.some(e => e.from === S.ref.n1 && e.to === S.nodes[S.nodes.length - 1].id);

  // H. 右键菜单新建
  const c5 = S.nodes.length;
  const canvasBox = document.querySelector('#canvas-shell').getBoundingClientRect();
  document.querySelector('#canvas-shell').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: canvasBox.left + 500, clientY: canvasBox.top + 300 }));
  await wait(60);
  out.menuOpened = document.querySelector('#cmenu').classList.contains('is-on');
  document.querySelector('#cmenu [data-cm="cm-new-text"]').click();
  await wait(120);
  out.menuCreated = S.nodes.length === c5 + 1;

  // I. 删除与撤销
  const c6 = S.nodes.length;
  deleteNodes([S.nodes[S.nodes.length - 1].id]);
  await wait(80);
  out.deleted = S.nodes.length === c6 - 1;
  undo();
  await wait(100);
  out.undoDelete = S.nodes.length === c6;

  out.errors = window.__err || [];
  out.total = S.nodes.length;
  return JSON.stringify(out, null, 1);
})()
