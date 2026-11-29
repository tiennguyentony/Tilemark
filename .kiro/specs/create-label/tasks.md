# Implementation Plan: create-label

## Overview

The plan follows the four Delivery_Groups of `requirements.md` in order. Task 0 must finish before any other task. Group 1 builds the Reader_Core in `/web/src/reader` and its fixture tests. Group 2 builds the Label_Server in `/server` with Samples only. Group 3 builds the Create_Screen, Self_Check, Result_View, Fragment_Codec, Session_Catalog and the fallback to Pre_Made_Labels. Group 4 (uploads) is optional. Each group ends with a checkpoint. Task 14 (Wake_Timeout from the measured Cold_Start_Time) is user-gated, sits after group 4 and blocks no other task (Decision 9). Languages: TypeScript (Vite, Vitest, fast-check) in `/web`, Python (Starlette, uvicorn, ONNX Runtime, NumPy, Pillow, pytest) in `/server`, as fixed in `design.md`.

## Decisions after design approval (2026-11-29)

The user approved the design with the decisions below. `requirements.md` and `design.md` were updated on 2026-11-29 to agree with decisions 1 to 8; the requirement numbers named below are the updated ones. If a conflict is still found, the tasks follow these decisions.

1. **Self_Check_Threshold = 2 of 2 Whole_Tiles.** Approves design D1 (rule A). Fixes the value left open by Requirement 16.5. Requirement 25.4 needs no change.
2. **Cloud Run `--concurrency 4`, `--timeout 120`, `UPLOAD_DECODE_SLOTS = 1`.** Approves design D2. Fixes Max_Concurrency of Requirement 12.7.
3. **`WAKE_TIMEOUT_MS = 30_000`, marked "unmeasured".** Approves design D5 (Requirement 20.9). Task 14 adds the step of Requirement 20.10: after the user's first deploy of group 2, the user reports the measured Cold_Start_Time and the agent sets Wake_Timeout = max(20 s, 2 × Cold_Start_Time) rounded up to the next 5 s. Kiro does not deploy.
4. **Waking-up state (design D12) approved, plus a label-request timeout.** "Waking up" is shown only until the page's first Health_Endpoint 200; after that a pending label request shows "Making your label (attempt k of 3)". This settles the reading of Requirement 20.2. Addition, overriding the design's rule that every request is aborted at Wake_Timeout ("Wake_Timeout and the waking-up state", "Label client"): the instance can go back to sleep while the page stays open, so every label request uses `LABEL_REQUEST_TIMEOUT_MS = WAKE_TIMEOUT_MS + LABEL_TIME_MS`, with `LABEL_TIME_MS = 20_000` marked "unmeasured" (the design's warm-label estimate is 2 to 10 s). The health request keeps `WAKE_TIMEOUT_MS`. On timeout or network failure of a label request the Create_Screen offers the Pre_Made_Labels exactly as on the health-check unreachable path (Requirement 20.3). A unit test covers this (task 17.5).
5. **Scanner URL (design D13) approved as interim.** The scanner path lives in one named value, `SCANNER_PATH = './'`. Added beyond Requirement 17.5 and design D13: tests that the built Scanner_URL keeps the Fragment, and that the site entry at `SCANNER_PATH` (and any redirect, 404 handling or base-path normalisation in the Web_App) keeps `location.hash`. A code comment at `SCANNER_PATH` and the README state that the future scanner route must keep the Fragment (task 20).
6. **Server property tests use seeded NumPy RNG with plain pytest.** Approves design D9. Fixed seeds, at least 100 cases each, no Hypothesis, no MPL-2.0 dependency.
7. **Six Samples.** Overrides Requirement 2.6, Requirement 5.1 (adds files), design D11 ("adding them is outside this spec"), the design's `SAMPLE_ID_RE` and Property 2's pattern.
   - The bundle's `samples/sample_01.png` … `sample_05.png` and `samples/manifest.json` (`/training/export/20261129-0c5d0ac/samples/`) are copied byte-identical into the Sample_Folder (`/server/samples/`), names kept. `sample-1.png` (copy of `embedder_fixtures/whole_label/artwork.png`) stays and stays the default (Requirement 5.5).
   - The Sample_ID rule becomes `^[a-z0-9_-]{1,64}$`.
   - The Label_Server lists PNG files of Artwork_Size; `manifest.json` and every other non-PNG file are ignored and are not Samples.
   - The web sample previews in `/web/public/samples/` are copied unchanged for all 6 PNG files.
   - Tests: the Sample list is exactly `sample-1`, `sample_01` … `sample_05`; the copies are byte-identical to the bundle files. All 5 bundle sample PNGs were checked on 2026-11-29: 538 × 806, RGB.
8. **No coi-serviceworker in this spec.** Closes the open option in design D4. Added to group 1: the existing measure page (`web/measure/index.html`, `web/src/ui/measure.ts`) gets a Reader benchmark section that runs the Reader_Core 20 times on one tile and shows each run's ms, the median and mean, the Execution_Provider, `numThreads` and `crossOriginIsolated`, readable on a phone on the deployed site (task 5). Hosting is decided in the scanner spec from these numbers.
9. **Do not wait for the cold-start measurement (user, 2026-11-29).** Group 3 proceeds with the 30 s and 20 s placeholders marked unmeasured; task 14 runs only when the user reports measured values. Task 14 is placed after Delivery_Group 4, no group-3 task depends on it, and its sub-tasks are optional (`*`) so that running all tasks does not start it.
10. **`docs:` prefix for spec and documentation commits.** Commits that change only `/.kiro/specs`, `/.kiro/steering`, `/docs` or `README.md` start with `docs:` (boundaries steering, Requirement 23.6).

## Rules for every task

- **Branch.** Work only on the Work_Branch created in task 0. Never commit or delete the untracked root file `design.md`. Never commit on `master` or `training/demo-pipeline`, never push to `master`; only Tony merges (Requirement 23.6, 23.8).
- **No `/training` writes.** Read bundle files only. Never create, edit or delete anything under `/training` (Requirement 23.2). Never edit a copied bundle file.
- **No Google credentials.** Kiro never runs `gcloud`, `docker push` or any command that uses Google Cloud credentials; the user runs the Deploy_Commands (Requirement 12.6).
- **Frozen sizes.** MESSAGE_BITS stays 64 and TILE_PX stays 384, read from `contract.json` (Requirement 23.1).
- **Dependencies.** Only MIT-compatible, unpaid dependencies; no PyTorch and no OpenCV in `/server` (Requirement 23.3). No secrets, `.env` files, checkpoints or datasets in git (Requirement 23.5). `/.kiro` stays committed and out of `.gitignore` (Requirement 23.4).
- **Codec.** No change under `/web/src/codec`; the existing Message_Codec property tests keep passing (Requirement 23.7).
- **Fixture tests fail, never skip,** naming the missing file (Requirement 8.6, 13.9).
- **Finish (Rule F).** At the end of each task (each leaf sub-task, or each top-level task without sub-tasks): append a `docs/kiro-log.md` entry with **Feature:** spec, in the format of the kiro-log steering (date from the system clock); then commit on the Work_Branch. Commit messages start with `web:` for `/web` work, `server:` for `/server` work, and `docs:` for spec and documentation work (`/.kiro/specs`, `/.kiro/steering`, `/docs`, `README.md`) (Decision 10). A task that touches more than one of these makes one commit per prefix. The log entry goes in the commit of the task's main folder.

## Tasks

### Prerequisite

- [-] 0. Create the Work_Branch and verify the bundle (blocking; no other task runs before this)
  - The merge is confirmed: `origin/master` is at `8a424ef` "Merge branch 'training/demo-pipeline' into master". Check with `git fetch` and `git log -1 origin/master` that `8a424ef` is on `origin/master`; if it is not, stop and report.
  - `requirements.md`, `design.md` and `.kiro/steering/boundaries.md` are already on master (commit `1114044`). Only the working-tree changes need carrying over: `.kiro/specs/create-label/tasks.md` (and `.config.kiro` if it is not on master), the 2026-11-29 updates to `requirements.md`, `design.md` and `.kiro/steering/boundaries.md`, and the `docs/kiro-log.md` entries not yet on master.
  - Before switching branches, copy those files from the current working tree to a temporary folder outside the repository. Do not commit them on `training/demo-pipeline`. Do not use `git reset --hard`, `git clean` or `git stash drop`. The untracked root file `design.md` (`d:\Coding\ShadowCode\design.md`) is not part of this spec: do not commit it, do not delete it, do not move it.
  - `git switch master`, `git pull --ff-only`, `git switch -c web/create-label`.
  - Restore the copied files over the master versions and append the missing log entries to `docs/kiro-log.md`; do not edit earlier entries. Stage only these files by name (never `git add -A` or `git add .`). Commit with `docs: carry over create-label spec, boundaries steering and log` (Decision 10).
  - Verify the bundle `/training/export/20261129-0c5d0ac/` read-only: `contract.json` SHA-256 is `4f4bf9a61127fcaa4865c851366e0099df94793db4c5e9063e968c99e12635a5`, `bundle_id` is `20261129-0c5d0ac`, `contract_version` is 3, MESSAGE_BITS 64, TILE_PX 384; `embedder.onnx` is 158,392,907 bytes and its SHA-256 equals `models.embedder.sha256`; `reader.onnx` bytes and SHA-256 equal `models.reader.*`; `samples/sample_01.png` … `sample_05.png` exist at 538 × 806 and `samples/manifest.json` exists; `embedder_fixtures/whole_label/` and `/training/export/demo-fixtures/synthetic/1001..1003/` exist.
  - If any check fails, stop and report the file, the expected and the found value to the user. Do not work around it.
  - Finish per Rule F (log entry in the `docs:` commit).
  - _Requirements: 23.2, 23.6, 23.8; Decisions 7, 10_

### Delivery_Group 1: Reader_Core and fixture tests

- [ ] 1. Copy the Web_Model_Copy and the Pre_Made_Labels
  - [~] 1.1 Copy the Web_Model_Copy and update `.gitattributes`
    - Copy `reader.onnx`, `contract.json` and `fixtures/` from `/training/export/20261129-0c5d0ac/` unchanged to `web/public/models/20261129-0c5d0ac/`. Do not copy `embedder.onnx`.
    - Write `web/src/reader/__tests__/bundle-manifest.json` (relative path, bytes, SHA-256 of every copied file, recorded from the Model_Bundle). The manifest lives outside the copy folder.
    - Confirm with `git check-ignore` that the root `.gitignore` does not ignore `web/public/models/**/*.onnx`.
    - Rewrite the comment in the root `.gitattributes`: `embedder.onnx` is committed through Git LFS under `/server/models/<bundle_id>/`; the Web_Model_Copy under `/web/public/models/<bundle_id>/` holds no `embedder.onnx`. Do not change the LFS rule itself.
    - Finish per Rule F (`web:`).
    - _Requirements: 1.2, 1.3, 1.8, 1.11_
  - [~] 1.2 Copy the Pre_Made_Labels
    - Copy `label.png` and `label.json` of `/training/export/demo-fixtures/synthetic/{1001,1002,1003}/` unchanged to `web/public/premade/{1001,1002,1003}/` (named exception of the boundaries steering).
    - Add their paths, bytes and SHA-256 to `web/src/reader/__tests__/bundle-manifest.json` under a separate `premade` key.
    - Finish per Rule F (`web:`).
    - _Requirements: 20.7, 25.1_
  - [~] 1.3 Write the Web_Copy_Test
    - `web/src/reader/__tests__/webCopy.test.ts`: every manifest file exists in `web/public/` with the recorded bytes and SHA-256; `reader.onnx` bytes and SHA-256 equal `models.reader.bytes` and `models.reader.sha256` of the copied `contract.json`; `contract.json` SHA-256 equals the pinned `4f4bf9a6…35a5`; no `embedder.onnx` exists under `web/public/models/`; Pre_Made_Label copies match the manifest.
    - When the bundle folder exists (`TILEMARK_BUNDLE_SRC`, default `../training/export/20261129-0c5d0ac`), also compare each copy byte for byte with the bundle file, and the Pre_Made_Labels with `../training/export/demo-fixtures/synthetic/<id>/`. In CI the bundle is absent and the manifest check alone runs.
    - Missing copies fail with the file path in the message.
    - Finish per Rule F (`web:`).
    - _Requirements: 1.2, 1.3, 1.9, 1.10, 25.1_

- [ ] 2. Build the pure Reader_Core parts
  - [~] 2.1 Add the ONNX Runtime Web dependency and the WASM copy step
    - Add `onnxruntime-web` pinned to 1.31.1 (MIT, the version measured in `design.md`) to `web/package.json` dependencies, and `pngjs` 7.0.0 (MIT) to devDependencies; update `package-lock.json` with `npm install`.
    - Write `web/scripts/copy-ort.mjs`: copies `node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.jsep.wasm` to `web/public/ort/`. Add `predev` and `prebuild` npm scripts that run it. Add `public/ort/` to `web/.gitignore`.
    - If `vite dev` breaks ort's file lookup, add `optimizeDeps: { exclude: ['onnxruntime-web'] }` to `web/vite.config.ts`.
    - Finish per Rule F (`web:`).
    - _Requirements: 13.4, 21.1, 23.3_
  - [~] 2.2 Implement `contract.ts`, `input.ts`, `average.ts` and `tiles.ts` in `web/src/reader/`
    - `parseContract(json)` returns the typed Contract subset of `design.md` (Data Models) and throws `ContractError` naming the value when MESSAGE_BITS ≠ 64 or TILE_PX ≠ 384; reads PX_PER_MM and PRINT_DPI from `embedding`.
    - `imageToInput(p)` as `docs/model-contract.md` defines; throws unless width = height = TILE_PX.
    - `averageLogits(list)` sorts each index's values and sums in float64 (order-independent), `logitsToBits(logits)` sets bit i when logit i > 0.
    - `wholeTileOrigins(art, tile)` returns the floor(w / T) × floor(h / T) origins row by row; `cropTile(label, x, y, tile)` returns a Pixels patch.
    - No imports from `/web/src/ui`, no DOM or camera APIs.
    - Finish per Rule F (`web:`).
    - _Requirements: 1.6, 1.7, 13.2, 13.3, 13.5, 13.6, 13.7, 13.10, 16.3, 16.4_
  - [ ]* 2.3 Write property test for reader input mapping
    - **Property 10: reader input index mapping**
    - `web/src/reader/__tests__/input.property.test.ts`, fast-check, `numRuns` ≥ 100, tag `Feature: create-label, Property 10: reader input index mapping`.
    - **Validates: Requirements 13.2, 13.3**
  - [ ]* 2.4 Write property test for averaging order
    - **Property 11: logit averaging is order-independent**
    - `web/src/reader/__tests__/average.property.test.ts`; generate lists of 1 to 8 Float32Arrays of length 64, including values near 0, and permutations.
    - **Validates: Requirements 13.6**
  - [ ]* 2.5 Write property test for averaging repetition
    - **Property 12: logit averaging is idempotent under repetition**
    - `web/src/reader/__tests__/average.repeat.property.test.ts`; k from 1 to 8, equal logits and equal bits.
    - **Validates: Requirements 13.5, 13.7**
  - [ ]* 2.6 Write property test for Whole_Tile selection
    - **Property 15: Whole_Tile selection count and containment**
    - `web/src/reader/__tests__/tiles.property.test.ts`; w, h in [1, 6000]; plus the example (538 × 806 at (169, 169)) → (169, 169), (169, 553).
    - **Validates: Requirements 16.3, 16.4**
  - [ ]* 2.7 Write unit tests for `parseContract`
    - `web/src/reader/__tests__/contract.test.ts`: the copied `contract.json` parses; MESSAGE_BITS 63 and TILE_PX 256 throw errors naming the value.
    - _Requirements: 1.6, 1.7_

- [ ] 3. Build the Reader_Core session and run Reader_Check_1
  - [~] 3.1 Implement `reader.ts` and `index.ts` in `web/src/reader/`
    - `createReaderCore(options)` as in `design.md` (Components, Reader_Core): the ORT module is passed in; tries each provider in `providers` in order with `executionProviders: [p]`, keeps the first that succeeds; never uses `webgl`; throws `ReaderLoadError` naming `reader.onnx` and the providers tried.
    - Input and output names come from the Contract. `readTile` runs once and decodes with `decodeMessage` from `web/src/codec/message.ts`; `readTiles` runs once per tile, then `averageLogits`, `logitsToBits`, `decodeMessage`.
    - Every run returns Run_Stats: `ms` from `performance.now()`, `provider` actually used, `multiThreaded` true only when provider is `wasm`, `numThreads` > 1 and `globalThis.crossOriginIsolated === true`.
    - `index.ts` re-exports the public API.
    - Finish per Rule F (`web:`).
    - _Requirements: 13.1, 13.4, 13.5, 13.10, 13.11, 13.12, 13.13, 13.14, 24.4_
  - [~] 3.2 Write the Reader_Check_1 test
    - `web/src/reader/__tests__/readerCheck1.test.ts`: for fixtures 01 to 05 in `web/public/models/20261129-0c5d0ac/fixtures/`, decode `NN_patch.png` with `pngjs`, run the Reader_Core through the Node build of `onnxruntime-web` on `wasm` with the model bytes, and require every logit within L / 1000 of the expected logit from `NN.json` (L = largest absolute expected logit of that fixture).
    - A missing `NN_patch.png` or `NN.json` fails naming the file.
    - Finish per Rule F (`web:`).
    - _Requirements: 13.8, 13.9_
  - [ ]* 3.3 Write unit tests for Run_Stats and load errors
    - `web/src/reader/__tests__/runStats.test.ts`: `ms` ≥ 0, `provider` is `wasm` in Node, `multiThreaded` false when `crossOriginIsolated` is not true (also with `numThreads` 4); a fake ORT whose session creation fails gives a `ReaderLoadError` naming `reader.onnx` and each provider tried.
    - _Requirements: 13.11, 13.12, 13.13, 13.14, 24.4_

- [~] 4. Write the Pre_Made_Label_Test (stop and report on failure)
  - `web/src/reader/__tests__/premade.test.ts`: for 1001, 1002, 1003 read `web/public/premade/<id>/label.png` and `label.json`; take each Whole_Tile position from `whole_tiles` as (round(x mm × PX_PER_MM), round(y mm × PX_PER_MM)) with PX_PER_MM from the Contract; crop TILE_PX × TILE_PX directly (no flatten step); read each tile separately with the Reader_Core; require each tile to decode to the folder's Product_ID; require `bundle_id` to equal the Bundle_ID or `reader_from.bundle_id`.
  - On failure the message names the label, the tile, the decoded result and the `bundle_id`.
  - IF the test fails: stop work on the Pre_Made_Labels, report the label, the decoded result and the `bundle_id` to the user, do not ship that label, and add no workaround.
  - Finish per Rule F (`web:`).
  - _Requirements: 25.2, 25.3, 25.4, 25.5, 25.6_

- [ ] 5. Add the site-root helper and the Reader benchmark to the measure page
  - [~] 5.1 Add `web/src/ui/siteRoot.ts` and the site-root meta tags
    - `siteRoot()` returns `new URL(meta.content, document.baseURI)` for `<meta name="tilemark-site-root">`. Add `content="./"` to `web/index.html` and `content="../"` to `web/measure/index.html`.
    - `ortWasmPaths()` returns `new URL('ort/', siteRoot()).href`; `modelUrl(file)` returns `new URL('models/20261129-0c5d0ac/' + file, siteRoot()).href`. Both are same-origin.
    - Finish per Rule F (`web:`).
    - _Requirements: 13.1, 21.1_
  - [~] 5.2 Implement the benchmark statistics function
    - `web/src/ui/benchStats.ts`: `benchStats(ms: number[])` returns `{ runs, each, median, mean, min, max }`. Pure, no DOM.
    - Finish per Rule F (`web:`).
    - _Requirements: 24.3; Decision 8_
  - [ ]* 5.3 Write unit tests for `benchStats`
    - `web/src/ui/__tests__/benchStats.test.ts`: odd and even counts, median and mean on known lists, empty list rejected.
    - _Requirements: 24.3; Decision 8_
  - [~] 5.4 Extend the measure page with a Reader benchmark section
    - Read `web/measure/index.html` and `web/src/ui/measure.ts` first. Add a section "Reader benchmark" with buttons "Run 20 × (webgpu, else wasm)" and "Run 20 × (wasm)". Put the logic in a new module `web/src/ui/readerBench.ts` imported by `measure.ts`; the bench must work when the camera is denied or missing.
    - Load `reader.onnx` and `contract.json` from the Web_Model_Copy with `modelUrl`, import `onnxruntime-web/webgpu`, set `ort.env.wasm.wasmPaths = ortWasmPaths()` and `numThreads = crossOriginIsolated ? min(4, hardwareConcurrency) : 1`. Decode `fixtures/01_patch.png` from the Web_Model_Copy to RGBA (canvas, `colorSpaceConversion: 'none'`).
    - Run the Reader_Core 20 times on that tile, after session creation. Show the session-create ms, each run's ms, median and mean (`benchStats`), the Execution_Provider from Run_Stats, `numThreads`, `crossOriginIsolated`, `multiThreaded`, and whether the decoded Product_ID matches the fixture's id.
    - Layout readable on a phone: large monospace text, one value per line, no horizontal scroll.
    - Finish per Rule F (`web:`).
    - _Requirements: 13.4, 13.12, 13.13, 13.14, 21.1, 24.1, 24.3, 24.4, 24.5, 24.6; Decision 8_

- [~] 6. Checkpoint: Delivery_Group 1
  - In `/web`: `npm test` and `npm run build` pass; the Message_Codec property tests still pass; `dist/measure/index.html` loads the Reader benchmark in `vite preview` without errors in the browser console when checked by the user.
  - Ensure all tests pass, ask the user if questions arise.
  - Finish per Rule F (`web:`).
  - _Requirements: 23.7, 23.9_

### Delivery_Group 2: Label_Server with Samples

- [ ] 7. Set up `/server`, the Server_Model_Copy and the Sample_Folder
  - [~] 7.1 Copy the Server_Model_Copy through Git LFS
    - Copy every file of `/training/export/20261129-0c5d0ac/` unchanged to `server/models/20261129-0c5d0ac/`.
    - Add `!server/models/**/*.onnx` to the root `.gitignore` (no other pattern changes). Check with `git check-attr filter server/models/20261129-0c5d0ac/embedder.onnx` that it routes to LFS, and that `git lfs ls-files` lists it after `git add`.
    - Write `server/tests/bundle_manifest.json` (relative path, bytes, SHA-256 of every file, from the Model_Bundle).
    - Finish per Rule F (`server:`).
    - _Requirements: 1.1, 1.8_
  - [~] 7.2 Copy the Samples
    - Copy `embedder_fixtures/whole_label/artwork.png` to `server/samples/sample-1.png`; copy `samples/sample_01.png` … `sample_05.png` and `samples/manifest.json` unchanged to `server/samples/` with their names.
    - Add these six PNG files and `manifest.json` (bytes, SHA-256, bundle source path) to `server/tests/bundle_manifest.json` under a `samples` key.
    - Finish per Rule F (`server:`).
    - _Requirements: 5.1; Decision 7_
  - [~] 7.3 Implement `config.py`, `contract.py` and `model_check.py` in `server/app/`
    - Add `server/requirements.txt` (onnxruntime 1.32.0, numpy 2.5.x, Pillow 13.0.0, starlette 1.10.0, uvicorn 0.55.0, python-multipart 0.0.34; re-check that each version exists on PyPI and its licence), `server/requirements-dev.txt` (pytest, httpx), `server/pytest.ini`, `server/app/__init__.py`.
    - `config.py`: named limits from `design.md` (`MAX_UPLOAD_BYTES`, `MAX_IMAGE_SIDE`, `MIN_IMAGE_SIDE`, `MAX_BODY_BYTES`, `UPLOAD_DECODE_SLOTS = 1`, `UPLOAD_SUPPORT = False`), `SAMPLE_ID_RE = r"^[a-z0-9_-]{1,64}$"` (Decision 7), env `ALLOWED_ORIGINS` (comma-separated; unset gives an empty list and a log warning), `TILEMARK_BUNDLE_DIR`, `SAMPLES_DIR`.
    - `contract.py`: `load_contract` reads MESSAGE_BITS, TILE_PX, PX_PER_MM, PRINT_DPI, model names, tolerances; raises `ContractError` naming the value when MESSAGE_BITS ≠ 64 or TILE_PX ≠ 384.
    - `model_check.py`: stdlib only; runnable as `python -m app.model_check <bundle_dir>`; detects the Git LFS pointer (`version https://git-lfs.github.com/spec/v1`) with the message to run `git lfs install` and `git lfs pull`; compares bytes and SHA-256 with `models.embedder.*`; errors name the file, expected and found values; exit code 1 on failure.
    - Finish per Rule F (`server:`).
    - _Requirements: 1.4, 1.5, 1.6, 1.7, 9.4, 11.1, 12.2, 23.3_
  - [~] 7.4 Write the copy byte-identity tests
    - `server/tests/test_copies.py`: every manifest file in `server/models/20261129-0c5d0ac/` and `server/samples/` exists with the recorded bytes and SHA-256; when the bundle folder exists (`TILEMARK_BUNDLE_SRC`, default `../training/export/20261129-0c5d0ac`), each copy equals the bundle file byte for byte (samples against `samples/` and `embedder_fixtures/whole_label/artwork.png`). Missing files fail with the path.
    - Finish per Rule F (`server:`).
    - _Requirements: 1.1, 5.1; Decision 7_
  - [ ]* 7.5 Write unit tests for `model_check` and `contract`
    - `server/tests/test_model_check.py`: correct file passes; a 1-byte-changed temp copy fails naming expected and found SHA-256; a wrong size fails; an LFS pointer file fails with the `git lfs pull` message; a contract with MESSAGE_BITS 63 or TILE_PX 256 raises naming the value.
    - _Requirements: 1.4, 1.5, 1.7, 12.2_

- [ ] 8. Implement the pure square pipeline
  - [~] 8.1 Implement `server/app/pipeline.py`
    - `square_grid`, `cut_squares` (edge padding by clamping to the last column and row), `paste_squares`, `to_input` (value / 255, RGB, NCHW, float32), `to_u8` (`floor(clip(v, 0, 1) × 255 + 0.5)`), `mark_artwork(art, bits, run, tile)` with an injected run function and one run per square, each run on its own square.
    - Pure NumPy, no ORT import.
    - Finish per Rule F (`server:`).
    - _Requirements: 2.7, 6.1, 6.3, 6.4, 6.5, 6.6, 6.7_
  - [ ]* 8.2 Write seeded property test for the square grid
    - **Property 3: square grid count and one run per square**
    - `server/tests/test_prop_grid.py`: `numpy.random.default_rng(<fixed seed>)`, ≥ 100 parametrised (w, h) in [1, 6000], counted fake run; plus the example 538 × 806 → 6 runs. Print seed and case index on failure. Tag `Feature: create-label, Property 3: square grid count and one run per square`.
    - **Validates: Requirements 6.1, 6.2**
  - [ ]* 8.3 Write seeded property test for edge padding
    - **Property 4: edge padding clamps to the border pixel**
    - `server/tests/test_prop_padding.py`, fixed seed, ≥ 100 small random u8 artworks (sizes 1 to 1000 to keep run time low).
    - **Validates: Requirements 6.4**
  - [ ]* 8.4 Write seeded property test for cut and paste
    - **Property 5: cut then paste reproduces the artwork**
    - `server/tests/test_prop_cut_paste.py`, fixed seed, ≥ 100 cases, identity run function.
    - **Validates: Requirements 6.3, 6.5**
  - [ ]* 8.5 Write seeded property test for 8-bit conversion
    - **Property 6: 8-bit to input and back is the identity**
    - `server/tests/test_prop_u8.py`, fixed seed, ≥ 100 random u8 squares; check NCHW index mapping.
    - **Validates: Requirements 6.7**

- [ ] 9. Implement the layout, PNG writer, Embedder session and Sample loader
  - [~] 9.1 Implement `server/app/layout.py`
    - `load_layout(label_json, px_per_mm)` derives the Label_Layout (876 × 1144, origin (169, 169), 538 × 806, marker boxes at round(centre × PX_PER_MM) − 54, Whole_Tiles).
    - `load_surround(label_png, layout)` loads the Whole_Label_Fixture's `label.png` from the Server_Model_Copy, checks 876 × 1144 RGB, every pixel outside the artwork rectangle and outside the 4 marker squares is (255, 255, 255), and each marker square holds only 0 and 255; raises on failure.
    - `compose_label(surround, marked_art, layout)` copies the surround and overwrites rows 169 to 974, columns 169 to 706.
    - Finish per Rule F (`server:`).
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5, 7.6_
  - [ ]* 9.2 Write seeded property test for the surround
    - **Property 7: the label surround is preserved outside the artwork**
    - `server/tests/test_prop_surround.py`, fixed seed, ≥ 100 random marked artworks of 538 × 806.
    - **Validates: Requirements 7.6**
  - [~] 9.3 Implement `server/app/png.py`
    - `encode_label_png(label, bundle_id, print_dpi)`: 8-bit RGB PNG with `dpi=(PRINT_DPI, PRINT_DPI)` and a `tEXt` chunk `tilemark-bundle-id`.
    - Finish per Rule F (`server:`).
    - _Requirements: 7.7_
  - [ ]* 9.4 Write unit test for the PNG chunks
    - `server/tests/test_png.py`: parse the chunks; colour type 2, bit depth 8, pHYs 7680 × 7680 unit 1, `tEXt` holds the Bundle_ID.
    - _Requirements: 7.7_
  - [~] 9.5 Implement `server/app/embedder.py`
    - ORT CPU session (`intra_op_num_threads = 2`, `inter_op_num_threads = 1`), input and output names from the Contract, a run counter, one `asyncio.Lock` per process around the marking of one label, runs in a worker thread (`anyio.to_thread.run_sync`).
    - Finish per Rule F (`server:`).
    - _Requirements: 6.8, 9.5_
  - [~] 9.6 Implement `server/app/samples.py`
    - At start-up list the `.png` files in the Sample_Folder; ignore every non-PNG file (`manifest.json` included); keep PNGs of exactly 538 × 806 as RGB arrays keyed by the file name without extension; log name and size of any PNG of another size and leave it out; Samples are never passed through the Artwork_Fit.
    - Finish per Rule F (`server:`).
    - _Requirements: 4.6, 4.7, 5.2, 5.3; Decision 7_
  - [~] 9.7 Write the Sample listing test
    - `server/tests/test_samples.py`: the list is exactly `sample-1`, `sample_01`, `sample_02`, `sample_03`, `sample_04`, `sample_05`; `manifest.json` is not a Sample; a temp folder with an extra 538 × 806 PNG adds its Sample_ID without code change; a PNG of another size is left out and logged.
    - Finish per Rule F (`server:`).
    - _Requirements: 4.7, 5.2, 5.3, 5.6, 5.7; Decision 7_

- [ ] 10. Implement the request reader and the app
  - [~] 10.1 Implement `server/app/request.py`
    - Capped body read (413 when `Content-Length` or the streamed count passes `MAX_BODY_BYTES`), in-memory `python_multipart` parsing (nothing written to disk), `parse_bits` (`^[01]{64}$` → float32 [1, 64]), validation order of `design.md`, `SAMPLE_ID_RE` `^[a-z0-9_-]{1,64}$` checked before any lookup, Samples looked up only in the in-memory dictionary, 404 naming an unknown Sample_ID, 400 "uploads are not supported" while `UPLOAD_SUPPORT` is False. Errors are `ApiError(status, message, field)`.
    - Finish per Rule F (`server:`).
    - _Requirements: 2.1, 2.3, 2.4, 2.5, 2.6, 2.7, 2.9, 9.1, 9.2; Decision 7_
  - [ ]* 10.2 Write seeded property test for `parse_bits`
    - **Property 1: bits string round-trips to the Embedder input**
    - `server/tests/test_prop_bits.py`, fixed seed, ≥ 100 valid and ≥ 100 invalid strings (wrong lengths, other characters, unicode digits).
    - **Validates: Requirements 2.3, 2.7**
  - [ ]* 10.3 Write seeded property test for the Sample_ID gate
    - **Property 2: Sample_ID syntax gate**, with the pattern `^[a-z0-9_-]{1,64}$` of Decision 7
    - `server/tests/test_prop_sample_id.py`, fixed seed, ≥ 100 strings including `..`, `/`, `\`, upper case, unicode, length 65; check the gate with a file-system spy (for example a patched `open` and `Path.open` that fail the test if called).
    - **Validates: Requirements 2.6; Decision 7**
  - [~] 10.4 Implement `server/app/main.py`
    - Starlette app; lifespan runs `check_embedder`, `load_contract`, layout and surround load, Sample load and session load before serving (process exits on any failure).
    - `GET /health` → `{"status": "ok", "bundle_id", "samples", "uploads": false}`.
    - `POST /label` → 200 `image/png` with `X-Tilemark-Bundle-Id` and `Cache-Control: no-store`; JSON errors; catch-all 500 `{"error": "internal error"}`.
    - `CORSMiddleware` as in `design.md` (methods GET and POST, `expose_headers=['X-Tilemark-Bundle-Id']`, no credentials).
    - One JSON log line per Label_Request with status, ms, source kind and upload byte count only.
    - Finish per Rule F (`server:`).
    - _Requirements: 1.4, 1.5, 2.2, 2.8, 9.3, 10.1, 10.2, 10.3, 11.1, 11.2, 11.3_
  - [ ]* 10.5 Write endpoint unit tests
    - `server/tests/test_endpoints.py` with Starlette `TestClient`: health shape and Sample list; `sample-1` and `sample_03` return a PNG of 876 × 1144; each 400/404 branch names its field; a body over `MAX_BODY_BYTES` gives 413; an `artwork` part gives 400 "uploads are not supported"; CORS header equals an allowed Origin and is absent for another Origin; a forced internal error gives JSON 500 with CORS headers; the log line holds only the four fields.
    - _Requirements: 2.2, 2.3, 2.4, 2.5, 2.6, 2.8, 2.9, 9.3, 10.1, 10.3, 11.2, 11.3_
  - [ ]* 10.6 Write seeded robustness test for responses
    - `server/tests/test_prop_responses.py`, fixed seed, ≥ 100 generated multipart field combinations (missing, duplicated, random bytes); every response is 200 PNG or 4xx/5xx with a JSON body.
    - _Requirements: 2.8_

- [~] 11. Write the Server_Fixture_Tests
  - `server/tests/test_fixtures.py`, reading from `server/models/20261129-0c5d0ac/` or from `TILEMARK_BUNDLE_DIR` when set; tolerance values from the Contract and each fixture's JSON.
  - Tile_Fixtures 01 to 03: run `to_input`, the Embedder with the `bits` of `NN.json`, `to_u8`; pass when within Embedder_Tolerance of `NN_marked.png`.
  - Whole_Label_Fixture: `POST /label` with `artwork.png` as a Sample and the `bits` of `fixture.json`; inside the artwork within Embedder_Tolerance of `label.png`; every pixel outside equal to `label.png`; Embedder run count equals `embedder_runs` (6).
  - A missing fixture file fails naming the file.
  - Finish per Rule F (`server:`).
  - _Requirements: 6.2, 8.1, 8.2, 8.3, 8.4, 8.5, 8.6, 8.7_

- [ ] 12. Add the container files and the server README sections
  - [~] 12.1 Write the Dockerfile and ignore files
    - `server/Dockerfile` as outlined in `design.md` (Python 3.12 slim, `python -m app.model_check models/20261129-0c5d0ac` right after copying the models, non-root user, `uvicorn … --workers 1 --no-access-log`); `server/.dockerignore` and `server/.gcloudignore` (`tests/`, `.venv/`, `__pycache__/`, `.pytest_cache/`). No secrets; the only env var is `ALLOWED_ORIGINS`.
    - Kiro may run `docker build` locally if Docker is installed; it never pushes or deploys.
    - Finish per Rule F (`server:`).
    - _Requirements: 9.4, 12.1, 12.2_
  - [~] 12.2 Write the README server sections and Deploy_Commands
    - In `README.md`: local server install, test and run commands with `ALLOWED_ORIGINS` and `TILEMARK_BUNDLE_DIR`; the model file section (Git LFS, `git lfs install`, `git lfs pull`, byte-identical copy checked by size and SHA-256 at start); the Deploy_Commands of `design.md` for PowerShell and bash, tests first and stop on failure, `--min-instances 0 --max-instances 2 --memory 2Gi --cpu 2 --cpu-boost --concurrency 4 --timeout 120 --allow-unauthenticated`, `ALLOWED_ORIGINS=https://tiennguyentony.github.io`; the user runs them with their own credentials; CORS limits only browsers and the server is public to other clients; Cloud Run's platform request log still records requests; the Docker alternative.
    - State "Label_Server URL: known after the first deploy".
    - Finish per Rule F (`docs:`).
    - _Requirements: 11.4, 11.5, 12.3, 12.4, 12.5, 12.6, 12.7, 22.1, 22.3, 22.4, 22.5; Decision 2_

- [~] 13. Checkpoint: Delivery_Group 2
  - `npm test` and `npm run build` pass in `/web`; `python -m pytest -q` passes in `/server`; the site still works.
  - Tell the user that the Label_Server is ready to deploy with the README's Deploy_Commands, and ask them to measure the Cold_Start_Time (time from a request to a Label_Server with zero instances until `/health` answers) and, if possible, the time of one warm `POST /label`. Do not wait for the answer: group 3 continues with the placeholders (Decision 9); the measured values are applied by task 14 when the user reports them.
  - Ensure all tests pass, ask the user if questions arise.
  - Finish per Rule F (`server:`).
  - _Requirements: 23.9_

### Delivery_Group 3: Create_Screen, Self_Check, Result_View, Fragment and fallback

- [ ] 15. Add the create configuration and Product_ID and Product_Name logic
  - [~] 15.1 Implement `web/src/ui/create/config.ts`
    - `SELF_CHECK_THRESHOLD = 2` (Decision 1) with `parseSelfCheckThreshold` (integer in [1, number of Whole_Tiles]); `MAX_CREATE_ATTEMPTS = 3`; `WAKE_TIMEOUT_MS = 30_000 // unmeasured`; `WAKING_UP_AFTER_MS = 2_000`; `LABEL_TIME_MS = 20_000 // unmeasured`; `LABEL_REQUEST_TIMEOUT_MS = WAKE_TIMEOUT_MS + LABEL_TIME_MS`; `MAX_PRODUCT_NAME_LENGTH = 60`; `PRE_MADE_IDS = [1001, 1002, 1003]`; `SCANNER_PATH = './'` with a comment that the future scanner route must keep the Fragment (Decision 5); `serverUrl()` reads `import.meta.env.VITE_LABEL_SERVER_URL`, accepts `https://` or `http://localhost:<port>`, returns null otherwise.
    - Add `web/.env.example` with `VITE_LABEL_SERVER_URL=` empty; no Label_Server URL in source code.
    - Finish per Rule F (`web:`).
    - _Requirements: 16.5, 17.7, 20.9, 20.11, 21.3; Decisions 1, 3, 4, 5, 9_
  - [~] 15.2 Implement `productId.ts` and `productName.ts` in `web/src/ui/create/`
    - `pickProductId(nextU32)` draws until the value is not 0, 1001, 1002 or 1003 and returns it unchanged; bits come only from `encodeMessage`.
    - `validateProductName(raw)` trims, counts code points, accepts 1 to 60, rejects names that are not well-formed UTF-16; returns the trimmed name or an error that states the accepted length.
    - Finish per Rule F (`web:`).
    - _Requirements: 14.1, 14.2, 14.3, 14.4, 14.5, 15.3, 15.4_
  - [ ]* 15.3 Write property test for Product_ID choice
    - **Property 13: Product_ID is always allowed and otherwise unchanged**
    - `web/src/ui/create/__tests__/productId.property.test.ts`, fast-check, ≥ 100 runs, sequences that start with forbidden values.
    - **Validates: Requirements 14.2, 14.3, 14.4**
  - [ ]* 15.4 Write property test for the codec round-trip of chosen IDs
    - **Property 14: chosen Product_ID round-trips through the codec**
    - `web/src/ui/create/__tests__/productIdCodec.property.test.ts`.
    - **Validates: Requirements 14.6**
  - [ ]* 15.5 Write unit tests for Product_Name validation
    - `web/src/ui/create/__tests__/productName.test.ts`: white-space only, 60 and 61 code points, emoji counted as one, lone surrogate rejected, trimming.
    - _Requirements: 15.3, 15.4_

- [ ] 16. Implement the Fragment_Codec and the Session_Catalog
  - [~] 16.1 Implement `web/src/ui/fragment.ts`
    - `formatFragment(id, name)` and `parseFragment(hash)` as in `design.md` (Components, Fragment_Codec); type imports only.
    - Finish per Rule F (`web:`).
    - _Requirements: 18.1, 18.2, 18.3, 18.4, 18.5, 18.6_
  - [ ]* 16.2 Write property test for the Fragment round-trip
    - **Property 17: Fragment round-trips**
    - `web/src/ui/__tests__/fragment.property.test.ts`; names with unicode, `&`, `=`, `#`, `%`, `+`, spaces; ids over the full range [1, 2³² − 1].
    - **Validates: Requirements 18.2**
  - [ ]* 16.3 Write property test for parser totality
    - **Property 18: the Fragment parser is total**
    - `web/src/ui/__tests__/fragment.total.property.test.ts`; arbitrary strings and malformed percent escapes.
    - **Validates: Requirements 18.5**
  - [ ]* 16.4 Write edge-case unit tests for the Fragment_Codec
    - `web/src/ui/__tests__/fragment.test.ts`: missing id, `id=0`, `id=01`, `id=+1`, `id= 1`, `id=4294967296`, duplicate keys, empty or missing name, bad escape, 61-code-point name all return null.
    - _Requirements: 18.3, 18.4_
  - [~] 16.5 Implement `web/src/ui/sessionCatalog.ts`
    - `buildSessionCatalog(base, hash)` copies the base, adds the parsed id and name, removes the Reserved_ID; no persistent storage; no change to Confirmation_Count or the consecutive-match rule.
    - Finish per Rule F (`web:`).
    - _Requirements: 19.1, 19.2, 19.3, 19.4, 19.5, 19.6_
  - [ ]* 16.6 Write property test for the Session_Catalog
    - **Property 19: Session_Catalog adds only, keeps the base, and excludes the Reserved_ID**
    - `web/src/ui/__tests__/sessionCatalog.property.test.ts`; base catalogs that include 0; hashes valid and invalid.
    - **Validates: Requirements 19.1, 19.2, 19.3, 19.4**

- [ ] 17. Implement the Self_Check, the label client and the create flow
  - [~] 17.1 Implement `web/src/ui/create/selfCheck.ts`
    - `selfCheck(label, layout, reader, productId, threshold)` crops each Whole_Tile from `wholeTileOrigins`, calls `reader.readTile` per tile, counts `decoded?.id === productId`, returns `{ passed, total, pass, stats }`.
    - Finish per Rule F (`web:`).
    - _Requirements: 16.1, 16.2, 16.3, 16.4, 16.6_
  - [~] 17.2 Implement `web/src/ui/create/labelClient.ts`
    - `checkHealth(serverUrl, timers)` aborts at `WAKE_TIMEOUT_MS` and calls `onSlow()` after `WAKING_UP_AFTER_MS`.
    - `requestLabel(serverUrl, bits, sampleId, timers)` sends `FormData` (`bits` as 64 characters, `sample_id`) with no custom headers, aborts at `LABEL_REQUEST_TIMEOUT_MS` (Decision 4), returns `{ ok: true, png, bundleId }` from `X-Tilemark-Bundle-Id`, `{ ok: false, status, message }` for 4xx, and throws `Unreachable` with reason `timeout`, `network` or `server-error` for timeouts, network errors and 5xx.
    - The only module that calls the Label_Server. Timers and `fetch` are injected for tests.
    - Finish per Rule F (`web:`).
    - _Requirements: 15.7, 20.1, 20.2, 20.3, 21.2; Decision 4_
  - [~] 17.3 Implement `web/src/ui/create/createFlow.ts`
    - `runCreate(sampleId, deps, cfg)` as in `design.md` (Create flow): up to `MAX_CREATE_ATTEMPTS`, fresh Product_ID per attempt, `onAttempt(k, of)`; outcomes `shown`, `too-plain`, `client-error` (stops on 4xx), `unreachable` (timeout, network, 5xx, no Server_URL).
    - Add `healthGate.ts`: a small state holder that reports "waking up" for a pending request only until the page's first Health_Endpoint 200, and "Making your label (attempt k of 3)" for label requests after that (Decision 4).
    - Finish per Rule F (`web:`).
    - _Requirements: 14.1, 15.6, 15.8, 16.6, 16.7, 16.8, 16.9, 20.2, 20.3, 20.5; Decisions 1, 4_
  - [ ]* 17.4 Write property test for self-check and retry
    - **Property 16: self-check and retry decide show, retry and give-up**
    - `web/src/ui/create/__tests__/createFlow.property.test.ts`; scripted per-tile outcomes with a fake reader and fake server; threshold 2.
    - **Validates: Requirements 16.2, 16.6, 16.7**
  - [~] 17.5 Write the unit test for label-request timeouts and fallback (Decision 4)
    - `web/src/ui/create/__tests__/labelTimeout.test.ts` with Vitest fake timers and a fake `fetch`:
      - `LABEL_REQUEST_TIMEOUT_MS === WAKE_TIMEOUT_MS + LABEL_TIME_MS`;
      - a label request still pending at `WAKE_TIMEOUT_MS` is not aborted; one pending at `LABEL_REQUEST_TIMEOUT_MS` is aborted and `runCreate` returns `unreachable` with reason `timeout`;
      - a network error on a label request returns `unreachable` with reason `network`, and the screen state built from it offers the Pre_Made_Labels exactly as the health-check unreachable state does (same state kind and same offered ids);
      - the health request aborts at `WAKE_TIMEOUT_MS`;
      - "waking up" appears after 2 s only before the first Health_Endpoint 200; after it, a slow label request shows "Making your label (attempt k of 3)".
    - Finish per Rule F (`web:`).
    - _Requirements: 20.2, 20.3, 20.8, 20.11, 20.12, 20.13; Decision 4_

- [ ] 18. Build the Create_Screen
  - [~] 18.1 Copy the sample previews and write their test
    - Copy the 6 Sample PNG files unchanged to `web/public/samples/` (`sample-1.png` from `embedder_fixtures/whole_label/artwork.png`, `sample_01.png` … `sample_05.png` from `samples/`); add them to `web/src/reader/__tests__/bundle-manifest.json` under a `samples` key.
    - `web/src/ui/create/samples.ts` lists the 6 Sample_IDs with `sample-1` first as default.
    - `web/src/ui/create/__tests__/samples.test.ts`: each preview matches the manifest; byte-identical to the bundle file when the bundle exists; `samples.ts` holds exactly the 6 ids with `sample-1` default.
    - Finish per Rule F (`web:`).
    - _Requirements: 5.4, 5.5, 5.8; Decision 7_
  - [~] 18.2 Implement `premade.ts` and `decodePng.ts` in `web/src/ui/create/`
    - `premade.ts` lists 1001, 1002, 1003 with URLs under `premade/` from `siteRoot()`, name and `bundle_id` loaded from each `label.json`.
    - `decodePng.ts` uses `createImageBitmap(blob, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' })`, a canvas without smoothing and `getImageData`.
    - Finish per Rule F (`web:`).
    - _Requirements: 16.1, 20.4, 20.6, 20.7_
  - [~] 18.3 Implement the create page entry and screen
    - `web/create/index.html` with `<meta name="tilemark-site-root" content="../">`; add `create: resolve(import.meta.dirname, 'create/index.html')` to `web/vite.config.ts`.
    - `web/src/ui/create/createScreen.ts` renders the `CreateScreenState` of `design.md`: Sample choices with previews (offered = static list ∩ health `samples`, static list before the answer), no upload control, Product_Name field with the accepted length shown, Create disabled while invalid or while attempts run, attempt k of 3, "waking up" with "skip the wait", unreachable and no-Server_URL states offering the Pre_Made_Labels labelled "pre-made", too-plain message suggesting a sample or a busier picture, 4xx message with Create re-enabled.
    - `web/src/ui/create/main.ts` wires DOM, `crypto.getRandomValues`, `fetch`, `checkHealth` on open, and starts loading the Reader_Core at the same time (providers `['webgpu', 'wasm']` when `navigator.gpu` exists, else `['wasm']`; `wasmPaths` from `ortWasmPaths()`). A Reader_Core load error is shown separately from the server state.
    - Finish per Rule F (`web:`).
    - _Requirements: 5.4, 5.5, 15.1, 15.2, 15.3, 15.4, 15.6, 15.7, 15.8, 16.8, 16.9, 20.1, 20.2, 20.3, 20.4, 20.5, 20.8, 21.1_
  - [ ]* 18.4 Write unit tests for the screen state
    - `web/src/ui/create/__tests__/createScreenState.test.ts` on the pure state transitions: Create disabled for invalid names and during attempts; 4xx re-enables; no Server_URL gives the unreachable state with Pre_Made_Labels; the offered Samples are the intersection of the static list and the health list.
    - _Requirements: 15.4, 15.6, 15.8, 20.5_

- [ ] 19. Build the Result_View
  - [~] 19.1 Implement `qr.ts` and `resultView.ts` in `web/src/ui/create/`
    - Add `qrcode-generator` 2.0.4 (MIT) to dependencies. `scannerUrl(id, name)` returns `new URL(SCANNER_PATH, siteRoot()).href + formatFragment(id, name)`; `qrSvg(text)` uses error correction level M.
    - `downloadName(productId, bundleId)` returns `tilemark-<productId>-<bundleId>.png`.
    - `resultView.ts`: the chosen Sample and the Marked_Label side by side; Product_ID and Product_Name; download of the server's Blob unchanged through an object URL (Pre_Made_Labels: the committed `label.png` and their `label.json` `bundle_id`); full screen with `requestFullscreen()`, `object-fit: contain`, `image-rendering: pixelated`; the QR code; a "pre-made" label for Pre_Made_Labels.
    - Finish per Rule F (`web:`).
    - _Requirements: 17.1, 17.2, 17.3, 17.4, 17.5, 17.6, 20.4, 20.6_
  - [ ]* 19.2 Write unit tests for the result helpers
    - `web/src/ui/create/__tests__/result.test.ts`: `downloadName` carries the Product_ID and Bundle_ID; the QR payload equals `scannerUrl(id, name)`; the downloaded Blob is the same object as the response Blob.
    - _Requirements: 17.2, 17.3, 17.5_

- [~] 20. Make sure the Scanner_URL keeps its Fragment (Decision 5)
  - `web/src/ui/create/__tests__/scannerUrl.test.ts`:
    - for base URLs `https://tiennguyentony.github.io/ShadowCode/create/` and `http://localhost:5173/create/`, `scannerUrl(id, name)` resolves `SCANNER_PATH` to the site root and ends with `formatFragment(id, name)`; `new URL(result).hash` parses back with `parseFragment` to the same id and name (fast-check over ids and names, ≥ 100 runs);
    - a static check over `web/index.html`, `web/src/main.ts` and every module they import (the site entry at `SCANNER_PATH`), and over any `web/public/404.html` or redirect script if one exists: no `location.replace`, `location.assign`, `location.href =`, `history.replaceState` or `history.pushState` call unless the same expression carries `location.hash`; the test lists the files it checked so a new entry or redirect is not missed;
    - `SCANNER_PATH` is defined only in `config.ts`.
  - Add to `README.md` (web section) and to the `SCANNER_PATH` comment: the scanner spec's route must keep `location.hash`; any redirect or base-path normalisation must append the hash.
  - Finish per Rule F (`web:` for the test and the comment, `docs:` for the README).
  - _Requirements: 17.5, 17.7, 17.8, 18.2; Decision 5_

- [ ] 21. Wire CI, module isolation and the README
  - [~] 21.1 Pass the Server_URL to the web build
    - In `.github/workflows/deploy-web.yml` add `env: VITE_LABEL_SERVER_URL: ${{ vars.LABEL_SERVER_URL }}` to the `npm run build` step; keep `actions/checkout` without `lfs: true`.
    - Finish per Rule F (`web:`).
    - _Requirements: 20.5, 21.3_
  - [~] 21.2 Write the module isolation test
    - `web/src/ui/__tests__/isolation.test.ts`, following `message.isolation.test.ts`: `web/src/reader/**`, `web/src/codec/**`, `web/src/ui/fragment.ts` and `web/src/ui/sessionCatalog.ts` do not import `labelClient` (directly or transitively); the Reader_Core imports nothing from `web/src/ui`; `fragment.ts` and `sessionCatalog.ts` import no UI, DOM or camera modules; no file under `web/src` contains a hard-coded Label_Server URL (`run.app` or any `https://` URL other than the Site_Origin in comments).
    - Finish per Rule F (`web:`).
    - _Requirements: 13.10, 18.6, 21.2, 21.3_
  - [~] 21.3 Complete the README web sections
    - Live site URL `https://tiennguyentony.github.io/ShadowCode/` and Create_Route; Label_Server URL marked as known after the first deploy (or the URL the user reports); local web install, test and run commands with `VITE_LABEL_SERVER_URL`; `LABEL_REQUEST_TIMEOUT_MS`, `LABEL_TIME_MS` (20 s) and Wake_Timeout (30 s) with their "unmeasured" marks; setting the `LABEL_SERVER_URL` repository variable.
    - Finish per Rule F (`docs:`).
    - _Requirements: 20.9, 22.1, 22.2, 22.4_

- [~] 22. Checkpoint: Delivery_Group 3
  - `npm test` and `npm run build` pass in `/web` (`dist/create/index.html` exists); `python -m pytest -q` passes in `/server`; the main page and the measure page still work.
  - Ensure all tests pass, ask the user if questions arise.
  - Finish per Rule F (`web:`).
  - _Requirements: 23.7, 23.9_

### Delivery_Group 4: Uploads (optional; the user may skip this whole group)

Every sub-task of this group is marked `*` (optional). Top-level tasks cannot carry `*` in this format; tasks 23 to 26 run only if the user chooses to do Delivery_Group 4.

- [ ] 23. Implement upload decoding and the Artwork_Fit (optional)
  - [ ]* 23.1 Implement `server/app/uploads.py`
    - Sniff the format from content with `Image.open(..., formats=['PNG', 'JPEG'])` (415 otherwise); check width and height against `MAX_IMAGE_SIDE` (413) and `MIN_IMAGE_SIDE` (400) before `load()`; `Image.MAX_IMAGE_PIXELS = MAX_IMAGE_SIDE²`; EXIF transpose; composite transparency onto white; RGB; Artwork_Fit (scale `max(538 / w, 806 / h)` with Lanczos, centre crop, identity for 538 × 806); every Pillow error maps to 415; an `asyncio.Semaphore(UPLOAD_DECODE_SLOTS)` around decode and fit (Decision 2).
    - Finish per Rule F (`server:`).
    - _Requirements: 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 4.1, 4.2, 4.3, 4.4, 4.5; Decision 2_
  - [ ]* 23.2 Write seeded property test for upload decoding
    - **Property 8: upload decoding never raises (Delivery_Group 4)**
    - `server/tests/test_prop_upload_decode.py`, fixed seed, ≥ 100 random, truncated and corrupted PNG/JPEG byte strings.
    - **Validates: Requirements 3.7**
  - [ ]* 23.3 Write seeded property test for the Artwork_Fit
    - **Property 9: Artwork_Fit size, scale and centre (Delivery_Group 4)**
    - `server/tests/test_prop_artwork_fit.py`, fixed seed, ≥ 100 sizes in [64, 6000] (small synthetic images to keep run time low), plus the identity case.
    - **Validates: Requirements 4.2, 4.3, 4.4, 4.5**
  - [ ]* 23.4 Write unit tests for upload checks
    - `server/tests/test_uploads.py`: non-image with a `.png` name gives 415; PNG declared as `text/plain` is accepted; 6001-px side gives 413 without pixel decode; 63-px side gives 400; EXIF orientation 6 is applied; a transparent pixel becomes white.
    - _Requirements: 3.2, 3.3, 3.4, 3.5, 3.6_

- [ ] 24. Enable uploads on the Label_Endpoint (optional)
  - [ ]* 24.1 Turn on Upload_Support in `request.py`, `config.py` and `main.py`
    - `UPLOAD_SUPPORT = True`; `artwork` part over `MAX_UPLOAD_BYTES` gives 413 stating the limit and stops reading; uploads go through `uploads.py`; health `uploads: true`; log line source `upload` with the byte count; nothing written to disk.
    - Finish per Rule F (`server:`).
    - _Requirements: 2.10, 3.1, 9.1, 9.2, 9.3_
  - [ ]* 24.2 Write endpoint tests for uploads
    - `server/tests/test_upload_endpoint.py`: a valid upload returns an 876 × 1144 PNG; an oversize chunked body gives 413 before the whole body is read; both `sample_id` and `artwork` give 400; the existing endpoint and fixture tests still pass.
    - _Requirements: 2.4, 2.10, 3.1_

- [ ] 25. Add the upload control to the Create_Screen (optional)
  - [ ]* 25.1 Implement the upload path in the web
    - In `createScreen.ts` an upload control next to the Samples labelled "experimental", shown only when health reports `uploads: true`; client-side rejection of files over 10 MiB or not PNG/JPEG with a message stating the limit and no request; `labelClient.requestLabel` sends `artwork` instead of `sample_id`; the Result_View shows the uploaded picture next to the label.
    - Finish per Rule F (`web:`).
    - _Requirements: 15.2, 15.5, 15.9, 17.1_
  - [ ]* 25.2 Write unit tests for the client-side upload checks
    - `web/src/ui/create/__tests__/upload.test.ts`: 10 MiB + 1 byte rejected, a GIF rejected, a PNG accepted, no request sent on rejection, the control is hidden when `uploads` is false.
    - _Requirements: 15.5, 15.9_
  - [ ]* 25.3 Update the README for uploads
    - Upload limits (10 MiB, 64 to 6000 px), "experimental", the memory reasoning for `UPLOAD_DECODE_SLOTS = 1` with `--concurrency 4`.
    - Finish per Rule F (`docs:`).
    - _Requirements: 22.2, 22.3; Decision 2_

- [~] 26. Checkpoint: Delivery_Group 4 (only if the user chose to do group 4)
  - `npm test` and `npm run build` pass in `/web`; `python -m pytest -q` passes in `/server`; the site still works.
  - Ensure all tests pass, ask the user if questions arise.
  - Finish per Rule F (`web:`).
  - _Requirements: 23.9_

### User-gated: measured timings (runs only when the user reports measured values)

Task 14 keeps its number from the approved plan but sits here, after all Delivery_Groups (Decision 9). No other task depends on it. Its sub-tasks are optional (`*`), so running all tasks does not start them. Start task 14 only when the user has reported the measured Cold_Start_Time (with its date). Kiro does not deploy and does not measure on Cloud Run.

- [ ] 14. Set Wake_Timeout (and, on request, Label_Time) from the user's measured values
  - [ ]* 14.1 Set the measured values in the web config (waits for the user's report)
    - Precondition: the user has reported the measured Cold_Start_Time and its date in the chat. If not, stop and ask; do not guess a value.
    - Compute `WAKE_TIMEOUT_MS = max(20_000, 2 × Cold_Start_Time)` rounded up to the next 5,000 ms. Set it in `web/src/ui/create/config.ts` and remove its "unmeasured" mark; `LABEL_REQUEST_TIMEOUT_MS` follows automatically.
    - If the user also reported a warm label time, ask whether to replace `LABEL_TIME_MS`; only on a yes, set it and remove its "unmeasured" mark.
    - Run `npm test` and `npm run build` in `/web`.
    - Finish per Rule F (`web:`).
    - _Requirements: 20.9, 20.10, 20.11; Decisions 3, 9_
  - [ ]* 14.2 Record the measured values in the README (after 14.1)
    - In `README.md` record the measured Cold_Start_Time, its date and the resulting Wake_Timeout; remove the "unmeasured" mark next to Wake_Timeout. If 14.1 replaced `LABEL_TIME_MS`, record the measured warm label time and its date and remove that mark too.
    - Finish per Rule F (`docs:`).
    - _Requirements: 20.10, 20.11; Decisions 3, 9_

- [~] 27. Checkpoint: measured timings (only after task 14 ran)
  - If task 14 did not run, there is nothing to check: leave this task unchecked and report that it waits for task 14.
  - Otherwise: `npm test` and `npm run build` pass in `/web`; `python -m pytest -q` passes in `/server`; the site still works.
  - Ensure all tests pass, ask the user if questions arise.
  - Finish per Rule F (`docs:`; the commit holds only the log entry).
  - _Requirements: 23.9_

## Notes

- Tasks marked with `*` are optional and can be skipped for a faster MVP. All of Delivery_Group 4 is optional.
- Tests that a requirement names as a pass condition are not optional: the Web_Copy_Test (1.3), Reader_Check_1 (3.2), the Pre_Made_Label_Test (4), the copy and Sample tests (7.4, 9.7, 18.1), the Server_Fixture_Tests (11), the timeout test of Decision 4 (17.5), the Fragment test of Decision 5 (20) and the isolation test (21.2).
- Property tests reference the design's Correctness Properties by number. `/web` uses fast-check with `numRuns` ≥ 100; `/server` uses `numpy.random.default_rng(<fixed seed>)` with ≥ 100 parametrised cases and prints the seed and case index on failure (Decision 6).
- Every task appends a `docs/kiro-log.md` entry and commits; two tasks never run at once, so the dependency graph below runs one task per wave.
- Kiro never runs `gcloud` or any command with Google credentials. Task 14 runs only after the user reports the measured Cold_Start_Time; it is placed after group 4 and no Delivery_Group depends on it (Decision 9).

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["0"] },
    { "id": 1, "tasks": ["1.1"] },
    { "id": 2, "tasks": ["1.2"] },
    { "id": 3, "tasks": ["1.3"] },
    { "id": 4, "tasks": ["2.1"] },
    { "id": 5, "tasks": ["2.2"] },
    { "id": 6, "tasks": ["2.3"] },
    { "id": 7, "tasks": ["2.4"] },
    { "id": 8, "tasks": ["2.5"] },
    { "id": 9, "tasks": ["2.6"] },
    { "id": 10, "tasks": ["2.7"] },
    { "id": 11, "tasks": ["3.1"] },
    { "id": 12, "tasks": ["3.2"] },
    { "id": 13, "tasks": ["3.3"] },
    { "id": 14, "tasks": ["4"] },
    { "id": 15, "tasks": ["5.1"] },
    { "id": 16, "tasks": ["5.2"] },
    { "id": 17, "tasks": ["5.3"] },
    { "id": 18, "tasks": ["5.4"] },
    { "id": 19, "tasks": ["6"] },
    { "id": 20, "tasks": ["7.1"] },
    { "id": 21, "tasks": ["7.2"] },
    { "id": 22, "tasks": ["7.3"] },
    { "id": 23, "tasks": ["7.4"] },
    { "id": 24, "tasks": ["7.5"] },
    { "id": 25, "tasks": ["8.1"] },
    { "id": 26, "tasks": ["8.2"] },
    { "id": 27, "tasks": ["8.3"] },
    { "id": 28, "tasks": ["8.4"] },
    { "id": 29, "tasks": ["8.5"] },
    { "id": 30, "tasks": ["9.1"] },
    { "id": 31, "tasks": ["9.2"] },
    { "id": 32, "tasks": ["9.3"] },
    { "id": 33, "tasks": ["9.4"] },
    { "id": 34, "tasks": ["9.5"] },
    { "id": 35, "tasks": ["9.6"] },
    { "id": 36, "tasks": ["9.7"] },
    { "id": 37, "tasks": ["10.1"] },
    { "id": 38, "tasks": ["10.2"] },
    { "id": 39, "tasks": ["10.3"] },
    { "id": 40, "tasks": ["10.4"] },
    { "id": 41, "tasks": ["10.5"] },
    { "id": 42, "tasks": ["10.6"] },
    { "id": 43, "tasks": ["11"] },
    { "id": 44, "tasks": ["12.1"] },
    { "id": 45, "tasks": ["12.2"] },
    { "id": 46, "tasks": ["13"] },
    { "id": 47, "tasks": ["15.1"] },
    { "id": 48, "tasks": ["15.2"] },
    { "id": 49, "tasks": ["15.3"] },
    { "id": 50, "tasks": ["15.4"] },
    { "id": 51, "tasks": ["15.5"] },
    { "id": 52, "tasks": ["16.1"] },
    { "id": 53, "tasks": ["16.2"] },
    { "id": 54, "tasks": ["16.3"] },
    { "id": 55, "tasks": ["16.4"] },
    { "id": 56, "tasks": ["16.5"] },
    { "id": 57, "tasks": ["16.6"] },
    { "id": 58, "tasks": ["17.1"] },
    { "id": 59, "tasks": ["17.2"] },
    { "id": 60, "tasks": ["17.3"] },
    { "id": 61, "tasks": ["17.4"] },
    { "id": 62, "tasks": ["17.5"] },
    { "id": 63, "tasks": ["18.1"] },
    { "id": 64, "tasks": ["18.2"] },
    { "id": 65, "tasks": ["18.3"] },
    { "id": 66, "tasks": ["18.4"] },
    { "id": 67, "tasks": ["19.1"] },
    { "id": 68, "tasks": ["19.2"] },
    { "id": 69, "tasks": ["20"] },
    { "id": 70, "tasks": ["21.1"] },
    { "id": 71, "tasks": ["21.2"] },
    { "id": 72, "tasks": ["21.3"] },
    { "id": 73, "tasks": ["22"] },
    { "id": 74, "tasks": ["23.1"] },
    { "id": 75, "tasks": ["23.2"] },
    { "id": 76, "tasks": ["23.3"] },
    { "id": 77, "tasks": ["23.4"] },
    { "id": 78, "tasks": ["24.1"] },
    { "id": 79, "tasks": ["24.2"] },
    { "id": 80, "tasks": ["25.1"] },
    { "id": 81, "tasks": ["25.2"] },
    { "id": 82, "tasks": ["25.3"] },
    { "id": 83, "tasks": ["26"] },
    { "id": 84, "tasks": ["14.1"] },
    { "id": 85, "tasks": ["14.2"] },
    { "id": 86, "tasks": ["27"] }
  ]
}
```
