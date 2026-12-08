(async () => {
  const wait = (ms) => new Promise(r => setTimeout(r, ms));
  const report = {};
  const tap = (el) => {
    const r = el.getBoundingClientRect();
    const o = { bubbles: true, cancelable: true, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, button: 0, pointerId: 1, pointerType: 'mouse' };
    el.dispatchEvent(new PointerEvent('pointerdown', o));
    window.dispatchEvent(new PointerEvent('pointerup', o));
  };
  showCanvas();
  await wait(120);

  // 1. 选中图片节点
  const n2el = document.querySelector(`.node[data-id="${S.ref.n2}"]`);
  tap(n2el.querySelector('.node-art'));
  await wait(80);
  report.selectImage = S.selected.has(S.ref.n2);
  report.composerOpen = document.querySelector('#composer').classList.contains('is-on');
  report.ctxbarOpen = document.querySelector('#ctxbar').classList.contains('is-on');

  // 2. 参数芯片 + 比例切换
  document.querySelector('.chip[data-chip="ratio"] .chip__trigger').click();
  await wait(40);
  report.popOpen = document.querySelector('.chip[data-chip="ratio"]').classList.contains('is-open');
  const before = S.nodes.find(n => n.id === S.ref.n2).w;
  document.querySelector('#ratio-grid [data-ratio="9:16"]').click();
  await wait(60);
  const after = S.nodes.find(n => n.id === S.ref.n2).w;
  report.ratioChanged = before !== after && document.querySelector('#chip-ratio-val').textContent === '9:16';

  // 3. 生成变体
  const variantsBefore = S.nodes.find(n => n.id === S.ref.n2).variants;
  document.querySelector('.composer__gen').click();
  await wait(120);
  report.generating = S.nodes.find(n => n.id === S.ref.n2).status === 'generating';
  await wait(2800);
  const node2 = S.nodes.find(n => n.id === S.ref.n2);
  report.generated = node2.status === 'success' && node2.variants === variantsBefore + 1;

  // 4. 助手发送消息
  document.querySelector('[data-act="toggle-sidecar"]').click();
  await wait(60);
  const chat = document.querySelector('#sidecar-chat');
  const before2 = chat.children.length;
  const input = document.querySelector('#sc-input');
  input.value = '把主光再压暗一点';
  input.dispatchEvent(new Event('input', { bubbles: true }));
  document.querySelector('[data-act="sc-send"]').click();
  await wait(80);
  const afterSend = chat.children.length;
  await wait(1000);
  report.sidecarReply = chat.children.length === afterSend + 1 && afterSend === before2 + 1;

  // 5. 设置面板切栏
  openModal('settings');
  await wait(60);
  document.querySelector('#settings-nav [data-pane="system"]').click();
  await wait(40);
  report.settingsPane = document.querySelector('[data-pane-body="system"]').classList.contains('is-on');
  closeTop();

  // 6. 索引跳转 → 历史图库
  document.querySelector('#ui-fab').click();
  await wait(40);
  const item = [...document.querySelectorAll('#ui-list .ui-item')].find(b => b.textContent.includes('历史图库'));
  item.click();
  await wait(80);
  report.galleryJump = document.querySelector('#gallery').classList.contains('is-on');

  // 7. 拖拽节点 + 磁吸
  const beforePos = S.nodes.find(n => n.id === S.ref.n3).x;
  const el3 = document.querySelector(`.node[data-id="${S.ref.n3}"] .node-head`);
  const r3 = el3.getBoundingClientRect();
  el3.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientX: r3.left + 30, clientY: r3.top + 10, button: 0, pointerId: 2 }));
  window.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientX: r3.left + 130, clientY: r3.top + 10, pointerId: 2 }));
  window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, clientX: r3.left + 130, clientY: r3.top + 10, pointerId: 2 }));
  await wait(60);
  report.dragMoved = S.nodes.find(n => n.id === S.ref.n3).x !== beforePos;

  // 8. 撤销恢复
  undo();
  await wait(80);
  report.undoWorks = S.nodes.find(n => n.id === S.ref.n3).x === beforePos;

  // 9. 主题切换
  document.querySelector('[data-act="toggle-theme"]').click();
  await wait(40);
  report.themeLight = document.documentElement.dataset.theme === 'light';
  document.querySelector('[data-act="toggle-theme"]').click();

  report.errors = window.__err || [];
  return JSON.stringify(report, null, 1);
})()
