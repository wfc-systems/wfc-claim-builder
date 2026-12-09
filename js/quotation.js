/* Flow quotation: the parts that need no browser. Ported from the Yutech admin dashboard (src/quote.ts, the save rules in src/server.ts and the
   price maths in public/app.js), with the same rules and the same printed sheet. It has no screen, no storage, no PDF and no mail: the page that
   uses it keeps the quotations, makes the PDF and the email draft. Supplier cost, its source and the mark-up never reach the sheet or the email.
   Tests: node tests/quotation.test.js (every company and person in them is made up). */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api; else root.Quotation = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* ---------- small helpers ---------- */
  const n0 = (v) => Number(String(v == null ? '' : v).replace(/,/g, '')) || 0;
  const money = (n) => (Math.round(n * 100) / 100).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ESC[c]);
  const br = (s) => esc(s).replace(/\r?\n/g, '<br>');
  const dmy = (iso) => (iso ? `${+iso.slice(8, 10)}/${+iso.slice(5, 7)}/${iso.slice(0, 4)}` : '');       // 2026-11-05 -> 5/11/2026, the way printed quotations show the date

  const STATUSES = ['draft', 'sent', 'won', 'lost'];
  const TAXES = [['No tax', 0], ['SST 6%', 0.06], ['SST 8%', 0.08], ['SST 10%', 0.10]];
  const CURRENCIES = ['RM', 'USD', 'SGD', 'EUR'];

  /* The settings the sheet reads. The company's name, address and legal name (the letterhead, copied from the Yutech dashboard's WFC Systems settings on the
     user's say-so, 2026-12-08) are the defaults. A person's own details (the letterhead email, telephone, the contact name, the mobile number, the signature)
     stay empty on purpose: this repo is public, so they are typed in once on the device, never written here. */
  const VALIDITY_NOTE = 'days from the quotation date mentioned above.';          // the printed wording was "mention-above" (and "our's" below): corrected on the user's say-so, 2026-12-08
  const SETTINGS_DEFAULTS = {
    company_name: 'WFC Systems Sdn Bhd', company_address: 'SK 1 Residensi, G11, Jalan PSK 4,\nPusat Perdagangan Seri Kembangan\n43300 Seri Kembangan, Selangor', company_tel: '', company_email: '', legal_name: 'WFC Systems Sdn. Bhd.',
    contact_name: '', contact_phone: '', signer: '',
    credit_days: '30', validity_days: '30', delivery_terms: 'DDP to your factory',
    bank_note: 'All bank charges (remitter & beneficiary) are for your account and must not be deducted from our invoice.',
    order_note: 'Please indicate our quotation number in your order confirmation.',
    validity_note: VALIDITY_NOTE,
    quo_seq: '1', default_markup: '20',
  };

  /* ---------- the printed sheet ---------- */
  /* one letterhead (WFC Systems, decided 2026-12-08): the name, address, Tel and email come from the settings; no Tel line while the number is empty */
  const legalOf = (s) => s.legal_name || s.company_name || '';
  const withDefaults = (s) => Object.assign({}, SETTINGS_DEFAULTS, s);

  /* the notes under the total, in the order of the printed quotations; a row without a name is a sentence on its own */
  function termRows(d, s) {
    const rows = [
      ['', s.order_note], ['Delivery terms', d.delivery_terms], ['Delivery period', d.delivery_period || '-'],
      ['Offer validity', d.validity_days ? `${d.validity_days} ${s.validity_note || VALIDITY_NOTE}` : ''],
      ['Payment terms', d.payment_terms], ['Warranty', d.warranty], ['Other terms', d.other_terms], ['Notes', d.notes], ['', s.bank_note],
    ];
    return rows.filter((r) => r[1]);
  }

  const HEX = /^#[0-9a-f]{6}$/i;
  /* an item's formatted description (see cleanRuns) as HTML: each piece is text, escaped, with the marks turned into inline styles */
  const runsHtml = (runs) => runs.map((r) => {
    const st = [r.b && 'font-weight:bold', r.i && 'font-style:italic', r.u && 'text-decoration:underline', r.c && HEX.test(r.c) && `color:${r.c}`, r.h && HEX.test(r.h) && `background-color:${r.h}`,
      r.x && 'border:1px solid #000;padding:0 2px'].filter(Boolean).join(';');
    const h = esc(r.t).replace(/\r?\n/g, '<br>').replace(/ {2,}/g, (m) => ' ' + '&nbsp;'.repeat(m.length - 1)).replace(/(^|<br>) /g, '$1&nbsp;');       // indentation survives
    return st ? `<span style="${st}">${h}</span>` : h;
  }).join('');

  const SERIF = "'Palatino Linotype','Book Antiqua',Palatino,Georgia,serif", SANS = "Calibri,'Segoe UI',Arial,sans-serif";
  /* detail lines keep their indentation (leading spaces become non-breaking ones, because mail programs squash spaces) */
  const lines = (t) => String(t).split(/\r?\n/).map((l) => esc(l).replace(/^ +/, (m) => '&nbsp;'.repeat(m.length))).join('<br>');
  const corner = (side) => `<td style="width:26px;height:12px;padding:0;font-size:1px;line-height:1px;${side.split(' ').map((x) => `border-${x}:1.5px solid #000`).join(';')}">&nbsp;</td>`;

  /* One sheet laid out like the printed quotations (logo and letterhead, QUOTATION with the number, the client in corner brackets with the date and contacts
     beside it, an item list without boxes, the total with its double line, the notes with arrow bullets, signature). Inline styles and tables only, so the
     screen draws it the same wherever it is shown. `logo` is the logo picture's address (a path or a data address). Supplier cost and mark-up are not part of it. */
  function sheet(d, s, logo) {
    s = withDefaults(s);
    const cur = d.currency || 'RM', client = d.client || {};
    const items = (d.items || []).filter((i) => i.desc);
    const sub = items.reduce((t, i) => t + i.qty * i.price, 0), tax = sub * (d.tax_rate || 0), total = sub + tax;
    const base = `font:12px/1.4 ${SERIF};color:#000`;
    const u = 'text-decoration:underline';
    // the meta block and the item list share one set of columns (number | description | Qty | UOM | price | total), so the right-hand block (number, date,
    // contacts) starts exactly where the Qty column ends and the two line up, whatever the page width
    const cols = '<colgroup><col style="width:30px"><col><col style="width:44px"><col style="width:56px"><col style="width:120px"><col style="width:120px"></colgroup>';
    // a line that is too long for its column goes on to the next line, even a word that has no spaces to break at; the number columns keep their width
    const wrap = 'overflow-wrap:anywhere;word-break:break-word';
    // one grid for the number, date and contacts, so every colon and every value lines up
    const row = (label, value, bold) => `<tr style="${bold ? 'font:bold 11px/1.5 Arial,Helvetica,sans-serif' : ''}"><td style="padding:0;width:96px">${label}</td><td style="padding:0;width:16px">:</td><td style="padding:0">${value}</td></tr>`;
    const desc = (text, runs) => {
      const parts = String(text).split(/\r?\n/), first = parts[0], rest = parts.slice(1);
      return rest.length ? `<div style="font:bold 12px/1.4 ${SANS};text-decoration:underline">${esc(first)}</div><div style="font:12px/1.45 ${SANS}">${runs && runs.length ? runsHtml(runs) : lines(rest.join('\n'))}</div>` : esc(first);
    };
    const sumRow = (label, value, last) => `<tr><td style="padding:2px 12px 2px 0;text-align:right;${base}">${label}</td><td style="width:240px;padding:2px 4px;text-align:right;${base}${last ? ';border-top:1px solid #000;border-bottom:3px double #000' : ''}">${value}</td></tr>`;
    return `<div style="${base};max-width:760px">
<table style="width:100%;border-collapse:collapse"><tr>
  <td style="width:166px;padding:0 10px 6px 0;vertical-align:middle"><img src="${esc(logo)}" alt="WFC Systems" width="150" style="display:block;border:0"></td>
  <td style="padding:0 0 6px;vertical-align:middle"><div style="font:italic bold 20px/1.3 ${SANS};color:#0a5cf5">${esc(s.company_name)}</div>
    <div style="font:10.5px/1.4 ${SANS};color:#444">${br(s.company_address)}${s.company_tel ? `<br>Tel : ${esc(s.company_tel)}` : ''}<br><span>Email: ${esc(s.company_email)}</span></div></td></tr></table>
<div style="border-top:1px solid #000;margin:2px 0 10px"></div>
<table style="width:100%;table-layout:fixed;border-collapse:collapse">${cols}
  <tr><td colspan="3" style="padding:0 0 4px;text-align:center;font:bold 18px/1.2 Arial,Helvetica,sans-serif">QUOTATION</td>
  <td colspan="3" style="padding:5px 0 0"><table style="border-collapse:collapse;${base}">${row('Quo No.', esc(d.quo_no), true)}</table></td></tr>
  <tr><td colspan="3" style="padding:0 26px 0 0;vertical-align:top"><table style="width:100%;border-collapse:collapse">
    <tr>${corner('top left')}<td style="padding:0"></td>${corner('top right')}</tr>
    <tr><td colspan="3" style="padding:3px 8px 3px 30px;${base};${wrap}">${esc(client.name)}<br>${br(client.address)}${client.phone ? `<br>Tel : ${esc(client.phone)}` : ''}${d.attn ? `<br>Attn : ${esc(d.attn)}` : ''}</td></tr>
    <tr>${corner('bottom left')}<td style="padding:0"></td>${corner('bottom right')}</tr></table></td>
  <td colspan="3" style="padding:14px 0 0;vertical-align:top"><table style="border-collapse:collapse;${base}">
    ${row('Date', esc(dmy(d.date)))}${row('Your contact', esc(d.contact_name))}${row('Handphone', esc(d.contact_phone))}${row('&nbsp;', '&nbsp;')}${row('Page', '1 of 1')}</table></td></tr></table>
<div style="border-top:1px solid #000;margin:10px 0 10px"></div>
<p style="margin:0 0 8px">Dear ${esc(d.attn || 'Sir/Madam')},</p>
<p style="margin:0 0 14px">Thank you for your enquiry, we are pleased to quote as per below:</p>
<table style="width:100%;table-layout:fixed;border-collapse:collapse;${base}">${cols}
  <tr><td></td><td style="${u}">Description</td><td style="text-align:right;white-space:nowrap;${u}">Qty</td><td style="padding-left:12px;${u}">UOM</td><td style="text-align:right;white-space:nowrap;${u}">U/ Price (${esc(cur)})</td><td style="text-align:right;white-space:nowrap;${u}">Total (${esc(cur)})</td></tr>
  ${items.map((i, n) => `<tr><td style="padding:2px 0 14px;vertical-align:top">${n + 1}</td><td style="padding:2px 24px 14px 0;vertical-align:top;${wrap}">${desc(i.desc, i.runs)}</td><td style="padding:2px 0 14px;vertical-align:top;text-align:right">${esc(i.qty)}</td><td style="padding:2px 0 14px 12px;vertical-align:top">${esc(i.uom)}</td><td style="padding:2px 0 14px;vertical-align:top;text-align:right">${money(i.price)}</td><td style="padding:2px 0 14px;vertical-align:top;text-align:right">${money(i.qty * i.price)}</td></tr>`).join('')}
</table>
<table style="margin-left:auto;border-collapse:collapse;margin-top:6px">
  ${d.tax_rate ? `${sumRow('Subtotal :', money(sub))}${sumRow(`${esc(d.tax_label)} :`, money(tax))}` : ''}${sumRow(`Total (${esc(cur)}) :`, money(total), true)}</table>
<p style="margin:16px 0 0">We trust that the above offer meets your requirement. Please do not hesitate to contact us should you require<br>further clarification.<br>We are happy to answer all your questions, and are looking forward to establishing business with you.</p>
<div style="margin:14px 0 2px;font-style:italic">Notes:</div>
<table style="border-collapse:collapse;margin-left:22px;${base}">
  ${termRows(d, s).map(([k, v]) => `<tr><td style="width:18px;padding:1px 0;vertical-align:top;font-family:'Segoe UI Symbol','Arial Unicode MS',sans-serif">&#8680;</td>${k ? `<td style="width:116px;padding:1px 0;vertical-align:top">${esc(k)}:</td><td style="padding:1px 0;${wrap}">${lines(v)}</td>` : `<td colspan="2" style="padding:1px 0;${wrap}">${lines(v)}</td>`}</tr>`).join('')}</table>
<div style="border-top:1px solid #000;margin:8px 0 8px"></div>
<div>Best regards,</div>
<div style="margin-left:26px">${esc(legalOf(s))}</div>
<div style="margin:4px 0 0 56px;font:italic 24px/1.2 'Monotype Corsiva','Segoe Script','Lucida Handwriting','Brush Script MT',cursive">${esc(s.signer)}</div>
<div style="width:250px;border-top:1px solid #000;margin-top:2px;padding-top:4px;text-align:center;font:bold 10px Arial,Helvetica,sans-serif">Authorised Signature</div>
</div>`;
  }

  /* ---------- the email: a cover note, with the quotation attached as a PDF ---------- */
  const emailBody = (cover) => ({ html: `<div style="font:14px/1.5 Arial,Helvetica,sans-serif;color:#111;max-width:800px">${br(cover)}</div>`, text: cover });
  const subjectFor = (d) => (d.reply_subject ? `${/^re:/i.test(d.reply_subject) ? '' : 'RE: '}${d.reply_subject} (Quotation ${d.quo_no})` : `Quotation ${d.quo_no}`);
  const coverNote = (d, s) => `Dear ${d.attn || 'Sir/Madam'},\n\nThank you for your enquiry. Please find our quotation ${d.quo_no} attached.\n\nBest regards,\n${(s && s.signer) || ''}\n${legalOf(s || {})}`;
  const pdfName = (d) => `Quotation ${d.quo_no}.pdf`.replace(/[\\/:*?"<>|\r\n]+/g, '-');
  const EMAIL = /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/;
  /* what the person typed in the send box: { ok, error } or { ok, to, cc, subject } */
  function checkMail(b) {
    const to = String((b && b.to) || '').trim(), cc = String((b && b.cc) || '').trim(), subject = String((b && b.subject) || '').trim().slice(0, 200);
    if (!EMAIL.test(to)) return { ok: false, error: "Enter the customer's email address." };
    if (cc && !cc.split(/[,;]\s*/).every((a) => EMAIL.test(a))) return { ok: false, error: 'The Cc address does not look right.' };
    if (!subject) return { ok: false, error: 'Enter a subject.' };
    return { ok: true, to, cc, subject };
  }
  /* a send (a draft opened) is on the record: the log grows, and a draft becomes sent (a won or lost one stays as it is). Returns a new object. */
  function markSent(q, to, subject, at) {
    const sent = (Array.isArray(q.data && q.data.sent) ? q.data.sent : []).concat([{ at: at || new Date().toISOString(), to, subject }]);
    return Object.assign({}, q, { status: q.status === 'draft' ? 'sent' : q.status, data: Object.assign({}, q.data, { sent }) });
  }

  /* ---------- numbering ---------- */
  /* the part before the first dash in a quotation number: C.S. Yap Metalparts -> CSYAP, Konica Minolta Business -> KONICA */
  function clientCode(name) {
    const raw = String(name || '').trim().toUpperCase().split(/\s+/);
    if (/^([A-Z]\.){2,}$/.test(raw[0] || '')) return (raw[0].replace(/\./g, '') + (raw[1] || '').replace(/[^A-Z0-9]/g, '')).slice(0, 8);
    const words = raw.map((w) => w.replace(/[^A-Z0-9]/g, '')).filter((w) => w && !/^(SDN|BHD|THE|AND|PTE|LTD)$/.test(w));
    const first = words[0] || 'CLIENT';
    return (first.length <= 3 && words[1] ? first + words[1] : first).slice(0, 8);
  }
  /* KONICA-1382026-1320: client code, day + month + year (no zero padding), running number. With no client the code is QUO. */
  function autoNo(code, iso, seq) {
    const p = String(iso).split('-');
    return `${code || 'QUO'}-${+p[2]}${+p[1]}${p[0]}-${seq}`;
  }
  /* after saving a quotation the running number moves past the one just used (KONICA-1382026-1320R -> next is 1321); it never goes back */
  function nextSeq(quoNo, current) {
    const m = String(quoNo).match(/-(\d{1,6})R?$/), used = m ? Number(m[1]) : NaN, next = Number(current);
    return used >= next ? used + 1 : next;
  }
  /* a number is taken when another quotation has it (a revision adds R) */
  const numberTaken = (list, quoNo, exceptId) => (list || []).some((q) => q.quo_no === quoNo && String(q.id) !== String(exceptId));
  /* a copy as a new draft: today's date, the number with one R at the end, nothing sent yet */
  const revise = (d, today) => Object.assign({}, d, { id: null, date: today, quo_no: String(d.quo_no).replace(/R?$/, 'R'), sent: [] });

  /* ---------- delivery period ---------- */
  const num = (v) => String(v == null ? '' : v).trim().slice(0, 10).replace(/[^\d.]/g, '');         // digits and a dot only
  /* two number boxes (from, to) and weeks or days: "3 weeks upon PO confirmation", "3 - 4 days upon PO confirmation"; with no numbers the old free text stays */
  function deliveryPeriod(d) {
    const f = num(d.delivery_from), t = num(d.delivery_to), unit = d.delivery_unit === 'days' ? 'days' : 'weeks';
    return f || t ? `${f && t ? `${f} - ${t}` : f || t} ${unit} upon PO confirmation` : String(d.delivery_period == null ? '' : d.delivery_period).trim().slice(0, 300);
  }
  /* a quotation saved before the delivery period had its own boxes: "4-6 weeks upon PO confirmation" goes back into the two boxes and the weeks / days choice */
  function legacyDelivery(d) {
    if (d.delivery_from != null) return {};
    const m = /^\s*(\d+(?:\.\d+)?)(?:\s*(?:-|to)\s*(\d+(?:\.\d+)?))?\s*(week|day)?s?\b/i.exec(d.delivery_n ? `${d.delivery_n} ${d.delivery_unit || 'weeks'}` : d.delivery_period || '');
    return m && (m[3] || d.delivery_n) ? { delivery_from: m[1], delivery_to: m[2] || '', delivery_unit: /day/i.test(m[3] || d.delivery_unit || '') ? 'days' : 'weeks' } : {};
  }

  /* ---------- prices and totals ---------- */
  const defaultMarkup = (s) => { const v = parseFloat(s && s.default_markup); return Number.isFinite(v) && v >= 0 ? v : 20; };
  /* a line's unit price follows its supplier cost plus the mark-up, until a price is typed by hand (then it is "manual" and the mark-up leaves it alone) */
  const autoOn = (it) => n0(it.cost) > 0 && !it.manual;
  function autoPrice(it, markup) { if (autoOn(it)) it.price = Math.round(n0(it.cost) * (1 + n0(markup) / 100) * 100) / 100; return it; }
  const totals = (d) => { const sub = (d.items || []).reduce((t, i) => t + n0(i.qty) * n0(i.price), 0), tax = sub * (d.tax_rate || 0); return { sub, tax, total: sub + tax }; };
  /* the line only the person making the quotation sees: what the lines cost, what is left, and the margin of the selling price; null when no line has a cost */
  function internal(d) {
    const costed = (d.items || []).filter((i) => n0(i.cost) > 0 && n0(i.qty) > 0);
    if (!costed.length) return null;
    const cost = costed.reduce((t, i) => t + n0(i.qty) * n0(i.cost), 0), revenue = costed.reduce((t, i) => t + n0(i.qty) * n0(i.price), 0);
    return { cost, revenue, profit: revenue - cost, margin: revenue ? (revenue - cost) / revenue * 100 : 0 };
  }
  /* the list buttons of the description editor put a mark at the start of a line: a bullet, or a number in one of four styles (plain text, so it prints and
     emails as typed). LIST_MARK finds a mark that is already there. */
  const BULLETS = ['•', '–', '▪'], NUMBERS = ['1.', '1)', 'a)', 'i)'];
  const LIST_MARK = /^(?:[•–▪]|\d{1,3}[.)]|[a-z][.)]|[ivx]{2,6}[.)])[  ]/i;
  const roman = (n) => { let s = ''; for (const [v, r] of [[10, 'x'], [9, 'ix'], [5, 'v'], [4, 'iv'], [1, 'i']]) while (n >= v) { s += r; n -= v; } return s; };
  function listMark(style, k) {
    if (BULLETS.includes(style)) return style;
    const n = Math.max(1, Math.floor(k) || 1);
    return style === 'a)' ? String.fromCharCode(97 + (n - 1) % 26) + ')' : style === 'i)' ? roman(n) + ')' : n + (style === '1)' ? ')' : '.');
  }
  /* an item's words are kept as one text: the first line is the title, the lines under it the description */
  function splitDesc(text) {
    const s = String(text || ''), n = s.indexOf('\n');
    return n < 0 ? { title: s, details: '' } : { title: s.slice(0, n), details: s.slice(n + 1) };
  }

  /* ---------- what is stored: stored data is untrusted too, so every save goes through clean() ---------- */
  const str = (v, max) => String(v == null ? '' : v).trim().slice(0, max == null ? 500 : max);
  const isoDate = (v) => { const s = str(v, 10); return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null; };
  const amount = (v) => { const n = Number(String(v == null ? '' : v).replace(/,/g, '')); return Number.isFinite(n) && n >= 0 && n < 1e12 ? Math.round(n * 100) / 100 : null; };
  const posId = (v) => { const n = Number(v); return Number.isInteger(n) && n > 0 ? n : null; };
  /* the formatted part of an item's description: pieces of text with bold / italic / underline / box and an optional text and highlight colour; anything
     else is dropped, so what is stored can only ever be text plus those marks. Null when nothing in it is formatted. */
  function cleanRuns(v) {
    if (!Array.isArray(v)) return null;
    let left = 2800;
    const runs = v.slice(0, 400).map((r) => {
      r = r || {};
      const t = String(r.t == null ? '' : r.t).replace(/\r/g, '').slice(0, Math.max(0, left)); left -= t.length;           // not trimmed: the spaces and line breaks between the pieces are part of the text
      const o = { t };
      if (r.b === true) o.b = true;
      if (r.i === true) o.i = true;
      if (r.u === true) o.u = true;
      if (r.x === true) o.x = true;
      if (typeof r.c === 'string' && HEX.test(r.c)) o.c = r.c.toLowerCase();
      if (typeof r.h === 'string' && HEX.test(r.h)) o.h = r.h.toLowerCase();
      return o;
    }).filter((r) => r.t);
    return runs.some((r) => Object.keys(r).length > 1) ? runs : null;
  }
  /* what may be stored: { data, total } or an Error with a plain message. `prev` is the record being replaced (what was already sent stays on it). */
  function clean(d, prev) {
    d = d || {};
    // a line with no description is dropped: the sheet never printed it, and Yutech's total still counted it, so the stored total and the printed one could differ
    const items = (Array.isArray(d.items) ? d.items : []).slice(0, 80).map((i) => {
      i = i || {};
      return { desc: str(i.desc, 3000), runs: cleanRuns(i.runs), qty: amount(i.qty) || 0, uom: str(i.uom, 20), price: amount(i.price) || 0, cost: amount(i.cost) || null, src: str(i.src, 200), warn: str(i.warn, 200), manual: !!i.manual };
    }).filter((i) => i.desc);
    if (!items.length) throw new Error('Add at least one item with a description');
    const quo_no = str(d.quo_no, 60); if (!quo_no) throw new Error('Quotation number is missing or not valid');
    const when = isoDate(d.date); if (!when) throw new Error('Date is missing or not valid');
    const rate = Math.min(Math.max(Number(d.tax_rate) || 0, 0), 1);
    const subtotal = items.reduce((t, i) => t + i.qty * i.price, 0);
    const c = d.client || {};
    const data = {
      quo_no, brand: 'wfc', client_id: posId(d.client_id), client: { name: str(c.name, 200), address: str(c.address, 500), phone: str(c.phone, 60) },
      date: when, attn: str(d.attn, 100), contact_name: str(d.contact_name, 100), contact_phone: str(d.contact_phone, 60),
      validity_days: Math.max(0, Math.floor(Number(d.validity_days)) || 0), delivery_terms: str(d.delivery_terms, 300),
      delivery_from: num(d.delivery_from), delivery_to: num(d.delivery_to), delivery_unit: d.delivery_unit === 'days' ? 'days' : 'weeks', delivery_period: deliveryPeriod(d),
      payment_terms: str(d.payment_terms, 500), warranty: str(d.warranty, 300), other_terms: str(d.other_terms, 1500), notes: str(d.notes, 1500),
      currency: str(d.currency, 5) || 'RM', tax_label: str(d.tax_label, 30), tax_rate: rate, items,
      markup: Math.min(Math.max(Number(d.markup) || 0, 0), 1000), enquiry_id: str(d.enquiry_id, 300) || null, reply_subject: str(d.reply_subject, 300) || null,
      sent: Array.isArray(prev && prev.sent) ? prev.sent : [],
    };
    return { data, total: Math.round(subtotal * (1 + rate) * 100) / 100 };
  }
  /* a client preset (filled in once: address, contact, terms): { id, name, code, address, phone, attn, email, payment_terms, delivery_terms } or an Error with a plain message */
  function cleanClient(c) {
    c = c || {};
    const name = str(c.name, 200); if (!name) throw new Error('Company name is missing');
    const email = str(c.email, 200); if (email && !EMAIL.test(email)) throw new Error('The purchaser email does not look right');
    const code = str(c.code, 12).toUpperCase().replace(/[^A-Z0-9]/g, '') || clientCode(name);
    return { id: posId(c.id), name, code, address: str(c.address, 500), phone: str(c.phone, 60), attn: str(c.attn, 100), email, payment_terms: str(c.payment_terms, 500), delivery_terms: str(c.delivery_terms, 300) };
  }
  /* choosing a client fills in its printed details, its contact and its usual terms (the quotation keeps its own copy of the printed details); no client clears the choice */
  function applyClient(d, c) {
    if (!c) return { client_id: null, client: { name: '', address: '', phone: '' } };
    return { client_id: c.id, client: { name: c.name, address: c.address || '', phone: c.phone || '' }, attn: c.attn || '',
      payment_terms: c.payment_terms || d.payment_terms, delivery_terms: c.delivery_terms || d.delivery_terms };
  }
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  /* "Valid until 5 December 2026" for a quotation dated 2026-11-05 that is valid for 30 days; empty when there is no date or no days */
  function validUntil(iso, days) {
    const n = Math.floor(Number(days));
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(iso)) || !(n > 0)) return '';
    const d = new Date(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10) + n));
    return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
  }

  /* a blank quotation from the settings */
  const blank = (s, today) => {
    s = withDefaults(s);
    return {
      id: null, quo_no: '', brand: 'wfc', client_id: null, client: { name: '', address: '', phone: '' }, date: today, attn: '', contact_name: s.contact_name, contact_phone: s.contact_phone,
      validity_days: Number(s.validity_days) || 30, delivery_terms: s.delivery_terms, delivery_from: '', delivery_to: '', delivery_unit: 'weeks', delivery_period: '', payment_terms: `${Number(s.credit_days) || 30} days`,
      warranty: '', other_terms: '', notes: '', currency: 'RM', tax_label: 'No tax', tax_rate: 0, markup: defaultMarkup(s), enquiry_id: null, reply_subject: null,
      items: [{ desc: '', runs: null, qty: 1, uom: 'LOT', price: 0, cost: null, src: '', warn: '', manual: false }], sent: [],
    };
  };

  return {
    STATUSES, TAXES, CURRENCIES, SETTINGS_DEFAULTS, VALIDITY_NOTE,
    n0, money, esc, dmy, legalOf, withDefaults, sheet, termRows,
    emailBody, subjectFor, coverNote, pdfName, checkMail, markSent,
    clientCode, autoNo, nextSeq, numberTaken, revise, deliveryPeriod, legacyDelivery,
    defaultMarkup, autoOn, autoPrice, totals, internal, splitDesc, BULLETS, NUMBERS, LIST_MARK, listMark, cleanRuns, clean, cleanClient, applyClient, validUntil, blank,
  };
});
