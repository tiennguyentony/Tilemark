# Design Document: create-label

## Overview

Create-label builds on master (merge `8a424ef`), which already has the tile reader (`web/src/reader`, spec `tile-reader`), the Scanner (`web/src/scanner`, spec `scanner`), the race page (`web/race/`, `web/src/ui/race.ts`, `web/src/race/`, spec `race`), the measure page, `web/src/config.ts` and the fixture-test split. It adds:

- the **Bundle_Switch**: the app moves from `20261126-ba0ab4d` to `20261129-0c5d0ac`, whose `reader.onnx` is the same file;
- small **Reader_Core additions** in `/web/src/reader`: the `embedding` block of the Contract, `labelImage.ts` (read the Whole_Tiles of a label image at TILE_PX) and Run_Stats;
- **Vercel hosting** with COOP and COEP, next to the GitHub Pages site until the user confirms Vercel (decision 21), one build for both hosts, and a Reader_Benchmark on the measure page;
- a Python **Label_Server** in `/server` that marks a Sample (later an upload) with `embedder.onnx` and returns a Marked_Label PNG;
- the **Create_Screen** and **Result_View** in `/web/src/ui/create`, the Fragment_Codec (`web/src/fragment.ts`), and `sessionProducts` (`web/src/sessionProducts.ts`), which adds the Fragment's Product_ID to the existing scanner catalog for one page visit;
- a small standalone **Scan_Page** (`web/scan/`, `web/src/ui/scan.ts`), the target of the QR link, which runs master's reader and Scanner with the session catalog; the race page stays unchanged (decision 22).

Every model number comes from `contract.json` of bundle `20261129-0c5d0ac` (`contract_version` 3). The design was checked against the actual bundle files on 2026-11-29 and revised against master's code on 2026-11-29 (second round, decisions 11 to 20 in `tasks.md`; third round, decisions 21 to 23). Facts measured for this design are marked "measured"; estimates are marked "unmeasured".

### What master already has and what this spec adds

