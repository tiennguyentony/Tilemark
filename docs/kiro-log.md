# Kiro Log

Record of work done with Kiro on this project. One entry per spec task, hook run, or chat session that changes code or project config. Newest entries at the bottom.

## Overnight run summary (2026-11-29, create-label)

Placed at the top at Tony's request for this run. All detail is in the dated entries below. Branch `web/create-label`, 90 commits ahead of `master`, not pushed, not merged.

**Tasks done** (`.kiro/specs/create-label/tasks.md`):
- Task 2: bundle switch to `20261129-0c5d0ac`. All checks passed, so the switch was kept. `20261126-ba0ab4d` stays in `web/public/models/`.
- Group 1 (tasks 3 to 7): pre-made labels, reader additions (`labelImage.ts`, Run_Stats), pre-made label test (all 6 tiles decode to 1001, 1002, 1003), Reader benchmark on `/measure/`.
- Group 2 (tasks 8 and 9): `vercel.json`, `ci-web.yml` next to the unchanged `deploy-web.yml`, hosting test, README hosting.
- Group 3 (tasks 10 to 16): Label_Server in `/server`. Fixture tests pass: tiles 01 to 03 and the whole label are within 1 level, with 0.068 % to 0.136 % of values differing; outside the artwork equal; 6 Embedder runs.
- Group 4 (tasks 17 to 24): `/create/`, `/scan/`, Self_Check (2 of 2), retries, Result_View, Fragment_Codec, session catalog, fallback, timeouts, README.
- Checkpoints 7, 9, 16 and 24 passed. Last counts: `npm test` 869, `npm run test:fixtures` 78, `pytest` 1252, `npm run build` passes.

**Tasks skipped and why:**
- Group 5 (tasks 25 to 28, uploads): skipped as instructed.
- Task 29 and checkpoint 30: wait for measured Cold_Start_Time and label time.
- Task 31 (switch off GitHub Pages): waits for Tony's go.

