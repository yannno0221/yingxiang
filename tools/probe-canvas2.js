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
  const whites = [];
  document.querySelectorAll('*').forEach((e) => {
    const bg = getComputedStyle(e).backgroundColor;
    const m = bg.match(/rgba?\((\d+), (\d+), (\d+)/);
    if (!m) return;
    if (+m[1] > 200 && +m[2] > 200 && +m[3] > 200 && e.children.length < 6) {
      const rc = e.getBoundingClientRect();
      if (rc.width > 8 && rc.height > 8) whites.push({ tag: e.tagName, cls: String(e.className).slice(0, 80), rect: { x: Math.round(rc.x), y: Math.round(rc.y), w: Math.round(rc.width), h: Math.round(rc.height) } });
    }
  });
  return JSON.stringify({ whites: whites.slice(0, 6), controls: document.querySelectorAll('.react-flow__controls').length });
})()
