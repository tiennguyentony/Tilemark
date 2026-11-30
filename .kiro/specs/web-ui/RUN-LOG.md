# Web UI run log (overnight, unattended)

## Update after the server check (tasks 8 to 14)

- Done: 8 (`/make/` uses the `/server` Label_Server contract), 9 (one env var `VITE_LABEL_SERVER_URL`), 11 (Landing label), 12 (`web-ui:` commit rule), 13 (timeouts). Skipped: 10 (names were placeholders). Open: 14 (redirect `/create/` to `/make/`, after the phone test).
- `/make/` against the deployed server from `localhost:5173`: label in 3.97 s, decodes to its ID on both tiles.
- The Morning summary below is from the first run. Its questions 1 to 3 and 5 and 7 are answered; `VITE_LABEL_SERVICE_URL` there is now `VITE_LABEL_SERVER_URL`.
- New open point: a `/make/` label has a random ID, and the Scan page confirms only IDs in its catalog (1001 to 1003, plus the ID in a `#id=…&name=…` fragment). Opening plain `/scan/` on a phone will not show a `/make/` product. `/create/` solves this with a QR code of the scan link; `/make/` has none (no design shows one).

## Morning summary

Branch `web-ui-direction-a` (from `web/create-label` at `e18d80b`). One commit per task plus a final commit. Nothing was pushed, merged or deployed. `npm run build` passes and `npm test` passes (78 files, 1023 tests; the baseline was 66 files, 882 tests).

### Tasks

- Done: 1 Design foundation, 2 Shared UI modules (2.1 to 2.5), 3 Landing, 4 Scan page (4.1 to 4.4), 5 Make a label page (5.1 to 5.4), 6 Camera check page, 7 Check.
- Blocked: none.
- Not done by design: the task 5.3 step "ask Tony for the Cloud Run URL and to confirm the contract before testing against the real service". The page was tested only against the dev mock and mocked `fetch`.

### Stand-ins and mocks still in place

1. **Mock label service** (`web/src/ui/labelServiceMock.ts`). Used only under `npm run dev` when `VITE_LABEL_SERVICE_URL` is empty; the page then says "Mock label service". It returns the uploaded artwork **unmarked**, with made-up IDs from 1004, so a mock label does not scan. A production build without the URL shows "Label service not configured" and contains no mock code.
2. **Preset artworks** `web/public/artwork/artwork-1.png` to `-3.png`: placeholders I drew (flat shapes plus "<Product name>"), 456 × 596 px. Need replacing.
3. **No label on the Landing**: `web/public/label-1001.png` does not exist, so the label figure stays hidden. Drop the file in and it shows with no code change.
4. **Product names** in `web/src/config.ts` are still `Product 1001` to `Product 1003`, with a TODO.
5. **Label service contract** in `labelService.ts` is the proposed one from design.md, not confirmed.

### Questions for Tony

1. What is the Cloud Run base URL for `VITE_LABEL_SERVICE_URL`, and does the service follow the design.md contract (`POST /labels` → 202 `{ jobId }`, poll `GET /labels/{jobId}`)? It must allow CORS from the site and from `http://localhost:5173`, also on the `markedUrl` PNG, because Download fetches it.
2. The existing `/server` Label_Server (used by `/create/`) has a different contract: `POST /label` with 64 Message_Bits and a synchronous PNG reply. Is the Cloud Run label service a new service, or should `/make/` use `/server` through an adapter in `labelService.ts`? An adapter would also need the page to pick a product ID and encode the message, which `/create/` already does.
3. Should `/make/` replace `/create/`, or do both pages stay? Today the Landing links only to `/make/`; `/create/` is still built and reachable by URL.
4. What are the product names for IDs 1001 to 1003?
5. Can `web/public/premade/1001/label.png` (the pre-made label for ID 1001 from `training/export/demo-fixtures`) be used as `label-1001.png` on the Landing, or will you supply a different file?
6. Real artwork for the three presets?
7. The run instructions asked for commit messages `web-ui: task <n> …`; `.kiro/steering/boundaries.md` asks for `web:` / `docs:`. Keep the commits as they are, or reword them before merging?
8. On a laptop the Scan panel is 440 px wide at the bottom left (no desktop scan design exists). OK, or full width as on the phone?

### How to run it

```
cd web
npm install
npm run dev
```

Then open:

