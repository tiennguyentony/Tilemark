# Kiro Log

Record of work done with Kiro on this project. One entry per spec task, hook run, or chat session that changes code or project config. Newest entries at the bottom.

Entry fields:

- Date
- Kiro feature used (spec, steering, hook, chat, Kiro Crew, MCP)
- Output, with file paths
- Caught, corrected, or changed my mind about
- Went wrong, or had to redo

Entries before this log are not backfilled.

---

## 2026-11-20

**Feature:** chat

**Output:**
- Created `.kiro/steering/boundaries.md` (`inclusion: always`), with the ownership, training-folder, 64-bit message, and git rules.
- Added one line at the top of `docs/message-format.md` stating that the total is frozen at 64 bits. No other text in the file changed.
- Created `docs/kiro-log.md` (this file).

**Caught, corrected, or changed my mind about:**
- The existing steering files in `.kiro/steering/` have no front matter. The new `boundaries.md` has `inclusion: always` front matter, so its format differs from the other steering files.
- The message-codec spec is not finished. Only task 1.1 (`crc7` in `web/src/codec/crc.ts`) and tasks 4.1 and 4.2 are marked complete in `tasks.md`.
- `docs/message-format.md` already existed, so it was not created from the spec starting layout.
- `docs/message-format.md` contains mojibake (for example `â€“` in the Field table). Not changed. Noted for a later fix.

**Went wrong or had to redo:**
- Nothing recorded for this session.
- `.kiro/steering/tech.md` already had uncommitted changes before this session. Not touched.

## 2026-11-21

**Feature:** chat

**Output:**
- Added `web/vite.config.ts`: `base: './'` (relative asset paths, works from any sub-path) and a two-page build (`index.html`, `measure/index.html`).
- Added `.github/workflows/deploy-web.yml`: on push to `main` or `master` (and manual dispatch), runs `npm ci`, `npm test`, `npm run build` in `web/`, deploys `web/dist` with `actions/deploy-pages@v5`.
- Added `web/measure/index.html` and `web/src/ui/measure.ts`: rear camera at ideal 1920x1080, stream resolution and label, camera picker, Freeze, two-tap distance in stream pixels, last 5 measurements with average pixels per cm, WebGPU check (`navigator.gpu` plus `requestAdapter`).
- `web/src/main.ts`: 6 absolute `/icons.svg` references changed to `${import.meta.env.BASE_URL}icons.svg` so the template page works under a sub-path.

**Caught, corrected, or changed my mind about:**
- The repo has no `main` branch; the default is `master`. The workflow triggers on both.
- Chose a multi-page build over a client-side router, because GitHub Pages has no SPA fallback and `/measure/` must load directly.
- Chose `base: './'` over a hard-coded `/ShadowCode/` so the same build works at any path.

**Went wrong or had to redo:**
- First edit of `web/src/main.ts` failed because `[IO.File]` resolved the relative path against the repo root. Redone with an absolute path.
- Verified: `npm run build` passes, `npm test` 1/1 passes, built files served from a local `/ShadowCode/` sub-path loaded without errors. Camera page not tested on a device.

**Feature:** chat

**Output:**
- In `D:\Coding\ShadowCode` (branch `training/pipeline`): staged only `.github/workflows/deploy-web.yml`, `docs/kiro-log.md`, `web/measure/index.html`, `web/src/main.ts`, `web/src/ui/measure.ts`, `web/vite.config.ts`; committed as `b86360c`.
- Created worktree `D:\Coding\ShadowCode-web` on `master`. Confirmed `web/` and `.kiro/` exist on `master`.
- Cherry-picked `b86360c` onto `master` as `d58f12e`, with no conflicts.
- In `web/` on `master`: `npm ci` (0 vulnerabilities), `npm test` 1/1 passed, `npm run build` passed.

**Caught, corrected, or changed my mind about:**
- Left unstaged in the training checkout: `.kiro/steering/tech.md`, `docs/message-format.md` (modified), and `.kiro/steering/boundaries.md`, `.kiro/steering/kiro-log.md`, `training/fetch_dataset.py` (untracked).
- `.kiro/steering/boundaries.md` and `.kiro/steering/kiro-log.md` exist only as untracked files in the training checkout, so they are not on `master`.
- `docs/kiro-log.md` in the commit also contains the 2026-11-20 entry, because the file was untracked until this commit.

