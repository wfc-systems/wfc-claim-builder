/* Flow hub: the Home screen, the Apps page (every function, grouped by category), the Me page and the tab bar.
   A function is one entry in CATEGORIES below; it names the view that js/app.js shows. This file changes nothing about how a function works,
   it only decides where the person finds it. Add a function = one entry here (and its view in index.html). */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api; else root.Hub = api;
})(typeof self !== 'undefined' ? self : this, function (root) {
  'use strict';

  /* 24x24 outline icons (stroke 1.8, drawn by css/hub.css) */
  const SVG = {
    home: '<path d="M4 11l8-7 8 7"/><path d="M6 10v9a1 1 0 0 0 1 1h3v-5h4v5h3a1 1 0 0 0 1-1v-9"/>',
    apps: '<rect x="4" y="4" width="7" height="7" rx="2"/><rect x="13" y="4" width="7" height="7" rx="2"/><rect x="4" y="13" width="7" height="7" rx="2"/><rect x="13" y="13" width="7" height="7" rx="2"/>',
    me: '<circle cx="12" cy="8" r="3.5"/><path d="M5 20c.8-3.6 3.6-5.5 7-5.5s6.2 1.9 7 5.5"/>',
    sales: '<rect x="3" y="7" width="18" height="13" rx="3"/><path d="M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2M3 13h18"/>',
    hr: '<circle cx="9" cy="8" r="3"/><path d="M3.5 19c.6-3 2.8-4.5 5.5-4.5s4.9 1.5 5.5 4.5"/><circle cx="17" cy="9" r="2.3"/><path d="M16 14.6c2.6-.2 4.2 1.1 4.8 3.4"/>',
    cards: '<rect x="3" y="5" width="18" height="14" rx="3"/><circle cx="8.5" cy="11" r="2"/><path d="M5.5 16c.8-2.2 5.2-2.2 6 0M14 10h4M14 14h4"/>',
    leave: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/>',
    claim: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6"/>',
    chevron: '<path d="M9 6l6 6-6 6"/>',
    back: '<path d="M15 6l-6 6 6 6"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    out: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="M16 17l5-5-5-5M21 12H9"/>',
  };

  /* the categories and what is in them */
  const CATEGORIES = [
    { id: 'sales', name: 'Sales', icon: 'sales', tone: 'blue', fns: [
      { id: 'cards', name: 'Name cards', view: 'cards', icon: 'cards', desc: 'Scan a card, book a meeting, send an intro.' },
    ] },
    { id: 'hr', name: 'HR', icon: 'hr', tone: 'violet', fns: [
      { id: 'leave', name: 'Leave', view: 'leave', icon: 'leave', desc: 'Apply for leave. Add your MC and the dates fill in.' },
      { id: 'claim', name: 'Claims', view: 'claim', icon: 'claim', desc: 'Your monthly expenses and toll, ready to send.' },
    ] },
  ];
  const FN = {};
  CATEGORIES.forEach((c) => c.fns.forEach((f) => { FN[`${c.id}/${f.id}`] = Object.assign({ cat: c }, f); }));

  /* ---------- pure parts (tested in tests/hub.test.js) ---------- */
  const HUB_VIEWS = ['home', 'apps', 'me'];
  // '#/home', '#/apps', '#/me', '#/sales/cards' -> { key, view, fn?, cat? }; anything else -> null
  function parseRoute(hash) {
    const key = String(hash || '').replace(/^#\/?/, '').replace(/\/+$/, '');
    if (HUB_VIEWS.indexOf(key) >= 0) return { key, view: key };
    const f = FN[key];
    return f ? { key, view: f.view, fn: f, cat: f.cat } : null;
  }
  const hashFor = (key) => '#/' + key;
  function greeting(now, name) {
    const hr = (now || new Date()).getHours();
    return `Good ${hr < 12 ? 'morning' : hr < 18 ? 'afternoon' : 'evening'}${name ? ', ' + name : ''}`;
  }
  const firstName = (user) => String((user && user.name) || '').trim().split(/\s+/)[0] || '';
  /* what is waiting today: x = { due (Remind.due), claimed, draft, meetings: [{ name, label }] } -> [{ icon, text, sub: [parts], go, tone }] */
  function todayItems(x) {
    const items = [];
    if (x.draft) items.push({ icon: 'claim', text: 'Continue your unfinished claim', sub: [], go: 'hr/claim' });
    else if (x.due && x.due.open && !x.claimed) {
      const n = x.due.daysLeft;
      items.push({ icon: 'claim', text: `${x.due.label} claim`, sub: n <= 0 ? ['Last day today'] : [`Due ${x.due.due}`, `${n} day${n === 1 ? '' : 's'} left`], go: 'hr/claim', tone: n <= 2 ? 'warn' : '' });
    }
    (x.meetings || []).slice(0, 3).forEach((m) => items.push({ icon: 'leave', text: `Meet ${m.name || 'a contact'}`, sub: [m.label], go: 'sales/cards' }));
    return items;
  }
  const shortDue = (d) => String(d || '').replace(/^(\d+) ([A-Za-z]{3})[a-z]*$/, '$1 $2');          // '15 December' -> '15 Dec'
  /* the third number on Home: { label, value, unit, tone } */
  function claimStat(due, claimed) {
    if (claimed) return { label: due ? `${due.label} claim` : 'Claim', value: 'Sent', unit: '', tone: 'ok' };
    if (due && due.open) return due.daysLeft <= 0 ? { label: 'Claim due', value: 'Today', unit: '', tone: 'warn' } : { label: 'Claim due in', value: String(due.daysLeft), unit: due.daysLeft === 1 ? 'day' : 'days', tone: due.daysLeft <= 2 ? 'warn' : '' };
    return { label: 'Claim', value: 'None due', unit: '', tone: '' };
  }
  /* the line under each app tile: ctx = { count (name cards), due, claimed } -> { text, tone } */
  function tileStatus(key, ctx) {
    if (key === 'sales/cards') return { text: ctx.count ? `${ctx.count} saved` : 'Scan your first', tone: '' };
    if (key === 'hr/leave') return { text: 'Apply for leave', tone: '' };
    if (key === 'hr/claim') {
      if (ctx.claimed) return { text: 'Sent', tone: 'ok' };
      if (ctx.due && ctx.due.open) return { text: `Due ${shortDue(ctx.due.due)}`, tone: ctx.due.daysLeft <= 2 ? 'warn' : '' };
      return { text: 'Not due', tone: '' };
    }
    return { text: '', tone: '' };
  }
  const initials = (name) => String(name || '?').trim().split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || '?';
  const pure = { CATEGORIES, parseRoute, hashFor, greeting, firstName, todayItems, claimStat, tileStatus, initials, shortDue };

  if (typeof document === 'undefined') return pure;

  /* ---------- the screens ---------- */
  const doc = document, NS = 'http://www.w3.org/2000/svg';
  const $ = (s) => doc.querySelector(s);
  const h = (tag, attrs, ...kids) => {
    const el = doc.createElement(tag);
    Object.entries(attrs || {}).forEach(([k, v]) => {
      if (k === 'class') el.className = v;
      else if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), v);
      else if (v !== false && v != null) el.setAttribute(k, v);
    });
    kids.flat().forEach((k) => { if (k != null && k !== false) el.append(k.nodeType ? k : doc.createTextNode(k)); });
    return el;
  };
  const ic = (name) => { const s = doc.createElementNS(NS, 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); s.innerHTML = SVG[name]; return s; };
  let show = null, current = '';
  const locked = () => doc.body.classList.contains('locked');

  function go(key) {
    if (root.location.hash === hashFor(key)) apply(parseRoute(hashFor(key))); else root.location.hash = hashFor(key);
  }

  function apply(route) {
    current = route.key;
    show(route.view);
    doc.querySelectorAll('#hubNav [data-key]').forEach((b) => {
      const tab = b.classList.contains('hn-tab');
      const on = b.dataset.key === route.key || (tab && b.dataset.key === 'apps' && !!route.fn);
      if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    });
    paintUser();
    $('#fnBar').hidden = !route.fn;
    doc.body.classList.toggle('at-home', route.view === 'home');          // Home already says what is due, so the slim reminder bar is hidden there
    if (route.view === 'home') paintHome(); else if (route.view === 'apps') paintApps(); else if (route.view === 'me') paintMe();
    root.scrollTo(0, 0);
  }

  const row = (item) => h('button', { class: 'hb-row' + (item.tone ? ' ' + item.tone : ''), type: 'button', onclick: () => go(item.go) }, ic(item.icon), h('span', { class: 'hb-rt' }, h('span', { class: 'hb-rmain' }, item.text), item.sub && item.sub.length ? h('small', {}, item.sub.flatMap((p, i) => [i ? ' · ' : null, h('span', { class: 'nb' }, p)])) : null), ic('chevron'));

  async function paintHome() {
    const el = $('#viewHome'), now = new Date(), user = root.Auth && root.Auth.get();
    const [stats, draft] = await Promise.all([
      root.Cards && root.Cards.stats ? root.Cards.stats().catch(() => null) : null,
      root.Draft ? root.Draft.load().catch(() => null) : null,
    ]);
    if (current !== 'home') return;          // the person already moved on
    const due = root.Remind ? root.Remind.due(now) : null, claimed = !!(due && root.Remind.isClaimed(due.month));
    const items = todayItems({ due, claimed, draft, meetings: stats ? stats.upcoming : [] });
    const cs = claimStat(due, claimed), count = stats ? stats.count : 0;
    const stat = (label, value, unit, tone) => h('div', { class: 'hb-stat' + (tone ? ' ' + tone : '') }, h('span', {}, label), h('b', {}, value, unit ? h('small', {}, ' ' + unit) : null));
    const tile = (c, f) => {
      const key = `${c.id}/${f.id}`, st = tileStatus(key, { count, due, claimed });
      return h('button', { class: 'hb-app tone-' + c.tone, type: 'button', onclick: () => go(key) }, h('span', { class: 'hb-aicon' }, ic(f.icon)), h('b', {}, f.name), h('small', { class: st.tone }, h('span', { class: 'nb' }, st.text)));
    };
    const person = (p, i) => h('button', { class: 'hb-person', type: 'button', onclick: () => { if (root.Cards.open) root.Cards.open(p.id); go('sales/cards'); } },
      h('span', { class: 'hb-pav tone-' + ['blue', 'violet', 'green'][i % 3] }, initials(p.name)), h('span', { class: 'hb-pname' }, String(p.name || 'Contact').split(/\s+/)[0]));
    el.replaceChildren(
      h('div', { class: 'hb-top' },
        h('div', { class: 'hb-hero' }, h('h1', {}, greeting(now, firstName(user))), h('p', {}, now.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }))),
        h('div', { class: 'hb-stats' }, stat('Name cards', String(count)), stat('Meetings', String(stats ? stats.upcoming.length : 0)), stat(cs.label, cs.value, cs.unit, cs.tone))),
      h('section', { class: 'card hb-card hb-today', 'aria-labelledby': 'hbToday' }, h('h2', { id: 'hbToday' }, 'Today'),
        items.length ? h('div', { class: 'hb-list' }, items.map(row)) : h('p', { class: 'hint' }, 'You are all caught up.')),
      h('section', { class: 'hb-apps', 'aria-labelledby': 'hbApps' }, h('h2', { class: 'hb-sh', id: 'hbApps' }, 'Your apps'),
        h('div', { class: 'hb-tiles' }, CATEGORIES.flatMap((c) => c.fns.map((f) => tile(c, f))))),
      stats ? h('section', { class: 'card hb-card hb-recent', 'aria-labelledby': 'hbRecent' }, h('h2', { id: 'hbRecent' }, 'Recent name cards'),
        h('div', { class: 'hb-people' }, (stats.recent || []).map(person),
          h('button', { class: 'hb-person', type: 'button', 'aria-label': 'Scan a name card', onclick: () => go('sales/cards') }, h('span', { class: 'hb-pav add' }, ic('plus')), h('span', { class: 'hb-pname' }, 'Scan')))) : null,
    );
  }

  function paintApps() {
    const el = $('#viewApps');
    if (!el.firstChild) {
      const box = h('div', { class: 'hb-cats' }), none = h('p', { class: 'hint', hidden: '' }, 'No function matches that.');
      const search = h('input', { type: 'search', id: 'hbSearch', placeholder: 'Search functions', 'aria-label': 'Search functions', autocomplete: 'off' });
      CATEGORIES.forEach((c) => box.append(h('section', { class: 'card hb-card hb-cat tone-' + c.tone, 'data-cat': c.id },
        h('h2', {}, h('span', { class: 'hb-cicon' }, ic(c.icon)), c.name),
        c.fns.map((f) => h('button', { class: 'hb-fn', type: 'button', 'data-find': `${f.name} ${f.desc} ${c.name}`.toLowerCase(), onclick: () => go(`${c.id}/${f.id}`) },
          h('span', { class: 'hb-ficon' }, ic(f.icon)), h('span', { class: 'hb-ftext' }, h('b', {}, f.name), h('small', {}, f.desc)), ic('chevron'))))));
      search.addEventListener('input', () => {
        const q = search.value.trim().toLowerCase();
        let any = false;
        box.querySelectorAll('.hb-cat').forEach((card) => {
          let n = 0;
          card.querySelectorAll('.hb-fn').forEach((b) => { const ok = !q || b.dataset.find.indexOf(q) >= 0; b.hidden = !ok; if (ok) n++; });
          card.hidden = !n; if (n) any = true;
        });
        none.hidden = any;
      });
      el.append(h('h1', { class: 'hb-title' }, 'Apps'), h('div', { class: 'hb-search' }, search), box, none);
    }
  }

  /* the Me page lists whatever the account menu in the top bar offers right now, so the two never differ */
  function paintMe() {
    const user = root.Auth && root.Auth.get(), name = (user && user.name) || '', email = (user && user.email) || '';
    const initials = (name ? name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('') : (email[0] || 'G')).toUpperCase();
    const items = Array.from(doc.querySelectorAll('#acMenu [role=menuitem]')).filter((b) => !b.hidden);
    $('#viewMe').replaceChildren(
      h('h1', { class: 'hb-title' }, 'Me'),
      h('div', { class: 'card hb-card hb-me' }, h('span', { class: 'hb-av', 'aria-hidden': 'true' }, initials),
        h('div', {}, h('b', {}, name || 'Guest'), h('small', {}, email || 'Not signed in'))),
      h('section', { class: 'card hb-card' }, h('div', { class: 'hb-list' }, items.map((b) => {
        const svg = b.querySelector('svg');
        return h('button', { class: 'hb-row', type: 'button', onclick: () => b.click() }, svg ? svg.cloneNode(true) : ic('me'), h('span', {}, (b.querySelector('span') || b).textContent.trim()), ic('chevron'));
      }))),
    );
  }

  /* the person at the bottom of the sidebar (computer only): opens Me; the arrow signs out, the same as the account menu */
  function paintUser() {
    const user = root.Auth && root.Auth.get(), name = (user && user.name) || '', email = (user && user.email) || '';
    const set = (id, t) => { const e = $(id); if (e) e.textContent = t; };
    set('#hnAv', (name ? name.split(/s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('') : (email[0] || 'G')).toUpperCase());
    set('#hnName', name || 'Guest'); set('#hnSub', email || 'Not signed in');
    const out = $('#hnOut'); if (out) { const t = email ? 'Sign out' : 'Sign in'; out.title = t; out.setAttribute('aria-label', t); }
  }

  function buildNav() {
    const tab = (key, label, cls) => h('button', { class: 'hn-tab ' + cls, type: 'button', 'data-key': key, onclick: () => go(key) }, ic(key), h('span', {}, label));
    $('#hubNav').replaceChildren(
      tab('home', 'Home', 'hn-home'), tab('apps', 'Apps', 'hn-apps'),
      h('div', { class: 'hn-cats' }, CATEGORIES.map((c) => h('div', { class: 'hn-cat' }, h('p', { class: 'hn-head' }, c.name),
        c.fns.map((f) => h('button', { class: 'hn-fn', type: 'button', 'data-key': `${c.id}/${f.id}`, onclick: () => go(`${c.id}/${f.id}`) }, ic(f.icon), f.name))))),
      tab('me', 'Me', 'hn-me'),
      h('div', { class: 'hn-user' },
        h('button', { class: 'hn-who', type: 'button', onclick: () => go('me') }, h('span', { class: 'hb-av', id: 'hnAv', 'aria-hidden': 'true' }), h('span', { class: 'hn-wtext' }, h('b', { id: 'hnName' }), h('small', { id: 'hnSub' }))),
        h('button', { class: 'hn-out', id: 'hnOut', type: 'button', onclick: () => $('#btnSignOut').click() }, ic('out'))));
    $('#fnBar').replaceChildren(h('button', { class: 'link', type: 'button', onclick: () => go('apps') }, ic('back'), 'Apps'));
  }

  /* init(showView): called once by js/app.js. enter(): after sign-in, opens the page in the address (or Home). */
  function init(showView) {
    show = showView;
    buildNav();
    root.addEventListener('hashchange', () => { if (!locked()) apply(parseRoute(root.location.hash) || parseRoute('#/home')); });
  }
  function enter() {
    const r = parseRoute(root.location.hash);
    if (!r) root.history.replaceState(null, '', hashFor('home'));
    apply(r || parseRoute('#/home'));
  }

  return Object.assign({ init, enter, go }, pure);
});
