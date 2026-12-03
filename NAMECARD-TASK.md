# Task: add the business name card scanner to Flow

> **How to use this file (for the person):** open Claude Code on your PC, paste this whole file, and tell it the folder where your name card scanner is.

---

**Claude, this is your brief.** I have a business name card scanning tool. Add it into **Flow**, our company web app (expense claims and leave), as a new part of the same website. Flow's design and theme are the base: bring my scanner's features over and make them look and behave like Flow. Flow should grow into a company "superapp", so keep the addition tidy and separate enough that more tools can follow.

## 1. Before writing any code

1. Get Flow: `git clone https://github.com/zzllchen/wfc-claim-builder.git`, then `git pull`. Read `README.md` and `CONTRIBUTING.md`.
2. Run it: `python -m http.server 8080` in that folder, open `http://localhost:8080/` (use "Continue without signing in" if sign-in does not work locally).
3. Run the tests (PowerShell): `Get-ChildItem tests\*.test.js | ForEach-Object { node $_.FullName }`. All pass before you start.
4. Ask me where my scanner's code is, and study it: what it is built with, every feature, how it reads a card (OCR or AI, which service, which key), where it saves contacts, what it exports.
5. **Show me a short plan and wait for my OK.** Include anything that cannot be carried over, for example anything that needs a server or a secret key.

## 2. What Flow is

- Live: https://zzllchen.github.io/wfc-claim-builder/ (GitHub Pages, public repo).
- Plain HTML, CSS and JavaScript. **No server, no build step, no framework.** If my scanner uses React, Python, Node or similar, rewrite those parts in plain JavaScript.
- **A push to `main` is live for colleagues in about a minute, with no review.**
- Installable on phones and works offline (`sw.js`).
- Sign-in (Google, Microsoft or none): `Auth.get()` returns `{ provider, email, name }` or `null`.

| Part | Where |
| --- | --- |
| The page (header, tabs, all views) | `index.html` |
| Claim and leave logic | `js/app.js` and the other files in `js/` |
| Theme and components | `css/style.css` |
| Tests | `tests/*.test.js` (plain `node`) |

## 3. Add it as a third tab: "Name cards"

Same header, same sign-in, same theme. Not a separate website.

1. **Tab button** in `index.html`, inside `nav.mainnav`, after `#tabLeave`. Copy its markup: `id="tabCards"`, a line icon in the same SVG style, and `<span class="long">Name cards</span><span class="short">Cards</span>`.
2. **View** inside `main.wrap`, after `#viewLeave`: `<div class="view" id="viewCards" hidden>` holding `<section class="card">` blocks.
3. **Switching** is `showView(v)` in `js/app.js`. It only knows claim and leave, and its `else` branch runs claim code. Change it to:

```js
function showView(v) {
  $('#viewClaim').hidden = v !== 'claim';
  $('#stepper').hidden = v !== 'claim';           // the 1-2-3-4 bar belongs to the claim only
  $('#viewLeave').hidden = v !== 'leave';
  $('#viewCards').hidden = v !== 'cards';
  [['#tabClaim', 'claim'], ['#tabLeave', 'leave'], ['#tabCards', 'cards']].forEach(([id, k]) => {
    $(id).classList.toggle('on', v === k); $(id).setAttribute('aria-selected', String(v === k));
  });
  if (v === 'leave') { syncLeaveDefaults(); markNeededLeave(); }
  else if (v === 'claim') { applyUser(); $('#toEmail').value = cfg.toEmail; renderSteps(); }
  else if (window.Cards) Cards.show();
}
```

and next to the other tab listeners: `$('#tabCards').addEventListener('click', () => showView('cards'));`

4. **Pasting a file (Ctrl+V)** is handled for the whole page in `wireDrop()` and would add a pasted card to the expense claim. Make it:

```js
if (!$('#viewCards').hidden) Cards.addFiles(files); else if ($('#viewLeave').hidden) routeFiles(files); else attachMc(files);
```