**Went wrong or had to redo:**
- `git worktree add` returned exit code 1 in PowerShell because git writes progress text to stderr. The worktree was created correctly.

**Feature:** chat
**Output:**
- `.gitignore` on `master`: added rules for `*.pt`, `*.pth`, `*.ckpt`, `*.safetensors` (any path); `/training/export/`, `/training/data/`, `/training/datasets/`, `/training/dataset/`; `*.onnx` (any path) with exceptions `!web/public/models/` and `!web/public/models/**/*.onnx`.
- `docs/kiro-log.md`: this entry.
**Caught, corrected, or changed my mind about:**
- `training/data.py` is tracked code. The dataset rules match folder names only, so this file stays tracked.
- The `*.pt` rule also ignores any `.pt` file inside `web/public/models/`. A bundle containing a `.pt` file would not be committed.
**Went wrong or had to redo:**
- Nothing recorded.

**Feature:** chat

**Output:**
- Pushed `master` (`7a3caa9..4cf1f04`). Run `44887433874`: build passed, deploy failed with 404 "Ensure GitHub Pages has been enabled". The repo is private and `has_pages` is false.
- In `D:\Coding\ShadowCode` (branch `training/pipeline`): committed `d17122d` with only `.kiro/steering/tech.md`, `.kiro/steering/boundaries.md`, `.kiro/steering/kiro-log.md`, `docs/message-format.md`.
- Cherry-picked it onto `master` as `71e2acc`. `npm test` 1/1 passed. Pushed `master` (`4cf1f04..71e2acc`). Run `44887546023`: build passed, deploy failed with the same 404.

**Caught, corrected, or changed my mind about:**
- `docs/message-format.md` diff adds one note line at the top. The 64-bit total and the bit layout are unchanged.
- `.kiro/steering/tech.md` diff only adds 3 leading spaces before the `#` heading. Committed as is.
- The push of `71e2acc` also pushed `01f145f` (`.gitignore` training-artifact rules and a `docs/kiro-log.md` entry). Another session committed it on `master` in `D:\Coding\ShadowCode-web` at 01:00:38, 19 seconds before the cherry-pick. It was not reviewed before the push.
- New uncommitted files under `training/` appeared in the training checkout during the session. Not staged.