| Need | Master (reused unchanged unless stated) | Added by this spec |
|---|---|---|
| Contract parsing | `parseContract` in `web/src/reader/contract.ts` (MESSAGE_BITS = codec's 64; TILE_PX shapes; flatten; camera; reading) | optional `embedding` block (PX_PER_MM, PRINT_DPI, tile_mm), with `px_per_mm × tile_mm = TILE_PX` |
| Tile to input | `imageToInput` in `web/src/reader/flatten.ts` | none |
| ONNX session | `createOnnxRunReader`, `EXECUTION_PROVIDERS = ['webgpu', 'wasm']` in `onnx.ts`; `loadTileReader(baseUrl, options)` in `browser.ts` (fetch, bytes and SHA-256 check, one provider at a time, warm-up run, `executionProvider`) | `numThreads` option and default; `numThreads`, `multiThreaded` and `runReader` on the returned source |
| Averaging | `meanOf`, `logitsToBits` in `logitWindow.ts` | none |
| Label geometry | `LABEL_LAYOUT`, `WholeTile`, `tileCornersMm` in `layout.ts` | `wholeTilePixels`, `wholeTileOrigins`, `cropTile`, `readWholeTiles` in `labelImage.ts` |
| Camera frames | `createFrameReader` in `pipeline.ts`, tags, homography, flatten | none |
| Reader_Check_1 | `reader.fixtures.test.ts` "reader on the bundle fixtures (10.7)" | none (runs on the new bundle after the switch) |
| Web copy checks | `bundle.test.ts`, `bundle.fixtures.test.ts`, `scripts/copy-bundle.mjs` | manifest test `webCopy.test.ts`; copy set limited to `contract.json`, `reader.onnx`, `fixtures/` |
| Scanner and catalog | `createScanner` in `web/src/scanner/scanner.ts`; `PRODUCTS`, `SCANNER_CONFIGURATION` in `web/src/config.ts` | `sessionProducts(hash)` (catalog plus Fragment ID); the Scan_Page uses it |
| Scanner route | `web/race/index.html` (Vite input `race`), unchanged except the bundle ID | new Scan_Page `web/scan/index.html` (Vite input `scan`), the QR target |
| Reader source for a camera page | `TILE_READER_SOURCE` in `web/src/race/readerSource.ts` (wraps `loadTileReader`, `createReader()` gives `createFrameReader`) | none; the Scan_Page imports it |
| Measure page | camera, resolution, track label, ruler, WebGPU check | Reader benchmark section |
| QR matrix | `qrMatrix` in `web/src/print/qrSheet.ts` (`qrcode` 1.5.4, MIT) | SVG for the Result_View |
| Pre-made labels | none committed (`print/labels/` holds only a README) | copies in `web/public/premade/` |

### Facts measured for this design

All runs on the development laptop (Intel Core i7-13620H, Windows), in throwaway folders outside the repository, reading the bundle read-only.

| What | Result |
|---|---|
| Server pipeline (cut, edge-pad, 6 Embedder runs, `floor(v × 255 + 0.5)`, paste into `label.png`) on the Whole_Label_Fixture, ONNX Runtime 1.32.0 CPU, 2 intra-op threads | 6 runs; 1,160 of 1,300,884 artwork values differ from `label.png`, all by 1 level (0.089%, limit 1%); every pixel outside the artwork equal. Total 1.41 s. |
| Embedder, one run, 2 threads, same laptop, repeated process starts | median 0.23 s to 2.43 s per run between processes (hybrid P/E cores and power states make it noisy) |
| Embedder process memory (RSS) after session load and runs | 210 MB after load, 661 MB after the first runs, steady after that |
| `reader.onnx`, onnxruntime-web 1.31.1 `wasm` in Node 22, 1 thread | session create 314 to 416 ms; one run median 199 to 216 ms |
| Same, 2 threads / 4 threads | 97 ms / 57 ms per run |
| Pillow 13.0.0 `save(..., dpi=(195.072, 195.072))` | pHYs chunk 7680 × 7680 px per metre, unit 1 (metre). The fixture `label.png` has the same pHYs chunk and no text chunk. |
| `label.png` of the Whole_Label_Fixture, outside the artwork rectangle and outside the 4 marker squares | 0 of 521,860 pixels are not white; each marker square holds only values 0 and 255 |
| `label.png` of Pre_Made_Labels 1002 and 1003, outside the artwork rectangle | equal to the Whole_Label_Fixture's `label.png`; 1001's `label.png` is byte-identical to it (SHA-256 `a3917fbe…88bf`) |
| `reader.onnx` (ONNX Runtime Python) on the Whole_Tiles of the Pre_Made_Labels, wrong bits of 63 against `message_bits` | 1001: [1, 0]; 1002: [0, 1]; 1003: [0, 2]. All 6 tiles within the 4-error correction, so Requirement 25.4 as written is expected to pass. |
| `contract.json` of `20261126-ba0ab4d` and `20261129-0c5d0ac` (read 2026-11-29) | same `models.reader` (8,324,600 bytes, SHA-256 `3c8a9b67daf4d466d37c48faa88ee63802d6d9b761464a65031eaeee10149fea`), same `checkpoint_step` 140000, same `flatten`, `camera` and `reading`; 20261126 has no `embedding` and no `models.embedder`; 20261129 adds them and `reader_from` (bundle `20261126-ba0ab4d`, `max_abs_diff_against_this_checkpoint` 1.7 × 10⁻⁵) |
| Line ends of the files to be committed (read 2026-11-29) | `contract.json` (20261129), `samples/manifest.json`, the pre-made `label.json` files and `embedder_fixtures/*.json` have CRLF line ends |
| Tile reader timing (tile-reader design, "Measured timing") | Node, wasm, 4 threads: two reader runs 120 to 190 ms; browser production build on WebGPU: two reader runs about 71 ms (median); Edge without cross-origin isolation, wasm, 1 thread: two reader runs 352 to 1,114 ms |

### Decisions

The user approved the design on 2026-11-29 with the decisions listed at the top of `tasks.md` (first round 1 to 10, second round 11 to 20, third round 21 to 23). This document agrees with all three rounds. The second-round choices R1 to R14 are approved (decision 23), except R6, changed by decision 21, and R7, replaced by decision 22.

| # | Topic | Decision | Status |
|---|---|---|---|
| D1 | Self_Check_Threshold | 2 of 2 Whole_Tiles (rule A: both Whole_Tiles decode on their own) | Approved 2026-11-29 |
| D2 | Max_Concurrency and request timeout | `--concurrency 4`, `--timeout 120`, `UPLOAD_DECODE_SLOTS = 1` | Approved 2026-11-29 |
| D3 | Label surround | Start from the Whole_Label_Fixture's `label.png` and overwrite only the artwork rectangle. No OpenCV. | Decided (requested as "your call") |
| D4 | Cross-origin isolation | *Superseded by D16 (decision 17).* Was: no COOP/COEP on GitHub Pages, WASM on 1 thread, hosting decided later. Now: Vercel sends COOP and COEP; coi-serviceworker is moot. | Superseded 2026-11-29 |
| D5 | Wake_Timeout | 30 s placeholder, "unmeasured"; set from the measured Cold_Start_Time when the user reports it | Approved 2026-11-29 |
| D6 | Web framework | Starlette + uvicorn (no FastAPI) | Decided |
| D7 | Label_Request format | `multipart/form-data` for Samples and uploads | Decided |
| D8 | `/create/` route | Vite multi-page entry `web/create/index.html` (same pattern as `web/measure/index.html` and `web/race/index.html`) | Decided |
| D9 | Python property tests | Seeded NumPy RNG with plain parametrised pytest, ≥ 100 cases each; no Hypothesis (MPL-2.0) | Approved 2026-11-29 |
| D10 | QR library | Reuse master's `qrcode` 1.5.4 (MIT) through `qrMatrix` in `web/src/print/qrSheet.ts`; `qrcode` moves to dependencies. `qrcode-generator` dropped. | Approved 2026-11-29 (R12, decision 23) |
| D11 | Samples and previews | Six Samples: `sample-1` (default) plus the five Bundle_Samples `sample_01` … `sample_05`; `samples/manifest.json` copied too but not a Sample. Server and web copies byte-identical to the bundle files. | Approved 2026-11-29 (six Samples) |
| D12 | Waking-up state and label-request timeout | "Waking up" only until the page's first Health_Endpoint 200; after that "Making your label (attempt k of 3)". Health request aborts at Wake_Timeout; each Label_Request aborts at Label_Request_Timeout = Wake_Timeout + Label_Time (20 s placeholder, "unmeasured"); a label-request timeout or network failure offers the Pre_Made_Labels exactly like the unreachable health path. | Approved 2026-11-29, with the label-request timeout added |
| D13 | Scanner path in the QR code | `SCANNER_PATH = 'scan/'`, the Scan_Page (D20); one named value; the Fragment must survive to it | Approved 2026-11-29 (decision 22 replaces `race/` of decision 14 and the interim `./`) |
| D14 | Reuse master's reader | No second contract parser, input conversion, ONNX loader or averaging; add `embedding`, `labelImage.ts`, `runStats.ts` and three fields on the loader's source | Approved 2026-11-29 (decision 11) |
| D15 | Bundle switch | The app moves to `20261129-0c5d0ac` in one task before group 1; revert and report on any failure; keep `web/public/models/20261126-ba0ab4d/` until the user confirms removal | Approved 2026-11-29 (decision 13); keeping the old folder approved (R2, decision 23) |
| D16 | Hosting | Vercel next to GitHub Pages; `vercel.json` at the repository root; COOP `same-origin`, COEP `require-corp`; `trailingSlash: true`; immutable cache for `/models/` and `/assets/`; `ci-web.yml` added next to the unchanged `deploy-web.yml`; the Pages deploy removed only in user-gated task 31 | Approved 2026-11-29 (decision 17, amended by decision 21); R3 to R5 approved (decision 23); R6 changed by decision 21 |
| D17 | Fragment and the scanner catalog | `sessionProducts(hash)` adds the Fragment's Product_ID to `SCANNER_CONFIGURATION.productCatalog` for the page visit; the Scan_Page passes it to `createScanner`; `config.ts` names win for `PRODUCTS` IDs; the race page does not use it | Approved 2026-11-29 (decision 15, amended by decision 22); R7's "Read" line replaced by D20 |
| D18 | Fixture convention | `fixtures/` git-ignored, copied by `npm run copy-bundle`; Fixture_Tests named `*.fixtures.test.ts`; pre-made labels committed in `web/public/premade/`; the Pre_Made_Label_Test runs in `npm test` | Approved 2026-11-29 (decision 12; R10 approved by decision 23) |
| D19 | Line endings | `-text` for every committed copy folder before its first staging, plus `training/export/**`; committed blob SHA-256 checked against the source | Approved 2026-11-29 (decision 18; R8 approved by decision 23) |
| D20 | Scanner target of the QR link | Standalone Scan_Page `web/scan/` (Vite input `scan`) reusing `createScanner`, `TILE_READER_SOURCE` and `sessionProducts`; its own copy of about 45 lines of camera and frame code; race files untouched; size estimate small | Approved 2026-11-29 (decision 22); gate at task 18.7 |
| D21 | Two hosts, one build | `base: './'` stays; every URL is page-relative or site-root-meta-relative; no build-time base variable; `ALLOWED_ORIGINS` = GitHub_Pages_Origin + Site_Origin until task 31 | Approved 2026-11-29 (decision 21) |

## Architecture

```mermaid
flowchart LR
  subgraph Vercel["Vercel: SITE_ORIGIN (COOP same-origin, COEP require-corp)"]
    CS["Create_Screen<br/>web/src/ui/create"]
    RC["Reader_Core (master)<br/>web/src/reader + labelImage.ts, runStats.ts"]
    MC["Message_Codec<br/>web/src/codec"]
    FC["Fragment_Codec + sessionProducts<br/>web/src/fragment.ts, web/src/sessionProducts.ts"]
    RP["Scan_Page (Scanner_Page)<br/>web/scan/, web/src/ui/scan.ts<br/>(race page unchanged)"]
    WMC["Web_Model_Copy<br/>public/models/20261129-0c5d0ac/<br/>reader.onnx, contract.json"]
    PM["Pre_Made_Labels<br/>public/premade/1001..1003/"]
    SP["Sample previews<br/>public/samples/ (6 PNG files)"]
    ORT["ORT wasm file<br/>assets/ (Vite ?url import in browser.ts)"]
  end
  subgraph Run["Google Cloud Run (min 0, max 2)"]
    LS["Label_Server<br/>Starlette + uvicorn"]
    SMC["Server_Model_Copy<br/>models/20261129-0c5d0ac/ (embedder.onnx via LFS)"]
    SF["Sample_Folder<br/>samples/ (sample-1, sample_01..05, manifest.json)"]
  end
  CS -->|"GET /health, POST /label (multipart)"| LS
  LS --> SMC
  LS --> SF
  CS --> MC
  CS --> RC
  CS --> FC
  RC --> WMC
  RC --> ORT
  CS --> PM
  CS --> SP
  CS -->|"QR: scan/#id=…&name=…"| RP
  RP --> FC
  RP --> RC
```

The diagram shows the Vercel host. Until task 31 the GitHub Pages site (`https://tiennguyentony.github.io/ShadowCode/`) serves the same `dist/` without COOP/COEP and without a Server_URL (D21).

Only `web/src/ui/create/labelClient.ts` talks to the Label_Server. The scanning modules (Reader_Core, Message_Codec, Fragment_Codec, `sessionProducts`, `web/src/ui/scan.ts`, `web/src/ui/scanStatus.ts`, `web/src/race`, `web/src/ui/race.ts`) never import it (Requirement 21.2), so scanning keeps working when the Label_Server is down.

### One press of Create

```mermaid
sequenceDiagram
  actor V as Visitor
  participant CS as Create_Screen
  participant MC as Message_Codec
  participant LS as Label_Server
  participant RC as Reader_Core
  V->>CS: Create (sample-1, "My tea")
  loop attempt k = 1..3 (Max_Create_Attempts)
    CS->>CS: id = pickProductId(crypto.getRandomValues) (never 0, 1001..1003)
    CS->>MC: encodeMessage(id) -> 64 bits
    CS->>LS: POST /label  bits=0101...  sample_id=sample-1
    LS->>LS: 6 Embedder runs under the instance lock, paste into label.png surround
    LS-->>CS: 200 image/png (pHYs 7680/m, tEXt bundle id)
    CS->>CS: createImageBitmap(colorSpaceConversion none) -> RGBA 876 x 1144
    CS->>RC: readWholeTiles: tile (169,169) and tile (169,553), one run each
    RC-->>CS: per tile: logits, decode result, ms; mean result
    alt passed tiles >= Self_Check_Threshold
      CS->>V: Result_View (label, download, full screen, QR)
    else attempts left
      CS->>CS: next attempt with a fresh id
    end
  end
  CS->>V: "artwork too plain" message after 3 failed attempts
```

A status 4xx stops the loop and shows the server's message (15.8). A network error, a status 5xx or no response within Label_Request_Timeout (Wake_Timeout + Label_Time) stops the loop and shows the unreachable state with the Pre_Made_Labels, the same state as an unreachable health request (20.3, 20.13).

### Bundle switch (Requirement 26, D15)

The app moves from `20261126-ba0ab4d` to `20261129-0c5d0ac` in one task (task 2) before Delivery_Group 1, so that the race page, the Create_Screen, the Label_Server and the tests use one Contract.

**What the two contracts say (read 2026-11-29).** `models.reader` is identical in both (8,324,600 bytes, SHA-256 `3c8a9b67daf4d466d37c48faa88ee63802d6d9b761464a65031eaeee10149fea`, same input `image` [1, 3, 384, 384] and output `logits` [1, 64]). 20261129's `reader_from` says its `reader.onnx` and `fixtures/` are the files of `20261126-ba0ab4d` byte for byte, and that a re-export from this bundle's checkpoint differs from the copied file by at most 1.7 × 10⁻⁵ (`max_abs_diff_against_this_checkpoint`). Both bundles have `checkpoint_step` 140000. `flatten`, `camera` and `reading` are identical. 20261126 has no `embedding` block and no `models.embedder`; 20261129 adds `models.embedder` (`embedder.onnx`) and `embedding`.

**How the app treats labels printed from 20261126.** The reader file is the same, so the Reader computes the same logits for the same pixels before and after the switch, and the flatten, camera and frame-averaging numbers are the same. Labels printed from `20261126-ba0ab4d` (the three demo labels, whose `label.json` names that bundle) read exactly as before. The only visible change is the bundle ID on the race page's debug line (`bundle 20261129-0c5d0ac`). The demo labels were not marked by an exported embedder, since 20261126 has no embedder export (their `label.json` records only `bundle_id` 20261126 and `alpha` 0.3); new labels are marked by `embedder.onnx` of 20261129, exported from the same checkpoint step 140000 that the reader came from (`checkpoint_step` 140000; verified by `verification.embedder`, which reads every ONNX-marked held-out tile with `reader.onnx` and gets the same wrong-bit count as for the PyTorch-marked tile).

**What changes in code.** The bundle ID in `web/src/race/readerSource.ts`, `web/src/reader/__tests__/fixtures.ts` and `web/scripts/copy-bundle.mjs`; the bundle ID expected by `TILE_READER_SOURCE` in `web/src/race/__tests__/tileReader.test.ts`; and the copy set. Master's `copy-bundle.mjs` copies every file of the source folder and `bundle.fixtures.test.ts` requires the copy's file list to equal the source's. For 20261129 that would copy `embedder.onnx` (158 MB), `embedder_fixtures/` and `samples/` into `web/public/models/`, where the root `.gitignore` line `!web/public/models/**/*.onnx` would let `embedder.onnx` be committed and Vite would put it into `dist/`. So both are limited to `contract.json`, `reader.onnx` and `fixtures/**`, and the test also requires that no `embedder.onnx` is in the copy. `STAND_IN_BUNDLE_ID` stays `20261126-ba0ab4d` (the stand-in reads nothing; its test stays unchanged).

**Check and fallback.** `npm run copy-bundle`, `npm test`, `npm run test:fixtures` and `npm run build` must pass, scanner and race tests included. `reader.fixtures.test.ts` then runs Reader_Check_1 on the 20261129 `fixtures/` (the same files as 20261126's), and the demo-fixture tests (`pipeline.fixtures.test.ts`, `layout.fixtures.test.ts`) run the same `reader.onnx` on the same frames. If any check fails, the task restores its own changed files, the app stays on 20261126, the 20261129 Web_Model_Copy stays for create-label only, and the user gets the failing command and output.

**Old folder (R2, approved by decision 23).** `web/public/models/20261126-ba0ab4d/` stays after a successful switch until the user confirms its removal: it is 8.3 MB in the deploy and never fetched after the switch, but `print/labels/README.md`, the demo fixtures' `label.json` and the printed labels name that bundle, and keeping it makes a revert a one-line change.

**Steering.** `.kiro/steering/model-bundle.md` names `20261126-ba0ab4d` as the app's bundle; task 2 updates it (R11).

### Hosting on Vercel (Requirement 24, D16, D21)

Vercel becomes the main host (decision 17). GitHub Pages cannot send custom response headers; Vercel can, so every page is cross-origin isolated and ONNX Runtime Web's WASM backend can use threads. GitHub Pages and `deploy-web.yml` stay live, unchanged, until the user confirms the Vercel site on their phone and asks for task 31 (decision 21).

**`vercel.json` at the repository root (R3, approved by decision 23).**

```json
{
  "framework": null,
  "installCommand": "npm ci --prefix web",
  "buildCommand": "npm run build --prefix web",
  "outputDirectory": "web/dist",
  "trailingSlash": true,
  "headers": [
    { "source": "/(.*)", "headers": [
      { "key": "Cross-Origin-Opener-Policy", "value": "same-origin" },
      { "key": "Cross-Origin-Embedder-Policy", "value": "require-corp" } ] },
    { "source": "/models/(.*)", "headers": [
      { "key": "Cache-Control", "value": "public, max-age=31536000, immutable" } ] },
    { "source": "/assets/(.*)", "headers": [
      { "key": "Cache-Control", "value": "public, max-age=31536000, immutable" } ] }
  ]
}
```

At the root, Vercel needs no "Root Directory" dashboard setting, which is easy to miss. The alternative, `web/vercel.json` with Root Directory `web`, keeps the file beside the app but depends on that setting. Vercel clones the repository without LFS objects unless LFS support is switched on in the project settings; it stays off, so `server/models/…/embedder.onnx` arrives as a small pointer and is not used.

**COEP `require-corp`, not `credentialless` (R4, approved by decision 23).** Both values give cross-origin isolation. `credentialless` is not supported by Safari ([Remotion docs](https://convert.remotion.dev/docs/miscellaneous/cross-origin-isolation)), so iPhones would not be isolated. `require-corp` blocks cross-origin subresources that send neither CORP nor CORS headers; the pages load none (below). Content was rephrased for compliance with licensing restrictions.

**Resources the pages load.**

| Page | Resources | Origin |
|---|---|---|
| all | Vite chunks and CSS in `assets/`, `favicon.svg`, `icons.svg` | same |
| race, scan, measure, create | `models/<bundle_id>/contract.json` and `reader.onnx` (fetch from `loadTileReader`), `ort-wasm-simd-threaded.jsep.wasm` (Vite `?url` asset in `assets/`, `browser.ts`), ORT's worker for threads (started from the same-origin ORT chunk) | same |
| race | `jsqr` (dynamic import, a Vite chunk), `BarcodeDetector`, camera | same / no network |
| scan | `models/<bundle_id>/` through `TILE_READER_SOURCE` (`../models/…` from `scan/`), camera | same / no network |
| measure | camera; `premade/1001/label.png` for the benchmark | same |
| create | `samples/*.png`, `premade/<id>/*`; `GET /health` and `POST /label` on the Label_Server | same; the Label_Server is a CORS request (`mode: 'cors'`, `Access-Control-Allow-Origin` = Site_Origin), which `require-corp` allows |
| main (`index.html`) | links to vite.dev, typescriptlang.org and social sites | navigation only (`<a>`), not subresources |

The Marked_Label is shown from a `blob:` URL of the fetched response, which is same-origin. The hosting test (task 8.3) checks the HTML entries for absolute URLs in `src` and `<link href>`. With COOP `same-origin`, a link opened in a new tab loses `window.opener`, which no page uses.

**Threads.** `loadTileReader` sets `ort.env.wasm.numThreads = min(4, navigator.hardwareConcurrency)` when `crossOriginIsolated` is true, else 1, before its first session (Requirement 24.4; ORT reads the value once). The race page gets the same setting, since it uses the same loader. Risk (unmeasured): Vite bundles ORT into a chunk; ORT starts its WASM worker from its own module URL, and if bundling breaks that, session creation with threads fails. The benchmark shows `multiThreaded` on the deployed site at checkpoint 9; if it fails, the fallback is `numThreads = 1` on isolated pages, which still works.

**Time against the targets** (100 ms per decode attempt, 500 ms per successful read):

| Step | WASM, 1 thread (not isolated) | WASM, 4 threads (isolated) | WebGPU | Source |
|---|---|---|---|---|
| Create the Reader session | 0.3 to 0.4 s once per page | similar | similar plus shader compile (warm-up run in `loadTileReader`) | measured in Node (1 thread) |
| One Reader run on one tile | about 200 ms laptop | about 57 ms laptop | about 35 ms (half of 71 ms for two runs) | Node 1 and 4 threads measured; WebGPU from the tile-reader design |
| Self_Check (2 runs) | about 0.4 s | about 0.12 s | about 0.07 s | 2 × the line above |
| Scanner decode attempt (tag detection about 45 ms, 2 flattens about 17 ms, 2 runs) | about 0.46 s | about 0.18 s | about 0.14 s (measured median 139 ms) | tile-reader design |
| Successful read, Confirmation_Count 2 | about 0.9 s | about 0.36 s | about 0.28 s | 2 × the line above |

The Self_Check is small next to the server's marking time (seconds) on every path. For the camera scanner, threads bring wasm under the 500 ms read target on the laptop but not under 100 ms per attempt; WebGPU stays the first choice (`EXECUTION_PROVIDERS`). Phone numbers are unmeasured; the user reports them from the benchmark at checkpoint 9, and they are recorded here with their date.

**Trailing slash (R5, approved by decision 23).** Vite builds with `base: './'`, so `race/index.html` loads `../assets/…`. Served at `/race/` this resolves to `/assets/…`. `trailingSlash: true` makes Vercel redirect `/race` to `/race/` (308), so every page URL ends in `/`. A browser keeps the Fragment across a redirect whose `Location` has none, so `/scan#id=…` arrives at `/scan/#id=…` (Requirement 17.8, 24.10). GitHub Pages does the same for a directory without the slash (`/ShadowCode/scan` → `/ShadowCode/scan/`, 301). The QR code links to `scan/` directly, so the redirect is not normally hit.

**GitHub workflows (R6 changed by decision 21).** `.github/workflows/ci-web.yml` is added: on push and pull request, `npm ci`, `npm test`, `npm run build` in `/web`, `permissions: contents: read`, no Pages permissions and no deploy. `.github/workflows/deploy-web.yml` (on push to `main`/`master`: test, build, upload to Pages, deploy) stays unchanged until task 31. On a push to master both run the tests; the duplication costs one extra CI job and ends with task 31. No `VITE_LABEL_SERVER_URL` is needed in CI. Task 31 (user-gated) deletes `deploy-web.yml`, makes the hosting test require that no workflow deploys to Pages, and the user switches GitHub Pages off.

**Site_Origin.** The Vercel production URL, `https://<project>.vercel.app`, is unknown until the user creates the project. The README and the Deploy_Commands use `<SITE_ORIGIN>` until the user reports it at checkpoint 9. `ALLOWED_ORIGINS` holds the production origins only: the Site_Origin and, until task 31, the GitHub_Pages_Origin `https://tiennguyentony.github.io` (an origin has no path, so `/ShadowCode/` is not part of it). Vercel preview deployments have other origins and are not listed, so the Create_Screen there falls back to the Pre_Made_Labels (R14, amended by decision 21). `deploy-web.yml` passes no `VITE_LABEL_SERVER_URL`, so the GitHub Pages build has no Server_URL and its Create_Screen offers the Pre_Made_Labels (20.5); listing the Pages origin costs nothing and only takes effect if the user later adds that variable to the Pages build.

**User steps (Requirement 24.8).** Import the GitHub repository as a Vercel project (no Root Directory change), keep Git LFS support off, set `VITE_LABEL_SERVER_URL` for Production once the Label_Server URL is known and redeploy. After confirming the Vercel site on their phone and asking for task 31: switch GitHub Pages off and redeploy the Label_Server with the single-origin `ALLOWED_ORIGINS`. Kiro holds no Vercel credentials and runs no `vercel` command that needs a login.

**Two hosts, one build (Requirement 24.12, D21).** The same `dist/` serves `https://tiennguyentony.github.io/ShadowCode/` and `https://<project>.vercel.app/`; no build-time base variable is needed:

- `web/vite.config.ts` keeps `base: './'`, so every HTML entry loads `./assets/…` or `../assets/…`, relative to its own URL. That is how master already deploys to `/ShadowCode/`.
- `web/src/race/readerSource.ts` (used by the race page and the Scan_Page, both one level below the site root) resolves `new URL('../models/<id>/', location.href)`: `/ShadowCode/scan/` → `/ShadowCode/models/<id>/`, `/scan/` → `/models/<id>/`.
- `web/src/ui/siteRoot.ts` resolves `<meta name="tilemark-site-root" content="../">` against `document.baseURI` (`measure/`, `create/`): `/ShadowCode/create/` → `/ShadowCode/`, `/create/` → `/`. `modelUrl`, `premadeUrl`, the Sample_Preview URLs and `scannerUrl` are built from that root. The pure core `siteRootFrom(content, baseUri)` takes the base URI as an argument so it is tested in Node.
- `browser.ts` sets `wasmPaths` from `new URL(jsepWasmUrl, import.meta.url)`, relative to the ORT chunk (unchanged from master).
- No source string starts with `/models/`, `/premade/`, `/samples/`, `/assets/` or a page path.

Tests: `siteRoot.test.ts` (task 6.1) runs the helpers with the base URIs `https://tiennguyentony.github.io/ShadowCode/measure/`, `https://example.vercel.app/measure/` and `http://localhost:4173/measure/`; `scannerUrl.test.ts` (task 22) does the same from `create/`; `hosting.test.ts` (task 8.3) checks `base: './'` and the absence of root-absolute site paths. Building twice with different bases is not needed, because the build has no base-dependent output.

Differences between the hosts while both are live: GitHub Pages sends no COOP/COEP, so `crossOriginIsolated` is false, Num_Threads is 1 and the Reader runs on single-threaded WASM or WebGPU; it sends no immutable cache header; its Create_Screen has no Server_URL. Every page still works there.

**Reader_Benchmark on the Measure_Page (Requirement 24.5, decision 16).** Master's `measure.ts` shows the camera stream, its resolution and track label, a ruler measurement and whether `navigator.gpu` has an adapter; it loads no reader. A "Reader benchmark" section is added, with its logic in `web/src/ui/readerBench.ts` (imported by `measure.ts`) and the statistics in the pure `web/src/ui/benchStats.ts`; the camera and ruler parts stay as they are, and the benchmark works with the camera denied. Two buttons load the reader with master's `loadTileReader(modelUrl('20261129-0c5d0ac'), { bundleId, executionProviders })`, once with `['webgpu', 'wasm']` and once with `['wasm']`, and run `source.runReader` 20 times after session creation on one input: Whole_Tile (row 0, column 0) of `premade/1001/label.png`, cropped with `cropTile` at `wholeTilePixels` and converted once with `imageToInput`. The bundle's `fixtures/` are not deployed (D18), so the committed pre-made label is the only tile that exists on the deployed site (R9). It shows the session-create time, each run's ms, the median and mean, the provider, `numThreads`, `crossOriginIsolated`, `multiThreaded`, and whether the tile decodes to 1001. Large monospace text, one value per line, no horizontal scroll.

**Run_Stats (Requirement 13.12 to 13.14).** `readWholeTiles` times each `runReader` call with `performance.now()` and returns `ms` per tile. The source returned by `loadTileReader` already has `executionProvider` (the provider whose session was created, tried one at a time); it gains `numThreads` (the value set in `ort.env.wasm.numThreads`) and `multiThreaded` = `isMultiThreaded(provider, numThreads, crossOriginIsolated)`, true only for `wasm` with more than 1 thread on an isolated page (`web/src/reader/runStats.ts`).

**WASM file serving.** Unchanged from master: `browser.ts` imports `onnxruntime-web/ort-wasm-simd-threaded.jsep.wasm?url` and sets `ort.env.wasm.wasmPaths = { wasm: new URL(jsepWasmUrl, import.meta.url).href }` (tile-reader D11). Vite emits the file into `assets/` with a hashed name, same-origin. The first plan's `copy-ort.mjs`, `web/public/ort/` and `onnxruntime-web/webgpu` import are dropped (decision 11).

**Site root.** Vite's `base: './'` stays, so `vite preview`, GitHub Pages under `/ShadowCode/` and the Vercel root all work (see "Two hosts, one build"). `web/src/ui/siteRoot.ts` returns `siteRootFrom(meta.content, document.baseURI)` for `<meta name="tilemark-site-root">` (`content="../"` in `measure/index.html` and `create/index.html`), with `modelUrl(bundleId, root?)` and `premadeUrl(id, file, root?)`. The race page and the Scan_Page use `readerSource.ts`'s own `new URL('../models/…', location.href)`.

### Routing for `/create/` (Requirement 15.1)

`web/vite.config.ts` builds three pages (`index.html`, `measure/index.html`, `race/index.html`). The Scan_Page becomes a fourth entry, `scan: resolve(import.meta.dirname, 'scan/index.html')` (task 18.9), and the Create_Screen a fifth, `create: resolve(import.meta.dirname, 'create/index.html')` (task 20.3). Vite writes `dist/scan/index.html` and `dist/create/index.html`; Vercel serves them at `/scan/` and `/create/` and, with `trailingSlash: true`, redirects `/scan` and `/create` to them; GitHub Pages serves them at `/ShadowCode/scan/` and `/ShadowCode/create/`. No rewrites, no 404 trick and no hash routing are needed, and the Fragment (`#id=…`) stays free for the Scan_Page.

### Model file flow (Requirements 1, 12)

```mermaid
flowchart TD
  B["/training/export/20261129-0c5d0ac/ (git-ignored, read-only)"]
  B -->|"copy every file unchanged"| S["/server/models/20261129-0c5d0ac/<br/>embedder.onnx via Git LFS, rest plain git"]
  B -->|"copy reader.onnx, contract.json (committed) and fixtures/ (npm run copy-bundle, git-ignored)"| W["/web/public/models/20261129-0c5d0ac/<br/>plain git, 8.3 MB model"]
  B -->|"copy embedder_fixtures/whole_label/artwork.png unchanged as sample-1.png;<br/>samples/sample_01..05.png and samples/manifest.json unchanged"| SS["/server/samples/"]
  B -->|"same 6 PNG files (no manifest.json)"| WS["/web/public/samples/"]
  D["/training/export/demo-fixtures/synthetic/1001..1003/<br/>label.png, label.json"] -->|"copy unchanged (named exception)"| P["/web/public/premade/1001..1003/"]
```

- **Git LFS.** The root `.gitattributes` already routes every file named `embedder.onnx` through LFS. Its comment is rewritten (Requirement 1.11) to say the LFS copy lives under `/server/models/<bundle_id>/` and that `/web/public/models/<bundle_id>/` holds no `embedder.onnx`.
- **`.gitignore`.** The root `.gitignore` ignores `*.onnx` except under `web/public/models/`. A line `!server/models/**/*.onnx` is added so the Server_Model_Copy can be committed. No checkpoint or dataset patterns change.
- **How the model file is obtained (README).** After a clone: `git lfs install` then `git lfs pull` fetches `embedder.onnx`. On Tony's machine the copy can also be made from `/training/export/20261129-0c5d0ac/` with a plain file copy; `server/app/model_check.py` then confirms bytes and SHA-256.
- **Start-up check.** The Label_Server checks `embedder.onnx` against `models.embedder.bytes` (158,392,907) and `models.embedder.sha256` before it loads the model (1.4, 1.5). Hashing 158 MB adds a fraction of a second to every cold start (unmeasured on Cloud Run).
- **Container build check (12.2).** The Dockerfile runs `python -m app.model_check models/20261129-0c5d0ac` right after copying the models. The check is stdlib-only. If the file starts with `version https://git-lfs.github.com/spec/v1`, the build fails with "embedder.onnx is a Git LFS pointer, not the model: run `git lfs install` and `git lfs pull`, then build again". Otherwise it compares bytes and SHA-256 with the Contract.
- **Line endings (D19, decision 18).** Nothing under `training/export/` is tracked or ever was (`training/.gitignore` ignores `export/`; `git ls-files training/export` and `git log --all -- training/export` are empty), so no stored blob has changed line endings. The files to be committed include CRLF text (`contract.json`, `samples/manifest.json`, the pre-made `label.json`, `embedder_fixtures/*.json`). `.gitattributes` already has `web/public/models/** -text` (task 1.1). Each copy task adds its `-text` line before staging: `server/models/**` and `training/export/**` (task 10.1), `server/samples/**` (10.2), `web/public/premade/**` (3.1) and `web/public/samples/**` (20.1). After each commit, the SHA-256 of `git cat-file blob HEAD:<path>` must equal the source file (for `embedder.onnx`, the working-tree file, with the blob an LFS pointer).
- **Vercel and CI checkouts.** Vercel clones without LFS objects (project setting off), and `ci-web.yml` and the unchanged `deploy-web.yml` use `actions/checkout` without `lfs: true`, so `server/models/…/embedder.onnx` arrives as a small pointer and no LFS bandwidth is used. `/web` has no LFS files. The Server_URL comes from the Vercel project's `VITE_LABEL_SERVER_URL` (a public URL, not a secret), set by the user. Until it is set the build has no Server_URL and the Create_Screen offers the Pre_Made_Labels (20.5).
- **Tests in CI (D18, master's convention).** `/training/export/` and the Web_Model_Copy's `fixtures/` are git-ignored, so CI has neither. `npm test` (and `ci-web.yml`) runs every test except `*.fixtures.test.ts`, and reads only committed files: `bundle.test.ts` (reader.onnx bytes and SHA-256 against the Contract), `webCopy.test.ts` (committed files against `web/src/reader/__tests__/bundle-manifest.json`, `contract.json` SHA-256 `4f4bf9a61127fcaa4865c851366e0099df94793db4c5e9063e968c99e12635a5`, no `embedder.onnx` under `web/public/`) and `premade.test.ts`. `npm run test:fixtures` runs the Fixture_Tests: `bundle.fixtures.test.ts` (copy against the Model_Bundle, path from `TILEMARK_BUNDLE_SRC`), `reader.fixtures.test.ts` (Reader_Check_1), `premade.fixtures.test.ts` and the demo-fixture tests (`TILEMARK_DEMO_FIXTURES`). A missing folder fails with its path (`requireDir`). The server's manifest is `server/tests/bundle_manifest.json`; when the Model_Bundle folder exists the server tests also compare against it directly.

### Server design

**Framework (D6): Starlette + uvicorn.** The service has two routes and parses its own request body (see "Upload size cap" below), so FastAPI's validation layer and OpenAPI generation add nothing but Pydantic. Starlette (BSD-3-Clause) supplies routing, `CORSMiddleware` and the lifespan hook; uvicorn (BSD-3-Clause) is the ASGI server. uvicorn runs the lifespan start-up (model check, model load, sample load) before it opens the port, so Cloud Run's default TCP start-up probe sends no request to an instance whose Embedder is not loaded (10.2).

**Label surround (D3): from `label.png`, no OpenCV.** The Label_Layout is fixed, and Requirements 7.4 and 7.6 require every pixel outside the artwork to equal the Whole_Label_Fixture's `label.png`. The Label_Server therefore loads `models/20261129-0c5d0ac/embedder_fixtures/whole_label/label.png` once at start-up (it is part of the Server_Model_Copy, byte-identical to the bundle's file), checks that it is 876 × 1144 RGB, and builds each Marked_Label as a copy of that array with rows 169 to 974 and columns 169 to 706 (the 538 × 806 artwork rectangle, end exclusive at (707, 975)) overwritten by the Marked_Artwork. The fixture itself is the evidence that its outside region is white plus the four markers: measured above, 0 non-white pixels outside the marker squares, and the markers sit at (30, 30), (737, 30), (737, 1006), (30, 1006), which is round(centre × 7.68) − 54 for the `tag_centres_mm` of `label.json`. A start-up check repeats both facts (7.3, 7.5) and stops the server if they fail. Benefits: pixel equality with the fixture holds by construction, and the image needs no OpenCV (Apache-2.0, about 60 MB of wheels for this one purpose).

Server dependencies (pinned in `server/requirements.txt`; the versions below exist on PyPI on 2026-11-29 and are re-checked when the task pins them):

| Package | Version | Licence | Use |
|---|---|---|---|
| onnxruntime | 1.32.0 (same as `exported_with`) | MIT | Embedder on CPU |
| numpy | 2.5.x | BSD-3-Clause | arrays |
| Pillow | 13.0.0 | MIT-CMU | PNG/JPEG decode and PNG encode |
| starlette | 1.10.0 | BSD-3-Clause | routes, CORS, lifespan |
| uvicorn | 0.55.0 | BSD-3-Clause | ASGI server |
| python-multipart | 0.0.34 | Apache-2.0 | in-memory multipart parsing |
| pytest (dev) | current | MIT | tests |
| httpx (dev) | current | BSD-3-Clause | Starlette `TestClient` |

No PyTorch and no OpenCV (Requirement 23.3, 6.8).

**One Embedder run at a time (9.5).** One `asyncio.Lock` per process guards the whole marking of one label (all 6 runs). The runs themselves execute in a worker thread (`anyio.to_thread.run_sync`), so the event loop keeps answering `/health` while a label is being marked. `asyncio.Lock` wakes waiters in arrival order, so requests are served first come, first served. Locking per label instead of per run keeps two labels from interleaving and doubling each other's latency. uvicorn runs 1 worker process. The ONNX Runtime session uses `intra_op_num_threads = 2` (matching `--cpu 2`) and `inter_op_num_threads = 1`.

**Max_Concurrency (D2, approved 2026-11-29): 4, request timeout 120 s, `UPLOAD_DECODE_SLOTS = 1`.**

Memory per instance (2 GiB limit):

| Item | Size | Basis |
|---|---|---|
| Python, NumPy, ORT, Embedder session with weights and arena after the first runs | about 661 MB | measured RSS on the laptop; Linux is expected to be similar (unmeasured) |
| `label.png` surround and Samples in memory | about 3 MB + 1.3 MB per Sample (6 Samples: about 8 MB) | 876 × 1144 × 3; 538 × 806 × 3 |
| One Sample request: padded artwork 768 × 1152 × 3, one float32 square 1.77 MB in and out, the label 3 MB, the PNG about 0.5 MB | about 15 MB | computed |
| One upload request at the limits (Delivery_Group 5): body 10 MiB, decoded 6000 × 6000 RGBA 144 MB, RGB 108 MB, EXIF transpose copy 108 MB, resize intermediates under 20 MB | about 390 MB peak | computed |

With uploads, 4 concurrent full-size decodes would need about 661 + 4 × 390 ≈ 2.2 GB, over the limit. Delivery_Group 5 therefore adds one more named setting, `UPLOAD_DECODE_SLOTS = 1`: a semaphore around decode and Artwork_Fit, so at most one large upload is decoded at a time. Peak with Max_Concurrency 4: about 661 + 390 + 3 × 15 ≈ 1.1 GB, leaving about 0.9 GB headroom. Without uploads (Delivery_Groups 3 and 4) 4 requests need under 0.75 GB.

Why 4 and not 1: with `--concurrency 1`, every second simultaneous visitor makes Cloud Run start the second instance (another cold start), and a third waits in Cloud Run's queue. With 4, up to 4 requests per instance wait in the process's FIFO lock, which costs only their small buffers. Why not more: each queued label waits for all labels ahead of it; at an estimated 2 to 10 s per label on Cloud Run (unmeasured), the fourth waits up to about 40 s, which is close to the Label_Request_Timeout of 50 s. A higher number would only lengthen that queue.

Request timeout `--timeout 120`: covers 4 queued labels at the high estimate (40 s) plus a cold start, with margin. The browser gives up earlier (Label_Request_Timeout, 50 s with the placeholders), so the server timeout only stops runaway requests.

Embedder time on Cloud Run (unmeasured): the laptop gives 1.41 s for one whole label in the best run and up to about 2.4 s per single run in noisy runs. Cloud Run's 2 vCPU are expected to be slower than the laptop's P-cores; estimate 2 to 10 s per label. The Label_Server logs the duration of each request (9.3), so the real number can be read from the Cloud Run logs after the first deploy.

**PNG output (7.7).** `Image.fromarray(label).save(buf, 'PNG', dpi=(PRINT_DPI, PRINT_DPI), pnginfo=info)` with `info.add_text('tilemark-bundle-id', bundle_id)`. Pillow converts dpi to pixels per metre as `int(dpi / 0.0254 + 0.5)`; 195.072 / 0.0254 = 7680.0, and the measured output chunk is 7680 × 7680, unit metre. `add_text` with an ASCII value writes a `tEXt` chunk. The output is 8-bit RGB (colour type 2), like the fixture.

**Rounding (6.7).** The Contract says `round(value × 255)`. The reference (`quantise` in `training/calibration_sheet.py`) computes `floor(clamp(v, 0, 1) × 255 + 0.5)`, round half up. NumPy's `np.round` rounds half to even. The server uses `np.floor(np.clip(v, 0, 1) * 255 + 0.5)` to match the reference; the measured fixture run above used exactly that.

**Upload size cap and parsing (3.1, 9.1, 9.2).** Starlette's own `request.form()` spools file parts over 1 MiB to a temporary file, which would write uploads to disk. The Label_Server instead:

1. rejects a `Content-Length` over `MAX_BODY_BYTES` = Max_Upload_Bytes + 64 KiB with 413 before reading;
2. reads `request.stream()` into a `bytearray`, and stops with 413 as soon as the count passes `MAX_BODY_BYTES` (chunked bodies without `Content-Length` included);
3. parses the bytes in memory with `python_multipart`'s `MultipartParser` and callbacks that append to `bytearray`s;
4. rejects an `artwork` part over Max_Upload_Bytes with 413.

The same reader is used in Delivery_Group 3, so an upload sent to a server without Upload_Support gets the 400 of 2.9 rather than a size error.

**Image checks (Delivery_Group 5).** `Image.open(BytesIO(data), formats=['PNG', 'JPEG'])` identifies the format from the content only (3.2); anything else raises and becomes 415. `Image.open` is lazy: it reads the header, so `im.size` is checked against Max_Image_Side (413) and Min_Image_Side (400) before `im.load()` decodes pixels (3.4). `Image.MAX_IMAGE_PIXELS` is set to Max_Image_Side² so Pillow's own decompression-bomb guard agrees with the setting. Then `ImageOps.exif_transpose`, transparency composited onto white with `Image.alpha_composite` on RGBA, conversion to RGB (3.6), and the Artwork_Fit (scale `max(538 / w, 806 / h)` with Lanczos, centre crop, as `fit_artwork` in `training/make_label.py` does; not imported). Every Pillow error class (`OSError`, `ValueError`, `SyntaxError`, `Image.DecompressionBombError`, `EOFError`) during decode maps to 415, so malformed bytes never give 500 (3.7).

**Logging (9.3).** uvicorn's access log is switched off (`--no-access-log`), because it writes client addresses and paths. The app writes one JSON line per Label_Request: `{"status": 200, "ms": 2310, "source": "sample", "upload_bytes": 0}`. Nothing else about a request is logged. Cloud Run's own platform request log (outside the container) still records each HTTP request; the README says so.

### Deploy_Commands (Requirement 12, draft for the README)

Kiro never runs these (12.6). The user runs them from the repository root with their own Google Cloud credentials. Region and project are placeholders.

PowerShell:

```powershell
git lfs install; git lfs pull
cd server
python -m pytest -q            # Server_Fixture_Tests and the rest; stop on failure
if ($LASTEXITCODE -ne 0) { Write-Error "Server tests failed: not deploying"; exit 1 }
gcloud run deploy tilemark-label `
  --source . `
  --region <REGION> `
  --min-instances 0 --max-instances 2 `
  --memory 2Gi --cpu 2 --cpu-boost `
  --concurrency 4 --timeout 120 `
  --allow-unauthenticated `
  --set-env-vars "^;^ALLOWED_ORIGINS=https://tiennguyentony.github.io,<SITE_ORIGIN>"
```

After task 31 (GitHub Pages removed) the last line becomes `--set-env-vars "ALLOWED_ORIGINS=<SITE_ORIGIN>"`.

bash: the same, with `python -m pytest -q || { echo "Server tests failed: not deploying"; exit 1; }` and `\` line ends.

- `--source .` sends `/server` to Cloud Build, which builds the Dockerfile there. `server/.gcloudignore` lists what to leave out (`tests/`, `.venv/`, `__pycache__/`, `.pytest_cache/`). It is needed because without it gcloud derives the ignore list from `.gitignore` files, and the root `.gitignore` ignores `*.onnx`.
- `--cpu-boost` gives extra CPU during start-up, which shortens the model hash and load in a cold start.
- Alternative for users with Docker: `docker build -t <REGION>-docker.pkg.dev/<PROJECT>/tilemark/label:<bundle_id> server`, `docker push …`, `gcloud run deploy tilemark-label --image … ` with the same flags. The test step stays first.
- `ALLOWED_ORIGINS` holds the production origins (11.4): the GitHub_Pages_Origin `https://tiennguyentony.github.io` until task 31, and the Site_Origin, the Vercel production URL `https://<project>.vercel.app` that the user reports at checkpoint 9; `<SITE_ORIGIN>` is the placeholder until then. Vercel preview origins are not included (R14, amended by decision 21).
- `gcloud --set-env-vars` splits on commas, so a comma-separated value needs gcloud's alternate delimiter: the leading `^;^` makes `;` the separator between variables and keeps the comma inside `ALLOWED_ORIGINS` (12.9; `gcloud topic escaping`). `server/app/config.py` splits the value on commas and trims each entry.
- After the first deploy the user sets `VITE_LABEL_SERVER_URL` to the Cloud Run URL in the Vercel project and redeploys the site.

### Web design

**Server_URL.** `import.meta.env.VITE_LABEL_SERVER_URL`, read once in `web/src/ui/create/config.ts`. Accepted values: an `https://` URL, or `http://localhost:<port>` for local development. Empty or invalid means "no Server_URL" (20.5). No Label_Server URL appears in source code (21.3); `web/.env.example` documents the variable with an empty value.

**Samples and previews (D11, approved 2026-11-29: six Samples).** The Sample_Folder `server/samples/` holds `sample-1.png` (byte-identical to the bundle's `embedder_fixtures/whole_label/artwork.png`, the default Sample, 5.5) and the bundle's `samples/sample_01.png` … `sample_05.png` and `samples/manifest.json`, copied unchanged with their names kept (5.1). All 5 Bundle_Samples were checked on 2026-11-29: 538 × 806, RGB; the training tool checked each with Product_IDs 1001 to 1003 (`samples/manifest.json`). The Label_Server lists only PNG files of Artwork_Size; `manifest.json` and every other non-PNG file are ignored and are not Samples (5.6). The Sample list is exactly `sample-1`, `sample_01` … `sample_05` (5.7). The Create_Screen must show previews even when the Label_Server is down, so the same 6 PNG files are copied unchanged to `web/public/samples/` (5.8; `manifest.json` is not needed there). A static list in `web/src/ui/create/samples.ts` names the 6 Samples, `sample-1` first. The Create_Screen offers the Samples that are both in that list and in the Health_Endpoint's `samples`; before the health answer arrives it shows the static list. A Sample added only on the server (5.3) is accepted by the server but appears in the web only after its preview is copied to `/web` too.

**Pre_Made_Labels (D18).** Master commits no pre-made label (`print/labels/` holds only a README that asks Tony to copy them there). `web/public/premade/<id>/label.png` and `label.json` for 1001, 1002, 1003 are copied byte-identical from `/training/export/demo-fixtures/synthetic/<id>/` and committed, because the offline fallback and the benchmark need them on the deployed site; they are app files, not fixtures. The rest of each demo-fixture folder (`NN_frame.png`, patches, `NN.json`) stays a git-ignored fixture. `web/src/ui/create/premade.ts` lists the three ids; name and `bundle_id` come from each `label.json`. Their `label.json` names `20261126-ba0ab4d`, the Reader_From_Bundle_ID, which Requirement 25.5 accepts.

**PNG decode for the Self_Check (16.1).** `createImageBitmap(blob, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' })`, drawn onto a canvas of the bitmap's size with smoothing off, then `getImageData`. The Marked_Label has no alpha, so the RGB values arrive unchanged. Risk: browsers with fingerprinting protection (Firefox `resistFingerprinting`, Brave) can add noise to `getImageData`; the Self_Check would then fail and retry. If that shows up, the alternative is the pure decoder `fast-png` 8.0.0 (MIT) in the browser. Not adopted now.

**Download (17.2, 17.3).** The browser keeps the response `Blob` and offers it through an object URL with `download="tilemark-<productId>-<bundleId>.png"`. The bytes are the server's, unchanged, so pHYs and the bundle `tEXt` chunk survive. The Bundle_ID comes from the response header `X-Tilemark-Bundle-Id` (exposed through `Access-Control-Expose-Headers`). For a Pre_Made_Label it comes from its `label.json` (`20261126-ba0ab4d`) and the bytes are the committed `label.png`.

**Full screen (17.4).** The Result_View puts the label `<img>` in a container and calls `container.requestFullscreen()`. CSS `object-fit: contain` keeps the aspect ratio, `image-rendering: pixelated` turns smoothing off.

**QR code (17.5, D10, R12 approved by decision 23).** Master already uses `qrcode` 1.5.4 (MIT) for the print QR sheet: `qrMatrix(text)` in `web/src/print/qrSheet.ts` returns the module matrix, and the sheet draws its own SVG. The Result_View reuses `qrMatrix` and draws an SVG in `web/src/ui/create/qr.ts`; `qrcode` moves from devDependencies to dependencies because it now ships in the browser bundle. Only `QRCode.create` is used, so its CLI dependencies are not bundled. Content: the Scanner_URL, `new URL(SCANNER_PATH, siteRoot()).href + formatFragment(id, name)`, with `SCANNER_PATH = 'scan/'` (D13, decision 22), one named constant defined only in `web/src/ui/create/config.ts` (17.7). From `<SITE_ORIGIN>/create/` this gives `<SITE_ORIGIN>/scan/#id=…&name=…`; from `https://tiennguyentony.github.io/ShadowCode/create/` it gives `https://tiennguyentony.github.io/ShadowCode/scan/#id=…&name=…`.

**Fragment survives to the Scan_Page (17.8).** The QR link only works if the `#id=…&name=…` part reaches the Scan_Page. A test checks, for a Vercel, a GitHub Pages and a localhost base, that the built Scanner_URL is `<site root>scan/` plus the Fragment and that `new URL(url).hash` parses back to the same id and name. A static test checks the Scan_Page entry (`web/scan/index.html`, `web/src/ui/scan.ts` and the modules they import), any `web/public/404.html`, and the `redirects` and `rewrites` of `/vercel.json`: no `location.replace`, `location.assign`, `location.href =`, `history.replaceState` or `history.pushState` call unless the same expression carries `location.hash`, and no Vercel redirect for `/scan`. `scan.ts` makes none of these calls. The Vercel `trailingSlash` redirect and the GitHub Pages directory redirect keep the hash because the browser carries it across a redirect. The test lists the files it checked. A comment at `SCANNER_PATH` and the README say that the Scan_Page route, and any redirect or base-path normalisation, must keep `location.hash`.

**Scan_Page (Requirement 19, D17, D20, decision 22).** A standalone page that scans one label and shows its product, with no race logic. The race page and its catalog stay unchanged.

- Entry: `web/scan/index.html` (video, a status block, hint, error and debug lines; script `../src/ui/scan.ts`), Vite input `scan` in `web/vite.config.ts`. A new multi-page entry, like `measure` and `race`, so the route is `scan/` on both hosts with no rewrite.
- Reader: `TILE_READER_SOURCE` from `web/src/race/readerSource.ts`, master's wrapper of `loadTileReader` (`createReader()` returns `createFrameReader({ contract, runReader })`, the 3-frame logit window). The module lives in `web/src/race/` but holds no race logic: it imports only `../reader/browser` and types from `./tileReader`. Reusing it keeps one `BUNDLE_ID` for both camera pages (the Bundle_Switch sets it once), and its `../models/` URL works from `scan/` as from `race/` on both hosts.
- Scanner: `createScanner(session.configuration)` with `session = sessionProducts(location.hash)`, built once per page load. The 2-in-a-row rule and the catalog check are master's, unchanged. Names come from `session.nameOf`: `PRODUCTS` names (from `config.ts`) for 1001 to 1003, the Fragment's name for the Fragment's ID.
- Camera and frames: the race page's camera code (`startCamera`, `nextVideoFrame`, `captureFrame`) is module-private in `web/src/ui/race.ts`, tied to that module's DOM elements and canvases, and importing `ui/race.ts` would run the race page. It is therefore not reusable without extraction. Extracting it into a shared module would change `ui/race.ts`, which decision 22 forbids, so `scan.ts` holds its own copy of about 45 lines (rear camera, ideal 1080 × 1920, `requestVideoFrameCallback` with `requestAnimationFrame` fallback, canvas `getImageData`). A later refactor may merge the two copies; this spec does not.
- Loop: one Reader and one Scanner per page load; per frame `scanner.push((await read(frame)).result)`; the Reader_Hint is shown as on the race page; a Shown_Product stays on screen as its name and `ID <Product_ID>` until another is shown (19.8). No product name, not even the Fragment's, appears before the Scanner confirms a read, and the page has no aim box (ui-design steering). Styles use only the variables of `web/src/ui/tokens.css`; that file and the `design/tilemark-design/` handoff do not exist on the Work_Branch yet (checked 2026-11-29), so task 18.9 stops and asks if they are still missing. The display text comes from the pure `web/src/ui/scanStatus.ts` (`scanStatusLines`), so it is unit-tested in Node.
- Imports of `scan.ts`: `../race/readerSource`, types from `../race/tileReader`, `../scanner/scanner`, `../sessionProducts`, `./scanStatus`. Never `../race/race`, `../race/qrText`, `../race/frameRate` or `./race` (19.9). No product name is typed in, so `race.isolation.test.ts`'s "names only in `config.ts`" rule holds for the new files too (checked by the Scan_Page test).

**Scan page size: small.** Files created or changed, with approximate line counts:

| File | Change | Lines (about) |
|---|---|---|
| `web/scan/index.html` | new | 35 |
| `web/src/ui/scan.ts` | new: wiring, camera and frame copy (45), loop, render | 130 |
| `web/src/ui/scanStatus.ts` | new, pure display text | 35 |
| `web/src/ui/__tests__/scan.test.ts` | new: status text, static imports, Vite input, no product names | 90 |
| `web/vite.config.ts` | changed: one `scan` input line | 1 |
| `web/src/ui/create/config.ts` | `SCANNER_PATH = 'scan/'` (file is new in task 17.1 anyway) | 0 extra |
| `web/src/__tests__/hosting.test.ts`, `scannerUrl.test.ts`, `isolation.test.ts` | list `scan/` files instead of race files | a few lines each |
| race files (`web/race/`, `web/src/ui/race.ts`, `web/src/race/**`) | none | 0 |

About 200 lines of non-test code, reusing `createScanner`, `TILE_READER_SOURCE` and `sessionProducts` (already planned in task 18.5). The one cost is the duplicated camera code. Task 18.7 re-checks this estimate before coding and stops for the user if a race file would have to change or the code grows well past it.

**Fallback: Read line on the race page (former R7, only if the user chooses it at task 18.7).** `web/src/ui/race.ts` builds `sessionProducts(location.hash)` once at start-up; `onStart` passes `session.configuration` to `createScanner` in place of `SCANNER_CONFIGURATION`. The Race_Catalog, the QR parser, the timers and the totals stay `PRODUCTS`. In `tilemarkLoop`, a Shown_Product outside the Race_Catalog is written to a new `<div id="read">` in `web/race/index.html` as "Read: <name> (<Product_ID>)". `SCANNER_PATH` becomes `'race/'` and task 22 checks the race entry. Smaller (about 15 changed lines) but it changes two race files and mixes a non-race read into the race screen. Not planned.

**Wake_Timeout, Label_Time and the waking-up state (D5, D12, approved 2026-11-29).**

- `WAKE_TIMEOUT_MS = 30_000 // unmeasured` in `web/src/ui/create/config.ts`, and the README states "Wake_Timeout 30 s (unmeasured)". Approved 2026-11-29. Basis: a Cloud Run cold start of a Python image of about 350 MB (Python slim, ORT, NumPy, Pillow and the 158 MB model) is estimated at 5 to 15 s including the model hash and load (unmeasured), and a warm label at 2 to 10 s (unmeasured).
- `WAKING_UP_AFTER_MS = 2_000` (the 2 seconds of Requirement 20.2).
- Rule once the Cold_Start_Time is measured (20.10): `Wake_Timeout = max(20 s, 2 × Cold_Start_Time)` rounded up to the next 5 s. The 20 s floor covers a warm label at the high estimate with margin. The README then records the measured Cold_Start_Time and its date, and the "unmeasured" marks are removed.
- `LABEL_TIME_MS = 20_000 // unmeasured` and `LABEL_REQUEST_TIMEOUT_MS = WAKE_TIMEOUT_MS + LABEL_TIME_MS` (50 s with the placeholders) in the same file; the README marks Label_Time "unmeasured" (20.11). Basis: the warm-label estimate of 2 to 10 s (unmeasured) with margin. Reason for the addition: the instance can go back to sleep while the page stays open, so a later Label_Request can meet a cold start followed by the marking itself. Label_Time is replaced only when the user reports a measured warm label time and says yes to the change.
- Detection: the Create_Screen sends `GET /health` when it opens (20.1), and starts loading the Reader_Core at the same time. Each request to the Label_Server has its own timer. The health request is aborted (`AbortController`) at Wake_Timeout and each Label_Request at Label_Request_Timeout.
- **Waking-up state (D12, approved 2026-11-29).** `web/src/ui/create/healthGate.ts` records whether the page is Health_Confirmed (a Health_Endpoint 200 has arrived since the page opened). Before that, a request pending for more than 2 s shows the "waking up" state with the explanation that the server starts on demand and a "skip the wait" button that opens the Pre_Made_Labels (20.2, 20.8). After that, a pending Label_Request shows "Making your label (attempt k of 3)" (16.9, 20.12), because a warm label also takes several seconds and "waking up" would be wrong.
- **Unreachable.** A health request with no answer within Wake_Timeout, a network error or a 5xx gives the unreachable state with the Pre_Made_Labels (20.3). A Label_Request with no answer within Label_Request_Timeout, a network error or a 5xx gives the same state, with the same state kind and the same offered Pre_Made_IDs (20.13). A unit test with fake timers and a fake `fetch` covers both paths.

**Product name.** Trimmed, then measured in Unicode code points (`[...name].length`), 1 to 60 (15.3). Names that are not well-formed UTF-16 (`String.prototype.isWellFormed()` false, a lone surrogate) are rejected with the same message, because `encodeURIComponent` throws on them. The name never leaves the browser except inside the QR code (15.7).

## Components and Interfaces

### Server (`/server`)

```
server/
  app/
    __init__.py
    config.py        Settings from env: ALLOWED_ORIGINS, TILEMARK_BUNDLE_DIR, SAMPLES_DIR; named limits
    model_check.py   stdlib only: contract values, LFS pointer test, bytes + SHA-256 check
    contract.py      load contract.json; check MESSAGE_BITS == 64, TILE_PX == 384
    pipeline.py      pure NumPy: cut_squares, paste_squares, to_input, to_u8, mark_artwork
    embedder.py      ORT session, run counter, asyncio.Lock
    layout.py        Label_Layout from label.json; surround from label.png; compose_label
    samples.py       load Sample_Folder at start-up: PNG files of Artwork_Size only; non-PNG files ignored
    png.py           encode_label_png (pHYs, tEXt)
    request.py       capped body read, in-memory multipart parse, validation -> LabelRequest | ApiError
    uploads.py       (Delivery_Group 5) sniff, header checks, decode, RGB, Artwork_Fit
    main.py          Starlette app, lifespan, routes, CORS, JSON errors, request log line
  models/20261129-0c5d0ac/   Server_Model_Copy (embedder.onnx via LFS)
  samples/                    Sample_Folder: sample-1.png, sample_01.png … sample_05.png, manifest.json (ignored)
  tests/
  Dockerfile  .dockerignore  .gcloudignore  requirements.txt  requirements-dev.txt  pytest.ini
```

Key functions (Python, type hints shortened):

```python
# config.py
MAX_UPLOAD_BYTES = 10 * 1024 * 1024
MAX_IMAGE_SIDE = 6000
MIN_IMAGE_SIDE = 64
MAX_BODY_BYTES = MAX_UPLOAD_BYTES + 64 * 1024
UPLOAD_DECODE_SLOTS = 1          # Delivery_Group 5; approved 2026-11-29
UPLOAD_SUPPORT = False           # True once Delivery_Group 5 ships
SAMPLE_ID_RE = r"^[a-z0-9_-]{1,64}$"   # approved 2026-11-29 (six Samples, underscore allowed)

# contract.py
def load_contract(bundle_dir: Path) -> Contract            # raises ContractError("MESSAGE_BITS is 63, must be 64")

# model_check.py
def check_embedder(bundle_dir: Path, contract: dict) -> None
    # raises ModelFileError naming file, expected and found bytes / sha256, or the LFS pointer case

# pipeline.py (pure, no ORT import)
def square_grid(w: int, h: int, tile: int) -> tuple[int, int]          # (rows, cols) = (ceil(h/T), ceil(w/T))
def cut_squares(art: u8[H, W, 3], tile: int) -> list[Square]          # Square = (row, col, u8[T, T, 3]); edge padding
def paste_squares(squares: list[Square], w: int, h: int, tile: int) -> u8[H, W, 3]
def to_input(square: u8[T, T, 3]) -> f32[1, 3, T, T]                  # value / 255, RGB, NCHW
def to_u8(marked: f32[1, 3, T, T]) -> u8[T, T, 3]                     # floor(clip(v,0,1)*255 + 0.5)
def mark_artwork(art, bits: f32[1, 64], run: Callable[[f32, f32], f32], tile: int) -> u8[H, W, 3]

# layout.py
@dataclass(frozen=True)
class LabelLayout: label_w: int; label_h: int; origin: tuple[int, int]; art_w: int; art_h: int
                   markers: tuple[MarkerBox, ...]; whole_tiles: tuple[tuple[int, int], ...]
def load_layout(label_json: Path, px_per_mm: float) -> LabelLayout
def load_surround(label_png: Path, layout: LabelLayout) -> u8[1144, 876, 3]   # checks size, white, markers
def compose_label(surround, marked_art, layout) -> u8[1144, 876, 3]           # copy, overwrite artwork rectangle

# request.py
@dataclass(frozen=True)
class LabelRequest: bits: f32[1, 64]; sample_id: str | None; artwork: bytes | None
async def read_label_request(request, upload_support: bool) -> LabelRequest   # raises ApiError(status, message, field)
def parse_bits(text: str, message_bits: int) -> f32[1, 64]                     # "^[01]{64}$"
```

HTTP interface:

| Route | Request | Success | Notes |
|---|---|---|---|
| `GET /health` | none | 200 `{"status": "ok", "bundle_id": "20261129-0c5d0ac", "samples": ["sample-1", "sample_01", "sample_02", "sample_03", "sample_04", "sample_05"], "uploads": false}` | served only after start-up completed (10.2) |
| `POST /label` | `multipart/form-data`: `bits` (64 characters `0`/`1`, Message index order) and exactly one of `sample_id` (text) or `artwork` (file, Delivery_Group 5) | 200 `image/png`, body = Marked_Label; headers `X-Tilemark-Bundle-Id`, `Cache-Control: no-store` | errors: JSON `{"error": "...", "field": "bits"}` |
| `OPTIONS *` | CORS preflight | handled by `CORSMiddleware` | normally not sent, see below |

**Request format (D7).** `multipart/form-data` is one of the three CORS-safelisted content types, so a `fetch` with a `FormData` body and no custom headers is a "simple" request and the browser sends no preflight. That saves one round trip on every label, and during a cold start the preflight would itself wait for the instance. The same format carries the upload in Delivery_Group 5, so there is one parser and one client call. JSON for Samples would need a preflight (`application/json` is not safelisted). `bits` is a 64-character string instead of 64 fields, so the 400 of 2.3 can name one field and the length check is a regex.

**Validation order in `POST /label`.** (1) body size → 413; (2) content type not `multipart/form-data` or unparseable body → 400; (3) `bits` → 400 naming `bits`; (4) `sample_id` and `artwork` both present or both missing → 400 naming both; (5) `artwork` present without Upload_Support → 400 "uploads are not supported"; (6) `sample_id` not matching `^[a-z0-9_-]{1,64}$` → 400, before any lookup; (7) unknown Sample_ID → 404 naming it. Samples are looked up in the in-memory dictionary built at start-up, never by joining a path from the request, so the request cannot reach the file system at all.

**CORS (11).** `CORSMiddleware(allow_origins=ALLOWED_ORIGINS, allow_methods=['GET', 'POST'], allow_headers=[], expose_headers=['X-Tilemark-Bundle-Id'], allow_credentials=False)`. `ALLOWED_ORIGINS` is a comma-separated env var; unset means an empty list (no browser origin allowed) and a warning in the log. For an allowed origin Starlette answers with `Access-Control-Allow-Origin: <that origin>` and `Vary: Origin`; for any other origin it adds no `Access-Control-Allow-Origin`. The app's own error responses pass through the middleware, so the browser can read the JSON error of a 4xx (15.8). A catch-all handler inside the app turns unexpected exceptions into a JSON 500, so 2.8 holds and the 500 also carries CORS headers.

**Dockerfile outline.**

```dockerfile
FROM python:3.12-slim
WORKDIR /srv
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY app/model_check.py app/model_check.py
COPY models/ models/
RUN python -m app.model_check models/20261129-0c5d0ac   # fails on an LFS pointer (12.2)
COPY samples/ samples/
COPY app/ app/
RUN useradd --uid 10001 --no-create-home tilemark
USER tilemark
ENV PORT=8080
CMD ["sh", "-c", "exec uvicorn app.main:app --host 0.0.0.0 --port ${PORT} --workers 1 --no-access-log"]
```

No secrets, keys or credentials in code, config or image (9.4); the only env var is `ALLOWED_ORIGINS`.

### Web (`/web`)

Files marked (master) exist and are reused; (changed) exist and get the change named; the rest are new.

```
vercel.json                       Vercel_Config (repository root)
.github/workflows/ci-web.yml      CI_Workflow (next to deploy-web.yml)
.github/workflows/deploy-web.yml  (master) GitHub Pages deploy, unchanged until task 31 deletes it
web/
  vite.config.ts                  (changed) inputs scan and create added; base './' unchanged
  create/index.html               Create_Route entry (meta tilemark-site-root "../")
  scan/index.html                 Scan_Page entry
  measure/index.html              (changed) meta tilemark-site-root "../", benchmark section
  race/index.html                 (master) unchanged
  public/models/20261129-0c5d0ac/ Web_Model_Copy: reader.onnx, contract.json (committed); fixtures/ (git-ignored)
  public/models/20261126-ba0ab4d/ (master) Old_Bundle copy, kept until the user confirms removal
  public/premade/1001..1003/      label.png, label.json (committed)
  public/samples/                 Sample_Previews: sample-1.png, sample_01.png … sample_05.png
  scripts/copy-bundle.mjs         (changed) bundle 20261129-0c5d0ac; copies contract.json, reader.onnx, fixtures/ only
  src/config.ts                   (master) PRODUCTS, SCANNER_CONFIGURATION, productName
  src/fragment.ts                 Fragment_Codec (pure, no imports)
  src/sessionProducts.ts          sessionProducts (pure; imports ./config, ./fragment)
  src/scanner/scanner.ts          (master) createScanner
  src/race/readerSource.ts        (changed by task 2 only) BUNDLE_ID '20261129-0c5d0ac'; also used by the Scan_Page
  src/reader/
    contract.ts    (changed) parseContract + optional embedding
    flatten.ts     (master) imageToInput, flatten
    onnx.ts        (master) createOnnxRunReader, EXECUTION_PROVIDERS
    browser.ts     (changed) loadTileReader + numThreads, multiThreaded, runReader
    logitWindow.ts (master) LogitWindow, meanOf, logitsToBits
    layout.ts      (master) LABEL_LAYOUT, WholeTile
    labelImage.ts  wholeTilePixels, wholeTileOrigins, cropTile, readWholeTiles
    runStats.ts    isMultiThreaded, defaultNumThreads
    __tests__/     (master tests) + webCopy, premade, premade.fixtures, contract.embedding, labelImage, runStats tests
  src/print/qrSheet.ts            (master) qrMatrix
  src/ui/
    race.ts            (master) unchanged
    scan.ts            Scan_Page: camera, TILE_READER_SOURCE, createScanner(sessionProducts(...).configuration)
    scanStatus.ts      scanStatusLines (pure): the Scan_Page's display text
    measure.ts         (changed) imports readerBench.ts
    siteRoot.ts        siteRootFrom (pure), siteRoot, modelUrl, premadeUrl
    benchStats.ts      benchStats (pure): runs, each, median, mean, min, max
    readerBench.ts     Reader_Benchmark section of the Measure_Page
    create/
      main.ts          page entry: wires DOM, crypto, fetch, Reader_Core
      config.ts        SELF_CHECK_THRESHOLD, MAX_CREATE_ATTEMPTS, WAKE_TIMEOUT_MS, WAKING_UP_AFTER_MS, LABEL_TIME_MS, LABEL_REQUEST_TIMEOUT_MS, MAX_PRODUCT_NAME_LENGTH, PRE_MADE_IDS, BUNDLE_ID, SCANNER_PATH, server URL
      healthGate.ts    Health_Confirmed state: "waking up" vs "Making your label (attempt k of 3)"
      productId.ts     pickProductId (pure)
      productName.ts   validateProductName (pure)
      createFlow.ts    runCreate (pure orchestration with injected dependencies)
      selfCheck.ts     selfCheck (pure, uses readWholeTiles)
      labelClient.ts   the only module that calls the Label_Server
      decodePng.ts     createImageBitmap -> RgbaFrame
      samples.ts  premade.ts  qr.ts  resultView.ts  createScreen.ts
      __tests__/
```

**Reader_Core** (`web/src/reader`, Requirement 13, D14). Master's reader, reused. Its pure files import only reader files, `../codec/message` and types from `onnxruntime-web`, and use no DOM or camera API (`reader.isolation.test.ts`); `browser.ts` is the one browser-only file. The existing signatures this spec relies on:

```ts
// master, unchanged
export interface RgbaFrame { readonly width: number; readonly height: number; readonly data: Uint8ClampedArray | Uint8Array } // types.ts
export type RunReader = (input: Float32Array) => Promise<Float32Array>                                              // types.ts
export function imageToInput(pixels: RgbaFrame): Float32Array                                                       // flatten.ts
export function createOnnxRunReader(ort: OrtLike, session: InferenceSession, contract: ReaderContract): RunReader   // onnx.ts
export const EXECUTION_PROVIDERS: readonly string[]  // ['webgpu', 'wasm']                                          // onnx.ts
export function meanOf(vectors: readonly ArrayLike<number>[]): Float32Array                                         // logitWindow.ts
export function logitsToBits(logits: ArrayLike<number>): Uint8Array                                                 // logitWindow.ts
export const LABEL_LAYOUT: LabelLayout   // wholeTiles: (row 0, col 0, 22 mm, 22 mm), (row 1, col 0, 22 mm, 72 mm)  // layout.ts

// contract.ts (changed): one optional field
export interface ReaderContract { /* master's fields */ readonly embedding: { pxPerMm: number; printDpi: number; tileMm: number } | null }

// browser.ts (changed): one option, three fields
export interface LoadOptions { executionProviders?: readonly ExecutionProvider[]; bundleId?: string; numThreads?: number }
export interface TileReaderSource {
  /* master: bundleId, standIn, contract, executionProvider, createReader() */
  readonly numThreads: number
  readonly multiThreaded: boolean
  readonly runReader: RunReader          // the chosen session, for single-tile reads
}

// runStats.ts (new, pure)
export function isMultiThreaded(provider: 'webgpu' | 'wasm', numThreads: number, crossOriginIsolated: boolean): boolean
export function defaultNumThreads(crossOriginIsolated: boolean, hardwareConcurrency: number): number  // isolated ? min(4, hc) : 1

// labelImage.ts (new, pure)
export function wholeTilePixels(layout: LabelLayout, pxPerMm: number): Array<{ row: number; col: number; x: number; y: number }>
export function wholeTileOrigins(art: { x: number; y: number; w: number; h: number }, tilePx: number): Array<[number, number]>
export function cropTile(label: RgbaFrame, x: number, y: number, size: number): RgbaFrame
export interface TileRead { row: number; col: number; x: number; y: number; logits: Float32Array; bits: Uint8Array; result: DecodeResult; ms: number }
export interface LabelRead { tiles: TileRead[]; logits: Float32Array; bits: Uint8Array; result: DecodeResult }
export function readWholeTiles(label: RgbaFrame, o: { contract: ReaderContract; runReader: RunReader; layout?: LabelLayout; now?: () => number }): Promise<LabelRead>
```

`loadTileReader` already tries one provider at a time with `executionProviders: [p]`, keeps the first that runs a blank input, and names `reader.onnx` and every provider's error when none works (13.11). The change sets `ort.env.wasm.numThreads` before the first session to `options.numThreads ?? defaultNumThreads(globalThis.crossOriginIsolated === true, navigator.hardwareConcurrency ?? 1)` and returns the three fields. The `wasmPaths` line stays exactly as `reader.isolation.test.ts` checks it.

`readWholeTiles` requires `contract.embedding` (it throws naming `embedding` for a contract without it, such as 20261126's). For each entry of `wholeTilePixels(layout, embedding.pxPerMm)` it crops `contract.tilePx` square pixels, calls `imageToInput` and `runReader` once (timed with `now`), and decodes the tile's bits on their own; then it averages the tile logits with `meanOf` and decodes the mean. For the Label_Layout the origins are (round(22 × 7.68), round(22 × 7.68)) = (169, 169) and (169, round(72 × 7.68)) = (169, 553) (16.3, 25.2). `wholeTileOrigins` gives the floor(w / T) × floor(h / T) squares fully inside any artwork rectangle (16.4); for the Label_Layout's artwork rectangle it gives the same two origins.

**Averaging (13.6, 13.7).** `meanOf` sums each index in double precision in input order and rounds once to float32. For the two Whole_Tiles of the Label_Layout, order does not matter, because IEEE addition of two values is commutative. For k copies of one float32 value x (k ≤ 8), every partial sum j × x is exact in double precision, so the mean is exactly x. The first plan's sorted `averageLogits` is not added (decision 11); a list of three or more tiles is not used by this spec.

**Create flow** (`web/src/ui/create/createFlow.ts`), pure with injected dependencies, so the retry rules are tested in Node:

```ts
export interface CreateDeps {
  nextU32(): number                                        // crypto.getRandomValues in the browser
  requestLabel(bits: Uint8Array, sampleId: string): Promise<LabelResponse>
  decodePng(png: Blob): Promise<RgbaFrame>
  reader: { contract: ReaderContract; runReader: RunReader }    // from the source loadTileReader returned
  onAttempt(k: number, of: number): void
}
export type CreateOutcome =
  | { kind: 'shown'; productId: number; png: Blob; label: RgbaFrame; bundleId: string; passed: number; attempts: number }
  | { kind: 'too-plain'; attempts: number }
  | { kind: 'client-error'; status: number; message: string }   // 4xx: show message, re-enable Create
  | { kind: 'unreachable'; reason: 'timeout' | 'network' | 'server-error' | 'no-server-url' }
export function runCreate(sampleId: string, deps: CreateDeps, cfg: CreateConfig): Promise<CreateOutcome>
```

`pickProductId(nextU32)` draws until the value is not in {0, 1001, 1002, 1003} and returns it unchanged (14.1 to 14.4). The bits come only from `encodeMessage` (14.5).

`selfCheck(label, reader, productId, threshold)` calls `readWholeTiles(label, reader)`, counts the tiles with `result?.id === productId`, and returns `{ passed, total, pass: passed >= threshold, tiles }` (each tile with its `ms`). `parseSelfCheckThreshold` rejects a value that is not an integer in [1, number of Whole_Tiles].

**Label client** (`labelClient.ts`): `checkHealth(serverUrl, timers)` and `requestLabel(serverUrl, bits, sampleId, timers)`. `checkHealth` calls `fetch` with an `AbortController` that fires at `WAKE_TIMEOUT_MS` and calls `onSlow()` after `WAKING_UP_AFTER_MS`. `requestLabel` builds a `FormData` (`bits`, `sample_id`, no custom headers) and calls `fetch` with an `AbortController` that fires at `LABEL_REQUEST_TIMEOUT_MS`. Both return `{ ok: true, … }` on success (`requestLabel`: `{ ok: true, png, bundleId }`), `{ ok: false, status, message }` for 4xx, or throw `Unreachable` with reason `timeout`, `network` or `server-error` for timeouts, network errors and 5xx.

**Fragment_Codec** (`web/src/fragment.ts`, Requirement 18). No imports. It sits beside `config.ts`, not in `web/src/ui`, because `sessionProducts.ts` imports it and neither is UI code (R13).

```ts
export function formatFragment(id: number, name: string): string   // '#id=<decimal>&name=<encodeURIComponent(name)>'; RangeError on invalid input
export function parseFragment(hash: string): { id: number; name: string } | null   // never throws
```

`parseFragment` strips one leading `#`, splits on `&`, splits each pair at the first `=`, and requires exactly one `id` and exactly one `name` (duplicates give `null`; other keys are ignored). `id` must match `^[1-9][0-9]{0,9}$` and be at most 4294967295. `name` is decoded with `decodeURIComponent` inside `try` (malformed escapes give `null`); the decoded name must be 1 to 60 code points. The name is not trimmed, so every name the formatter accepts parses back unchanged.

**Session scanner configuration** (`web/src/sessionProducts.ts`, Requirement 19, D17). The Fragment extends the existing catalog; there is no second catalog.

```ts
import { PRODUCTS, SCANNER_CONFIGURATION, productName, type Product } from './config'
import { parseFragment } from './fragment'
import type { ScannerConfiguration } from './scanner/scanner'

export interface SessionProducts {
  readonly configuration: ScannerConfiguration      // SCANNER_CONFIGURATION + the Fragment's Product_ID
  readonly fragmentProduct: Product | null
  nameOf(id: number): string | undefined           // productName(id) for PRODUCTS ids, else the Fragment name
}
export function sessionProducts(
  hash: string,
  base: { products: readonly Product[]; configuration: ScannerConfiguration } = { products: PRODUCTS, configuration: SCANNER_CONFIGURATION },
): SessionProducts
```

`configuration.productCatalog` is a new frozen `Set` of the base catalog's IDs plus the parsed Fragment's Product_ID, with 0 removed; `confirmationCount` is the base's (2). With no parsed Fragment the set holds exactly the base IDs. `createScanner` receives it unchanged, so the catalog check and the 2-in-a-row rule apply to the Fragment's ID like any other (19.5). Nothing is stored in `localStorage`, `sessionStorage` or IndexedDB (19.6). Why a separate module: `config.ts` may import only the Scanner types (`scanner.isolation.test.ts`), and `gen-print-pages.mjs` loads `config.ts` under Node type stripping, where an extension-less value import would fail (R13). `config.ts`, `scanner.ts` and their tests stay unchanged.

## Data Models

### Contract (subset the code reads)

```ts
interface Contract {
  bundle_id: string                      // '20261129-0c5d0ac'
  MESSAGE_BITS: 64                       // checked
  TILE_PX: 384                           // checked
  models: {
    reader: { file: 'reader.onnx'; bytes: number; sha256: string; input: { name: 'image'; shape: [1, 3, 384, 384] }; output: { name: 'logits'; shape: [1, 64] } }
    embedder: { file: 'embedder.onnx'; bytes: number; sha256: string; inputs: [{ name: 'tile' }, { name: 'bits' }]; output: { name: 'marked' } }
  }
  embedding: { px_per_mm: 7.68; print_dpi: 195.072; tile_mm: 50 }
  embedder_fixtures: { tolerance: { max_abs_diff_levels: 1; max_share_of_values_differing: 0.01 }; whole_label: { embedder_runs: 6; artwork_origin_px: [169, 169] } }
  reader_from: { bundle_id: '20261126-ba0ab4d' }
}
```

The server reads these fields from the same file with `json.load`. The web reads them through master's `parseContract` (`ReaderContract`: `bundleId`, `tilePx`, `messageBits`, `trainedPxPerTile`, `streamShortSide`, `framesAveraged`, `flatten`, `reader`) plus the optional `embedding` added by this spec; the web does not read `models.embedder`, `embedder_fixtures` or `reader_from` except in the Pre_Made_Label_Test, which reads `reader_from.bundle_id` from the JSON. Input and output names are read from the Contract, not typed into code.

### Label_Layout

Derived from `embedder_fixtures/whole_label/label.json` at start-up (server) and from `public/premade/<id>/label.json` (web tests), at PX_PER_MM = 7.68:

| Field | Value | From |
|---|---|---|
| label size | 876 × 1144 px | `label_mm` 114 × 149 × 7.68, rounded |
| artwork origin | (169, 169) | `artwork_origin_mm` 22 × 7.68 = 168.96 |
| artwork size | 538 × 806 px | `artwork_mm` 70 × 105 × 7.68 |
| Artwork_Squares | 2 columns × 3 rows = 6 Embedder runs | ceil(538 / 384), ceil(806 / 384) |
| Whole_Tiles | (row 0, col 0) at (169, 169); (row 1, col 0) at (169, 553) | floor(538 / 384) × floor(806 / 384) = 1 × 2 |
| markers (top-left, 108 px) | id 0 (30, 30), 1 (737, 30), 2 (737, 1006), 3 (30, 1006) | round(`tag_centres_mm` × 7.68) − 54 |

### Wire formats

```
POST /label
Content-Type: multipart/form-data; boundary=...
  bits       = "0000000000000000000000111110100101101000110100100111000111100000"   (64 chars, index 0 first)
  sample_id  = "sample-1"            | artwork = <file bytes>   (Delivery_Group 5)

200 OK
Content-Type: image/png
X-Tilemark-Bundle-Id: 20261129-0c5d0ac
Cache-Control: no-store
Access-Control-Allow-Origin: <SITE_ORIGIN>      (when the Origin is allowed)
Access-Control-Expose-Headers: X-Tilemark-Bundle-Id

4xx / 5xx
Content-Type: application/json
{"error": "bits must be 64 characters, each 0 or 1", "field": "bits"}
```

Bit i of the string is `bits[0][i]` of every Embedder run (2.7); the server converts `'0'`/`'1'` to float32 0.0/1.0.

### Web state

```ts
type CreateScreenState =
  | { kind: 'idle'; health: 'pending' | 'ok' | 'waking' | 'unreachable' }
  | { kind: 'working'; attempt: number; of: number }
  | { kind: 'result'; source: 'created' | 'pre-made'; productId: number; productName: string; png: Blob; bundleId: string }
  | { kind: 'too-plain' }
  | { kind: 'error'; message: string }
  | { kind: 'unreachable' }        // offers the Pre_Made_Labels
```

Named configuration values (one place, `web/src/ui/create/config.ts`; the server's in `server/app/config.py`):

| Name | Value | Status |
|---|---|---|
| `SELF_CHECK_THRESHOLD` | 2 (of 2 Whole_Tiles) | approved 2026-11-29 (D1), requirement 16.5 |
| `MAX_CREATE_ATTEMPTS` | 3 | requirement |
| `WAKE_TIMEOUT_MS` | 30,000, marked "unmeasured" | approved 2026-11-29 (D5), requirement 20.9 |
| `WAKING_UP_AFTER_MS` | 2,000 | requirement 20.2 |
| `LABEL_TIME_MS` | 20,000, marked "unmeasured" | approved 2026-11-29 (D12), requirement 20.11 |
| `LABEL_REQUEST_TIMEOUT_MS` | `WAKE_TIMEOUT_MS + LABEL_TIME_MS` (50,000 with the placeholders) | approved 2026-11-29 (D12), requirement 20.11 |
| `MAX_PRODUCT_NAME_LENGTH` | 60 code points | requirement |
| `MAX_UPLOAD_BYTES`, `MAX_IMAGE_SIDE`, `MIN_IMAGE_SIDE` | 10,485,760; 6000; 64 | requirement |
| `UPLOAD_DECODE_SLOTS` | 1 (Delivery_Group 5) | approved 2026-11-29 (D2), requirement 3.8 |
| `SAMPLE_ID_RE` (server) | `^[a-z0-9_-]{1,64}$` | approved 2026-11-29 (D11), requirement 2.6 |
| `SCANNER_PATH` | `'scan/'` | approved 2026-11-29 (D13, decision 22), requirement 17.7 |
| `PRE_MADE_IDS` | 1001, 1002, 1003 | requirement |
| `BUNDLE_ID` (create page) | `'20261129-0c5d0ac'` | Requirement 26; the race page and the Scan_Page use `BUNDLE_ID` in `readerSource.ts` |
| `ALLOWED_ORIGINS` (server env) | `https://tiennguyentony.github.io,<SITE_ORIGIN>` until task 31, then `<SITE_ORIGIN>` | decision 21, requirement 11.4 |
| Num_Threads | `min(4, hardwareConcurrency)` when isolated, else 1 (`defaultNumThreads` in `web/src/reader/runStats.ts`) | decision 17, requirement 24.4 |

### Self_Check_Threshold (D1, approved 2026-11-29: rule A, threshold 2)

Facts from the Contract (`verification.embedder.clean_single_read`): 247 of 256 held-out tiles decode on one clean read, p = 0.965 per tile, q = 0.035. Wrong-bit histogram {0: 87, 1: 84, 2: 45, 3: 19, 4: 12, 5: 8, 6: 1}: 9 tiles have 5 or 6 wrong bits, 1 or 2 over the 4 the BCH code corrects. The scanner later averages the logits of the label's tiles and of 3 frames, which is more forgiving than any single read.

Options, assuming tiles and attempts fail independently (each attempt uses a fresh Product_ID, so new bits and a new mark):

| Rule | Pass per attempt | Fail after 3 attempts | Expected server calls per Create |
|---|---|---|---|
| A: 2 of 2 Whole_Tiles decode on their own (threshold 2) | 0.965² = 0.931 | 0.069³ = 3.3 × 10⁻⁴ | 1.074 |
| B: ≥ 1 of 2 on their own and the 2-tile averaged read decodes | ≤ 1 − 0.035² = 0.9988 | ≈ 1.7 × 10⁻⁹ | 1.001 |
| C: ≥ 1 of 2 on their own (threshold 1) | 0.9988 | ≈ 1.7 × 10⁻⁹ | 1.001 |

**Approved 2026-11-29: rule A, Self_Check_Threshold = 2 of 2 Whole_Tiles.** Reasons:

- The product promise is a read from a partial view. A phone that sees only one Whole_Tile needs that tile to carry the message on its own. Rule A proves this for both tiles before print and camera add their losses; rules B and C let through a label with one tile at 5 or 6 wrong bits, which already fails on a clean read.
- The cost is small: about 7% of Create presses make a second server call, 0.5% a third.
- Rule A fits Requirement 16.6 as written (a count of passed Whole_Tiles). Rule B would need a requirement change, because it adds a condition on the averaged read.
- The bundle's evidence agrees: the 5 bundle samples × 3 Product_IDs give 30 Whole_Tile reads, all within 4 wrong bits (sample_04 reaches 4, the limit); the Pre_Made_Labels give 6 of 6 (above).

**Where the independence assumption fails.** Failures depend on the artwork: the 9 undecoded tiles are 9 specific labelgen seeds. For such artwork a fresh Product_ID rarely helps, and all 3 attempts fail together, which is when the "too plain" message of 16.8 appears. "Too plain" artwork looks like: large flat areas of one colour, little texture or edge detail, and especially large areas of pure white (255) or pure black (0). The Embedder's output is clipped to [0, 1] (its `Clip` operator; "already limited to the range" in the Contract), so in a saturated area half of the mark's up-and-down changes are cut off. A logo on a plain white background whose lower 50 mm tile (artwork rows 384 to 767) is almost empty is the typical case. The 2 sample artworks and the Samples in the bundle are busy generated labels and are not in this class.

**Requirement 25.4 (settled 2026-11-29).** 25.4 requires every Whole_Tile of each Pre_Made_Label to decode on its own, which is rule A. With rule A approved, 25.4 matches and needs no change. The measured pre-check above (wrong bits 0 to 2 per tile) suggests 25.4 passes.

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

These properties apply to this feature's pure logic: the codec glue, the server's cut/pad/paste pipeline, the Artwork_Fit, the reader input conversion and logit averaging (master's `imageToInput` and `meanOf`, tested here for the uses this spec makes of them), the Whole_Tile selection, the retry orchestration, the Fragment_Codec and `sessionProducts`. It does not apply to the model inference against fixtures, the HTTP wiring, CORS, hosting, the PNG surround equality against a fixed file, or the UI; those are covered by the integration, example and smoke tests in the Testing Strategy.

The property-test libraries are fast-check 4.10.2 (already a `/web` devDependency, MIT) under Vitest for `/web`, and a seeded NumPy RNG with `pytest.mark.parametrize` for `/server` (see D9). Each property test runs at least 100 generated cases and carries a tag of the form `Feature: create-label, Property <n>: <text>` (see the Testing Strategy for the exact format).

After the prework, redundant candidates were merged: the 6.3 "same positions" invariant is subsumed by the 6.5 cut/paste round-trip together with the 6.4 padding property; the 2.7 bit-placement claim is the forward direction of the 2.3 round-trip; 13.5 (threshold then decode) is covered by the averaging properties plus the codec's own round-trip. The remaining properties each add unique coverage.

### Property 1: bits string round-trips to the Embedder input

*For all* strings of exactly 64 characters each `'0'` or `'1'`, `parse_bits` returns a float32 array of shape [1, 64] whose value at [0][i] equals the i-th character as 0.0 or 1.0, and reading those values back as characters reproduces the string; *for all* other strings (any other length, or any character outside `{'0','1'}`) `parse_bits` raises an ApiError that names the `bits` field.

**Validates: Requirements 2.3, 2.7**

### Property 2: Sample_ID syntax gate

*For all* strings, the Label_Endpoint's Sample_ID check accepts the string if and only if it matches `^[a-z0-9_-]{1,64}$`, and a rejected string produces a 400 without any file-system access.

**Validates: Requirements 2.6**

### Property 3: square grid count and one run per square

*For all* artwork widths w and heights h in [1, Max_Image_Side], the number of Artwork_Squares equals ceil(w / TILE_PX) × ceil(h / TILE_PX), and `mark_artwork` invokes the Embedder run exactly that many times (counted with an injected run function).

**Validates: Requirements 6.1, 6.2**

### Property 4: edge padding clamps to the border pixel

*For all* artworks and all square positions (x, y), the padded Artwork_Square value equals the artwork pixel at column min(x, w − 1) and row min(y, h − 1).

**Validates: Requirements 6.4**

### Property 5: cut then paste reproduces the artwork

*For all* artworks of any size within the limits, cutting into Artwork_Squares and pasting them back at their positions, cropped to the artwork size, with no Embedder run, reproduces the artwork exactly.

**Validates: Requirements 6.3, 6.5**

### Property 6: 8-bit to input and back is the identity

*For all* 8-bit RGB squares, `to_u8(to_input(square))` equals the square, and `to_input` places channel c of the pixel at column j, row i at position [0][c][i][j] as value / 255 in NCHW RGB order.

**Validates: Requirements 6.7**

### Property 7: the label surround is preserved outside the artwork

*For all* marked artworks of Artwork_Size and all Message_Bits, `compose_label` produces a label equal to the loaded surround at every pixel outside the artwork rectangle (169, 169)–(707, 975), and equal to the marked artwork inside it.

**Validates: Requirements 7.6**

### Property 8: upload decoding never raises (Delivery_Group 5)

*For all* byte strings up to Max_Upload_Bytes submitted as an Uploaded_Artwork, the decode path returns either a decoded RGB image or a classified error (400, 413 or 415) and never raises an unhandled exception.

**Validates: Requirements 3.7**

### Property 9: Artwork_Fit size, scale and centre (Delivery_Group 5)

*For all* Uploaded_Artwork sizes (w, h) with w, h in [Min_Image_Side, Max_Image_Side], the Artwork_Fit produces an image of exactly 538 × 806, scales by max(538 / w, 806 / h), crops a region whose centre is within 1 px of the scaled picture's centre on each axis, and returns an input already 538 × 806 unchanged.

**Validates: Requirements 4.2, 4.3, 4.4, 4.5**

### Property 10: reader input index mapping

*For all* 384 × 384 RGBA tiles, `imageToInput` places the red, green and blue values of the pixel at column j, row i at [0][0][i][j], [0][1][i][j] and [0][2][i][j] respectively, each as the 8-bit value / 255, and drops the alpha channel.

**Validates: Requirements 13.2, 13.3**

### Property 11: averaging two tiles is order-independent

*For all* pairs (a, b) of 64-length float32 logit arrays, `meanOf([a, b])` equals `meanOf([b, a])`, and therefore `logitsToBits` returns the same bits.

**Validates: Requirements 13.6**

### Property 12: logit averaging is idempotent under repetition

*For all* 64-length float32 logit arrays x and all k in [1, 8], `meanOf` of the list holding x repeated k times equals x, and `logitsToBits` of it equals `logitsToBits(x)`.

**Validates: Requirements 13.5, 13.7**

### Property 13: Product_ID is always allowed and otherwise unchanged

*For all* sequences of random 32-bit values, `pickProductId` returns a value that is never the Reserved_ID and never a Pre_Made_ID; *for all* 32-bit values that are not in that set, it returns the value unchanged; and feeding forbidden values followed by an allowed value yields the allowed value.

**Validates: Requirements 14.2, 14.3, 14.4**

### Property 14: chosen Product_ID round-trips through the codec

*For all* Product_IDs chosen by `pickProductId`, `decodeMessage(encodeMessage(id))` returns that Product_ID.

**Validates: Requirements 14.6**

### Property 15: Whole_Tile selection count and containment

*For all* artwork widths w and heights h, `wholeTileOrigins` returns exactly floor(w / TILE_PX) × floor(h / TILE_PX) origins, each of which places a full TILE_PX × TILE_PX square inside the artwork; for the Label_Layout's artwork rectangle, and for `wholeTilePixels(LABEL_LAYOUT, 7.68)`, it returns (169, 169) and (169, 553).

**Validates: Requirements 16.3, 16.4**

### Property 16: self-check and retry decide show, retry and give-up

*For all* scripted sequences of per-tile decode outcomes across attempts, `runCreate` shows the Marked_Label exactly when some attempt has at least Self_Check_Threshold Whole_Tiles decoding to that attempt's Product_ID, starts a new attempt with a fresh Product_ID while attempts remain and the threshold is not met, and reports "too plain" only after Max_Create_Attempts attempts none of which met the threshold.

**Validates: Requirements 16.2, 16.6, 16.7**

### Property 17: Fragment round-trips

*For all* Product_IDs in [1, 2³² − 1] and all Product_Names of 1 to Max_Product_Name_Length code points, parsing the Fragment produced by `formatFragment` returns the same Product_ID and Product_Name.

**Validates: Requirements 18.2**

### Property 18: the Fragment parser is total

*For all* strings, `parseFragment` returns either a `{ id, name }` result or `null` and never throws.

**Validates: Requirements 18.5**

### Property 19: the Fragment only adds to the scanner catalog and never adds the Reserved_ID

*For all* base Scanner_Configurations and all hash strings, `sessionProducts(hash, base).configuration.productCatalog` contains every Product_ID of the base catalog except the Reserved_ID, never contains the Reserved_ID, equals the base catalog (minus the Reserved_ID) when the Fragment does not parse, and otherwise additionally contains the parsed Product_ID, whose `nameOf` is the parsed Product_Name unless the ID is in the base products; `confirmationCount` equals the base's, so a Scanner created with it reports the Fragment's Product_ID only on the second consecutive Decode_Result with that ID.

**Validates: Requirements 19.1, 19.2, 19.3, 19.4, 19.5**

## Error Handling

The Label_Endpoint answers every request with a Marked_Label or a JSON error, so no request ends without a response (2.8). The app wraps the route in a catch-all that turns any unexpected exception into a 500 with `{"error": "internal error"}` (no stack, no request content), and the CORS middleware wraps that, so even a 500 carries the CORS headers a browser needs to read it.

| Condition | Status | Body / effect | Requirement |
|---|---|---|---|
| `embedder.onnx` bytes or SHA-256 wrong at start-up | — | process exits, names file, expected and found; serves nothing | 1.5 |
| Contract MESSAGE_BITS ≠ 64 or TILE_PX ≠ 384 | — | process exits, names the value | 1.7 |
| `label.png` surround not 876×1144, or not white + markers outside the artwork | — | process exits (start-up check) | 7.3, 7.5 |
| `embedder.onnx` is a Git LFS pointer at build | — | Docker build fails, tells the user to run `git lfs pull` | 12.2 |
| Valid Label_Request | 200 | `image/png`, Marked_Label, `X-Tilemark-Bundle-Id` | 2.2 |
| `bits` wrong length or non-0/1 char | 400 | `{"error": "...", "field": "bits"}` | 2.3 |
| both `sample_id` and `artwork`, or neither | 400 | error naming both fields | 2.4 |
| `sample_id` fails `^[a-z0-9_-]{1,64}$` | 400 | before any lookup | 2.6 |
| unknown `sample_id` | 404 | names the Sample_ID | 2.5 |
| `artwork` present, Upload_Support off | 400 | "uploads are not supported" | 2.9 |
| body / upload over Max_Upload_Bytes | 413 | states Max_Upload_Bytes; stops reading | 3.1 |
| upload width or height over Max_Image_Side | 413 | states Max_Image_Side; no pixel decode | 3.4 |
| upload not PNG/JPEG, or undecodable | 415 | names accepted formats | 3.3, 3.7 |
| upload side under Min_Image_Side | 400 | states Min_Image_Side | 3.5 |
| unexpected server exception | 500 | `{"error": "internal error"}` | 2.8 |
| Label_Server 4xx (browser) | — | Create_Screen shows the response message, re-enables Create | 15.8 |
| health request: network error, 5xx, or no response within Wake_Timeout | — | Create_Screen shows unreachable, offers Pre_Made_Labels | 20.3 |
| Label_Request: network error, 5xx, or no response within Label_Request_Timeout | — | same unreachable state and same Pre_Made_Labels as the health path | 20.13 |
| no Server_URL in the build | — | Create_Screen treats the server as unreachable | 20.5 |
| `reader.onnx` fails to load on every provider | — | `loadTileReader` (master) throws "no execution provider could run reader.onnx (webgpu: …; wasm: …)" | 13.11 |
| contract without `embedding` given to `readWholeTiles`, or `px_per_mm × tile_mm ≠ TILE_PX` | — | error naming `embedding` / `embedding.px_per_mm` | 1.7 |
| any check of the Bundle_Switch fails | — | task restores its changed files, app stays on 20261126-ba0ab4d, user gets command and output | 26.4 |
| a COEP-blocked subresource on Vercel | — | the browser console names the URL; the hosting test keeps absolute subresource URLs out of the HTML entries | 24.7 |
| a Pre_Made_Label fails to decode, or names an unexpected `bundle_id` | — | test stops, reports label, decoded result and `bundle_id`; no workaround, no ship | 25.6 |
| a fixture file is missing (server or reader tests) | — | test fails naming the file, does not skip | 8.6, 13.9 |

Client-side, the Create_Screen disables Create while attempts run (15.6), re-enables it on a 4xx, and keeps the Reader_Core load error separate from the server state (scanning the Pre_Made_Labels still needs the reader).

## Testing Strategy

Dual approach: property tests (above) for universal logic, example and integration tests for fixed behaviour, external wiring and the UI. Fixture-backed tests read their paths from environment variables and **fail with the path in the message when a file is missing, never skip** (8.6, 13.9).

- `/web`: Vitest in Node, master's split (D18): `npm test` (`vitest.config.ts`) runs everything except `*.fixtures.test.ts` and needs only committed files; `npm run test:fixtures` (`vitest.fixtures.config.ts`, 120 s timeout) runs the Fixture_Tests. Property tests use fast-check (≥ 100 runs each). Reader_Check_1 (master's `reader.fixtures.test.ts`) and the Pre_Made_Label_Test run the real model through the Node build of `onnxruntime-web` on `wasm`, as master's `ortNode.ts` does. PNGs are decoded in Node with `pngjs` (master's devDependency, MIT).
- `/server`: pytest with Starlette's `TestClient` (httpx). Property tests use `numpy.random.default_rng(seed)` with a fixed seed and `@pytest.mark.parametrize` over ≥ 100 generated cases; the seed and case count are in the test so a failure reproduces. The Embedder runs through ONNX Runtime on CPU.

**D9 — why not Hypothesis.** Hypothesis is licensed MPL-2.0 (file-level copyleft). The tech steering requires MIT-compatible dependencies only. MPL-2.0 is a weak copyleft that many projects accept, but it is not MIT, and keeping to "MIT-compatible only" avoids a judgement call in a hackathon repo. The seeded-RNG approach gives the same universal-input coverage for these pure NumPy functions (sizes, pixel arrays, byte strings) with only NumPy (BSD) and pytest (MIT). It loses Hypothesis's shrinking; to compensate, each property test prints the failing seed and case index so a failure can be replayed. **Approved 2026-11-29**: seeded NumPy RNG with plain pytest, fixed seeds, at least 100 cases each, no Hypothesis and no MPL-2.0 dependency (Requirement 23.10).

### Per Delivery_Group

Each Delivery_Group must leave the Web_App building and all tests passing before the next starts (23.9).

**Bundle_Switch (task 2).**
- All existing tests on the new bundle: `npm test`, `npm run test:fixtures` (Reader_Check_1 in `reader.fixtures.test.ts` on the 20261129 `fixtures/`, the demo-fixture pipeline and layout tests, `bundle.fixtures.test.ts` with the limited copy set and no `embedder.onnx`), `npm run build` (26.2, 13.8, 1.2, 1.3, 1.9, 1.10).
- Only `tileReader.test.ts`'s pinned bundle ID and `bundle.fixtures.test.ts`'s copy-set comparison change (26.3).

**Delivery_Group 1 — Reader additions, Pre_Made_Labels and benchmark.**
- Properties 10, 11, 12, 15 (master's `imageToInput` mapping, `meanOf` order and repetition, Whole_Tile selection).
- Example: `webCopy.test.ts` — committed copies against `bundle-manifest.json`, `contract.json` SHA-256 pinned, no `embedder.onnx` under `web/public/` (1.3, 1.10, 25.1); `premade.fixtures.test.ts` — pre-made copies byte-identical to the demo fixtures (25.1).
- Integration (`npm test`): Pre_Made_Label_Test — `readWholeTiles` on 1001/1002/1003 `label.png` with the committed `reader.onnx`, each tile decodes to the id, `whole_tiles` equal `LABEL_LAYOUT.wholeTiles`, `bundle_id` ∈ {Bundle_ID, Reader_From_Bundle_ID} (25.2–25.6). Measured pre-check: wrong bits 0–2 per tile, all decode.
- Example: `parseContract` `embedding` block for 20261129, `null` for 20261126, errors naming the field (1.6, 1.7); master's `bundle.test.ts` keeps its MESSAGE_BITS and shape checks.
- Example: `isMultiThreaded` and `defaultNumThreads` truth table; `readWholeTiles` per-tile `ms` with a fake clock (13.12–13.14, 24.4).
- Example: `benchStats` median and mean on known odd and even lists, empty list rejected (24.5).
- Example: `siteRoot.test.ts` — `siteRootFrom`, `modelUrl` and `premadeUrl` under the GitHub Pages base `https://tiennguyentony.github.io/ShadowCode/measure/`, a Vercel base and a localhost base; `readerSource.ts`'s `../models/` rule from `race/` under both (24.12, D21). The benchmark page itself is checked by the user in `vite preview` and, after group 2, on the deployed site.

**Delivery_Group 2 — Vercel hosting.**
- Example: `hosting.test.ts` — `vercel.json` headers (COOP, COEP on `/(.*)`), `trailingSlash`, `outputDirectory`, immutable cache on `/models/(.*)`; `ci-web.yml` runs `npm test` and `npm run build` on push and pull request and deploys nothing (`deploy-web.yml` may still exist; task 31 adds "no Pages deploy workflow"); `base: './'` and no root-absolute site path in sources; no absolute subresource URL in the HTML entries (24.1, 24.2, 24.6, 24.7, 24.9, 24.10, 24.12).
- User check at checkpoint 9: on the deployed site `crossOriginIsolated` is true and the benchmark reports provider, Num_Threads, Multi_Threaded and median ms on a phone and a laptop (24.3, 24.5).

**Delivery_Group 3 — Label_Server with Samples.**
- Properties 1, 2, 3, 4, 5, 6, 7 (bits, Sample_ID gate, grid count, padding, cut/paste round-trip, 8-bit round-trip, surround preservation).
- Integration: Server_Fixture_Tests — Tile_Fixtures 01–03 within Embedder_Tolerance (8.1); Whole_Label_Fixture inside-tolerance, outside-equality and 6 runs (8.2–8.4), paths from the bundle or `TILEMARK_BUNDLE_SRC` (8.5), missing file fails (8.6). Measured: 1,160 of 1,300,884 values differ by 1 level (0.089%), outside equal, 6 runs.
- Example: start-up model check pass and fail (1.4, 1.5); contract value guard (1.7); `embedder.onnx` via LFS, Server_Model_Copy byte-identity (1.1, 1.8).
- Example: endpoint happy path and each 4xx/404 branch (2.2–2.6, 2.9, 4.7); 413/415 size branches (4.6 Sample size, 6.2 run count = 6); PNG has pHYs 7680 and the bundle `tEXt` (7.7) — measured with Pillow.
- Integration (robustness): Property-style over generated multipart field combinations that every request returns 200 or a 4xx/5xx with a JSON body (2.8).
- Example: Health_Endpoint shape and Sample list (10.1, 10.3); CORS header present for an allowed Origin and absent otherwise (11.2, 11.3).
- Example: the Sample list is exactly `sample-1`, `sample_01` … `sample_05`; `manifest.json` is not a Sample; an added 538 × 806 PNG becomes a Sample without code change; a PNG of another size is left out and logged; the Sample_Folder copies are byte-identical to the bundle files (5.1–5.3, 5.6, 5.7, 4.7).

**Delivery_Group 4 — Create_Screen, Self_Check, Result_View, Fragment, fallback.**
- Properties 13, 14, 16, 17, 18, 19 (Product_ID choice, codec round-trip, self-check/retry, Fragment round-trip, parser totality, Fragment added to the scanner catalog).
- Edge cases: Fragment bad-id and bad-name classes return null (18.3, 18.4).
- Example: the Scan_Page (`scan.test.ts`): `scanStatusLines` names a base product by its `config.ts` name and a Fragment product by its Fragment name; `scan.ts` imports only `../race/readerSource`, `../race/tileReader` types, `../scanner/scanner`, `../sessionProducts` and `./scanStatus`; `vite.config.ts` has the `scan` input; no product name in the new files (19.1, 19.8, 19.9). The race files are unchanged apart from task 2 and the user-approved `web/src/race/__tests__/licenses.test.ts` change that lists `qrcode` as a runtime dependency (R12) (checked at checkpoint 24), and master's scanner, config and race tests pass unchanged (19.5, 19.7).
- Example: Product_Name trim and 1–60 code-point validation (15.3, 15.4); download filename carries Product_ID and Bundle_ID (17.3); QR content is the Scanner_URL for the shown id/name (17.5); isolation test (like `message.isolation.test.ts`) that the scanning modules do not import `labelClient` (21.2), that `fragment.ts` imports nothing and `sessionProducts.ts` only `./config` and `./fragment` (18.6).
- Example: waking-up state after 2 s only before the page is Health_Confirmed, "skip the wait" offers Pre_Made_Labels (20.2, 20.8); after the first health 200 a slow Label_Request shows "Making your label (attempt k of 3)" (20.12); unreachable on health timeout/5xx/no-Server_URL offers Pre_Made_Labels (20.3, 20.5); Pre_Made_Label shown with its id, "pre-made" label and QR (20.6).
- Example (fake timers, fake `fetch`): `LABEL_REQUEST_TIMEOUT_MS === WAKE_TIMEOUT_MS + LABEL_TIME_MS`; a Label_Request pending at Wake_Timeout is not aborted, one pending at Label_Request_Timeout is aborted; a label-request timeout or network error gives the same unreachable state and the same Pre_Made_Labels as the health path; the health request aborts at Wake_Timeout (20.11, 20.13).
- Example: Sample_Previews byte-identical to the bundle files, `samples.ts` holds exactly the 6 ids with `sample-1` default (5.4, 5.5, 5.8).
- Example: the Scanner_URL is `<site root>scan/` plus the Fragment, for a Vercel, a GitHub Pages and a localhost base, and keeps it (`new URL(url).hash` parses back), `SCANNER_PATH` is defined only in `config.ts`, and the static check of the Scan_Page entry, any 404 page and the `vercel.json` redirects finds no hash-dropping navigation (17.7, 17.8, 24.12).

**Delivery_Group 5 — Uploads (optional).**
- Properties 8, 9 (upload decode never raises; Artwork_Fit size/scale/centre/identity).
- Example: 413 over Max_Upload_Bytes and streaming stop (3.1); 415 non-image and format sniffing from content (3.2, 3.3); 413 over Max_Image_Side before decode and 400 under Min_Image_Side (3.4, 3.5); EXIF orientation and transparency-onto-white (3.6); endpoint accepts an upload when Upload_Support is on (2.10); Create_Screen upload control labelled "experimental" and client-side size/type rejection (15.5, 15.9).

**User-gated: Pages_Removal (task 31, decision 21).**
- Example: `hosting.test.ts` additionally requires that no workflow uses `deploy-pages` or `upload-pages-artifact` or requests `pages: write`; the two-host URL tests stay (24.6, 24.11).

### Property test configuration

- Minimum 100 generated cases per property test.
- `/web`: `fc.assert(fc.property(...), { numRuns: 100 })`; generators cover unicode and reserved URL characters for names, varied array lengths for logit lists, and full 32-bit integers for ids.
- `/server`: a fixed seed per test, ≥ 100 parametrised cases; generators cover sizes across [64, 6000], random u8 pixel arrays, and random/truncated byte strings for the upload decoder.
- Each property test comment carries the tag `Feature: create-label, Property <n>: <text>` so a failure points back to this document.
- The existing Message_Codec property tests keep passing unchanged (23.7); create-label adds no change under `web/src/codec`.
