(async () => {
  const wait = (ms) => new Promise(r => setTimeout(r, ms));
  const byText = (t, tag = 'button') => [...document.querySelectorAll(tag)].find(e => e.textContent.trim().includes(t));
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
    await wait(1800);
  }
  const count = document.querySelectorAll('.react-flow__node').length;
  if (count < 2) {
    click(byText('新建生图框')); await wait(500);
    click(byText('新建生图框')); await wait(500);
    click(byText('便签')); await wait(400);
    click(byText('草图')); await wait(600);
    click(byText('画框')); await wait(400);
  }
  const nodes = [...document.querySelectorAll('.react-flow__node')].map(n => ({ cls: n.className.split(' ').filter(c => c.startsWith('react-flow__node-')).join(''), rect: n.getBoundingClientRect().toJSON() }));
  return JSON.stringify({ nodes, topbar: document.querySelector('.canvas-header')?.getBoundingClientRect().toJSON() });
})()
