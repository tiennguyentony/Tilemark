# Tilemark web app: design audit and direction

Date: 2026-11-29. Audit and direction only. Nothing in `/web` or `/.kiro` was changed. Kiro applies the fixes.

## What was audited

- Code: `/web` at `origin/master`, commit `e6c57bd` (PR #8, `web/tile-reader`). The `/web` folder of the `training/demo-pipeline` checkout is older and has no race screen, so it was not used.
- Render: the existing production build in the `web/tile-reader` worktree (same `/web` as master), copied to a temp folder and opened at 375 x 812. The camera is blocked in that browser, so the screens were seen in their no-camera state. Live camera states were judged from the code.
- Three pages exist:
  - **Home**: `web/index.html`, `web/src/main.ts`, `web/src/style.css`, `web/src/counter.ts`
  - **Race**: `web/race/index.html` (inline `<style>`), `web/src/ui/race.ts`
  - **Measure**: `web/measure/index.html` (inline `<style>`), `web/src/ui/measure.ts`

## Verdict

1. **Home is the untouched Vite starter.** A judge who opens the root URL sees "Get started", a counter button and links to the Vite community. Nothing says Tilemark, and nothing links to the race. This is the most damaging thing in the app and it is all template.
2. **Race and Measure are not AI slop. They are undesigned.** No gradients, glows, emoji or hype. What they have instead is browser defaults: `system-ui`, six unrelated greys, bold weights for hierarchy, raw error strings, and a debug line at the same visual level as the result. The risk is that the demo reads as a test page, not that it reads as AI.
3. **The two flows in the brief are not in `/web` yet.** There is no screen where a seller makes a label (labels are made in `/training` and printed from `/print`), and no scan screen outside the race. Section 2 gives the direction for them so they are built inside it. Section 3 only lists fixes for code that exists.

---

## 1. Signs found

Line numbers are for the files at `e6c57bd`.

### Home (`web/index.html`, `web/src/main.ts`, `web/src/style.css`)

| # | Sign | Where |
|---|---|---|
| H1 | Whole page is the bundler's starter content: "Get started", "Edit src/main.ts and save to test HMR", a "Count is 0" button | `main.ts:8-19`, `counter.ts` |
| H2 | Page title is `web` | `index.html:7` |
| H3 | Purple accent nobody chose: `#aa3bff` light, `#c084fc` dark, plus two purple alpha tints | `style.css:7-9`, `40-42`; used by `.counter` (`105-106`) and the section icons |
| H4 | Hero visual is filler: stacked isometric slabs with the TypeScript and Vite logos tilted in 3D | `main.ts:9-13`, `style.css:120-157`, `src/assets/hero.png`, `typescript.svg`, `vite.svg` |
| H5 | Everything stacked and centred | `#app { text-align: center }` `style.css:159-169`, `#center` `171-183` |
| H6 | Headline fits any product: "Get started" | `main.ts:15` |
| H7 | Two feature cards, each an icon, a title and a vague line: "Documentation / Your questions, answered", "Connect with us / Join the Vite community" | `main.ts:24-53` |
| H8 | Six outbound buttons (Vite, TypeScript, GitHub, Discord, X, Bluesky), none of them the product's | `main.ts:28-52` |
| H9 | Icons in three sizes and several colours: 22 px purple section icons, 18 px button icons, brand logos in their own colours | `style.css:198-202`, `226-228`, `245-248`; `public/icons.svg` |
| H10 | Favicon is the Vite mark in purple and blue | `public/favicon.svg` |
| H11 | Neutrals from mixed tints: purple-grey text `#6b6375`, purple-black `#08060d`, warm beige `#f4f3ec` code background | `style.css:2-10` |
| H12 | Off-grid spacing: gaps 25 and 18, padding `5px 10px`, radii 4, 5 and 6 in one file, `top: -4.5px`, root letter spacing 0.18 px | `style.css:174`, `181`, `103`, `90/104/233`, `284`, `19` |
| H13 | Negative letter spacing on small text: `h2` at 20 to 24 px with `-0.24px` | `style.css:73-81` |
| H14 | Decoration with no meaning: the `.ticks` triangles and an empty `#spacer` band 48 to 88 px tall | `main.ts:21`, `56-57`; `style.css:268-296` |
| H15 | Desktop frame on a phone: a 1126 px column with side borders | `style.css:159-164` |
| H16 | Hover lifts links with a drop shadow, 0.3 s | `style.css:240-244` |
| H17 | No way from Home to Race or Measure | `main.ts` (no link) |

### Race (`web/race/index.html`, `web/src/ui/race.ts`)

| # | Sign | Where |
|---|---|---|
| R1 | No identity on screen: no wordmark, no page title in the page, nothing that says what the two columns are racing for | `index.html:31-51` |
| R2 | Six unrelated greys and pure black and white, no ramp: `#ccc`, `#888`, `#ddd`, `#555`, `#333`, `#f4f4f4` | `index.html:11-28` |
| R3 | Three status hues and no accent: green `#0a7` with `#effaf5`, amber `#b35a00`, red `#c00` | `index.html:12`, `19`, `21`, `25` |
| R4 | White page around a black video, no dark handling, no `color-scheme`, no `theme-color` | `index.html:5-9` |
| R5 | Weight does the hierarchy: 600 on headings, timers, buttons, hint and found cells, 700 on the total row and the difference line | `index.html:14-27` |
| R6 | Heavy boxes: 2 px `#ccc` borders on the timer cards, turning green while running | `index.html:11-13` |
| R7 | Off-grid spacing: `6px 8px`, `12px 6px`, `4px 6px`, margin `6px 0`, page edge 8 px | `index.html:8`, `11`, `17`, `19`, `23` |
| R8 | Uneven rhythm: 8 px between video and timers, then about 40 px of empty hint and note space before the buttons | `index.html:19-20`, seen in the render |
| R9 | The viewfinder is letterboxed: `height: 42vh; object-fit: contain` puts a portrait stream between two black bars, and `vh` jumps when Chrome's address bar hides | `index.html:9` |
| R10 | Three buttons of equal weight, none primary | `index.html:16-17`, `38-42` |
| R11 | The result of the whole demo, "Tilemark faster by 4.20 s", is an 18 px line under the table | `index.html:27`, `50`; `race.ts:110-112` |
| R12 | Raw developer errors shown to the judge: "getUserMedia failed: NotAllowedError: Permission denied", "getUserMedia is not available. The page must be served over HTTPS or from localhost.", "BarcodeDetector failed (...); using jsQR from now on." | `race.ts:310`, `320`, `204`, `208`, `230`, `260`, `326`, `344` |
| R13 | Hints are lowercase fragments with internals attached: "closer", "farther", "show all four corners (missing tag 0, 2)" | `race.ts:83-90` |
| R14 | Placeholder data: "Product 1001", "Product 1002", "Product 1003" | `web/src/config.ts:15-17` |
| R15 | Debug line reads as broken copy before the model loads: "reader on loading" | `race.ts:135` |
| R16 | One name, three spellings: "QR code" (timer), "QR" (column), "Start QR" (button) | `index.html:34`, `39`, `46` |
| R17 | Trailing periods on short messages | `race.ts:310`, `326`, `341` |
| R18 | No pressed, hover or focus styles of its own, and disabled buttons at 45 % opacity are the only state | `index.html:17-18` |

### Measure (`web/measure/index.html`, `web/src/ui/measure.ts`)

Measure is Tony's calibration tool. Judges are unlikely to open it, so it only needs to stop looking like a different app.

| # | Sign | Where |
|---|---|---|
| M1 | Browser-default buttons and select, about 36 px tall, under the 44 px touch size | `index.html:10`, `20-23` |
| M2 | Off-grid spacing: page edge 12, button padding `6px 10px` | `index.html:8-10` |
| M3 | Neon marker colours on the frozen frame: `#ff0040` crosses, `#00e0ff` line | `measure.ts:123`, `133` |
| M4 | The one figure the page exists for (pixels per cm) is the same size as every label, marked only with bold | `index.html:33` |
| M5 | Label copy with colons, pipes and hyphens: "Stream: - \| Label: -", "WebGPU: checking...", "yes (adapter found)", "Measurements (camera px per 1 cm):" | `index.html:25-33`, `measure.ts:203-210` |
| M6 | Same raw `getUserMedia` errors as Race | `measure.ts:77`, `217` |
| M7 | Title is "Measure", with no product name and no way back | `index.html:6` |

### Across the app

| # | Sign | Where |
|---|---|---|
| X1 | Three pages, three unrelated styles, no shared tokens | `src/style.css` and two inline `<style>` blocks |
| X2 | Two dash conventions for an empty value: "–" on Race, "-" on Measure | `race.ts`, `measure/index.html:25-33` |
| X3 | Template check fails: swap the name "Tilemark" for any other scanner and Race still fits; Home fits any Vite project | all pages |

### Not found

No gradients, gradient text, glows, glass, emoji, sparkle badges, hype words, exclamation marks, unverified claims, looping animation or `transition-all`. Tabular figures on the results table and the mono timers are already right and stay.

---

## 2. Direction

**Product.** Tilemark hides a 32-bit product ID in label artwork that repeats as a 50 mm tile over the whole package, so a phone camera reads the package from any side, with no barcode to find.

**Character.** Still, exact, faintly uncanny.

The uncanny part comes from one fact and nothing else: the box has no code on it, and it answers anyway. No ghosts, no orange on black, no dripping type. The interface stays quiet and lets that fact be strange by itself.

**World.** A print inspection bench at night. Label stock, crop marks, a millimetre ruler, a lamp, and a latent image, which is the printer's and photographer's word for a picture that is already on the sheet but cannot be seen yet. Tilemark's code is a latent image in the artwork. The phone is the lamp.

What the world sets:

- **Neutrals: the bench.** One dark ramp, close to graphite with a slight cold tint. The camera view and the label are the only bright things on screen.

  | Role | Value |
  |---|---|
  | Around the viewfinder | `#0b0c0e` |
  | Page | `#101214` |
  | Surface | `#16181b` |
  | Raised (secondary button, input) | `#1e2125` |
  | Hairline | `rgba(236, 238, 240, 0.08)` |
  | Text | `#eceef0` |
  | Secondary text | `#a5aab1` |
  | Muted text (meta, debug) | `#7f858d` |
  | Error | `#e5484d` |

- **Accent: process cyan, dimmed.** `#5cc8d6`. Cyan is one of the four inks every label is printed in, and the colour of a printer's register mark. It means one thing in this app: *the hidden mark has been seen.* Text on it is `#0b0c0e` (contrast about 9.9 to 1). There is no separate success green.
- **Primary button.** Off-white `#eceef0` with `#101214` text. The accent is not a button colour.
- **Type.** IBM Plex Sans for the interface, IBM Plex Mono for every figure: timers, IDs, millimetres, the debug line. Weights 400 and 500 only. Plex has the engineered, slightly odd drawing the character asks for, and IBM is where the barcode was designed, which suits a product that replaces it. Self-hosted WOFF2, Latin subset. Plex is under the SIL Open Font License, see question 3 at the end. Fallback if not approved: `system-ui` and `ui-monospace`, same sizes.

  | Use | Size / line | Weight | Family |
  |---|---|---|---|
  | Debug, meta | 12 / 16 | 400 | Mono |
  | Secondary, table header | 14 / 20 | 400 | Sans |
  | Body, buttons, table rows | 16 / 24 | 400, buttons 500 | Sans, figures Mono |
  | Result headline, Home headline | 28 / 32 | 500 | Sans |
  | Timers | 32 / 32 | 500 | Mono, tabular |

**Moments.** Two, both things the product really does.

1. **The read.** The camera view is the bright element of the scan and race screens. When a product is confirmed, the tile the reader found is outlined on the video in accent, using the corners the reader already returns (`ReadDetail.tileCorners`), and the product's time appears in its row. Nothing else on the screen is cyan at that moment. This is the latent image showing itself.
2. **The verdict.** When both runs are finished, the difference becomes the headline of the screen at 28 px, and the two totals are drawn as two horizontal bars of three segments each, one segment per product, QR in neutral steps and Tilemark in accent. It is the only chart in the app and it is built from `results(race)`.

For the seller screen, when it exists: the label itself is the bright element, shown on paper white (`#f4f2ec`) on the dark bench, at true proportions (114 x 149 mm), with the ID in mono under it. Nothing glows. The label looks like an ordinary label, and that is the point.

**Signature.** Crop marks around an empty box. Four pairs of 1 px hairlines, 12 px long, that start 4 px outside each corner and never touch, the way a printer marks where a sheet is cut. The box they mark is empty: this is where a barcode would have been.

It appears in exactly three places:

- the wordmark glyph, 16 px, before the word "Tilemark"
- the aim box on the viewfinder, where it replaces the usual scanner corner brackets
- around a label preview

On a confirmed read the marks of the aim box turn accent for 300 ms. They are never used as decoration on cards, buttons or section dividers.

**Voice.** Short declarative lines, present tense, no exclamation marks, no trailing period on a single line. Say what happens: "Move closer", "Camera blocked", "Tilemark faster by 4.20 s". Home headline: **No barcode on the box. It reads anyway** (two lines, no final period).

**Rules for screens that do not exist yet** (seller: make a label; scanner: scan one package).

- Dark bench, one bright element per screen: the label on the seller screen, the camera view on the scan screen.
- One primary action per screen in off-white, at the bottom within thumb reach, 48 px tall.
- IDs are always mono and always written the same way: `ID 1001`.
- The scan screen is the race screen without the race: viewfinder with the crop-mark aim box, one hint line, and the product name with its ID when confirmed. No timers.
- Do not explain the technology on these screens. One line on Home does that.

---

## 3. Fixes, by pass

One line is one Kiro task. Passes run in this order; finish one across all pages before the next. Tasks marked **(spec)** change something `.kiro/specs/race/design.md` or `requirements.md` states, so the spec line changes in the same task. Tasks marked **(Tony)** wait for an answer in section 4.

Requirements that every task keeps: Race requirements 6.1 to 6.5 (both totals side by side, per-product times, difference with the faster mode named, two decimals) and 7.1 to 7.4 (debug line with bundle, frame rate, provider) and 4.7 (QR reader shown).

### Pass 0. Foundation

- **F1.** Add `web/src/ui/tokens.css` with the colour, type, spacing (4, 8, 12, 16, 24, 32, 48), radius (control 10, small 6) and motion values of section 2 as CSS custom properties, plus `:root { color-scheme: dark }`. Link it from `web/index.html`, `web/race/index.html` and `web/measure/index.html`. No visual rules yet.
- **F2.** Add `web/src/ui/base.css` for what all three pages share: body background and text, button styles (primary, secondary, text), focus ring, error text. Link it after `tokens.css`. The inline `<style>` blocks keep only page layout.

### Pass 1. Spacing

- **S1.** Race: page edge 16 px left and right; the video runs edge to edge with no padding around it. `race/index.html:8-9`.
- **S2.** Race: one rhythm below the video. 16 px between groups (timers, hint, buttons, table, debug), 8 px inside a group. Replace `6px 8px`, `12px 6px`, `4px 6px`, `6px 0`.
- **S3.** Race: hint line has a fixed 24 px height and `#note` collapses when empty, so the gap between timers and buttons is 16 + 24 + 16 and never changes. `race/index.html:19-20`.
- **S4.** Race: buttons 48 px tall, 8 px apart. Table rows 40 px. Debug line 32 px below the table.
- **S5.** Measure: page edge 16 px, controls 44 px tall with 8 px gaps, 16 px between the control row, the status lines, the video and the results. `measure/index.html:8-10`.
- **S6.** Home: all spacing comes from the tokens when the page is rebuilt in L1. Remove gaps 25 and 18, `5px 10px`, `-4.5px`. `style.css:174`, `181`, `103`, `284`.

### Pass 2. Colour

- **C1.** Race: replace every hard-coded colour in the inline style with tokens. Page `--bg`, video surround `--bg-deep`, borders `--hairline`, text roles for `#555`, `#888`, `#333`. `race/index.html:11-28`.
- **C2.** Race: remove the green running state (`#0a7`, `#effaf5`). A running timer is primary text with a 6 px dot before its label. An idle timer is muted text. `race/index.html:12-13`.
- **C3.** Race: remove the green fill on found cells. A found time is primary text, an empty cell is a muted dash. `race/index.html:25`.
- **C4.** Race: hint text in primary colour, not amber. Error text in `--error`. `race/index.html:19`, `21`.
- **C5.** Race: when both runs are finished, the faster mode's total and the difference headline are in accent. Nothing else on the page is. `race.ts:92-113`.
- **C6.** Race and Measure: add `<meta name="theme-color" content="#101214">` so Chrome's toolbar matches. Same on Home.
- **C7.** Measure: tokens for page, text and error. Crosses on the frozen frame in `#eceef0` with a 1 px `#0b0c0e` outline, the line between them in accent. `measure.ts:123`, `133`; `measure/index.html:8-14`.
- **C8.** Home: delete the purple accent variables, the light and dark variable sets and the `prefers-color-scheme` block. The page uses `tokens.css`. `style.css:1-51`.

### Pass 3. Icons

- **I1.** Home: remove the section icons, the brand logos and the six link icons. Delete `web/public/icons.svg`, `web/src/assets/typescript.svg`, `web/src/assets/vite.svg`. `main.ts:25-52`.
- **I2.** Replace `web/public/favicon.svg` with the crop-mark glyph: four pairs of hairlines around an empty square, one colour, `#eceef0` on `#101214`.
- **I3.** No icon set is added. The app has three buttons and they are text. The only drawn marks are the crop marks (D6, V2) and the running dot (C2).

### Pass 4. Copy

- **P1.** Page titles: `Tilemark`, `Tilemark · Race`, `Tilemark · Camera check`. `index.html:7`, `race/index.html:6`, `measure/index.html:6`.
- **P2.** Home: remove "Get started", the HMR line, the counter and both link sections. Headline "No barcode on the box. It reads anyway". Below it, one sentence: "Tilemark hides a product ID in label artwork that repeats across the whole package, so a phone camera reads it from any side". Primary action "Run the race" to `./race/`. Quiet text link "Camera check" to `./measure/`. `main.ts`, delete `counter.ts`.
- **P3.** Race: camera errors in plain words, with the browser's error name kept as a second, muted mono line. "Camera blocked. Allow camera access for this site, then reload" for `NotAllowedError`; "This page needs HTTPS to use the camera" when `getUserMedia` is missing; "Camera stopped. Reload to continue" when the stream ends; "Camera did not start" for anything else. Keep the error name and message on screen (requirement 2.4). `race.ts:310`, `320`, `326`.
- **P4.** Race: reader errors. "The reader did not load. Reload to try again" and "The reader stopped on this frame", each with the technical message as the muted second line. `race.ts:230`, `260`, `344`.
- **P5.** Race: the switch to jsQR is a note, not an error. Show "QR reader: jsQR" in the debug line only and drop the red message. `race.ts:204`.
- **P6.** Race: map hints for display in `showHint`: `closer` to "Move closer", `farther` to "Move back", `show all four corners` to "Show all four corners". Move the missing tag numbers to the debug line. Do not change the `ReaderHint` type. `race.ts:83-90`.
- **P7.** Race: one name for the mode. Timer heading and table column both say "QR code". Buttons stay "Start QR", "Start Tilemark", "Reset". `race/index.html:34`, `46`.
- **P8.** Race: debug line before the model loads says `reader loading`, then `reader webgpu` or `reader wasm`. `race.ts:135`.
- **P9.** Race: no trailing period on one-line messages, including the stand-in note. `race.ts:341`.
- **P10. (Tony)** Replace "Product 1001", "Product 1002", "Product 1003" with the names printed on the three demo packages. `web/src/config.ts:15-17`, then `npm run print:gen`.
- **P11.** Measure: labels without colons or pipes, one per line: "Stream", "Camera", "WebGPU", "Pixels per cm". Values: "–" when empty (not "-"), "checking", "available", "not available". Hint lines without trailing periods. Errors as in P3. `measure/index.html:25-33`, `measure.ts:105`, `169`, `203-210`, `77`, `217`.

### Pass 5. Type

- **T1. (Tony)** Self-host IBM Plex Sans 400 and 500 and IBM Plex Mono 400 and 500 as WOFF2, Latin subset, in `web/public/fonts/`, with the OFL text in `web/public/licenses/`. `@font-face` with `font-display: swap` in `tokens.css`. If not approved, set the token families to `system-ui` and `ui-monospace` and skip the files.
- **T2.** Race: apply the type scale. Timer label 14 / 20 secondary, timer figure 32 / 32 mono 500, table 16 / 24 with mono figures, table header 14 / 20 secondary at weight 400, debug 12 / 16 mono muted. `race/index.html:14-28`.
- **T3.** Race: remove weights 600 and 700 from the hint, found cells, total row and difference line. The total row is set apart by a hairline above it and primary colour, not by weight. `race/index.html:19`, `25-27`.
- **T4.** Race: difference line becomes the result headline, 28 / 32, weight 500. `race/index.html:27`.
- **T5.** Measure: body 16 / 24, values in mono, "Pixels per cm" figure at 32 / 32 mono 500 on its own line, without `<strong>`. `measure/index.html:8`, `33`.
- **T6.** Home: delete the starter type rules, including the negative letter spacing on `h2`. Headline 28 / 32 at weight 500, sentence 16 / 24 secondary. `style.css:57-99`.

### Pass 6. Layout

- **L1.** Home: one phone screen, left aligned, no desktop frame. Top: wordmark. Middle: the label visual (V1) or, until it exists, nothing. Lower third: headline, sentence, primary button full width, then the "Camera check" link. Remove the 1126 px column, side borders, `.ticks` and `#spacer`. `main.ts`, `style.css:159-296`.
- **L2. (spec)** Race: viewfinder `height: 44svh` and `object-fit: cover`, so the stream fills the width with no black bars and does not jump with the address bar. What is on screen is always inside the frame the reader gets, so "Show all four corners" stays true. Update design.md line 180 ("object-fit contain"). `race/index.html:9`.
- **L3.** Race: wordmark row above the video, 48 px tall: crop-mark glyph, "Tilemark", and "Race" in muted text on the right.
- **L4.** Race: the two timers become one scoreboard row without boxes: two columns divided by a hairline, label above figure, left aligned in each column. `race/index.html:10-15`, `33-36`.
- **L5.** Race: one primary button at a time. "Start QR" is primary until QR has a finished run, then "Start Tilemark" is primary. The other start button is secondary. "Reset" is a text button at the right. The grid stays three columns. `race.ts:115-121`, `race/index.html:16-17`.
- **L6. (spec)** Race: move the difference headline above the results table, directly under the buttons, so the verdict is read first. Update design.md line 180 (order of the table and the difference line). `race/index.html:45-50`.
- **L7.** Race: when the phone is in landscape, video on the left half and everything else on the right half. One media query, no new markup.
- **L8.** Measure: wordmark row as in L3 with "Camera check" on the right, linking the wordmark to Home. Controls in one row that wraps, video full width, results below.

### Pass 7. Details

- **D1.** Buttons, all pages: radius 10, primary off-white on dark, secondary `--raised` with a hairline, text button with no box. Pressed state darkens the fill by one step. Disabled is muted text on `--surface`, not 45 % opacity. In `base.css`.
- **D2.** Focus ring, all pages: `outline: 2px solid var(--accent); outline-offset: 2px` on `:focus-visible`. In `base.css`.
- **D3.** Race: timer boxes lose their 2 px borders (L4). A finished run is not marked by a darker border; its figure simply stops. `race/index.html:11-13`.
- **D4.** Race: table uses hairlines between rows, none under the last product row, one above the total row. First column left, figures right. `race/index.html:22-26`.
- **D5.** Race: an empty time is a muted "–" everywhere, and a time is always `0.00 s`. Already true in `formatSeconds`; apply the muted colour to the dash.
- **D6.** Wordmark: build the crop-mark glyph once as an inline SVG component in `web/src/ui/` and use it on Home, Race and Measure. 16 px, 1 px strokes, current text colour. No other logo treatment.
- **D7.** Measure: `select` and buttons take the control styles of D1, 44 px tall. `measure/index.html:10`.
- **D8.** All pages: `<html lang="en">` stays; add a visually hidden `<h1>` with the page name so the page has a heading for screen readers.

### Pass 8. Visuals

No generated images. Everything here is the product's own material or drawn in code.

- **V1. (Tony)** Home: show one real printed label, `print/labels/1001.png`, at 114 : 149, on paper white `#f4f2ec`, with crop marks around it and a mono caption under it: `ID 1001 · 64 bits in every 50 mm tile`. The label looks like any label; the caption is the only hint that it is not. Needs one label PNG copied into `web/public/`. No label PNG is in the repo yet: `print/labels/` holds only its README at `e6c57bd`, so this task waits for the labels from `/training`.
- **V2.** Race: aim box on the viewfinder. A transparent overlay element over the video with the crop-mark signature at the corners of a box inset 24 px from the video edges. Hairlines in `#eceef0` at 70 % opacity. No brackets, no scan line, no dimming.
- **V3.** Race: found-tile outline. A canvas over the video draws the quadrilaterals from `out.detail.tileCorners` for the frame that confirmed a product, 1 px accent, mapped from frame pixels to the cropped video box. Cleared when the next product search starts. Skipped when the reader gives no detail. `race.ts:220-241`.
- **V4.** Race: verdict bars. Under the difference headline, two horizontal bars on one time scale, one per mode, each split into three segments at the product find times. QR in `--raised` and `--text-muted` steps, Tilemark in accent. Mono labels for the totals at the bar ends. Shown only when both runs are finished. Built from `results(race)`. The table stays below it (requirement 6.2).
- **V5.** Delete `web/src/assets/hero.png` and the `.hero` rules. `main.ts:9-13`, `style.css:120-157`.

### Pass 9. Motion

- **A1.** Add to `tokens.css`: one curve `cubic-bezier(0.22, 1, 0.36, 1)`, durations 140 ms (press, colour) and 300 ms (the read). All motion is wrapped in `@media (prefers-reduced-motion: no-preference)`.
- **A2.** Buttons: `transition: background-color 140ms, color 140ms, transform 140ms`; pressed `transform: scale(0.98)`. No hover lift, no shadow. Replaces `style.css:108`, `240-244`.
- **A3.** Race, the read: on a confirmed product the aim-box crop marks go to accent for 300 ms and back, and the tile outline (V3) fades in over 140 ms. One event, no loop.
- **A4.** Race: a found time changes from muted dash to primary figure with a 140 ms colour transition. The row does not move or flash.
- **A5.** Race: verdict bars grow from zero width with `transform: scaleX` over 300 ms, Tilemark 60 ms after QR. Once.
- **A6.** Nothing loops. The running dot does not pulse; the counting timer is the sign that the run is live.

---

## 4. Questions for Tony before Kiro starts

1. **Direction.** Is "print inspection bench, crop marks around an empty box, dimmed process cyan" the right direction? Changing it later means redoing passes 2, 5, 7 and 8.
2. **Product names** for IDs 1001, 1002 and 1003 (P10).
3. **Fonts.** `tech.md` says dependencies must be MIT-compatible. IBM Plex is under the SIL Open Font License 1.1, which allows bundling and redistribution but is not MIT. Approve it, or use the system fallback (T1).
4. **Label image on Home.** `boundaries.md` says only a model bundle enters the app from `/training`. V1 needs one label PNG in `web/public/`, and the label PNGs are not in the repo yet. Approve and supply one, or Home ships without a visual.
5. **Seller and scan screens.** The brief says judges make a label and scan it. Neither screen is in `/web`. Is a spec for them planned? Until then Home can only lead to the race.
6. **Spec changes.** L2 (`object-fit: cover`) and L6 (difference above the table) change `.kiro/specs/race/design.md` line 180. OK to change?

---

Method: unslop by Damir Sokolovsky ([@heydamir](https://x.com/heydamir)), CC BY 4.0.
