# TheShadowNinjaGMD – Portfolio

My portfolio: an Apple-style, single-file site listing my open-source Mac apps, web apps and chess tools.

**Live site:** https://theshadowninjagmd.github.io/

## What's in `site/`

| File | Purpose |
| --- | --- |
| `index.html` | The whole site: styles, scripts, SEO tags and JSON-LD |
| `og-image.png`, `favicon.svg` | Social card and icon (the favicon is also embedded in the HTML) |
| `sitemap.xml`, `robots.txt` | Search engine discovery |
| `404.html` | Not-found page |
| `<key>.txt`, `.github/workflows/indexnow.yml` | IndexNow: pings Bing and others on every push |
| `.nojekyll` | Serve the files as they are |

## Features

- Light and dark appearance, following your device
- Filter by Mac apps, web apps or chess, plus search (press `/`)
- Settings with iOS-style toggles: appearance, animations, notifications, sounds, confetti
- Copy buttons for the Homebrew commands
- Live GitHub star count (fails quietly offline)
- No dependencies and no build step

## Publish

```sh
./publish.sh "Update portfolio"
```

Copies `site/` into `~/theshadowninjagmd.github.io` (cloning or creating the repo with `gh` if needed), then commits and pushes to `main`. Enable Pages once: **Settings → Pages → Deploy from branch → `main` / root**.

After it's live, submit `https://theshadowninjagmd.github.io/sitemap.xml` in Google Search Console.

## Licence

MIT. See [LICENSE](LICENSE).

[View on GitHub](https://github.com/TheShadowNinjaGMD) · [Check out my other projects](https://github.com/TheShadowNinjaGMD?tab=repositories)
