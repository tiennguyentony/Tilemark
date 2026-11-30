# Web UI run log (overnight, unattended)

## Setup

- Branch `web-ui-direction-a`, created from `web/create-label` at `e18d80b` (the branch that holds the web-ui spec, the design handoff and the create-label work). `master` does not contain the web-ui spec, so branching from it would have lost the spec.
- Baseline before any change: `npm run build` passes; `npm test` 66 files, 882 tests pass.
- Untracked folders under `/print` (`print/photo/`, `print/wraps/*`) were present before the run. They are not mine and are left alone and uncommitted.

- Commit messages use the format this run was given (`web-ui: task <n> <short title>`), not the `web:` / `docs:` prefixes in `.kiro/steering/boundaries.md`. The run instructions were explicit about the format.

## Task entries

### Task 1: Design foundation (done)

- `web/src/ui/tokens.css` is now the handoff file byte for byte, including the four `@font-face` rules. The earlier copy (create-label task 18.9) had removed them and used system fonts.
- Fonts: IBM Plex Sans and Mono, 400 and 500, Latin, WOFF2, in `web/public/fonts/` under the names `tokens.css` expects (`ibm-plex-sans-400-latin.woff2` …). Taken unchanged from the `@fontsource/ibm-plex-sans` 5.3.0 and `@fontsource/ibm-plex-mono` 5.3.0 packages with `npm pack` into a temp folder. No npm dependency was added.
- `web/public/licenses/IBM-Plex-OFL.txt`: the OFL 1.1 text with the copyright lines of both families.
- `.kiro/steering/tech.md`: one line recording the OFL exception.
- `web/src/ui/base.css`: body, links, focus ring, visually hidden helper, mono helper, wordmark and camera chip, primary / secondary / text buttons with pressed and disabled, text field with error, error and muted meta lines, status line with dot variants, progress bar, crop-mark frame, motion only inside `prefers-reduced-motion: no-preference`, and a reduce rule that turns off any transition or animation.
- Pages: `index.html` (title `Tilemark`), `scan/index.html` (`Tilemark · Scan`), `measure/index.html` (`Tilemark · Camera check`) link `tokens.css` then `base.css`, with `color-scheme: dark` and `theme-color #101214`. The Make a label page does not exist yet; it gets the same head in task 5.2.
- Tests: new `web/src/ui/__tests__/designFoundation.test.ts` (tokens equal to the handoff, four faces with `font-display: swap`, WOFF2 magic bytes, OFL text, base.css has no hard-coded colour, focus ring, motion only in no-preference, page heads).
- Changed an existing test: `scan.test.ts` "tokens.css has no root-absolute url()" now allows `/fonts/*.woff2` only. Checked: the build rewrites them to `url(../fonts/…)` in `dist/assets/*.css`, so the site still works under a sub-path such as `/ShadowCode/`.
- Result: `npm run build` passes; `npm test` 67 files, 899 passed, 2 skipped (the Make page head checks, until task 5.2).
- Choices the spec did not settle:
  - Literal line widths (1 px hairlines, 2 px outlines) stay literal, as the handoff states them. Other sizes not in the tokens are `calc()` of tokens, for example the 56 px phone header is `--tm-space-8 + --tm-space-2` and the 6 px status dot is `--tm-space-3 / 2`.
  - The pressed `scale(0.98)` is applied only inside `no-preference`, so reduced motion keeps only the colour change.
- Process note: my first attempt edited HTML with PowerShell `Get-Content`/`Set-Content`, which wrote a BOM and mangled `·` and `×`. I reverted those two files with `git checkout` and redid the edits with the editor tool. No damage was committed.

### Task 2: Shared UI modules, 2.1 to 2.5 (done)

