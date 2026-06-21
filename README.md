# TubeShield

A Chrome extension that blocks YouTube spam comments in real-time using a customizable keyword blocklist. Built with Manifest V3, it filters scam comments (crypto giveaways, gambling sites, unicode-obfuscated spam) directly in the DOM as they load.

## Features

- **Real-time comment filtering** — A `MutationObserver` watches for new comments and hides any containing blocked keywords the moment they render.
- **Unicode-aware matching** — Normalizes Mathematical Alphanumeric Symbols (bold, italic, script, fraktur, sans-serif, monospace), fullwidth characters, and combining diacritics to plain ASCII so obfuscated spam like `𝙋𝙐𝙇𝘼𝙐777` or `Ｈ Ｏ ＫＩ 7 7 7` gets caught.
- **Custom keyword blocklist** — Add or remove keywords from the popup. Enter multiple keywords separated by commas (e.g. `spam, scam, bot`). Changes propagate instantly to all open YouTube tabs via `chrome.storage.onChanged`.
- **Right-click to block** — Select any text on YouTube, right-click, and choose "Block ... on YouTube" to add it to the blocklist. A toast confirms the addition.
- **Block counter** — Displays the number of currently hidden spam comments on the active YouTube tab, updated in real-time as comments are filtered or keywords change.
- **Light / Dark theme** — Toggle between light (default) and dark themes. Preference persists across sessions.
- **Refresh button** — Force a full re-scan of the comments section if anything was missed.
- **Restore defaults** — One-click merge of the default spam keywords back into your blocklist (preserves custom additions).
- **Debug logging** — Hidden easter-egg toggle enables verbose per-comment logs across the service worker, content script, and popup for development.

## Installation

### From source (developer install)

1. Clone or download this repository.
2. Open `chrome://extensions/` in Chrome (or any Chromium browser).
3. Enable **Developer mode** (top-right toggle).
4. Click **Load unpacked** and select the `tube-shield` project folder.
5. The TubeShield icon appears in your toolbar. Pin it for easy access.

### Usage

1. Visit any YouTube video page.
2. Spam comments matching the blocklist are hidden automatically.
3. Click the TubeShield icon to:
   - Add custom keywords (single or comma-separated) via the input bar.
   - Remove a keyword by clicking the **x** on its badge.
   - Toggle the master switch to pause/resume filtering.
   - View the block counter showing currently hidden comments.
4. Right-click selected text on YouTube to block it via the context menu.

## How It Works

### Architecture

```
tube-shield/
├── manifest.json              # MV3 manifest
├── LICENSE                    # MIT
├── PLAN.md                    # Original design doc
├── icons/                     # 16/48/128 px PNG + SVG
├── popup/
│   ├── popup.html             # 320x400 popup UI
│   ├── popup.css              # Themed (light/dark) styles
│   └── popup.js               # UI logic, storage bridge
├── content/
│   └── content.js             # MutationObserver + DOM filtering + toast
├── background/
│   └── background.js          # Service worker, context menu
└── shared/
    ├── defaults.js            # TS_DEFAULTS + TS_MAX_KEYWORD_LENGTH
    ├── normalizer.js          # Unicode to ASCII normalization
    └── logger.js              # Shared TSlog module (debug-gated)
```

### Component responsibilities

| Component | Responsibility |
|---|---|
| **content.js** | Observes `ytd-comment-thread-renderer` / `ytd-comment-renderer` with a `MutationObserver`. Normalizes each comment's text and checks it against the trigger list. Hides matches via a `ts-hidden` CSS class. Caches normalized text in a `WeakMap` to avoid re-processing. Debounces scans with `requestAnimationFrame`. Shows toast notifications on keyword additions. |
| **popup.js** | Loads and saves the blocklist, enabled flag, theme, and counter from `chrome.storage.local`. Renders keyword badges with delete buttons. Wires the master toggle, theme toggle, refresh button, restore-defaults button, and the hidden debug toggle. Supports comma-separated keyword input with per-keyword validation and duplicate detection. |
| **background.js** | Writes defaults on install. Creates the context menu item and handles keyword additions with duplicate detection and toast feedback. |
| **defaults.js** | Single source of truth for `TS_DEFAULTS` (enabled, theme, debug, blocklist, counter) and `TS_MAX_KEYWORD_LENGTH`. |
| **normalizer.js** | Maps Mathematical Alphanumeric Symbols (bold, italic, script, fraktur, sans-serif, monospace, digits) and fullwidth characters to plain ASCII via NFKC normalization plus codepoint remapping. O(n) string building. |
| **logger.js** | Shared `TSlog` module with `log/warn/error` (always on) and `debug` (gated by the `debug` storage flag). Color-coded per context: red for background, blue for content, green for popup. Live-syncs the debug flag via `storage.onChanged`. |

### Data model (`chrome.storage.local`)

```json
{
  "enabled": true,
  "theme": "light",
  "debug": false,
  "blocklist": ["MAXWIN", "max win", "maxwin", "..."],
  "counter": 0
}
```

### Spam matching

1. Each comment's `textContent` is normalized via `normalizeText()` (NFKC + Unicode codepoint remapping to lowercase ASCII).
2. The normalized text is checked for substring matches against the normalized trigger list.
3. Matching comments get the `ts-hidden` class (`display: none !important`).
4. The `WeakMap` cache skips re-checking comments whose text hasn't changed.
5. The content script counts all currently hidden comments and writes the count to `chrome.storage.local`, keeping the popup counter accurate in real-time.

## Debugging

TubeShield includes a built-in logging system across all three contexts (background, content, popup).

### Enable debug mode

1. Open the TubeShield popup.
2. Click the **v1.0.0** version label in the footer **5 times within 2 seconds**.
3. The label flashes **"Debug ON"**. Verbose logging is now enabled live across all contexts (no reload needed).

### Where to view logs

| Context | How to inspect |
|---|---|
| **Background (service worker)** | `chrome://extensions/` -> TubeShield -> **service worker** -> DevTools Console. Filter: `[TubeShield:bg]` |
| **Content script** | Open a YouTube video -> F12 -> Console. Filter: `[TubeShield:content]` |
| **Popup** | Right-click the popup -> **Inspect** -> Console. Filter: `[TubeShield:popup]` |

### What you'll see

- **Always on:** Key lifecycle events (init, settings load, scans summary, storage changes, user actions).
- **Debug only:** Per-comment decisions (index, matched trigger, HIDE/SHOW/unchanged), message routing, schedule queue sizes.

Toggle debug off by clicking the version label 5 times again.

## Permissions

| Permission | Why it's needed |
|---|---|
| `storage` | Persisting the blocklist, enabled flag, theme, and counter. |
| `activeTab` | Sending the rescan message to the active YouTube tab when Refresh is clicked. |
| `contextMenus` | The right-click "Block ... on YouTube" menu item. |
| `host_permissions: https://www.youtube.com/*` | Running the content script and context menu on YouTube. |

No network requests are made. No browsing data is collected. Everything runs locally in the browser.

## Tech stack

- **Manifest V3** Chrome Extension
- Vanilla JavaScript (no build step, no dependencies)
- `chrome.storage.local` for persistence
- `MutationObserver` + `requestAnimationFrame` for DOM scanning
- `WeakMap` caching for normalized text
- SVG/PNG icons

## License

[MIT](LICENSE) - Copyright (c) 2026 Khafido Ilzam
