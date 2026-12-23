# Chrome Web Store listing: ShotLift

## Store listing
- **Name** (from manifest): ShotLift – Screenshot Beautifier
- **Summary** (from manifest, 116 characters): Capture the current tab and frame it on a clean background with padding, rounded corners and a shadow. Runs locally.
- **Category**: Tools (alternative: Developer Tools)
- **Language**: English

### Description
ShotLift turns a plain screenshot into an image you are happy to share.

Click the toolbar button (or press Alt+Shift+S). ShotLift captures the visible part of the current tab and opens it in an editor, in a new tab next to the page. Pick a background, adjust the frame, then copy the result or download it as a PNG.

What you can adjust
• Background: four gradient and solid presets
• Padding around the screenshot
• Corner radius
• Shadow
• An optional browser window bar, light or dark
• Canvas ratio: Auto, 16:9, 4:3 or 1:1

Export
• Copy image puts a PNG on the clipboard
• Download PNG saves a file
• The screenshot is exported at its original resolution, so it stays sharp on high-density displays
• Free exports carry a small "Made with ShotLift" mark in the bottom-right corner

Works without capturing too
Drop an image onto the editor, paste one from the clipboard, or open a file. This is also how to frame a screenshot of a page Chrome does not allow extensions to capture, such as chrome:// pages and the Chrome Web Store.

Your last used settings are remembered.

ShotLift Pro ($9, one payment)
The editor shows a few locked options. A Pro licence unlocks them:
• 12 more backgrounds
• A custom two-colour gradient
• Exports without the "Made with ShotLift" mark
• Saved presets: name a combination of settings and apply it again with one click
"Get Pro" opens the checkout page of Polar (polar.sh), the payment provider. After paying you receive a licence key; paste it into the editor and press Activate.

Private by design
• Your screenshot is processed inside your browser and is never uploaded.
• No account, no analytics, no ads.
• The current image is kept in the browser's local extension storage so it survives a reload, and is replaced by the next one. "Remove" deletes it.
• The only network request ShotLift ever makes is the licence check: when you activate a licence key, and at most once a day afterwards while a key is stored, the key is sent to Polar (api.polar.sh) to confirm it is valid. If you do not use a licence key, ShotLift makes no network requests.

## Privacy practices tab
- **Single purpose**: Capture the visible part of the current tab and frame the screenshot on a background for export as an image.
- **activeTab justification**: Used to capture the visible area of the current tab (chrome.tabs.captureVisibleTab) only when the user clicks the toolbar button or presses the shortcut. No page content is read or changed, and no access exists until the user invokes the extension.
- **storage justification**: Saves the user's last used editor options (background, padding, corner radius, shadow, frame, ratio) with chrome.storage.sync. With Pro it also holds the user's saved presets and their licence key (key, a valid flag and the time of the last check).
- **Host permissions**: none requested. The licence check is a normal cross-origin request to Polar's public API, which allows any origin (CORS), so no host permission is needed.
- **Remote code**: No, the extension does not use remote code.
- **Data usage**: The developer does not collect or use any user data. The captured image stays in the browser (IndexedDB of the extension) and is never transmitted. One kind of network request exists: when the user activates a licence key, and at most once a day afterwards while a key is stored, the licence key (with two public product identifiers and nothing else) is sent to Polar, the payment provider, at api.polar.sh to check that it is valid. No access token is embedded in the extension. Tick all three certification boxes.
  - To decide when filling in the form: a licence key is not personal data, but if you prefer to be conservative, tick "Authentication information" and describe it as "licence key, sent only to the payment provider to validate the purchase".
- **Privacy policy URL**: recommended now that a paid tier and a third-party request exist. Use https://png261.github.io/shotlift/privacy.html once the site is published (same text as ../PRIVACY.md).

## Links
- Homepage URL: https://png261.github.io/shotlift/
- Support URL: https://github.com/png261/shotlift/issues
- Source: https://github.com/png261/shotlift

## Graphics
- Store icon 128x128: ../public/icon/128.png
- Screenshots, 1280x800, 24-bit PNG without alpha, in upload order:
  1. screenshot-1-result.png: before and after, "Plain screenshot in. Share-ready image out."
  2. screenshot-2-editor-light.png: the editor, light theme
  3. screenshot-3-options.png: the options panel and three canvas ratios
  4. screenshot-4-editor-dark.png: the editor, dark theme
  5. screenshot-5-pro.png: Free and Pro, $9 once, with the upgrade card
- Small promo tile 440x280: promo-small-440x280.png
- Marquee promo tile 1400x560: promo-marquee-1400x560.png
- Promo video (the store takes a YouTube link, so it has to be uploaded there first): ../docs/assets/shotlift-promo.mp4, 1920x1080, 38.5 s, captions in ../docs/assets/shotlift-promo.srt
- All of these are composed from real captures of the production build by ../marketing/capture.mjs and ../marketing/compose.mjs. The Pro captures use a simulated licence server.
- raw/ holds the unedited screenshots written by the browser tests (2560x1600, light and dark); they are not for upload.

## Distribution
- Visibility: Public, all regions. Free to install, with an optional one-time purchase (ShotLift Pro, $9) sold outside the Chrome Web Store through Polar. If the dashboard asks, declare that the item offers in-app purchases.
