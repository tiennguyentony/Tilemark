# Implementation Plan: create-label

## Overview

Master (merge `8a424ef`) already has the tile reader in `web/src/reader`, the Scanner in `web/src/scanner`, the race screen in `web/race/` and `web/src/ui/race.ts`, the measure page and the fixture-test split (`npm test` / `npm run test:fixtures`). This plan reuses that code and adds only what is missing. Order (Decisions 17, 21, 23): bundle switch (task 2) → Delivery_Group 1 reader additions, Pre_Made_Labels and benchmark → Delivery_Group 2 Vercel hosting next to GitHub Pages → Delivery_Group 3 Label_Server with Samples → Delivery_Group 4 Create_Screen, Self_Check, Result_View, Fragment, Scan_Page and fallback → Delivery_Group 5 uploads (optional). Each group ends with a checkpoint; work stops at each checkpoint for the user. Two user-gated tasks sit at the end: measured timings (29) and removing the GitHub Pages deploy (31). The race page files stay untouched except the Bundle_Switch's `BUNDLE_ID` change (Decision 22). Languages: TypeScript (Vite, Vitest, fast-check) in `/web`; Python (Starlette, uvicorn, ONNX Runtime, NumPy, Pillow, pytest) in `/server`, as fixed in `design.md`.

## Decisions after design approval

### Third round (2026-11-29): approved revision, decisions 21 to 23

The user approved the revised spec with the changes below. They amend earlier decisions and R-items where stated; the amended items below carry an "Amended by" or "Superseded by" note.

21. **GitHub Pages stays until the user confirms Vercel; CI added now.** Changes R6, and amends Decision 17, R14 and Requirements 11, 12, 21, 22 and 24. `.github/workflows/deploy-web.yml` and the GitHub Pages deploy stay unchanged until the user confirms that the Vercel site works on their phone. `.github/workflows/ci-web.yml` (`npm ci`, `npm test`, `npm run build` in `/web` on push and pull request, no deploy) is added now, next to it, in Delivery_Group 2 (task 8.2). Removing the Pages deploy is task 31: user-gated, optional (`*`) sub-tasks, run only when the user says so, placed at the end next to task 29. Until then one build serves both hosts: GitHub Pages under `/ShadowCode/` and Vercel at the root. Vite's `base: './'` stays, and every URL the pages build is relative to the page (site-root meta tag, `readerSource.ts`'s `../models/`), so no build-time variable is needed; a unit test checks the URL helpers under both bases (task 6.1) and the hosting test checks that no source builds a root-absolute site path (task 8.3). `ALLOWED_ORIGINS` lists both origins while both sites are live: `https://tiennguyentony.github.io` (GitHub_Pages_Origin) and the Vercel production URL (`<SITE_ORIGIN>` until reported). R14 still holds for Vercel: preview deployments are not listed and fall back to the Pre_Made_Labels. `deploy-web.yml` passes no `VITE_LABEL_SERVER_URL`, so the GitHub Pages copy of the Create_Screen has no Server_URL and offers the Pre_Made_Labels (Requirement 20.5); the Pages origin in `ALLOWED_ORIGINS` only matters if the user later asks for that variable in `deploy-web.yml`.
22. **Standalone Scan_Page; race page untouched.** Replaces R7 and amends Decisions 5, 14 and 15. The race page and its catalog stay unchanged: no "Read" line, no `sessionProducts` in `web/src/ui/race.ts`, no change to `web/race/index.html`; the only race-side change in this spec stays the Bundle_Switch's `BUNDLE_ID` in `web/src/race/readerSource.ts` (task 2). A new Scan_Page `web/scan/index.html` (new Vite input `scan`) with `web/src/ui/scan.ts` and the pure `web/src/ui/scanStatus.ts` reuses master's `createScanner` unchanged (2 in a row, catalog check), master's reader through `TILE_READER_SOURCE` of `web/src/race/readerSource.ts` (`loadTileReader` and `createFrameReader`; the module holds no race logic), and the names from `PRODUCTS` plus the Fragment through `sessionProducts` (no second catalog). The race page's camera and frame code lives inside `web/src/ui/race.ts` with module-level DOM state and cannot be imported without running the race page, so `scan.ts` holds its own copy of about 45 lines (getUserMedia, `nextVideoFrame`, `captureFrame`) instead of an extraction that would change race files. `SCANNER_PATH = 'scan/'`; the QR link points at it; Decision 5's Fragment test targets it. Size estimate in `design.md` ("Scan page size"): **small**. Tasks 18.7 to 18.10; 18.7 is the size gate. Fallback (only if the user chooses it): the race "Read" line of the former R7, described in `design.md` ("Fallback: Read line on the race page"); race files change only under that choice. *Exception (user-approved 2026-11-30, checkpoint 24):* `web/src/race/__tests__/licenses.test.ts` may change to list `qrcode` as a runtime dependency (R12; commit `949436d`, task 21.1).
23. **R-items approved.** R2, R4, R9, R12 and R14 approved as proposed (R14 amended by Decision 21). R1, R3, R5, R8, R10, R11 and R13 approved as proposed. R6 is changed by Decision 21; R7 is replaced by Decision 22.

Also recorded: the stray root `tasks.md` was deleted by the user; the root `design.md` and `print/wraps/` stay untracked and untouched (Rules for every task).

### First round (2026-11-29)

The user approved the design with decisions 1 to 10. `requirements.md` and `design.md` agree with them. Where the second round supersedes one, the decision says so.

1. **Self_Check_Threshold = 2 of 2 Whole_Tiles.** Approves design D1 (rule A). Fixes the value left open by Requirement 16.5. Requirement 25.4 needs no change.
2. **Cloud Run `--concurrency 4`, `--timeout 120`, `UPLOAD_DECODE_SLOTS = 1`.** Approves design D2. Fixes Max_Concurrency of Requirement 12.7.
3. **`WAKE_TIMEOUT_MS = 30_000`, marked "unmeasured".** Approves design D5 (Requirement 20.9). Task 29 adds the step of Requirement 20.10: after the user's first deploy of the Label_Server, the user reports the measured Cold_Start_Time and the agent sets Wake_Timeout = max(20 s, 2 × Cold_Start_Time) rounded up to the next 5 s. Kiro does not deploy.
4. **Waking-up state (design D12) approved, plus a label-request timeout.** "Waking up" is shown only until the page's first Health_Endpoint 200; after that a pending label request shows "Making your label (attempt k of 3)". Every label request uses `LABEL_REQUEST_TIMEOUT_MS = WAKE_TIMEOUT_MS + LABEL_TIME_MS`, with `LABEL_TIME_MS = 20_000` marked "unmeasured". The health request keeps `WAKE_TIMEOUT_MS`. On timeout or network failure of a label request the Create_Screen offers the Pre_Made_Labels exactly as on the health-check unreachable path (Requirement 20.3, 20.13). A unit test covers this (task 19.5).
5. **Scanner URL keeps its Fragment.** *Amended by Decisions 14 and 22:* `SCANNER_PATH` is now the Scan_Page route `scan/` (Decision 22), not the interim `./` or the race route `race/` (Decision 14). Kept: the scanner path lives in one named value; tests check that the built Scanner_URL keeps the Fragment and that the page at `SCANNER_PATH` (and any redirect, trailing-slash redirect or base-path normalisation) keeps `location.hash`; a code comment and the README say the route must keep the Fragment (task 22).
6. **Server property tests use seeded NumPy RNG with plain pytest.** Fixed seeds, at least 100 cases each, no Hypothesis, no MPL-2.0 dependency.
7. **Six Samples.** The bundle's `samples/sample_01.png` … `sample_05.png` and `samples/manifest.json` are copied byte-identical into `/server/samples/`, names kept; `sample-1.png` (copy of `embedder_fixtures/whole_label/artwork.png`) stays and is the default. Sample_ID rule `^[a-z0-9_-]{1,64}$`. Only PNG files of Artwork_Size are Samples. The 6 PNG files are also copied unchanged to `/web/public/samples/`. All 5 bundle sample PNGs were checked on 2026-11-29: 538 × 806, RGB.
8. **Reader benchmark on the existing measure page.** *Amended by Decisions 16 and 17:* the benchmark is added to the existing `web/measure/index.html` and `web/src/ui/measure.ts` through master's loader; hosting is no longer left to the scanner spec, it is Vercel (Decision 17); coi-serviceworker is moot.
9. **Do not wait for the cold-start measurement.** Group 4 proceeds with the 30 s and 20 s placeholders marked unmeasured; task 29 runs only when the user reports measured values; its sub-tasks are optional (`*`) so that running all tasks does not start it.
10. **`docs:` prefix for spec and documentation commits** (`/.kiro/specs`, `/.kiro/steering`, `/docs`, `README.md`).

### Second round (2026-11-29)

11. **Reuse master's code; add only what is missing.** The Reader_Core is master's `web/src/reader`: `parseContract` (`contract.ts`), `imageToInput` (`flatten.ts`), `createOnnxRunReader` and `EXECUTION_PROVIDERS` (`onnx.ts`), `loadTileReader` (`browser.ts`), `meanOf` and `logitsToBits` (`logitWindow.ts`), `LABEL_LAYOUT` and `WholeTile` (`layout.ts`). No second contract parser, input conversion, ONNX loader or averaging. Missing and added: the optional `embedding` block in `parseContract` (PX_PER_MM, PRINT_DPI, tile_mm); `web/src/reader/labelImage.ts` (read the Whole_Tiles of a label image directly at TILE_PX, per tile and averaged, with ms per run); `web/src/reader/runStats.ts` (Multi_Threaded rule); `numThreads`, `multiThreaded` and `runReader` on the source returned by `loadTileReader`; the Pre_Made_Label copies and test. Supersedes the first plan's tasks 2.1 to 3.3 (new `contract.ts`, `input.ts`, `average.ts`, `tiles.ts`, `reader.ts`, `copy-ort.mjs`).
12. **Master's fixture convention.** `fixtures/` stays git-ignored and is copied locally by `npm run copy-bundle`; tests that need a git-ignored folder are named `*.fixtures.test.ts` and run with `npm run test:fixtures`; a missing folder fails with its path. CI runs `npm test` only. Reader_Check_1 is master's `reader.fixtures.test.ts` ("reader on the bundle fixtures (10.7)", L / 1000), run on the 20261129 fixtures after task 2. The Web_Copy_Test is master's `bundle.test.ts` (reader.onnx bytes and SHA-256) and `bundle.fixtures.test.ts` (byte identity with the source), plus a new manifest check. No pre-made label is committed on master (`print/labels/` holds only a README), so the three `label.png` and `label.json` are copied to `web/public/premade/` and committed; they are app files for the offline fallback, not fixtures.
13. **Bundle switch first.** Task 2 moves the app to bundle `20261129-0c5d0ac` as one task before everything else. `npm test`, `npm run test:fixtures` (after `npm run copy-bundle` for the new bundle) and `npm run build` must pass, including the scanner and race tests. If anything fails: revert the switch, keep `20261126-ba0ab4d` for the app, keep the 20261129 copy only for what create-label needs, and report to the user.
14. **The QR link points at the race route.** *Superseded by Decision 22: the QR link points at the Scan_Page, `SCANNER_PATH = 'scan/'`.* Master has one scanner route: the race page `web/race/index.html` (Vite input `race`). `SCANNER_PATH = 'race/'`. Decision 5's Fragment test targets it.
15. **The Fragment extends the existing scanner catalog.** *Amended by Decision 22: the Scan_Page, not `web/src/ui/race.ts`, passes the result to `createScanner`; `race.ts` stays unchanged.* No second catalog. A pure function `sessionProducts(hash)` in `web/src/sessionProducts.ts` returns master's `SCANNER_CONFIGURATION` with the Fragment's Product_ID added to `productCatalog`, and a name lookup; `web/src/ui/race.ts` passes its result to `createScanner`. `createScanner`, the 2-in-a-row rule, `config.ts` and their tests stay unchanged.
16. **Reuse the measure page and loader; add only the benchmark section.** `measure.ts` today shows the camera stream, resolution, track label and WebGPU availability, and has no reader. Added: a "Reader benchmark" section (20 runs: each ms, median, mean, provider, `numThreads`, `crossOriginIsolated`, `multiThreaded`), loaded through `loadTileReader`.
17. **Vercel replaces GitHub Pages entirely.** *Amended by Decision 21: GitHub Pages and `deploy-web.yml` stay until the user confirms the Vercel site on their phone; removal is user-gated task 31.* Overrides the first round's "site stays on GitHub Pages", Requirement 24 and design D4. New Delivery_Group 2 (Vercel hosting) right after the reader group, placement for approval: the benchmark then runs multi-threaded on the real host, and the Label_Server's `ALLOWED_ORIGINS` needs the final Site_Origin. `numThreads = min(4, hardwareConcurrency)` when `crossOriginIsolated`, else 1. The user runs every Vercel step (link the repository, set `VITE_LABEL_SERVER_URL`); Kiro holds no Vercel credentials and runs no `vercel` command that needs a login.
18. **Line endings.** Nothing under `training/export/` is tracked or ever was (`training/.gitignore` ignores `export/`; `git ls-files training/export` and `git log --all -- training/export` are empty), so no stored blob has changed line endings and no renormalise is needed. The bundle's `contract.json` has CRLF line ends and goes into `/server/models/<bundle_id>/`, so task 10.1 adds `server/models/** -text` to `.gitattributes` before staging the copy, adds `training/export/** -text` defensively, and checks each committed blob's SHA-256 (`git cat-file blob HEAD:<path>`) against the bundle file.
19. **`tasks.meta.json` is committed with the spec** (as `message-codec` does). The root `design.md` stays untracked and untouched.
20. **Order and stops.** The group order above; each group ends with a checkpoint; one group at a time, stopping at each checkpoint for the user; the measured-timings task stays user-gated at the end. *Amended by Decision 21:* the GitHub Pages removal (task 31) is a second user-gated task at the end.