- 2.1 `web/src/ui/wordmark.ts`: glyph SVG (16 px, 1 px stroke, `currentColor`), wordmark link, header row with optional page name, camera chip variant. `web/public/favicon.svg` replaced with the glyph on a dark tile (it was the Vite logo). Scan and Camera check now link the favicon.
- 2.2 `web/src/ui/cropMarks.ts`: string builder and a DOM wrapper. The geometry lives in `base.css` (`.tm-crop`): 16 px frame padding, 12 × 1 px marks, so each mark starts 4 px outside its corner. A muted variant (`--tm-text-3`) for the "Original" preview on the desktop result, as in `A-Make-Desktop`.
- 2.3 `web/src/ui/cameraErrors.ts`: `NotAllowedError` / `SecurityError` → "Camera blocked" with the Chrome steps; `NotFoundError` / `OverconstrainedError` → "No camera"; `NotReadableError` / `AbortError` → "Camera busy"; anything else → "The camera did not start. Reload to try again"; no `getUserMedia` → "This page needs HTTPS to use the camera"; ended track → "Camera stopped. Reload to continue". Each keeps `name: message` as the technical line.
- 2.4 `web/src/ui/tileOverlay.ts`: `coverTransform` / `mapQuad` (object-fit: cover), `tagPlacement`, `drawOutline` (candidate dashed `--tm-bg` at 70 %, confirmed accent with an `ID nnnn` tag), `createTileOverlay` (canvas follows the video box and devicePixelRatio, colours read from the CSS variables).
- 2.5 `web/src/ui/progress.ts`: `readWithProgress`, `fetchWithProgress`, `progressFraction` (null when there is no `Content-Length`).
- Tests added: `wordmark.test.ts`, `cropMarks.test.ts` (happy-dom), `cameraErrors.test.ts`, `tileOverlay.test.ts` (portrait and landscape cover cases plus a fast-check property: frame centre maps to box centre, box covered, one side fits), `progress.test.ts`.
- Result: build passes; `npm test` 72 files, 945 passed, 2 skipped.
- Choices the spec did not settle:
  - Camera copy for "no camera" and "camera busy" is mine; the designs only show "blocked" and "permission".
  - The favicon uses the token hex values inside the SVG asset (an asset cannot read CSS variables) and a 1.5 px stroke so the glyph is visible at 16 px.
  - Canvas drawing constants (2 px line, dash 6/4, tag 20 px tall with 6 px padding, mono 12 px 500) are copied from A-Handoff "Tile outline"; colours and the font family come from the CSS variables.


### Task 3: Landing (done)

- `web/index.html`: static page from `Main.dc.html` (phone) and `A-Landing-Desktop.dc.html` (900 px and wider): headline, two sentences, primary Scan (`./scan/`), secondary Make a label (`./make/`), both "No printer?" lines (one per layout), label figure with crop marks and the caption `ID 1001 · hidden in every 50 mm tile`.
- `web/src/main.ts`: mounts the wordmark and loads `label-1001.png`. The figure stays hidden unless the image loads, so the page shows no label image today (the file does not exist). Dropping the PNG into `web/public/label-1001.png` shows it with no code change.
- Removed the Vite starter: `src/counter.ts`, `src/style.css`, `src/assets/hero.png`, `src/assets/typescript.svg`, `src/assets/vite.svg`, `public/icons.svg`.
- Tests: new `web/src/ui/__tests__/landing.test.ts` (copy, links, one primary button, both "No printer?" lines, label file, starter files and content gone, page styles use only tokens). The test count in `hosting.test.ts` and `create/__tests__/isolation.test.ts` dropped by 8, because they run one case per source file and the starter files are gone.
- Result: build passes; `npm test` 73 files, 947 passed, 2 skipped.
- Choices the spec did not settle:
  - In the DOM the text comes before the label (reading order: headline first); on phone the label is moved to the top with `order: -1` to match `Main.dc.html`.
  - Page widths that are not tokens (196 and 278 px label, 420 / 520 / 440 px columns, 160 px buttons) are written as `calc(var(--tm-space-1) * n)` on the 4 px grid. The 900 px breakpoint stays literal because media queries cannot read CSS variables.
  - `web/public/premade/1001/label.png` (a pre-made label for ID 1001, from `training/export/demo-fixtures`) exists, but the run instructions say to show no image until `label-1001.png` exists, so it is not used. Question for Tony below.
