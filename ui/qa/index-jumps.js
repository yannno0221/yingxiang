(async () => {
  const wait = (ms) => new Promise(r => setTimeout(r, ms));
  openModal('index'); await wait(80);
  const total = FLAT.length;
  const results = [];
  for (let i = 0; i < total; i++) {
    document.querySelectorAll('.modal.is-on').forEach(m => m.classList.remove('is-on'));
    document.getElementById('gallery').classList.remove('is-on');
    document.getElementById('sidecar').classList.remove('is-on');
    let err = null;
    try { FLAT[i].run(); } catch (e) { err = String(e && e.message || e); }
    await wait(70);
    results.push({ i, label: FLAT[i].label, err, modals: [...document.querySelectorAll('.modal.is-on')].map(m => m.dataset.modal) });
  }
  document.querySelectorAll('.modal.is-on').forEach(m => m.classList.remove('is-on'));
  const themeBefore = document.documentElement.classList.contains('light');
  document.querySelector('[data-act="toggle-theme"]').click();
  await wait(850);
  const themeAfter = document.documentElement.classList.contains('light');
  return JSON.stringify({ total, failed: results.filter(r => r.err), themeToggle: themeBefore !== themeAfter, sample: results.slice(0, 2) }, null, 1);
})()