- http://localhost:5173/ (Home)
- http://localhost:5173/scan/ (Scan; works with a laptop camera on localhost. A phone needs HTTPS: the plain-HTTP LAN address from `npm run dev -- --host` shows "This page needs HTTPS to use the camera", so test the phone on the deployed site)
- http://localhost:5173/make/ (Make a label, with the mock while `VITE_LABEL_SERVICE_URL` is empty)
- http://localhost:5173/measure/ (Camera check)

To use the real label service, copy `web/.env.example` to `web/.env.local` and set `VITE_LABEL_SERVICE_URL`. Production check: `npm run build` then `npx vite preview`.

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
### Task 5: Make a label page, 5.1 to 5.4 (done)

- 5.1 `web/src/ui/labelService.ts`: client for the proposed Cloud Run contract in design.md (`POST {base}/labels` multipart `name` + `artwork` → 202 `{ jobId }`; `GET {base}/labels/{jobId}` polled every 500 ms; gives up 60 s after the POST with "The label took too long. Try again"). Errors carry a plain line and a technical line. `chooseService`: a valid `VITE_LABEL_SERVICE_URL` uses the real service; an empty URL under `npm run dev` uses the mock; anything else shows "Label service not configured". `web/.env.example` documents `VITE_LABEL_SERVICE_URL`.
- Mock: `web/src/ui/labelServiceMock.ts` reports progress over 4 s and returns the uploaded artwork unchanged as the "marked" label, with IDs from 1004 up. `make.ts` imports it only inside `if (import.meta.env.DEV && …)` and creates the "Mock label service" note there. Checked: no file in `dist/` contains the mock or its note.
- 5.2 `web/make/index.html` and the Vite input `make`: name field (max 60), three presets, Upload tile (PNG or JPG, at most 10 MB), validation "Add a product name". Presets `web/public/artwork/artwork-1.png` … `-3.png`: 456 × 596 px (114 : 149) placeholders drawn after the three artworks in `A-Make-Form`, flat shapes plus the text "<Product name>". **They need replacing with real artwork.**
- 5.3 `web/src/ui/makeState.ts` reducer (form → submitting → marking → result; a failure goes back to the form with the name and artwork kept). Marking shows the artwork with crop marks, "Hiding the ID in your artwork", the name, and a bar from the progress the service reports. Result shows "Label ready", name and `ID`, original and marked side by side, "They look the same. Only the marked one reads", Download (saves `tilemark-<id>.png`) and Print (print CSS shows only the marked label at 114 × 149 mm).
- 5.4 From 900 px: form or status on the left, 278 × 363 preview with crop marks on the right; the result puts both labels with crop marks on the left (original marks muted) and the actions plus the "No printer?" line on the right.
- Tests: `labelService.test.ts` (mocked fetch with fake timers: done, failed, 60 s timeout while running, a request that never answers, network / 4xx / 5xx / broken answers, invalid names, URL rules, service choice, the mock's 4 s progress, the DEV-only import), `makeState.test.ts` (including a fast-check property that a failure keeps the inputs), `makePage.test.ts` (markup, presets are PNGs at 114 : 149, copy, print rule, tokens only, accent only on the focus ring).
- Browser check (headless Chrome over CDP, dev server with the mock): phone form, empty submit ("Add a product name"), marking at 40 %, result; desktop form, marking and result. Compared with `A-Make-Form`, `-Waiting`, `-Result`, `-Desktop-Form`, `-Desktop-Waiting`, `-Desktop`. Fixed one gap: the desktop result heading row stretched to half the image height; added `grid-template-rows: auto 1fr`.
- Fixed during the task: my first test URLs used a `run.app` host and `https://x`, which the create-label isolation test forbids; changed them to reserved `.example` hosts.
- Result: build passes; `npm test` 77 files, 1011 passed.
- Choices the spec did not settle:
  - The contract is not confirmed (task 5.3 says to ask Tony first). The existing `/server` Label_Server has a different contract (`POST /label` with 64 Message_Bits, synchronous PNG), used by the create-label page at `/create/`. I did not connect `/make/` to it. Question for Tony below.
  - The "Usually <fill in> s" line in the Waiting designs is left out, because there is no measured time. The marking screen shows the progress as `nn %` in mono instead, and "Sending the artwork" before the first progress report.
  - The phone result shows the two images without crop marks, as in `A-Make-Result`; the desktop result has them, as in `A-Make-Desktop`.
  - The result has no "Make another" button (no design has one); the wordmark goes home.
  - In a production build without a URL, the form shows "Label service not configured" (with `VITE_LABEL_SERVICE_URL is empty` as the technical line) as soon as the page opens, and again on submit.
  - Download fetches `markedUrl` into a Blob, so the file name works across origins. This needs CORS on the PNG URL. On failure it shows "The download did not start. Try again" with the technical line.
  - Print CSS uses `mm` (114 × 149 mm, 10 mm page margin), which is not a token.
### Task 6: Camera check page (done)

- `web/measure/index.html`: tokens and `base.css` only, wordmark row with "Camera check" on the right, a visually hidden `<h1>`, the camera `<select>` as a 48 px token field with its label above, Freeze and Save frame as secondary buttons, Clear measurements as a text button, the benchmark buttons as secondary buttons. Plain labels without colons or pipes: "Stream", "Camera name", "WebGPU" as a definition list, "Measurements", "Average of the last 5". Same element IDs, so `measure.ts` logic and `readerBench.ts` are unchanged.
- `web/src/ui/measure.ts`: mounts the wordmark; camera failures use `cameraErrors.ts` (same copy as Scan: plain line, steps, technical line); marker colours come from `--tm-error` (points) and `--tm-bg` (line) instead of hex values; one-line copy without trailing periods.
- `web/src/__tests__/hosting.test.ts` (create-label): added `make/index.html` to the HTML entries and `make` / `artwork` to the root-absolute path check, so the new page gets the same sub-path and same-origin checks.
- Tests: new `measurePage.test.ts`.
- Browser check at 375 × 812 with a fake camera and at 1280 × 800 with the camera denied (shows "Allow camera access for this site, then reload", the steps and `NotAllowedError: Permission denied`).
- **Went wrong:** one desktop screenshot run had no fake camera flag, and my CDP script granted camera permission, so headless Chrome opened this laptop's real webcam for a few seconds and the screenshot showed the room. I deleted the screenshot (it was only in my temp folder, never in the repo) and changed the script to deny the camera unless a fake device is used.
- Result: build passes; `npm test` 78 files, 1023 passed.
- Choices the spec did not settle: "Label" became "Camera name" (the track label), so it does not read like a Tilemark label. The Camera check page has no Reload button for camera errors (it has no primary action); the copy still says to reload.
### Task 7: Check (done)

- How: headless Chrome driven over the DevTools protocol (a script in my temp folder, not in the repo), against `npm run dev` and, for production behaviour, `vite preview` of `npm run build`. Fake camera from Chrome, and for real reads the fixture frame `training/export/demo-fixtures/synthetic/1001/01_frame.png` (read only) as fake video.
- 375 × 812 and 1280 × 800, compared with the reference designs:
  - Home: matches `Main` and `A-Landing-Desktop` except that the label is missing (no `label-1001.png`).
  - Scan: Camera off (`A-Scan-Permission`), Camera blocked (`A-Scan-Denied`, also seen on Camera check), Looking (`A-Scan-Looking`), Not sure yet (`A-Scan-NotSure`), Confirmed with the accent outline and `ID 1001` tag on the tile (`A-Scan-Confirmed`), on phone and desktop. The loading state was not captured on screen, because the model loads from cache in under 300 ms on this machine; its copy and bar are covered by unit tests.
  - Make a label: all six `A-Make-*` states (see task 5).
  - Camera check: phone with a fake camera, desktop with the camera denied.
- Reduced motion (`prefers-reduced-motion: reduce` emulated): on a confirmed read the panel and overlay have `animation-name: none` and buttons `transition-duration: 0s`. Without it: `tm-fade-in` on both, buttons 140 ms.
- Production build: `/make/` shows "Label service not configured" with `VITE_LABEL_SERVICE_URL is empty`; no mock code or note in `dist/`. IBM Plex Sans 400 / 500 and Mono 400 load from `dist/fonts/` (Mono 500 is not used on the screen checked).
- Race page: no file changed under `web/race`, `web/src/ui/race.ts`, `web/src/race` or `.kiro/specs/race` (`git diff e18d80b`). It builds, loads the reader on wasm, and with the fixture video a Tilemark run reads `Product 1001`. Nothing changed under `/training`, `/print` or `.github`. The only change outside `/web` and this spec folder is the OFL line in `.kiro/steering/tech.md`.
- **Went wrong:** one full `npm test` run had 3 failures in `reader/__tests__/frame.test.ts` and `codec/__tests__/message.properties.test.ts` (files I did not touch). They took 13 s and 23 s and passed alone in 1 s, so the cause was load from headless Chrome processes my script left running. I stopped those 2 processes (only ones with my temp profile); the next full run passed.
- Result: build passes; `npm test` 78 files, 1023 passed.
### Task 8: Label client adapter for the real Label_Server (done)

- `web/src/ui/labelService.ts` rewritten for the `/server` contract: `POST {base}/label`, multipart/form-data with no custom headers, `bits` = `encodeMessage(id)` (through `/create/`'s pure `messageBitsFor`), and exactly one of `sample_id` or `artwork`. Synchronous 200 `image/png`; no job ID and no polling. The ID is picked with `/create/`'s `pickProductId` (random 32-bit, never 0 or 1001 to 1003). The product name is never sent. The 60 s abort is kept.
- Errors: 400 (`field` `artwork`) → "The artwork is too small …"; other 400 → "The label service did not accept the request …"; 404 → "That artwork is not on the label service …"; 413 → "The artwork is too large. Use a file under 10 MB"; 415 → "The artwork must be a PNG or JPG image"; 500 → "The label service had a problem making this label. Try again"; other 5xx → "… not available right now …"; network or CORS failure → "The label service did not answer …"; a 200 that is not a PNG → contract error. The technical line is `POST /label: <status> <server error> (field …)`.
- `web/src/ui/make.ts`: presets and uploads both go as the `artwork` part (the presets are this site's own PNGs, not server samples). The marked PNG becomes an object URL for the preview, Download and Print. The loading state has no bar (the server reports no progress) and shows `Usually 3 to 4 s`, the time measured on the deployed server.
- `web/src/ui/labelServiceMock.ts`: kept for `npm run dev` with an empty URL. It now waits 4 s with no progress, like the real server, and returns the artwork unmarked.
- `labelService.test.ts` rewritten: the form fields (bits decode back to the ID, no `name`, no custom headers), `sample_id` vs `artwork`, ID never 0 or a pre-made ID, each status mapping, network and contract errors, the 60 s timeout, the mock.
- Dev check (headless Chrome, mock): marking shows "Usually 3 to 4 s" with no bar, then the result.
- Result: build passes; `npm test` 78 files, 1026 passed.
- Not covered by this task: a `/make/` label gets a new random ID, and a phone's Scan page only confirms IDs in its catalog (1001 to 1003, plus the ID in the `#id=…&name=…` fragment that `/create/`'s QR code carries). Without that fragment the phone will not show the product. See the morning notes for Tony.
- Known difference: the server returns the whole label (tags and surround, 876 × 1144) while "Original" shows only the artwork, so the two previews do not look the same as the copy says.
### Task 9: One env var (done)

- `/make/` now reads `VITE_LABEL_SERVER_URL`, the name `/create/` uses, and checks it with `/create/`'s `parseServerUrl` (`https://…` or `http://localhost:<port>`), so both pages accept the same URLs. `VITE_LABEL_SERVICE_URL` is gone from `web/` (code, tests, `.env.example`).
- `web/.env.example`: one variable, with a note on what an empty value does on each page.
- `.kiro/specs/web-ui/design.md` "Label service (Cloud Run)": replaced the proposed job and poll contract with the `/server` contract and the env var; "Inputs still needed" item 1 now names the Cloud Run URL.
- Tests: `labelService.test.ts` checks that `chooseService` matches `parseServerUrl` and that `make.ts` and `.env.example` use only `VITE_LABEL_SERVER_URL`.
- Result: build passes; `npm test` 78 files, 1027 passed.
- Left as they are: earlier entries in this log and in `docs/kiro-log.md` that name `VITE_LABEL_SERVICE_URL` (the log rule says not to edit earlier entries), and `design/tilemark-design/HANDOFF.md` Decision 1, which still names it. `/design` is the designer's handoff and not in Kiro's ownership list in `boundaries.md`.
### Task 10: Product names (skipped)

- The names given were `<NAME 1>`, `<NAME 2>`, `<NAME 3>`, still placeholders, so `web/src/config.ts` is unchanged: `Product 1001` to `Product 1003` with the TODO. The task stays open in `tasks.md`.
### Task 11: Landing label (done)

- Copied `web/public/premade/1001/label.png` unchanged to `web/public/label-1001.png` (460,463 bytes, same SHA-256). No code change: `main.ts` already shows the figure once the file loads.
- Test: `landing.test.ts` checks the two files are byte-identical and the PNG is 114 : 149.
- Browser check at 375 × 812 and 1280 × 800: the label shows with crop marks and the caption `ID 1001 · hidden in every 50 mm tile`, as in `Main` and `A-Landing-Desktop`.
### Task 12: Commit message rule (done)

- `.kiro/steering/boundaries.md`: one line after the prefix rule allows `web-ui: <task>` for commits of a web-ui spec task, also when they touch the spec, the run log or `/docs` with the `/web` code. No existing commit was reworded.
### Task 13: Reliable `npm test` (done)

- The 3 tests that timed out under load were in `web/src/reader/__tests__/frame.test.ts` (2.2 landscape shrink, Property 4) and `web/src/codec/__tests__/message.properties.test.ts` (Property 5). Alone they take 0.1 to 0.5 s; the default limit is 5 s.
- Both files now call `vi.setConfig({ testTimeout: 30_000 })` after their imports, with a comment; `vi` added to the `vitest` import. This is the same pattern `premade.test.ts` uses. No assertion, generator, seed or run count changed. Worker count left at the default (16 logical processors here).
- Result: two full runs in a row, 78 files and 1028 tests passed each time; build passes.
### Checks after tasks 8 to 13

- `npm run dev` with `VITE_LABEL_SERVER_URL=https://tilemark-label-809072094932.us-central1.run.app`, headless Chrome, phone size: Make a label with "Oat Bar" and preset 1. Marking showed at 4 ms; the result at 3,971 ms. No CORS block and no error. Result `Oat Bar · ID 3246603762`, PNG 440,885 bytes, 876 × 1144.
- That PNG, read with `readWholeTiles` (reader.onnx on wasm in Node, as the reader tests do): tile r0c0 ID 3246603762 (1 bit corrected, 58.7 ms), tile r1c0 ID 3246603762 (0 corrected, 62.2 ms), 125.4 ms in total.
- CORS against the Cloud Run URL with `Origin: http://localhost:5173`: `GET /health` 200, `POST /label` 200, preflight `OPTIONS` 200, each with `access-control-allow-origin: http://localhost:5173`. The Vercel preview origin `https://tilemark-maf9byhzj-tiennguyentonys-projects.vercel.app` still gets no `access-control-allow-origin`.
- Final: build passes; `npm test` 78 files, 1028 passed. The check scripts live in my temp folder, not in the repo.
### Task 15: Scan link on the `/make/` result (done)

- Why: a `/make/` label has a random ID, and the Scan page confirms only 1001 to 1003 or the ID in its `#id=…&name=…` link. Without the link a phone never shows the product.
- `web/make/index.html`: `<meta name="tilemark-site-root" content="../">`; in the result, a text link "Scan this label" (phone) and a QR code with "Scan this code with your phone. It opens Scan for this label" (900 px and wider), placed after Download and Print. The QR uses `--tm-paper` / `--tm-bg-deep`, as `/create/`.
- `web/src/ui/make.ts`: `showScanLink` builds the link with `/create/`'s pure `scannerUrl` and the QR with `qrSvg` (`web/src/ui/create/qr.ts`, unchanged). If the name cannot go in the link, both stay hidden.
- Tests: `makePage.test.ts` checks the link, the QR slot, the site-root meta and the 900 px switch; the innerHTML rule now allows `cropMarksHtml` and `qrSvg` only.
- Browser check against the deployed server: desktop result showed the QR with `data-text` = `http://localhost:5173/scan/#id=2785875097&name=Oat%20Bar`; phone result showed the link with the same form. `/scan/#id=3246603762&name=Oat%20Bar` with the earlier `/make/` label as fake video: "Confirmed · ID 3246603762", "Oat Bar", read in 1.33 s.
- Result: build passes. `npm test` with the default workers had pool start timeouts and test timeouts while other processes on this machine (`claude`, `python`) held the CPU at 100 %; with `--maxWorkers=3`: 78 files, 1030 passed.
- Not in the designs: the QR and the link are new UI (Tony approved the fix on 2026-11-30). The required desktop line "No printer? Open Tilemark on your phone, tap Scan …" (Requirement 4.7) is kept, but plain Scan does not know a new ID; the QR above it is the working path.