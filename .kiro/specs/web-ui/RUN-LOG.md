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