### Choices made in the second-round revision (approved by Decision 23 unless stated)

- **R1 Group placement:** Vercel hosting as Delivery_Group 2, before the Label_Server (Decision 17). Approved.
- **R2 Old bundle folder:** approved. Keep `web/public/models/20261126-ba0ab4d/` after a successful switch until the user confirms its removal. It costs 8.3 MB in the deploy, is never fetched after the switch, and `print/labels/README.md`, the demo fixtures' `label.json` and printed labels name it.
- **R3 `vercel.json` at the repository root** with `installCommand`, `buildCommand` and `outputDirectory` pointing at `/web`, so no "Root Directory" dashboard setting is needed. Approved.
- **R4 COEP `require-corp`, not `credentialless`:** Safari does not support `credentialless`, and every resource the pages load is same-origin or a CORS fetch (design "Hosting on Vercel"). Approved.
- **R5 `trailingSlash: true`:** with Vite's `base: './'`, relative asset paths need the page URL to end in `/`; browsers keep the Fragment across the 308 redirect. Approved.
- **R6 GitHub workflow:** *Changed by Decision 21.* Was: `deploy-web.yml` replaced by `ci-web.yml` and GitHub Pages switched off. Now: `ci-web.yml` (on push and pull_request: `npm ci`, `npm test`, `npm run build`, no deploy) is added next to the unchanged `deploy-web.yml`; the Pages deploy is removed and Pages switched off only in user-gated task 31.
- **R7 Fragment product on the race page:** *Replaced by Decision 22* (standalone Scan_Page, race page untouched). Kept only as the fallback option "Read line on the race page" in `design.md`, used only if the user chooses it.
- **R8 More `-text` lines:** `web/public/premade/** -text` and `web/public/samples/** -text` (the pre-made `label.json` files have CRLF line ends), each added before its copy is staged, with the same blob SHA-256 check as Decision 18. Approved.
- **R9 Benchmark tile:** the bundle's `fixtures/` are not deployed (Decision 12), so the benchmark reads Whole_Tile (row 0, column 0) of the committed Pre_Made_Label 1001 and checks that it decodes to 1001. Approved.
- **R10 Pre_Made_Label_Test in `npm test`:** its inputs (`reader.onnx`, `contract.json`, the pre-made copies) are all committed, so it runs in CI; only the comparison with `/training/export/demo-fixtures/` is a `*.fixtures.test.ts`. Approved.
- **R11 Steering:** `.kiro/steering/model-bundle.md` names bundle `20261126-ba0ab4d`; task 2 updates it to `20261129-0c5d0ac` in a `docs:` commit. Approved.
- **R12 QR code:** reuse master's `qrcode` package through `qrMatrix` in `web/src/print/qrSheet.ts`; `qrcode` moves from devDependencies to dependencies. `qrcode-generator` is dropped. Approved.
- **R13 Module places:** the Fragment_Codec is `web/src/fragment.ts` and `sessionProducts` is `web/src/sessionProducts.ts`, beside `config.ts`, because `config.ts` may import only the Scanner types (`scanner.isolation.test.ts`) and is loaded by `gen-print-pages.mjs` under Node type stripping. Approved.
- **R14 CORS on previews:** `ALLOWED_ORIGINS` holds only production origins; Vercel preview deployments fall back to the Pre_Made_Labels. Approved; *amended by Decision 21:* while GitHub Pages is live the production origins are the Vercel Site_Origin and the GitHub_Pages_Origin `https://tiennguyentony.github.io`; after task 31, the Site_Origin only.

## Rules for every task

- **Branch.** Work only on `web/create-label`. Never commit or delete the untracked root file `design.md` or the untracked folder `print/wraps/`. Never commit on `master` or `training/demo-pipeline`, never push to `master`; only Tony merges (Requirement 23.6, 23.8).
- **No `/training` writes.** Read bundle and fixture files only. Never create, edit or delete anything under `/training` (Requirement 23.2). Never edit a copied bundle or pre-made file.
- **No credentials.** Kiro never runs `gcloud`, `docker push`, a `vercel` command that needs a login, or any command that uses Google Cloud or Vercel credentials; the user runs the Deploy_Commands and the Vercel steps (Requirement 12.6, 24.8).
- **Frozen sizes.** MESSAGE_BITS stays 64 and TILE_PX stays 384, read from `contract.json` (Requirement 23.1).
- **Dependencies.** Only MIT-compatible, unpaid dependencies; no PyTorch and no OpenCV in `/server` (Requirement 23.3). No secrets, `.env` files, checkpoints or datasets in git (Requirement 23.5). `/.kiro` stays committed and out of `.gitignore` (Requirement 23.4).
- **Codec.** No change under `/web/src/codec`; the Message_Codec property tests keep passing (Requirement 23.7).
- **Existing tests.** Scanner, race, print, codec and reader tests keep passing. Only task 2 changes existing test expectations, and only the pinned bundle ID and the copy-set comparison it names.
- **Race page untouched (Decision 22).** No task changes `web/race/index.html`, `web/src/ui/race.ts`, or `web/src/race/**` other than task 2's bundle-ID changes (`BUNDLE_ID` and its comment in `readerSource.ts`, the pinned ID in `__tests__/tileReader.test.ts`) and the user-approved change to `__tests__/licenses.test.ts` that lists `qrcode` as a runtime dependency (R12), unless the user chooses the "Read" line fallback at task 18.7.
- **Two hosts (Decision 21).** Until task 31 runs, `deploy-web.yml` stays unchanged and one `npm run build` output must work on GitHub Pages under `/ShadowCode/` and on Vercel at `/`. No source builds a root-absolute site path (`'/models/…'`, `'/premade/…'`, `'/scan/'`); URLs are relative to the page or to the site-root meta tag.
- **Fixture tests fail, never skip,** naming the missing path (Requirement 8.6, 13.9).
- **Spec files.** `tasks.meta.json` is committed with the spec files (Decision 19).
- **Finish (Rule F).** At the end of each task (each leaf sub-task, or each top-level task without sub-tasks): append a `docs/kiro-log.md` entry with **Feature:** spec, in the format of the kiro-log steering (date from the system clock); then commit on the Work_Branch. Commit messages start with `web:` for `/web` work (and `/vercel.json`, `.github/workflows` and `.gitattributes` lines for web files), `server:` for `/server` work (and `.gitattributes` and `.gitignore` lines for server files), and `docs:` for `/.kiro/specs`, `/.kiro/steering`, `/docs` and `README.md`. A task that touches more than one of these makes one commit per prefix. The log entry goes in the commit of the task's main folder. Stage files by name only.

## Tasks

### Prerequisite

- [x] 0. Create the Work_Branch and verify the bundle (blocking; no other task runs before this)
  - Done 2026-11-29 (commit `b691832`): `web/create-label` created from master `8a424ef`; `requirements.md`, `design.md`, `tasks.md`, `.config.kiro`, the boundaries steering updates and the missing `docs/kiro-log.md` entries carried over in one `docs:` commit; the root `design.md` left untracked.
  - Bundle `/training/export/20261129-0c5d0ac/` verified read-only: `contract.json` SHA-256 `4f4bf9a61127fcaa4865c851366e0099df94793db4c5e9063e968c99e12635a5`, `bundle_id` `20261129-0c5d0ac`, `contract_version` 3, MESSAGE_BITS 64, TILE_PX 384; `embedder.onnx` 158,392,907 bytes with the SHA-256 of `models.embedder.sha256`; `reader.onnx` bytes and SHA-256 equal `models.reader.*`; `samples/sample_01.png` … `sample_05.png` (538 × 806) and `samples/manifest.json` present; `embedder_fixtures/whole_label/` and `/training/export/demo-fixtures/synthetic/1001..1003/` present.
  - _Requirements: 23.2, 23.6, 23.8; Decisions 7, 10_

### Bundle copy and bundle switch

