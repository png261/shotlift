# ShotLift privacy

ShotLift does not collect, sell or share user data. There is no account, no analytics and no advertising.

## What stays on your device

- **Your screenshot.** The image you capture, drop, paste or open is processed inside the browser and kept in the extension's local storage (IndexedDB) so it survives a reload. It is replaced by the next image and deleted when you press "Remove". It is never uploaded.
- **Your editor settings** (background, padding, corner radius, shadow, frame, ratio) and, with Pro, your saved presets. These are stored with Chrome's `storage.sync`, which Chrome may sync between your own signed-in browsers.
- **Your licence key**, if you activate Pro, together with a "valid" flag and the time it was last checked. Also stored with `storage.sync`.

## What is sent over the network, and when

ShotLift makes exactly one kind of network request: a licence check with Polar (polar.sh), the payment provider that sells ShotLift Pro.

- **When:** when you press "Activate" with a licence key, and afterwards at most once a day when you open the editor while a licence is stored. If you never enter a licence key, ShotLift makes no network requests at all.
- **What:** the licence key, plus two public identifiers that say which product the key is for. Nothing else: no screenshot, no page address, no settings, no identifier of you or your device beyond what any web request reveals to the server it contacts (such as your IP address).
- **Where:** `https://api.polar.sh/v1/customer-portal/license-keys/validate`.

Buying Pro happens on Polar's own checkout page, in a normal browser tab, under Polar's privacy policy. ShotLift never sees your payment details.

## Permissions

- `activeTab`: capture the visible part of the current tab when you click the toolbar button or press the shortcut.
- `storage`: save the settings, presets and licence described above.

No host permissions are requested. ShotLift cannot read or change the pages you visit.

## Removing your data

"Remove" deletes the stored image. "Remove licence" deletes the stored key. Uninstalling the extension deletes everything it stored locally.

## Contact

Questions about privacy: open an issue at https://github.com/png261/shotlift/issues.