**Went wrong or had to redo:**
- Both Pages deploys failed because Pages is not enabled for the repo.
- The `git push` exit code was 1 in PowerShell because git writes to stderr. The push succeeded.
**Feature:** spec (message-codec, tasks 1.2 to 10)
**Output:**
- Added `web/src/codec/bch.ts` (GF(2^6) tables, `bchParity`, `bchCorrect` with Berlekamp-Massey, Chien search and syndrome re-check) and `web/src/codec/message.ts` (`encodeMessage`, `decodeMessage`, `DecodeOptions`, `DecodeResult`, layout constants). Layout 32 ID + 7 CRC + 24 BCH parity + 1 spare, as in the design.
- Finished `web/scripts/gen-message-vectors.mjs` (emitter, write mode, `--check`, error exits 1/2/3). Added `gen:vectors` script to `web/package.json`.
- Ran the generator: `docs/message-format.md` Vector_Block now holds 6 clean and 2 corrupted vectors. All values equal the design's preliminary table.
- Added 10 test files under `web/src/codec/__tests__/` (helpers, crc-bch, edge, validation, vectors, generator, properties 1-13, measure, spare, perf, isolation). `npm test`: 11 files, 90 tests pass.
- Measured at m = 4, seed 0x2545F491: k >= 8 False_Accept_Rate 29 / 100,000 = 2.9e-4; random input 31 / 100,000 non-null (99.969% rejected). m = 3: 1 / 100,000 and 1 / 100,000. Mean decode 0.0029 ms (0-4 flips), 0.0020 ms (random).
- Filled the "Residual risk" values in `docs/message-format.md`; replaced "preliminary" status lines in `.kiro/specs/message-codec/design.md`; marked all tasks done in `tasks.md`.
- `web/tsconfig.json`: excluded `src/**/__tests__` from `tsc`, because the tests import `node:` modules and the project has no `@types/node`.
**Caught, corrected, or changed my mind about:**
- Work was done in the `master` worktree `D:\Coding\ShadowCode-web`, not in `D:\Coding\ShadowCode` (branch `training/pipeline` with uncommitted `/training` changes).
- Moved the seeded draw procedures from `message.measure.test.ts` into `message.helpers.ts`, so the spare-bit test does not import a test file.
- Rounding in design tables: "all" rates corrected to 2.46e-4 (Option B) and 2.06e-4 (Option A). Counts unchanged.
- Tile-codec spec search for the Requirement 11.7 strings: only hit is the CRC-7 reason sentence in REQ-1.4, which the requirement allows.
**Went wrong or had to redo:**
- First manual CRLF test of the generator reported a mismatch because PowerShell `Get-Content` re-encoded the en dash. Re-run with UTF-8 file I/O: CRLF check and write mode pass.
- `tsc` failed on the new test helpers (no Node types) until the tsconfig exclude was added.
**Feature:** chat (message-codec cleanup, branch `web/message-codec-cleanup`)
**Output:**
- `web/package.json`: added devDependency `@types/node` ^24.19.2 (MIT). `web/tsconfig.json`: removed the `src/**/__tests__` exclude and added `node` to `types`, so `tsc` type-checks the tests.
- `web/src/codec/__tests__/message.properties.test.ts`: replaced the `params()` helper (typed `fc.Parameters<never>`, rejected by `tsc`) with inline fast-check parameter objects. Seeds, run counts and examples unchanged.
- `.kiro/hooks/codec-test-on-save.json`: prompt now reports Property 1 to 16 by their suite names instead of PT-1 to PT-6, and runs `tsc` for type errors.
- `docs/message-format.md`: removed the first-line note that the split of the 32 non-ID bits may change; the Status section now states the frozen layout 32 ID + 7 CRC + 24 BCH parity + 1 spare.
- `.kiro/steering/boundaries.md`: added "Never commit or push directly to master. Work on a branch; only Tony merges."
- `.kiro/specs/scanner/requirements.md`: added Requirement 4 (show a decoded ID only if it is in the Product_Catalog and was decoded on 2 consecutive Decode_Attempts), citing 2.9e-4 and 0.031% from the Residual risk section. Updated the introduction, the Confirmation_Count glossary entry, and Requirement 3.4 and 3.6 to say N = 2 was chosen.
- Verified: `npm run build` passes, `npm test` 11 files / 90 tests pass, generator `--check` exits 0. Message-codec `tasks.md` has 46 checked and 0 unchecked boxes in commit `5aa11b7`.
**Caught, corrected, or changed my mind about:**
- "2 consecutive frames" is recorded as 2 consecutive Decode_Attempts, the unit the scanner spec already uses (processed frames only).
- Requirement 3 still accepts a Confirmation_Count of 2 or 3; Requirement 4 fixes the app's value at 2.
- The IDE workspace `D:\Coding\ShadowCode` (branch `training/pipeline`) has its own copy of the hook file. It keeps the old PT-1 to PT-6 prompt until that branch gets this change.
**Went wrong or had to redo:**
- First `tsc` run after removing the exclude failed with 16 TS2769 errors in `message.properties.test.ts` (the `params()` helper type). Fixed as above.
## 2026-11-29

**Feature:** spec (create-label, requirements phase) and steering
**Output:**
- `.kiro/steering/boundaries.md`: Kiro now owns `/server`; a bundle may also be copied unchanged into `/server/models/<bundle_id>/`.
- `.kiro/specs/create-label/requirements.md` and `.kiro/specs/create-label/.config.kiro` created. Format check: no issues.
**Caught, corrected, or changed my mind about:**
- `/web` has no reader path yet (no `web/src/reader`, no onnxruntime-web, no tile-reader spec). Decision: create-label builds the shared reader core (model load, tile to input, reader run, logit average, decode); tile-reader adds tag detection and flatten later.
- A 70 x 105 mm artwork has 2 whole tiles; the self-check reads those 2, not all 6 embedder squares.
- Only one unmarked sample artwork exists (`embedder_fixtures/whole_label/artwork.png`); it becomes `sample-1`. Product_ID is random in the browser, never 0, 1001, 1002 or 1003.
- Open for approval: copying only `reader.onnx`, `contract.json` and `fixtures/` to `/web`; copying pre-made labels from `/training/export/demo-fixtures/`; the root `.gitattributes` comment that places `embedder.onnx` under `web/public/models/`.
**Went wrong or had to redo:**
- Nothing recorded.