- [x] 1. Copy the Web_Model_Copy
  - [x] 1.1 Copy the Web_Model_Copy and update `.gitattributes`
    - Done 2026-11-29 (commits `0a41b3d`, `0962cdf`): `reader.onnx` and `contract.json` of `20261129-0c5d0ac` copied unchanged to `web/public/models/20261129-0c5d0ac/` and committed (byte-identical, verified); `fixtures/` copied to disk only, git-ignored by `web/public/models/*/fixtures/` (master's convention, now adopted, Decision 12); `web/src/reader/__tests__/bundle-manifest.json` written (path, bytes, SHA-256 of `reader.onnx`, `contract.json` and the 15 `fixtures/` files); the `.gitattributes` comment rewritten (`embedder.onnx` through Git LFS under `/server/models/<bundle_id>/`, no `embedder.onnx` in the Web_Model_Copy); `web/public/models/** -text` added to `.gitattributes` (user approved).
    - _Requirements: 1.2, 1.3, 1.8, 1.11_

- [x] 2. Switch the app to bundle `20261129-0c5d0ac` (one task; stop and report on any failure)
  - Read `docs/model-contract.md`, `.kiro/steering/model-bundle.md` and the design section "Bundle switch" first.
  - Change the bundle ID from `20261126-ba0ab4d` to `20261129-0c5d0ac` in: `web/src/race/readerSource.ts` (`BUNDLE_ID` and its comment), `web/src/reader/__tests__/fixtures.ts` (`BUNDLE_ID`), the hint text in `web/src/reader/__tests__/bundle.fixtures.test.ts`, the example in the `loadTileReader` comment of `web/src/reader/browser.ts`, and `web/scripts/copy-bundle.mjs` (`BUNDLE_ID` and the default source path). `STAND_IN_BUNDLE_ID` in `web/src/race/tileReader.ts` and its test stay unchanged (the stand-in reads nothing).
  - `web/scripts/copy-bundle.mjs`: copy only `contract.json`, `reader.onnx` and `fixtures/**` (the Web_Model_Copy file set); never `embedder.onnx`, `embedder_fixtures/` or `samples/`. Keep the byte check after each copy and the `reader.onnx` bytes and SHA-256 check.
  - `web/src/reader/__tests__/bundle.fixtures.test.ts`: the copy's file list equals the source's `contract.json`, `reader.onnx` and `fixtures/**`; each is byte-identical to the source; `embedder.onnx` is absent from the copy.
  - `web/src/race/__tests__/tileReader.test.ts`: the `TILE_READER_SOURCE` test expects `20261129-0c5d0ac` (test name and both `toBe` values). No other test expectation changes.
  - Keep `web/public/models/20261126-ba0ab4d/` (R2).
  - Run in `/web`: `npm run copy-bundle`, `npm test`, `npm run test:fixtures` (demo fixtures at the default path or `TILEMARK_DEMO_FIXTURES`), `npm run build`. Check that `dist/` holds no `embedder.onnx`. All scanner, race, print, codec and reader tests must pass.
  - IF any of these fails: restore the files changed by this task with `git restore <file>` (only those files), keep `20261126-ba0ab4d` for the app, report the failing command and test names and the output to the user, and stop. The 20261129 copy stays for create-label.
  - Update `.kiro/steering/model-bundle.md` to name `20261129-0c5d0ac` as the app's bundle and its source folder, and add one line that its `reader.onnx` and `fixtures/` are those of `20261126-ba0ab4d` byte for byte (R11).
  - Stop after this task and report to the user before Delivery_Group 1.
  - Finish per Rule F (`web:` for `/web`; `docs:` for the steering file).
  - _Requirements: 1.2, 1.3, 1.9, 1.10, 13.8, 26.1, 26.2, 26.3, 26.4, 26.5, 26.6, 26.7; Decisions 12, 13_

### Delivery_Group 1: Reader additions, Pre_Made_Labels and benchmark

- [x] 3. Copy the Pre_Made_Labels and add the Web_Copy_Test
  - [x] 3.1 Copy the Pre_Made_Labels
    - Add `web/public/premade/** -text` to `.gitattributes` first (R8).
    - Copy `label.png` and `label.json` of `/training/export/demo-fixtures/synthetic/{1001,1002,1003}/` unchanged to `web/public/premade/{1001,1002,1003}/` (named exception of the boundaries steering). Confirm with `git check-ignore` that they are not ignored.
    - Add their paths, bytes and SHA-256 to `web/src/reader/__tests__/bundle-manifest.json` under a `premade` key.
    - After the commit, check each committed blob's SHA-256 (`git cat-file blob HEAD:<path>`) against the source file.
    - Finish per Rule F (`web:`).
    - _Requirements: 20.7, 25.1_
  - [x] 3.2 Write the manifest tests
    - `web/src/reader/__tests__/webCopy.test.ts` (`npm test`): the committed entries of `bundle-manifest.json` (`reader.onnx`, `contract.json`, the `premade` files) exist under `web/public/` with the recorded bytes and SHA-256; `contract.json` SHA-256 equals `4f4bf9a61127fcaa4865c851366e0099df94793db4c5e9063e968c99e12635a5`; no file named `embedder.onnx` exists under `web/public/`.
    - `web/src/reader/__tests__/premade.fixtures.test.ts` (`npm run test:fixtures`): each `web/public/premade/<id>/` file is byte-identical to `/training/export/demo-fixtures/synthetic/<id>/` (root from `TILEMARK_DEMO_FIXTURES`, default as in `fixtures.ts`); the `fixtures/` entries of the manifest match the files copied by `npm run copy-bundle`. Missing folders fail with the path (`requireDir`).
    - Finish per Rule F (`web:`).
    - _Requirements: 1.3, 1.10, 25.1_

- [x] 4. Add the missing reader parts in `web/src/reader/`
  - [x] 4.1 Read the optional `embedding` block in `parseContract`
    - `web/src/reader/contract.ts`: `ReaderContract` gains `embedding: { pxPerMm: number; printDpi: number; tileMm: number } | null`, read from `embedding.px_per_mm`, `embedding.print_dpi` and `embedding.tile_mm` when `embedding` exists (null for `20261126-ba0ab4d`); errors name the field like the existing checks. When present, `pxPerMm × tileMm` must equal TILE_PX (7.68 × 50 = 384), else an error naming `embedding.px_per_mm`.
    - No other change to `parseContract`; `bundle.test.ts` keeps passing unchanged.
    - Finish per Rule F (`web:`).
    - _Requirements: 1.6, 1.7_
  - [x] 4.2 Write unit tests for the `embedding` block
    - `web/src/reader/__tests__/contract.embedding.test.ts`: the 20261129 `contract.json` gives 7.68, 195.072 and 50; the 20261126 `contract.json` gives `null`; a missing `print_dpi` and a `px_per_mm` of 7 throw naming the field.
    - _Requirements: 1.6, 1.7_
  - [x] 4.3 Implement `web/src/reader/labelImage.ts`
    - `wholeTilePixels(layout, pxPerMm)`: for each `LABEL_LAYOUT.wholeTiles` entry, the label-pixel origin (round(x × pxPerMm), round(y × pxPerMm)); for the Label_Layout (169, 169) and (169, 553).
    - `wholeTileOrigins(artwork: { x, y, w, h }, tilePx)`: the floor(w / T) × floor(h / T) origins of the squares fully inside an artwork rectangle, row by row.
    - `cropTile(label: RgbaFrame, x, y, size)`: a `size × size` RgbaFrame; throws when the square leaves the label.
    - `readWholeTiles(label, { contract, runReader, layout?, now? })`: requires `contract.embedding`; per Whole_Tile: `cropTile` at TILE_PX, `imageToInput`, one `runReader` call timed with `now` (default `globalThis.performance.now`), `logitsToBits`, `decodeMessage`; then `meanOf` over the tiles, `logitsToBits`, `decodeMessage`. Returns `{ tiles: [{ row, col, x, y, logits, bits, result, ms }], logits, bits, result }`.
    - Pure: imports only reader files and `../codec/message`; add `labelImage.ts` to the expected-file list of `reader.isolation.test.ts`.
    - Finish per Rule F (`web:`).
    - _Requirements: 13.5, 13.10, 13.12, 16.1, 16.2, 16.3, 16.4, 25.2, 25.3_
  - [x] 4.4 Write property test for reader input mapping
    - **Property 10: reader input index mapping** (on master's `imageToInput`)
    - `web/src/reader/__tests__/input.properties.test.ts`, fast-check, `numRuns` ≥ 100, tag `Feature: create-label, Property 10: reader input index mapping`.
    - **Validates: Requirements 13.2, 13.3**
  - [x] 4.5 Write property test for Whole_Tile selection
    - **Property 15: Whole_Tile selection count and containment**
    - `web/src/reader/__tests__/labelImage.properties.test.ts`; w, h in [1, 6000]; plus `wholeTilePixels(LABEL_LAYOUT, 7.68)` → (169, 169), (169, 553).
    - **Validates: Requirements 16.3, 16.4**
  - [x] 4.6 Write property test for averaging order
    - **Property 11: averaging two tiles is order-independent** (on master's `meanOf`)
    - `web/src/reader/__tests__/mean.properties.test.ts`; pairs of float32 arrays of length 64 including values near 0.
    - **Validates: Requirements 13.6**
  - [x] 4.7 Write property test for averaging repetition
    - **Property 12: averaging is idempotent under repetition** (on `meanOf`)
    - Same file as 4.6; k from 1 to 8; equal logits and equal bits.
    - **Validates: Requirements 13.5, 13.7**
  - [x] 4.8 Add Run_Stats to the loader
    - `web/src/reader/runStats.ts` (pure): `isMultiThreaded(provider, numThreads, crossOriginIsolated)` returns true only for `wasm`, `numThreads > 1` and `crossOriginIsolated === true`; `defaultNumThreads(crossOriginIsolated, hardwareConcurrency)` returns `min(4, hardwareConcurrency)` when isolated, else 1.
    - `web/src/reader/browser.ts`: `LoadOptions.numThreads?`; before the first session, set `ort.env.wasm.numThreads` to it or to `defaultNumThreads(globalThis.crossOriginIsolated === true, navigator.hardwareConcurrency ?? 1)`. The returned source gains `numThreads`, `multiThreaded` (from `isMultiThreaded` with the chosen provider) and `runReader` (the `RunReader` of the chosen session). Keep the `wasmPaths` line exactly as `reader.isolation.test.ts` expects; `readerSource.ts` and the race keep working unchanged.
    - Finish per Rule F (`web:`).
    - _Requirements: 13.12, 13.13, 13.14, 24.4_
  - [x] 4.9 Write unit tests for Run_Stats
    - `web/src/reader/__tests__/runStats.test.ts`: `isMultiThreaded` false for `webgpu`, for 1 thread and when not isolated (also with 4 threads); `defaultNumThreads(false, 8) = 1`, `(true, 8) = 4`, `(true, 2) = 2`; `readWholeTiles` with a fake `runReader` and fake clock gives each tile's `ms`.
    - _Requirements: 13.12, 13.13, 13.14, 24.4_

- [x] 5. Write the Pre_Made_Label_Test (stop and report on failure)
  - `web/src/reader/__tests__/premade.test.ts` (`npm test`, R10; test timeout 60 s): for 1001, 1002, 1003 read `web/public/premade/<id>/label.png` (pngjs) and `label.json`; take each Whole_Tile from `whole_tiles` at (round(x mm × PX_PER_MM), round(y mm × PX_PER_MM)) with PX_PER_MM from the 20261129 Contract; read each tile separately with `readWholeTiles` and master's `createOnnxRunReader` on the Node build of `onnxruntime-web` (`wasm`, as `ortNode.ts` does but on the committed `reader.onnx`, so no fixture folder is needed); require each tile to decode to the folder's Product_ID; require `bundle_id` to equal the Bundle_ID or `reader_from.bundle_id`; check the `whole_tiles` positions equal `LABEL_LAYOUT.wholeTiles`.
  - On failure the message names the label, the tile, the decoded result and the `bundle_id`.
  - IF the test fails: stop work on the Pre_Made_Labels, report the label, the decoded result and the `bundle_id` to the user, do not ship that label, add no workaround.
  - Finish per Rule F (`web:`).
  - _Requirements: 25.2, 25.3, 25.4, 25.5, 25.6_

- [x] 6. Add the Reader benchmark to the measure page
  - [x] 6.1 Add `web/src/ui/siteRoot.ts`, the site-root meta tag and the two-host URL test
    - Pure core: `siteRootFrom(metaContent, baseUri)` returns `new URL(metaContent, baseUri)`; `modelUrl(bundleId, root)` returns `new URL('models/' + bundleId + '/', root).href`; `premadeUrl(id, file, root)` returns `new URL('premade/' + id + '/' + file, root).href`. DOM wrapper: `siteRoot()` reads `<meta name="tilemark-site-root">` and `document.baseURI`; `root` defaults to `siteRoot()`. All same-origin; no root-absolute path (Decision 21).
    - Add `<meta name="tilemark-site-root" content="../">` to `web/measure/index.html`.
    - `web/src/ui/__tests__/siteRoot.test.ts` (`npm test`, not optional, Decision 21): with base URI `https://tiennguyentony.github.io/ShadowCode/measure/` the root is `https://tiennguyentony.github.io/ShadowCode/` and `modelUrl('20261129-0c5d0ac')` is `…/ShadowCode/models/20261129-0c5d0ac/`; with `https://example.vercel.app/measure/` they are `https://example.vercel.app/` and `/models/20261129-0c5d0ac/`; the same for `premadeUrl` and for `http://localhost:4173/measure/`. Also: `web/vite.config.ts` keeps `base: './'`, and `readerSource.ts`'s `new URL('../models/…', location.href)` resolves under both bases from `race/` (the same rule then serves `scan/`).
    - Finish per Rule F (`web:`).
    - _Requirements: 13.1, 21.1, 24.12_
  - [x] 6.2 Implement the benchmark statistics function
    - `web/src/ui/benchStats.ts`: `benchStats(ms: number[])` returns `{ runs, each, median, mean, min, max }`. Pure, no DOM; throws on an empty list.
    - Finish per Rule F (`web:`).
    - _Requirements: 24.5; Decision 16_
  - [x] 6.3 Write unit tests for `benchStats`
    - `web/src/ui/__tests__/benchStats.test.ts`: odd and even counts, median and mean on known lists, empty list rejected.
    - _Requirements: 24.5_
  - [x] 6.4 Add the "Reader benchmark" section
    - Read `web/measure/index.html` and `web/src/ui/measure.ts` first; leave the camera and ruler parts unchanged. Add a section with the buttons "Run 20 × (webgpu, else wasm)" and "Run 20 × (wasm)". Logic in a new `web/src/ui/readerBench.ts`, imported by `measure.ts`; it works with the camera denied or missing.
    - Load the reader with `loadTileReader(modelUrl('20261129-0c5d0ac'), { bundleId, executionProviders })` (master's loader, numThreads from task 4.8). Decode `premade/1001/label.png` to RGBA (canvas, `colorSpaceConversion: 'none'`), crop Whole_Tile (row 0, column 0) with `cropTile` and `wholeTilePixels`, and run `imageToInput` once (R9).
    - Run `source.runReader` 20 times on that input after session creation. Show the session-create ms, each run's ms, median and mean (`benchStats`), the provider, `numThreads`, `crossOriginIsolated`, `multiThreaded`, and whether the decoded Product_ID is 1001.
    - Phone-readable: large monospace text, one value per line, no horizontal scroll.
    - Works on both hosts (Decision 21): all URLs through `modelUrl` and `premadeUrl`; on GitHub Pages (no COOP/COEP) it shows `crossOriginIsolated false`, `numThreads 1`, `multiThreaded false`, and still runs.
    - Finish per Rule F (`web:`).
    - _Requirements: 13.4, 13.12, 13.13, 13.14, 21.1, 24.4, 24.5, 24.12; Decision 16_

- [x] 7. Checkpoint: Delivery_Group 1
  - In `/web`: `npm test` (including `siteRoot.test.ts` under both bases), `npm run test:fixtures` and `npm run build` pass; the Message_Codec, scanner and race tests still pass; `deploy-web.yml` is unchanged; `vite preview` shows the benchmark on `/measure/` without console errors when the user checks it. Once Tony merges to master and `deploy-web.yml` runs, the GitHub Pages site `https://tiennguyentony.github.io/ShadowCode/measure/` should show the benchmark too (single-threaded); the user checks it.
  - Ensure all tests pass, ask the user if questions arise. Stop for the user.
  - Finish per Rule F (`web:`).
  - _Requirements: 23.7, 23.9_

### Delivery_Group 2: Vercel hosting next to GitHub Pages (R1 approved; Decision 21)

- [x] 8. Host the Web_App on Vercel, keeping GitHub Pages
  - [x] 8.1 Add `vercel.json` at the repository root
    - `framework: null`, `installCommand: "npm ci --prefix web"`, `buildCommand: "npm run build --prefix web"`, `outputDirectory: "web/dist"`, `trailingSlash: true` (R3, R5).
    - `headers`: on `/(.*)` `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: require-corp` (R4); on `/models/(.*)` and `/assets/(.*)` `Cache-Control: public, max-age=31536000, immutable` (bundle folders are never overwritten; asset names are hashed). No rewrites or redirects.
    - Finish per Rule F (`web:`).
    - _Requirements: 24.1, 24.2, 24.9, 24.10_
  - [x] 8.2 Add the CI workflow next to the GitHub Pages workflow
    - Leave `.github/workflows/deploy-web.yml` unchanged (Decision 21). Add `.github/workflows/ci-web.yml`: on `push` and `pull_request`, `actions/checkout` (no `lfs: true`), `actions/setup-node` Node 22 with the npm cache, then in `web/`: `npm ci`, `npm test`, `npm run build`. `permissions: contents: read`; no Pages permissions, no deploy step.
    - Finish per Rule F (`web:`).
    - _Requirements: 24.6_
  - [x] 8.3 Write the hosting test
    - `web/src/__tests__/hosting.test.ts`: `../vercel.json` sets COOP `same-origin` and COEP `require-corp` on `/(.*)`, `trailingSlash: true`, `outputDirectory` `web/dist`, the immutable cache header on `/models/(.*)`; `ci-web.yml` exists, runs `npm test` and `npm run build` on `push` and `pull_request`, and uses neither `deploy-pages` nor `upload-pages-artifact`. While `deploy-web.yml` exists the test does not require its absence (task 31 changes that).
    - Two-host check (Decision 21): `web/vite.config.ts` has `base: './'`; no file under `web/src` (tests excluded) and no HTML entry contains a string literal (single quote, double quote or backtick) that starts with a root-absolute site path: `/models/`, `/premade/`, `/samples/`, `/assets/`, `/race/`, `/scan/`, `/create/` or `/measure/`.
    - Static check: `web/index.html`, `web/measure/index.html`, `web/race/index.html` (and `web/scan/index.html` and `web/create/index.html` once they exist) load no `http://` or `https://` URL in `src`, `href` of `<link>`, or `import`; the modules they import contain no `fetch` of an absolute URL except through `serverUrl()`. The test lists the files it checked.
    - Finish per Rule F (`web:`).
    - _Requirements: 24.2, 24.6, 24.7, 24.12_
  - [x] 8.4 Write the README hosting section
    - In `README.md`: two live sites while both run: the Vercel production URL `<SITE_ORIGIN>` (placeholder until the user reports it, cross-origin isolated) and the GitHub Pages site `https://tiennguyentony.github.io/ShadowCode/` (no COOP/COEP, single-threaded WASM, Create_Screen without Server_URL offers the Pre_Made_Labels); the same build serves both. The steps the user runs: import the GitHub repository in Vercel (no Root Directory change; `vercel.json` is at the root), leave Git LFS support off, set `VITE_LABEL_SERVER_URL` for Production once the Label_Server URL is known. GitHub Pages stays on until the user confirms the Vercel site works on their phone; switching it off is task 31. Kiro runs none of these. Why the COOP and COEP headers exist (multi-threaded WASM), and that preview deployments are not in `ALLOWED_ORIGINS` (R14).
    - Finish per Rule F (`docs:`).
    - _Requirements: 22.1, 22.6, 24.8, 24.12_

- [x] 9. Checkpoint: Delivery_Group 2
  - `npm test` and `npm run build` pass in `/web`; `deploy-web.yml` is unchanged.
  - Ask the user to create the Vercel project from the repository, report the production URL (the Site_Origin), and open `<SITE_ORIGIN>/measure/` on a phone and a laptop to report the benchmark lines (provider, `numThreads`, `crossOriginIsolated`, `multiThreaded`, median ms). When the user reports the URL, replace `<SITE_ORIGIN>` in `README.md` (`docs:` commit). Record the reported benchmark numbers with their date in `design.md` under "Hosting on Vercel" (`docs:` commit). Ask the user to say when the Vercel site works on their phone; only then may task 31 run, and only when the user asks for it.
  - Ensure all tests pass, ask the user if questions arise. Stop for the user.
  - Finish per Rule F (`web:`).
  - _Requirements: 23.9, 24.3, 24.5_

### Delivery_Group 3: Label_Server with Samples

- [x] 10. Set up `/server`, the Server_Model_Copy and the Sample_Folder
  - [x] 10.1 Copy the Server_Model_Copy through Git LFS
    - Before copying or staging: add `server/models/** -text` and `training/export/** -text` to the root `.gitattributes` (Decision 18); add `!server/models/**/*.onnx` to the root `.gitignore` (no other pattern changes).
    - Copy every file of `/training/export/20261129-0c5d0ac/` unchanged to `server/models/20261129-0c5d0ac/`. Check with `git check-attr filter server/models/20261129-0c5d0ac/embedder.onnx` that it routes to LFS, and that `git lfs ls-files` lists it after `git add`.
    - Write `server/tests/bundle_manifest.json` (relative path, bytes, SHA-256 of every file, from the Model_Bundle).
    - After the commit, for every committed file except `embedder.onnx`, check that the SHA-256 of `git cat-file blob HEAD:<path>` equals the bundle file; for `embedder.onnx` check the working-tree file and that the blob is an LFS pointer.
    - Finish per Rule F (`server:`).
    - _Requirements: 1.1, 1.8; Decision 18_
  - [x] 10.2 Copy the Samples
    - Copy `embedder_fixtures/whole_label/artwork.png` to `server/samples/sample-1.png`; copy `samples/sample_01.png` … `sample_05.png` and `samples/manifest.json` unchanged to `server/samples/` with their names. Add `server/samples/** -text` to `.gitattributes` before staging (`manifest.json` has CRLF line ends).
    - Add these six PNG files and `manifest.json` (bytes, SHA-256, bundle source path) to `server/tests/bundle_manifest.json` under a `samples` key; check the committed blobs' SHA-256 as in 10.1.
    - Finish per Rule F (`server:`).
    - _Requirements: 5.1; Decision 7_
  - [x] 10.3 Implement `config.py`, `contract.py` and `model_check.py` in `server/app/`
    - Add `server/requirements.txt` (onnxruntime 1.32.0, numpy 2.5.x, Pillow 13.0.0, starlette 1.10.0, uvicorn 0.55.0, python-multipart 0.0.34; re-check that each version exists on PyPI and its licence), `server/requirements-dev.txt` (pytest, httpx), `server/pytest.ini`, `server/app/__init__.py`.
    - `config.py`: named limits from `design.md` (`MAX_UPLOAD_BYTES`, `MAX_IMAGE_SIDE`, `MIN_IMAGE_SIDE`, `MAX_BODY_BYTES`, `UPLOAD_DECODE_SLOTS = 1`, `UPLOAD_SUPPORT = False`), `SAMPLE_ID_RE = r"^[a-z0-9_-]{1,64}$"`, env `ALLOWED_ORIGINS` (comma-separated, entries trimmed, empty entries dropped, each an origin without path or trailing slash, e.g. `https://tiennguyentony.github.io,https://<project>.vercel.app`; unset gives an empty list and a log warning), `TILEMARK_BUNDLE_DIR`, `SAMPLES_DIR`.
    - `contract.py`: `load_contract` reads MESSAGE_BITS, TILE_PX, PX_PER_MM, PRINT_DPI, model names, tolerances; raises `ContractError` naming the value when MESSAGE_BITS ≠ 64 or TILE_PX ≠ 384.
    - `model_check.py`: stdlib only; runnable as `python -m app.model_check <bundle_dir>`; detects the Git LFS pointer (`version https://git-lfs.github.com/spec/v1`) with the message to run `git lfs install` and `git lfs pull`; compares bytes and SHA-256 with `models.embedder.*`; errors name the file, expected and found values; exit code 1 on failure.
    - Finish per Rule F (`server:`).
    - _Requirements: 1.4, 1.5, 1.6, 1.7, 9.4, 11.1, 11.4, 12.2, 23.3_
  - [x] 10.4 Write the copy byte-identity tests
    - `server/tests/test_copies.py`: every manifest file in `server/models/20261129-0c5d0ac/` and `server/samples/` exists with the recorded bytes and SHA-256; when the bundle folder exists (`TILEMARK_BUNDLE_SRC`, default `../training/export/20261129-0c5d0ac`), each copy equals the bundle file byte for byte. Missing files fail with the path.
    - Finish per Rule F (`server:`).
    - _Requirements: 1.1, 5.1; Decision 7_
  - [x] 10.5 Write unit tests for `model_check` and `contract`
    - `server/tests/test_model_check.py`: correct file passes; a 1-byte-changed temp copy fails naming expected and found SHA-256; a wrong size fails; an LFS pointer file fails with the `git lfs pull` message; a contract with MESSAGE_BITS 63 or TILE_PX 256 raises naming the value.
    - _Requirements: 1.4, 1.5, 1.7, 12.2_

- [x] 11. Implement the pure square pipeline
  - [x] 11.1 Implement `server/app/pipeline.py`
    - `square_grid`, `cut_squares` (edge padding by clamping to the last column and row), `paste_squares`, `to_input` (value / 255, RGB, NCHW, float32), `to_u8` (`floor(clip(v, 0, 1) × 255 + 0.5)`), `mark_artwork(art, bits, run, tile)` with an injected run function and one run per square.
    - Pure NumPy, no ORT import.
    - Finish per Rule F (`server:`).
    - _Requirements: 2.7, 6.1, 6.3, 6.4, 6.5, 6.6, 6.7_
  - [x] 11.2 Write seeded property test for the square grid
    - **Property 3: square grid count and one run per square**
    - `server/tests/test_prop_grid.py`: `numpy.random.default_rng(<fixed seed>)`, ≥ 100 parametrised (w, h) in [1, 6000], counted fake run; plus 538 × 806 → 6 runs. Print seed and case index on failure.
    - **Validates: Requirements 6.1, 6.2**
  - [x] 11.3 Write seeded property test for edge padding
    - **Property 4: edge padding clamps to the border pixel**
    - `server/tests/test_prop_padding.py`, fixed seed, ≥ 100 small random u8 artworks (sizes 1 to 1000).
    - **Validates: Requirements 6.4**
  - [x] 11.4 Write seeded property test for cut and paste
    - **Property 5: cut then paste reproduces the artwork**
    - `server/tests/test_prop_cut_paste.py`, fixed seed, ≥ 100 cases, identity run function.
    - **Validates: Requirements 6.3, 6.5**
  - [x] 11.5 Write seeded property test for 8-bit conversion
    - **Property 6: 8-bit to input and back is the identity**
    - `server/tests/test_prop_u8.py`, fixed seed, ≥ 100 random u8 squares; check NCHW index mapping.
    - **Validates: Requirements 6.7**

- [x] 12. Implement the layout, PNG writer, Embedder session and Sample loader
  - [x] 12.1 Implement `server/app/layout.py`
    - `load_layout(label_json, px_per_mm)` derives the Label_Layout (876 × 1144, origin (169, 169), 538 × 806, marker boxes at round(centre × PX_PER_MM) − 54, Whole_Tiles).
    - `load_surround(label_png, layout)` loads the Whole_Label_Fixture's `label.png` from the Server_Model_Copy, checks 876 × 1144 RGB, every pixel outside the artwork rectangle and the 4 marker squares is (255, 255, 255), each marker square holds only 0 and 255; raises on failure.
    - `compose_label(surround, marked_art, layout)` copies the surround and overwrites rows 169 to 974, columns 169 to 706.
    - Finish per Rule F (`server:`).
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5, 7.6_
  - [x] 12.2 Write seeded property test for the surround
    - **Property 7: the label surround is preserved outside the artwork**
    - `server/tests/test_prop_surround.py`, fixed seed, ≥ 100 random marked artworks of 538 × 806.
    - **Validates: Requirements 7.6**
  - [x] 12.3 Implement `server/app/png.py`
    - `encode_label_png(label, bundle_id, print_dpi)`: 8-bit RGB PNG with `dpi=(PRINT_DPI, PRINT_DPI)` and a `tEXt` chunk `tilemark-bundle-id`.
    - Finish per Rule F (`server:`).
    - _Requirements: 7.7_
  - [x] 12.4 Write unit test for the PNG chunks
    - `server/tests/test_png.py`: colour type 2, bit depth 8, pHYs 7680 × 7680 unit 1, `tEXt` holds the Bundle_ID.
    - _Requirements: 7.7_
  - [x] 12.5 Implement `server/app/embedder.py`
    - ORT CPU session (`intra_op_num_threads = 2`, `inter_op_num_threads = 1`), input and output names from the Contract, a run counter, one `asyncio.Lock` per process around the marking of one label, runs in a worker thread (`anyio.to_thread.run_sync`).
    - Finish per Rule F (`server:`).
    - _Requirements: 6.8, 9.5_
  - [x] 12.6 Implement `server/app/samples.py`
    - At start-up list the `.png` files in the Sample_Folder; ignore every non-PNG file (`manifest.json` included); keep PNGs of exactly 538 × 806 as RGB arrays keyed by the file name without extension; log name and size of any PNG of another size and leave it out; Samples never pass through the Artwork_Fit.
    - Finish per Rule F (`server:`).
    - _Requirements: 4.6, 4.7, 5.2, 5.3; Decision 7_
  - [x] 12.7 Write the Sample listing test
    - `server/tests/test_samples.py`: the list is exactly `sample-1`, `sample_01` … `sample_05`; `manifest.json` is not a Sample; a temp folder with an extra 538 × 806 PNG adds its Sample_ID without code change; a PNG of another size is left out and logged.
    - Finish per Rule F (`server:`).
    - _Requirements: 4.7, 5.2, 5.3, 5.6, 5.7; Decision 7_

- [x] 13. Implement the request reader and the app
  - [x] 13.1 Implement `server/app/request.py`
    - Capped body read (413 when `Content-Length` or the streamed count passes `MAX_BODY_BYTES`), in-memory `python_multipart` parsing, `parse_bits` (`^[01]{64}$` → float32 [1, 64]), the validation order of `design.md`, `SAMPLE_ID_RE` checked before any lookup, Samples looked up only in the in-memory dictionary, 404 naming an unknown Sample_ID, 400 "uploads are not supported" while `UPLOAD_SUPPORT` is False. Errors are `ApiError(status, message, field)`.
    - Finish per Rule F (`server:`).
    - _Requirements: 2.1, 2.3, 2.4, 2.5, 2.6, 2.7, 2.9, 9.1, 9.2; Decision 7_
  - [x] 13.2 Write seeded property test for `parse_bits`
    - **Property 1: bits string round-trips to the Embedder input**
    - `server/tests/test_prop_bits.py`, fixed seed, ≥ 100 valid and ≥ 100 invalid strings.
    - **Validates: Requirements 2.3, 2.7**
  - [x] 13.3 Write seeded property test for the Sample_ID gate
    - **Property 2: Sample_ID syntax gate**
    - `server/tests/test_prop_sample_id.py`, fixed seed, ≥ 100 strings including `..`, `/`, `\`, upper case, unicode, length 65; a file-system spy (patched `open` and `Path.open`) fails the test if called.
    - **Validates: Requirements 2.6; Decision 7**
  - [x] 13.4 Implement `server/app/main.py`
    - Starlette app; the lifespan runs `check_embedder`, `load_contract`, layout and surround load, Sample load and session load before serving (the process exits on any failure).
    - `GET /health` → `{"status": "ok", "bundle_id", "samples", "uploads": false}`.
    - `POST /label` → 200 `image/png` with `X-Tilemark-Bundle-Id` and `Cache-Control: no-store`; JSON errors; catch-all 500 `{"error": "internal error"}`.
    - `CORSMiddleware` as in `design.md` (GET and POST, `expose_headers=['X-Tilemark-Bundle-Id']`, no credentials).
    - One JSON log line per Label_Request with status, ms, source kind and upload byte count only.
    - Finish per Rule F (`server:`).
    - _Requirements: 1.4, 1.5, 2.2, 2.8, 9.3, 10.1, 10.2, 10.3, 11.1, 11.2, 11.3_
  - [x] 13.5 Write endpoint unit tests
    - `server/tests/test_endpoints.py` with Starlette `TestClient`: health shape and Sample list; `sample-1` and `sample_03` return an 876 × 1144 PNG; each 400/404 branch names its field; a body over `MAX_BODY_BYTES` gives 413; an `artwork` part gives 400 "uploads are not supported"; with `ALLOWED_ORIGINS` holding two origins (GitHub_Pages_Origin and a Vercel origin), the CORS header equals the request's Origin for each and is absent for another Origin (for example a Vercel preview origin); a forced internal error gives JSON 500 with CORS headers; the log line holds only the four fields.
    - _Requirements: 2.2, 2.3, 2.4, 2.5, 2.6, 2.8, 2.9, 9.3, 10.1, 10.3, 11.2, 11.3, 11.4_
  - [x] 13.6 Write seeded robustness test for responses
    - `server/tests/test_prop_responses.py`, fixed seed, ≥ 100 generated multipart field combinations; every response is 200 PNG or 4xx/5xx with a JSON body.
    - _Requirements: 2.8_

- [x] 14. Write the Server_Fixture_Tests
  - `server/tests/test_fixtures.py`, reading from `server/models/20261129-0c5d0ac/` or from `TILEMARK_BUNDLE_DIR` when set; tolerance values from the Contract and each fixture's JSON.
  - Tile_Fixtures 01 to 03: `to_input`, the Embedder with the `bits` of `NN.json`, `to_u8`; pass when within Embedder_Tolerance of `NN_marked.png`.
  - Whole_Label_Fixture: `POST /label` with `artwork.png` as a Sample and the `bits` of `fixture.json`; inside the artwork within Embedder_Tolerance of `label.png`; every pixel outside equal to `label.png`; Embedder run count equals `embedder_runs` (6).
  - A missing fixture file fails naming the file.
  - Finish per Rule F (`server:`).
  - _Requirements: 6.2, 8.1, 8.2, 8.3, 8.4, 8.5, 8.6, 8.7_

- [x] 15. Add the container files and the server README sections
  - [x] 15.1 Write the Dockerfile and ignore files
    - `server/Dockerfile` as outlined in `design.md` (Python 3.12 slim, `python -m app.model_check models/20261129-0c5d0ac` right after copying the models, non-root user, `uvicorn … --workers 1 --no-access-log`); `server/.dockerignore` and `server/.gcloudignore` (`tests/`, `.venv/`, `__pycache__/`, `.pytest_cache/`). No secrets; the only env var is `ALLOWED_ORIGINS`.
    - Kiro may run `docker build` locally if Docker is installed; it never pushes or deploys.
    - Finish per Rule F (`server:`).
    - _Requirements: 9.4, 12.1, 12.2_
  - [x] 15.2 Write the README server sections and Deploy_Commands
    - In `README.md`: local server install, test and run commands with `ALLOWED_ORIGINS` and `TILEMARK_BUNDLE_DIR`; the model file section (Git LFS, `git lfs install`, `git lfs pull`, byte-identical copy checked by size and SHA-256 at start); the Deploy_Commands of `design.md` for PowerShell and bash, tests first and stop on failure, `--min-instances 0 --max-instances 2 --memory 2Gi --cpu 2 --cpu-boost --concurrency 4 --timeout 120 --allow-unauthenticated`, and `--set-env-vars "^;^ALLOWED_ORIGINS=https://tiennguyentony.github.io,<SITE_ORIGIN>"` while GitHub Pages is live (Decision 21; `^;^` makes gcloud split env vars on `;`, so the comma stays inside the value), with `<SITE_ORIGIN>` the Vercel production URL reported at task 9 or the placeholder; the single-origin form `ALLOWED_ORIGINS=<SITE_ORIGIN>` after task 31; the user runs them with their own credentials; CORS limits only browsers and the server is public to other clients; Cloud Run's platform request log still records requests; the Docker alternative.
    - State "Label_Server URL: known after the first deploy", and that the user then sets `VITE_LABEL_SERVER_URL` in the Vercel project and redeploys.
    - Finish per Rule F (`docs:`).
    - _Requirements: 11.4, 11.5, 12.3, 12.4, 12.5, 12.6, 12.7, 12.8, 12.9, 22.1, 22.3, 22.4, 22.5; Decisions 2, 21_

- [x] 16. Checkpoint: Delivery_Group 3
  - `npm test` and `npm run build` pass in `/web`; `python -m pytest -q` passes in `/server`; the site still works.
  - Tell the user the Label_Server is ready to deploy with the README's Deploy_Commands, and ask them to measure the Cold_Start_Time and, if possible, one warm `POST /label`. Do not wait for the answer (Decision 9); task 29 applies the values when the user reports them.
  - Ensure all tests pass, ask the user if questions arise. Stop for the user.
  - Finish per Rule F (`server:`).
  - _Requirements: 23.9_

### Delivery_Group 4: Create_Screen, Self_Check, Result_View, Fragment and fallback

- [x] 17. Add the create configuration and the Product_ID and Product_Name logic
  - [x] 17.1 Implement `web/src/ui/create/config.ts`
    - `SELF_CHECK_THRESHOLD = 2` with `parseSelfCheckThreshold` (integer in [1, number of Whole_Tiles]); `MAX_CREATE_ATTEMPTS = 3`; `WAKE_TIMEOUT_MS = 30_000 // unmeasured`; `WAKING_UP_AFTER_MS = 2_000`; `LABEL_TIME_MS = 20_000 // unmeasured`; `LABEL_REQUEST_TIMEOUT_MS = WAKE_TIMEOUT_MS + LABEL_TIME_MS`; `MAX_PRODUCT_NAME_LENGTH = 60`; `PRE_MADE_IDS = [1001, 1002, 1003]`; `BUNDLE_ID = '20261129-0c5d0ac'`; `SCANNER_PATH = 'scan/'` (the Scan_Page) with a comment that the route must keep the Fragment (Decisions 5, 22); `serverUrl()` reads `import.meta.env.VITE_LABEL_SERVER_URL`, accepts `https://` or `http://localhost:<port>`, returns null otherwise.
    - Add `web/.env.example` with `VITE_LABEL_SERVER_URL=` empty; no Label_Server URL in source code.
    - Finish per Rule F (`web:`).
    - _Requirements: 16.5, 17.7, 20.9, 20.11, 21.3; Decisions 1, 3, 4, 5, 9, 22_
  - [x] 17.2 Implement `productId.ts` and `productName.ts` in `web/src/ui/create/`
    - `pickProductId(nextU32)` draws until the value is not 0, 1001, 1002 or 1003 and returns it unchanged; bits come only from `encodeMessage`.
    - `validateProductName(raw)` trims, counts code points, accepts 1 to 60, rejects names that are not well-formed UTF-16; returns the trimmed name or an error stating the accepted length.
    - Finish per Rule F (`web:`).
    - _Requirements: 14.1, 14.2, 14.3, 14.4, 14.5, 15.3, 15.4_
  - [x] 17.3 Write property test for Product_ID choice
    - **Property 13: Product_ID is always allowed and otherwise unchanged**
    - `web/src/ui/create/__tests__/productId.properties.test.ts`, fast-check, ≥ 100 runs, sequences that start with forbidden values.
    - **Validates: Requirements 14.2, 14.3, 14.4**
  - [x] 17.4 Write property test for the codec round-trip of chosen IDs
    - **Property 14: chosen Product_ID round-trips through the codec**
    - `web/src/ui/create/__tests__/productIdCodec.properties.test.ts`.
    - **Validates: Requirements 14.6**
  - [x] 17.5 Write unit tests for Product_Name validation
    - `web/src/ui/create/__tests__/productName.test.ts`: white-space only, 60 and 61 code points, emoji counted as one, lone surrogate rejected, trimming.
    - _Requirements: 15.3, 15.4_

- [x] 18. Implement the Fragment_Codec, the session catalog and the Scan_Page
  - [x] 18.1 Implement `web/src/fragment.ts`
    - `formatFragment(id, name)` and `parseFragment(hash)` as in `design.md` (Fragment_Codec); no imports (R13).
    - Finish per Rule F (`web:`).
    - _Requirements: 18.1, 18.2, 18.3, 18.4, 18.5, 18.6_
  - [x] 18.2 Write property test for the Fragment round-trip
    - **Property 17: Fragment round-trips**
    - `web/src/__tests__/fragment.properties.test.ts`; names with unicode, `&`, `=`, `#`, `%`, `+`, spaces; ids over [1, 2³² − 1].
    - **Validates: Requirements 18.2**
  - [x] 18.3 Write property test for parser totality
    - **Property 18: the Fragment parser is total**
    - Same file as 18.2; arbitrary strings and malformed percent escapes.
    - **Validates: Requirements 18.5**
  - [x] 18.4 Write edge-case unit tests for the Fragment_Codec
    - `web/src/__tests__/fragment.test.ts`: missing id, `id=0`, `id=01`, `id=+1`, `id= 1`, `id=4294967296`, duplicate keys, empty or missing name, bad escape, 61-code-point name all return null.
    - _Requirements: 18.3, 18.4_
  - [x] 18.5 Implement `web/src/sessionProducts.ts`
    - `sessionProducts(hash, base = { products: PRODUCTS, configuration: SCANNER_CONFIGURATION })` returns `{ configuration, nameOf, fragmentProduct }`: `configuration.productCatalog` is the base catalog plus the parsed Fragment's Product_ID, never 0; `confirmationCount` is the base's; `nameOf(id)` gives `productName(id)` for a base ID (`config.ts` names win; kept from the former R7) and the Fragment name for the Fragment ID; `fragmentProduct` is the parsed `{ id, name }` or null. Frozen; no storage APIs; imports only `./config` and `./fragment`.
    - No change to `web/src/config.ts` or `web/src/scanner/scanner.ts`. Used only by the Scan_Page (task 18.9), not by the race page (Decision 22).
    - Finish per Rule F (`web:`).
    - _Requirements: 19.1, 19.2, 19.3, 19.4, 19.5, 19.6_
  - [x] 18.6 Write property test for the session catalog
    - **Property 19: the Fragment only adds to the scanner catalog and never adds the Reserved_ID**
    - `web/src/__tests__/sessionProducts.properties.test.ts`; base catalogs that include 0; hashes valid and invalid; also `createScanner(configuration)` confirms a Fragment ID only on the second consecutive Decode_Result.
    - **Validates: Requirements 19.1, 19.2, 19.3, 19.4, 19.5**
  - [x] 18.7 Confirm size with the user before starting if not small (Decision 22)
    - The estimate in `design.md` ("Scan page size") is **small**: 3 new source files (`web/scan/index.html` about 35 lines, `web/src/ui/scan.ts` about 130 lines, `web/src/ui/scanStatus.ts` about 35 lines), 1 new test file (about 90 lines), 1 changed line in `web/vite.config.ts`, no race file changed.
    - Before writing code, re-read `web/src/ui/race.ts`, `web/src/race/readerSource.ts` and `web/src/race/tileReader.ts` and check the estimate still holds: `scan.ts` needs only `TILE_READER_SOURCE`, the `RgbaFrame`/`TileReadout` types, `createScanner`, `sessionProducts`, and its own copy of the camera and frame code. IF the work needs any change to a race file, or the new code is clearly larger than the estimate (for example more than about 300 lines of non-test code), THEN stop and ask the user to choose between the Scan_Page and the race "Read" line fallback (`design.md`, "Fallback: Read line on the race page"); do not start either until the user answers.
    - IF the user chooses the "Read" line: skip 18.8 to 18.10, implement the fallback as `design.md` describes, set `SCANNER_PATH = 'race/'`, and point task 22 at `race/`.
    - No commit and no log entry for this sub-task unless it changes a spec file.
    - _Requirements: 19.7; Decision 22_
  - [x] 18.8 Implement `web/src/ui/scanStatus.ts`
    - Pure, no DOM: `scanStatusLines({ shownId, hint, missingTags, nameOf, readerState })` returns the lines the Scan_Page shows: for a Shown_Product its name (from `nameOf`; none if unknown) and `ID <Product_ID>`; the Reader_Hint text with missing tag ids; "Loading reader" / reader error text; and "Show the label to the camera" when nothing is confirmed. No product name, not even the Fragment's, before the Scanner confirms a read (ui-design steering). Copy follows the ui-design steering: short, present tense, no exclamation marks, no trailing period on one-line messages.
    - Imports only types (`../race/tileReader` types and `../sessionProducts` types). No product names typed in (names come from `nameOf`; `race.isolation.test.ts`'s rule that names live in `config.ts`).
    - Finish per Rule F (`web:`).
    - _Requirements: 19.1, 19.8_
  - [x] 18.9 Build the Scan_Page entry and `web/src/ui/scan.ts`
    - `web/scan/index.html`: `<video id="video" autoplay playsinline muted>`, `<div id="status">`, `<div id="hint">`, `<div id="error">`, `<div id="debug">`, script `../src/ui/scan.ts`; phone-readable. Styles follow the ui-design steering: dark only, `<meta name="theme-color" content="#101214">`, only the CSS variables of `web/src/ui/tokens.css`, IBM Plex Mono for the ID and debug line, the camera view as the one bright element, no aim box or alignment guide, the read shown in `--tm-accent`. IF `web/src/ui/tokens.css` does not exist when this task starts, stop and ask the user (do not invent tokens). Add `scan: resolve(import.meta.dirname, 'scan/index.html')` to the inputs in `web/vite.config.ts` (one line; `base: './'` unchanged).
    - `web/src/ui/scan.ts`: `const session = sessionProducts(location.hash)` once; `TILE_READER_SOURCE.preload()` at start; rear camera with the same `getUserMedia` constraints as the race page (`facingMode: 'environment'`, ideal 1080 × 1920); its own `nextVideoFrame` and `captureFrame` (copied from `web/src/ui/race.ts`, not imported, Decision 22); one loop: `read = await TILE_READER_SOURCE.createReader()`, `scanner = createScanner(session.configuration)`, per frame `scanner.push((await read(frame)).result)`, render with `scanStatusLines`. A Shown_Product stays on screen until another one is shown. Debug line: bundle ID, execution provider.
    - Imports: `../race/readerSource`, types from `../race/tileReader`, `../scanner/scanner`, `../sessionProducts`, `./scanStatus`. Not `../race/race`, `../race/qrText`, `../race/frameRate` or `./race`. No `location.replace`, `location.assign`, `history.*State` calls (task 22).
    - `web/race/index.html`, `web/src/ui/race.ts` and `web/src/race/**` stay unchanged.
    - Finish per Rule F (`web:`).
    - _Requirements: 17.7, 17.8, 19.1, 19.5, 19.7, 19.8, 19.9, 21.1, 24.12_
  - [x] 18.10 Write unit tests for the Scan_Page
    - `web/src/ui/__tests__/scan.test.ts`: `scanStatusLines` for a base product (config name), a Fragment product (Fragment name), an unknown Shown_Product (`ID <n>` only), a hint with missing tags, nothing confirmed (no product name in any line, even with a parsed Fragment); static import check of `scan.ts` (allowed list above, none of the race-logic modules) and of `scanStatus.ts` (types only); `web/vite.config.ts` has a `scan` input pointing at `scan/index.html`; `web/scan/index.html` holds no product name.
    - _Requirements: 19.1, 19.8, 19.9_

- [x] 19. Implement the Self_Check, the label client and the create flow
  - [x] 19.1 Implement `web/src/ui/create/selfCheck.ts`
    - `selfCheck(label, deps, productId, threshold)` calls `readWholeTiles` with the loaded source's `contract` and `runReader`, counts tiles with `result?.id === productId`, returns `{ passed, total, pass, tiles }` with each tile's `ms`.
    - Finish per Rule F (`web:`).
    - _Requirements: 16.1, 16.2, 16.3, 16.4, 16.6_
  - [x] 19.2 Implement `web/src/ui/create/labelClient.ts`
    - `checkHealth(serverUrl, timers)` aborts at `WAKE_TIMEOUT_MS` and calls `onSlow()` after `WAKING_UP_AFTER_MS`.
    - `requestLabel(serverUrl, bits, sampleId, timers)` sends `FormData` (`bits` as 64 characters, `sample_id`) with no custom headers and `mode: 'cors'`, aborts at `LABEL_REQUEST_TIMEOUT_MS`, returns `{ ok: true, png, bundleId }` from `X-Tilemark-Bundle-Id`, `{ ok: false, status, message }` for 4xx, and throws `Unreachable` with reason `timeout`, `network` or `server-error` for timeouts, network errors and 5xx.
    - The only module that calls the Label_Server. Timers and `fetch` are injected for tests.
    - Finish per Rule F (`web:`).
    - _Requirements: 15.7, 20.1, 20.2, 20.3, 21.2_
  - [x] 19.3 Implement `web/src/ui/create/createFlow.ts` and `healthGate.ts`
    - `runCreate(sampleId, deps, cfg)` as in `design.md` (Create flow): up to `MAX_CREATE_ATTEMPTS`, fresh Product_ID per attempt, `onAttempt(k, of)`; outcomes `shown`, `too-plain`, `client-error` (stops on 4xx), `unreachable` (timeout, network, 5xx, no Server_URL).
    - `healthGate.ts` reports "waking up" for a pending request only until the page's first Health_Endpoint 200, and "Making your label (attempt k of 3)" for label requests after that.
    - Finish per Rule F (`web:`).
    - _Requirements: 14.1, 15.6, 15.8, 16.6, 16.7, 16.8, 16.9, 20.2, 20.3, 20.5, 20.12; Decisions 1, 4_
  - [x] 19.4 Write property test for self-check and retry
    - **Property 16: self-check and retry decide show, retry and give-up**
    - `web/src/ui/create/__tests__/createFlow.properties.test.ts`; scripted per-tile outcomes with a fake reader and fake server; threshold 2.
    - **Validates: Requirements 16.2, 16.6, 16.7**
  - [x] 19.5 Write the unit test for label-request timeouts and fallback (Decision 4)
    - `web/src/ui/create/__tests__/labelTimeout.test.ts` with Vitest fake timers and a fake `fetch`: `LABEL_REQUEST_TIMEOUT_MS === WAKE_TIMEOUT_MS + LABEL_TIME_MS`; a label request still pending at `WAKE_TIMEOUT_MS` is not aborted; one pending at `LABEL_REQUEST_TIMEOUT_MS` is aborted and `runCreate` returns `unreachable` with reason `timeout`; a network error returns `unreachable` with reason `network`, and the screen state built from it offers the Pre_Made_Labels exactly as the health-check unreachable state does; the health request aborts at `WAKE_TIMEOUT_MS`; "waking up" appears after 2 s only before the first Health_Endpoint 200; after it, a slow label request shows "Making your label (attempt k of 3)".
    - Finish per Rule F (`web:`).
    - _Requirements: 20.2, 20.3, 20.8, 20.11, 20.12, 20.13; Decision 4_

- [x] 20. Build the Create_Screen
  - [x] 20.1 Copy the sample previews and write their test
    - Add `web/public/samples/** -text` to `.gitattributes` before staging (R8). Copy the 6 Sample PNG files unchanged to `web/public/samples/` (`sample-1.png` from `embedder_fixtures/whole_label/artwork.png`, `sample_01.png` … `sample_05.png` from `samples/`); add them to `bundle-manifest.json` under a `samples` key.
    - `web/src/ui/create/samples.ts` lists the 6 Sample_IDs with `sample-1` first as default.
    - `web/src/ui/create/__tests__/samples.test.ts` (`npm test`): each preview matches the manifest; `samples.ts` holds exactly the 6 ids with `sample-1` default. `web/src/ui/create/__tests__/samples.fixtures.test.ts`: byte-identical to the bundle files.
    - Finish per Rule F (`web:`).
    - _Requirements: 5.4, 5.5, 5.8; Decision 7_
  - [x] 20.2 Implement `premade.ts` and `decodePng.ts` in `web/src/ui/create/`
    - `premade.ts` lists 1001, 1002, 1003 with `premadeUrl` from `siteRoot.ts`; name and `bundle_id` from each `label.json`.
    - `decodePng.ts` uses `createImageBitmap(blob, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' })`, a canvas without smoothing and `getImageData`, and returns an `RgbaFrame`.
    - Finish per Rule F (`web:`).
    - _Requirements: 16.1, 20.4, 20.6, 20.7_
  - [x] 20.3 Implement the create page entry and screen
    - `web/create/index.html` with `<meta name="tilemark-site-root" content="../">`; add `create: resolve(import.meta.dirname, 'create/index.html')` to the inputs in `web/vite.config.ts`.
    - `web/src/ui/create/createScreen.ts` renders the `CreateScreenState` of `design.md`: Sample choices with previews (offered = static list ∩ health `samples`, static list before the answer), no upload control, Product_Name field with the accepted length, Create disabled while invalid or while attempts run, attempt k of 3, "waking up" with "skip the wait", unreachable and no-Server_URL states offering the Pre_Made_Labels labelled "pre-made", too-plain message, 4xx message with Create re-enabled.
    - `web/src/ui/create/main.ts` wires DOM, `crypto.getRandomValues`, `fetch`, `checkHealth` on open, and starts `loadTileReader(modelUrl(BUNDLE_ID), { bundleId: BUNDLE_ID })` at the same time (master's loader and provider order). A reader load error is shown separately from the server state.
    - Finish per Rule F (`web:`).
    - _Requirements: 5.4, 5.5, 15.1, 15.2, 15.3, 15.4, 15.6, 15.7, 15.8, 16.8, 16.9, 20.1, 20.2, 20.3, 20.4, 20.5, 20.8, 21.1_
  - [x] 20.4 Write unit tests for the screen state
    - `web/src/ui/create/__tests__/createScreenState.test.ts`: Create disabled for invalid names and during attempts; 4xx re-enables; no Server_URL gives the unreachable state with Pre_Made_Labels; offered Samples are the intersection of the static list and the health list.
    - _Requirements: 15.4, 15.6, 15.8, 20.5_

- [x] 21. Build the Result_View
  - [x] 21.1 Implement `qr.ts` and `resultView.ts` in `web/src/ui/create/`
    - Move `qrcode` from devDependencies to dependencies in `web/package.json` (R12). `scannerUrl(id, name)` returns `new URL(SCANNER_PATH, siteRoot()).href + formatFragment(id, name)`; `qrSvg(text)` draws an SVG from `qrMatrix(text)` of `web/src/print/qrSheet.ts`.
    - `downloadName(productId, bundleId)` returns `tilemark-<productId>-<bundleId>.png`.
    - `resultView.ts`: the chosen Sample and the Marked_Label side by side; Product_ID and Product_Name; download of the server's Blob unchanged through an object URL (Pre_Made_Labels: the committed `label.png` and their `label.json` `bundle_id`); full screen with `requestFullscreen()`, `object-fit: contain`, `image-rendering: pixelated`; the QR code; "pre-made" for Pre_Made_Labels.
    - Finish per Rule F (`web:`).
    - _Requirements: 17.1, 17.2, 17.3, 17.4, 17.5, 17.6, 20.4, 20.6_
  - [x] 21.2 Write unit tests for the result helpers
    - `web/src/ui/create/__tests__/result.test.ts`: `downloadName` carries the Product_ID and Bundle_ID; the QR payload equals `scannerUrl(id, name)`; the downloaded Blob is the same object as the response Blob.
    - _Requirements: 17.2, 17.3, 17.5_

- [x] 22. Make sure the Scanner_URL keeps its Fragment (Decisions 5, 22)
  - `web/src/ui/create/__tests__/scannerUrl.test.ts`:
    - for the base URLs `https://example.vercel.app/create/`, `https://tiennguyentony.github.io/ShadowCode/create/` and `http://localhost:5173/create/`, `scannerUrl(id, name)` resolves to `<site root>scan/` (`https://example.vercel.app/scan/`, `https://tiennguyentony.github.io/ShadowCode/scan/`, …) and ends with `formatFragment(id, name)`; `new URL(result).hash` parses back with `parseFragment` to the same id and name (fast-check, ≥ 100 runs);
    - a static check over `web/scan/index.html`, `web/src/ui/scan.ts` and every module they import, any `web/public/404.html`, and `/vercel.json` `redirects` and `rewrites`: no `location.replace`, `location.assign`, `location.href =`, `history.replaceState` or `history.pushState` call unless the same expression carries `location.hash`, and no `vercel.json` redirect for `/scan`; the test lists the files it checked;
    - `SCANNER_PATH` is defined only in `web/src/ui/create/config.ts` and equals `'scan/'`.
  - Add to `README.md` and to the `SCANNER_PATH` comment: the Scan_Page route must keep `location.hash`; any redirect or base-path normalisation must keep the hash; the Vercel `trailingSlash` redirect and the GitHub Pages directory redirect (`/ShadowCode/scan` → `/ShadowCode/scan/`) keep it because browsers carry the Fragment across a redirect whose `Location` has none.
  - If the user chose the "Read" line fallback at 18.7, use `race/`, `web/race/index.html` and `web/src/ui/race.ts` in place of the scan paths above.
  - Finish per Rule F (`web:` for the test and the comment, `docs:` for the README).
  - _Requirements: 17.5, 17.7, 17.8, 18.2, 24.12; Decisions 5, 22_

- [x] 23. Module isolation and the README web sections
  - [x] 23.1 Write the module isolation test
    - `web/src/ui/create/__tests__/isolation.test.ts`, following `message.isolation.test.ts`: `web/src/reader/**`, `web/src/codec/**`, `web/src/fragment.ts`, `web/src/sessionProducts.ts`, `web/src/ui/scan.ts`, `web/src/ui/scanStatus.ts`, `web/src/ui/race.ts` and `web/src/race/**` do not import `labelClient` (directly or transitively); `fragment.ts` imports nothing; `sessionProducts.ts` imports only `./config` and `./fragment`; `web/src/ui/race.ts` does not import `sessionProducts` (Decision 22); no file under `web/src` contains a hard-coded Label_Server URL (`run.app`, or any `https://` URL outside comments other than `https://example.vercel.app` and `https://tiennguyentony.github.io` in tests).
    - Finish per Rule F (`web:`).
    - _Requirements: 13.10, 18.6, 21.2, 21.3_
  - [x] 23.2 Complete the README web sections
    - The Create_Route `<SITE_ORIGIN>/create/`, the Scan_Page `<SITE_ORIGIN>/scan/` and the race route, and the same routes under `https://tiennguyentony.github.io/ShadowCode/` while GitHub Pages is live (Create_Screen there offers the Pre_Made_Labels, no Server_URL); local web install, test and run commands with `VITE_LABEL_SERVER_URL` in `web/.env.local`; `LABEL_REQUEST_TIMEOUT_MS`, `LABEL_TIME_MS` (20 s) and Wake_Timeout (30 s) with their "unmeasured" marks; setting `VITE_LABEL_SERVER_URL` in the Vercel project (user step).
    - Finish per Rule F (`docs:`).
    - _Requirements: 20.9, 21.3, 22.1, 22.2_

- [-] 24. Checkpoint: Delivery_Group 4
  - `npm test`, `npm run test:fixtures` and `npm run build` pass in `/web` (`dist/create/index.html` and `dist/scan/index.html` exist); `python -m pytest -q` passes in `/server`; the main, measure and race pages still work; `git diff master -- web/race web/src/ui/race.ts web/src/race` shows only task 2's changes (`BUNDLE_ID` and its comment in `readerSource.ts`, the pinned ID in `__tests__/tileReader.test.ts`), plus the user-approved `__tests__/licenses.test.ts` change that lists `qrcode` as a runtime dependency (R12) (Decision 22); `deploy-web.yml` is unchanged unless task 31 ran.
  - Ensure all tests pass, ask the user if questions arise. Stop for the user.
  - Finish per Rule F (`web:`).
  - _Requirements: 23.7, 23.9_

### Delivery_Group 5: Uploads (optional; the user may skip this whole group)

Every sub-task of this group is marked `*` (optional). Top-level tasks cannot carry `*` in this format; tasks 25 to 28 run only if the user chooses to do Delivery_Group 5. *The user chose to run Delivery_Group 5 (2026-11-30, at checkpoint 24).*

- [ ] 25. Implement upload decoding and the Artwork_Fit (optional)
  - [~] 25.1 Implement `server/app/uploads.py`
    - Sniff the format from content with `Image.open(..., formats=['PNG', 'JPEG'])` (415 otherwise); check width and height against `MAX_IMAGE_SIDE` (413) and `MIN_IMAGE_SIDE` (400) before `load()`; `Image.MAX_IMAGE_PIXELS = MAX_IMAGE_SIDE²`; EXIF transpose; composite transparency onto white; RGB; Artwork_Fit (scale `max(538 / w, 806 / h)` with Lanczos, centre crop, identity for 538 × 806); every Pillow error maps to 415; an `asyncio.Semaphore(UPLOAD_DECODE_SLOTS)` around decode and fit.
    - Finish per Rule F (`server:`).
    - _Requirements: 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 3.8, 4.1, 4.2, 4.3, 4.4, 4.5; Decision 2_
  - [~] 25.2 Write seeded property test for upload decoding
    - **Property 8: upload decoding never raises (Delivery_Group 5)**
    - `server/tests/test_prop_upload_decode.py`, fixed seed, ≥ 100 random, truncated and corrupted PNG/JPEG byte strings.
    - **Validates: Requirements 3.7**
  - [~] 25.3 Write seeded property test for the Artwork_Fit
    - **Property 9: Artwork_Fit size, scale and centre (Delivery_Group 5)**
    - `server/tests/test_prop_artwork_fit.py`, fixed seed, ≥ 100 sizes in [64, 6000] (small synthetic images), plus the identity case.
    - **Validates: Requirements 4.2, 4.3, 4.4, 4.5**
  - [~] 25.4 Write unit tests for upload checks
    - `server/tests/test_uploads.py`: non-image with a `.png` name gives 415; PNG declared as `text/plain` is accepted; 6001-px side gives 413 without pixel decode; 63-px side gives 400; EXIF orientation 6 is applied; a transparent pixel becomes white.
    - _Requirements: 3.2, 3.3, 3.4, 3.5, 3.6_

- [ ] 26. Enable uploads on the Label_Endpoint (optional)
  - [~] 26.1 Turn on Upload_Support in `request.py`, `config.py` and `main.py`
    - `UPLOAD_SUPPORT = True`; an `artwork` part over `MAX_UPLOAD_BYTES` gives 413 stating the limit and stops reading; uploads go through `uploads.py`; health `uploads: true`; log line source `upload` with the byte count; nothing written to disk.
    - Finish per Rule F (`server:`).
    - _Requirements: 2.10, 3.1, 9.1, 9.2, 9.3_
  - [~] 26.2 Write endpoint tests for uploads
    - `server/tests/test_upload_endpoint.py`: a valid upload returns an 876 × 1144 PNG; an oversize chunked body gives 413 before the whole body is read; both `sample_id` and `artwork` give 400; the existing endpoint and fixture tests still pass.
    - _Requirements: 2.4, 2.10, 3.1_

- [ ] 27. Add the upload control to the Create_Screen (optional)
  - [~] 27.1 Implement the upload path in the web
    - In `createScreen.ts` an upload control next to the Samples labelled "experimental", shown only when health reports `uploads: true`; client-side rejection of files over 10 MiB or not PNG/JPEG with a message stating the limit and no request; `requestLabel` sends `artwork` instead of `sample_id`; the Result_View shows the uploaded picture next to the label.
    - Finish per Rule F (`web:`).
    - _Requirements: 15.2, 15.5, 15.9, 17.1_
  - [~] 27.2 Write unit tests for the client-side upload checks
    - `web/src/ui/create/__tests__/upload.test.ts`: 10 MiB + 1 byte rejected, a GIF rejected, a PNG accepted, no request sent on rejection, the control hidden when `uploads` is false.
    - _Requirements: 15.5, 15.9_
  - [~] 27.3 Update the README for uploads
    - Upload limits (10 MiB, 64 to 6000 px), "experimental", the memory reasoning for `UPLOAD_DECODE_SLOTS = 1` with `--concurrency 4`.
    - Finish per Rule F (`docs:`).
    - _Requirements: 22.2, 22.3; Decision 2_

- [~] 28. Checkpoint: Delivery_Group 5 (only if the user chose to do group 5)
  - `npm test` and `npm run build` pass in `/web`; `python -m pytest -q` passes in `/server`; the site still works.
  - Ensure all tests pass, ask the user if questions arise. Stop for the user.
  - Finish per Rule F (`web:`).
  - _Requirements: 23.9_

### User-gated: measured timings (runs only when the user reports measured values)

No other task depends on task 29. Its sub-tasks are optional (`*`), so running all tasks does not start them. Start it only when the user has reported the measured Cold_Start_Time with its date. Kiro does not deploy and does not measure on Cloud Run.

- [ ] 29. Set Wake_Timeout (and, on request, Label_Time) from the user's measured values
  - [~] 29.1 Set the measured values in the web config (waits for the user's report)
    - Precondition: the user has reported the measured Cold_Start_Time and its date. If not, stop and ask; do not guess.
    - `WAKE_TIMEOUT_MS = max(20_000, 2 × Cold_Start_Time)` rounded up to the next 5,000 ms in `web/src/ui/create/config.ts`; remove its "unmeasured" mark; `LABEL_REQUEST_TIMEOUT_MS` follows.
    - If the user also reported a warm label time, ask whether to replace `LABEL_TIME_MS`; only on a yes, set it and remove its mark.
    - Run `npm test` and `npm run build` in `/web`.
    - Finish per Rule F (`web:`).
    - _Requirements: 20.9, 20.10, 20.11; Decisions 3, 9_
  - [~] 29.2 Record the measured values in the README (after 29.1)
    - Record the measured Cold_Start_Time, its date and the resulting Wake_Timeout; remove the "unmeasured" mark. If 29.1 replaced `LABEL_TIME_MS`, record the warm label time and its date and remove that mark too.
    - Finish per Rule F (`docs:`).
    - _Requirements: 20.10, 20.11; Decisions 3, 9_

- [~] 30. Checkpoint: measured timings (only after task 29 ran)
  - If task 29 did not run, leave this task unchecked and report that it waits for task 29.
  - Otherwise: `npm test` and `npm run build` pass in `/web`; `python -m pytest -q` passes in `/server`; the site still works.
  - Ensure all tests pass, ask the user if questions arise.
  - Finish per Rule F (`docs:`; the commit holds only the log entry).
  - _Requirements: 23.9_

### User-gated: remove the GitHub Pages deploy (runs only when the user says so, Decision 21)

No other task depends on task 31. Its sub-tasks are optional (`*`), so running all tasks does not start them. Start it only when the user has confirmed that the Vercel site works on their phone and asks for the removal. Kiro does not change repository settings or the Label_Server's deployed env vars; the user does.

- [ ] 31. Remove the GitHub Pages deploy
  - [~] 31.1 Delete the Pages workflow and tighten the hosting test (waits for the user's go)
    - Precondition: the user has confirmed the Vercel site on their phone and asked for the removal. If not, stop and ask.
    - Delete `.github/workflows/deploy-web.yml`; `ci-web.yml` stays. In `web/src/__tests__/hosting.test.ts` add: no workflow under `.github/workflows/` uses `deploy-pages` or `upload-pages-artifact`, and none requests `pages: write`.
    - Keep `base: './'` and the two-host URL tests: they cost nothing and keep sub-path hosting working.
    - Run `npm test` and `npm run build` in `/web`.
    - Finish per Rule F (`web:`).
    - _Requirements: 24.6, 24.11_
  - [~] 31.2 Update the README for one host (after 31.1)
    - Remove the GitHub Pages site from the live-site list; add the user steps: switch GitHub Pages off in the repository settings, and redeploy the Label_Server with `ALLOWED_ORIGINS=<SITE_ORIGIN>` only (the single-origin form of the Deploy_Commands).
    - Finish per Rule F (`docs:`).
    - _Requirements: 11.4, 22.1, 22.6, 24.8, 24.11_

## Notes

- Tasks marked with `*` are optional and can be skipped for a faster MVP. All of Delivery_Group 5 is optional.
- Tests that a requirement names as a pass condition are not optional: the bundle-switch test runs (2), the manifest tests (3.2), the Pre_Made_Label_Test (5), the copy and Sample tests (10.4, 12.7, 20.1), the Server_Fixture_Tests (14), the timeout test of Decision 4 (19.5), the Fragment test of Decisions 5 and 22 (22), the two-host URL test of Decision 21 (6.1), the hosting test (8.3) and the isolation test (23.1). Reader_Check_1 is master's `reader.fixtures.test.ts`, run in task 2 and at each checkpoint.
- Property tests reference the design's Correctness Properties by number. `/web` uses fast-check with `numRuns` ≥ 100; `/server` uses `numpy.random.default_rng(<fixed seed>)` with ≥ 100 parametrised cases and prints the seed and case index on failure.
- Every task appends a `docs/kiro-log.md` entry and commits; two tasks never run at once, so the dependency graph below runs one task per wave.
- Kiro never runs `gcloud`, `docker push` or a logged-in `vercel` command. Task 29 runs only after the user reports the measured Cold_Start_Time. Task 31 runs only after the user confirms the Vercel site on their phone and asks for the removal.
- Fallback for the Scan_Page (Decision 22): if the user chooses the race "Read" line at 18.7, the former R7 applies (`design.md`, "Fallback: Read line on the race page"); that is the only case in which race files change.
- Third-round revision (Decisions 21 to 23): task IDs 0 to 18.6 and 19 to 30 unchanged; 18.7 now is the Scan_Page size gate, 18.8 to 18.10 are new, task 31 is new.
- Second-round revision: task numbers changed; tasks 0 and 1.1 kept their IDs. First-plan tasks 1.2 and 1.3 became 3.1 and 3.2; first-plan tasks 2.1 to 3.3 were replaced by task 4 (Decision 11); the first plan's task 14 is now task 29.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["2"] },
    { "id": 1, "tasks": ["3.1"] },
    { "id": 2, "tasks": ["3.2"] },
    { "id": 3, "tasks": ["4.1"] },
    { "id": 4, "tasks": ["4.2"] },
    { "id": 5, "tasks": ["4.3"] },
    { "id": 6, "tasks": ["4.4"] },
    { "id": 7, "tasks": ["4.5"] },
    { "id": 8, "tasks": ["4.6"] },
    { "id": 9, "tasks": ["4.7"] },
    { "id": 10, "tasks": ["4.8"] },
    { "id": 11, "tasks": ["4.9"] },
    { "id": 12, "tasks": ["5"] },
    { "id": 13, "tasks": ["6.1"] },
    { "id": 14, "tasks": ["6.2"] },
    { "id": 15, "tasks": ["6.3"] },
    { "id": 16, "tasks": ["6.4"] },
    { "id": 17, "tasks": ["7"] },
    { "id": 18, "tasks": ["8.1"] },
    { "id": 19, "tasks": ["8.2"] },
    { "id": 20, "tasks": ["8.3"] },
    { "id": 21, "tasks": ["8.4"] },
    { "id": 22, "tasks": ["9"] },
    { "id": 23, "tasks": ["10.1"] },
    { "id": 24, "tasks": ["10.2"] },
    { "id": 25, "tasks": ["10.3"] },
    { "id": 26, "tasks": ["10.4"] },
    { "id": 27, "tasks": ["10.5"] },
    { "id": 28, "tasks": ["11.1"] },
    { "id": 29, "tasks": ["11.2"] },
    { "id": 30, "tasks": ["11.3"] },
    { "id": 31, "tasks": ["11.4"] },
    { "id": 32, "tasks": ["11.5"] },
    { "id": 33, "tasks": ["12.1"] },
    { "id": 34, "tasks": ["12.2"] },
    { "id": 35, "tasks": ["12.3"] },
    { "id": 36, "tasks": ["12.4"] },
    { "id": 37, "tasks": ["12.5"] },
    { "id": 38, "tasks": ["12.6"] },
    { "id": 39, "tasks": ["12.7"] },
    { "id": 40, "tasks": ["13.1"] },
    { "id": 41, "tasks": ["13.2"] },
    { "id": 42, "tasks": ["13.3"] },
    { "id": 43, "tasks": ["13.4"] },
    { "id": 44, "tasks": ["13.5"] },
    { "id": 45, "tasks": ["13.6"] },
    { "id": 46, "tasks": ["14"] },
    { "id": 47, "tasks": ["15.1"] },
    { "id": 48, "tasks": ["15.2"] },
    { "id": 49, "tasks": ["16"] },
    { "id": 50, "tasks": ["17.1"] },
    { "id": 51, "tasks": ["17.2"] },
    { "id": 52, "tasks": ["17.3"] },
    { "id": 53, "tasks": ["17.4"] },
    { "id": 54, "tasks": ["17.5"] },
    { "id": 55, "tasks": ["18.1"] },
    { "id": 56, "tasks": ["18.2"] },
    { "id": 57, "tasks": ["18.3"] },
    { "id": 58, "tasks": ["18.4"] },
    { "id": 59, "tasks": ["18.5"] },
    { "id": 60, "tasks": ["18.6"] },
    { "id": 61, "tasks": ["18.7"] },
    { "id": 62, "tasks": ["18.8"] },
    { "id": 63, "tasks": ["18.9"] },
    { "id": 64, "tasks": ["18.10"] },
    { "id": 65, "tasks": ["19.1"] },
    { "id": 66, "tasks": ["19.2"] },
    { "id": 67, "tasks": ["19.3"] },
    { "id": 68, "tasks": ["19.4"] },
    { "id": 69, "tasks": ["19.5"] },
    { "id": 70, "tasks": ["20.1"] },
    { "id": 71, "tasks": ["20.2"] },
    { "id": 72, "tasks": ["20.3"] },
    { "id": 73, "tasks": ["20.4"] },
    { "id": 74, "tasks": ["21.1"] },
    { "id": 75, "tasks": ["21.2"] },
    { "id": 76, "tasks": ["22"] },
    { "id": 77, "tasks": ["23.1"] },
    { "id": 78, "tasks": ["23.2"] },
    { "id": 79, "tasks": ["24"] },
    { "id": 80, "tasks": ["25.1"] },
    { "id": 81, "tasks": ["25.2"] },
    { "id": 82, "tasks": ["25.3"] },
    { "id": 83, "tasks": ["25.4"] },
    { "id": 84, "tasks": ["26.1"] },
    { "id": 85, "tasks": ["26.2"] },
    { "id": 86, "tasks": ["27.1"] },
    { "id": 87, "tasks": ["27.2"] },
    { "id": 88, "tasks": ["27.3"] },
    { "id": 89, "tasks": ["28"] },
    { "id": 90, "tasks": ["29.1"] },
    { "id": 91, "tasks": ["29.2"] },
    { "id": 92, "tasks": ["30"] },
    { "id": 93, "tasks": ["31.1"] },
    { "id": 94, "tasks": ["31.2"] }
  ]
}
```
