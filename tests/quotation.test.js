/* Flow quotation: the parts that need no browser. node tests/quotation.test.js  (every company, person and price here is made up) */
'use strict';
const assert = require('assert');
const Q = require('../js/quotation.js');

const ok = (name, fn) => { fn(); console.log('ok  ' + name); };

// a made-up company letterhead
const S = {
  company_name: 'Sample Systems Sdn Bhd', company_address: '2 Sample Lane\n43000 Testville', company_tel: '', company_email: 'office@sample-systems.example', legal_name: 'Sample Systems Sdn. Bhd.',
  contact_name: 'Pat Example', contact_phone: '000-0000000', signer: 'Pat',
};
const D = () => ({
  quo_no: 'ACME-5112026-1321', client_id: 1, client: { name: 'Acme <Parts> Sdn Bhd', address: 'Lot 1, Shah Alam', phone: '03-1111' }, date: '2026-11-05', attn: 'Mr. Lim',
  contact_name: 'Pat Example', contact_phone: '000-0000000', validity_days: 30, delivery_terms: 'DDP to your factory', delivery_period: '1 week', payment_terms: '30 days', warranty: '', other_terms: '', notes: '',
  currency: 'RM', tax_label: 'SST 8%', tax_rate: 0.08, markup: 20, enquiry_id: '<enq1@acme>', reply_subject: 'Enquiry for parts', sent: [],
  items: [{ desc: 'SMC fitting <KQ2H06-01AS>', qty: 50, uom: 'pcs', price: 15.01, cost: 12.34, src: 'SECRET-SUPPLIER', manual: false, warn: 'x' }, { desc: 'Service call', qty: 1, uom: 'LOT', price: 300, cost: null }],
});
const d = D(), html = Q.sheet(d, S, '/wfc-logo.png');

ok('the sheet escapes everything from the data and adds up with the tax', () => {
  assert.match(html, /ACME-5112026-1321/);
  assert.match(html, /Acme &lt;Parts&gt; Sdn Bhd/);
  assert.match(html, /SMC fitting &lt;KQ2H06-01AS&gt;/);
  assert.match(html, /750\.50/, '50 x 15.01 is the line total');
  assert.match(html, /Total \(RM\) :<\/td><td[^>]*>1,134\.54/, '(750.50 + 300) x 1.08 with SST');
  assert.match(html, /SST 8% :<\/td><td[^>]*>84\.04/);
});

ok('supplier cost, its source name and the mark-up never reach the customer', () => {
  assert.doesNotMatch(html, /12\.34|SECRET-SUPPLIER|markup|mark-up|cost/i);
  const email = Q.emailBody(Q.coverNote(d, S));
  assert.doesNotMatch(email.html + email.text, /12\.34|SECRET-SUPPLIER|markup|mark-up|cost/i);
  assert.strictEqual(JSON.stringify(Q.coverNote(d, S)).includes('SECRET'), false);
});

ok('the layout follows the printed quotations', () => {
  assert.match(html, /src="\/wfc-logo\.png"/);
  assert.match(html, />Quo No\.<\/td><td[^>]*>:<\/td><td[^>]*>ACME-5112026-1321</, 'the number sits in the same grid as the date and contacts, so the colons line up');
  assert.match(html, />Date<\/td><td[^>]*>:<\/td><td[^>]*>5\/11\/2026</, 'the date is day/month/year with no padding');
  assert.strictEqual((html.match(/<td style="padding:0;width:96px">/g) || []).length, 6, 'one label column for the number, date, contact, handphone, a blank and the page');
  assert.match(html, /padding:3px 8px 3px 30px[^>]*>Acme/, 'the client lines start where the Description column starts');
  const cg = html.match(/<colgroup>.*?<\/colgroup>/g) || [];
  assert.deepStrictEqual([cg.length, cg[0] === cg[1]], [2, true], 'the number/date block and the item list share one set of columns');
  assert.match(html, /Thank you for your enquiry, we are pleased to quote as per below:/);
  assert.match(html, /We trust that the above offer meets your requirement/);
  assert.match(html, /30 days from the quotation date mentioned above\./, 'the validity wording, corrected from "mention-above"');
  assert.match(html, /Delivery period:<\/td><td[^>]*>1 week</);
  assert.match(html, /Authorised Signature/);
  assert.match(html, /Please indicate our quotation number in your order confirmation/, 'the order note is there by default (the printed one said "our\'s")');
});

