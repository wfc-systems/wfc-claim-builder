/* Flow: small helpers for guidance text, so pages stay clean.
   Tip.html(text) is a little (i) button; tapping it opens a short bubble that closes when you tap elsewhere.
   Tip.toast(message, kind) is a notice that slides up at the bottom and fades away ("ok", "warn" or "err"). */
(function (root) {
  'use strict';
  const doc = root.document; if (!doc) return;
  const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const ICON = '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v5.2M12 7.7v.1"/></svg>';
  const html = (text, label) => `<button type="button" class="tip" data-tip="${esc(text)}" aria-label="${esc(label || 'More information')}" aria-expanded="false">${ICON}</button>`;

  /* both the bubble and the toast go in the browser's top layer when it has one, so they show above an open dialog too */
  const top = (el, on) => { try { if (on) el.showPopover(); else el.hidePopover(); } catch (e) { /* no popover support, or already in that state */ } };
  const make = (cls) => { const el = doc.createElement('div'); el.className = cls; try { el.popover = 'manual'; } catch (e) { /* older browser */ } doc.body.append(el); return el; };

  /* ---- the bubble ---- */
  let pop = null, from = null;
  function hide() { if (!pop || !from) return; pop.classList.remove('on'); top(pop, false); from.setAttribute('aria-expanded', 'false'); from = null; }
  function show(btn) {
    if (!pop) { pop = make('tip-pop'); pop.setAttribute('role', 'tooltip'); }
    hide(); from = btn; btn.setAttribute('aria-expanded', 'true');
    pop.textContent = btn.dataset.tip; pop.classList.add('on'); top(pop, true);
    const r = btn.getBoundingClientRect(), vw = root.innerWidth, vh = root.innerHeight, w = Math.min(290, vw - 24);
    pop.style.width = w + 'px';
    pop.style.left = Math.max(12, Math.min(r.left + r.width / 2 - w / 2, vw - w - 12)) + 'px';
    const h = pop.offsetHeight;
    pop.style.top = (r.bottom + 10 + h > vh - 12 && r.top - 10 - h > 12 ? r.top - 10 - h : r.bottom + 10) + 'px';
  }
  doc.addEventListener('click', (e) => {
    const b = e.target.closest('.tip');
    if (b) { e.preventDefault(); if (from === b) hide(); else show(b); } else if (!e.target.closest('.tip-pop')) hide();
  });
  doc.addEventListener('keydown', (e) => { if (e.key === 'Escape') hide(); });
  root.addEventListener('resize', hide);
  root.addEventListener('scroll', hide, true);

  /* ---- the toast ---- */
  let toastEl = null, timer = 0, gone = 0;
  function hideToast() {
    if (!toastEl) return;
    root.clearTimeout(timer); toastEl.classList.remove('in');
    gone = root.setTimeout(() => { toastEl.classList.remove('show'); top(toastEl, false); }, 220);
  }
  function toast(msg, kind) {
    if (!msg) return hideToast();
    if (!toastEl) { toastEl = make('toast'); toastEl.setAttribute('role', 'status'); toastEl.setAttribute('aria-live', 'polite'); toastEl.addEventListener('click', hideToast); }
    root.clearTimeout(timer); root.clearTimeout(gone);
    toastEl.className = 'toast show ' + (kind || 'ok');
    toastEl.innerHTML = '<i class="dot"></i><span></span>'; toastEl.lastChild.textContent = msg;
    top(toastEl, false); top(toastEl, true);
    root.requestAnimationFrame(() => toastEl.classList.add('in'));
    timer = root.setTimeout(hideToast, Math.max(4000, Math.min(12000, msg.length * 70)));      // longer text stays longer
  }

  root.Tip = { html, toast, esc };
})(typeof window !== 'undefined' ? window : this);