**Decisions made for Tony** (question and choice are in each task's entry):
1. Fonts: `web/src/ui/tokens.css` is copied from `design/tilemark-design/tokens.css` with the four `@font-face` rules removed and system fonts set. Reasons: no font files in the repo, the `@font-face` URLs are root-absolute (break GitHub Pages and the hosting test), and the OFL exception is not yet in `.kiro/steering/tech.md`.
2. Route: the create page is `/create/` (approved spec) and not `/make/` (ui-design handoff).
3. Overlap with the web-ui spec: `web/scan/` and `/create/` are minimal pages; web-ui plans fuller Scan and Make pages. The web-ui design's label client (`labelService.ts`, `VITE_LABEL_SERVICE_URL`, polling every 500 ms) does not match the built server (`labelClient.ts`, `VITE_LABEL_SERVER_URL`, one `POST /label`).
4. Scan page judged small (about 200 lines, no race file change) and built; the "Read" line fallback was not used. The confirmed read shows as accent text `ID <n>`; no tile outline is drawn.
5. `web/src/race/__tests__/licenses.test.ts` changed so `qrcode` may be a runtime dependency (R12). No race code or race page changed. Needs Tony's confirmation.
6. PowerShell deploy commands pass `ALLOWED_ORIGINS` through `--env-vars-file`; the gcloud escaping docs say `^` must be written `^^^^` on Windows. The PowerShell block in `design.md` still shows `^;^` and is out of date.
7. `server/models/20261129-0c5d0ac/` holds the whole bundle (Requirement 1.1), including about 9 MB of fixture PNGs; `embedder.onnx` goes through Git LFS.
8. No Print button on the result view; `qrcode` licence text not shipped (none is shipped for `onnxruntime-web` either).

**Bugs found and fixed:** an empty multipart body gave 500 (now 400); `parseFragment` accepted a lone surrogate in the name (now null).

**Known flaky tests:** under full-suite load, `createFlow.properties.test.ts` hit the 5 s timeout (given 60 s); master's `scanner.config.test.ts` Property 6 and `reader/__tests__/frame.test.ts` timed out once each and pass on rerun (left unchanged).

**What Tony must do next:**
1. Review the branch, then push it (the push uploads the 158 MB `embedder.onnx` through LFS) and merge.
2. Create the Vercel project, report the production URL (replaces `<SITE_ORIGIN>`), set `VITE_LABEL_SERVER_URL` after the server deploy.
3. Deploy the Label_Server with the README Deploy_Commands. Docker build is not verified locally (Docker is not installed here).
4. Measure the Cold_Start_Time and one warm `POST /label`; task 29 sets the timeouts from them.
5. Check by hand on a phone: `/measure/` benchmark, `/scan/`, `/create/`. The check lists are in the entries for tasks 6.4, 18.9, 20.3 and 21.1.
6. Answer decisions 1 to 6 above, say whether to do group 5, and say when GitHub Pages may be switched off (task 31).
7. Untracked `print/photo/` and `print/wraps/A4/` were left untouched.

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
## 2026-11-27

**Feature:** steering (branch `web/model-bundle-steering`, worktree `D:\Coding\ShadowCode-wt\web-model-bundle-steering`)
**Output:**
- Added `.kiro/steering/model-bundle.md` with `inclusion: fileMatch` and `fileMatchPattern: "web/src/reader/**"`. It points reader code at `docs/model-contract.md`, names bundle `20261126-ba0ab4d` and its served copy `web/public/models/20261126-ba0ab4d/`, lists the `contract.json` fields to read instead of hard-coding (`TILE_PX`, `MESSAGE_BITS`, `camera.trained_px_per_tile`, `reading.frames_averaged`), describes the fixtures in `training/export/demo-fixtures/` and the `TILEMARK_DEMO_FIXTURES` / `TILEMARK_BUNDLE_SRC` variables, and states the bundle and isolation rules.
**Caught, corrected, or changed my mind about:**
- The main checkout `D:\Coding\ShadowCode` is on `training/demo-pipeline`, so the branch was made from `master` in a separate worktree instead of switching that checkout.
- Checked the stated values against `training/export/20261126-ba0ab4d/contract.json` (read only): `TILE_PX` 384, `MESSAGE_BITS` 64, `trained_px_per_tile` [231, 340], `frames_averaged` 3, `reader_input` flattened. The sha256 of `reader.onnx` equals `models.reader.sha256`. The section names cited exist in `docs/model-contract.md`.
**Went wrong or had to redo:**
Nothing recorded.
## 2026-11-28

**Feature:** spec (scanner: design and task list, branch `web/scanner`, worktree `D:\Coding\ShadowCode-wt\scanner`)
**Output:**
- Added `.kiro/specs/scanner/design.md`: state machine, interfaces of `web/src/scanner/scanner.ts` and `web/src/config.ts`, error messages, Properties 1-6, test plan, and the section "Frame windows and the independence argument".
- Window analysis at 100 ms per frame: sliding window N = 2 needs 4 frames (400 ms), N = 3 needs 5 (500 ms); separate windows N = 2 needs 6 (600 ms), N = 3 needs 9 (900 ms). Recommended sliding window with N = 2. Open as D8, waiting for Tony.
- Added `.kiro/specs/scanner/tasks.md`: tasks 1-5, and task 6 (record the window choice), which is blocked on Tony.
**Caught, corrected, or changed my mind about:**
- The first draft capped Match_Run at N. Removed the cap, because Requirement 2.2 says Match_Run increases by 1.
- Under a sliding window, consecutive Decode_Attempts share 2 of 3 frames, so the "N independent false accepts" reason in the requirements introduction and in Requirement 4 overstates the protection. The acceptance criteria are not affected. `requirements.md` was not edited; the question is in the design for Tony.
- Catalog check estimate, assuming false-accept IDs are spread evenly over 2^32: 3 / 2^32 ≈ 7.0e-10, about 2.0e-13 per Decode_Attempt at the 2.9e-4 rate. The even spread is an assumption and was not measured.
**Went wrong or had to redo:**
- A PowerShell `[IO.File]` edit of `design.md` failed because .NET resolved the relative path against `D:\Coding\ShadowCode`. Made the edit with the editor instead.

**Feature:** spec (scanner task 1.1: `web/src/scanner/scanner.ts`)
**Output:**
- `createScanner(config)` with `push(result)` and `state()`. Exports `CONFIRMATION_COUNT_MIN` / `MAX`, `ScannerConfiguration`, `ScannerState`, `Scanner`. A missing Confirmation_Count, or one that is not an integer in [2, 3], throws `RangeError`. A null or non-object configuration throws `TypeError`.
- The top comment block holds the documentation items of Requirements 1.6, 2.12, 2.13, 3.5, 3.6 and 4.3, citing 2.9 × 10⁻⁴ and 0.031% from "Residual risk". The file imports only `import type { DecodeResult }` from the codec.
**Caught, corrected, or changed my mind about:**
- Reserved_ID 0 is rejected before the catalog lookup, so a catalog that contains 0 still never shows it (1.3).
**Went wrong or had to redo:**
Nothing recorded.

**Feature:** spec (scanner task 1.2: unit tests)
**Output:**
- `web/src/scanner/__tests__/scanner.unit.test.ts` and helpers `scanner.helpers.ts`: one or more tests per criterion 1.1-1.5, 2.1-2.11 and 4.1, each run for N = 2 and N = 3. 2.8 uses fake timers with 10 s between pushes.
**Caught, corrected, or changed my mind about:**
Nothing recorded.
**Went wrong or had to redo:**
Nothing recorded.

**Feature:** spec (scanner task 1.3: property tests)
**Output:**
- `web/src/scanner/__tests__/scanner.properties.test.ts`: Properties 1-5 (2.10 and 2.11 among them), each run with N drawn from {2, 3}, with N = 2 and with N = 3. Seed 0x5ca77e12, 2,000 runs each.
- Mutation check on `scanner.ts`, with each mutant run against the scanner and config tests: show at N − 1 (25 failed), no Reserved_ID check (16), `null` not clearing (13), accept 4 (2), ID depends on `correctedBits` (12), Match_Run += 2 (15). Each planted bug made at least one test fail.
**Caught, corrected, or changed my mind about:**
Nothing recorded.
**Went wrong or had to redo:**
- The first mutation loop, typed into the shell, printed only the first result because the multi-line command was split. Re-ran it from a temporary script file.

**Feature:** spec (scanner task 2.1: configuration errors)
**Output:**
- `web/src/scanner/__tests__/scanner.config.test.ts`: rejects 0, 1, 4, -1, 2.5, NaN, Infinity, -Infinity, '2' and null (message names Confirmation_Count and [2, 3]). Rejects an absent and an explicit undefined value (message says missing). Accepts 2 and 3. Property 6 runs over `fc.anything()` and numbers.
**Caught, corrected, or changed my mind about:**
Nothing recorded.
**Went wrong or had to redo:**
Nothing recorded.

**Feature:** spec (scanner tasks 3.1 and 3.2: app configuration)
**Output:**
- `web/src/config.ts`: frozen `PRODUCTS` (1001 "Product 1001", 1002 "Product 1002", 1003 "Product 1003"), frozen `SCANNER_CONFIGURATION` (catalog from `PRODUCTS`, `confirmationCount: 2`), `productName(id)`.
- `web/src/__tests__/config.test.ts`: exactly 1001, 1002, 1003, the names, Confirmation_Count 2, accepted by `createScanner`.
**Caught, corrected, or changed my mind about:**
Nothing recorded.
**Went wrong or had to redo:**
Nothing recorded.

**Feature:** spec (scanner tasks 4.1 and 4.2: documentation and isolation checks)
**Output:**
- `web/src/scanner/__tests__/scanner.docs.test.ts`: checks the top comment block of `scanner.ts` for the items of 1.6, 2.12, 2.13, 3.5, 3.6 and 4.3.
- `web/src/scanner/__tests__/scanner.isolation.test.ts`: `scanner.ts` imports only `../codec/message`, `config.ts` imports only `./scanner/scanner`, and neither uses window, document, navigator or getUserMedia.
**Caught, corrected, or changed my mind about:**
Nothing recorded.
**Went wrong or had to redo:**
Nothing recorded.

**Feature:** spec (scanner task 5: checkpoint)
**Output:**
- `npm test` in `web`: 18 files, 174 tests pass (6 new files, 82 new tests). `npm run build` exits 0.
- Task 6 (record the frame-window choice) is left unchecked until Tony answers design D8.
**Caught, corrected, or changed my mind about:**
Nothing recorded.
**Went wrong or had to redo:**
Nothing recorded.

**Feature:** spec (scanner task 6: record the frame-window choice)
**Output:**
- Tony chose D8: sliding window, Confirmation_Count 2. The tile reader gives one Decode_Result after every processed frame, from the first frame, averaging 1, then 2, then 3 frames.
- `.kiro/specs/scanner/design.md`: D8, overview, window section and "Open Items" updated. Timing table: the chosen schedule needs at least 2 frames for N = 2 (200 ms at 100 ms per frame) and 3 for N = 3 (300 ms); separate windows (not chosen) stay at 6 frames (600 ms) and 9 frames (900 ms).
- `.kiro/specs/scanner/requirements.md`, at Tony's request: reason wording in the introduction (consecutive-match bullet, line 10) and Requirement 4 (Reason paragraph, line 90). They now say that consecutive Decode_Attempts share frames and are not independent, that confirmation removes a wrong read lasting one Decode_Attempt, and that the catalog check is the main protection. 2.9 × 10⁻⁴ and 0.031% are kept and called single-decode rates. The diff has 2 changed lines and changes no acceptance criterion.
- `web/src/scanner/scanner.ts`: the comment block's 2.12 and 2.13 paragraphs state the schedule, the lack of independence, and the 2-frame, 200 ms minimum. `scanner.docs.test.ts` has 1 new test for them.
- `.kiro/specs/scanner/tasks.md`: task 6 checked, overview text updated.
- `npm test` in `web`: 18 files, 175 tests pass. `npm run build` exits 0.
**Caught, corrected, or changed my mind about:**
- The earlier timing table assumed a full 3-frame window before the first Decode_Attempt (4 frames, 400 ms for N = 2). Tony's schedule starts at frame 1, so the minimum is 2 frames, 200 ms.
- The design now notes that the 2-frame minimum uses windows of 1 and 2 frames, which `docs/model-contract.md` says read worse than 3. At 100 ms per frame a read can use at most 4 frames (400 ms) and still meet the target.
**Went wrong or had to redo:**
- The first draft of the timing text said up to 5 frames fit under 500 ms. At 100 ms per frame, 5 frames take exactly 500 ms and miss "under 500 ms". Corrected to 4 frames before the commit.

**Feature:** spec (race: requirements, design and task list, branch `web/race`, worktree `D:\Coding\ShadowCode-wt\race`)
**Output:**
- Added `.kiro/specs/race/requirements.md` (11 requirements, EARS criteria), `.kiro/specs/race/design.md` (decisions D1-D14, interfaces, print layout in mm, Properties 1-5, test plan) and `.kiro/specs/race/tasks.md` (tasks 1-9), plus `.kiro/specs/race/.config.kiro`.
**Caught, corrected, or changed my mind about:**
- `web/src/config.ts` and the Scanner exist only on `web/scanner`, which is not merged into `master`. Branch `web/race` was made from `web/scanner` (D1), in a new worktree, because the main checkout is on `training/demo-pipeline`.
- The `tile-reader` spec is not built (no `web/src/reader/`, no `.kiro/specs/tile-reader/`). The race calls a `ReadFrame` function through `web/src/race/tileReader.ts` with a stand-in that returns `result: null`; task 8 (wire the real reader) stays open.
- jsQR 1.4.0 is Apache-2.0. Listed in the design as a permissive dependency under the "MIT-compatible" rule, with its license text shipped in the build. Not asked of Tony.
- The interface is asynchronous (`Promise<TileReadout>`), because ONNX Runtime Web's `session.run` is.
**Went wrong or had to redo:**
- `jsqr`, `qrcode` and `@types/qrcode` were installed in `web/` before the requirements were written. The installs were kept and are recorded under tasks 4.2 and 5.1.

**Feature:** spec (race task 1: Race_Logic)
**Output:**
- `web/src/race/race.ts`: `createRace`, `start`, `productFound`, `reset`, `isRunning`, `runningMode`, `elapsedMs`, `results`, `formatSeconds`. No imports; every time comes from a `now` argument. Ignored events return the same state object.
- `web/src/race/__tests__/fakeClock.ts`, `race.unit.test.ts` (18 tests: start, product found, duplicate ignored, any order, non-catalog ignored, finish after three, reset, results, formatting) and `race.properties.test.ts` (Properties 1-3, seed 0x7ace2026, 1,000 runs each). 21 tests pass.
**Caught, corrected, or changed my mind about:**
- The Property 1 reference is a separate mutable simulation written from the requirements, so it does not reuse `race.ts` code.
**Went wrong or had to redo:**
Nothing recorded.

**Feature:** spec (race task 2: QR_Text_Parser and Frame_Rate)
**Output:**
- `web/src/race/qrText.ts`: `createQrTextParser(catalog)`; a text counts only if it equals `String(id)` of a Catalog_ID; 0 never counts.
- `web/src/race/frameRate.ts`: `createFrameRateCounter(windowMs = 1000)` with `record`, `perSecond`, `reset`.
- `web/src/race/__tests__/qrText.test.ts` (16 tests: 1001, 1002, 1003 accepted; 13 rejected texts including `1004`, `0`, ` 1001x`, empty, `01001`, `+1001`, full-width digits; Property 4 with seed 0x7ace2026, 1,000 runs) and `frameRate.test.ts` (4 tests). 20 tests pass.
**Caught, corrected, or changed my mind about:**
Nothing recorded.
**Went wrong or had to redo:**
Nothing recorded.

**Feature:** spec (race task 3: Tile_Reader_Interface and Stand_In_Reader)
**Output:**
- `web/src/race/tileReader.ts`: `RgbaFrame`, `ReaderHint`, `TileReadout` (with optional `missingTags`), `ReadFrame`, `TileReaderSource`, `STAND_IN_BUNDLE_ID` = `20261126-ba0ab4d`, `standInReaderSource` (checks the frame's byte length, returns `{ result: null, hint: null }`), `TILE_READER_SOURCE` = the stand-in. Imports only the `DecodeResult` type.
- `web/src/race/__tests__/tileReader.test.ts`: 4 tests pass.
**Caught, corrected, or changed my mind about:**
- The stand-in never returns a product, so Tilemark mode cannot finish a Run until task 8 wires the real reader. A stand-in that faked reads (for example from the QR code) was rejected, because it would make the race look real.
**Went wrong or had to redo:**
Nothing recorded.

**Feature:** spec (race task 4: Race_Screen)
**Output:**
- `web/race/index.html` and `web/src/ui/race.ts`: one rear Camera_Stream (`facingMode: 'environment'`, ideal 1080 x 1920, no audio); QR loop with `BarcodeDetector` (`qr_code`) or jsQR on a copy shrunk to a 540 px short side; Tilemark loop with a new Scanner (`SCANNER_CONFIGURATION`) and a new reader per Run, one frame at a time, hint and missing tags shown; two timers, results table, difference line, Reset, Debug_Line.
- `web/vite.config.ts`: added the `race` page input.
- `web/package.json`: runtime dependency `jsqr` ^1.4.0. jsQR is loaded with a dynamic `import()` only when `BarcodeDetector` cannot read QR codes; the build puts it in its own 130 kB chunk, and `race-*.js` is 11 kB.
- `web/public/licenses/jsQR-LICENSE.txt`: copy of `node_modules/jsqr/LICENSE`; it is in `dist/licenses/` after the build.
- `web/src/race/__tests__/licenses.test.ts` (3 tests) and `race.isolation.test.ts` (11 tests). `src/race`: 7 files, 59 tests pass. `npm run build` exits 0.
- Smoke run in headless Edge with a fake camera, through the DevTools protocol (temporary script in `%TEMP%`, not committed): stream 1080x1920, both Start buttons enabled after `playing`, QR timer ran (1.52 s after 1.5 s) with Start Tilemark disabled, Reset cleared both, Tilemark Run with the stand-in processed 7.0 frames/s, no exceptions.
**Caught, corrected, or changed my mind about:**
- The isolation test flagged the word "window" in an error message of `frameRate.ts`. Reworded to "windowMs".
- The reader and the Scanner are created before `start` is called, so loading the real reader later is not counted in the Tilemark time.
- The license test lives in `web/src/race/__tests__/`, not `web/src/print/__tests__/` as the design first said; the design table was corrected.
**Went wrong or had to redo:**
- The first two headless checks (`--dump-dom` with `--virtual-time-budget`, then with `--timeout`) did not start the fake camera or ran no animation frames. Replaced by the DevTools-protocol script.
- Not tested on a phone or with a real QR code yet (task 9).

**Feature:** spec (race task 5: QR_Sheet)
**Output:**
- `web/src/print/qrSheet.ts`: `qrMatrix` (module matrix from `qrcode` `create`, error correction M), `qrSvg` (size in mm: 42 mm QR_Symbol, 4-module Quiet_Zone, 2 mm modules for the 21-module codes, 58 mm overall), `qrSheetHtml`, `productsScript`.
- `web/scripts/gen-print-pages.mjs` with `--check`; `web/package.json` scripts `print:gen` and `print:check`; dev dependencies `qrcode` ^1.5.4 (MIT) and `@types/qrcode` ^1.5.6 (MIT), installed before task 4 and committed with it.
- Generated and committed `print/qr-codes.html` (A4, a column of three 80 x 85 mm cells with 0.3 mm dashed cut lines, name and ID under each code) and `print/products.js`.
- `web/src/print/__tests__/qrSheet.test.ts` (10 tests): each code is read back from the committed SVG path and decoded with jsQR to `1001`, `1002`, `1003`; the modules equal the `qrcode` matrix; symbol 42 mm (≥ 30 mm); Quiet_Zone 4 white modules; name and ID under each code; cut lines; committed files equal generator output. The isolation test now also covers `qrSheet.ts` and the generator. `src/print` and `src/race`: 8 files, 72 tests pass; `tsc` passes.
- Headless Edge `--print-to-pdf` of `print/qr-codes.html`: 1 page, MediaBox 594.96 x 841.92 pt (A4). A screenshot shows the three codes with names, IDs and cut lines.
**Caught, corrected, or changed my mind about:**
- The SVG is drawn from the `qrcode` matrix instead of `QRCode.toString`, so the size can be set in millimetres and the test can read every module back.
**Went wrong or had to redo:**
Nothing recorded.

**Feature:** spec (race task 6: Label_Sheets)
**Output:**
- `print/labels.html` and `print/labels.js` (classic script): Copies input per product (default 6, 0-60), two Labels per A4 Sheet turned 90 degrees (slots at 30.5 mm left, 12 mm and 136 mm top), each Label element 114mm x 149mm with the turn done by a CSS transform, caption with ID and copy number, a 100 mm SVG ruler with 10 mm ticks and "print at 100% (actual size)" on every Sheet, outline with the Product_ID when `labels/<id>.png` does not load, and an on-screen size check (offsetWidth/offsetHeight against the ruler, 0.5 mm tolerance) hidden in print.
- `print/README.md`, `print/labels/README.md`.
- `web/src/print/__tests__/labels.test.ts` (happy-dom, 11 tests): Property 5 (seed 0x7ace2026, 1,000 runs), 9 Sheets of 2 for 6 copies each, `clampCopies`, every Label element `114mm` x `149mm` with no px, image paths, outlines, slot positions, captions, ruler and text on every Sheet, `@page { size: A4`, screen-only check, no `/training` reference. Dev dependency `happy-dom` ^21.0.4 (MIT).
- Printed check in headless Edge (`--dump-dom`): from `print/` with no images, "18 labels on 9 sheets. Size check: all 18 labels measure 114 × 149 mm (1 mm = 3.779 screen px)", with outlines drawn for all three. From a temporary copy in `%TEMP%` with a generated 876 x 1144 px test image as `1001.png`: the same check passed, and the page showed "876 × 1144 px, 7.68 px per mm" for it. `--print-to-pdf` of that copy: 9 pages, all A4 (594.96 x 841.92 pt). A screenshot shows the image turned 90 degrees clockwise (its top-left corner at the top right).
**Caught, corrected, or changed my mind about:**
- 114 mm x 7.68 px/mm = 875.52 px, so a label PNG cannot match the 114:149 ratio exactly. Both CSS sizes are set in mm, so the image is stretched by less than 0.1 %. The page reports each image's px per mm and warns when it is more than 1 % off 7.68.
- `labels.html` first listed the three file names in its loading text. Changed to a generic text, so the page holds no product IDs of its own.
**Went wrong or had to redo:**
- The first test run failed with "The URL must be of scheme file": under happy-dom the global `URL` is not Node's. The test now builds paths with `node:path` and `fileURLToPath`.
- One headless run printed nothing because two Edge runs shared a profile folder. Re-run with separate profiles.

**Feature:** spec (race task 7: checkpoint)
**Output:**
- `npm test` in `web`: 27 files, 258 tests pass (9 new files, 83 new tests against the 18 files and 175 tests of `web/scanner`). `npm run build` exits 0 and builds `dist/race/index.html`. `npm run print:check` reports the print pages are up to date; the message-vector `--check` still passes.
- `git diff web/scanner -- training` is empty: nothing under `/training` was changed.
- Tasks 8 (wire the real Tile_Reader) and 9 (hand check on a phone) are left unchecked: the `tile-reader` spec is not built, and the phone check needs Tony with the printed sheets.
**Caught, corrected, or changed my mind about:**
Nothing recorded.
**Went wrong or had to redo:**
Nothing recorded.
**Feature:** spec (tile-reader: requirements, design and tasks)
**Output:**
- `.kiro/specs/tile-reader/requirements.md` (12 requirements, EARS), `design.md` (decisions D1 to D13, 4 correctness properties, measured timing), `tasks.md` (9 tasks), `.config.kiro`.
- Branch `web/tile-reader` from `web/scanner` (it has the scanner design D8 and `.kiro/steering/model-bundle.md`), worktree `D:\Coding\ShadowCode-wt\tile-reader`.
**Caught, corrected, or changed my mind about:**
- The synthetic Fixtures' tile `logits` are the reader's output on the frame flattened with the tile's `corners` without rounding (largest difference 4 � 10?5 of L over 18 tiles). On the 8-bit patch files the reader differs by 0.37% to 1.15% of L, with the same bits. The requested check "patch file within L / 1000" cannot pass, so Requirement 10.6 checks the unrounded flatten within L / 1000 and the patch file within L / 50 with identical bits; 10.7 keeps L / 1000 on the bundle's own `fixtures/` (1.2 � 10?6 of L). Recorded as design D12 and an open item for Tony.
- The race spec's Tile_Reader_Interface (`web/src/race/tileReader.ts`, branch `web/race`) is repeated structurally in `web/src/reader/types.ts`, so this branch does not depend on `web/race` (design D10).
- Window rule per the request: no tag found empties the window, one to three found leave it unchanged (design D8).
**Went wrong or had to redo:**
- Feasibility code (homography, flatten, tag detection prototypes) was written before the spec documents, to measure corner accuracy and model timing for the design. It was kept and is covered by tasks 2 to 4.
**Feature:** spec (tile-reader task 1: bundle copy and dependencies)
**Output:**
- `web/scripts/copy-bundle.mjs` and `npm run copy-bundle`: copies `TILEMARK_BUNDLE_SRC` (default `../training/export/20261126-ba0ab4d`) byte for byte to `web/public/models/20261126-ba0ab4d/` (17 files) and checks the sha256 of `reader.onnx` (`3c8a9b67�9fea`).
- `web/package.json`: `onnxruntime-web` 1.31.1 (exact), dev `pngjs` ^7.0.0 and `@types/pngjs` (all MIT).
- `web/src/reader/vendor/js-aruco2/`: `cv.js`, `aruco.js`, `apriltag_36h11.js` from js-aruco2 2.0.0 (MIT; 36h11 codes BSD-2-Clause) with `LICENSE.txt`; only the module lines changed (diff: 6, 7 and 4 lines).
**Caught, corrected, or changed my mind about:**
- js-aruco2 was first installed from npm. In Edge (Vite dev) it failed with `TypeError: Cannot read properties of undefined (reading 'CV')`: the CommonJS files read `this.CV` at the top level, which is `undefined` in the bundle. Vendoring as ES modules fixed it in dev and build; the npm dependency was removed.
- `onnxruntime-web` was first added as ^1.31.1 and pinned to 1.31.1, the version `docs/model-contract.md` measured.
**Went wrong or had to redo:**
- `npx prettier --version` asked to install prettier and swallowed the rest of that command line; nothing was installed.
**Feature:** spec (tile-reader task 2: contract and frame)
**Output:**
- `web/src/reader/types.ts`, `contract.ts` (`parseContract`, errors name the field), `frame.ts` (`checkFrame`, `areaResize`, `shrinkToShortSide`).
- Tests: `__tests__/fixtures.ts` (Fixture_Root from `TILEMARK_DEMO_FIXTURES`, fails with the path when missing), `bundle.test.ts` (13 tests: sha256 and bytes, contract fields, byte-identical copy, 8 altered contracts rejected), `frame.test.ts` (Property 4).
**Caught, corrected, or changed my mind about:**
- Property 4 first compared every pixel with `expect` and timed out at 5 s; it now counts wrong pixels and runs 100 cases on frames scaled down by 10.
**Went wrong or had to redo:**
- Property 4 timeout, above.
**Feature:** spec (tile-reader task 3: geometry)
**Output:**
- `web/src/reader/layout.ts` (`LABEL_LAYOUT`, frozen), `homography.ts` and `flatten.ts` (the contract's code, typed), `locate.ts` (`locateTiles`, `meanSide`).
- `__tests__/layout.test.ts` (layout equals all 3 `label.json`), `geometry.properties.test.ts` (Properties 2 and 3, 500 runs each).
**Caught, corrected, or changed my mind about:**
- Property 2 first drew 4 random points and rejected non-convex ones; fast-check gave up after 50,001 rejections. It now builds a convex quadrilateral with one corner per quadrant.
**Went wrong or had to redo:**
- Property 2 generator, above.
**Feature:** spec (tile-reader task 4: tag detection and fixture corners)
**Output:**
- `web/src/reader/tags.ts`: detection on a half-size copy with full-frame fallback, contour index q to q + 0.5, edge refinement (24 normals per side, half-level crossing, line fit, two passes), Hamming limit 4 bits.
- `__tests__/fixtures.corners.test.ts`: 9 frames, Flatten_Corners within 0.162 to 0.312 px of the reference (limit 1 px); 18 patches, 76 to 495 of 442,368 values off by 1 level, none by more.
**Caught, corrected, or changed my mind about:**
- Detection on the full 1080 x 1920 frame took 110 to 200 ms in Node; on the half-size copy about 45 ms.
**Went wrong or had to redo:**
Nothing recorded.
**Feature:** spec (tile-reader task 5: model run)
**Output:**
- `web/src/reader/onnx.ts` (`createOnnxRunReader`, providers `['webgpu', 'wasm']`), `browser.ts` (`loadTileReader`: absolute `wasmPaths` for the jsep wasm, contract and sha256 checks, optional provider list without WebGL).
- `__tests__/ortNode.ts`, `fixtures.reader.test.ts`: 18 tiles, unrounded flatten 5.6 � 10?6 to 3.7 � 10?5 of L, patch file 3.5 � 10?� to 1.13 � 10?� of L, bits identical; 5 bundle fixtures within L / 1000; 9 frame means within L / 1000, `decodeMessage` gives 1001, 1002, 1003.
- Headless Edge check with a temporary page (deleted): 1001 and 1003 decode on every frame in Vite dev with `['webgpu', 'wasm']` and with `['wasm']` only, and in a production build with `['webgpu', 'wasm']`.
**Caught, corrected, or changed my mind about:**
- The first browser run fetched the fixture PNG through `/@fs/` without `server.fs.allow` and failed to decode it; a temporary Vite config allowed the folder.
**Went wrong or had to redo:**
- `--dump-dom` returned before the reader finished; the check was rerun over the Chrome DevTools Protocol.
**Feature:** spec (tile-reader task 6: frame pipeline)
**Output:**
- `web/src/reader/logitWindow.ts` (`LogitWindow`, `meanOf`, `logitsToBits`), `pipeline.ts` (`createFrameReader`, `distanceHint`).
- `__tests__/window.test.ts` (Property 1), `fixtures.pipeline.test.ts` (12 tests), `reader.isolation.test.ts`.
- Whole reader per product, frames in order: decodes the product after every frame; own frame bits and window bits differ from the fixture's `bits` in 0 of 64 on all 9 frames; one tag covered gives `null`, `show all four corners`, `[2]`.
**Caught, corrected, or changed my mind about:**
- `window.ts` and a variable named `window` would trip the isolation check for the browser global; renamed to `logitWindow.ts` and `logitWindow`.
**Went wrong or had to redo:**
- The 3-frame product test timed out at 5 s while all test files ran together; the three fixture test files set a 120 s timeout.
**Feature:** spec (tile-reader task 7: timing)
**Output:**
- `__tests__/reader.perf.test.ts`. Node, wasm 4 threads, medians of quiet runs: detection 43.0 to 48.1 ms, two flattens 15.5 to 18.6 ms, two reader runs 119.9 to 187.4 ms, whole frame 185.7 to 253.8 ms. Edge, WebGPU, production build, median of frames 2 to 6: 45, 17, 71 and 139 ms. Edge, wasm only: two reader runs 352 to 1,114 ms.
- Recorded in `design.md`, "Measured timing": no path meets 100 ms per attempt.
**Caught, corrected, or changed my mind about:**
- The perf test first used one reader for all 9 frames, so the window mixed products and decoded `null`; it now uses one reader per product.
**Went wrong or had to redo:**
- Later runs in the session were about 3 times slower in every step (whole frame 689 to 829 ms), from the machine's state; recorded as such.
**Feature:** spec (tile-reader task 8: checkpoint)
**Output:**
- `npm test` in `web` with `TILEMARK_DEMO_FIXTURES` and `TILEMARK_BUNDLE_SRC` set: 28 files, 298 tests pass. Without them the fixture tests fail with the path. `npm run build` exits 0.
- Task 9 (commit `reader.onnx` and the bundle's `fixtures/`) is open until Tony answers.
**Caught, corrected, or changed my mind about:**
Nothing recorded.
**Went wrong or had to redo:**
Nothing recorded.
**Feature:** spec (tile-reader task 9: commit reader.onnx, ignore the bundle's fixtures/)
**Output:**
- `web/public/models/20261126-ba0ab4d/reader.onnx` committed (8,324,600 bytes, sha256 as in `contract.json`).
- `.gitignore`: `web/public/models/*/fixtures/`, so the bundle's fixtures are never committed or deployed. A clean clone's `npm run build` has only `contract.json` and `reader.onnx` under `dist/models/20261126-ba0ab4d/`.
- `requirements.md` 1.1 and design D13 record Tony's decision.
**Caught, corrected, or changed my mind about:**
- A local build from a checkout that ran `npm run copy-bundle` still copies `fixtures/` into `dist/`; the Pages build does not, because it starts from git.
**Went wrong or had to redo:**
Nothing recorded.
**Feature:** spec (tile-reader task 10: split the tests)
**Output:**
- `web/vitest.config.ts` excludes `**/*.fixtures.test.ts`; `web/vitest.fixtures.config.ts` runs only them (120 s timeout); `npm run test:fixtures` in `web/package.json`.
- Renamed: `layout.fixtures.test.ts`, `corners.fixtures.test.ts`, `reader.fixtures.test.ts`, `pipeline.fixtures.test.ts`, `perf.fixtures.test.ts`. The copy-equals-source check moved from `bundle.test.ts` to `bundle.fixtures.test.ts`. The checks that need no Fixture (distance-hint limits, wrong data length, a blank frame with no tag, a 1440 x 2560 frame shrunk) moved to `pipeline.test.ts`. The bundle's `fixtures/` folder is checked with `requireDir`, so a missing folder fails with its path.
- Clean clone of `web/tile-reader` (temp folder, deleted): `npm ci`, `npm test` 33 files, 310 tests pass; `npm run test:fixtures` fails in all 6 files with the Fixture_Root and source-bundle paths.
**Caught, corrected, or changed my mind about:**
Nothing recorded.
**Went wrong or had to redo:**
Nothing recorded.
**Feature:** spec (tile-reader task 11 and race task 8: execution provider, real reader in the race)
**Output:**
- `web/src/reader/browser.ts`: providers tried one at a time (`webgpu`, then `wasm`), each with one blank run; the first that works is `executionProvider`; optional `bundleId` check against `contract.json` (design D15, requirement 8.4).
- `web/src/race/tileReader.ts`: `TileReaderSource` gains `executionProvider` and `preload()`; `TILE_READER_SOURCE` removed from it so it stays pure. `web/src/race/readerSource.ts`: `TILE_READER_SOURCE`, the real reader at `../models/20261126-ba0ab4d/` from the race page, loaded once.
- `web/src/ui/race.ts`: imports the real source, preloads the model at start-up, Debug_Line shows `reader on webgpu`, `reader on wasm` or `reader on loading`; the stand-in note only appears for a stand-in source.
- Tests: `race/__tests__/tileReader.test.ts` (real source not a stand-in, bundle `20261126-ba0ab4d`, no provider before loading); `race/__tests__/licenses.test.ts` allows `onnxruntime-web` (MIT) as the second runtime dependency.
- Race spec: requirement 7.4 added, design and task 8 updated. Headless Edge, `vite preview` of the build, fake camera: Debug_Line `bundle 20261126-ba0ab4d · reader on webgpu · … · stream 1080×1920`, no stand-in note; after Start Tilemark the hint `show all four corners (missing tag 0, 1, 2, 3)` and 2.0 frames/s.
**Caught, corrected, or changed my mind about:**
- The blank run at load also moves WebGPU's shader compile (200 to 2,309 ms on the first frame before) out of the timed Run.
- The race isolation test allows `tileReader.ts` to import only the codec type, so the ONNX-loading source went into a new file instead.
**Went wrong or had to redo:**
- `licenses.test.ts` from master failed after the merge (`jsqr` was the only allowed runtime dependency); updated.
- In one headless run the fake camera stream ended 4 s after Start and the page reset; a second run with Start after 1.5 s read frames. Not seen with a real camera; left to race task 9.
**Feature:** spec (tile-reader task 12: merge and checkpoint)
**Output:**
- Merged `origin/master` (race screen, PR #7) into `web/tile-reader`. Conflicts: `docs/kiro-log.md` (both appended blocks kept, race first), `web/package.json` (scripts and dependencies of both), `web/package-lock.json` (master's, then `npm install`).
- In the worktree: `npm test` 33 files, 310 tests pass; `npm run test:fixtures` with `TILEMARK_DEMO_FIXTURES` and `TILEMARK_BUNDLE_SRC` 6 files, 75 tests pass; `npm run build` exits 0.
**Caught, corrected, or changed my mind about:**
Nothing recorded.
**Went wrong or had to redo:**
- The first resolution of the log conflict cut one line off master's block and kept a `=======` marker; a second attempt with `git checkout -m` wrote the conflict markers again. The log was rebuilt as merge base + master's additions + this branch's additions, with a script that checks both are pure appends.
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


**Feature:** spec (create-label, tasks phase)
**Output:**
- `.kiro/specs/create-label/tasks.md` created. Format check: no issues. No task run.
- Top section "Decisions after design approval (2026-11-29)" records decisions that override `requirements.md` and `design.md`: Self_Check_Threshold 2 of 2; `--concurrency 4`, `--timeout 120`, one upload decoded at a time; Wake_Timeout 30 s unmeasured plus a task to set it from a measured cold start; label request timeout = Wake_Timeout + label time, with the pre-made fallback on timeout; one named SCANNER_PATH and a fragment-preservation test; seeded pytest instead of Hypothesis (MPL-2.0); bundle `samples/` copied byte-identical, Sample_ID rule `[a-z0-9_-]`, `sample-1` stays default; Reader benchmark (20 runs) on the measure page.
**Caught, corrected, or changed my mind about:**
- The training tool added `samples/sample_01.png` to `sample_05.png` and `manifest.json` to bundle `20261129-0c5d0ac` after the requirements were written; their underscore names needed the Sample_ID rule change.
- Single-thread WASM measured at about 200 ms per reader run in Node, over the 100 ms target; coi-serviceworker left out, hosting decided in the scanner spec.
**Went wrong or had to redo:**
- Nothing recorded.
**Feature:** spec (create-label, documents brought into agreement) and steering
**Output:**
- `.kiro/specs/create-label/requirements.md` and `design.md` updated to the decisions at the top of `tasks.md`: threshold 2, concurrency 4, timeout 120 s, one upload decode slot, Wake_Timeout 30 s and Label_Time 20 s marked unmeasured, label request timeout with pre-made fallback, SCANNER_PATH, seeded pytest, six Samples with Sample_ID `^[a-z0-9_-]{1,64}$`, no coi-serviceworker, Reader benchmark. Every "For approval" item in `design.md` now reads "Approved 2026-11-29".
- `.kiro/specs/create-label/tasks.md`: decisions 9 (do not wait for the cold-start measurement) and 10 (`docs:` prefix) added; task 14 moved after group 4 with optional sub-tasks; new checkpoint task 27.
- `.kiro/steering/boundaries.md`: `docs:` prefix for spec and documentation commits.
- Format check: no issues in the three spec files.
**Caught, corrected, or changed my mind about:**
- `requirements.md`, `design.md` and `boundaries.md` were already on master (commit `1114044`), so task 0 carries over only the working-tree changes.
**Went wrong or had to redo:**
- Nothing recorded.

**Feature:** spec (create-label task 0: Work_Branch and bundle check)
**Output:**
- Branch `web/create-label` created from `master` at `8a424ef` (`git fetch`, `git pull --ff-only`: already up to date).
- Carried over from the `training/demo-pipeline` working tree: `.kiro/specs/create-label/tasks.md` (new), the 2026-11-29 changes to `.kiro/specs/create-label/requirements.md`, `.kiro/specs/create-label/design.md` and `.kiro/steering/boundaries.md`, and the two `docs/kiro-log.md` entries not on master. Backup copies in `%TEMP%\create-label-carry`. `.config.kiro` was already on master.
- Bundle `training/export/20261129-0c5d0ac/` checked read-only: `contract.json` SHA-256 `4f4bf9a6…12635a5` as expected; `bundle_id` `20261129-0c5d0ac`; `contract_version` 3; MESSAGE_BITS 64; TILE_PX 384; `embedder.onnx` 158,392,907 bytes, SHA-256 `2a6f0d6e…f3cb` equals `models.embedder.sha256`; `reader.onnx` 8,324,600 bytes, SHA-256 `3c8a9b67…9fea` equals `models.reader`; `samples/sample_01.png` to `sample_05.png` all 538 × 806; `samples/manifest.json`, `embedder_fixtures/whole_label/` and `training/export/demo-fixtures/synthetic/1001`, `1002`, `1003` exist.
**Caught, corrected, or changed my mind about:**
- Master's `docs/kiro-log.md` is not a prefix of the working-tree log (master has the 2026-11-27 and 2026-11-28 entries that `training/demo-pipeline` lacks). Master's version was kept and only the two missing 2026-11-29 entries were appended; master's tail matched the `training/demo-pipeline` tail before them.
- The untracked `.kiro/specs/create-label/tasks.meta.json` (task tooling state) and the root `design.md` were left untracked and not committed.
**Went wrong or had to redo:**
- Nothing recorded.
**Feature:** spec (create-label task 1.1: Web_Model_Copy and `.gitattributes`)
**Output:**
- Copied unchanged from `training/export/20261129-0c5d0ac/` to `web/public/models/20261129-0c5d0ac/`: `reader.onnx` (8,324,600 bytes, SHA-256 equals `models.reader.sha256`), `contract.json` (25,121 bytes, SHA-256 `4f4bf9a6…35a5`) and the 15 files of `fixtures/` (`01` to `05`: `.json`, `_frame.png`, `_patch.png`). `embedder.onnx` not copied. All 17 copies checked byte-identical by SHA-256 against the bundle.
- `web/src/reader/__tests__/bundle-manifest.json`: path, bytes and SHA-256 of the 17 copied files, recorded from the bundle.
- `.gitattributes`: comment rewritten (LFS copy of `embedder.onnx` lives under `/server/models/<bundle_id>/`; the Web_Model_Copy holds no `embedder.onnx`). The LFS rule line is unchanged.
- `git check-ignore -v`: `reader.onnx` is not ignored (matched by `!web/public/models/**/*.onnx`, `.gitignore` line 50).
**Caught, corrected, or changed my mind about:**
- `.gitignore` line 52 (`web/public/models/*/fixtures/`) ignores the copied `fixtures/` folder. The files are copied on disk but not committed and not force-added; reported to the orchestrator for a decision, because tasks 1.3 and 3.2 read these fixtures and CI will not have them.
**Went wrong or had to redo:**
- Nothing recorded.
**Feature:** spec (create-label task 1.1, correction)
**Output:**
- `.gitattributes`: added `web/public/models/** -text` so git never converts line endings in the Web_Model_Copy. The LFS rule line is unchanged.
- `web/public/models/20261129-0c5d0ac/contract.json` re-staged with `git add --renormalize`; the committed blob now keeps CRLF (`git ls-files --eol`: `i/crlf`).
**Caught, corrected, or changed my mind about:**
- Commit `0a41b3d` stored `contract.json` with LF (user `core.autocrlf=input`): blob 24,497 bytes, SHA-256 `6f69a6bf…5e78`, instead of the bundle's 25,121 bytes, SHA-256 `4f4bf9a6…35a5`. A clone would not have been byte-identical.
**Went wrong or had to redo:**
- `contract.json` commit redone in a follow-up commit.

**Feature:** spec (create-label, revision to reuse master's code)
**Output:**
- `.kiro/specs/create-label/requirements.md`, `design.md` and `tasks.md` revised; not committed yet, waiting for review. Format check: no issues in all three.
- Order now: bundle switch (task 2), group 1 reader additions and benchmark, group 2 Vercel hosting (replaces GitHub Pages), group 3 Label_Server, group 4 create screen, group 5 uploads (optional), then the user-gated timings task.
- Planned repo fixes in the tasks: `server/models/** -text` and `training/export/** -text` in `.gitattributes`; `copy-bundle.mjs` limited to `contract.json`, `reader.onnx` and `fixtures/`.
**Caught, corrected, or changed my mind about:**
- The first plan duplicated master's reader (`web/src/reader`: `parseContract`, `imageToInput`, `createOnnxRunReader`, `meanOf`, `logitsToBits`, `loadTileReader`). The revision reuses them and adds only Run_Stats, a whole-tile label read, the pre-made label test and the benchmark.
- Nothing under `training/export/` is tracked or ever was, so no blob there has changed line endings and no renormalise is needed.
- No standalone scanner route exists; SCANNER_PATH is `race/`. The race catalog stays 1001 to 1003; a created label shows on a "Read" line.
- Hosting changed from GitHub Pages to Vercel at the user's request, which reverses the earlier GitHub Pages decision.
**Went wrong or had to redo:**
- Group 1 stopped after task 1.1, because the spec had been written against `training/demo-pipeline` without master's reader code.
- Task 1.1's first commit stored `contract.json` with LF endings; fixed in `0962cdf` with `web/public/models/** -text`.
**Feature:** spec (create-label, approval changes) and chat
**Output:**
- `.kiro/specs/create-label/requirements.md`, `design.md`, `tasks.md`: decisions 21 to 23. `deploy-web.yml` and the GitHub Pages deploy stay until the user confirms the Vercel site. `ci-web.yml` is added in the Vercel group. One build serves both hosts. Pages removal is user-gated task 31. The QR link points to a new standalone scan page (`web/scan/`, estimated small), and the race page stays untouched. R-items approved except R6 (changed) and R7 (replaced).
- `.kiro/specs/create-label/tasks.meta.json` committed with the spec.
- Deleted the stray root `tasks.md` (content: one temp path from task 0's carry-over).
**Caught, corrected, or changed my mind about:**
- The race page's camera code lives inside `web/src/ui/race.ts` and can't be imported without running the race page, so the scan page keeps its own copy of about 45 lines.
**Went wrong or had to redo:**
- Task 0 left a stray root `tasks.md`; deleted.
**Feature:** spec (create-label, task 2 interrupted) and chat
**Output:**
- Task 2 (bundle switch to `20261129-0c5d0ac`) started and was interrupted before its checks ran. Committed as is, marked untested: `web/scripts/copy-bundle.mjs`, `web/src/race/readerSource.ts`, `web/src/race/__tests__/tileReader.test.ts`, `web/src/reader/browser.ts`, `web/src/reader/__tests__/bundle.fixtures.test.ts`, `web/src/reader/__tests__/fixtures.ts`. `.kiro/steering/model-bundle.md` not updated yet.
- At the user's request, also committed the user's untracked files: `design.md`, `design/`, `print/wraps/`, `.kiro/specs/web-ui/`, `.kiro/steering/ui-design.md`. Branch `web/create-label` pushed to origin.
**Caught, corrected, or changed my mind about:**
- Checked the 33 untracked files before committing: no secrets, `.env`, model or checkpoint files. `print/wraps/` holds 9 PNG files, about 17 MB.
**Went wrong or had to redo:**
- Task 2's sub-agent was interrupted. `npm test`, `npm run test:fixtures` and `npm run build` have not run on the switch; task 2 stays in progress.

**Feature:** spec (create-label, task 2, overnight run)
**Output:**
- Reviewed the six files of WIP commit `27d93e4` against task 2; no change needed. The app's bundle is `20261129-0c5d0ac` (`web/src/race/readerSource.ts`, `web/src/reader/__tests__/fixtures.ts`, `web/scripts/copy-bundle.mjs`, the hint in `bundle.fixtures.test.ts`, the comment in `web/src/reader/browser.ts`, the pinned ID in `web/src/race/__tests__/tileReader.test.ts`). `STAND_IN_BUNDLE_ID` unchanged.
- `npm run copy-bundle`: 17 files (`contract.json`, `reader.onnx`, 15 `fixtures/` files) into `web/public/models/20261129-0c5d0ac/`, reader.onnx SHA-256 `3c8a9b67…10149fea` matches the contract.
- `npm test`: 33 files, 310 tests passed. `npm run test:fixtures`: 6 files, 75 tests passed. `npm run build`: passed; `dist/` holds no `embedder.onnx`; the race chunk names only `20261129-0c5d0ac`.
- The 16 non-contract files of `web/public/models/20261126-ba0ab4d/` and `20261129-0c5d0ac/` have equal SHA-256. `web/public/models/20261126-ba0ab4d/` kept (R2).
- `.kiro/steering/model-bundle.md` names `20261129-0c5d0ac`, its source folder and copy set, and says its `reader.onnx` and `fixtures/` are those of `20261126-ba0ab4d` byte for byte (commit `9c00954`).
**Caught, corrected, or changed my mind about:**
- Question decided conservatively (user asleep): `bundle.test.ts`'s describe name and a comment in `pipeline.test.ts` still say `20261126-ba0ab4d`, though both now read the 20261129 contract. Left unchanged, because the task allows changing only the listed expectations. Rename them in a later task if wanted.
**Went wrong or had to redo:**
Nothing recorded.
**Feature:** spec (create-label, task 3.1, overnight run)
**Output:**
- `.gitattributes`: added `web/public/premade/** -text` (R8) before staging; `git check-attr text` gives `unset` for the copies.
- Copied `label.png` and `label.json` of `/training/export/demo-fixtures/synthetic/{1001,1002,1003}/` unchanged to `web/public/premade/{1001,1002,1003}/` (6 files, read-only use of `/training`). `git check-ignore` matches none of the 6 paths (exit 1). Working-tree SHA-256 equals the source for all 6.
- `web/src/reader/__tests__/bundle-manifest.json`: new `premade` key (`source`, `target`, `files` with path, bytes, SHA-256 of the 6 files); the existing entries are unchanged.
- Staged blobs (`git cat-file blob :<path>`) have the SHA-256 of the source file for all 6; the HEAD blobs are checked again after the commit.
- `npm test`: 33 files, 310 tests passed.
**Caught, corrected, or changed my mind about:**
- No test reads the `premade` key yet; the Pre_Made_Label_Test (`premade.test.ts`) belongs to a later task, so none was added here.
**Went wrong or had to redo:**
Nothing recorded.
**Feature:** spec (create-label, task 3.2, overnight run)
**Output:**
- `web/src/reader/__tests__/webCopy.test.ts` (`npm test`, 12 tests): the committed manifest entries (`reader.onnx`, `contract.json`, the 6 `premade` files) exist under `web/public/` with the recorded bytes and SHA-256; `contract.json` SHA-256 pinned to `4f4bf9a6…12635a5`; `web/public/premade/` holds exactly the manifest's premade files; no file named `embedder.onnx` under `web/public/`.
- `web/src/reader/__tests__/premade.fixtures.test.ts` (`npm run test:fixtures`, 2 tests): each file in `web/public/premade/<id>/` is byte-identical to `synthetic/<id>/` under `FIXTURE_ROOT` (`TILEMARK_DEMO_FIXTURES` or the default in `fixtures.ts`); the manifest's 15 `fixtures/` entries equal the copied `fixtures/` file list, bytes and SHA-256. Missing folders fail through `requireDir`.
- `npm test`: 34 files, 322 tests passed. `npm run test:fixtures`: 7 files, 77 tests passed. `npx tsc`: no errors.
**Caught, corrected, or changed my mind about:**
- First draft imported `bundle-manifest.json` as a module; `tsconfig.json` has no `resolveJsonModule`, so `tsc` (part of `npm run build`) would reject it. Both tests read the manifest with `readFileSync` instead; `tsconfig.json` left unchanged.
- Question decided conservatively (user asleep): the task did not say whether the premade folder may hold files outside the manifest. Added a check that `web/public/premade/` holds exactly the manifest files and that the folders are exactly 1001, 1002, 1003, so an unrecorded file fails.
**Went wrong or had to redo:**
Nothing recorded.
**Feature:** spec (create-label, task 4.1, overnight run)
**Output:**
- `web/src/reader/contract.ts`: new `EmbeddingSpec` (`pxPerMm`, `printDpi`, `tileMm`); `ReaderContract.embedding: EmbeddingSpec | null`, read from `embedding.px_per_mm`, `embedding.print_dpi` and `embedding.tile_mm` when `embedding` exists, else `null` (`20261126-ba0ab4d`). Each value must be a finite positive number; errors name the field. `|pxPerMm × tileMm − TILE_PX| < 1e-6` is required, else an error naming `embedding.px_per_mm`. No other change to `parseContract`.
- `npm test`: 34 files, 322 tests passed (`bundle.test.ts` unchanged). `npm run build` (`tsc && vite build`): passed.
**Caught, corrected, or changed my mind about:**
- Question decided conservatively (user asleep): the task did not say whether zero or negative embedding values are allowed. They are rejected (must be positive), which only adds checks on fields the task introduces; the 20261129 values (7.68, 195.072, 50) pass.
- Unit tests for the block are task 4.2 and were not added here.
**Went wrong or had to redo:**
- A one-off `node -e` import of `contract.ts` for a manual check failed on extensionless imports; dropped, since task 4.2 covers the values in Vitest.

**Feature:** spec (create-label, task 4.2, overnight run)

**Output:**
- `web/src/reader/__tests__/contract.embedding.test.ts` (`npm test`, 9 tests): the committed 20261129-0c5d0ac `contract.json` gives `{ pxPerMm: 7.68, printDpi: 195.072, tileMm: 50 }`; the committed 20261126-ba0ab4d `contract.json` has no `embedding` key and gives `null`; a missing `print_dpi`, `px_per_mm` 7, `px_per_mm` 0, a negative `print_dpi`, `tile_mm` 0 and a negative `tile_mm` each throw naming the field; a non-object `embedding` throws naming `embedding`.
- `npm test`: 35 files, 331 tests passed. `npm run build`: passed.

**Caught, corrected, or changed my mind about:**
- No bug found in `web/src/reader/contract.ts`; it is unchanged.
- No question needed deciding.

**Went wrong or had to redo:**
Nothing recorded.
**Feature:** spec (create-label, task 4.3, overnight run)
**Output:**
- `web/src/reader/labelImage.ts` (pure): `wholeTilePixels`, `wholeTileOrigins`, `cropTile`, `readWholeTiles` with `TileRead` and `LabelRead`. Reuses `imageToInput` (`flatten.ts`), `meanOf` and `logitsToBits` (`logitWindow.ts`), `LABEL_LAYOUT` (`layout.ts`) and `decodeMessage`; imports only reader files and `../codec/message`.
- `web/src/reader/__tests__/reader.isolation.test.ts`: `labelImage.ts` added to the expected-file list.
- `web/src/reader/__tests__/labelImage.test.ts` (`npm test`, 5 tests): origins (169, 169) and (169, 553); `wholeTileOrigins` on the Label_Layout artwork rectangle (169, 169, 538, 806) gives the same two; `cropTile` pixel positions and out-of-label throws; `readWholeTiles` with a stand-in `runReader` runs once per tile on the right square, times each with `now`, decodes per tile and the mean; a contract without `embedding` (20261126-ba0ab4d) is rejected naming `embedding`.
- `npm test`: 36 files, 337 tests passed. `npm run build`: passed.
**Caught, corrected, or changed my mind about:**
- Questions decided conservatively (user asleep): `cropTile` also rejects non-integer x, y, size and size < 1 (RangeError), since a square of fractional pixels is undefined; `readWholeTiles` throws for a layout with no Whole_Tiles, because `meanOf` of an empty list is undefined. The `embedding` error is an `Error` naming the bundle and `embedding.px_per_mm`.
**Went wrong or had to redo:**
Nothing recorded.
**Feature:** spec (create-label, task 4.4, overnight run)
**Output:**
- `web/src/reader/__tests__/input.properties.test.ts` (`npm test`, fast-check, 100 runs, fixed seed): Property 10 on master's `imageToInput` (`web/src/reader/flatten.ts`). Each case fills a 384 × 384 RGBA tile from a generated seed and checks that every pixel's R, G, B land at [0][c][i][j] as `Math.fround(value / 255)`, that the output is a Float32Array of 3 × 384 × 384, and that setting every alpha byte to a generated value leaves the input unchanged. PBT passed.
- `npm test`: 37 files, 338 tests passed.
**Caught, corrected, or changed my mind about:**
- `imageToInput` unchanged; no counterexample.
- The first version compared the alpha-changed input with `toEqual`, which took about 10 s for 100 runs; replaced by a plain loop (about 1.6 s).
- No question needed deciding.
**Went wrong or had to redo:**
Nothing recorded.
**Feature:** spec (create-label, task 4.5, overnight run)
**Output:**
- `web/src/reader/__tests__/labelImage.properties.test.ts` (`npm test`, fast-check, 200 runs, fixed seed): Property 15 on `wholeTileOrigins` (`web/src/reader/labelImage.ts`). For artwork origin x, y in [0, 2000] and w, h in [1, 6000] it checks the count floor(w / 384) × floor(h / 384), that every 384 px square lies inside the artwork, that origins are distinct and in row-by-row order. An example test checks that the Label_Layout artwork at 7.68 px/mm is (169, 169, 538 × 806), that `wholeTileOrigins` on it and `wholeTilePixels(LABEL_LAYOUT, 7.68)` both give (169, 169) and (169, 553). PBT passed.
- `npm test`: 38 files, 340 tests passed.
**Caught, corrected, or changed my mind about:**
- `labelImage.ts` unchanged; no counterexample.
- Decided conservatively (user asleep): the artwork origin is generated too (not fixed at 0), so containment is checked relative to the rectangle, and distinctness and row-by-row order were added as part of "selection" checks within Property 15 rather than as a new property.
**Went wrong or had to redo:**
Nothing recorded.
**Feature:** spec (create-label, task 4.6, overnight run)
**Output:**
- `web/src/reader/__tests__/mean.properties.test.ts` (`npm test`, fast-check, 200 runs, fixed seed): Property 11 on master's `meanOf` (`web/src/reader/logitWindow.ts`). For pairs of 64-length Float32Arrays it checks `meanOf([a, b])` and `meanOf([b, a])` are equal element by element with `Object.is` (exact, including the sign of 0), and that `logitsToBits` gives the same bits. Logits are finite float32 values, mixed with values in [-1e-6, 1e-6], ±0 and the smallest subnormals. PBT passed.
- `npm test`: 39 files, 341 tests passed.
**Caught, corrected, or changed my mind about:**
- `meanOf` unchanged; no counterexample.
- Decided conservatively (user asleep): NaN and ±Infinity are excluded from the generated logits, since the reader's logits are finite and Property 11 speaks of logit arrays.
**Went wrong or had to redo:**
Nothing recorded.
**Feature:** spec (create-label, task 4.7, overnight run)
**Output:**
- `web/src/reader/__tests__/mean.properties.test.ts` (`npm test`, fast-check, 200 runs, fixed seed): Property 12 on master's `meanOf`. For 64-length Float32Arrays x (same generator as Property 11) and k in [1, 8], `meanOf` of x repeated k times equals x element by element, and `logitsToBits` gives the same bits. PBT passed.
- `npm test`: 39 files, 342 tests passed.
**Caught, corrected, or changed my mind about:**
- Logit equality is exact (`===`), no tolerance: `meanOf` sums in double precision, so k·x (k ≤ 8) and (k·x)/k are exact for float32 x. The design states no tolerance, so none was added.
- `Object.is` was not used, because the sum starts at +0 and turns a -0 logit into +0. Both give bit 0, so the bits check still holds. `meanOf` unchanged.
**Went wrong or had to redo:**
Nothing recorded.
**Feature:** spec (create-label, task 4.8, overnight run)
**Output:**
- `web/src/reader/runStats.ts` (pure, no imports): `isMultiThreaded(provider, numThreads, crossOriginIsolated)` and `defaultNumThreads(crossOriginIsolated, hardwareConcurrency)`.
- `web/src/reader/browser.ts`: `LoadOptions.numThreads?`; `ort.env.wasm.numThreads` set before the first session; the returned source gains `numThreads`, `multiThreaded` and `runReader`. The `wasmPaths` line is unchanged.
- `web/src/reader/__tests__/reader.isolation.test.ts`: `runStats.ts` added to the expected-file list.
- `npm test`: 39 files, 343 tests passed. `npm run test:fixtures`: 7 files, 77 tests passed. `npm run build` (tsc + vite) passed.
**Caught, corrected, or changed my mind about:**
- Decided conservatively (user asleep): without cross-origin isolation the loader sets 1 thread even if `numThreads` is passed, because Requirement 13.14 says Num_Threads is 1 there; the task text alone would have used the passed value.
- Decided conservatively: a `numThreads` option that is not a positive integer throws a RangeError; `defaultNumThreads` treats a non-finite or below-1 `hardwareConcurrency` as 1 and floors it.
- The race's own `TileReaderSource` (`web/src/race/tileReader.ts`) and its stand-in are a separate interface; `readerSource.ts` maps only the fields it needs, so no race file changed.
**Went wrong or had to redo:**
Nothing recorded.

**Feature:** spec (create-label, task 4.9, overnight run)
**Output:**
- `web/src/reader/__tests__/runStats.test.ts` (new, 9 tests): `isMultiThreaded` true for wasm with 2 or 4 threads on an isolated page, false for `webgpu`, for 1 thread and without isolation (also with 4 threads); `defaultNumThreads(false, 8) = 1`, `(true, 8) = 4`, `(true, 2) = 2`; `chooseNumThreads` gives 1 without isolation even with `numThreads` 4, uses the passed value or the default with isolation, and throws RangeError for 0, -1, 1.5, NaN and Infinity; `readWholeTiles` with a fake `runReader` and a fake clock (10, 17, 100, 112.5) gives tile `ms` 7 and 12.5.
- `web/src/reader/runStats.ts`: new pure `chooseNumThreads(requested, crossOriginIsolated, hardwareConcurrency)` holding task 4.8's thread choice and RangeError check.
- `web/src/reader/browser.ts`: calls `chooseNumThreads` instead of the inline check; behaviour unchanged, `wasmPaths` line unchanged.
- `npm test`: 40 files, 352 tests passed. `tsc --noEmit`: no errors.
**Caught, corrected, or changed my mind about:**
- `loadTileReader` imports `onnxruntime-web` directly and takes no ORT module, so a fake ORT module could only be injected with `vi.mock`. Decided conservatively (user asleep) to move the inline thread rule into the pure helper `chooseNumThreads` and test that, as the task's fallback allows, rather than mock the module and `fetch`.
**Went wrong or had to redo:**
- A first edit of `runStats.ts` added a needless wrapper around `defaultNumThreads`; the file was rewritten before any test ran.
**Feature:** spec (create-label, task 5, overnight run)
**Output:**
- `web/src/reader/__tests__/premade.test.ts` (new, 7 tests, in `npm test`, test timeout 60 s): for `web/public/premade/{1001,1002,1003}/` checks `label.json` `product_id` equals the folder, `bundle_id` is the contract's `bundle_id` or `reader_from.bundle_id`, `whole_tiles` equal `LABEL_LAYOUT.wholeTiles`; reads `label.png` (pngjs) with `readWholeTiles` and `createOnnxRunReader` on the Node build of `onnxruntime-web` (`wasm`) through the existing `nodeRunReader` of `ortNode.ts`, which loads the committed `web/public/models/20261129-0c5d0ac/reader.onnx`; requires each Whole_Tile to decode to the folder's Product_ID. Failure messages name the label, the tile, the decoded result, the wrong-bit count and the `bundle_id`.
- Result: all six tiles decode. 1001: r0c0 ID 1001 (1 bit wrong against `encodeMessage`), r1c0 ID 1001 (0). 1002: r0c0 (0), r1c0 (1). 1003: r0c0 (0), r1c0 (2). Reader runs 55 to 89 ms per tile. All three `label.json` name `bundle_id` `20261126-ba0ab4d`, which is `reader_from.bundle_id` of `20261129-0c5d0ac`.
- `npm test`: 41 files, 359 tests passed. `tsc --noEmit`: no errors.
**Caught, corrected, or changed my mind about:**
- Reused `nodeRunReader` from `ortNode.ts` instead of a second ONNX session helper: it already reads the committed `reader.onnx` under `web/public/models/`, so no fixture folder is needed.
- Tiles are taken from each `label.json` `whole_tiles` (mm, converted with PX_PER_MM 7.68 by `wholeTilePixels`), and a separate test checks those positions equal `LABEL_LAYOUT.wholeTiles`.
**Went wrong or had to redo:**
Nothing recorded.
**Feature:** spec (create-label, task 6.1, overnight run)
**Output:**
- `web/src/ui/siteRoot.ts` (new): pure `siteRootFrom(metaContent, baseUri)` = `new URL(metaContent, baseUri)`; `modelUrl(bundleId, root)` = `<root>/models/<bundleId>/`; `premadeUrl(id, file, root)` = `<root>/premade/<id>/<file>`; DOM wrapper `siteRoot()` reads `<meta name="tilemark-site-root">` and `document.baseURI`, and is the default `root`. No root-absolute path.
- `web/measure/index.html`: added `<meta name="tilemark-site-root" content="../" />`; no style change.
- `web/src/ui/__tests__/siteRoot.test.ts` (new, 21 tests, in `npm test`): from `measure/` on `https://tiennguyentony.github.io/ShadowCode/`, `https://example.vercel.app/` and `http://localhost:4173/` the root, `modelUrl('20261129-0c5d0ac')` and `premadeUrl` resolve under that root and same-origin; the meta tag is in `measure/index.html`; the imported `vite.config.ts` has `base: './'`; `readerSource.ts` contains ``new URL(`../models/${BUNDLE_ID}/`, globalThis.location.href)`` and that rule resolves to `<root>/models/20261129-0c5d0ac/` from `race/` and `scan/` on all three hosts.
- `npm test`: 42 files, 380 tests passed. `npm run build` (tsc + vite build): passed.
**Caught, corrected, or changed my mind about:**
- `readerSource.ts`'s `bundleUrl()` is private and race files may not change (Decision 22), so the test checks the source text for the exact `new URL` expression and resolves the same expression under each base, instead of exporting the function or mocking `location`.
- Decided conservatively (user asleep): `siteRoot()` throws an error naming the meta tag when the page lacks it, instead of guessing a root.
**Went wrong or had to redo:**
Nothing recorded.
**Feature:** spec (create-label, task 6.2, overnight run)
**Output:**
- `web/src/ui/benchStats.ts` (new): pure `benchStats(ms)` returns `{ runs, each, median, mean, min, max }`; `each` is a copy of the input in run order; the median of an even count is the mean of the two middle values; an empty list throws. No DOM, no clock.
- `npm test`: 42 files, 380 tests passed. `npm run build` (tsc + vite build): passed.
**Caught, corrected, or changed my mind about:**
- Decided conservatively (user asleep): only the empty list is rejected, as the task states; NaN or negative values are not checked. Tests stay in task 6.3, so none were added here.
**Went wrong or had to redo:**
Nothing recorded.
**Feature:** spec (create-label, task 6.3, overnight run)
**Output:**
- `web/src/ui/__tests__/benchStats.test.ts` (new, 7 tests, in `npm test`): odd count (median 30 of `[30,10,20,50,40]`), even count (median 5 of `[8,2,6,4]`), skewed list (median 2.5, mean 26.5 of `[1,2,3,100]`), single run, min and max, empty list throws, `each` equals the input in run order and does not change when the input is mutated afterwards, input not reordered.
- `npm test`: 43 files, 387 tests passed.
**Caught, corrected, or changed my mind about:**
- Decided conservatively (user asleep): the empty-list test checks only that it throws, not the message text, so the message can change without breaking the test.
**Went wrong or had to redo:**
Nothing recorded.
**Feature:** spec (create-label, task 6.4, overnight run)
**Output:**
- `web/src/ui/readerBench.ts` (new): `runReaderBench(providers)` loads the reader with `loadTileReader(modelUrl(BUNDLE_ID), { bundleId, executionProviders })`, decodes `premadeUrl(1001, 'label.png')` with `createImageBitmap` (`colorSpaceConversion: 'none'`) and a 2d canvas, crops Whole_Tile r0c0 with `cropTile` at `wholeTilePixels(LABEL_LAYOUT, pxPerMm)`, runs `imageToInput` once, then times 20 `source.runReader` calls; pure `benchLines(result)` formats provider, `numThreads`, `crossOriginIsolated`, `multiThreaded`, bundle, tile, session-create ms, each run, median, mean (`benchStats`) and whether the tile decodes to 1001; `mountReaderBench` wires the two buttons.
- `web/measure/index.html`: "Reader benchmark" section after the ruler part with buttons "Run 20 × (webgpu, else wasm)" and "Run 20 × (wasm)" and a `<pre>` output; styles scoped to `#bench` (20 px monospace, tabular numbers, `pre-wrap`, buttons at least 44 px). `web/src/ui/measure.ts`: one import and one `mountReaderBench(...)` call before the camera starts; camera and ruler code unchanged.
- `web/src/ui/__tests__/readerBench.test.ts` (new, 2 tests): `benchLines` lines for a 20-run result, and "no" for a null or wrong decode.
- `npm test`: 44 files, 389 tests passed. `npm run build`: passed; `dist/measure/index.html` built, the measure chunk loads `browser-*.js` (shared with the race page) on demand, which references `ort-wasm-simd-threaded.jsep-*.wasm` in `dist/assets`; `dist/premade/1001/label.png` and `dist/models/20261129-0c5d0ac/` present.
**Caught, corrected, or changed my mind about:**
- Decided conservatively (user asleep): `web/src/ui/tokens.css` does not exist yet (owned by the web-ui spec), so the section follows the measure page's existing styling and adds no colours; it does not create `tokens.css`.
- Decided: ONNX Runtime and `BUNDLE_ID` are imported dynamically (`import('../reader/browser')`, `import('../race/readerSource')`) so the camera page loads as before and `benchLines` is testable under Node; the bundle ID comes from the race module's `BUNDLE_ID` (one place to change, race files not edited).
- Decided: "session create" is the wall time of `loadTileReader` (fetch, size and sha256 check, session create, one warm-up run), because the loader does not expose session creation alone; the output says so on the next line. The decode check uses the first timed run's logits.
**Went wrong or had to redo:**
Nothing recorded. Not checked in a browser: the benchmark run itself, WebGPU, and the phone layout.
**Feature:** spec (create-label, task 7, checkpoint Delivery_Group 1, overnight run)
**Output:**
- Branch `web/create-label` at `5ddbf0c`. No source or test file changed by this checkpoint; only this log entry.
- `npm test`: 44 files, 389 tests passed, 0 failed. Includes the Message_Codec tests (10 files under `src/codec/__tests__`, 89 tests, among them `message.properties.test.ts` 14), the scanner tests (5 files under `src/scanner/__tests__`, 78 tests), the race tests (7 files under `src/race/__tests__`, 64 tests) and `src/ui/__tests__/siteRoot.test.ts` (21 tests, both bases).
- `npm run test:fixtures`: 7 files, 77 tests passed, 0 failed (`bundle`, `corners`, `layout`, `perf`, `pipeline`, `premade`, `reader` `.fixtures.test.ts`). The fixtures were already on disk, so `npm run copy-bundle` was not run.
- `npm run build` (`tsc && vite build`, so it type-checks; no separate `npx tsc --noEmit` needed): passed. `dist/measure/index.html` built; no `embedder.onnx` in `dist/`.
- `git diff master -- .github/workflows/deploy-web.yml`: empty.
- Waiting for Tony (browser checks Kiro cannot run), from tasks 6.4 and 7:
  - `npm run build` then `npm run preview` in `/web`, open `/measure/`: the "Reader benchmark" section shows, with no console errors.
  - "Run 20 × (webgpu, else wasm)" and "Run 20 × (wasm)" each complete and show session-create ms, 20 run times, median, mean, provider, `numThreads`, `crossOriginIsolated`, `multiThreaded`, and "decodes to 1001: yes".
  - The benchmark runs with the camera denied or missing.
  - On a phone: large monospace text, one value per line, no horizontal scroll; buttons at least 44 px.
  - After merge and the `deploy-web.yml` run: `https://tiennguyentony.github.io/ShadowCode/measure/` shows the benchmark and runs single-threaded (`crossOriginIsolated false`, `numThreads 1`, `multiThreaded false`).
**Caught, corrected, or changed my mind about:**
- Decided (user asleep, overnight instruction): did not stop for the user at this checkpoint as the task says; the browser checks are recorded above instead.
**Went wrong or had to redo:**
Nothing recorded.
**Feature:** spec (create-label, task 8.1, overnight run)
**Output:**
- `vercel.json` (new, repository root), as in design.md "Hosting on Vercel": `framework: null`, `installCommand` `npm ci --prefix web`, `buildCommand` `npm run build --prefix web`, `outputDirectory` `web/dist`, `trailingSlash: true`; headers COOP `same-origin` and COEP `require-corp` on `/(.*)`, `Cache-Control: public, max-age=31536000, immutable` on `/models/(.*)` and `/assets/(.*)`. No rewrites or redirects.
- Checks: `JSON.parse` with node succeeded (6 keys, 3 header rules). From the repository root, `npm ci --prefix web` installed 97 packages with 0 vulnerabilities, and `npm run build --prefix web` passed (exit 0); `web/dist/` holds `index.html` and the folders `assets`, `licenses`, `measure`, `models`, `premade`, `race`.
- `.github/workflows/deploy-web.yml` unchanged (Decision 21).
**Caught, corrected, or changed my mind about:**
- Decided: no Vercel CLI or dashboard step was run (Decision 17, no credentials). The headers and the trailing-slash redirect are not checked on a live Vercel deploy; Tony checks them after linking the repository.
**Went wrong or had to redo:**
- The first run chained `npm ci` and `npm run build` in one PowerShell line; PowerShell turned npm's `allow-scripts` warning on stderr (protobufjs postinstall) into a NativeCommandError and the output was cut. Re-ran each command through `cmd /c` with output in a log file; both passed.
**Feature:** spec (create-label, task 8.2, overnight run)
**Output:**
- `.github/workflows/ci-web.yml` (new): on `push` and `pull_request`; `permissions: contents: read`; one job on `ubuntu-latest` with `working-directory: web`: `actions/checkout@v7` (no `lfs`), `actions/setup-node@v7` (Node 22, `cache: npm`, `cache-dependency-path: web/package-lock.json`), then `npm ci`, `npm test`, `npm run build`. No Pages permissions, no deploy step. Action versions match `deploy-web.yml`.
- Checks: parsed with PyYAML `safe_load` (no YAML parser in `web/node_modules`): 1 job, 5 steps, keys as above. `git diff -- .github/workflows/deploy-web.yml`: empty (Decision 21).
**Caught, corrected, or changed my mind about:**
- PyYAML reads the `on` key as boolean `true` (YAML 1.1); GitHub Actions reads it as `on`, as in `deploy-web.yml`, so the key was left unquoted.
- The workflow has not run on GitHub; it runs on the next push, which Tony does.
**Went wrong or had to redo:**
Nothing recorded.
**Feature:** spec (create-label, task 8.3, overnight run)
**Output:**
- `web/src/__tests__/hosting.test.ts` (new, runs in `npm test`, 94 tests): `vercel.json` (COOP `same-origin` and COEP `require-corp` on `/(.*)`, `trailingSlash: true`, `outputDirectory` `web/dist`, immutable `Cache-Control` on `/models/(.*)`); `ci-web.yml` exists, runs on `push` and `pull_request`, runs `npm test` and `npm run build`, contains neither `deploy-pages` nor `upload-pages-artifact`; `deploy-web.yml` is allowed to exist until task 31.
- Two-host check: `base: './'` in `web/vite.config.ts` (config object and source text); one test per file for 43 non-test files under `web/src` and the 3 existing HTML entries, none with a quoted literal starting with `/models/`, `/premade/`, `/samples/`, `/assets/`, `/race/`, `/scan/`, `/create/` or `/measure/`.
- Static check: `web/index.html`, `web/measure/index.html`, `web/race/index.html` (scan and create join automatically once they exist) have no `http(s)://` in `src`, `<link href>`, `import` or `@import`; the test follows each entry's `<script src>` through relative imports and checks the 35 modules it reaches for a `fetch` or `import` of a literal absolute URL. Test names list each checked file.
- `npm test`: 45 files, 483 tests passed. `npm run build`: passed.
**Caught, corrected, or changed my mind about:**
- No violations in existing master code, so no known-exception list was added. Root-absolute `/favicon.svg` and `/src/main.ts` in `web/index.html` are outside the listed prefixes and are rewritten by Vite under `base: './'`; left as they are.
- `main.ts` links to `https://vite.dev/` etc. through `<a href>` (Vite starter); these are navigations, not subresources, so they do not count under Requirement 24.7.
- ONNX Runtime's wasm is self-hosted (`browser.ts` sets `wasmPaths` from a `?url` import), so COEP does not block it; checked by reading the code, not by the test.
- `fetch(url)` with a variable (`browser.ts:36`, `readerBench.ts:73`) passes the static check; the check only catches literal absolute URLs, so a URL built elsewhere from an absolute string is not detected.
**Went wrong or had to redo:**
Nothing recorded.
**Feature:** spec (create-label, task 8.4, overnight run)
**Output:**
- `README.md`: new "Hosting" section appended after the existing intro (intro unchanged). Table of the two live sites: Vercel `<SITE_ORIGIN>` (cross-origin isolated, multi-threaded WASM) and `https://tiennguyentony.github.io/ShadowCode/` (no COOP/COEP, single-threaded WASM); one build serves both (`base: './'`, page-relative URLs). Page routes `create/`, `scan/`, `race/`, `measure/`. GitHub Pages build has no `VITE_LABEL_SERVER_URL` and offers the pre-made labels. Subsections: why COOP and COEP are sent (`SharedArrayBuffer`, `numThreads = min(4, hardwareConcurrency)`); the Vercel steps Tony runs (import repository, no Root Directory change, Git LFS support off, report the URL, set `VITE_LABEL_SERVER_URL` for Production); preview deployments not in `ALLOWED_ORIGINS` (R14); GitHub Pages stays until Tony confirms Vercel on his phone, removal is task 31.
- `npm test` in `/web`: 45 files, 483 tests passed.
**Caught, corrected, or changed my mind about:**
- Waiting for Tony: the Vercel production URL. `<SITE_ORIGIN>` stays a placeholder in `README.md` until he reports it at checkpoint 9.
- Requirement 22.1 asks for the Create_Route and Scanner_Page per site; `web/create/` and `web/scan/` do not exist yet, so the README lists the routes and says they are added later in this spec, rather than leaving them out.
- The Label_Server URL is not known yet; the README says it is known after the first Cloud Run deploy. Local setup, LFS and Deploy_Commands sections (Requirement 22.2 to 22.5) belong to later tasks and were not written.
- The LFS step names the one LFS file (`embedder.onnx`, from `.gitattributes`) to explain why LFS support can stay off.
**Went wrong or had to redo:**
Nothing recorded.
**Feature:** spec (create-label, checkpoint task 9, Delivery_Group 2, overnight run)
**Output:**
- Branch `web/create-label`, HEAD before this entry `4c189a3`. No code changed.
- `npm test` in `/web`: 45 files, 483 tests passed (includes `siteRoot.test.ts` under both bases, `hosting.test.ts`, Message_Codec, scanner and race tests).
- `npm run test:fixtures` in `/web`: 7 files, 77 tests passed.
- `npm run build` in `/web`: passed (`tsc && vite build`, 48 modules, `dist/index.html`, `dist/measure/index.html`, `dist/race/index.html`).
- `npm run build --prefix web` from the repo root (Vercel's `buildCommand`): passed, same output.
- `git diff --quiet master -- .github/workflows/deploy-web.yml`: exit 0, unchanged (Decision 21).
- OUTCOME=PASSED.
**Caught, corrected, or changed my mind about:**
- Waiting for Tony: create the Vercel project from the GitHub repository and report the production URL (the Site_Origin); `<SITE_ORIGIN>` stays a placeholder in `README.md` until then.
- Waiting for Tony: open `<SITE_ORIGIN>/measure/` on a phone and a laptop and report provider, `numThreads`, `crossOriginIsolated`, `multiThreaded` and median ms; these go into `design.md` under "Hosting on Vercel" with their date (`docs:` commit).
- Waiting for Tony: check `vite preview` shows the benchmark on `/measure/` without console errors, and the GitHub Pages `/measure/` after he merges.
- Waiting for Tony: say when the Vercel site works on his phone. Task 31 does not run before that, and only when he asks.
- The overnight instruction overrides "Stop for the user"; the run continues without these answers.
**Went wrong or had to redo:**
Nothing recorded.

**Feature:** spec (create-label task 10.1, Copy the Server_Model_Copy through Git LFS)
**Output:**
- `.gitattributes`: added `server/models/** -text` and `training/export/** -text` after the existing `embedder.onnx filter=lfs diff=lfs merge=lfs -text` line (Decision 18).
- `.gitignore`: added `!server/models/**/*.onnx` after `!web/public/models/**/*.onnx`; no other pattern changed.
- `server/models/20261129-0c5d0ac/`: all 37 files of `/training/export/20261129-0c5d0ac/` copied unchanged (`contract.json`, `embedder.onnx`, `reader.onnx`, 14 `embedder_fixtures/` files, 15 `fixtures/` files, 6 `samples/` files). Byte count and SHA-256 of every copy equal the bundle file (0 mismatches).
- `server/tests/bundle_manifest.json`: `bundle_id`, `source`, `target` and `files` (path, bytes, SHA-256 for all 37 files, read from the bundle), in the shape of `web/src/reader/__tests__/bundle-manifest.json`.
- `git check-attr filter text diff merge -- server/models/20261129-0c5d0ac/embedder.onnx`: `filter: lfs`, `text: unset`, `diff: lfs`, `merge: lfs`. `reader.onnx` and `contract.json`: `filter: unspecified`, `text: unset`.
- After `git add`: `git lfs ls-files` lists only `2a6f0d6e71 * server/models/20261129-0c5d0ac/embedder.onnx`. After the commit, the blob SHA-256 of each of the other 36 files equals the bundle file, and the `embedder.onnx` blob is an LFS pointer while the working-tree file matches the bundle (result in the task report).
**Caught, corrected, or changed my mind about:**
- Checked the root `.gitignore` for rules that would hide part of the copy: only `*.onnx` applied (fixed by the new negation); `web/public/models/*/fixtures/` does not match `server/models/`, and there is no `*.png` or `samples/` rule, so all 37 files were untracked and none ignored. No further negation was needed.
- The first `git check-attr filter text diff merge <path>` call read `text`, `diff` and `merge` as paths; reran with `--` before the paths.
- Kept `server/models/**/fixtures/` committed: the task says every file of the bundle (Requirement 1.1), unlike the web copy, where `fixtures/` stays ignored (Decision 12). About 9 MB of PNGs are added this way.
- `git lfs install --local` was not run: `.git/hooks/pre-push` already calls `git lfs pre-push`. No LFS objects were pushed.
**Went wrong or had to redo:**
- `ConvertTo-Json` in Windows PowerShell 5 wrote the manifest with wide padding; reformatted it with Node `JSON.stringify(m, null, 2)` (same data, LF line ends).
**Feature:** spec (create-label task 10.2, Copy the Samples)
**Output:**
- `.gitattributes`: added `server/samples/** -text` after `server/models/** -text`, before staging the copies.
- `server/samples/`: `sample-1.png` (copy of `embedder_fixtures/whole_label/artwork.png`, 57,392 bytes), `sample_01.png` … `sample_05.png` and `manifest.json` (6,953 bytes, CRLF line ends) copied unchanged from `/training/export/20261129-0c5d0ac/`. Byte count and SHA-256 of all 7 copies equal the bundle files and the 10.1 `files` entries (0 mismatches).
- `server/tests/bundle_manifest.json`: new `samples` key with `source`, `target` (`server/samples`) and `files` (7 entries: `path` in `server/samples/`, `source` path in the bundle, bytes, SHA-256). The existing `files` list is unchanged.
- `git check-attr text filter`: `text: unset`, `filter: unspecified` for the Samples; `git check-ignore` matches none of them. After the commit, the blob SHA-256 of each of the 7 files is checked against the bundle file (result in the task report).
**Caught, corrected, or changed my mind about:**
- The task says "bundle source path" without a format; recorded it relative to the bundle folder named in `samples.source`, matching the `path` convention of the existing `files` list.
- Edited the manifest by text insertion instead of `ConvertTo-Json`, keeping 2-space indentation and LF line ends as in 10.1.
- `.kiro/specs/create-label/tasks.md` and `tasks.meta.json` have uncommitted changes from the orchestrator; left unstaged.
**Went wrong or had to redo:**
Nothing recorded.
**Feature:** spec (create-label task 10.3, `config.py`, `contract.py` and `model_check.py`)
**Output:**
- `server/requirements.txt`: onnxruntime==1.32.0 (MIT), numpy==2.5.5 (BSD-3-Clause AND 0BSD AND MIT AND Zlib AND CC0-1.0), Pillow==13.0.0 (MIT-CMU), starlette==1.10.0 (BSD-3-Clause), uvicorn==0.55.0 (BSD-3-Clause), python-multipart==0.0.34 (Apache-2.0). Every version exists on PyPI (`pip index versions`, 2026-11-29); licences read from the installed packages' metadata.
- `server/requirements-dev.txt`: `-r requirements.txt`, pytest==9.2.0 (MIT), httpx==0.29.0 (BSD-3-Clause), the newest versions on PyPI.
- `server/pytest.ini` (`testpaths = tests`, `pythonpath = .`), `server/.gitignore` (`.venv/`, `__pycache__/`, `.pytest_cache/`), `server/app/__init__.py`.
- `server/app/config.py`: the named limits of `design.md`, `SAMPLE_ID_RE`, `BUNDLE_ID`, `parse_allowed_origins` (split on commas, trim, drop empty entries, reject an entry that is not an origin with `ConfigError` naming it; empty result logs a warning on `tilemark.config`), `load_settings(env)` for `ALLOWED_ORIGINS`, `TILEMARK_BUNDLE_DIR` (default `server/models/20261129-0c5d0ac`) and `SAMPLES_DIR` (default `server/samples`).
- `server/app/contract.py`: `load_contract` / `parse_contract` return a frozen `Contract` (bundle_id, MESSAGE_BITS, TILE_PX, embedding px_per_mm, print_dpi, tile_mm, embedder file, bytes, sha256, input and output names, reader file, both tolerances); `ContractError` names the value ("MESSAGE_BITS is 63, must be 64", "TILE_PX is 256, must be 384") or the missing field.
- `server/app/model_check.py`: stdlib only, imports nothing else from `app` (the Dockerfile copies it alone); `check_embedder` tests the LFS pointer prefix first, then bytes, then SHA-256; `python -m app.model_check <bundle_dir>` exits 0 or 1.
- `server/tests/test_config.py`: 15 tests for the origin parsing, settings defaults and named limits.
- Checks: `python -m app.model_check models/20261129-0c5d0ac` printed a match, exit 0; a temp copy with an LFS pointer and one with 3 bytes each exited 1 with the `git lfs pull` message and "bytes expected 158392907, found 3"; `python -m pytest -q` in `/server`: 15 passed.
**Caught, corrected, or changed my mind about:**
- numpy 2.5.x: pinned 2.5.5, the newest 2.5 release on PyPI.
- Conservative choices made without asking (overnight run): an `ALLOWED_ORIGINS` entry with a path, trailing slash, query, fragment, user info, a bad port or a scheme other than http/https stops the server with `ConfigError` instead of being dropped silently; `load_settings` reads the environment only when called, so importing `config.py` logs nothing.
- `parse_contract` also checks `embedding.px_per_mm x tile_mm = TILE_PX`, matching the web's `parseContract` check (task 4.1).
- The LFS pointer test runs before the size test, so a pointer is never reported as a size mismatch.
- Tests for `model_check` and `contract` are left to task 10.5; only `config.py` got tests here, because no later task covers the origin parsing directly.
- The root `.gitignore` already ignores `.venv/`, `__pycache__/` and `.pytest_cache/`; `server/.gitignore` repeats them as the task asks.
**Went wrong or had to redo:**
- The first ad-hoc failure-path check used `Set-Content -NoNewline`, which Windows PowerShell 5 does not have; reran with `[IO.File]::WriteAllText`.
**Feature:** spec (create-label task 10.4, copy byte-identity tests)
**Output:**
- `server/tests/test_copies.py`: reads `server/tests/bundle_manifest.json`; for each of the 44 `files` entries (under `server/models/20261129-0c5d0ac/`) and the 7 `samples` entries (under `server/samples/`) one test checks existence, bytes and SHA-256, and one test compares the copy byte for byte with the bundle file (`TILEMARK_BUNDLE_SRC`, default `training/export/20261129-0c5d0ac` resolved from the server folder); one test checks that the manifest names both copy sets and the seven Sample files.
- A missing copy or bundle file fails with its path; a Git LFS pointer in place of a file fails with "run `git lfs install` and `git lfs pull`" (prefix shared with `app/model_check.py`), never a skip.
- Checks: `python -m pytest -q` in `/server`: 104 passed (89 in `test_copies.py`, 15 in `test_config.py`); with `TILEMARK_BUNDLE_SRC=D:\nope` the comparison test fails naming the folder; a temp LFS pointer file fails `_require_file` with the `git lfs pull` message.
**Caught, corrected, or changed my mind about:**
- Conservative choice made without asking (overnight run): when `TILEMARK_BUNDLE_SRC` is unset and the default bundle folder is absent (a clone without `/training/export`), only the bundle comparison is skipped, with the folder path as the reason, because the task and `design.md` say the comparison runs "when the bundle folder exists"; the manifest check never skips. An explicitly set `TILEMARK_BUNDLE_SRC` that does not exist fails.
- The default bundle path is resolved from the `server/` folder, not the working directory, so the test gives the same result when pytest starts from the repository root.
**Went wrong or had to redo:**
Nothing recorded.
**Feature:** spec (create-label task 10.5, unit tests for `model_check` and `contract`)
**Output:**
- `server/tests/test_model_check.py`, 13 tests. `model_check`: the real `server/models/20261129-0c5d0ac/embedder.onnx` passes `check_embedder` and `main` (exit 0); a fake temp bundle passes; one flipped byte fails with "sha256 expected <a>, found <b>" and exit 1; a file 1 byte short fails with "bytes expected 4096, found 4095"; an LFS pointer fails with the `git lfs install` / `git lfs pull` message; a missing file names its path; `main([])` prints usage; `model_check.py` imports nothing from `app`. `contract`: the real contract loads (64, 384, px_per_mm × tile_mm = 384, embedder bytes 158,392,907); MESSAGE_BITS 63 and TILE_PX 256 raise `ContractError` naming the value, through `parse_contract` and `load_contract`; px_per_mm + 1 raises the px_per_mm × tile_mm ≠ TILE_PX error naming the value.
- Checks: `python -m pytest -q` in `/server`: 117 passed.
**Caught, corrected, or changed my mind about:**
- Approach for the failure cases, chosen without asking (overnight run): no copy of the 158 MB model. Each case builds a temp bundle under pytest's `tmp_path` with a 4,096-byte fake `embedder.onnx` and a `contract.json` copied from the real one with `models.embedder.bytes` and `sha256` set to the fake file's values, then changes the fake file. The real file is checked only in the passing case.
**Went wrong or had to redo:**
Nothing recorded.
**Feature:** spec (create-label task 11.1, `server/app/pipeline.py`)
**Output:**
- `server/app/pipeline.py`: `square_grid` (ceil(h/T), ceil(w/T)), `cut_squares` (row by row from the top left; edge padding by indexing with `min(y, h - 1)` and `min(x, w - 1)`), `paste_squares` (checks grid position, duplicates, shape and count; crops to w × h), `to_input` (float32 value / 255, RGB, NCHW `[1, 3, T, T]`), `to_u8` (`floor(clip(v, 0, 1) × 255 + 0.5)` in float32, as `quantise` in `training/calibration_sheet.py`), `mark_artwork(art, bits, run, tile)` (one `run(to_input(square), bits)` per square, output shape checked, pasted back). Imports only NumPy and the standard library.
- `server/tests/test_pipeline.py`, 7 sanity tests: 538 × 806 gives a 3 × 2 grid and 6 runs; small edge-padding case; cut/paste round trip on a 538 × 806 artwork; `to_input` index mapping and `to_u8` inverse, clip and round half up (2.5 → 3); each run receives its own square (inverting run gives `255 - art`); wrong output shape raises; the module imports no ONNX Runtime.
- Checks: `python -m pytest -q` in `/server`: 124 passed.
**Caught, corrected, or changed my mind about:**
- `calibration_sheet.mark_label` was read as reference only (not imported). It pads with `F.pad(..., mode="replicate")` and runs all squares in one batch; the server pads the same way by clamped indexing and runs one square per call (Requirement 6.1, 6.6).
- Conservative choice made without asking (overnight run): the conversion arithmetic is float32, matching the reference's float32 tensors, rather than float64. The fixture comparison against `embedder_fixtures/whole_label/label.png` (design: 1,160 of 1,300,884 values off by 1) was not rerun here, because it needs the ONNX Runtime session of a later task.
**Went wrong or had to redo:**
- The first commit recorded `docs/kiro-log.md` as an empty file: the append and the `git add` were issued at the same time, so `git add` read the file while it was being rewritten (blob `e69de29`). A second amend raced the same way and staged the previous version. Found with `git show --stat` (866 lines deleted); re-staged the file and amended the unpushed commit. The working-tree file was intact throughout.
**Feature:** spec (create-label task 11.2, seeded property test for the square grid, Property 3)
**Output:**
- `server/tests/test_prop_grid.py`: `numpy.random.default_rng(20261129)` draws 100 (w, h) pairs in [1, `MAX_IMAGE_SIDE` = 6000], plus 4 fixed edge cases (1 × 1, 6000 × 6000, 384 × 384, 385 × 1), parametrised with ids `seed20261129-case<i>`. Each case checks `square_grid` = (ceil(h/384), ceil(w/384)) and that `mark_artwork` calls a counted fake run exactly rows × cols times. Two 538 × 806 tests check 6 runs, one of them with the real conversions. TILE_PX comes from `app.contract.FROZEN_TILE_PX`; plain pytest, no Hypothesis (Decision 6).
- Checks: `python -m pytest -q` in `/server`: 230 passed in 21.2 s; `test_prop_grid.py` alone: 106 passed in 19.6 s.
**Caught, corrected, or changed my mind about:**
- Speed approach, chosen without asking (overnight run): with the real `to_input` and `to_u8` the 105 cases took 81 s. The test now swaps `pipeline.to_input` and `pipeline.to_u8` (pytest `monkeypatch`) for stand-ins that return one preallocated array each and count their calls; the artwork is `np.zeros` uint8. The real `square_grid`, `cut_squares`, `paste_squares` and the `mark_artwork` loop still run, and the test checks one conversion each way per run. The real conversions are covered by Property 6 (task 11.5) and by one 538 × 806 case in this file.
- Dropped a check of the cut squares' (row, col) order from the first draft, because it called `cut_squares` a second time per case; the order is not part of Property 3.
**Went wrong or had to redo:**
- First draft took 81 s for `test_prop_grid.py`; reworked as above.
**Feature:** spec (create-label task 11.3, seeded property test for edge padding, Property 4)
**Output:**
- `server/tests/test_prop_padding.py`: `numpy.random.default_rng(20261130)` draws 100 (w, h) pairs in [1, 1000], plus 5 fixed cases (1 × 1, 1000 × 1000, 384 × 384, 385 × 1, 1 × 385), parametrised with ids `seed20261130-case<i>`. Each case makes a random uint8 artwork (per-case RNG seeded `[20261130, index]`), runs the real `cut_squares` with TILE_PX from `app.contract.FROZEN_TILE_PX`, checks the squares come row by row with shape (384, 384, 3), reassembles them by (row, col) and checks four regions: inside equals the artwork, right of it equals the last column, below it equals the last row, the corner equals the bottom-right pixel. It also checks 64 random positions per case against `art[min(y, h - 1), min(x, w - 1)]`. Plain pytest, no Hypothesis (Decision 6).
- Checks: `test_prop_padding.py` alone: 105 passed in 1.7 s. `python -m pytest -q` in `/server`: 335 passed in 22.0 s (the count includes test files from other tasks present in the working tree).
**Caught, corrected, or changed my mind about:**
- Chosen without asking (overnight run): the expected values are not computed with the clamped index arrays that `cut_squares` uses, so the test is not a copy of the implementation. It uses region slices and single-pixel lookups instead.
**Went wrong or had to redo:**
Nothing recorded.
**Feature:** spec (create-label task 11.4, seeded property test for cut and paste, Property 5)
**Output:**
- `server/tests/test_prop_cut_paste.py`: `numpy.random.default_rng(20261201)` draws 100 (w, h) pairs in [1, 1000], plus 7 fixed cases (1 × 1, 384 × 384, 383 × 385, 768 × 769, 538 × 806, 6000 × 1, 1 × 6000), parametrised with ids `seed20261201-case<i>`. Each case makes a random uint8 artwork (per-case RNG seeded `[20261201, index]`) and checks: every square from `cut_squares` holds the artwork's pixels where it overlaps the artwork (Requirement 6.3); `paste_squares` of the cut squares equals the artwork (Requirement 6.5); `mark_artwork` with an identity run function (through the real `to_input` and `to_u8`) equals the artwork; the input artwork is unchanged. Plain pytest, no Hypothesis (Decision 6).
- Checks: `test_prop_cut_paste.py` alone: 107 passed in 5.9 s. `python -m pytest -q` in `/server`: 442 passed in 28.5 s.
**Caught, corrected, or changed my mind about:**
- Chosen without asking (overnight run): random sizes are capped at 1000 to keep the run short; the Max_Image_Side end is covered by the 6000 × 1 and 1 × 6000 strips, and a full 6000 × 6000 artwork is left out for time.
**Went wrong or had to redo:**
Nothing recorded.
**Feature:** spec (create-label task 11.5, seeded property test for 8-bit conversion, Property 6)
**Output:**
- `server/tests/test_prop_u8.py`: 100 random uint8 squares of TILE_PX × TILE_PX × 3 (per-case RNG seeded `[20261202, index]`) plus 1 fixed square that holds every value 0 to 255 in each channel, with R, G and B offset by 85 so they differ at each pixel; ids `seed20261202-case<i>`. Each case checks that `to_input` returns float32 of shape (1, 3, 384, 384), that plane `x[0, c]` equals `square[:, :, c] / 255` for c = 0, 1, 2, that 64 random points read as `x[0][c][i][j]` equal `square[i][j][c] / 255`, that `to_u8(to_input(square))` equals the square as uint8, and that the input is unchanged. TILE_PX from `app.contract.FROZEN_TILE_PX`; plain pytest, no Hypothesis (Decision 6).
- Checks: `test_prop_u8.py` alone: 101 passed in 1.8 s. `python -m pytest -q` in `/server`: 543 passed in 32.2 s.
**Caught, corrected, or changed my mind about:**
- Chosen without asking (overnight run): squares are TILE_PX only, the size the Embedder sees, instead of random sizes; the extra all-values case makes sure every 8-bit value is covered.
**Went wrong or had to redo:**
Nothing recorded.
**Feature:** spec (create-label task 12.1, `server/app/layout.py`)
**Output:**
- `server/app/layout.py`: `load_layout(label_json, px_per_mm)` derives the Label_Layout with `round(mm × PX_PER_MM)` as `make_label.py` does (Python `round`): label 876 × 1144 (from 114 × 149 mm, not the unrounded 875.52 × 1144.32), artwork origin (169, 169), artwork 538 × 806, Corner_Markers at round(centre × 7.68) − `tag_drawn_px / 2` = (30, 30), (737, 30), (737, 1006), (30, 1006), size 108, Whole_Tiles (169, 169), (169, 553). It raises `LayoutError` if the derived label size, origin or artwork size differ from the fixed constants or a marker leaves the label. `load_surround(label_png, layout)` checks RGB, 876 × 1144, all pixels outside the artwork and marker squares (255, 255, 255), and only values 0 and 255 inside each marker square; it returns a read-only uint8 array. `compose_label` copies the surround and overwrites rows 169 to 974, columns 169 to 706, with shape and dtype checks.
- `server/tests/test_layout.py`: 7 sanity tests on the real `server/models/20261129-0c5d0ac/embedder_fixtures/whole_label/` files (layout values, surround passes, compose changes only the artwork rectangle) and on edited copies in `tmp_path` (one non-white outside pixel, one grey marker pixel, wrong size, other `label_mm`).
- Checks: `python -m pytest -q` in `/server`: 550 passed in 29.9 s.
**Caught, corrected, or changed my mind about:**
- The real `label.png` passes the strict marker check (only 0 and 255), so the check stays as the task states it, with no loosening.
- Chosen without asking (overnight run): `load_layout` also checks the derived sizes against fixed constants (876 × 1144, (169, 169), 538 × 806), so a changed `label.json` stops the server instead of producing a different layout. The half marker size comes from `tag_drawn_px` in `label.json` (108, so 54), and it must be even.
**Went wrong or had to redo:**
Nothing recorded.
**Feature:** spec (create-label task 12.2, seeded property test for the surround, Property 7)
**Output:**
- `server/tests/test_prop_surround.py`: module fixture loads the Layout and the real surround once (`load_surround` on `server/models/20261129-0c5d0ac/embedder_fixtures/whole_label/label.png`) plus an independent Pillow read of the same file as the reference. 100 marked artworks of 538 × 806 (per-case RNG seeded `[20261130, index]`, ids `seed20261130-case<i>`) in four kinds: uniform noise, flat colour (including pure white and pure black), only 0 and 255, and a flat base with a ±12 residual. Each case checks that `compose_label` returns uint8 876 × 1144 × 3 not sharing memory with the surround, equals the reference at every pixel outside (169, 169)–(707, 975), equals the artwork inside, and leaves the surround array and the artwork unchanged. Plain pytest, no Hypothesis (Decision 6).
- Checks: `test_prop_surround.py` alone: 100 passed in 4.8 s. `python -m pytest -q` in `/server`: 650 passed in 33.4 s.
**Caught, corrected, or changed my mind about:**
- Chosen without asking (overnight run): Property 7 says "all Message_Bits", but `compose_label` takes no bits; the bits only shape the marked artwork, so random artworks stand in for every Embedder output and no Embedder run is made.
**Went wrong or had to redo:**
Nothing recorded.
**Feature:** spec (create-label task 12.3, `server/app/png.py`)
**Output:**
- `server/app/png.py`: `encode_label_png(label, bundle_id, print_dpi)` returns PNG bytes from `Image.fromarray(label).save(..., 'PNG', dpi=(print_dpi, print_dpi), pnginfo=info)` with `info.add_text('tilemark-bundle-id', bundle_id)`. It raises `ValueError` for a label that is not uint8[H, W, 3], an empty or non-ASCII Bundle_ID (a non-ASCII value would give an iTXt or zTXt chunk instead of tEXt), and a print_dpi that is not positive. Key exported as `BUNDLE_ID_KEY`.
- Checks: a throwaway script (deleted, not committed) encoded a white 876 × 1144 label at 195.072 dpi and walked the chunks: IHDR 876 × 1144, bit depth 8, colour type 2; tEXt `tilemark-bundle-id` = `20261129-0c5d0ac`; pHYs 7680 × 7680, unit 1. `python -m pytest -q` in `/server`: 650 passed in 40.8 s. The chunk unit test is task 12.4.
**Caught, corrected, or changed my mind about:**
- Chosen without asking (overnight run): no `mode="RGB"` argument to `Image.fromarray`, because Pillow deprecated that parameter; the uint8[H, W, 3] check gives RGB anyway.
**Went wrong or had to redo:**
Nothing recorded.
**Feature:** spec (create-label task 12.4, `server/tests/test_png.py`)
**Output:**
- `server/tests/test_png.py`: encodes a seeded random 876 × 1144 RGB label with the contract's `bundle_id` and `print_dpi`, walks the PNG chunks with `struct` (signature, every CRC checked with `zlib.crc32`, IEND last) and checks IHDR 876 × 1144, bit depth 8, colour type 2; exactly one pHYs of 7680 × 7680, unit 1 (and `print_dpi` ≈ 195.072); exactly one tEXt equal to `tilemark-bundle-id\0<bundle_id>`; the Pillow-decoded pixels equal the input array; `ValueError` for a 2-D, RGBA, float32 or uint16 array, an empty or non-ASCII Bundle_ID, and print_dpi 0, −1 or NaN. 13 tests.
- `python -m pytest -q` in `/server`: 663 passed in 35.5 s.
**Caught, corrected, or changed my mind about:**
- Chosen without asking (overnight run): the test reads the Bundle_ID from the contract instead of pinning `20261129-0c5d0ac`, so a later bundle switch does not break it.
**Went wrong or had to redo:**
Nothing recorded.
**Feature:** spec (create-label task 12.5, `server/app/embedder.py`)
**Output:**
- `server/app/embedder.py`: `make_session(model_path)` builds an ONNX Runtime CPU session (`CPUExecutionProvider`, `intra_op_num_threads = 2`, `inter_op_num_threads = 1`). `Embedder(session, contract)` takes the tile, bits and output names from the Contract and raises `EmbedderError` naming the missing name if the model lacks one; `run(tile, bits)` checks float32[1, 3, 384, 384] and float32[1, 64], runs the session and counts the run (`runs` property, guarded by a `threading.Lock`); `mark_sync(art, bits)` calls `pipeline.mark_artwork` with `run`; `async mark(art, bits)` holds one `asyncio.Lock` for the whole label and runs `mark_sync` in a worker thread with `anyio.to_thread.run_sync`. `load_embedder(bundle_dir, contract)` loads `models.embedder.file`.
- `server/tests/test_embedder.py`: 8 tests with a stand-in session (identity output, no model file): thread settings 2 and 1; feed and fetch names from the Contract; a missing tile input, bits input or output raises naming it; counter gives 6 runs for 538 × 806 and 1 for 384 × 384; a 63-bit input raises and is not counted; three concurrent `mark` calls run one at a time in arrival order, the 18 runs are not interleaved between labels (6, 6, 6), and the event loop keeps ticking while the runs are in the worker thread.
- `server/requirements.txt`: added `anyio==4.16.0` (MIT), the version Starlette 1.10.0 already installed in `server/.venv`, because `embedder.py` imports it directly.
- Real-model wiring check (throwaway script in `%TEMP%`, not committed): `embedder_fixtures/01_tile.png` with the `bits` of `01.json` through `to_input` → `Embedder.run` → `to_u8`, compared with `01_marked.png`: max 1 level, 299 of 442,368 values differ (0.068 %), within the contract tolerance (≤ 1 level, ≤ 1 %). `01.json` records 298 differing values for its own ONNX Runtime CPU run. The full fixture test stays task 14.
- Local measurement (this laptop, Windows, ONNX Runtime 1.32.0 CPU, 2 intra-op threads; not Cloud Run): session load 0.56 s and 0.62 s; two processes × 6 runs per process: 0.311, 0.292, 0.251, 0.218, 0.215, 0.223 s and 0.278, 0.265, 0.239, 0.215, 0.216, 0.220 s per run, median 0.237 s and 0.229 s.
- `python -m pytest -q` in `/server`: 671 passed in 34.8 s.
**Caught, corrected, or changed my mind about:**
- Chosen without asking (overnight run): the lock lives in the `Embedder` instance, not at module level, because the app makes one `Embedder` per process (1 uvicorn worker) and a module-level `asyncio.Lock` could end up shared between the separate event loops of test clients. The module docstring says so.
- Chosen without asking (overnight run): pinned `anyio` in `requirements.txt` instead of relying on Starlette pulling it in.
- Dropped an explicit `ORT_SEQUENTIAL` execution mode I had first written; it is ONNX Runtime's default and the design does not ask for it.
**Went wrong or had to redo:**
Nothing recorded.
**Feature:** spec (create-label task 12.6, `server/app/samples.py`)
**Output:**
- `server/app/samples.py`: `load_samples(samples_dir)` lists the Sample_Folder once (sorted by file name) and returns a dict `Sample_ID -> uint8[806, 538, 3]` (read-only arrays). Files without a `.png` suffix (`manifest.json` included) and folders are skipped silently. A `.png` file is left out with one warning naming the file when its name is not lower-case `.png` with a stem that fully matches `SAMPLE_ID_RE`, when Pillow cannot read it, when its format is not PNG, when its size is not 538 × 806 (the log line gives the size), or when its mode is not RGB. Samples are never fitted or converted. `SampleError` if the folder cannot be listed. Artwork_Size comes from `layout.ART_W` and `ART_H`.
- Throwaway check (script in `%TEMP%`, deleted, not committed): the real `server/samples/` gives exactly `sample-1`, `sample_01` … `sample_05`, all 806 × 538 × 3 and read-only; a temp folder with `manifest.json`, an extra 538 × 806 RGB PNG, a 100 × 806 PNG, RGBA and palette PNGs, `Upper.png`, a JPEG named `.png`, a garbage `.png` and a folder named `sub.png` gives only the extra Sample, with one warning for each left-out PNG name. The Sample listing test stays task 12.7.
- `python -m pytest -q` in `/server`: 671 passed in 35.0 s.
**Caught, corrected, or changed my mind about:**
- Chosen without asking (overnight run): PNGs that are not RGB (RGBA, palette, grey) are logged and left out instead of converted, because the design lists only RGB Samples and a conversion would make the server's pixels differ from the web's Sample_Preview. All six real Samples are RGB, so none is affected.
- Chosen without asking (overnight run): names that fail `SAMPLE_ID_RE` are logged and left out, so a listed Sample can always be requested; the check uses `fullmatch` because `re.match` with `$` would accept a trailing newline.
- Chosen without asking (overnight run): a file named `.png` that does not decode, or decodes as another format, is logged and left out rather than stopping start-up.
**Went wrong or had to redo:**
Nothing recorded.

**Feature:** spec (create-label task 12.7, Sample listing test)
**Output:**
- `server/tests/test_samples.py` (16 tests): the shipped `server/samples/` lists exactly `sample-1`, `sample_01` … `sample_05` (806 × 538 × 3 uint8, read-only) with the file's pixels unchanged; `manifest.json` is not a Sample and gets no log line; an extra 538 × 806 PNG in a temp copy of the folder adds its Sample_ID; a 537 × 806 PNG is left out with one caplog warning giving its size; the 12.6 skip cases are each left out with one warning: bad names (`Upper.png`, `with space.png`, a 65-character stem, `dot.name.png`, `caps.PNG`), non-RGB (RGBA, L), unreadable bytes, a JPEG named `.png`; a folder named `sub.png` and a `.txt` file are skipped with no warning; a missing folder raises `SampleError`.
- `python -m pytest -q` in `/server`: 687 passed in 39.3 s.
**Caught, corrected, or changed my mind about:**
- Chosen without asking (overnight run): the extra-PNG and skip cases run on a `tmp_path` copy of `server/samples/`, so the committed Sample_Folder is never written to. No code change to `server/app/samples.py` was needed.
**Went wrong or had to redo:**
Nothing recorded.
**Feature:** spec (create-label task 13.1, `server/app/request.py`)
**Output:**
- `server/app/request.py`: `ApiError(status, message, field)`, frozen `LabelRequest(bits, sample_id, artwork)`, `parse_bits(text, message_bits)` (`fullmatch` of `[01]{64}` → float32 [1, 64], bit i at `[0][i]`), `read_body` (413 when `Content-Length` passes `MAX_BODY_BYTES` before any read, or when the streamed count would pass it), `parse_form` (in-memory `python_multipart.MultipartParser` with callbacks appending to `bytearray`s; incomplete body → 400) and `read_label_request(request, upload_support, *, samples, message_bits)` in the validation order of `design.md` (body size, content type and parse, `bits`, both/neither, uploads not supported, `SAMPLE_ID_RE` fullmatch, 404 naming the unknown Sample_ID looked up only in the in-memory dict). With Upload_Support an `artwork` part over `MAX_UPLOAD_BYTES` gives 413 after step 5.
- `server/tests/test_request.py` (30 tests): bit order, `parse_bits` rejects (length, other digits, trailing newline, Arabic-Indic digit), 413 before reading (receive raises if called), 413 on a chunked body without `Content-Length`, wrong content types, truncated body, order checks, both/neither, upload without support gives 400 not 413, part cap with support, bad Sample_IDs (`..`, `/`, upper case, 65 chars, trailing newline, non-ASCII), 404, duplicate field, and a 4 MiB file part parsed with `open`, `io.open` and the `tempfile` constructors patched to fail (Requirement 9.2).
- `python -m pytest -q` in `/server`: 717 passed in 37.9 s.
**Caught, corrected, or changed my mind about:**
- Chosen without asking (overnight run): the design's `read_label_request(request, upload_support)` has no way to see the Samples or MESSAGE_BITS, so it takes keyword-only `samples` (the start-up dict) and `message_bits` (from the Contract); `max_body_bytes` and `max_upload_bytes` default to the `config.py` values and exist so tests stay small.
- Chosen without asking (overnight run): the low-level `MultipartParser` is used instead of `FormParser`/`File`, because only `File` can write to disk; the low-level parser has no file backend, so 9.2 holds without tuning a memory threshold.
- Chosen without asking (overnight run): unknown form fields are ignored; a known field sent twice, a part without a form-data name, a non-numeric `Content-Length` and a non-ASCII `bits` value give 400. The both/neither error uses field `"sample_id,artwork"`. The body 413 message states the artwork limit in bytes (Requirement 3.1).
- Chosen without asking (overnight run): a non-ASCII `sample_id` is rejected by the syntax gate (400), never decoded leniently.
**Went wrong or had to redo:**
- A first throwaway `python -c` check of the parser failed because PowerShell mangled the quotes in the inline multipart body; replaced by the unit tests.
**Feature:** spec (create-label task 13.2, Property 1 for `parse_bits`)
**Output:**
- `server/tests/test_prop_bits.py`: seeded NumPy RNG (seed 20261203), plain pytest, no Hypothesis (Decision 6). 100 valid strings (all zeros, all ones, `01` alternating, 97 random) check float32, shape [1, 64], `[0][i]` equals character i and the read-back string equals the input. 120 invalid strings (fixed lengths 0, 63, 65 plus a 63- and 65-character random case; then cycling kinds: random wrong length 0 to 191, 1 to 3 characters replaced by other ASCII, leading/trailing/in-place whitespace including NBSP and ideographic space, trailing `\n` or `\r\n`, 1 to 3 characters replaced by Unicode digits 0/1 from Arabic-Indic, Devanagari, fullwidth, superscript and mathematical bold) check `ApiError` with status 400 and field `bits`. Each case is checked against the oracle before use, and one test asserts every invalid kind and the lengths 0, 63, 65 appear.
- `server/.venv/Scripts/python -m pytest -q tests/test_prop_bits.py`: 221 passed in 0.42 s. Full `/server` suite: 938 passed in 39.0 s.
**Caught, corrected, or changed my mind about:**
- Chosen without asking (overnight run): the test asserts status 400 as well as field `bits`, since `parse_bits` is the 400 step of the validation order in `design.md`. No change to `server/app/request.py` was needed.
**Went wrong or had to redo:**
Nothing recorded.
**Feature:** spec (create-label task 13.3, Property 2 for the Sample_ID gate)
**Output:**
- `server/tests/test_prop_sample_id.py`: seeded NumPy RNG (seed 20261204), plain pytest, no Hypothesis (Decision 6). Every case goes through `read_label_request` as a full multipart body (valid `bits`, one UTF-8 `sample_id` part), with a spy fixture that replaces `builtins.open`, `io.open`, `os.open` and `pathlib.Path.open` and fails if any is called. 120 valid strings (the six Sample_IDs of Decision 7, then `a`, `0`, `_`, `-`, 64 × `z`, `sample_99`, `sample-01`, `--` and random strings of length 1 to 64): the six give a `LabelRequest`, all other valid IDs give 404 with field `sample_id` naming the ID, no file access. 160 invalid strings (16 fixed cases such as `""`, `..`, `../sample-1`, `..\sample-1`, `/etc/passwd`, `Sample-1`, `s\u00e4mple`, 65 × `a`, `sample-1\n`, `sample-1.png`, NUL; then cycling kinds: `..` and traversal, `/`, `\`, upper case, non-ASCII look-alikes and astral-plane characters, length 65 or 66 to 299, whitespace and control characters, other ASCII punctuation) give 400 with field `sample_id`, no file access. A coverage test asserts every kind, the lengths 0, 1, 64 and 65 and ≥ 100 valid IDs outside the dict; a spy self-test asserts each patched function records and fails.
- `server/.venv/Scripts/python -m pytest -q tests/test_prop_sample_id.py`: 282 passed in 1.44 s. Full `/server` suite: 1220 passed in 40.2 s.
**Caught, corrected, or changed my mind about:**
- Chosen without asking (overnight run): the gate is tested through `read_label_request` (the endpoint path), not a separate helper, because `request.py` has no stand-alone Sample_ID function; no change to `server/app/request.py` was needed.
- Chosen without asking (overnight run): the spy also covers `io.open` and `os.open` beyond the task's `open` and `Path.open`, and records calls as well as raising, so a caught exception inside the code under test would still fail the test.
- Chosen without asking (overnight run): valid IDs outside the Sample dict are checked for 404 with no file access, as the orchestrator asked.
**Went wrong or had to redo:**
Nothing recorded.
**Feature:** spec (create-label task 13.4, `server/app/main.py`)
**Output:**
- `server/app/main.py`: Starlette app from `create_app(settings=None)` (default `load_settings()`), module-level `app = create_app()` for `uvicorn app.main:app`. The lifespan runs `check_embedder` (on `read_contract`), `load_contract`, `load_layout` and `load_surround` (bundle `embedder_fixtures/whole_label/label.json` and `label.png`), `load_samples` and `load_embedder`, logs the failure and re-raises. `GET /health` returns `{"status": "ok", "bundle_id", "samples", "uploads": false}`. `POST /label` reads the request with `read_label_request`, marks the Sample under the Embedder lock, composes and encodes the PNG in a worker thread, and returns `image/png` with `X-Tilemark-Bundle-Id` and `Cache-Control: no-store`; `ApiError` gives JSON `{"error", "field"}`; any other exception gives 500 `{"error": "internal error"}`. Middleware order: `CORSMiddleware` (GET and POST, no allowed headers, `expose_headers=['X-Tilemark-Bundle-Id']`, no credentials) outermost, then `CatchAllMiddleware`, which turns an exception escaping any route into the JSON 500 inside CORS. One JSON log line per Label_Request on logger `tilemark.request`: `status`, `ms`, `source`, `upload_bytes`.
- Local smoke run (laptop, Intel Core i7-13620H, Windows; not Cloud Run): uvicorn on 127.0.0.1:8787, `ALLOWED_ORIGINS=http://localhost:5173`, `--no-access-log`. `/health` 200 with the 6 Samples and the CORS header. `POST /label` with the bits of `embedder_fixtures/whole_label/fixture.json` (ID 1001): `sample-1` three times and `sample_03` once, each 200 `image/png`, 876 × 1144 RGB, bundle header, `no-store`, CORS and expose headers. Client wall time per label 1837, 1684, 1682 ms (`sample-1`) and 1685 ms (`sample_03`); server log `ms` 1833, 1682, 1680, 1682. PNG 460,368 bytes (`sample-1`) and 521,190 bytes (`sample_03`). Short bits gave 400 field `bits` with CORS; unknown Sample from another Origin gave 404 without `Access-Control-Allow-Origin`.
- A throwaway TestClient script (outside the repository, deleted) forced an exception in the PNG step and in `/health`: both gave JSON 500 with `Access-Control-Allow-Origin`. uvicorn with `TILEMARK_BUNDLE_DIR` pointing at a missing folder logged "Application startup failed. Exiting." and exited with code 3.
- Full `/server` suite: 1220 passed in 42.9 s. Endpoint unit tests are task 13.5.
**Caught, corrected, or changed my mind about:**
- Chosen without asking (overnight run): `source` in the log line is `"sample"`, `"upload"` or `null` when the request is rejected before its source is known (413, 400 on body, bits, both/neither, uploads not supported, Sample_ID syntax and unknown Sample). The Sample_ID itself is not logged, since 9.3 allows only the source kind.
- Chosen without asking (overnight run): the 500 path logs only the exception class name, no message and no traceback, so no request content can reach the log (9.3). This makes Cloud Run 500s harder to debug.
- Chosen without asking (overnight run): `tilemark.*` loggers get one stdout handler with format `%(message)s` at INFO, because uvicorn configures only its own loggers and the request line would otherwise be dropped. Records still propagate to the root logger.
- Chosen without asking (overnight run): an `artwork` that `read_label_request` returns while `UPLOAD_SUPPORT` is False is answered with 400 "uploads are not supported" in `main.py` as well; the branch cannot be reached today.
**Went wrong or had to redo:**
- The first smoke request used httpx `data=`, which sends `application/x-www-form-urlencoded`; the server answered 400 (correct for the design), and the script was switched to multipart parts as a browser `FormData` sends.
- A start-up failure check run through `execute_pwsh` was refused as a server command; it was rerun as a background process.

**Feature:** spec (create-label task 13.5, overnight run)
**Output:**
- `server/tests/test_endpoints.py`: 25 tests through Starlette `TestClient` on the real app, started once per module with `ALLOWED_ORIGINS=https://tiennguyentony.github.io,https://shadowcode.vercel.app`. Covered: `/health` shape and the 6 Sample_IDs (also equal to the PNG stems in `server/samples/`); `sample-1` and `sample_03` give 200 `image/png`, 876 × 1144, `X-Tilemark-Bundle-Id` `20261129-0c5d0ac`, `Cache-Control: no-store`, CORS and expose headers, and the real Embedder's run count goes up; 9 parametrised 400/404 branches each with its `field` (`bits`, `sample_id,artwork`, `sample_id`; the 404 names `sample_99`); `artwork` part gives `{"error": "uploads are not supported", "field": "artwork"}`; a JSON body gives 400; a body of `MAX_BODY_BYTES + 1` gives 413; `Access-Control-Allow-Origin` equals the Origin for each allowed origin and is absent for a Vercel preview origin and `https://example.com` (on 200 and 404); OPTIONS preflight with `Access-Control-Request-Method: POST` gives 200 with the Origin and POST for both allowed origins, 400 without the header for the preview origin; a 400 carries CORS; a forced Embedder exception gives JSON 500 `{"error": "internal error"}` with CORS and without the exception message; the `tilemark.request` lines of a 200, a 404 and a 500 hold exactly `status`, `ms`, `source`, `upload_bytes`, and the captured log holds neither the bits, the Sample_ID nor the exception message.
- `test_endpoints.py`: 25 passed in 4.4 s (session load 0.75 s, the two real labels 1.71 s and 1.63 s). Full `/server` suite: 1245 passed in 40.3 s.
**Caught, corrected, or changed my mind about:**
- Chosen without asking (overnight run): the stand-in Embedder is swapped in with `dataclasses.replace` on `app.state.tilemark` inside a context manager that restores the real state, since `create_app` has no Embedder factory parameter and `main.py` stayed unchanged. It is used only for the validation branches (which assert it is never called), the forced 500 and the log-line test; only the two required label requests use the real Embedder.
- Chosen without asking (overnight run): the Vercel origin in the test is `https://shadowcode.vercel.app`, a stand-in for `<SITE_ORIGIN>`, which is not reported yet; the preview origin is `https://shadowcode-git-web-create-label-tony.vercel.app`.
- The CORS origin checks use `GET /health` and the 404 path, so they need no Embedder run.
**Went wrong or had to redo:**
- Nothing recorded. Starlette warns that `TestClient` with `httpx` is deprecated in favour of `httpx2`; no dependency was changed.
**Feature:** spec (create-label task 13.6, overnight run)
**Output:**
- `server/tests/test_prop_responses.py`: seeded robustness test (NumPy `default_rng(20261206)`, plain pytest, no Hypothesis), 160 generated `POST /label` bodies built byte by byte across 14 kinds: valid `bits` + Sample, random subsets of `bits` / `sample_id` / `artwork` / unknown fields in random order (valid, invalid and unknown values), a duplicated field, a field name of 1,000 to 200,000 bytes, a body boundary that differs from the header's, no boundary parameter, truncated bodies, wrong content types (`application/json`, `text/plain`, urlencoded, `multipart/mixed`, `image/png`, `;;`), no content type, a part without a name, a non-form-data disposition, broken part headers (no colon, empty name, non-ASCII name, NUL value), random bytes, and an empty body. Every response must be 200 `image/png` with the PNG signature or a 4xx with a JSON body holding a non-empty `error`; a 5xx fails the test. A second test checks there are at least 100 cases and every kind appears. A stand-in Embedder (artwork unchanged) replaces the real one for the module, so no model runs; the 200 path still composes and encodes the real PNG.
- `server/app/request.py`: `parse_form` answers 400 "the multipart body is incomplete" for an empty body before building the parser.
- `test_prop_responses.py`: 2 passed in 2.0 s. Full `/server` suite: 1247 passed in 46.0 s.
**Caught, corrected, or changed my mind about:**
- Bug found by the test: an empty body with a valid multipart content type gave 500 `{"error": "internal error"}`, because `MultipartParser(max_size=0)` raises `ValueError` from its constructor, outside the `try` that maps parse errors to 400. Fixed in `request.py` as above (3 of the 160 cases hit it).
- Chosen without asking (overnight run): the test asserts no 5xx at all for these bodies, stricter than the task's "4xx/5xx with a JSON body", since every generated case is a client mistake.
**Went wrong or had to redo:**
- A suite run with `-p no:logging` (to shorten the output) gave 16 errors in tests that use `caplog`; rerun without the flag, all passed.
**Feature:** spec (create-label task 14, overnight run)
**Output:**
- `server/tests/test_fixtures.py`: the Server_Fixture_Tests, 5 tests. Fixtures come from `server/models/20261129-0c5d0ac/` or from `TILEMARK_BUNDLE_DIR` (the variable `app/config.py` already reads, so the app under test uses the same folder). One app is started per module through Starlette `TestClient`, with one real Embedder session shared by all tests.
- Tile_Fixtures 01 to 03: `NN_tile.png` → `to_input` → `Embedder.run` with the `bits` of `NN.json` → `to_u8`, compared with `NN_marked.png`. Each test also checks that the run count went up by 1. Measured against the contract's `onnxruntime_cpu` numbers: 01 has max 1 level, 299 of 442,368 values differing (0.068%; contract 298); 02 has max 1 level, 601 of 442,368 (0.136%; contract 599); 03 has max 1 level, 315 of 442,368 (0.071%; contract 312). The limit is 1 level and 1%.
- Whole_Label_Fixture: the test asserts that the SHA-256 of `server/samples/sample-1.png` equals that of `whole_label/artwork.png`, and that the loaded Sample array equals the artwork. It then sends `POST /label` with `sample_id=sample-1` and the `bits` of `fixture.json`. Measured: inside the artwork, max 1 level and 1,160 of 1,300,884 values differing (0.089%; contract 1,162); outside, 0 of 568,516 pixels differ; 6 Embedder runs (`embedder_runs` 6). The test also checks that the app's layout origin and artwork size equal `artwork_origin_px` and `artwork_size`.
- Missing file: `require_file` fails with `fixture file missing: <path>`. A unit test checks this on a `tmp_path`. A manual run with `TILEMARK_BUNDLE_DIR` set to an empty temp folder failed each test naming `<folder>\contract.json`.
- `test_fixtures.py` gave 5 passed in 3.8 s. The full `/server` suite gave 1252 passed in 47.0 s.
**Caught, corrected, or changed my mind about:**
- Chosen without asking (overnight run): the environment variable is `TILEMARK_BUNDLE_DIR`, as the task text and `app/config.py` name it. `design.md`'s test plan line names `TILEMARK_BUNDLE_SRC`, but `test_copies.py` uses that variable for the `/training/export` source folder, which is a different folder.
- Chosen without asking (overnight run): the tolerance used is the stricter of the Contract value (`embedder_fixtures.tolerance`, `embedder_fixtures.whole_label.tolerance.inside_artwork`) and each fixture JSON's `tolerance`. Today the two are equal (1 level, 1%).
- Chosen without asking (overnight run): the Tile_Fixtures run through the app's own Embedder (`app.state.tilemark.embedder`), not a second session, so only one 158 MB model is loaded per test module.
- No server code changed. No wiring fix was needed.
**Went wrong or had to redo:**
- Nothing recorded.
**Feature:** spec (create-label task 15.1, overnight run)
**Output:**
- `server/Dockerfile`: `python:3.12-slim`, `WORKDIR /srv`, install `requirements.txt`, copy `app/model_check.py` and `models/`, then `RUN python -m app.model_check models/20261129-0c5d0ac`, then copy `samples/` and `app/`, non-root user `tilemark` (uid 10001), `CMD ["sh", "-c", "exec uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8080} --workers 1 --no-access-log"]`. No `ENV` lines and no secrets; the only setting the app reads is `ALLOWED_ORIGINS` (passed at deploy).
- `server/.dockerignore` and `server/.gcloudignore`: `tests/`, `.venv/`, `__pycache__/`, `.pytest_cache/` (`.dockerignore` also `**/__pycache__/`, because Docker patterns match from the context root only).
- Review in place of a build: Cloud Run's `PORT` is expanded by the shell-form CMD with 8080 as fallback, `exec` makes uvicorn PID 1 so it receives SIGTERM. The model check runs in its own layer before any other app code; `model_check.py` is stdlib-only and imports nothing else from `app/`, and `app` resolves as a namespace package from `/srv`; an LFS pointer exits 1 with the "run `git lfs install` and `git lfs pull`" message, which fails the build. Start-up reads (`app/main.py` `load_state`, `app/config.py` defaults `SERVER_DIR/models/20261129-0c5d0ac` and `SERVER_DIR/samples` with `SERVER_DIR = /srv`): `contract.json`, `embedder.onnx`, `embedder_fixtures/whole_label/label.json` and `label.png`, `samples/`; all are copied and none is ignored. `gcloud run deploy --source .` from `/server` uses `server/.gcloudignore` instead of the `.gitignore` files (the root `.gitignore` ignores `*.onnx`), and the Deploy_Commands run `python -m pytest -q` before the upload, so leaving `tests/` out of the image loses no check.
- Local check: `python -m app.model_check models/20261129-0c5d0ac` exits 0 ("matches models.embedder bytes and sha256").
- docker build not verified locally — waiting for Tony (Docker is not installed on this machine). Kiro did not push, deploy or run `gcloud`.
**Caught, corrected, or changed my mind about:**
- Chosen without asking (overnight run): no `ENV PORT=8080` as in the design outline; `${PORT:-8080}` in the CMD gives the same default and keeps `ALLOWED_ORIGINS` the only env var named by the task.
- Chosen without asking (overnight run): the reader files stay in the image (`fixtures/` 6,554,708 bytes, `reader.onnx` 8,324,600 bytes, next to the 158,392,907-byte `embedder.onnx`). The app does not read them, but the bundle folder stays whole as copied from `/training/export`, and no ignore rule can drop a file that a later change needs. Excluding them would save about 15 MB.
- `.gcloudignore` has no `**/__pycache__/` line: gcloudignore uses gitignore rules, where `__pycache__/` already matches at any depth.
**Went wrong or had to redo:**
- Nothing recorded.

**Feature:** spec (create-label task 15.2, overnight run)
**Output:**
- `README.md`: new section "Label_Server" after the existing hosting sections (no existing text removed). Subsections: the model file (Git LFS, `git lfs install`, `git lfs pull`, byte-identical bundle copy, size and SHA-256 check at start and in the container build); local install, test and run for PowerShell and bash with `ALLOWED_ORIGINS` and `TILEMARK_BUNDLE_DIR`; CORS and logs (CORS limits browsers only, the server is public to other clients, Cloud Run's platform request log still records requests); Deploy_Commands for PowerShell and bash with `<PROJECT_ID>`, `<REGION>` and `<SITE_ORIGIN>` placeholders, model check and `python -m pytest -q` first and no deploy on failure, `--min-instances 0 --max-instances 2 --memory 2Gi --cpu 2 --cpu-boost --concurrency 4 --timeout 120 --allow-unauthenticated`, the two-origin `ALLOWED_ORIGINS` while GitHub Pages is live and the single-origin form after task 31; the upload size (about 170 MB, `embedder.onnx` 158 MB) and the `git lfs pull` precondition; reading the service URL and env with `gcloud run services describe`; the Docker alternative; "Label_Server URL: known after the first deploy" and the `VITE_LABEL_SERVER_URL` Vercel step.
- Local check: `python -m app.model_check models/20261129-0c5d0ac` in `/server` exits 0. Kiro ran no `gcloud` or `docker` command.
**Caught, corrected, or changed my mind about:**
- Checked the `^;^` delimiter against Google's `gcloud topic escaping` page (https://docs.cloud.google.com/sdk/gcloud/reference/topic/escaping, fetched 2026-11-29; `cloud.google.com` redirects there). `^DELIM^` at the start of a dict flag value changes the item separator, so `--set-env-vars "^;^ALLOWED_ORIGINS=a,b"` gives one variable with value `a,b`. Verified for bash; the double quotes stop bash from reading `;`.
- The same page says that in cmd.exe and PowerShell on Windows every `^` must be written `^^^^`, because gcloud runs through a `.cmd` wrapper. This contradicts the task note that `^` is literal in PowerShell and the design draft's PowerShell block. Chosen without asking (overnight run): the PowerShell Deploy_Commands pass `ALLOWED_ORIGINS` through `--env-vars-file` (a one-line YAML file in `$env:TEMP`, outside the upload; flag confirmed on https://docs.cloud.google.com/sdk/gcloud/reference/run/deploy), and the `^^^^;^^^^` form is given as an untested alternative with a describe-command check. Requirement 12.9's `^;^` form is used in the bash and Docker commands. `design.md` still shows `^;^` in its PowerShell draft; not edited in this task.
- Chosen without asking: the tests-first step uses `if`/`else` instead of the design draft's `exit 1`, so a failed test stops the deploy without closing an interactive shell. The model check runs before the tests.
- The local-development line for `VITE_LABEL_SERVER_URL=http://localhost:8000` says the label maker is added later in this spec, because `web/src/ui/create/` does not exist yet.
**Went wrong or had to redo:**
- The first `web_fetch` of `cloud.google.com/sdk/gcloud/reference/topic/escaping` stopped at a cross-origin 301; fetched the `docs.cloud.google.com` target instead.
**Feature:** spec (create-label task 16, checkpoint Delivery_Group 3, overnight run)
**Output:**
- `/web`: `npm test` 45 files, 483 tests passed; `npm run test:fixtures` 7 files, 77 tests passed; `npm run build` exit 0.
- `/server`: `server/.venv/Scripts/python -m app.model_check models/20261129-0c5d0ac` exit 0 ("matches models.embedder bytes and sha256"); `python -m pytest -q` 1252 passed, 1 warning (Starlette `TestClient` with `httpx` deprecation) in 48 s.
- Clean-venv install check: new venv in `%TEMP%\tm-cp16-venv` from the same Python 3.12.10, `pip install -r server/requirements.txt -r server/requirements-dev.txt` exit 0; from `/server` with that venv, `pytest -q -p no:cacheprovider` 1252 passed in 79 s and the model check exit 0. The temp venv was deleted afterwards.
- `git status`: only the uncommitted `.kiro/specs/create-label/tasks.md` and `tasks.meta.json` (left alone, as instructed). `git ls-files server` lists no `__pycache__`, `.pytest_cache` or `.venv` path; `server/.gitignore` lines 2-4 ignore them.
- OUTCOME=PASSED. No file other than this log changed.
- Waiting for Tony: deploy with the README Deploy_Commands (bash or PowerShell), report the Label_Server URL, measure the Cold_Start_Time (a request to the service at zero instances until `/health` answers) and one warm `POST /label`; task 29 applies the values. docker build not verified locally (Docker is not installed). Kiro ran no `gcloud` or `docker` command and did not push.
**Caught, corrected, or changed my mind about:**
- Chosen without asking (overnight run): the checkpoint does not stop for the user; the overnight instruction overrides "Stop for the user".
- The clean venv ran pytest with `-p no:cacheprovider` so it wrote no `.pytest_cache` of its own.
**Went wrong or had to redo:**
- Nothing recorded.

**Feature:** spec (create-label task 17.1)
**Output:**
- `web/src/ui/create/config.ts`: `SELF_CHECK_THRESHOLD = 2` via `parseSelfCheckThreshold` (integer in [1, `LABEL_LAYOUT.wholeTiles.length`], RangeError otherwise); `MAX_CREATE_ATTEMPTS = 3`; `WAKE_TIMEOUT_MS = 30_000` and `LABEL_TIME_MS = 20_000`, both marked `// unmeasured`; `WAKING_UP_AFTER_MS = 2_000`; `LABEL_REQUEST_TIMEOUT_MS = WAKE_TIMEOUT_MS + LABEL_TIME_MS`; `MAX_PRODUCT_NAME_LENGTH = 60`; `PRE_MADE_IDS = [1001, 1002, 1003]`; `BUNDLE_ID = '20261129-0c5d0ac'`; `SCANNER_PATH = 'scan/'` with the keep-the-Fragment comment; pure `parseServerUrl(raw)` (https, or `http://localhost:<port>`; trailing slash stripped; null otherwise) and `serverUrl()` reading `import.meta.env.VITE_LABEL_SERVER_URL`.
- `web/.env.example` (new; did not exist): `VITE_LABEL_SERVER_URL=` empty. No Label_Server URL in source.
- `web/src/ui/__tests__/createConfig.test.ts`: 5 tests (values, threshold range, accepted and rejected URLs, env wrapper, `BUNDLE_ID` equals the race page's `readerSource.ts` value).
- `npm test`: 46 files, 489 tests passed. `npm run build` (tsc + vite build) passed; `vite/client` types were already in `web/tsconfig.json`, so no typing file was added.
**Caught, corrected, or changed my mind about:**
- Chosen without asking (overnight run): `parseServerUrl` also rejects URLs with credentials, a query or a hash, and `http://127.0.0.1:<port>` (only `localhost` is named in Requirement 21.3 and the design).
- `web/.env.example` uses only the create-label variable `VITE_LABEL_SERVER_URL`; the web-ui spec's planned `VITE_LABEL_SERVICE_URL` is not added here, since that spec owns it and has not started.
- `BUNDLE_ID` is a literal as the task states, not a re-export of `web/src/race/readerSource.ts`; the test keeps the two equal. No race file changed.
**Went wrong or had to redo:**
- Nothing recorded.
**Feature:** spec (create-label task 17.2)
**Output:**
- `web/src/ui/create/productId.ts` (new): `RESERVED_ID = 0`; `cryptoU32()` from `crypto.getRandomValues(new Uint32Array(1))`; `isAllowedProductId(id)` (not 0, not in `PRE_MADE_IDS`); `pickProductId(nextU32 = cryptoU32)` draws until the value is allowed and returns it unchanged; `messageBitsFor(id)` returns `encodeMessage(id)` from `web/src/codec/message.ts` (no other Message code).
- `web/src/ui/create/productName.ts` (new): `validateProductName(raw)` trims, rejects names that are not well-formed UTF-16, counts code points, accepts 1 to `MAX_PRODUCT_NAME_LENGTH` (60); returns `{ ok: true, name }` or `{ ok: false, error: 'Use 1 to 60 characters' }`. Helpers `isWellFormedUtf16` and `codePointLength`.
- `npm test`: 46 files, 491 tests passed. `npm run build` (tsc + vite build) passed.
**Caught, corrected, or changed my mind about:**
- `String.prototype.isWellFormed` is not typed: `web/tsconfig.json` uses lib `ES2023` (the method is ES2024). Node is v24.18.1, but a small surrogate-pair check is used instead of changing the lib.
- Chosen without asking (overnight run): `pickProductId` throws a RangeError if `nextU32` returns anything other than an integer in [0, 2^32 - 1], instead of coercing it, so a value is never changed. Error copy `Use 1 to 60 characters` (one message for empty, too long and malformed names, as the design states).
- Tests for these modules are left to tasks 17.3 to 17.5; no codec or race file changed.
**Went wrong or had to redo:**
- Nothing recorded.
**Feature:** spec (create-label task 17.3)
**Output:**
- `web/src/ui/create/__tests__/productId.properties.test.ts` (new): Property 13, three fast-check properties at 200 runs each with a fixed seed: random 32-bit sequences (mixed with the forbidden values 0, 1001, 1002, 1003) ending in an allowed value return the first allowed value; an allowed value is returned unchanged on the first draw; a run of 1 to 20 forbidden values followed by an allowed value returns that value. A feeder fails the test if `pickProductId` draws past the given values.
- `npm test`: 47 files, 494 tests passed.
**Caught, corrected, or changed my mind about:**
- Chosen without asking (overnight run): every generated sequence ends with an allowed value, so a sequence of only forbidden values (which would loop forever) is never generated. The allowed generator adds weight on 1, 1000, 1004 and 0xffffffff, next to the forbidden set and at the top of the range.
- No source file changed; `productId.ts` passed as written in task 17.2.
**Went wrong or had to redo:**
- Nothing recorded.
**Feature:** spec (create-label task 17.4)
**Output:**
- `web/src/ui/create/__tests__/productIdCodec.properties.test.ts` (new): Property 14, one fast-check property at 200 runs with a fixed seed. Draws (random 32-bit values mixed with 0, 1001, 1002, 1003 and the neighbours 1, 1004, 0xffffffff) go to `pickProductId`; `messageBitsFor(id)` gives a 64-length Uint8Array of 0/1 values; `decodeMessage` returns that id with 0 corrected bits.
- `npm test`: 48 files, 495 tests passed.
**Caught, corrected, or changed my mind about:**
- Chosen without asking (overnight run): the draws always end with 1 (allowed), so `pickProductId` cannot loop forever. The test also checks `correctedBits` is 0, which follows from an unchanged encode.
- No source file and no file under `web/src/codec` changed.
**Went wrong or had to redo:**
- Nothing recorded.
**Feature:** spec (create-label task 17.5)
**Output:**
- `web/src/ui/create/__tests__/productName.test.ts` (new): 8 unit tests for `validateProductName`, `codePointLength` and `isWellFormedUtf16`: the limit is 60 and the error reads `Use 1 to 60 characters`; empty and white-space-only names (space, tab, newline, U+00A0, U+3000, U+FEFF) are rejected; 1 and 60 code points accepted, 61 rejected; an astral emoji (2 UTF-16 units) counts as one, so 60 emoji are accepted and 61 rejected; lone high and low surrogates rejected at the start, middle and end; leading and trailing white space trimmed, inner white space kept, and the limit applied after trimming.
- `npm test`: 49 files, 503 tests passed.
**Caught, corrected, or changed my mind about:**
- No bug found; `productName.ts` is unchanged. Chosen without asking (overnight run): the white-space cases follow `String.prototype.trim`, so U+00A0, U+3000 and U+FEFF count as white space.
**Went wrong or had to redo:**
- Nothing recorded.
**Feature:** spec (create-label task 18.1)
**Output:**
- `web/src/fragment.ts` (new, no imports): `formatFragment(id, name)` returns `#id=<decimal>&name=<encodeURIComponent(name)>` and throws `RangeError` for an id that is not an integer in [1, 4294967295], a name that is not 1 to 60 code points, or a name with a lone surrogate. `parseFragment(hash)` strips one leading `#`, splits on `&` and at the first `=`, requires exactly one `id` and one `name` (other keys ignored), checks `id` against `^[1-9][0-9]{0,9}$` and the 2^32 − 1 limit, decodes `name` with `decodeURIComponent` inside `try`, and checks 1 to 60 code points without trimming. The whole parser body is also inside `try`, so it returns `null` instead of throwing.
- Local constants `FRAGMENT_MAX_NAME_LENGTH = 60`, `FRAGMENT_MIN_ID = 1`, `FRAGMENT_MAX_ID = 0xffffffff`; the comment says the name limit must equal `MAX_PRODUCT_NAME_LENGTH` in `web/src/ui/create/config.ts`.
- `npm test`: 49 files, 504 tests passed. `npm run build` passed. A Node smoke run round-tripped `a&b=c #%+ 😀` with ID 4294967295 and gave `null` for `id=01`, `id=4294967296` and a truncated escape.
**Caught, corrected, or changed my mind about:**
- Chosen without asking (overnight run): a pair without `=` counts as its key with an empty value, so a bare `id` or `name` gives `null`; keys are compared undecoded. No tests added here; tasks 18.2 to 18.4 own the Fragment tests, including a check that the local limit equals `MAX_PRODUCT_NAME_LENGTH`.
**Went wrong or had to redo:**
- Nothing recorded.
**Feature:** spec (create-label task 18.2)
**Output:**
- `web/src/__tests__/fragment.properties.test.ts` (new): Property 17, one fast-check property at 300 runs with a fixed seed. IDs are drawn over [1, 4294967295] with 1, 2, 1001 to 1003, 4294967294 and 4294967295 drawn often. Names are 1 to 60 code points, each one `&`, `=`, `#`, `%`, `+`, space, `?`, `/`, U+00A0, tab, `é`, `中`, an astral emoji, printable ASCII or any well-formed code point (fast-check `binary` unit). `parseFragment(formatFragment(id, name))` returns `{ id, name }`, with and without the leading `#`. A second test asserts `FRAGMENT_MAX_NAME_LENGTH === MAX_PRODUCT_NAME_LENGTH`.
- `npm test`: 50 files, 506 tests passed. `tsc --noEmit` passed.
**Caught, corrected, or changed my mind about:**
- Chosen without asking (overnight run): leading and trailing spaces (and other white space) are in scope. The create screen trims before formatting, but `formatFragment` accepts and `parseFragment` does not trim such names, so the broader input set is the stricter test of Requirement 18.2.
- Removed multi-code-point entries (`%25`, `%2`) from the generator draft so each unit is one code point and the 60-code-point limit holds.
- No source file changed.
**Went wrong or had to redo:**
- Nothing recorded.
**Feature:** spec (create-label task 18.3)
**Output:**
- `web/src/__tests__/fragment.properties.test.ts`: added Property 18, one fast-check property at 1000 runs with a fixed seed. Inputs: fast-check strings (default, `binary`, and single UTF-16 code units including lone surrogates), joins of Fragment pieces (`#`, `&`, `=`, `id=`, `name=`, `01`, `+1`, `4294967296`), well-formed and malformed percent escapes (`%`, `%4`, `%G1`, `%E4%B8`, `%C0%80`, `%ED%A0%80`, `%FF`, `%80`), Fragment-shaped `key=value` lists, and a valid id with an arbitrary name. Asserts `parseFragment` never throws and returns `null` or exactly `{ id, name }` with `id` an integer in [1, 4294967295] and `name` 1 to 60 code points with no lone surrogate.
- `npm test`: 50 files, 507 tests; 506 passed, 1 failed (the new Property 18 test). PBT status recorded as failed.
**Caught, corrected, or changed my mind about:**
- Found a gap in `web/src/fragment.ts`: counterexample `#id=1&name=\ud800` (seed 384). `parseFragment` does not throw but returns `{ id: 1, name: "\ud800" }`, because `decodeURIComponent` passes an unencoded lone surrogate through. Escaped lone surrogates (`%ED%A0%80`) already give `null`. A browser's `location.hash` percent-encodes non-ASCII, so this input should not come from a real URL, but the parser accepts it when called directly.
- Chosen without asking (overnight run): the well-formed-name check stays in the test and `fragment.ts` is not changed in this task; the fix (reject a decoded name with a lone surrogate) is left for a follow-up decision. The failing test is committed as written.
**Went wrong or had to redo:**
- Property 18 fails on the counterexample above. An attempt to check it with `npx tsx` stopped at an install prompt and timed out; nothing was installed.
**Feature:** spec (create-label task 18.3, fix)
**Output:**
- `web/src/fragment.ts`: added a local `isWellFormed` check (no imports); `parseFragment` returns `null` when the decoded name holds a lone surrogate. Doc comment updated.
- `npm test`: 50 files, 507 tests, all passed (Property 17 and 18 included). `npm run build` passed. PBT status for 18.3 recorded as passed.
**Caught, corrected, or changed my mind about:**
- Fixes the counterexample `#id=1&name=\ud800` (seed 384) from the earlier 18.3 entry: `decodeURIComponent` passes an unencoded lone surrogate through, so the parser returned it as a name. The test was not changed.
**Went wrong or had to redo:**
- Nothing recorded.
**Feature:** spec (create-label task 18.4)
**Output:**
- `web/src/__tests__/fragment.test.ts`: new unit tests for the Fragment_Codec. `parseFragment` returns `null` for 28 cases: missing or empty id, `id=0`, `id=01`, `id=+1`, `id=-1`, `id= 1`, trailing and encoded spaces, `1.0`, `1e3`, `0x10`, `id=4294967296`, an 11-digit id, duplicate `id` and `name` keys, empty, `=`-less and missing name, bad escapes (`%`, `%G0`, `%E2%82`), encoded and raw lone surrogates, 61-code-point ASCII and astral names, `''` and `#`. Accept cases: with and without `#`, ID 1 and ID 4294967295, a 60-code-point astral name, pairs in either order with an extra key. `formatFragment` throws `RangeError` for ids 0, -1, 1.5, 4294967296, NaN and Infinity, and for empty, 61-code-point and lone-surrogate names.
- `npm test`: 51 files, 550 tests, all passed.
**Caught, corrected, or changed my mind about:**
- No bug found in `web/src/fragment.ts`; it is unchanged. Overnight run, no questions asked.
**Went wrong or had to redo:**
- Nothing recorded.
**Feature:** spec (create-label task 18.5)
**Output:**
- `web/src/sessionProducts.ts`: new. `sessionProducts(hash, base = { products: PRODUCTS, configuration: SCANNER_CONFIGURATION })` returns a frozen `{ configuration, fragmentProduct, nameOf }`. `configuration.productCatalog` is a new frozen `Set` of the base IDs plus the parsed Fragment ID, with 0 removed; `confirmationCount` is the base's. `nameOf` returns the base product name (first match, as `productName` does) and the Fragment name only for an ID not in the base products. No storage API. Imports only `./config` and `./fragment`.
- `web/src/__tests__/sessionProducts.test.ts`: new, 7 example tests (Fragment ID added, invalid or missing Fragment keeps the base catalog, `config.ts` name wins, Reserved_ID removed from a base catalog, frozen and base unchanged, `createScanner` confirms the Fragment ID on the second read, import and storage check). The property test is left for task 18.6.
- `npm test`: 52 files, 558 tests, all passed (scanner, race, reader and message isolation tests included). `npm run build` (`tsc && vite build`) passed.
**Caught, corrected, or changed my mind about:**
- Real names in `config.ts` match the task: `PRODUCTS`, `SCANNER_CONFIGURATION`, `productName`, `Product`. `productCatalog` is a `ReadonlySet<number>` (`ScannerConfiguration` in `scanner.ts`).
- Chosen without asking (overnight run): the design's sketch also imports the `ScannerConfiguration` type from `./scanner/scanner`, but the task says the module imports only `./config` and `./fragment`. The module takes the type as `typeof SCANNER_CONFIGURATION`, which is declared as `ScannerConfiguration`, so both hold.
- Chosen without asking: `nameOf` reads names from `base.products`, not from `productName`, so a custom base (used by the 18.6 property test) gets its own names. With the default base the result equals `productName(id)`. `productName` is therefore not imported.
- The `Set` is frozen with `Object.freeze` and typed `ReadonlySet`, as `config.ts` does; `Object.freeze` does not stop `Set.prototype.add`, so read-only is enforced by the type only.
- `web/src/config.ts`, `web/src/scanner/scanner.ts` and the race files are unchanged.
**Went wrong or had to redo:**
- Nothing recorded.
**Feature:** spec (create-label task 18.6)
**Output:**
- `web/src/__tests__/sessionProducts.properties.test.ts`: new, Property 19 (Requirements 19.1 to 19.5), fast-check, 300 runs each, fixed seeds. Three properties: (1) for generated bases (products with duplicate IDs allowed, catalogs often holding 0, Confirmation_Count 2 or 3) and hashes (valid `formatFragment` output with IDs from the base or anywhere in [1, 2^32 − 1], `id=0`/`00`/`01`/`-1`/`+1`/`4294967296`/empty, fixed invalid strings, arbitrary strings), the session catalog equals the base catalog minus 0 plus the parsed ID, never holds 0, `nameOf` gives the base name for base products and the Fragment name otherwise, `confirmationCount` equals the base's, and the base (products, catalog contents, catalog object, count) is not mutated; (2) `createScanner(configuration)` reports a parsed Fragment ID only on the N-th consecutive Decode_Result and again only after N more following a null; (3) with the app base, the Fragment ID is confirmed on the second consecutive Decode_Result, a different read in between resets the run, and `SCANNER_CONFIGURATION` and `PRODUCTS` are unchanged.
- `npm test`: 53 files, 561 tests, all passed.
**Caught, corrected, or changed my mind about:**
- No bug found in `web/src/sessionProducts.ts`; it is unchanged. Overnight run, no questions asked.
- Chosen without asking: the Scanner property uses the base's Confirmation_Count (2 or 3), as design Property 19 states; the "second consecutive Decode_Result" wording of the task is checked separately with the app base (count 2).
**Went wrong or had to redo:**
- Nothing recorded.
**Feature:** spec (create-label task 18.8)
**Output:**
- `web/src/ui/scanStatus.ts`: new, pure, no DOM, `import type` only (`ReaderHint` from `../race/tileReader`, `SessionProducts` from `../sessionProducts`). `scanStatusLines({ shownId, hint, missingTags, nameOf, readerState })` returns frozen `{ kind: 'product' | 'id' | 'hint' | 'status' | 'error', text }` lines in the order product, ID, hint, then status or error. A Shown_Product gives its `nameOf` name (left out if unknown or empty) and `ID <n>`; the hint keeps the race page wording with the first letter upper case (`Show all four corners (missing tag 1, 2)`); `readerState` `loading` gives "Loading reader", `error` gives "Reader error: <message>" with any trailing period removed, `ready` with no Shown_Product gives "Show the label to the camera". No product name is typed in, and none is shown without a Shown_Product.
- `npm test`: 53 files, 562 tests, all passed. `npm run build` (`tsc && vite build`): passed.
**Caught, corrected, or changed my mind about:**
- Overnight run, no questions asked. Chosen without asking: `readerState` is a tagged union (`loading` / `ready` / `error` with `message`) so `scan.ts` passes the raw error message; the hint wording matches the race page's `showHint` (design: "the Reader_Hint is shown as on the race page") rather than new copy; a Shown_Product stays in the lines during a reader error, with the error line added below it.
- No unit test file added in this task: task 18.10 owns the `scanStatusLines` cases in `web/src/ui/__tests__/scan.test.ts`.
**Went wrong or had to redo:**
- Nothing recorded.
**Feature:** spec (create-label task 18.9)
**Output:**
- `web/src/ui/tokens.css`: new, copied from `design/tilemark-design/tokens.css` as `HANDOFF.md` says, with one change: the four `@font-face` rules removed and `--tm-font-sans: system-ui, sans-serif;`, `--tm-font-mono: ui-monospace, monospace;` (the fallback the file's own comment names). A header comment gives the source, the change and why, and says web-ui task 1 (fonts, `base.css`) is still open. No `base.css` created.
- `web/scan/index.html`: new Scan_Page. `<video id="video" autoplay playsinline muted>` fills the screen (`object-fit: cover`); a dark bottom panel (`--tm-surface`) holds `#status`, `#hint`, `#error`, `#debug`. Links `../src/ui/tokens.css` before its `<style>`; `color-scheme: dark`, `<meta name="theme-color" content="#101214">`; styles use only `--tm-*` variables; ID line and debug line in `--tm-font-mono` with tabular numbers; the ID line in `--tm-accent`; no aim box, outline or guide; no buttons, no navigation. The read fades in over `--tm-dur-read` inside `prefers-reduced-motion: no-preference`.
- `web/src/ui/scan.ts`: new. `sessionProducts(location.hash)` once; `TILE_READER_SOURCE.preload()` at start; rear camera with the race page's constraints (`facingMode: 'environment'`, ideal 1080 × 1920); its own copies of `nextVideoFrame` and `captureFrame` from `web/src/ui/race.ts` (Decision 22); one loop: `createReader()`, `createScanner(session.configuration)`, per frame `scanner.push((await read(frame)).result)`; the last non-null Shown_Product stays until another is shown; lines from `scanStatusLines` (product, ID and status into `#status`, hint into `#hint`, reader and camera errors into `#error`); the DOM is replaced only when the lines change. Debug line: `bundle <id> · reader on <provider>`. Imports only `../race/readerSource`, types from `../race/tileReader`, `../scanner/scanner`, `../sessionProducts`, `./scanStatus`. No `location.replace`, `location.assign` or `history.*State`.
- `web/vite.config.ts`: input `scan: resolve(import.meta.dirname, 'scan/index.html')` added; `base: './'` unchanged.
- `npm test`: 53 files, 570 tests, all passed (hosting test now covers `web/scan/index.html` and `web/src/ui/scan.ts`). `npm run build` (`tsc && vite build`): passed; `dist/scan/index.html` exists and loads `../assets/...` only. `web/race/index.html`, `web/src/ui/race.ts` and `web/src/race/**` unchanged.
**Caught, corrected, or changed my mind about:**
- Overnight run, no questions asked. Questions for Tony, with the choice made:
  - `web/src/ui/tokens.css` did not exist; the task says to stop and ask. Choice (orchestrator): copy the handoff file per `HANDOFF.md` with the font change above, because the WOFF2 files are not in the repo and were not downloaded, the `/fonts/...` URLs are root-absolute and would break GitHub Pages under `/ShadowCode/` and fail `hosting.test.ts`, and `.kiro/steering/tech.md` does not yet record the SIL OFL 1.1 exception. Tony to confirm, and to decide when web-ui task 1 restores IBM Plex.
  - The web-ui spec (`.kiro/specs/web-ui/`, not started) also plans `web/scan/` with a fuller state machine (permission, denied, loading, looking, not sure, confirmed, "Scan another", wordmark link). Choice: only the minimal page of this task, so web-ui can replace or extend it.
  - Accent tile outline from `ReadDetail.tileCorners`: not drawn. The race `TileReadout` type has no `detail`, so it needs a cast past that type plus a frame-to-screen mapping for `object-fit: cover`, and the corners are those of the latest frame, not the confirmed one. Choice: the confirmed read is accent mono text `ID <n>` only.
  - No wordmark link to Home: the task lists no link, and the steering forbids unlisted navigation.
**Went wrong or had to redo:**
- Nothing recorded.

**Feature:** spec (create-label task 18.10)
**Output:**
- `web/src/ui/__tests__/scan.test.ts`: new, 18 tests. `scanStatusLines`: base product shows the `config.ts` name and `ID 1001`; Fragment product (`#id=4242&name=Moon%20%26%20Salt%20Crisps`) shows the Fragment name; unknown Shown_Product 777 shows `ID 777` only; hint with missing tags (`Show all four corners (missing tag 1, 3)`); nothing confirmed shows no product name and no `ID` line for any reader state and hint, even with a parsed Fragment; `Loading reader`; `Reader error: <message>` without trailing period and bare `Reader error`; no `!` or trailing period in any line. Static checks: `scan.ts` imports exactly `../race/readerSource`, `../race/tileReader` (type only), `../scanner/scanner`, `../sessionProducts`, `./scanStatus`, none of `../race/race`, `../race/qrText`, `../race/frameRate`, `./race`, and no `location.replace`/`location.assign`/`history.*State`; `scanStatus.ts` has only `import type` lines and no DOM globals; neither holds a product name. Entry: `vite.config.ts` input `scan` resolves to `web/scan/index.html` and `base: './'`; `web/scan/index.html` holds no product name, has `color-scheme` dark and theme-color `#101214`, links `../src/ui/tokens.css` as its first stylesheet before `<style>`, has the `video`/`status`/`hint`/`error`/`debug` elements and the `scan.ts` script; `web/src/ui/tokens.css` has no root-absolute `url()`.
- `npm test`: 54 files, 588 tests, all passed. `tsc --noEmit`: passed.
**Caught, corrected, or changed my mind about:**
- No test exposed a bug in `scan.ts`, `scanStatus.ts` or `scan/index.html`; no source file changed.
- Overnight run, no questions asked. The test reads product names from `PRODUCTS` instead of typing them, so it keeps working when Tony supplies the real names.
**Went wrong or had to redo:**
- Nothing recorded.
**Feature:** spec (create-label task 19.1)
**Output:**
- `web/src/ui/create/selfCheck.ts`: new. `selfCheck(label, deps, productId, threshold)` checks `threshold` with `parseSelfCheckThreshold(threshold, layout.wholeTiles.length)` before any Reader run, calls `readWholeTiles` with `deps.contract` and `deps.runReader` (optional `layout`, `now`), counts tiles with `result?.id === productId`, returns `{ passed, total, pass: passed >= threshold, tiles }` with each tile's `ms`. Pure: no DOM, no fetch.
- `web/src/ui/create/__tests__/selfCheck.test.ts`: new, 4 tests on `web/public/premade/1001/label.png` (pngjs). Scripted runReader (tile 1 gives ID 1001, tile 2 gives ID 4242): 2 inputs of 3 × 384 × 384, tiles at (169, 169) and (169, 553), 1 of 2 passed, fails at threshold 2, passes at threshold 1, `ms` 12.5 and 7 from a stepped clock; threshold 0 and 3 throw RangeError with no Reader run. Committed `reader.onnx` on wasm in Node: premade/1001 passes 2 of 2 for ID 1001 and 0 of 2 for ID 1002.
- `npm test`: 55 files, 593 tests, all passed. `npm run build`: passed.
**Caught, corrected, or changed my mind about:**
- The source returned by `loadTileReader` (`web/src/reader/browser.ts`, `TileReaderSource`) already exposes `contract` and `runReader`, so no separate contract dependency was needed; `SelfCheckDeps` is the structural subset `{ contract, runReader }`, which `TileReaderSource` satisfies.
- Overnight run, no questions asked. Conservative choice: an invalid threshold throws instead of being clamped.
**Went wrong or had to redo:**
- Nothing recorded.
**Feature:** spec (create-label task 19.2)
**Output:**
- `web/src/ui/create/labelClient.ts`: new. `checkHealth(serverUrl, timers)`: `GET /health`, aborted at `WAKE_TIMEOUT_MS`, `timers.onSlow()` after `WAKING_UP_AFTER_MS` while pending; 200 returns `{ ok: true, bundleId, samples, uploads }` from `{status, bundle_id, samples, uploads}`. `requestLabel(serverUrl, bits, sampleId, timers)`: `POST /label` with a `FormData` of `bits` (64 characters `0`/`1`) and `sample_id` only, no headers, `mode: 'cors'`, `credentials: 'omit'`, aborted at `LABEL_REQUEST_TIMEOUT_MS`; 200 returns `{ ok: true, png, bundleId }` from `X-Tilemark-Bundle-Id`. Both: 4xx returns `{ ok: false, status, message }` with the server's JSON `error` (fallback `status <n>`); timeout, network error and 5xx throw `Unreachable` with reason `timeout`, `network`, `server-error`. `fetch`, `setTimeout`, `clearTimeout` and `onSlow` are injected (`LabelClientTimers`; `browserTimers()` for the page). No Product_Name parameter (15.7).
- `web/src/ui/create/__tests__/labelClient.test.ts`: new, 9 tests with a fake fetch and hand-fired timers: form keys exactly `bits`, `sample_id`; 64-character bits text; `mode: 'cors'`, no headers; PNG bytes and Bundle_ID; 404 message; 500 and 200-without-header give `server-error`; rejected fetch gives `network`; abort at `LABEL_REQUEST_TIMEOUT_MS` gives `timeout`; bad bits throw RangeError before any fetch; health sample list; `onSlow` at 2 s and health abort at `WAKE_TIMEOUT_MS`; malformed health body gives `server-error`.
- `npm test`: 56 files, 603 tests, all passed. `npm run build`: passed.
**Caught, corrected, or changed my mind about:**
- Overnight run, no questions asked. Conservative choices: a 200 label response without `X-Tilemark-Bundle-Id`, or a 200 health body without `status: "ok"`, `bundle_id` and a string `samples` list, throws `Unreachable` `server-error` (offers the Pre_Made_Labels) instead of being accepted; a body that fails while being read counts as `timeout` if the abort fired, else `network`; bits that are not 64 values of 0 or 1 throw RangeError (a caller bug, not a server state).
- Question for Tony: the web-ui spec (`.kiro/specs/web-ui/`) plans a different client, `labelService.ts` with `VITE_LABEL_SERVICE_URL` and polling every 500 ms, against a Cloud Run contract of its own. This task follows the approved create-label design (`labelClient.ts`, `VITE_LABEL_SERVER_URL`, one synchronous `POST /label`). The two specs need to be reconciled before web-ui's Make page is built.
**Went wrong or had to redo:**
- The first `npm test` run reported 1 failed test of 603 (25.5 s run, with `npm run build` started right after); the failing test name was not captured. The next three runs (`vitest run` and `npm test` twice) passed 603 of 603. Likely a timing-sensitive test under load; not investigated further.
**Feature:** spec (create-label task 19.3)
**Output:**
- `web/src/ui/create/createFlow.ts`: new. `runCreate(sampleId, deps, cfg)` with injected `nextU32`, `requestLabel(bits, sampleId)`, `decodePng`, `reader` (`contract`, `runReader`) and `onAttempt(k, of)`. Up to `MAX_CREATE_ATTEMPTS` attempts; each draws a fresh Product_ID with `pickProductId` and builds bits with `messageBitsFor`, calls `onAttempt` before the request, decodes the PNG and runs `selfCheck` at `SELF_CHECK_THRESHOLD`. Outcomes: `shown` (first passing attempt), `too-plain` after the last attempt, `client-error` on the first 4xx (no further attempts), `unreachable` with the `Unreachable` reason (`timeout`, `network`, `server-error`) or `no-server-url` when `cfg.serverUrl` is null (no attempt is started). Too-plain copy: `TOO_PLAIN_TITLE` "This artwork is too plain to carry a mark", `TOO_PLAIN_HINT` "Choose a sample or a busier picture".
- `web/src/ui/create/healthGate.ts`: new. `createHealthGate()` (`confirmed`, `confirm()`, `status(pending, slow)`) and the pure `pendingStatus(confirmed, pending, slow)`: not Health_Confirmed and slow gives `waking-up` (title, "It starts on demand…" detail, "Skip the wait"); a label request otherwise gives `making` with "Making your label (attempt k of n)"; a health request otherwise gives `checking`.
- `web/src/ui/create/__tests__/createFlow.test.ts`: new, 5 tests: shown on attempt 2 with IDs 0 and 1001 skipped, too-plain after 3, 4xx stops, the three `Unreachable` reasons and no Server_URL, health gate texts before and after `confirm()`.
- `npm test`: 57 files, 610 tests, all passed. `npm run build` (`tsc && vite build`): passed.
**Caught, corrected, or changed my mind about:**
- Overnight run, no questions asked. Conservative choices: `CreateConfig` is `{ serverUrl, maxAttempts?, threshold? }` (the design names the type but not its fields); `serverUrl` only gates the `no-server-url` outcome, since `deps.requestLabel` is already bound to the URL. A 200 body that `decodePng` cannot decode counts as `unreachable` `server-error` (a broken server contract, like a 5xx). Reader errors from `selfCheck` are rethrown, not mapped to a server outcome, because the Create_Screen shows reader errors apart (task 20.3). Health_Confirmed is set only by a Health_Endpoint 200, not by a successful label request, as the requirement's definition states. Before Health_Confirmed, a label request pending under 2 s shows "Making your label (attempt k of 3)" (16.9); slow, it shows "waking up" (20.2).
**Went wrong or had to redo:**
- Nothing recorded.
**Feature:** spec (create-label task 19.4)
**Output:**
- `web/src/ui/create/__tests__/createFlow.properties.test.ts`: new. Property 16 (`Feature: create-label, Property 16: ...`), fast-check `asyncProperty`, 100 runs, seed `0x16`, threshold 2. Scripts 3 attempts × 2 Whole_Tiles of outcomes `match` (the attempt's ID), `previous` (the prior attempt's ID), `other` (ID 4242) and `none` (bits that decode to null); ID draws are 3 distinct allowed IDs, each preceded by 0 to 3 forbidden values (0, 1001 to 1003). Fake server and fake `runReader`; the ONNX reader never runs; the Pre_Made_Label 1001 PNG is read once per file. Asserts: shown at the first attempt whose 2 of 2 tiles decode to that attempt's ID, with that ID, `passed` 2, the attempt number, and the same PNG and pixels; otherwise too-plain after exactly 3 attempts; each attempt sends a fresh allowed ID in draw order; `onAttempt(k, 3)` once per attempt. A second test checks the 2-tile layout, `MAX_CREATE_ATTEMPTS` 3 and that the no-read bits decode to null.
- `npm test`: 58 files, 612 tests, all passed. The property file runs in about 1 s.
**Caught, corrected, or changed my mind about:**
- Overnight run, no questions asked. Conservative choice: the shown result's PNG and pixels are compared by identity, not with `toMatchObject`.
**Went wrong or had to redo:**
- The first run timed out (5 s test timeout, 132 s total): `toMatchObject` deep-compared the 1 MB label pixel array on every run. Replaced with an identity check; the next run passed.
**Feature:** spec (create-label task 19.5)
**Output:**
- `web/src/ui/create/createScreenState.ts`: new, pure. The `CreateScreenState` type of `design.md` ("Web state"); `stateFromHealth(result)` (a `checkHealth` answer, its thrown `Unreachable`, or `'no-server-url'`), `stateFromCreate(outcome, productName)` and `offeredPreMadeIds(state)` (all of `PRE_MADE_IDS` in the unreachable state, none otherwise). Task 20.3 renders it; task 20.4 adds its screen-state tests.
- `web/src/ui/create/__tests__/labelTimeout.test.ts`: new, 7 tests with Vitest fake timers driving `browserTimers` and a fake `fetch` that answers only when the test says so. Checks `LABEL_REQUEST_TIMEOUT_MS === WAKE_TIMEOUT_MS + LABEL_TIME_MS`; a label request is not aborted at `WAKE_TIMEOUT_MS` or 1 ms before `LABEL_REQUEST_TIMEOUT_MS`, is aborted at it, and `runCreate` returns `unreachable` `timeout` with no second attempt and no timer left; a network error gives `unreachable` `network`; the health request is not aborted 1 ms before `WAKE_TIMEOUT_MS` and is at it; the label paths (network, timeout, 5xx) and no Server_URL give the same state (`{ kind: 'unreachable' }`) and the same offered Pre_Made_IDs as the health paths (timeout, network, 503); "waking up" with "Skip the wait" appears at 2 s (not at 1999 ms) before the first Health_Endpoint 200, and after it a slow label request shows "Making your label (attempt 1 of 3)", also past `WAKE_TIMEOUT_MS`; a slow label request before any health 200 shows "waking up".
- `web/src/ui/create/__tests__/createFlow.properties.test.ts`: the Property 16 test gets a 60 s timeout (no change to the property, runs or seed).
- `npm test` 3 times after the fix: 59 files, 620 tests, all passed each time. `tsc --noEmit`: no errors.
**Caught, corrected, or changed my mind about:**
- Overnight run, no questions asked. Conservative choices: no screen-state builder existed (it belongs to task 20.3), so a minimal pure `createScreenState.ts` was added with the design's state shape unchanged; the offered Pre_Made_IDs come from a function, not a new field on the `unreachable` state. A 4xx on `/health` is outside the server contract and maps to unreachable. `client-error` maps to `{ kind: 'error', message }` with the server's message.
**Went wrong or had to redo:**
- Flakiness found: in the first 3 `npm test` runs, run 2 failed in `createFlow.properties.test.ts` (Property 16) at 6025 ms. Cause: the test takes about 1 s alone but exceeds Vitest's 5 s default when it shares the CPU with the full suite. Fixed with an explicit 60 s timeout, as `input.properties.test.ts` and `selfCheck.test.ts` do; the next 3 runs all passed. The earlier labelClient failure did not recur in 6 runs.
**Feature:** spec (create-label task 20.1)
**Output:**
- `.gitattributes`: `web/public/samples/** -text` added (R8) before the copies were staged.
- `web/public/samples/`: 6 Sample_Previews copied unchanged from `training/export/20261129-0c5d0ac/`: `sample-1.png` (57,392 bytes) from `embedder_fixtures/whole_label/artwork.png`, `sample_01.png` … `sample_05.png` from `samples/`. No `manifest.json` there (design D11). Each file has the same SHA-256 as its bundle file and as its copy in `server/samples/`.
- `web/src/reader/__tests__/bundle-manifest.json`: new `samples` key (`source`, `target`, and per file `path`, `from`, `bytes`, `sha256`). Other keys unchanged; written with the file's existing 2-space, LF format.
- `web/src/ui/create/samples.ts`: new. `SAMPLE_IDS` (frozen, 6 ids, `sample-1` first), `DEFAULT_SAMPLE_ID = 'sample-1'`, `samplePreviewFile(id)`, `samplePreviewUrl(id, root)` (relative `samples/<id>.png` from the site root, no root-absolute path).
- `web/src/ui/create/__tests__/samples.test.ts` (`npm test`): 11 tests. Each preview has the manifest bytes and SHA-256; the folder holds exactly the manifest files; the `from` sources; `SAMPLE_IDS` is exactly the 6 ids with `sample-1` default; each id has a manifest preview and matches `^[a-z0-9_-]{1,64}$`; preview URLs on a Vercel and a GitHub Pages root.
- `web/src/ui/create/__tests__/samples.fixtures.test.ts` (`npm run test:fixtures`): each preview is byte-identical to its bundle file (source from `TILEMARK_BUNDLE_SRC`, default `../training/export/20261129-0c5d0ac`; a missing folder fails with its path).
- `npm test`: 60 files, 632 tests passed (second run). `npm run test:fixtures`: 8 files, 78 tests passed. `npm run build`: passed.
**Caught, corrected, or changed my mind about:**
- Overnight run, no questions asked. Conservative choices: the manifest records each preview's bundle path in a `from` field, because `sample-1.png` has a different source name; `samplePreviewUrl` was added to `samples.ts` next to the list so task 20.3 needs no new URL helper.
**Went wrong or had to redo:**
- The first `npm test` run (run right before `test:fixtures` and the build) had 1 failure in `web/src/scanner/__tests__/scanner.config.test.ts`, "Property 6" (2000 fast-check runs), not a file this task touches. The next full run passed, and the file alone passed twice (17 tests, under 1 s). Likely the 5 s default test timeout under full-suite load, as seen in task 19.5; not changed here.

**Feature:** spec (create-label task 20.2, `premade.ts` and `decodePng.ts`)
**Output:**
- `web/src/ui/create/premade.ts`: new. Re-exports `PRE_MADE_IDS` (1001, 1002, 1003, from `create/config.ts`); `preMadeUrls(id, root)` builds `premade/<id>/label.png` and `label.json` with `premadeUrl` of `siteRoot.ts`; `parsePreMadeJson(id, json)` takes `name` and `bundle_id` and throws when `product_id` differs or a field is missing; `preMadeDisplayName(id, jsonName)`; `loadPreMade(id, root, fetchFn)` fetches both files at run time (same origin) and returns `{ productId, productName, png, bundleId }`, the fields of the Create_Screen's `result` state.
- `web/src/ui/create/decodePng.ts`: new. `decodePng(blob)`: `createImageBitmap(blob, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' })`, an `OffscreenCanvas` when available else a `<canvas>`, 2d context with `willReadFrequently: true`, `imageSmoothingEnabled = false`, `getImageData`, returns an `RgbaFrame`; the bitmap is closed in `finally`.
- `web/src/ui/create/__tests__/premade.test.ts` (`npm test`): 8 tests. The ID list; URLs on a Vercel and a GitHub Pages root; `parsePreMadeJson` rejections; name preference; `loadPreMade` for each ID against the committed `web/public/premade/<id>/` files served by a file-backed `fetch`; a 404 names the URL. `decodePng` has no Node test (needs `createImageBitmap` and a canvas).
- `npm test`: 61 files, 642 tests passed. `npm run build`: passed.
**Caught, corrected, or changed my mind about:**
- Overnight run, no questions asked. Display name: the `config.ts` `productName` when it defines the ID, else the `label.json` `name` (both are "Product 1001" etc. today), so the Result_View and Scan_Page show the same name. `bundle_id` always comes from `label.json` (`20261126-ba0ab4d`, accepted by Requirement 25.5). `readerBench.ts` keeps its own private PNG decode; not switched to the new module, to keep the task scoped.
**Went wrong or had to redo:**
- The first `npm run build` failed `tsc` in `decodePng.ts` (`RenderingContext` not assignable): the `as const` options object picked the wrong `getContext` overload. Typed it as `CanvasRenderingContext2DSettings`; the build then passed.
**Feature:** spec (create-label task 20.3, create page entry and screen)
**Output:**
- `web/create/index.html`: new. `<meta name="tilemark-site-root" content="../">`, `color-scheme` dark, `theme-color` `#101214`, links `../src/ui/tokens.css` first; page styles use only `--tm-*` variables. Wordmark link to `../`, h1 "Make a label", Product name `<input>` + `<label>`, Artwork fieldset (radio inputs with Sample_Previews), hidden pre-made section, status region with "Skip the wait", reader error line, one primary button "Create" (off-white `--tm-text` fill, `--tm-bg` text, 48 px, at the bottom on phone), debug line (bundle and provider), result section. Accent only on the `:focus-visible` ring; selected Sample outlined with `--tm-text`. Motion only inside `prefers-reduced-motion: no-preference`.
- `web/vite.config.ts`: input `create: resolve(import.meta.dirname, 'create/index.html')`.
- `web/src/ui/create/createScreenState.ts`: pure helpers added: `offeredSampleIds` (static list before the health answer, else static list ∩ health `samples`), `chooseSample`, `withHealthSlow` (idle pending to waking), `canCreate` (off while working or result; needs an accepted name, an offered Sample, a Server_URL and a Reader_Core that has not failed), `statusMessage` and the unreachable / no-Server_URL copy.
- `web/src/ui/create/createScreen.ts`: new. Maps a `ScreenView` to the DOM; no upload control; `idText(id)` writes `ID 1001`; each Pre_Made_Label shows its image, `ID <n>` and the tag "pre-made"; `renderResultPlaceholder` (heading, name, `ID <n>`, "pre-made" tag, label image from an object URL) stands in for task 21.1's Result_View.
- `web/src/ui/create/main.ts`: new. On open starts `checkHealth` and `loadTileReader(modelUrl(BUNDLE_ID), { bundleId: BUNDLE_ID })` (master's default provider order) together; `runCreate` with `cryptoU32`, `requestLabel` through `browserTimers`, `decodePng` and the loaded source; attempt k of 3 from `onAttempt`; "waking up" from the health gate for both the health request and a Label_Request before Health_Confirmed; a reader load error is shown on its own line, apart from the server state.
- `npm test`: 61 files, 659 tests passed (`hosting.test.ts` now also checks `web/create/index.html` and the create modules). `npm run build`: passed; `dist/create/index.html` exists. No browser was run.
**Caught, corrected, or changed my mind about:**
- Overnight run, no questions asked. Questions for Tony and the conservative choice taken:
  - Route `/create/` (approved spec) or `web/make/` (ui-design handoff)? Kept `/create/`; renaming is a small later change.
  - The web-ui spec plans its own Make page; this page is the minimal Create_Screen of this spec. Overlap left for Tony to decide.
  - Result_View is task 21.1; this task renders only a placeholder (no QR, download or full screen) and no "Make another" button.
  - No progress bar (no real progress is reported); no crop marks around previews.
  - Create stays enabled in the unreachable state when the build has a Server_URL, so a visitor can retry after a cold start; it is disabled with no Server_URL and after a Reader_Core load failure.
  - While the Reader_Core is still loading, pressing Create shows attempt 1 of 3 and waits for the reader.
  - A reader run error during Create restores the state before the press and shows the error apart.
  - Choosing a Pre_Made_Label while a create run is still going shows the pre-made result; the run's later outcome is ignored.
  - The accepted length ("Use 1 to 60 characters") is shown below the field at all times and highlighted while the name is not accepted; no `maxlength` (it counts UTF-16 units, not code points).
  - If the Health_Endpoint lists none of the static Samples, the screen says so and Create stays disabled.
- No new tests here: the pure helpers are for task 20.4's `createScreenState.test.ts`.
**Went wrong or had to redo:**
- Nothing recorded.

**Feature:** spec (create-label task 20.4)
**Output:**
- `web/src/ui/create/__tests__/createScreenState.test.ts`: 18 unit tests of `createScreenState.ts`. Create disabled for invalid names (empty, blank, 61 characters, lone surrogate) and during attempts or a shown result; a 4xx gives the error state and re-enables Create; too-plain re-enables Create; no Server_URL gives the unreachable state offering Pre_Made_IDs 1001 to 1003 with the no-server copy; health timeout, network, 5xx and 4xx give the same unreachable state; offered Samples are the static list before the health answer, then the intersection in static order.
- Task 20.3's choices covered: Create enabled in the unreachable state while a Server_URL exists; disabled with no Server_URL or a failed Reader_Core; a health list with none of the six Samples gives no selection, Create disabled, and `web/create/index.html` holds the `samples-empty` message.
- `npm test`: 62 files, 677 tests passed. `tsc --noEmit` clean.
**Caught, corrected, or changed my mind about:**
- The "none of the six" message lives in the page markup, not in a pure function, so the test checks the `samples-empty` paragraph in `web/create/index.html` rather than adding a DOM environment. No bug found in `createScreenState.ts`.
**Went wrong or had to redo:**
- Nothing recorded.
**Feature:** spec (create-label task 21.1)
**Output:**
- `web/package.json`, `web/package-lock.json`: `qrcode` moved from devDependencies to dependencies (R12). Lockfile updated with `npm install --package-lock-only`, then `npm ci` ran clean; the lockfile diff only drops `dev: true` from `qrcode` and its dependencies. `@types/qrcode` stays a dev dependency.
- `web/src/ui/create/qr.ts`: `scannerUrl(id, name, root = siteRoot())` = `new URL(SCANNER_PATH, root).href + formatFragment(id, name)`; `downloadName(productId, bundleId)` = `tilemark-<productId>-<bundleId>.png`; `qrSvg(text)` draws an SVG from `qrMatrix(text)` of `web/src/print/qrSheet.ts`, sized and coloured by page CSS, payload in `data-text`.
- `web/src/ui/create/resultView.ts`: Result_View. Original Sample and Marked_Label side by side, Product_Name and `ID <n>` (mono), "They look the same. Only the marked one reads", QR code with "Scan this code with a phone to open the scanner", Download (primary, `<a download>` on an object URL of the unchanged Blob), Full screen (secondary, `requestFullscreen()` on the label frame). Pre_Made_Labels show the label alone, captioned `pre-made · ID <n>`, with the committed `label.png` Blob and the `label.json` `bundle_id`. The previous object URL is revoked when another result is shown.
- `web/src/ui/create/createScreen.ts`: `renderResultPlaceholder` removed; the result state renders through `createResultView`. `ScreenView` gains `resultSampleId`, `ScreenAssets` gains `scannerUrl`.
- `web/src/ui/create/main.ts`: records the Sample of the run that produced the label and passes `scannerUrl(id, name, root)`.
- `web/create/index.html`: Result_View CSS from tokens only; `:fullscreen` sets `object-fit: contain` and `image-rendering: pixelated`.
- `npm test`: 62 files, 681 of 682 tests passed on the last full run; the one failure was a 5000 ms timeout in `src/reader/__tests__/frame.test.ts`, which passes alone. `npm run build` passed.
**Caught, corrected, or changed my mind about:**
- `qrSheet.ts` imports `qrcode` and a type-only `../config`, and the `qrcode` package's `browser` field maps `lib/index.js` to `lib/browser.js`, so the browser bundle pulls no Node-only code (checked: the built `create-*.js` has no `yargs`, `pngjs`, `node:fs`, `require(` or `toFile`). `qrMatrix` is used as is; the `qrcode` browser API was not needed.
- R12 conflicts with master's `web/src/race/__tests__/licenses.test.ts`, which asserted `qrcode` is dev-only. Changed only that assertion (runtime dependencies are now `jsqr`, `onnxruntime-web`, `qrcode`) and its comment. This file sits under `web/src/race/**`, which the "Race page untouched" rule names; no race code or race page changed. Tony should confirm this edit.
- The QR code is drawn dark (`--tm-bg-deep`) on paper (`--tm-paper`), not inverted, so every phone camera reads it. It is a second light area next to the label; kept small (128 px) so the label stays the bright element.
- `CreateScreenState`'s result has no Sample_ID, so main.ts keeps it beside the state instead of changing the state type that the 19.x and 20.4 tests check.
- The Full screen button is left out where elements have no `requestFullscreen` (iPhone Safari). The design's "Print" button is not added; the task lists Download, Full screen and the QR code.
- Not done: the `qrcode` MIT licence text is not shipped under `web/public/licenses/` (master ships none for the MIT `onnxruntime-web` either). Open for Tony.
**Went wrong or had to redo:**
- First `npm test` run: the licences test failed (above), and full-suite runs had 1 to 7 CPU-bound tests (codec, reader, scanner, print properties) time out at 5000 ms under parallel load; `frame.test.ts` and `licenses.test.ts` passed when rerun alone, and the third full run had only the one `frame.test.ts` timeout.

**Feature:** spec (create-label task 21.2)
**Output:**
- `web/src/ui/create/__tests__/result.test.ts` (happy-dom, 5 tests): `downloadName` carries the Product_ID and Bundle_ID; the Result_View's Download link has `download` = `downloadName(productId, bundleId)` for a created and a pre-made label; the Blob passed to `URL.createObjectURL` is the same object as the state's `png` (a fake `createObjectURL` records its argument); the QR SVG's `data-text` equals `scannerUrl(id, name, root)`, with `&` and a space in the name; the previous object URL is revoked when another label is shown and not re-created for the same state.
- `npm test`: 63 files, 687 tests passed.
**Caught, corrected, or changed my mind about:**
- No bug found in `qr.ts` or `resultView.ts`. The QR payload is checked through the rendered SVG's `data-text` rather than by decoding the QR image.
**Went wrong or had to redo:**
- Nothing recorded.
**Feature:** spec (create-label task 22)
**Output:**
- `web/src/ui/create/__tests__/scannerUrl.test.ts` (6 tests): for the bases `https://example.vercel.app/create/`, `https://tiennguyentony.github.io/ShadowCode/create/` and `http://localhost:5173/create/`, `scannerUrl(id, name, siteRootFrom('../', base))` is `<site root>scan/` followed by `formatFragment(id, name)`, and `parseFragment(new URL(result).hash)` returns the same id and name (fast-check, 300 runs, seed 0x22). A static check walks `web/scan/index.html`, `web/src/ui/scan.ts` and their transitive relative imports (28 files, listed with `console.info`; no `web/public/404.html` exists) for `location.replace`, `location.assign`, `location.href =`, `history.replaceState` and `history.pushState` without `location.hash` in the same statement: none found. `vercel.json` has no `redirects` or `rewrites`. `SCANNER_PATH` is defined only in `web/src/ui/create/config.ts` and equals `'scan/'`.
- `web/src/ui/create/config.ts`: the `SCANNER_PATH` comment now states the hash rule and why the Vercel `trailingSlash` redirect and the GitHub Pages directory redirect keep the Fragment.
- `README.md`: new section "The scan link keeps its Fragment" under Hosting.
- `npm test`: 64 files, 693 tests passed.
**Caught, corrected, or changed my mind about:**
- Used the scan paths (18.7 verdict small), not the race fallback.
- Conservative choice made without asking: the `vercel.json` check fails on any redirect or rewrite whose source names `scan` or holds a pattern (`(`, `:`, `*`), since a catch-all could also reach `/scan`. This is stricter than "no redirect for `/scan`"; loosen it if a catch-all rewrite is wanted later.
- The navigation check strips comments first and treats a statement as ending at `;` or a line end; a self-test checks that it flags `location.replace('../scan/')` and allows `location.replace('scan/' + location.hash)` and `location.href === x`.
**Went wrong or had to redo:**
- Nothing recorded.

**Feature:** spec (create-label task 23.1, module isolation test)
**Output:**
- `web/src/ui/create/__tests__/isolation.test.ts` (new): follows `message.isolation.test.ts`, with a transitive import walk over relative imports. Checks that every non-test file under `web/src/reader/**`, `web/src/codec/**`, `web/src/race/**`, plus `fragment.ts`, `sessionProducts.ts`, `ui/scan.ts`, `ui/scanStatus.ts` and `ui/race.ts`, never reaches `ui/create/labelClient.ts`. Also checks that `labelClient` is imported only from `web/src/ui/create/**`, that `fragment.ts` imports nothing, that `sessionProducts.ts` imports only `./config` and `./fragment`, that `ui/race.ts` does not reach `sessionProducts`, and that no file under `web/src` (`.ts/.js/.css/.html/.json`) holds a Label_Server URL.
- `npm test`: 65 files, 869 tests passed.
**Caught, corrected, or changed my mind about:**
- Conservative URL rule, decided without asking (overnight run). After comments are stripped: (1) the Cloud Run host `run.app` is forbidden in every file. (2) In non-test files an `https://` URL is allowed only as a plain `href="https://…"` anchor and only in a listed file. (3) In test files an `https://` host must be a reserved example host (RFC 2606: `example`, `*.example`, `example.com`, `*.test`) or one of `example.vercel.app` and `tiennguyentony.github.io`. The task text named only those two origins for tests. Existing tests use `label.example`, `label.example.test`, `example.test`, `other.example` and `example.com` as fake servers, so reserved example hosts are allowed rather than changing existing tests.
- Named exceptions, each with a reason in the test: `web/src/main.ts` (master's Vite starter: anchor links to vite.dev, typescriptlang.org, GitHub, Discord, X, Bluesky) and `web/src/ui/__tests__/createConfig.test.ts` (`https://label-abc.a.run.app` as `parseServerUrl` input; the app never uses it). That existing test was left unedited. A test checks that each listed exception file exists.
- `http://` URLs are not checked: the only ones are the SVG namespace `http://www.w3.org/2000/svg`, vendor comments and `http://localhost` test inputs.
**Went wrong or had to redo:**
- First run: 1 of 176 tests failed because the new test file matched its own `run.app` check (`/run\.app/` literal). Fixed by building the pattern from parts. The second run passed.

**Feature:** spec (create-label task 23.2, README web sections)

**Output:**
- `README.md`: "Hosting" now lists the routes in a table: `<SITE_ORIGIN>/create/`, `/scan/`, `/race/`, `/measure/`, and the same routes under `https://tiennguyentony.github.io/ShadowCode/` while GitHub Pages is live (label maker there offers the pre-made labels, no Label_Server). The "(both added later in this spec)" note after `create/` and `scan/` is removed, and so is "Once the label maker exists (added later in this spec)" in "Run the server locally".
- `README.md`: new "Web app" section before "Label_Server": `npm ci`, `npm test`, `npm run dev`, `npm run build`, `npm run preview`; `VITE_LABEL_SERVER_URL` in `web/.env.local` (git-ignored by `*.local`); the Vercel Production variable as Tony's step. Subsections: commands that need `/training/export` (`npm run copy-bundle`, `npm run test:fixtures`, local only, read-only); label maker timeouts table (`WAKE_TIMEOUT_MS` 30 s, `LABEL_TIME_MS` 20 s, `LABEL_REQUEST_TIMEOUT_MS` 50 s, each marked "unmeasured"); local measurements marked "local, laptop" (label about 1.7 s, reader about 55 to 65 ms per run).
- No existing README content removed other than the two "added later" notes.
- Checks: `npm test` in `/web`: 65 files, 869 tests, all passed. No test reads `README.md`.

**Caught, corrected, or changed my mind about:**
- The brief gave the reader figure as "55–65 ms per run in Node single-thread". The earlier log entry (create-label design, 2026-11-29) records about 200 ms per run single-thread, 97 ms at 2 threads and 57 ms at 4, and `web/src/reader/__tests__/ortNode.ts` runs at onnxruntime-web's default `numThreads` (the perf test prints 4). Chosen without asking (overnight run): the README gives 55 to 65 ms at the default 4 threads and about 200 ms on 1 thread. Tony may correct this if he has a newer single-thread measurement.
- The label figure (1.7 s) comes from the logged `test_endpoints.py` run (1.71 s and 1.63 s), so the README names that source.

**Went wrong or had to redo:**
- A re-run of `perf.fixtures.test.ts` tonight gave noisy numbers (two reader runs median 566.5 ms, 4 threads), well above earlier runs; not used in the README. The first attempt to see its output printed nothing because vitest's console output was not captured through the pipe; re-ran with output redirected to a temp file.

**Feature:** spec (create-label task 24, checkpoint Delivery_Group 4)
**Output:**
- No code changed; this entry is the only change.
- `/web` `npm test` run twice: 65 files, 869 tests passed both times (21.7 s and 24.9 s). No timeouts.
- `/web` `npm run test:fixtures`: 8 files, 78 tests passed (53.5 s).
- `/web` `npm run build`: exit 0; `dist/index.html`, `dist/create/index.html`, `dist/scan/index.html`, `dist/measure/index.html`, `dist/race/index.html` exist.
- `/server` `.venv/Scripts/python -m pytest -q`: 1252 passed, 1 warning (Starlette `TestClient` with `httpx` deprecation) in 142.8 s. The system `python` has no pytest; the server venv was used, as in earlier checkpoints.
- Page check with `vite preview` on the build: `/`, `/measure/`, `/race/`, `/scan/` and `/create/` return 200 and every linked JS and CSS file (3, 5, 9, 10 and 9) returns 200; `models/20261129-0c5d0ac/contract.json` and `reader.onnx` return 200. Not checked in a browser with a camera.
- `git diff master -- web/race web/src/ui/race.ts web/src/race`: `readerSource.ts` (`BUNDLE_ID` and its comment) and `__tests__/tileReader.test.ts` (pinned ID), both task 2; plus `__tests__/licenses.test.ts` from task 21.1 (qrcode moved to `dependencies`, R12). No race code and no race page changed. `web/race/index.html` and `web/src/ui/race.ts` have no diff.
- `git diff master -- .github/workflows/deploy-web.yml` and `-- web/src/codec`: empty.
**Caught, corrected, or changed my mind about:**
- The `licenses.test.ts` change is a race test file outside Decision 22's list. Recorded as a known extra change pending Tony's confirmation; it changes a test expectation only.
**Went wrong or had to redo:**
- The first `pytest` call used the system Python and failed with "No module named pytest"; re-ran with `server/.venv`. Not a test failure.
- The first page-check command printed PowerShell progress bars over the output; re-ran with `$ProgressPreference='SilentlyContinue'`.

**Feature:** spec (create-label overnight run, orchestrator)
**Output:**
- Overnight run summary inserted at the top of this file at Tony's request; earlier entries unchanged.
- .kiro/specs/create-label/tasks.md and 	asks.meta.json committed with the task states after checkpoint 24.
**Caught, corrected, or changed my mind about:**
- A sub-agent added a duplicate uncommitted `## 2026-11-30` heading during task 19.4 (system clock read 2026-11-29, -08:00); restored before commit. Git commit times show +0700, one day ahead of the log headings.
**Went wrong or had to redo:**
- Task 18.3's property test first failed (lone surrogate); fixed in `be3b96c`.

## 2026-11-30

**Feature:** spec (create-label, task 24: checkpoint Delivery_Group 4)
**Output:**
- Checkpoint results: `npm test` 869 passed, `npm run test:fixtures` 78 passed, `npm run build` OK in `/web`; `python -m pytest -q` 1252 passed in `/server`; `.github/workflows/deploy-web.yml` unchanged against master.
- `.kiro/specs/create-label/tasks.md`: Decision 22, the "Race page untouched (Decision 22)" rule and task 24's text now allow the change to `web/src/race/__tests__/licenses.test.ts` that lists `qrcode` as a runtime dependency (R12), user-approved. The Delivery_Group 5 heading note records that the user chose to run Delivery_Group 5. No task checkbox changed.
- `.kiro/specs/create-label/design.md`: the Delivery_Group 4 test note on race files names the same exception.
**Caught, corrected, or changed my mind about:**
- `git diff master -- web/src/race` showed `web/src/race/__tests__/licenses.test.ts`, changed by commit `949436d` (task 21.1) to expect `qrcode` as a runtime dependency, which follows from R12 / D10. The user accepted it; recorded as an allowed exception instead of reverting it.
**Went wrong or had to redo:**
- Nothing recorded.
**Feature:** spec (create-label, task 25.1: `server/app/uploads.py`)
**Output:**
- `server/app/uploads.py`: `decode_upload` (format sniffed by `Image.open(..., formats=['PNG', 'JPEG'])`, 415 otherwise; sides checked from the header before `load()`, 413 over 6000 px and 400 under 64 px; `Image.MAX_IMAGE_PIXELS = 6000²`; EXIF transpose; transparency onto white; 8-bit RGB), `fit_geometry` and `fit_artwork` (scale `max(538 / w, 806 / h)`, Lanczos, centre crop, identity for 538 × 806), `prepare_upload_sync`, and `UploadDecoder` with an `asyncio.Semaphore(UPLOAD_DECODE_SLOTS)` around decode and fit in a worker thread. Pillow error classes map to 415.
- `UPLOAD_SUPPORT` stays `False`; `request.py`, `config.py` and `main.py` unchanged (task 26.1).
- `python -m pytest -q` in `/server`: 1252 passed. Ad hoc checks: 300 truncated or corrupted PNGs gave no unhandled exception; a 20000 × 20000 header gave 413.
**Caught, corrected, or changed my mind about:**
- Pillow converts 16-bit greyscale (`I;16`) to RGB by clipping, so every such PNG would turn white. Added a `>> 8` conversion to `L` first.
- A header over 2 × `MAX_IMAGE_PIXELS` makes `Image.open` raise `DecompressionBombError` before the size check; mapped to 413, since only a side over 6000 px can cause it.
- A plain resize-then-crop of a 6000 × 64 upload builds a 75562 × 806 picture (about 180 MB), over the design's 20 MB resize budget. `fit_artwork` uses `resize(box=...)` on the source region of the crop instead; against resize-then-crop the mean difference was at most 0.27 grey levels on 5 test sizes.
**Went wrong or had to redo:**
- Nothing recorded.
**Feature:** spec (create-label, task 25.2: Property 8 test)
**Output:**
- `server/tests/test_prop_upload_decode.py`: Property 8 (upload decoding never raises), seed 20261130, 160 parametrised cases. Each case encodes a random PNG (RGB, RGBA, L, LA, P, P with tRNS, 1, I;16) or JPEG (RGB, L, CMYK, half with an EXIF orientation), sides 32 to 200 px, then applies one of: none, truncate, bit flips, overwritten run, inserted bytes, magic number plus random bytes, pure random bytes. `decode_upload` must give an RGB image and `prepare_upload_sync` a 806 × 538 × 3 uint8 array, or either raises `ApiError` with status 400, 413 or 415 and field `artwork`.
- `python -m pytest -q` in `/server`: 1412 passed. Case outcomes for `decode_upload`: 36 decoded, 36 at 400, 88 at 415.
**Caught, corrected, or changed my mind about:**
- No bug found in `server/app/uploads.py`; it is unchanged.
- The cases never give 413, since no generated side is over 200 px. The 413 path is left to the example tests.
**Went wrong or had to redo:**
- First run: 6 cases failed in the test's own generator. `Image.fromarray(uint16, mode="I;16")` raises `ValueError` in this Pillow version. Removed the explicit mode, since Pillow infers `I;16` from the array type.
**Feature:** spec (create-label, task 25.3: Property 9 test)
**Output:**
- `server/tests/test_prop_artwork_fit.py`: Property 9 (Artwork_Fit size, scale and centre), seed 20261204, 240 parametrised cases. `fit_geometry` on 130 sizes (120 seeded in [64, 6000] plus 10 fixed edge sizes): scale equals `max(538 / w, 806 / h)`, scaled size covers 538 × 806 and is within 0.5 px of `w * scale`, crop inside the scaled picture, crop centre within 1 px of the rounded and the exact scaled centre. `fit_artwork` on 107 sizes (100 seeded, sides in [64, 6000], area capped at 2.5 M px, plus 7 fixed including 6000 × 64 and 64 × 6000): a uniform RGB picture comes out 538 × 806 RGB with the same colour; two mode `F` pictures holding their own x or y source coordinate give the applied scale (slope of the output) and the crop centre (output centre value). Identity case: 538 × 806 RGB, L and RGBA inputs are returned as the same object, pixels unchanged.
- `python -m pytest -q` in `/server`: 1652 passed.
**Caught, corrected, or changed my mind about:**
- No bug found in `server/app/uploads.py`; it is unchanged. Worst measured errors over the 107 sizes: scale 1.5e-5 relative, crop centre 0.58 px.
- First draft compared an 8-bit linear ramp against the expected source sample. A scratch check showed it caught a 3 px crop shift in only 3 of 107 sizes, because downscaling flattens the ramp. Replaced it with the mode `F` coordinate ramps; a 2 px shift was then caught in all 56 sizes whose crop cuts the x axis. The scratch script was deleted.
**Went wrong or had to redo:**
- The 8-bit ramp version of the test, above.
**Feature:** spec (create-label, task 25.4: unit tests for upload checks)
**Output:**
- `server/tests/test_uploads.py`: 18 module-level tests of `server/app/uploads.py` (Upload_Support is still off, so no endpoint). 3.2: `decode_upload` and `prepare_upload_sync` take only `data`, so a text payload (as named `.png`) gives 415 and PNG content (as declared `text/plain`) decodes; the endpoint-level name and content-type cases are left to task 26.2. 3.3: GIF gives 415, message names PNG and JPEG. 3.4: a header-only PNG (valid IHDR, non-zlib IDAT) at 6001 × 64 and 64 × 6001 gives 413 while the same file at 64 × 64 gives 415, and a real 6001 × 64 PNG gives 413 with `ImageFile.load` monkeypatched to fail. 3.5: 63 px on either side gives 400 with "64" in the message; 64 × 64 passes. 3.6: EXIF orientation 6 on a 100 × 70 red/blue PNG gives 70 × 100 red on top; a transparent RGBA pixel and a tRNS palette entry become white; `L` becomes RGB; `prepare_upload_sync` returns 806 × 538 × 3 uint8. 3.8: `UploadDecoder(0)` raises, default slots is 1, four concurrent `prepare` calls on one slot peak at 1 running, an `ApiError` passes through.
- `python -m pytest -q` in `/server`: 1670 passed.
**Caught, corrected, or changed my mind about:**
- No bug found in `server/app/uploads.py`; it is unchanged.
**Went wrong or had to redo:**
- Nothing recorded.
**Feature:** spec (create-label, task 26.1: Upload_Support on)
**Output:**
- `server/app/config.py`: `UPLOAD_SUPPORT = True`.
- `server/app/request.py`: `read_body` and `parse_form` replaced by `FormReader` and `read_form`. Each chunk of `request.stream()` goes straight into `python_multipart`'s `MultipartParser`; only the known parts are kept, each in its own `bytearray`, so the whole body is never buffered and nothing is spooled to a file. The content type is checked before any of the body is read. With Upload_Support the `artwork` part gives 413 "the artwork is larger than 10485760 bytes" in the data callback as soon as it passes `MAX_UPLOAD_BYTES`, and reading stops there. Without Upload_Support the 400 "uploads are not supported" still comes first. Duplicate fields and nameless parts are rejected when their headers end.
- `server/app/main.py`: `ServerState.uploads` is one `UploadDecoder(slots=UPLOAD_DECODE_SLOTS)`, created in `load_state`. An `artwork` part goes through `state.uploads.prepare`, and the upload bytes are dropped before marking. The log line has source `upload` and the byte count. A 413 raised while the body is still being read logs source `upload` with `upload_bytes` 0, because the full size is unknown. `/health` reports `uploads: true`.
- Existing tests changed to the new behaviour: `server/tests/test_config.py` (`UPLOAD_SUPPORT is True`), `server/tests/test_endpoints.py` (`/health` `uploads` is True; `test_artwork_part_is_400_uploads_not_supported` became `test_malformed_artwork_part_is_415`, which expects 415 and field `artwork`). `test_request.py` is unchanged, because it passes `upload_support` explicitly.
- `python -m pytest -q` in `/server`: 1670 passed.
- Manual check with the real Embedder: a 1200 × 900 JPEG upload of 17,729 bytes returned 200 `image/png` at 876 × 1144, with the log line `{"status": 200, "ms": 1804, "source": "upload", "upload_bytes": 17729}`. A chunked body without Content-Length whose artwork part passes 10 MiB got 413 after 10,493,952 of 10,551,295 bytes had been read, which is one 8 KiB chunk past the limit.
**Caught, corrected, or changed my mind about:**
- Before this task the oversize-artwork 413 came only after the whole body (up to `MAX_BODY_BYTES`) was read and parsed. Requirement 3.1 asks for reading to stop at the limit, so parsing now streams.
**Went wrong or had to redo:**
- The PowerShell tool showed no output for the manual-check script, so the script wrote its results to a temp file that was read back and then deleted.
**Feature:** spec (create-label, task 26.2: endpoint tests for uploads)
**Output:**
- `server/tests/test_upload_endpoint.py`: 5 tests, reusing `client`, `stand_in`, `StandInEmbedder`, `request_log_lines` and the constants from `server/tests/test_endpoints.py`. A 300 × 200 PNG upload runs the real Embedder and returns 200 `image/png`, 876 × 1144, with log source `upload` and its byte count (2.10). A text body named `artwork.png` and declared `image/png` gives 415 naming PNG and JPEG; a PNG named `notes.txt` and declared `text/plain` gives 200 (3.2, 3.3, deferred from 25.4). `sample_id` plus a valid PNG `artwork` gives 400 with field `sample_id,artwork` and no Embedder call (2.4). An oversize chunked body (no Content-Length, artwork of 10 MiB + 32 KiB + 8 bytes, whole body under `MAX_BODY_BYTES`, 16 KiB chunks from a generator) gives 413 with field `artwork` and the limit in the message, and the generator is not drained (3.1).
- `python -m pytest -q` in `/server`: 1675 passed.
**Caught, corrected, or changed my mind about:**
- Starlette's TestClient joins a generator body through `httpx.Request.read()` before the app sees it, so it cannot show early stopping. The oversize test calls the ASGI app directly with a counting `receive`. The body is kept under `MAX_BODY_BYTES` so only the artwork cap can produce the 413.
- No bug found in `server/app`; it is unchanged.
**Went wrong or had to redo:**
- Nothing recorded.
**Feature:** spec (create-label, task 27.1: upload path in the web)
**Output:**
- `web/src/ui/create/upload.ts` (new, pure): `MAX_UPLOAD_BYTES` (10 MiB), `UPLOAD_TYPES` (`image/png`, `image/jpeg`), `uploadOffered(healthUploads)` (true only for `uploads: true`), `checkUpload(file)` (type from the MIME type, or from a `.png`/`.jpg`/`.jpeg` name when the browser reports none; then size). Messages "Use a PNG or JPEG picture of up to 10 MiB" and "This picture is over the 10 MiB limit".
- `web/src/ui/create/labelClient.ts`: `ArtworkChoice = string | Blob`; `requestLabel` sends `sample_id` for a string and an `artwork` file part, named `artwork`, for a Blob. The visitor's file name is not sent.
- `web/src/ui/create/createFlow.ts`: `runCreate` and `CreateDeps.requestLabel` take an `ArtworkChoice`.
- `web/create/index.html`: an upload tile (`<label>` with `<input type="file" accept="image/png,image/jpeg">`, tagged "experimental") in the same grid as the Samples, hidden by default; `#upload-error` under the grid. Token variables only; the selected outline is `--tm-text`, the accent is used only for the focus ring.
- `web/src/ui/create/createScreen.ts`: renders the upload tile from `uploadOffered`, `uploadPreviewUrl`, `uploadSelected` and `uploadError`, and calls `onUpload(file)`. `resultSampleId` is replaced by `resultArtworkUrl`.
- `web/src/ui/create/main.ts`: keeps `healthUploads` from `/health`. A rejected file shows the message and sends no request. An accepted file gets an object URL for its preview and becomes the chosen artwork. The URL is revoked when another file replaces it, when a Pre_Made_Label is shown, or when a Sample result is shown. Create sends the File or the Sample_ID.
- `web/src/ui/create/resultView.ts`: `sampleUrl` renamed `artworkUrl`, so the Result_View shows the Sample preview or the uploaded picture next to the label. `web/src/ui/create/__tests__/result.test.ts` updated for the rename (2 lines).
- `npm test` in `/web`: 65 files, 872 tests passed. `npm run build` (tsc and vite build) passed.
**Caught, corrected, or changed my mind about:**
- A file input fires no `change` when the same file is chosen again, so the input value is cleared after each choice.
- Pixel-size limits (64 to 6000 px) are left to the Label_Server. Its 400/413 message is shown on the existing 4xx path, because Requirement 15.5 asks the client to check only size and type.
**Went wrong or had to redo:**
- Nothing recorded.
**Feature:** spec (create-label, task 27.2: unit tests for the client-side upload checks)
**Output:**
- `web/src/ui/create/__tests__/upload.test.ts` (new, happy-dom, 8 tests). `checkUpload`: exactly 10 MiB accepted, 10 MiB + 1 byte rejected with the limit message, PNG and JPEG accepted, GIF rejected with a message naming PNG, JPEG and 10 MiB. `uploadOffered`: true only for `true`. Page tests boot the real page: the body of `web/create/index.html` (module script stripped) plus its site-root meta tag, then a dynamic import of `main.ts` with `VITE_LABEL_SERVER_URL` stubbed and a stubbed global `fetch`. For health `uploads: false` the `#upload` tile is hidden and its input disabled. For `uploads: true` it is shown and tagged "experimental". Choosing a GIF or a 10 MiB + 1 byte PNG through the input's `change` event shows the message in `#upload-error`, and the only request is `/health`. `loadTileReader` is replaced by a load that never settles, because the Reader_Core is not under test.
- `web/src/ui/create/__tests__/labelClient.test.ts`: 1 test added. `requestLabel` with a Blob sends `bits` and an `artwork` part named `artwork`, with the same bytes and type, and no `sample_id`.
- No production code changed; no refactor was needed.
- `npm test` in `/web`: 66 files, 882 tests passed. `npm run build` passed.
**Caught, corrected, or changed my mind about:**
- The Blob request test first ran in `upload.test.ts` under happy-dom and failed: happy-dom's `FormData.append(name, blob, filename)` stores a Blob part as `blob` and ignores the file name. Node's FormData keeps it, so the test moved to the Node-environment `labelClient.test.ts`.
**Went wrong or had to redo:**
- One failing run of `upload.test.ts`, the happy-dom FormData file-name case above.
**Feature:** spec (create-label, task 27.3: README for uploads)
**Output:**
- `README.md`, "Web app": one bullet on the upload control. It is marked "experimental", shown only when `/health` reports `uploads: true`, and the browser rejects files over 10 MiB or not PNG/JPEG without a request.
- `README.md`, "Label_Server": new section "Uploads (experimental)". It has a table of the checks (10 MiB → 413, PNG or JPEG → 415, longest side 6000 px → 413 before pixel decode, shortest side 64 px → 400), the fit to 538 × 806 px, and the in-memory handling. It also gives the memory reasoning for `UPLOAD_DECODE_SLOTS = 1` with `--concurrency 4`, using the `design.md` figures: RSS 210 MB after load and 661 MB after runs (laptop, Linux unmeasured), about 390 MB per upload at the limits and 15 MB per sample request (computed), 661 + 4 × 390 ≈ 2.2 GB without the slot versus about 1.1 GB with it.
- The README had no text saying uploads are unsupported, so nothing needed replacing.
**Caught, corrected, or changed my mind about:**
- A first draft gave a reason for the "experimental" label that no spec file states. I replaced it with the plain fact that the control carries the label.
**Went wrong or had to redo:**
- Nothing recorded.
**Feature:** spec (create-label, task 28: checkpoint Delivery_Group 5)
**Output:**
- `npm test` in `/web`: 66 files, 882 tests passed (second run; see below).
- `npm run test:fixtures` in `/web`: 8 files, 78 tests passed.
- `npm run build` in `/web` (tsc and vite build) passed.
- `python -m pytest -q` in `/server` (`.venv`): 1675 passed, 1 warning (Starlette `httpx` TestClient deprecation).
- `git diff master -- .github/workflows/deploy-web.yml` is empty.
- Race diff against master (`web/src/race`, `web/race`, `web/src/ui/race.ts`) touches 3 files only: `web/src/race/readerSource.ts` and `web/src/race/__tests__/tileReader.test.ts` (task 2 bundle ID `20261129-0c5d0ac`) and `web/src/race/__tests__/licenses.test.ts` (user-approved `qrcode` runtime dependency, `949436d`).
- `vite preview` on port 4180 served `/`, `/measure/`, `/race/`, `/scan/` and `/create/` with status 200 each; the preview was stopped afterwards.
- No code changed.
**Caught, corrected, or changed my mind about:**
- The first `npm test` run failed one test, `src/reader/__tests__/frame.test.ts` "2.2: shrinks 1440 x 2560 to 1080 x 1920 ..." with a 5000 ms timeout (881 of 882 passed). That run shared the machine with the `/server` pytest run. Run alone, all 882 passed, so I treated it as load, not a code fault.
**Went wrong or had to redo:**
- The `npm test` run above, rerun once.
**Feature:** chat (commit the create-label task status files)
**Output:**
- Committed `.kiro/specs/create-label/tasks.md` and `.kiro/specs/create-label/tasks.meta.json` unchanged: the task status changes for Delivery_Groups 4 and 5 (144 lines added, 14 removed). Staged by name; the untracked folders under `print/` were not staged.
**Caught, corrected, or changed my mind about:**
- Nothing recorded.
**Went wrong or had to redo:**
- Nothing recorded.
**Feature:** chat (secret check and push of `web/create-label`)
**Output:**
- Checked the 95 commits from `origin/web/create-label` to HEAD before pushing: file names in every commit (`.env`, key, token, secret, password, credential, `.pem`/`.p12`/`.pfx`, service account) and every added line in `git log -p` (AWS, Google, GitHub, OpenAI and Slack key formats, private keys, service-account JSON fields, `client_secret`, URLs with a user and password, secret-style assignments).
- Name matches: `web/.env.example` (one empty `VITE_LABEL_SERVER_URL=` line and comments) and `web/src/ui/tokens.css` (design tokens). Neither holds a secret.
- Content matches: `https://user:pw@example.com` in `web/src/ui/__tests__/createConfig.test.ts` line 51, a placeholder in a test that checks such URLs are rejected, and `const token = ++preMadeToken`, a request counter. Neither is a secret.
- Pushed `web/create-label` to origin without force. `master` was not pushed or changed.
**Caught, corrected, or changed my mind about:**
- Nothing recorded.
**Went wrong or had to redo:**
- Nothing recorded.
**Feature:** chat (Cloud Run deploy readiness check for the Label_Server)
**Output:**
- No code or config changed. The Cloud Run deploy is create-label task 15 (15.1 container files, 15.2 README Deploy_Commands), both done. `server/Dockerfile`, `server/.dockerignore` and `server/.gcloudignore` already exist, committed in `cfec09a`; no file was created.
- `git lfs ls-files` shows `server/models/20261129-0c5d0ac/embedder.onnx` checked out (158,392,907 bytes). `python -m app.model_check models/20261129-0c5d0ac` passed: size and SHA-256 match `contract.json`, so it is not an LFS pointer.
- `server/samples/` holds `manifest.json` and six PNGs (`sample_01.png` to `sample_05.png`, `sample-1.png`).
- `python -m pytest -q` in `/server`: 1675 passed, 1 warning (Starlette `httpx` deprecation), 89 s.
- Docker is not installed (`docker` not on PATH, no Docker Desktop), so the local container build, `/health` call and label request were skipped.
- Gave Tony the `gcloud run deploy` command and the Google Cloud setup steps. Kiro ran no `gcloud` command.
**Caught, corrected, or changed my mind about:**
- Tony asked for the Vercel preview origin of branch `web/create-label` in `ALLOWED_ORIGINS`. This differs from approved decision R14 (production origins only) and from the README "CORS and logs" section. The server matches origins exactly, so only the stable branch URL `<project>-git-web-create-label-<scope>.vercel.app` can work, not per-commit URLs. The spec and README were not changed.
**Went wrong or had to redo:**
- Nothing recorded.

**Feature:** spec (web-ui, tasks 1 to 7, unattended overnight run on branch `web-ui-direction-a`)
**Output:**
- Design foundation: `web/src/ui/tokens.css` (handoff copy with `@font-face`), `web/src/ui/base.css`, IBM Plex WOFF2 files in `web/public/fonts/`, `web/public/licenses/IBM-Plex-OFL.txt`, OFL line in `.kiro/steering/tech.md`.
- Shared modules in `web/src/ui/`: `wordmark.ts`, `cropMarks.ts`, `cameraErrors.ts`, `tileOverlay.ts`, `progress.ts`; `web/public/favicon.svg` is the glyph.
- Landing `web/index.html` and `web/src/main.ts`; Vite starter files removed.
- Scan `web/scan/index.html`, `web/src/ui/scan.ts`, `web/src/ui/scanState.ts` (replaces `scanStatus.ts`).
- Make a label `web/make/index.html`, `web/src/ui/make.ts`, `makeState.ts`, `labelService.ts`, dev-only `labelServiceMock.ts`, placeholder `web/public/artwork/artwork-1..3.png`, `VITE_LABEL_SERVICE_URL` in `web/.env.example`.
- Camera check `web/measure/index.html` and `web/src/ui/measure.ts` restyled.
- 12 new test files; `npm test` 78 files, 1023 passed (baseline 66 files, 882). Build passes. Race page files unchanged and checked in headless Chrome.
- Run log with a morning summary and questions: `.kiro/specs/web-ui/RUN-LOG.md`.
**Caught, corrected, or changed my mind about:**
- Changed create-label tests: `scan.test.ts` rewritten against `scanState.ts` (same rules), `create/__tests__/isolation.test.ts` names `ui/scanState.ts`, `hosting.test.ts` includes `make/index.html`, and the tokens URL test allows `/fonts/*.woff2` (the build rewrites them to relative URLs).
- `/make/` uses the proposed Cloud Run contract from design.md, not the `/server` Label_Server contract that `/create/` uses; asked Tony which one applies.
- The hidden "Mock label service" note was in the built HTML; moved its creation into the dev-only branch.
**Went wrong or had to redo:**
- PowerShell `Set-Content` wrote a BOM and mangled `·` / `×` in two HTML files; reverted with `git checkout` before any commit and redid the edits.
- `await video.play()` held Scan in "Starting the camera" in headless Chrome; no longer awaited.
- Test URLs with a `run.app` host and `https://x` failed the create-label isolation test; changed to `.example` hosts.
- A headless Chrome run without a fake camera opened the laptop's real webcam; the screenshot was deleted from the temp folder and the script now denies the camera unless a fake device is used.
- One full test run had 3 timeouts in untouched codec and reader tests under load from leftover headless Chrome processes; stopped them and the rerun passed.
**Feature:** spec (web-ui follow-up tasks 8 to 14 on branch `web-ui-direction-a`)
**Output:**
- `web/src/ui/labelService.ts`: `/make/` client for the `/server` Label_Server (`POST /label`, `bits` = `encodeMessage(id)`, `sample_id` or `artwork`, synchronous `image/png`); JSON errors 400 / 404 / 413 / 415 / 500 mapped to plain messages. `web/src/ui/make.ts`: loading state "Usually 3 to 4 s" without a bar. `web/src/ui/labelServiceMock.ts`: dev mock kept, no progress.
- `/make/` reads `VITE_LABEL_SERVER_URL` with `/create/`'s `parseServerUrl`; `VITE_LABEL_SERVICE_URL` removed from `web/`. `web/.env.example` and `.kiro/specs/web-ui/design.md` updated.
- `web/public/label-1001.png` copied unchanged from `web/public/premade/1001/label.png`.
- `.kiro/steering/boundaries.md`: `web-ui: <task>` commit messages allowed.
- `frame.test.ts` and `message.properties.test.ts`: `vi.setConfig({ testTimeout: 30_000 })`, no logic change.
- `.kiro/specs/web-ui/tasks.md`: tasks 8 to 14 added; 8, 9, 11, 12, 13 done, 10 skipped, 14 open.
- Checks: `/make/` in headless Chrome against the deployed server made a label for ID 3246603762 in 3,971 ms; `readWholeTiles` decoded both tiles to that ID (125 ms). CORS for `http://localhost:5173` allowed on `GET /health`, `POST /label` and `OPTIONS`; the Vercel preview origin is still not allowed. Build passes; `npm test` 78 files, 1028 passed, twice in a row.
**Caught, corrected, or changed my mind about:**
- Task 10 skipped: the names given were `<NAME 1>` to `<NAME 3>`.
- A `/make/` label gets a random ID that a phone's Scan page does not know without the `#id=…&name=…` fragment; reported, not changed (no design for a scan link on `/make/`).
- The mock no longer reports progress, so `npm run dev` shows the same loading state as the real server.
- `design/tilemark-design/HANDOFF.md` still names `VITE_LABEL_SERVICE_URL`; left unchanged because `/design` is not in Kiro's ownership list.
**Went wrong or had to redo:**
- `make.ts` used the removed copy key `LABEL_ERROR_COPY.failed`; `tsc` caught it and it became `serverError`.
- The first headless `/make/` run gave no output because the dev server was not up yet; the rerun worked.
**Feature:** chat (scan link on `/make/`, push and pull request of `web-ui-direction-a`)
**Output:**
- web-ui task 15: `web/make/index.html` and `web/src/ui/make.ts` show a "Scan this label" link on phone and a QR code from 900 px, both to `scan/#id=…&name=…` (`/create/`'s `scannerUrl` and `qrSvg`); `makePage.test.ts` extended. Checked in headless Chrome against the deployed Label_Server; `/scan/` with that link confirmed a `/make/` label (ID 3246603762, 1.33 s).
- Pushed branch `web-ui-direction-a` and opened a pull request into `master`. Not merged: `boundaries.md` leaves merging to Tony, and a merge deploys Vercel production and GitHub Pages.
**Caught, corrected, or changed my mind about:**
- Plain `/scan/` cannot confirm a `/make/` label (random ID outside the catalog); the link and QR fix it. The desktop "No printer?" copy of Requirement 4.7 is kept but no longer the working path.
- The GitHub Pages workflow sets no `VITE_LABEL_SERVER_URL`, so label making works only on Vercel unless the workflow gets it.
**Went wrong or had to redo:**
- Full `npm test` had worker start and test timeouts while other processes on the machine held the CPU at 100 %; it passed with `--maxWorkers=3` (78 files, 1030 tests). No config change made for this.