**Feature:** spec (create-label, requirements revision after approval)
**Output:**
- `.kiro/specs/create-label/requirements.md` updated. New criteria appended to Requirements 1 (1.9 to 1.11), 2 (2.9, 2.10), 12 (12.7), 13 (13.12 to 13.14), 15 (15.9), 20 (20.8 to 20.10) and 23 (23.8, 23.9). New Requirements 24 (GitHub Pages hosting, single-threaded WASM) and 25 (pre-made label copies, decode test, bundle_id check). New "Delivery order" section with four Delivery_Groups; group 4 (uploads) is optional. Glossary terms added: Cold_Start_Time, Pre_Made_Label_Test, Reader_From_Bundle_ID, Web_Copy_Test, Max_Concurrency, Upload_Support, Delivery_Group, Run_Stats, Execution_Provider, Multi_Threaded, Cross_Origin_Isolation, Design_Document, Demo_Pipeline_Branch, Work_Branch. Format check: no issues.
**Caught, corrected, or changed my mind about:**
- Criteria 2.1, 15.2 and 15.5 reworded so Delivery_Groups 1 to 3 do not depend on uploads. Criteria 4.6 and 4.7 cover Samples, so they are assigned to group 2 while the rest of Requirement 4 is in group 4.
- Criterion 7.4 and the Corner_Marker definition now state the required pixels (equal to the Whole_Label_Fixture's `label.png`) instead of naming the library that draws them.
- Criterion 23.6 now uses `server:` for `/server` commits and `web:` for `/web` commits.
- Pre-made `label.json` files name bundle `20261126-ba0ab4d`, which equals `reader_from.bundle_id` in the newest contract. Their `whole_tiles` values (22, 22) and (22, 72) mm map to label pixels (169, 169) and (169, 553).
**Went wrong or had to redo:**
- Nothing recorded.

**Feature:** spec (create-label, design phase)
**Output:**
- `.kiro/specs/create-label/design.md` created: Overview (with a measured-facts table), Architecture (data-flow and Create-press mermaid diagrams, cross-origin-isolation and timing section, `/create` routing, model-file flow, server and web designs), Components and Interfaces, Data Models, 19 Correctness Properties, Error Handling table, and a per-Delivery_Group Testing Strategy. Format check: no issues.
- Decisions recorded with "For approval" marks: D1 Self_Check_Threshold = 2; D2 Max_Concurrency 4 / timeout 120 s (+ UPLOAD_DECODE_SLOTS 1); D3 build the label from the fixture `label.png` surround (no OpenCV); D4 webgpu-first, coi-serviceworker not adopted; D5 Wake_Timeout 30 s placeholder (unmeasured); D9 no Hypothesis (MPL-2.0), seeded NumPy RNG instead; D12/D13/25.4 left as questions for the user.
**Caught, corrected, or changed my mind about:**
- Measured locally (read-only, outside the repo) rather than guessed: the server cut/pad/paste pipeline reproduces the Whole_Label_Fixture to 1,160/1,300,884 values off by 1 level with the outside region equal and 6 Embedder runs; Pillow `dpi=(195.072,195.072)` writes pHYs 7680/m; `reader.onnx` single-thread WASM in Node ≈ 200 ms/run (97 ms at 2 threads, 57 ms at 4); the three Pre_Made_Labels decode (wrong bits 0–2 per tile), so Requirement 25.4 as written is expected to pass.
- Rounding set to `floor(clip*255+0.5)` (round half up) to match `training/calibration_sheet.py` `quantise`, not `np.round` (half to even).
- Request format chosen as `multipart/form-data` so the browser sends no CORS preflight during a cold start; Starlette+uvicorn instead of FastAPI; `/create` as a third Vite multi-page entry, matching `web/measure/index.html`.
- Verified library licences: onnxruntime-web 1.31.1 MIT, qrcode-generator 2.0.4 MIT (no deps), pngjs 7.0.0 MIT, fast-png 8.0.0 MIT, Pillow MIT-CMU, Starlette/uvicorn/httpx BSD, python-multipart Apache-2.0; flagged Hypothesis as MPL-2.0 and proposed a seeded-RNG alternative.
- Did not change `requirements.md`; raised 25.4 alignment as a question.
**Went wrong or had to redo:**
- Spec format check first failed twice: the Correctness Properties intro lines beginning "Property-based testing" / "Property-test libraries" and a `Property N:` mention in the tag text were read as malformed property headings. Reworded the sentence starts and the tag description; the check then passed.
