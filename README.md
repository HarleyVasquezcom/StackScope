# StackScope

![StackScope](landing/icon.png)

A Chrome extension that reads a page's own DOM and reports which technologies are present — `<meta name="generator">`, known `<script src>` substrings, inline JS markers, and `data-*` attributes — each with a confidence score. Exported results can be copied as JSON.

**Everything runs locally.** On a page served from `http://127.0.0.1:*` only. No network calls, no telemetry, no data leaves your machine.

| | |
|---|---|
| Manifest | v3 |
| Permissions | `storage`, `clipboardWrite` |
| Host permissions | none |
| Content script matches | `http://127.0.0.1/*` |
| Storage keyspaces | `st:lang`, `st:lastResult` |

## Install

1. Download [`stackscope.zip`](stackscope.zip) (right-click → Save Link As).
2. Open `chrome://extensions`, enable **Developer mode** (top-right).
3. Drag `stackscope.zip` onto the page, or use **Load unpacked** and point at the extracted folder.

## Use

On a local page (`http://127.0.0.1/...`), click the extension icon → **Scan this page**. Matching signatures are listed with a confidence score:

| Kind | Examples | Confidence |
|---|---|---|
| `meta` (generator) | Gatsby, Next.js, WordPress, Ghost | 1.00 |
| `inline` (JS marker) | `__NEXT_DATA__`, `__NUXT__`, `dataLayer`, `gtag`, `__webpack` | 0.90 |
| `script` (src substring) | React, jQuery, Vue, Tailwind, Angular, Vite, Bootstrap | 0.85 |
| `attribute` | `data-theme`, `data-framework`, `data-app` | 0.45 |

Results are sorted by confidence (highest first) and can be **Export to clipboard** as JSON.

## Unit tests

```bash
npm install
npm test          # node:test + jsdom, no browser needed
npm run coverage  # same run with V8 coverage attributed to content.js / i18n.js / popup.js
```

The unit suite boots `content.js`, `i18n.js` and `popup.js` in a jsdom window with a stub `chrome.*` and asserts the detection table, language fallbacks and popup rendering directly — line coverage of all three modules is 100%.

## Probe (self-test)

```bash
npm install
npm run gen-icons
npm run zip
npm run probe
```

The probe launches Chrome, loads the unpacked extension on a `http://127.0.0.1` fixture, scans, and asserts: detection results, JSON export, the 6-language i18n loop, default/language fallbacks, byte-identical zip copies, the landing page, and the deployed landing (when `STACKSCOPE_DEPLOY_URL` is set). **Honest counts** are printed, not padded.

## Landing

Live at <https://stackscope-five.vercel.app> (Vercel).

## Built by

[Harley Vásquez](https://www.linkedin.com/in/harleyvasquez/) — [HarleyVasquezcom](https://github.com/HarleyVasquezcom)
