# Tilemark UI handoff (Direction A, "Inspection bench")

Design source for the Vite + TypeScript app in `/web`. Read this file first, then `tokens.css`, then the screens in `designs/`.

## What is in this folder

- `tokens.css`: every colour, type size, space, radius and motion value as CSS variables. Copy it to `web/src/ui/tokens.css`.
- `designs/*.dc.html`: one file per screen state, exported from the design canvas. They are **reference markup, not runnable pages**: they load a canvas runtime (`support.js`) that is not included. Read them for layout, spacing, copy and colours. All styles are inline, so each value maps directly to a token. Ignore the `<x-dc>`, `<helmet>`, `<sc-if>` tags and the `data-dc-script` block.
- `designs/A-Handoff.dc.html`: the component sheet, which shows every reusable component and its states.

## Screens and where they go

| Screen | Design files | Target in /web |
|---|---|---|
| Landing (phone) | `Main.dc.html` | `web/index.html`, `web/src/main.ts` (replaces the Vite starter) |
| Landing (desktop) | `A-Landing-Desktop.dc.html` | same page, wide layout via media query |
| Scan | `A-Scan-Permission`, `A-Scan-Denied`, `A-Scan-Loading`, `A-Scan-Looking`, `A-Scan-NotSure`, `A-Scan-Confirmed` | new page `web/scan/index.html` + `web/src/ui/scan.ts` |
| Make a label (phone) | `A-Make-Form`, `A-Make-Waiting`, `A-Make-Result` | new page `web/make/index.html` + `web/src/ui/make.ts` |
| Make a label (desktop) | `A-Make-Desktop-Form`, `A-Make-Desktop-Waiting`, `A-Make-Desktop` (result) | same page, wide layout |
| Race | `A-Race-Running`, `A-Race-Finished` | Out of scope for the web-ui spec. Reference only, for when the race is restyled separately |

The scan and make pages are new. Do not add any other screens, settings, accounts or navigation. The only links are the wordmark (to Home), the Landing's Scan and Make a label actions, and the result screens' own buttons.

## Rules

- **Dark only.** `color-scheme: dark`, `<meta name="theme-color" content="#101214">` on every page.
- **One bright element per screen**: the camera view on Scan and Race, the label on Landing and Make a label.
- **Accent (`--tm-accent`) means one thing**: the hidden mark was seen (tile outline, ID tag, "Confirmed · ID 1001") or Tilemark's result in the race (faster total, verdict headline, Tilemark bars). Never on buttons, selection or focus decoration. The one exception is the focus ring.
- **Primary button**: off-white `--tm-text` with `--tm-bg` text, 48 tall, one per screen, at the bottom within thumb reach.
- **Type**: Plex Sans for UI, Plex Mono for every figure, ID, time and debug line, with tabular numbers. Weights 400 and 500 only. IDs are always written `ID 1001`.
- **Copy**: short, present tense, no exclamation marks, no trailing period on one-line messages.
- **Scan has no aim box or alignment guide.** The camera fills the screen. Marks appear on the video only after the reader finds something: a dashed neutral outline for "not sure yet", and the accent outline from `ReadDetail.tileCorners` for a confirmed read. Never show a product name until the read is confirmed.
- **Crop marks** (four pairs of 1 px hairlines, 12 px long, starting 4 px outside each corner) appear only in the wordmark glyph and around label previews.
- **Motion**: 140 ms for press and colour, 300 ms for the read. Nothing loops, nothing lifts, no shadows. Everything sits inside `prefers-reduced-motion: no-preference`.
- **Touch targets** are at least 44 px. Use real `<button>`, `<a href>`, `<input>` + `<label>`, with a focus ring of `outline: 2px solid var(--tm-accent); outline-offset: 2px` on `:focus-visible`.

## Placeholders in the designs

- `<fill in>`: any number (read time, race times, file size, frame rate, new label ID). Use real values from the code.
- `<Product name>`: the real names for IDs 1001 to 1003 are not decided yet (`web/src/config.ts`).
- Label artwork and the camera view are drawn stand-ins. Use the real label PNGs and the live video.
- The verdict bar lengths are illustrative. Draw them from `results(race)`.

## Decisions

1. **Label service:** a Cloud Run service. The contract and the base URL (`VITE_LABEL_SERVICE_URL`) are in `.kiro/specs/web-ui/design.md`.
2. **Fonts:** IBM Plex is approved (SIL OFL 1.1). Self-host WOFF2 and ship the licence text.
3. **Progress bars:** the reader download (from the bytes received) and label marking (from the progress the service reports).
4. **"No printer?" line:** shown, because scanning a label on a laptop screen works.
5. **Product names and the label PNG for ID 1001:** supplied by Tony.
6. **Race:** cut from this work. The race page keeps its own spec.
