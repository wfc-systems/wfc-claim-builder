# Adding a tool to Flow (name card scanner)

Read this first, and give it to your AI coding assistant if you use one.

**This site is live.** Whatever reaches `main` is on colleagues' phones within about a minute. So changes go in through a pull request.

## How to work

1. Clone the repo and make a branch: `git checkout -b cards`
2. Put your whole tool in a new folder, `cards/` (`cards/index.html`, `cards/js/...`, `cards/css/...`). It will be at `https://zzllchen.github.io/wfc-claim-builder/cards/`.
3. Try it locally: from the repo folder run `python -m http.server 8080`, then open `http://localhost:8080/cards/`.
4. Push your branch and open a pull request into `main`. The repo owner reviews and merges it.

## Rules

- **Stay inside `cards/`.** Do not edit the claim app (`index.html`, `js/`, `css/`, `sw.js`, `manifest.webmanifest`, `tests/`). If you need a menu button or a shared piece, say so in the pull request.
- **This repo is public.** Never commit API keys, tokens or passwords, real name cards, contact lists, photos or exports. Test data must be made up.
- **No server.** GitHub Pages only serves files: plain HTML, CSS and JavaScript. If your tool uses a build step, commit the built files into `cards/`. If it needs a server or an AI key, say so before building: there may be a company relay it can use.
- **Name cards are personal data.** Keep scanned contacts with the person who scanned them (their device or their own Drive). In the pull request, say where data is stored and which outside services are called.
- **Browser storage is shared** with the claim app. Start every `localStorage` key and IndexedDB database name with `cards-`, and never call `localStorage.clear()`.
- **Version your files.** Flow's offline worker keeps saved copies, so add `?v=1` to every script and style address and raise the number with each change.
- **Do not register your own service worker** and do not name a folder `vendor` (put libraries in `cards/lib/`).
- **Look:** match Flow (the colours at the top of `css/style.css`), and make it work on a phone.

## Before you open the pull request

- Check that nothing outside `cards/` changed: `git diff --stat main`
- Try it on a phone-width screen.
- Describe what it does, what it stores and what it connects to.
