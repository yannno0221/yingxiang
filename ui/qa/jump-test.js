(async () => {
  const wait = (ms) => new Promise(r => setTimeout(r, ms));
  const results = [];
  const closeAll = () => {
    document.querySelectorAll('.modal.is-on').forEach(m => m.classList.remove('is-on'));
    document.querySelector('#ui-index').classList.remove('is-on');
    document.querySelector('#gallery').classList.remove('is-on');
    document.querySelector('#cmenu').classList.remove('is-on');
    document.querySelector('#picker').classList.remove('is-on');
  };
  for (let i = 0; i < FLAT.length; i++) {
    closeAll();
    let err = null;
    try { FLAT[i].run(); } catch (e) { err = String(e && e.message || e); }
    await wait(90);
    const openModals = [...document.querySelectorAll('.modal.is-on')].map(m => m.dataset.modal);
    results.push({ i, label: FLAT[i].label, err, modals: openModals });
  }
  closeAll();
  const failed = results.filter(r => r.err);
  const empty = results.filter(r => !r.err && r.modals.length === 0 && !/画布|大厅|顶栏|节点|便签|草图|画框|多选|右键|拖线|吸附|图库|助手|Toast|开屏|提示词卡片/.test(r.label));
  return JSON.stringify({ total: results.length, failed, suspicious: empty.map(x => x.label), sample: results.slice(0, 3) }, null, 1);
})()
