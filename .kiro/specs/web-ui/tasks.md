# Implementation Plan: Web UI (Direction A)

- [x] 1. Design foundation
  - Copy `design/tilemark-design/tokens.css` to `web/src/ui/tokens.css`; add `web/src/ui/base.css` (buttons, text field, focus ring, error text, status line, progress bar, visually hidden helper)
  - Add IBM Plex Sans and Mono WOFF2 files (400, 500, Latin) to `web/public/fonts/` and the OFL text to `web/public/licenses/`; note the OFL exception in `.kiro/steering/tech.md`
  - Link both CSS files from Home, Scan, Make a label and Camera check; add `color-scheme: dark`, `theme-color` and the page titles
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6_

- [x] 2. Shared UI modules
  - [x] 2.1 `wordmark.ts` with the crop-mark glyph and an optional page name; replace the favicon with the glyph
    - _Requirements: 1.7_
  - [x] 2.2 `cropMarks.ts` for label previews
    - _Requirements: 2.1, 4.3, 4.4_
  - [x] 2.3 `cameraErrors.ts` with plain copy plus the technical line, and unit tests
    - _Requirements: 3.3, 3.4, 5.1_
  - [x] 2.4 `tileOverlay.ts` (candidate and confirmed styles, cover mapping) with unit tests for the mapping
    - _Requirements: 3.7, 3.8_
  - [x] 2.5 `progress.ts` for download progress from `Content-Length`
    - _Requirements: 3.5_

- [x] 3. Landing
  - Remove the Vite starter content, `counter.ts`, hero, icons and brand logos
  - Build the phone layout from `Main.dc.html` and the 900 px+ layout from `A-Landing-Desktop.dc.html`, including the "No printer?" line
  - Scan links to `./scan/`, Make a label to `./make/`
  - Use `web/public/label-1001.png` for the label once Tony supplies it; show no image until then
  - _Requirements: 2.1, 2.2, 2.3, 2.4_

- [x] 4. Scan page
  - [x] 4.1 Add `web/scan/index.html` and the Vite input; full-screen video with `object-fit: cover`, wordmark chip, bottom panel
    - _Requirements: 3.1_
  - [x] 4.2 State reducer for cameraOff, requesting, blocked, loadingReader, looking, notSure, confirmed and stopped, with unit tests
    - _Requirements: 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 3.8, 3.9, 3.10_
  - [x] 4.3 Wire the existing camera and reader modules; loading progress from `progress.ts`; candidate and confirmed outlines with `tileOverlay`
    - _Requirements: 3.5, 3.6, 3.7, 3.8_
  - [x] 4.4 Result sheet and "Scan another"; the read time from Looking to confirmed
    - _Requirements: 3.8, 3.9_

- [x] 5. Make a label page
  - [x] 5.1 `labelService.ts` client for the Cloud Run contract in design.md (POST, poll every 500 ms, 60 s timeout), `VITE_LABEL_SERVICE_URL` in `web/.env.example`, unit tests with mocked `fetch`
    - _Requirements: 4.3, 4.4, 4.5_
  - [x] 5.2 Add `web/make/index.html` and the Vite input; form with the name field, three preset artworks in `web/public/artwork/`, the Upload tile and validation
    - _Requirements: 4.1, 4.2_
  - [x] 5.3 Marking (progress from the service), result (side by side, Download, Print at 114 × 149 mm) and error states, with a reducer and unit tests. Ask Tony for the Cloud Run URL and to confirm the contract before testing against the real service
    - _Requirements: 4.3, 4.4, 4.5_
  - [x] 5.4 900 px+ layout from the `A-Make-Desktop*` designs, with the "No printer?" line on the result
    - _Requirements: 4.6, 4.7_

- [x] 6. Camera check page
  - Tokens, wordmark row with "Camera check", 44 px controls, plain labels, shared camera errors
  - _Requirements: 5.1_

- [x] 7. Check
  - Compare each page at 375 × 812 and 1280 × 800 with its reference design; run once with reduced motion; confirm the race page still builds and runs unchanged
  - _Requirements: 1.1 to 5.1_

## Follow-up after the deployed server check

- [x] 8. Label client adapter for the real Label_Server (`/server`)
  - `/make/`'s client sends `POST /label` (multipart/form-data): `bits` = `encodeMessage(id)` with an ID chosen like `/create/` (random, not 0, not 1001 to 1003), plus exactly one of `sample_id` or `artwork`. The reply is a synchronous 200 `image/png`, with no job and no polling
  - Map the JSON errors (400, 404, 413, 415, 500) to plain messages with the technical line; show a loading state for the 3 to 4 s request; keep the dev mock when the URL is empty
  - _Requirements: 4.3, 4.4, 4.5_
- [x] 9. One env var: `/make/` reads `VITE_LABEL_SERVER_URL` like `/create/`; remove `VITE_LABEL_SERVICE_URL` from code, docs and tests
- [ ] 10. Product names for IDs 1001 to 1003 in `web/src/config.ts` (skipped on 2026-11-30: the names given were the placeholders `<NAME 1>` to `<NAME 3>`; `config.ts` keeps `Product 1001` to `Product 1003` and its TODO)
- [x] 11. Landing label: copy `web/public/premade/1001/label.png` to `web/public/label-1001.png`
  - _Requirements: 2.1_
- [x] 12. `.kiro/steering/boundaries.md` allows `web-ui: <task>` commit messages for this spec
- [x] 13. `npm test` reliable under full-suite load: raise the timeout or limit workers for the codec and reader tests that timed out, without changing test logic
- [ ] 14. Redirect `/create/` to `/make/`, after a `/make/` label has been printed and scanned on a phone (not started: waits for that test)
- [x] 15. Scan link on the `/make/` result: the Scan page confirms a new label's ID only through `scan/#id=…&name=…`. A `Scan this label` link on phone, a QR code of the same link from 900 px (as `/create/`)
  - _Requirements: 3.8, 4.4, 4.7_
