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
    setVal(inp, '冷雾人像研究'); await wait(150);
    click(byText('创建并进入画布')); await wait(1600);
  }
  const drag = async (el, dx, dy) => {
    const r = el.getBoundingClientRect();
    const cx = r.left + r.width / 2, cy = r.top + 14;
    el.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, clientX: cx, clientY: cy, button: 0 }));
    await wait(50);
    for (const k of [0.2, 0.5, 0.8, 1]) {
      window.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, clientX: cx + dx * k, clientY: cy + dy * k, button: 0 }));
      await wait(35);
    }
    window.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, clientX: cx + dx, clientY: cy + dy }));
    await wait(400);
  };
  const inside = (r) => r.left >= 0 && r.top >= 0 && r.right <= innerWidth + 0.5 && r.bottom <= innerHeight + 0.5;

  click(byText('历史图库')); await wait(700);
  const gal = document.querySelector('[data-testid="history-gallery-panel"]');
  const galBefore = { mode: gal.dataset.mode, rect: gal.getBoundingClientRect().toJSON(), grip: !!gal.querySelector('.studio-drag-grip') };
  await drag(gal.querySelector('[data-testid="history-gallery-titlebar"]'), 260, -140);
  const galAfter = { mode: gal.dataset.mode, rect: gal.getBoundingClientRect().toJSON() };
  click(byText('历史图库')); await wait(300);

  click([...document.querySelectorAll('button')].find(b => b.textContent.trim() === '助手')); await wait(900);
  const side = document.querySelector('.studio-sidecar');
  const header = side.querySelector('header');
  const sideBefore = { dock: side.dataset.dock, rect: side.getBoundingClientRect().toJSON(), grip: !!side.querySelector('.studio-drag-grip') };
  await drag(header, -520, 120);
  const sideAfter = { dock: side.dataset.dock, rect: side.getBoundingClientRect().toJSON() };

  return JSON.stringify({
    galBefore: { mode: galBefore.mode, grip: galBefore.grip, rect: galBefore.rect },
    galAfter: { mode: galAfter.mode, rect: galAfter.rect, inside: inside(gal.getBoundingClientRect()) },
    sideBefore: { dock: sideBefore.dock, grip: sideBefore.grip, rect: sideBefore.rect },
    sideAfter: { dock: sideAfter.dock, rect: sideAfter.rect, inside: inside(side.getBoundingClientRect()) },
  });
})()
