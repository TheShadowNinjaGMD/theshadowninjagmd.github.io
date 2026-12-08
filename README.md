# TheShadowNinjaGMD – Portfolio

<!-- badges:begin -->
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
![Top language](https://img.shields.io/github/languages/top/TheShadowNinjaGMD/theshadowninjagmd.github.io)
[![Stars](https://img.shields.io/github/stars/TheShadowNinjaGMD/theshadowninjagmd.github.io?style=flat)](https://github.com/TheShadowNinjaGMD/theshadowninjagmd.github.io/stargazers)
[![Live demo](https://img.shields.io/badge/demo-live-brightgreen)](https://theshadowninjagmd.github.io/theshadowninjagmd.github.io/)
<!-- badges:end -->

Anay Patro's portfolio: the SwiftNote card up front, then every public project with live GitHub stats.

**Live site:** https://theshadowninjagmd.github.io/

## Files

| File | Purpose |
| --- | --- |
| `index.html`, `styles.css`, `app.js` | The site. No dependencies, no build step |
| `icons/` | Project icons; list them in `ICONS` in `app.js` |
| `data/stats.json` | Saved stats snapshot, shown before GitHub answers |
| `scripts/update-stats.mjs`, `.github/workflows/stats.yml` | Refresh the snapshot every 3 hours |
| `llms.txt`, `robots.txt`, `sitemap.xml` | Discovery |
| `<key>.txt`, `.github/workflows/indexnow.yml` | IndexNow ping on every push |

## How the stats stay live and cached

1. `data/stats.json` loads first.
2. The browser keeps the last results in `localStorage`.
3. The page then asks GitHub: repo list every 10 minutes, releases every hour, commit counts only after a repo is pushed.
4. If GitHub's limit is reached, the page waits until it resets and shows saved figures.

New public repos appear automatically. Categories, demo links and Homebrew commands are set at the top of `app.js`.

After the first push, check the **Update stats** run under Actions. If it cannot push, enable
**Settings → Actions → General → Workflow permissions → Read and write**.

## Licence

MIT. See [LICENSE](LICENSE).

<!-- more-projects:begin -->
## Check Out My Other Projects

| Project | Type |
|---|---|
| [SwiftNote](https://github.com/TheShadowNinjaGMD/SwiftNote) | macOS app |
| [Timely.app](https://github.com/TheShadowNinjaGMD/Timely.app) | Web app |
| [cobra-chess](https://github.com/TheShadowNinjaGMD/cobra-chess) | Chess tool |
| [Focus-Shade](https://github.com/TheShadowNinjaGMD/Focus-Shade) | macOS app |
| [remindersmenubar](https://github.com/TheShadowNinjaGMD/remindersmenubar) | macOS app |
| [All projects](https://theshadowninjagmd.github.io/) | Portfolio |
<!-- more-projects:end -->