### Task 4: Scan page, 4.1 to 4.4 (done)

- 4.1 `web/scan/index.html` rewritten from the `A-Scan-*` designs: full-screen `<video>` with `object-fit: cover`, overlay canvas, wordmark chip top left, bottom panel (`--tm-bg`) that turns into the result sheet (`--tm-surface`, hairline top, 16 px top radius). The Vite input `scan` already existed (create-label task 18.9).
- 4.2 `web/src/ui/scanState.ts`: pure reducer for cameraOff, requesting, blocked, loadingReader, looking, notSure, confirmed, stopped, plus readerFailed; `panelModel` turns a state into the panel copy. `ReaderHint` is unchanged; hints are mapped to copy here.
- 4.3 `web/src/ui/scan.ts` rewritten: same camera constraints and frame capture as before, the race page's `TILE_READER_SOURCE` unchanged, the same Scanner (2 in a row) with the Fragment's session catalog. A candidate is a frame with located tiles (`ReadDetail.tileCorners`) that the Scanner has not confirmed; it draws the dashed outline. A confirmed read draws the accent outline with the `ID nnnn` tag.
- 4.4 Result sheet: `Confirmed · ID 1001`, the product name at 32/40 (`textContent` only, because a Fragment name comes from the URL), `Read in x.xx s` from the start of Looking, and Scan another (new Scanner and a fresh reader window, back to Looking).
- Replaced `web/src/ui/scanStatus.ts` (create-label) with `scanState.ts`. Updated the create-label tests that named it: `scan.test.ts` rewritten against `scanState.ts` with the same rules kept (Fragment name on a confirmed read, no product name or ID before one, no race imports, no URL rewriting, no product name in the source), and `create/__tests__/isolation.test.ts` now lists `ui/scanState.ts`.
- Tests: new `scanState.test.ts` (each transition, the 300 ms loading hold, progress bar and MB line, lost after 3 frames, read time, Scan another, and a fast-check property that the product name appears only on the confirmed view and no copy ends with "." or has "!").
- Browser check: headless Chrome over the DevTools protocol (script in my temp folder, not in the repo). With a fake camera the page auto-starts (permission granted), loads the reader on wasm and shows Looking. With `training/export/demo-fixtures/synthetic/1001/01_frame.png` as the fake video (read only, converted to MJPEG in the temp folder), it confirms `ID 1001`, draws the accent outline on the tile in the right place, and Scan another goes back to reading.
- Result: build passes; `npm test` 74 files, 966 passed, 2 skipped.
- Fixed during the task: `await video.play()` could hold the page in "Starting the camera"; `play()` is no longer awaited (the read loop waits for a video size anyway).
- Choices the spec did not settle:
  - The reader download is fetched once with `progress.ts` (`contract.json` first, for the file name and its byte count when there is no `Content-Length`), then `TILE_READER_SOURCE` loads the same URL from the HTTP cache. This keeps the reader modules unchanged. If a host sends `no-store`, the model downloads twice.
  - The reader starts loading when the page opens, not when the camera starts, so it downloads during the permission prompt.
  - If the site already has camera permission (`navigator.permissions`), the camera starts without the button. Requirement 3.2 only asks for the button while permission is not granted.
  - The outline is drawn on the first whole tile only, as in `A-Scan-Confirmed` (the reader uses two).
  - Not sure yet returns to Looking after 3 frames in a row without a tile, so the panel does not flicker.
  - "requesting" (no design) shows "Starting the camera" with the Camera off copy and no button.
  - A reader failure shows "Reader off" / "The reader did not load. Reload to try again" (copy from A-Handoff "Error message") with the technical line and Reload. After 10 frame errors in a row the page gives up the same way.
  - "No camera" and "Camera busy" use the Reload button too.
  - The debug line `bundle <id> · reader <provider>` shows under the hint while reading (model-bundle steering asks for the bundle ID in a debug view).
  - From 900 px wide the panel is 440 px wide at the bottom left instead of full width. There is no desktop scan design.