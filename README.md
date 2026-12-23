<p align="center"><img src="assets/icon.svg" width="88" height="88" alt=""></p>
<h1 align="center">ShotLift</h1>
<p align="center">Make every screenshot look finished. A free, open-source Chrome extension.</p>
<p align="center">
  <a href="https://png261.github.io/shotlift/">Website</a> ·
  <a href="https://chromewebstore.google.com/detail/caofefafnhgpggnflhkajdfkcbjjigec">Chrome Web Store</a> ·
  <a href="PRIVACY.md">Privacy</a> ·
  <a href="https://github.com/png261/shotlift/issues">Support</a>
</p>

![The ShotLift editor](store/screenshot-2-editor-light.png)

ShotLift turns a plain screenshot into a clean, framed image. One click captures the visible part of the current tab and opens an editor where you put it on a background and export it. The image never leaves your browser.

## What it does

- Click the toolbar button or press `Alt+Shift+S`: the visible tab is captured and the editor opens in a tab next to it.
- Editor: background presets, padding, corner radius, shadow, optional browser frame (light or dark), canvas ratio (Auto, 16:9, 4:3, 1:1).
- Export: **Copy image** (PNG on the clipboard) or **Download PNG**, at the screenshot's native resolution.
- You can also drop, paste or open an image, so the editor is useful without capturing. Chrome does not let extensions capture `chrome://` pages or the Web Store; the editor then opens with a short explanation.
- The last used options are saved with `storage.sync`. The current image is kept in IndexedDB until it is replaced or removed.

## Install

**From the Chrome Web Store:** [ShotLift](https://chromewebstore.google.com/detail/caofefafnhgpggnflhkajdfkcbjjigec). The listing is new; if the page is not available yet, install from source.

**From source:** requires [Node](https://nodejs.org), [pnpm](https://pnpm.io) and, for the unit tests only, [bun](https://bun.sh).

```sh
git clone https://github.com/png261/shotlift.git
cd shotlift
pnpm install
pnpm build
```

Then open `chrome://extensions`, turn on Developer mode, choose "Load unpacked" and pick `.output/chrome-mv3`.

## Free and Pro

| | Free | Pro |
| --- | --- | --- |
| Backgrounds | 4 | 16, plus a custom two-colour gradient |
| Sliders, frame, ratios | yes | yes |
| "Made with ShotLift" mark on exports | yes | no |
| Saved presets | no | yes |

Pro costs $9 once and is sold through [Polar](https://polar.sh). "Get Pro" in the editor opens Polar's checkout; the buyer receives a licence key (starting with `SHOT`), pastes it into the editor and presses Activate.

How the licence check works:

- `utils/pro-config.ts` holds the checkout link, the price label and Polar's public organisation and benefit ids. There is no access token in the extension and there must never be one.
- `utils/license-provider.ts` is the only code that contacts Polar. It POSTs `{ key, organization_id, benefit_id }` to `https://api.polar.sh/v1/customer-portal/license-keys/validate`. 200 with status `granted` means valid, 404 means invalid or revoked, anything else (offline, timeout after 8 s, 5xx) means "could not check".
- `utils/pro.ts` stores `{ key, valid, checkedAt }` in `storage.sync`. When the editor opens, a licence last checked more than 24 hours ago is validated again in the background: an invalid key is removed, an unreachable server changes nothing, so Pro keeps working offline.

In development builds only, the licence key `DEV-PRO` unlocks Pro without contacting Polar. That branch is compiled out of production builds.

## Privacy

ShotLift collects no user data: no account, no analytics, no advertising. The only network request is the licence check described above, and it only happens if a licence key is entered. See [PRIVACY.md](PRIVACY.md).

Permissions:

- `activeTab`: capture the visible tab when you click the button or press the shortcut.
- `storage`: remember the last used options, saved presets and the licence key.

No host permissions (Polar's validation endpoint allows any origin), no content scripts.

## Develop

```sh
pnpm install
pnpm dev          # run in a browser with live reload
pnpm compile      # type check
pnpm test         # unit tests (bun)
pnpm build        # production build in .output/chrome-mv3
pnpm build:dev    # development build in .output/chrome-mv3-dev
pnpm e2e          # headless browser tests (needs both builds), writes screenshots to store/raw.
                  # Polar is simulated, except for one real request with a fake key (needs a connection)
pnpm zip          # .output/shotlift-<version>-chrome.zip
pnpm icons        # regenerate public/icon from assets/icon.svg
```

In a development build, `editor.html?fixture=1` loads a generated test image, because a real capture needs a toolbar click.

## Layout

- `entrypoints/background.ts`: toolbar click, capture, open the editor
- `entrypoints/editor/`: the editor page
- `utils/layout.ts`: pure layout maths (canvas size, placement, watermark), with tests
- `utils/render.ts`: canvas drawing
- `utils/backgrounds.ts`, `utils/settings.ts`: presets and validated settings
- `utils/pro.ts`, `utils/pro-config.ts`, `utils/license-provider.ts`: Pro plumbing
- `utils/store.ts`: IndexedDB for the current image
- `e2e/`: browser tests
- `docs/`: the website, served by GitHub Pages. The store address used by every "Add to Chrome" button is the `STORE_URL` constant at the top of `docs/site.js`.
- `store/`: Chrome Web Store listing text and images
- `marketing/`: scripts that produce the store images and website images from real captures of the built extension
- `video/`: source of the promo video

## Marketing material

All of it is generated from the production build, so it can be redone after a UI change:

```sh
pnpm build
node marketing/capture.mjs       # real UI captures and exports into marketing/captures
node marketing/compose.mjs       # store/*.png (exact store sizes) and docs/assets/og.png
node marketing/site-assets.mjs   # images used by the website
node marketing/verify-site.mjs   # checks docs/ at 1440, 768 and 360 px, light and dark
node video/build.mjs             # the promo video; see the comment at the top of the file for what it needs
```

## Licence

[MIT](LICENSE) © 2026 png261
