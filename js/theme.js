/* Flow: light or dark. The choice is kept on this device ("flow-theme"); index.html sets it before the page draws, this file only does the buttons. */
(function (root) {
  'use strict';
  const doc = root.document;
  const set = (t) => {
    doc.documentElement.dataset.theme = t;
    try { root.localStorage.setItem('flow-theme', t); } catch (e) { /* storage blocked: it lasts until the page is closed */ }
    const m = doc.querySelector('meta[name=theme-color]'); if (m) m.content = t === 'dark' ? '#151c32' : '#1f4ad8';
    sync();
  };
  const now = () => (doc.documentElement.dataset.theme === 'dark' ? 'dark' : 'light');
  function sync() {
    const dark = now() === 'dark', b = doc.getElementById('btnTheme'), mi = doc.getElementById('btnThemeMenu');
    if (b) { b.setAttribute('aria-pressed', String(dark)); b.title = b.ariaLabel = dark ? 'Switch to light mode' : 'Switch to dark mode'; }
    if (mi) mi.querySelector('span').textContent = dark ? 'Light mode' : 'Dark mode';
  }
  doc.addEventListener('click', (e) => { if (e.target.closest('#btnTheme, #btnThemeMenu')) set(now() === 'dark' ? 'light' : 'dark'); });
  sync();
})(typeof window !== 'undefined' ? window : this);