ok('a description: bold title, indented details, long words wrap, numbers never wrap', () => {
  const multi = Q.sheet(Object.assign(D(), { delivery_period: '', items: [{ desc: 'Barrier Gate\n i) Supply\n  ii) Install', qty: 1, uom: 'Unit', price: 10 }] }), S, '/x.png');
  assert.match(multi, /<div style="font:bold 12px[^"]*;text-decoration:underline">Barrier Gate<\/div><div[^>]*>&nbsp;i\) Supply<br>&nbsp;&nbsp;ii\) Install<\/div>/);
  assert.match(multi, /Delivery period:<\/td><td[^>]*>-</, 'no delivery period prints a dash');
  const long = Q.sheet(Object.assign(D(), { items: [{ desc: 'Title\nNo, Taumatawhakatangihangakoauauotamateapokaiwhenuakitanatahu is not the longest word', qty: 1, uom: 'LOT', price: 6 }] }), S, '/x.png');
  assert.match(long, /<table style="width:100%;table-layout:fixed;/);
  assert.match(long, /<td style="padding:2px 24px 14px 0;vertical-align:top;overflow-wrap:anywhere;word-break:break-word"><div style="font:bold 12px/);
  assert.match(long, /white-space:nowrap;text-decoration:underline">U\/ Price \(RM\)</);
});

ok('formatted text: marks become inline styles, a bad colour is never printed', () => {
  const rich = Q.sheet(Object.assign(D(), { items: [{ desc: 'Pallet Jack AMR\ni) Load: <1500KG>\n  * 1-year warranty', runs: [
    { t: 'i) Load: <1500KG>\n' }, { t: '  * 1-year warranty', b: true, i: true, u: true, c: '#ff0000', h: '#ffff00', x: true }, { t: ' end', c: 'red;background:url(x)' }], qty: 1, uom: 'LOT', price: 5 }] }), S, '/x.png');
  assert.match(rich, /i\) Load: &lt;1500KG&gt;<br><span style="font-weight:bold;font-style:italic;text-decoration:underline;color:#ff0000;background-color:#ffff00;border:1px solid #000;padding:0 2px">&nbsp;&nbsp;\* 1-year warranty<\/span>&nbsp;end/);
  assert.doesNotMatch(rich, /url\(|red;background/);
  assert.doesNotMatch(rich, /<script|<1500KG>/);
  const plain = Q.sheet(Object.assign(D(), { items: [{ desc: 'Pallet Jack AMR\ni) one', runs: null, qty: 1, uom: 'LOT', price: 5 }] }), S, '/x.png');
  assert.match(plain, /i\) one<\/div>/);
});

ok('the letterhead: the WFC logo, name, address and signature come from the settings', () => {
  assert.match(html, /src="\/wfc-logo\.png" alt="WFC Systems" width="150"/);
  assert.match(html, /font:italic bold 20px[^>]*color:#0a5cf5">Sample Systems Sdn Bhd<\/div>/);
  assert.match(html, /2 Sample Lane<br>43000 Testville<br><span>Email: office@sample-systems\.example<\/span>/, 'no Tel line while the number is empty');
  assert.match(html, /<div style="margin-left:26px">Sample Systems Sdn\. Bhd\.<\/div>/, 'signed as the legal name');
  assert.match(Q.sheet(D(), Object.assign({}, S, { company_tel: '03-9999 1111' }), '/x.png'), /Testville<br>Tel : 03-9999 1111<br>/, 'a Tel number, once set, is printed');
  assert.match(Q.sheet(D(), Object.assign({}, S, { legal_name: '' }), '/x.png'), /margin-left:26px">Sample Systems Sdn Bhd<\/div>/, 'with no legal name it signs with the company name');
  assert.match(Q.sheet(D(), { signer: 'Pat' }, '/x.png'), /italic 24px[^>]*>Pat<\/div>/, 'the signer is printed in the signature line');
  assert.doesNotThrow(() => Q.sheet(D(), {}, ''), 'a sheet with no settings yet still draws');
});

ok('the email is the cover note; the quotation is the attached PDF', () => {
  const e = Q.emailBody('Dear Mr. Lim,\nThank you.');
  assert.match(e.html, /Dear Mr\. Lim,<br>Thank you\./);
  assert.strictEqual(e.text, 'Dear Mr. Lim,\nThank you.');
  assert.doesNotMatch(e.html, /QUOTATION|<table/);
  assert.strictEqual(Q.pdfName(d), 'Quotation ACME-5112026-1321.pdf');
  assert.strictEqual(Q.pdfName({ quo_no: 'A/B:C*D?"E<F>G|H' }), 'Quotation A-B-C-D-E-F-G-H.pdf');
});

ok('the subject and the cover note follow the printed wording', () => {
  assert.strictEqual(Q.subjectFor(d), 'RE: Enquiry for parts (Quotation ACME-5112026-1321)');
  assert.strictEqual(Q.subjectFor(Object.assign(D(), { reply_subject: 'RE: Enquiry for parts' })), 'RE: Enquiry for parts (Quotation ACME-5112026-1321)', 'no RE: RE:');
  assert.strictEqual(Q.subjectFor(Object.assign(D(), { reply_subject: 're: parts' })), 're: parts (Quotation ACME-5112026-1321)');
  assert.strictEqual(Q.subjectFor(Object.assign(D(), { reply_subject: null })), 'Quotation ACME-5112026-1321');
  assert.strictEqual(Q.coverNote(d, S), 'Dear Mr. Lim,\n\nThank you for your enquiry. Please find our quotation ACME-5112026-1321 attached.\n\nBest regards,\nPat\nSample Systems Sdn. Bhd.');
  assert.match(Q.coverNote(Object.assign(D(), { attn: '' }), S), /^Dear Sir\/Madam,[\s\S]*Sample Systems Sdn\. Bhd\.$/);
  assert.match(Q.coverNote(D(), {}), /Best regards,\n\n$/, 'no settings yet: no names, no crash');
});

ok('what is typed in the send box is checked first, and nothing is marked when it is refused', () => {
  const good = { to: ' lim@acme.example ', cc: 'boss@example.example; second@example.example', subject: ' Quotation x ' };
  assert.deepStrictEqual(Q.checkMail(good), { ok: true, to: 'lim@acme.example', cc: 'boss@example.example; second@example.example', subject: 'Quotation x' });
  assert.match(Q.checkMail(Object.assign({}, good, { to: 'not an email' })).error, /customer's email address/);
  assert.match(Q.checkMail(Object.assign({}, good, { cc: 'bad' })).error, /Cc address/);
  assert.match(Q.checkMail(Object.assign({}, good, { subject: ' ' })).error, /subject/);
  assert.strictEqual(Q.checkMail(Object.assign({}, good, { cc: '' })).ok, true);
  assert.strictEqual(Q.checkMail(null).ok, false);
});

ok('a send goes on the record: a draft becomes sent, a won or lost one stays, the old record is not changed', () => {
  const q = { status: 'draft', data: D() };
  const s1 = Q.markSent(q, 'lim@acme.example', 'Quotation x', '2026-11-05T09:00:00.000Z');
  assert.deepStrictEqual([s1.status, s1.data.sent], ['sent', [{ at: '2026-11-05T09:00:00.000Z', to: 'lim@acme.example', subject: 'Quotation x' }]]);
  assert.deepStrictEqual([q.status, q.data.sent.length], ['draft', 0], 'the original is untouched');
  const s2 = Q.markSent(s1, 'lim@acme.example', 'Quotation x', '2026-11-06T09:00:00.000Z');
  assert.strictEqual(s2.data.sent.length, 2, 'every send is on the record');
  ['won', 'lost'].forEach((st) => assert.strictEqual(Q.markSent({ status: st, data: D() }, 'a@b.example', 's').status, st));
  assert.deepStrictEqual(Q.STATUSES, ['draft', 'sent', 'won', 'lost']);
});

ok('the mark-up maths: the price follows the cost until one is typed by hand', () => {
  const it = { cost: 12.56, price: 0, manual: false };
  Q.autoPrice(it, 20); assert.strictEqual(it.price, 15.07, '12.56 + 20% = 15.072, shown to the sen');
  Q.autoPrice(it, 25); assert.strictEqual(it.price, 15.7, 'change the percentage and the price follows');
  it.manual = true; it.price = 99; Q.autoPrice(it, 50); assert.strictEqual(it.price, 99, 'a price typed by hand is left alone');
  const none = { cost: null, price: 7 }; Q.autoPrice(none, 20); assert.strictEqual(none.price, 7, 'no cost: nothing to calculate');
  assert.deepStrictEqual([Q.autoOn({ cost: 5 }), Q.autoOn({ cost: 5, manual: true }), Q.autoOn({ cost: 0 })], [true, false, false]);
  assert.strictEqual(Q.defaultMarkup({ default_markup: '30' }), 30);
  assert.strictEqual(Q.defaultMarkup({ default_markup: 'x' }), 20);
  assert.strictEqual(Q.defaultMarkup(), 20);
});

ok('totals, and the line only the person making the quotation sees', () => {
  const t = Q.totals(d);
  assert.deepStrictEqual([Q.money(t.sub), Q.money(t.tax), Q.money(t.total)], ['1,050.50', '84.04', '1,134.54']);
  assert.deepStrictEqual(Q.totals({ items: [] }), { sub: 0, tax: 0, total: 0 });
  const m = Q.internal(d);
  const r2 = (n) => Math.round(n * 100) / 100;
  assert.deepStrictEqual([r2(m.cost), r2(m.revenue), r2(m.profit), Math.round(m.margin * 10) / 10], [617, 750.5, 133.5, 17.8], 'only the costed line counts; the service line has no cost');
  assert.strictEqual(Q.internal({ items: [{ desc: 'x', qty: 1, price: 5, cost: null }] }), null);
  assert.deepStrictEqual(Q.TAXES.map((x) => x[1]), [0, 0.06, 0.08, 0.10]);
  assert.strictEqual(Q.money(1234567.891), '1,234,567.89');
});

ok('an item is one text: the first line is the title', () => {
  assert.deepStrictEqual(Q.splitDesc('Installation of 3 AMRs\ni) one\n  ii) two'), { title: 'Installation of 3 AMRs', details: 'i) one\n  ii) two' });
  assert.deepStrictEqual([Q.splitDesc('Bearing LI-BE MR0002'), Q.splitDesc(''), Q.splitDesc(undefined)], [{ title: 'Bearing LI-BE MR0002', details: '' }, { title: '', details: '' }, { title: '', details: '' }]);
});

ok('the client code comes from the company name', () => {
  assert.strictEqual(Q.clientCode('Konica Minolta Business Solutions'), 'KONICA');
  assert.strictEqual(Q.clientCode('C.S. Yap Metalparts'), 'CSYAP');
  assert.strictEqual(Q.clientCode('The Sdn Bhd'), 'CLIENT');
  assert.strictEqual(Q.clientCode('AB Foods Sdn Bhd'), 'ABFOODS', 'a short first word joins the second');
  assert.strictEqual(Q.clientCode('Supercalifragilistic Ltd'), 'SUPERCAL', 'at most 8 characters');
  assert.strictEqual(Q.clientCode(''), 'CLIENT');
});

ok('the number: code, day, month, year (no padding), running number', () => {
  assert.strictEqual(Q.autoNo('KONICA', '2026-08-13', 1320), 'KONICA-1382026-1320');
  assert.strictEqual(Q.autoNo('', '2026-11-05', '1321'), 'QUO-5112026-1321', 'no client: QUO');
  assert.strictEqual(Q.autoNo('ACME', '2026-01-02', 7), 'ACME-212026-7');
});

ok('the running number moves past the one just used and never goes back', () => {
  assert.strictEqual(Q.nextSeq('KONICA-1382026-1320', 1320), 1321);
  assert.strictEqual(Q.nextSeq('KONICA-1382026-1320R', '1320'), 1321, 'a revision uses the same number');
  assert.strictEqual(Q.nextSeq('KONICA-1382026-1300', 1320), 1320, 'an older number does not pull it back');
  assert.strictEqual(Q.nextSeq('KONICA-1382026-1325', 1320), 1326, 'a higher number typed by hand moves it on');
  assert.strictEqual(Q.nextSeq('MY OWN NUMBER', 1320), 1320, 'a number that is not in the pattern leaves it alone');
  assert.strictEqual(Q.nextSeq('A-1234567', 5), 5, 'more than six digits is not a running number');
});

ok('a number already used is refused, and a revision adds one R', () => {
  const list = [{ id: 1, quo_no: 'ACME-5112026-1321' }, { id: 2, quo_no: 'ACME-5112026-1322' }];
  assert.strictEqual(Q.numberTaken(list, 'ACME-5112026-1321', null), true);
  assert.strictEqual(Q.numberTaken(list, 'ACME-5112026-1321', 1), false, 'the quotation itself does not clash with itself');
  assert.strictEqual(Q.numberTaken(list, 'ACME-5112026-1321', '1'), false, 'an id kept as text still matches');
  assert.strictEqual(Q.numberTaken(list, 'ACME-5112026-1321R', null), false);
  assert.strictEqual(Q.numberTaken(undefined, 'x', null), false);
  const sentOne = Object.assign(D(), { id: 5, sent: [{ at: 'x', to: 'y', subject: 'z' }] });
  const r = Q.revise(sentOne, '2026-12-08');
  assert.deepStrictEqual([r.quo_no, r.date, r.id, r.sent], ['ACME-5112026-1321R', '2026-12-08', null, []]);
  assert.strictEqual(Q.revise(r, '2026-12-09').quo_no, 'ACME-5112026-1321R', 'the R is added once');
  assert.strictEqual(sentOne.quo_no, 'ACME-5112026-1321', 'the original is untouched');
});

ok('the delivery period: one number, a range, weeks or days; old text is kept', () => {
  const p = (o) => Q.deliveryPeriod(o);
  assert.strictEqual(p({ delivery_from: '3', delivery_unit: 'weeks' }), '3 weeks upon PO confirmation');
  assert.strictEqual(p({ delivery_from: '3', delivery_to: '4', delivery_unit: 'weeks' }), '3 - 4 weeks upon PO confirmation');
  assert.strictEqual(p({ delivery_to: '4', delivery_unit: 'days' }), '4 days upon PO confirmation');
  assert.strictEqual(p({ delivery_from: '3.5', delivery_unit: 'bogus' }), '3.5 weeks upon PO confirmation');
  assert.strictEqual(p({ delivery_from: 'abc3x', delivery_to: '' }), '3 weeks upon PO confirmation', 'digits and a dot only');
  assert.strictEqual(p({ delivery_from: '', delivery_to: '', delivery_period: '  Ex-stock  ' }), 'Ex-stock', 'an older quotation keeps its text');
  assert.strictEqual(p({}), '');
  assert.deepStrictEqual(Q.legacyDelivery({ delivery_period: '4-6 weeks upon PO confirmation' }), { delivery_from: '4', delivery_to: '6', delivery_unit: 'weeks' });
  assert.deepStrictEqual(Q.legacyDelivery({ delivery_period: '2 days' }), { delivery_from: '2', delivery_to: '', delivery_unit: 'days' });
  assert.deepStrictEqual(Q.legacyDelivery({ delivery_from: '3' }), {}, 'already in the two boxes');
  assert.deepStrictEqual(Q.legacyDelivery({ delivery_period: 'Ex-stock' }), {});
});

ok('saving: stored data is checked, trimmed and capped; what was sent stays', () => {
  const dirty = Object.assign(D(), {
    quo_no: '  ACME-1  ', brand: 'bogus', tax_rate: 5, markup: -3, validity_days: '45.9', client_id: '7', currency: '', date: '2026-11-05',
    delivery_from: '3', delivery_to: '4', delivery_unit: 'days', notes: 'n'.repeat(2000), sent: 'junk',
    items: [{ desc: ' Widget ', qty: '2,000', price: '1.006', cost: '0.5', src: 's', manual: 1, runs: [{ t: 'a', b: true, c: '#AABBCC' }, { t: 'b', c: 'red' }] }, { desc: '', qty: 1, price: 1 }, null],
  });
  const r = Q.clean(dirty, { sent: [{ at: 'a', to: 'b', subject: 'c' }] }), x = r.data;
  assert.strictEqual(x.quo_no, 'ACME-1');
  assert.strictEqual(x.brand, 'wfc', 'there is one letterhead, whatever the data says');
  assert.strictEqual(x.tax_rate, 1, 'the tax rate is held between 0 and 1');
  assert.strictEqual(x.markup, 0);
  assert.strictEqual(x.validity_days, 45);
  assert.strictEqual(x.client_id, 7);
  assert.strictEqual(x.currency, 'RM');
  assert.strictEqual(x.notes.length, 1500);
  assert.strictEqual(x.delivery_period, '3 - 4 days upon PO confirmation', 'built from the two boxes');
  assert.deepStrictEqual(x.sent, [{ at: 'a', to: 'b', subject: 'c' }], 'what was already sent stays on the record');
  assert.deepStrictEqual(Q.clean(dirty).data.sent, [], 'a new quotation has sent nothing');
  const it = x.items[0];
  assert.deepStrictEqual([it.desc, it.qty, it.price, it.cost, it.manual], ['Widget', 2000, 1.01, 0.5, true], 'amounts to the sen; a comma in a number is fine');
  assert.deepStrictEqual(it.runs, [{ t: 'a', b: true, c: '#aabbcc' }, { t: 'b' }], 'only a valid colour survives, in lower case');
  assert.strictEqual(x.items.length, 1, 'a line with no description (and a missing one) is dropped, so the stored total is the printed total');
  assert.strictEqual(r.total, 4040, '2000 x 1.01 = 2,020, and the tax rate held at 100% doubles it');
  assert.throws(() => Q.clean(Object.assign(D(), { items: [{ desc: ' ', qty: 1, price: 1 }] })), /at least one item/);
  assert.throws(() => Q.clean(Object.assign(D(), { items: 'x' })), /at least one item/);
  assert.throws(() => Q.clean(Object.assign(D(), { quo_no: '  ' })), /number is missing/);
  assert.throws(() => Q.clean(Object.assign(D(), { date: '5/11/2026' })), /Date is missing/);
  assert.throws(() => Q.clean(null), /at least one item/);
});

ok('saving caps the size: 80 items, 3000 characters an item, 2800 in the formatted text', () => {
  const many = Array.from({ length: 100 }, (_, n) => ({ desc: 'Item ' + n, qty: 1, price: 1 }));
  assert.strictEqual(Q.clean(Object.assign(D(), { items: many })).data.items.length, 80);
  assert.strictEqual(Q.clean(Object.assign(D(), { items: [{ desc: 'x'.repeat(5000), qty: 1, price: 1 }] })).data.items[0].desc.length, 3000);
  const runs = Q.cleanRuns([{ t: 'a'.repeat(2000), b: true }, { t: 'b'.repeat(2000), i: true }]);
  assert.strictEqual(runs.reduce((n, r) => n + r.t.length, 0), 2800);
  assert.strictEqual(Q.cleanRuns('x'), null);
  assert.strictEqual(Q.cleanRuns([{ t: 'plain' }]), null, 'nothing formatted: null');
  assert.strictEqual(Q.clean(Object.assign(D(), { items: [{ desc: 'x', qty: -5, price: 'abc', cost: 1e13 }] })).data.items[0].qty, 0, 'a negative or odd amount becomes 0');
});

ok('list marks: bullets, four number styles, and finding a mark already there', () => {
  assert.deepStrictEqual([1, 2, 3].map((k) => Q.listMark('1.', k)), ['1.', '2.', '3.']);
  assert.strictEqual(Q.listMark('1)', 2), '2)');
  assert.deepStrictEqual([1, 2, 27].map((k) => Q.listMark('a)', k)), ['a)', 'b)', 'a)']);
  assert.deepStrictEqual([1, 4, 9, 14].map((k) => Q.listMark('i)', k)), ['i)', 'iv)', 'ix)', 'xiv)']);
  assert.strictEqual(Q.listMark('–', 5), '–', 'a bullet is the same on every line');
  for (const m of ['• x', '1. x', '12) x', 'b) x', 'iv) x', 'i) x']) assert.ok(Q.LIST_MARK.test(m), m);
  for (const m of ['Inc. x', '1.5 kg', 'e.g. x', 'plain', '•x']) assert.ok(!Q.LIST_MARK.test(m), m);
});

ok('a cleaned quotation prints the same as the one typed, and keeps the internal fields out of the sheet', () => {
  const r = Q.clean(D()), again = Q.sheet(r.data, S, '/wfc-logo.png');
  assert.strictEqual(again, html, 'saving and printing again changes nothing');
  assert.strictEqual(r.total, 1134.54);
  assert.strictEqual(r.data.items[0].cost, 12.34, 'the cost is kept on the record for the person who made it');
  assert.strictEqual(r.data.markup, 20);
  assert.doesNotMatch(again, /12\.34|SECRET/);
});

ok('a new quotation starts from the settings', () => {
  const b = Q.blank(S, '2026-12-08');
  assert.deepStrictEqual([b.brand, b.date, b.contact_name, b.payment_terms, b.validity_days, b.markup, b.currency, b.tax_rate], ['wfc', '2026-12-08', 'Pat Example', '30 days', 30, 20, 'RM', 0]);
  assert.strictEqual(b.items.length, 1);
  assert.strictEqual(Q.blank({ credit_days: '60', default_markup: '35' }, '2026-12-08').payment_terms, '60 days');
  assert.strictEqual(Q.blank({}, '2026-12-08').contact_phone, '', 'no person\'s details are written into the code');
  assert.doesNotThrow(() => Q.clean(Object.assign(b, { quo_no: 'QUO-1', items: [{ desc: 'x', qty: 1, price: 1 }] })));
});

ok('a client preset is checked, tidied and gets a code; choosing it fills the quotation', () => {
  const c = Q.cleanClient({ id: '3', name: '  Konica Minolta Business Solutions ', code: ' ko-nica! ', address: ' Lot 1 ', phone: '03-1111', attn: 'Mr. Lim', email: 'lim@konica.example', payment_terms: '60 days', delivery_terms: 'FOB', junk: 'x' });
  assert.deepStrictEqual(c, { id: 3, name: 'Konica Minolta Business Solutions', code: 'KONICA', address: 'Lot 1', phone: '03-1111', attn: 'Mr. Lim', email: 'lim@konica.example', payment_terms: '60 days', delivery_terms: 'FOB' });
  assert.strictEqual(Q.cleanClient({ name: 'Acme Parts Sdn Bhd' }).code, 'ACME', 'no code typed: made from the name');
  assert.strictEqual(Q.cleanClient({ name: 'Acme', code: 'x'.repeat(30) }).code.length, 12);
  assert.throws(() => Q.cleanClient({ name: '  ' }), /Company name is missing/);
  assert.throws(() => Q.cleanClient({ name: 'A', email: 'nope' }), /email does not look right/);
  assert.throws(() => Q.cleanClient(null), /Company name is missing/);
  const base = Q.blank(S, '2026-12-08'), p = Q.applyClient(base, c);
  assert.deepStrictEqual([p.client_id, p.client, p.attn, p.payment_terms, p.delivery_terms], [3, { name: c.name, address: 'Lot 1', phone: '03-1111' }, 'Mr. Lim', '60 days', 'FOB']);
  const plain = Q.applyClient(base, Q.cleanClient({ name: 'Acme' }));
  assert.deepStrictEqual([plain.payment_terms, plain.delivery_terms, plain.attn], ['30 days', 'DDP to your factory', ''], 'a client with no terms of its own keeps the defaults');
  assert.deepStrictEqual(Q.applyClient(base, null), { client_id: null, client: { name: '', address: '', phone: '' } });
});

ok('"valid until" is the quotation date plus the days', () => {
  assert.strictEqual(Q.validUntil('2026-11-05', 30), '5 December 2026');
  assert.strictEqual(Q.validUntil('2026-12-20', 30), '19 January 2027', 'over the new year');
  assert.strictEqual(Q.validUntil('2028-02-01', '28'), '29 February 2028', 'a leap year, days typed as text');
  assert.deepStrictEqual([Q.validUntil('', 30), Q.validUntil('2026-11-05', 0), Q.validUntil('2026-11-05', ''), Q.validUntil('x', 30)], ['', '', '', '']);
});

ok('only the company letterhead is written into the module, never a person\'s details', () => {
  const src = require('fs').readFileSync(require('path').join(__dirname, '../js/quotation.js'), 'utf8');
  assert.doesNotMatch(src, /@gmail|@yutech|yutech\.com|1700-82|6012-|Jimmy/i, 'no mobile number, personal email or name');
  ['company_tel', 'company_email', 'contact_name', 'contact_phone', 'signer'].forEach((k) => assert.strictEqual(Q.SETTINGS_DEFAULTS[k], '', k + ' is typed in on the device'));
  assert.deepStrictEqual([Q.SETTINGS_DEFAULTS.company_name, Q.SETTINGS_DEFAULTS.legal_name], ['WFC Systems Sdn Bhd', 'WFC Systems Sdn. Bhd.']);
  assert.match(Q.SETTINGS_DEFAULTS.company_address, /^SK 1 Residensi, G11, Jalan PSK 4,\nPusat Perdagangan Seri Kembangan\n43300 Seri Kembangan, Selangor$/);
});
