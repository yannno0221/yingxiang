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
  const target = new URLSearchParams(location.search).get('modal') || 'settings';
  if (target === 'settings') click(byText('系统设置'));
  else click([...document.querySelectorAll('button')].find(b => b.textContent.includes('搜索')));
  await wait(900);
  const dialog = document.querySelector('[role="dialog"]');
  return JSON.stringify({ found: !!dialog, rect: dialog ? dialog.getBoundingClientRect().toJSON() : null, radius: dialog ? getComputedStyle(dialog).borderRadius : null });
})()