5. **Your code** goes in new files: `js/cards.js` (exposing `window.Cards`) and `css/cards.css`. Add them in `index.html` with `?v=` (`<script defer src="js/cards.js?v=149">` before `js/app.js`; the stylesheet after `style.css`). Libraries, if truly needed, go in a new folder `cards-lib/`.
6. **Raise the `?v=` number of every file you change** (most share one number, now 148). The offline worker keeps saved copies; without this, phones keep old files.

## 4. Design: follow Flow

Use the variables and classes in `css/style.css`. Do not bring my old colours, fonts or CSS framework.

- Colours: `--ink #0d1b3e`, `--muted #5d6b8c`, `--faint #8c97b2`, `--line #e7ecf6`, `--blue #1f4ad8`, `--blue-d #1737ad`, `--blue-50`, `--blue-100`, `--ok`, `--warn`, `--bad` (each with `-bg`). Page background `#f5f7fc`.
- Font: the system stack already set on `body`.
- Containers: `.card` (white, 16px corners, soft shadow). Buttons: `button.primary`, `button.ghost`, `button.link`. Fields: `<label class="f">Label<input type="text"></label>`. Small text: `.hint`, `.muted`.
- Style: clean and minimal with generous space. **One blue button on a screen at a time.** Short, plain words for non-technical colleagues.
- Phone first: it must work at 375px wide with no sideways scrolling. Below 800px the three tabs fill the width.

## 5. Reuse what Flow already has

- **Camera:** `<input type="file" accept="image/*" capture="environment">`.
- **Photo checks:** `Wallet.quality(file)` returns `{ ok, problem }` (blurry, dark, small). `Wallet.shrink(file)` returns `{ blob, thumb }` (JPEG, up to 1600px).
- **Reading a card with Claude, with no API key in the code:** Flow already has a company relay. Use it like this:

```js
if (!PlanB.available()) { /* say: no connection or reading is switched off; let the person type the details */ }
const reply = await PlanB.send({
  model: PlanB.model(), max_tokens: 1200, system: SYSTEM,            // your instructions for reading a name card
  output_config: { effort: 'low', format: { type: 'json_schema', schema: SCHEMA } },
  messages: [{ role: 'user', content: [
    { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: frontBase64 } },   // no "data:" prefix; add the back as a second image
    { type: 'text', text: 'Read this name card.' },
  ] }],
}, 'scan');
const card = JSON.parse(reply.content.filter((c) => c.type === 'text').map((c) => c.text).join(''));
```

  Limits: 1 to 3 JPEG or PNG images, at most one text note (20,000 characters), instructions up to 10,000 characters, answer up to 2,500 tokens. There is a **daily cap of 300 reads for the whole company, shared with the receipt scanner**, and it costs the company money: test with a few made-up cards only (a copy on your PC uses the same live relay). Always let the person check and edit what was read.

## 6. Contacts and privacy

- Name cards are **personal data**. Keep contacts on the person's own device (IndexedDB database `cards-db`), listed per signed-in email. Offer export to CSV and vCard (`.vcf`).
- Say on the screen, in one line, that the photo is sent to Claude to be read.
- Saving to Google Contacts, Drive or a company list needs new permissions: **ask the repo owner first**.
- **The repo is public:** never commit API keys, real name cards, photos or contact lists. Test data is made up.
- Storage names for this tool start with `cards-`. Existing ones (`wfc-...`) hold people's unfinished claims and receipts: never rename or clear them.

## 7. Do not break claim and leave

- Do not change how claims or leave work, sign-in settings, `sw.js`, or the address claims are sent to without asking the owner.
- Add `tests/cards.test.js` for the parts that need no browser (reading the answer, CSV and vCard export).

## 8. Finish

1. All tests pass.
2. In a browser, at phone width and desktop: add a card by photo and by file, edit, save, export; reload and the contacts are still there. Then check the claim tab (add a file) and the leave tab (paste or add an MC) still work, with no console errors.
3. Show me, and when I agree: commit, `git pull --rebase`, `git push`. Open the live site after a minute and check it.
4. Give me a short note for the repo owner: what was added, what it stores, what it sends out.
