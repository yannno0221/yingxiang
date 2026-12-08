(async () => {
  const wait = (ms) => new Promise(r => setTimeout(r, ms));
  const byText = (t) => [...document.querySelectorAll('button')].find(e => e.textContent.trim().includes(t));
  const click = (el) => el && el.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  const setVal = (el, v) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })); };

  if (!document.querySelector('.canvas-header')) {
    const h3 = [...document.querySelectorAll('h3')].find(e => e.textContent.includes('新建无限画布工程'));
    h3.closest('div.dashboard-surface').dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await wait(500);
    const inp = [...document.querySelectorAll('input')].find(i => i.placeholder && i.placeholder.includes('赛博朋克'));
    setVal(inp, '冷雾人像研究');
    await wait(150);
    click(byText('创建并进入画布'));
    await wait(1600);
  }
  if (!document.querySelector('.react-flow__node')) { click(byText('新建生图框')); await wait(600); }
  const node = document.querySelector('.react-flow__node-imageNode');
  const body = node.querySelector('.node-image-body') || node;
  const r = body.getBoundingClientRect();
  const cx = r.left + r.width / 2, cy = r.top + 30;
  const pd = { bubbles: true, cancelable: true, clientX: cx, clientY: cy, button: 0, buttons: 1, pointerId: 1, pointerType: 'mouse', isPrimary: true };
  body.dispatchEvent(new PointerEvent('pointerdown', pd));
  node.dispatchEvent(new PointerEvent('pointerdown', pd));
  window.dispatchEvent(new PointerEvent('pointerup', { ...pd, buttons: 0 }));
  node.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: cx, clientY: cy, button: 0 }));
  await wait(800);
  const composer = document.querySelector('[data-testid="node-composer"]');
  return JSON.stringify({
    nodeRect: node.getBoundingClientRect().toJSON(),
    composer: composer ? composer.getBoundingClientRect().toJSON() : null,
    composerVisible: composer ? getComputedStyle(composer).visibility : null,
    selected: node.className.includes('selected'),
  });
})()
