# Design Document: create-label

## Overview

Create-label adds three parts to the repository:

- a Python **Label_Server** in `/server` that marks a Sample (later an upload) with `embedder.onnx` and returns a Marked_Label PNG;
- a browser **Reader_Core** in `/web/src/reader` that reads 384 × 384 tiles with `reader.onnx`;
- the **Create_Screen** and **Result_View** in `/web/src/ui/create`, plus the Fragment_Codec and the Session_Catalog function.

Every model number comes from `contract.json` of bundle `20261129-0c5d0ac` (`contract_version` 3). The design was checked against the actual bundle files on 2026-11-29. Facts measured for this design are marked "measured"; estimates are marked "unmeasured".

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

### Decisions

The user approved the design on 2026-11-29 with the decisions listed at the top of `tasks.md`. This document was updated on 2026-11-29 to agree with them.

| # | Topic | Decision | Status |
|---|---|---|---|
| D1 | Self_Check_Threshold | 2 of 2 Whole_Tiles (rule A: both Whole_Tiles decode on their own) | Approved 2026-11-29 |
| D2 | Max_Concurrency and request timeout | `--concurrency 4`, `--timeout 120`, `UPLOAD_DECODE_SLOTS = 1` | Approved 2026-11-29 |
| D3 | Label surround | Start from the Whole_Label_Fixture's `label.png` and overwrite only the artwork rectangle. No OpenCV. | Decided (requested as "your call") |
| D4 | Cross-origin isolation | No COOP/COEP on GitHub Pages; WASM runs with 1 thread; `webgpu` is tried first; no coi-serviceworker in this spec. The Measure_Page gets a Reader_Benchmark (20 runs on one tile) and the scanner spec decides the hosting from its numbers. | Approved 2026-11-29 (coi-serviceworker not adopted) |
| D5 | Wake_Timeout | 30 s placeholder, "unmeasured"; set from the measured Cold_Start_Time when the user reports it | Approved 2026-11-29 |
| D6 | Web framework | Starlette + uvicorn (no FastAPI) | Decided |
| D7 | Label_Request format | `multipart/form-data` for Samples and uploads | Decided |
| D8 | `/create` route | Vite multi-page entry `web/create/index.html` (same pattern as `web/measure/index.html`) | Decided |
| D9 | Python property tests | Seeded NumPy RNG with plain parametrised pytest, ≥ 100 cases each; no Hypothesis (MPL-2.0) | Approved 2026-11-29 |
| D10 | QR library | `qrcode-generator` 2.0.4 (MIT, no dependencies) | Decided |
| D11 | Samples and previews | Six Samples: `sample-1` (default) plus the five Bundle_Samples `sample_01` … `sample_05`; `samples/manifest.json` copied too but not a Sample. Server and web copies byte-identical to the bundle files. | Approved 2026-11-29 (six Samples) |
| D12 | Waking-up state and label-request timeout | "Waking up" only until the page's first Health_Endpoint 200; after that "Making your label (attempt k of 3)". Health request aborts at Wake_Timeout; each Label_Request aborts at Label_Request_Timeout = Wake_Timeout + Label_Time (20 s placeholder, "unmeasured"); a label-request timeout or network failure offers the Pre_Made_Labels exactly like the unreachable health path. | Approved 2026-11-29, with the label-request timeout added |
| D13 | Scanner path in the QR code | `SCANNER_PATH = './'` (site root), one named value, interim until the scanner spec fixes its route; the Fragment must survive from the QR link to the scanner route | Approved 2026-11-29 (interim) |

## Architecture

```mermaid
flowchart LR
  subgraph Pages["GitHub Pages: https://tiennguyentony.github.io/ShadowCode/"]
    CS["Create_Screen<br/>web/src/ui/create"]
    RC["Reader_Core<br/>web/src/reader"]
    MC["Message_Codec<br/>web/src/codec"]
    FC["Fragment_Codec + Session_Catalog<br/>web/src/ui"]
    WMC["Web_Model_Copy<br/>public/models/20261129-0c5d0ac/<br/>reader.onnx, contract.json, fixtures/"]
    PM["Pre_Made_Labels<br/>public/premade/1001..1003/"]
    SP["Sample previews<br/>public/samples/ (6 PNG files)"]
    ORT["ORT wasm file<br/>public/ort/"]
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
```

Only `web/src/ui/create/labelClient.ts` talks to the Label_Server. The scanning modules (Reader_Core, Message_Codec, Fragment_Codec, Session_Catalog) never import it (Requirement 21.2), so scanning keeps working when the Label_Server is down.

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
    CS->>RC: read tile (169,169) and tile (169,553) separately
    RC-->>CS: per tile: logits, decode result, Run_Stats
    alt passed tiles >= Self_Check_Threshold
      CS->>V: Result_View (label, download, full screen, QR)
    else attempts left
      CS->>CS: next attempt with a fresh id
    end
  end
  CS->>V: "artwork too plain" message after 3 failed attempts
```

A status 4xx stops the loop and shows the server's message (15.8). A network error, a status 5xx or no response within Label_Request_Timeout (Wake_Timeout + Label_Time) stops the loop and shows the unreachable state with the Pre_Made_Labels, the same state as an unreachable health request (20.3, 20.13).

### Hosting and cross-origin isolation (Requirement 24)

The Web_App stays on GitHub Pages at the Site_Origin. GitHub Pages cannot send custom response headers, so it cannot send `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: require-corp`. Without them `crossOriginIsolated` is false, `SharedArrayBuffer` is unavailable, and ONNX Runtime Web's WASM backend runs with 1 thread.

What that means for time, against the targets of 100 ms per decode attempt and 500 ms per successful read:

| Step | Single-thread WASM | Source |
|---|---|---|
| Download `ort-wasm-simd-threaded.jsep.wasm` (29,520,971 bytes) and `reader.onnx` (8,324,600 bytes), first visit only | depends on the network; cached after that | file sizes measured |
| Create the Reader session | about 0.3 to 0.4 s, once per page | measured in Node |
| One Reader run on one 384 × 384 tile | about 200 ms on the laptop; slower on phones (unmeasured) | measured in Node |
| Self_Check (2 Reader runs) | about 0.4 s on the laptop | 2 × measured run |
| Scanner decode attempt (2 tiles per frame, as the tile-reader prompt describes) | about 0.4 s per attempt: **4 times the 100 ms target** | 2 × measured run |
| Successful read with Confirmation_Count 2 | at least 2 attempts, about 0.8 s: **over the 500 ms target** | 2 × the line above |

For the Self_Check the WASM time is small next to the server's marking time (seconds), so the Self_Check is not the bottleneck. For the later camera scanner, single-thread WASM misses both targets on the laptop. Two ways out exist:

1. **WebGPU (adopted).** The Reader_Core tries `webgpu` first when `navigator.gpu` exists and falls back to `wasm`. WebGPU needs no cross-origin isolation. `docs/model-contract.md` records that `reader.onnx` matches the fixtures on WebGPU in Chromium 156. Its time per run is unmeasured; the Reader_Core reports it in Run_Stats so it can be measured on the deployed site.
2. **coi-serviceworker (not adopted unless the user asks).** `coi-serviceworker` 0.1.7 (MIT) is a service worker that re-serves the site's own responses with COOP/COEP headers, which makes the page cross-origin isolated on GitHub Pages. Measured gain on the laptop: 2 threads 97 ms, 4 threads 57 ms per run. Trade-offs: the first visit reloads the page once after the worker installs; every cross-origin resource the page loads must then send CORP or CORS headers, so the Label_Server responses and any third-party resource need checking; a service worker adds a cache layer that can serve stale files after a deploy; it does not work in private windows of some browsers. **Approved 2026-11-29: not adopted in this spec.** The scanner spec decides the hosting (GitHub Pages as is, coi-serviceworker, or another host) from the Reader_Benchmark numbers below.

**Reader_Benchmark on the Measure_Page (Requirement 24.5, approved 2026-11-29).** The existing Measure_Page (`web/measure/index.html`, `web/src/ui/measure.ts`) gets a "Reader benchmark" section, with its logic in `web/src/ui/readerBench.ts` and the statistics in the pure `web/src/ui/benchStats.ts`. It works without camera access. Two buttons run the Reader_Core 20 times on `fixtures/01_patch.png` of the Web_Model_Copy, once with providers `['webgpu', 'wasm']` (WebGPU when available) and once with `['wasm']`, after session creation. It shows the session-create time, each run's ms, the median and mean, the Execution_Provider from Run_Stats, `numThreads`, `crossOriginIsolated`, `multiThreaded`, and whether the decoded Product_ID matches the fixture. The layout uses large monospace text, one value per line and no horizontal scroll, so the numbers can be read on a phone on the deployed site.

Run_Stats (Requirement 13.12 to 13.14) are returned with every Reader run: `ms` (from `performance.now()`), `provider` (`'webgpu'` or `'wasm'`, the provider whose session was actually created) and `multiThreaded`, which is true only when the provider is `wasm`, `numThreads` > 1 and `globalThis.crossOriginIsolated === true`. On GitHub Pages it is always false.

**WASM file serving.** The browser imports `onnxruntime-web/webgpu` (the export maps it to `dist/ort.webgpu.bundle.min.mjs`, which holds the WebGPU and WASM backends and no WebGL). That build loads one file at run time, `ort-wasm-simd-threaded.jsep.wasm`. `ort.env.wasm.wasmPaths` must be an absolute URL, because a relative path is resolved against the ort module, not the page (`docs/model-contract.md`). `web/vite.config.ts` uses `base: './'`, so the deployed site root `/ShadowCode/` is not known at build time. Solution:

- `web/scripts/copy-ort.mjs` copies `node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.jsep.wasm` to `web/public/ort/` before `dev` and `build` (`predev`, `prebuild` npm scripts). `web/public/ort/` is git-ignored; the file comes from the installed package version.
- Each HTML entry declares its depth below the site root: `<meta name="tilemark-site-root" content="./">` in `index.html`, `content="../"` in `create/index.html`. `siteRoot()` in `web/src/ui/siteRoot.ts` returns `new URL(meta.content, document.baseURI)`, which is `https://tiennguyentony.github.io/ShadowCode/` on the deployed site and `http://localhost:5173/` in `vite dev`.
- The UI sets `wasmPaths = new URL('ort/', siteRoot()).href` and the model URL `new URL('models/20261129-0c5d0ac/reader.onnx', siteRoot())`. Both are same-origin, so Requirement 21.1 holds.
- If Vite's dependency pre-bundling breaks ort's own `import.meta.url` lookups in `vite dev`, the task adds `optimizeDeps: { exclude: ['onnxruntime-web'] }`; the explicit `wasmPaths` makes the build independent of that.

### Routing for `/create` (Requirement 15.1)

`web/vite.config.ts` already builds two pages (`index.html` and `measure/index.html`). The Create_Screen becomes a third entry, `create: resolve(import.meta.dirname, 'create/index.html')`. Vite writes `dist/create/index.html`; GitHub Pages serves it at `/ShadowCode/create/` and redirects `/ShadowCode/create` to it. No 404.html redirect trick and no hash routing are needed, and the Fragment (`#id=…`) stays free for the scanner.

### Model file flow (Requirements 1, 12)

```mermaid
flowchart TD
  B["/training/export/20261129-0c5d0ac/ (git-ignored, read-only)"]
  B -->|"copy every file unchanged"| S["/server/models/20261129-0c5d0ac/<br/>embedder.onnx via Git LFS, rest plain git"]
  B -->|"copy reader.onnx, contract.json, fixtures/ unchanged"| W["/web/public/models/20261129-0c5d0ac/<br/>plain git, 8.3 MB model"]
  B -->|"copy embedder_fixtures/whole_label/artwork.png unchanged as sample-1.png;<br/>samples/sample_01..05.png and samples/manifest.json unchanged"| SS["/server/samples/"]
  B -->|"same 6 PNG files (no manifest.json)"| WS["/web/public/samples/"]
  D["/training/export/demo-fixtures/synthetic/1001..1003/<br/>label.png, label.json"] -->|"copy unchanged (named exception)"| P["/web/public/premade/1001..1003/"]
```

- **Git LFS.** The root `.gitattributes` already routes every file named `embedder.onnx` through LFS. Its comment is rewritten (Requirement 1.11) to say the LFS copy lives under `/server/models/<bundle_id>/` and that `/web/public/models/<bundle_id>/` holds no `embedder.onnx`.
- **`.gitignore`.** The root `.gitignore` ignores `*.onnx` except under `web/public/models/`. A line `!server/models/**/*.onnx` is added so the Server_Model_Copy can be committed. No checkpoint or dataset patterns change.
- **How the model file is obtained (README).** After a clone: `git lfs install` then `git lfs pull` fetches `embedder.onnx`. On Tony's machine the copy can also be made from `/training/export/20261129-0c5d0ac/` with a plain file copy; `server/app/model_check.py` then confirms bytes and SHA-256.
- **Start-up check.** The Label_Server checks `embedder.onnx` against `models.embedder.bytes` (158,392,907) and `models.embedder.sha256` before it loads the model (1.4, 1.5). Hashing 158 MB adds a fraction of a second to every cold start (unmeasured on Cloud Run).
- **Container build check (12.2).** The Dockerfile runs `python -m app.model_check models/20261129-0c5d0ac` right after copying the models. The check is stdlib-only. If the file starts with `version https://git-lfs.github.com/spec/v1`, the build fails with "embedder.onnx is a Git LFS pointer, not the model: run `git lfs install` and `git lfs pull`, then build again". Otherwise it compares bytes and SHA-256 with the Contract.
- **GitHub Actions.** `.github/workflows/deploy-web.yml` uses `actions/checkout@v7` without `lfs: true`, so `server/models/…/embedder.onnx` is checked out as a small pointer file and no LFS bandwidth is used. `/web` has no LFS files, so the web build is unaffected. The workflow needs one addition: `env: VITE_LABEL_SERVER_URL: ${{ vars.LABEL_SERVER_URL }}` on the build step, so the Server_URL comes from a repository variable (not a secret; it is a public URL). Until the variable is set the build has no Server_URL and the Create_Screen offers the Pre_Made_Labels (20.5).
- **Tests in CI.** `/training/export/` is git-ignored, so CI has no Model_Bundle. Every `/web` test therefore reads the committed copies in `/web`. The byte-identity checks against the Model_Bundle (1.1, 1.2, 1.10, 25.1) use a manifest of relative path, byte count and SHA-256 recorded from the Model_Bundle when the copy is made (`web/src/reader/__tests__/bundle-manifest.json`, `server/tests/bundle_manifest.json`; the manifests live outside the copy folders, so the copies stay byte-identical). When the Model_Bundle folder exists (path from `TILEMARK_BUNDLE_SRC`, default `../training/export/20261129-0c5d0ac` from `/web` or `/server`), the tests also compare against it directly. For `contract.json` the pinned SHA-256 is `4f4bf9a61127fcaa4865c851366e0099df94793db4c5e9063e968c99e12635a5`.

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
| One upload request at the limits (Delivery_Group 4): body 10 MiB, decoded 6000 × 6000 RGBA 144 MB, RGB 108 MB, EXIF transpose copy 108 MB, resize intermediates under 20 MB | about 390 MB peak | computed |

With uploads, 4 concurrent full-size decodes would need about 661 + 4 × 390 ≈ 2.2 GB, over the limit. Delivery_Group 4 therefore adds one more named setting, `UPLOAD_DECODE_SLOTS = 1`: a semaphore around decode and Artwork_Fit, so at most one large upload is decoded at a time. Peak with Max_Concurrency 4: about 661 + 390 + 3 × 15 ≈ 1.1 GB, leaving about 0.9 GB headroom. Without uploads (Delivery_Groups 2 and 3) 4 requests need under 0.75 GB.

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

The same reader is used in Delivery_Group 2, so an upload sent to a server without Upload_Support gets the 400 of 2.9 rather than a size error.

**Image checks (Delivery_Group 4).** `Image.open(BytesIO(data), formats=['PNG', 'JPEG'])` identifies the format from the content only (3.2); anything else raises and becomes 415. `Image.open` is lazy: it reads the header, so `im.size` is checked against Max_Image_Side (413) and Min_Image_Side (400) before `im.load()` decodes pixels (3.4). `Image.MAX_IMAGE_PIXELS` is set to Max_Image_Side² so Pillow's own decompression-bomb guard agrees with the setting. Then `ImageOps.exif_transpose`, transparency composited onto white with `Image.alpha_composite` on RGBA, conversion to RGB (3.6), and the Artwork_Fit (scale `max(538 / w, 806 / h)` with Lanczos, centre crop, as `fit_artwork` in `training/make_label.py` does; not imported). Every Pillow error class (`OSError`, `ValueError`, `SyntaxError`, `Image.DecompressionBombError`, `EOFError`) during decode maps to 415, so malformed bytes never give 500 (3.7).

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
  --set-env-vars "ALLOWED_ORIGINS=https://tiennguyentony.github.io"
```

bash: the same, with `python -m pytest -q || { echo "Server tests failed: not deploying"; exit 1; }` and `\` line ends.

- `--source .` sends `/server` to Cloud Build, which builds the Dockerfile there. `server/.gcloudignore` lists what to leave out (`tests/`, `.venv/`, `__pycache__/`, `.pytest_cache/`). It is needed because without it gcloud derives the ignore list from `.gitignore` files, and the root `.gitignore` ignores `*.onnx`.
- `--cpu-boost` gives extra CPU during start-up, which shortens the model hash and load in a cold start.
- Alternative for users with Docker: `docker build -t <REGION>-docker.pkg.dev/<PROJECT>/tilemark/label:<bundle_id> server`, `docker push …`, `gcloud run deploy tilemark-label --image … ` with the same flags. The test step stays first.
- `ALLOWED_ORIGINS` holds only the Site_Origin (11.4). An origin is scheme + host, so the `/ShadowCode/` path is not part of it.

### Web design

**Server_URL.** `import.meta.env.VITE_LABEL_SERVER_URL`, read once in `web/src/ui/create/config.ts`. Accepted values: an `https://` URL, or `http://localhost:<port>` for local development. Empty or invalid means "no Server_URL" (20.5). No Label_Server URL appears in source code (21.3); `web/.env.example` documents the variable with an empty value.

**Samples and previews (D11, approved 2026-11-29: six Samples).** The Sample_Folder `server/samples/` holds `sample-1.png` (byte-identical to the bundle's `embedder_fixtures/whole_label/artwork.png`, the default Sample, 5.5) and the bundle's `samples/sample_01.png` … `sample_05.png` and `samples/manifest.json`, copied unchanged with their names kept (5.1). All 5 Bundle_Samples were checked on 2026-11-29: 538 × 806, RGB; the training tool checked each with Product_IDs 1001 to 1003 (`samples/manifest.json`). The Label_Server lists only PNG files of Artwork_Size; `manifest.json` and every other non-PNG file are ignored and are not Samples (5.6). The Sample list is exactly `sample-1`, `sample_01` … `sample_05` (5.7). The Create_Screen must show previews even when the Label_Server is down, so the same 6 PNG files are copied unchanged to `web/public/samples/` (5.8; `manifest.json` is not needed there). A static list in `web/src/ui/create/samples.ts` names the 6 Samples, `sample-1` first. The Create_Screen offers the Samples that are both in that list and in the Health_Endpoint's `samples`; before the health answer arrives it shows the static list. A Sample added only on the server (5.3) is accepted by the server but appears in the web only after its preview is copied to `/web` too.

**Pre_Made_Labels.** `web/public/premade/<id>/label.png` and `label.json` for 1001, 1002, 1003, byte-identical to `/training/export/demo-fixtures/synthetic/<id>/`. `web/src/ui/create/premade.ts` lists the three ids; name and `bundle_id` come from each `label.json`.

**PNG decode for the Self_Check (16.1).** `createImageBitmap(blob, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' })`, drawn onto a canvas of the bitmap's size with smoothing off, then `getImageData`. The Marked_Label has no alpha, so the RGB values arrive unchanged. Risk: browsers with fingerprinting protection (Firefox `resistFingerprinting`, Brave) can add noise to `getImageData`; the Self_Check would then fail and retry. If that shows up, the alternative is the pure decoder `fast-png` 8.0.0 (MIT) in the browser. Not adopted now.

**Download (17.2, 17.3).** The browser keeps the response `Blob` and offers it through an object URL with `download="tilemark-<productId>-<bundleId>.png"`. The bytes are the server's, unchanged, so pHYs and the bundle `tEXt` chunk survive. The Bundle_ID comes from the response header `X-Tilemark-Bundle-Id` (exposed through `Access-Control-Expose-Headers`). For a Pre_Made_Label it comes from its `label.json` (`20261126-ba0ab4d`) and the bytes are the committed `label.png`.

**Full screen (17.4).** The Result_View puts the label `<img>` in a container and calls `container.requestFullscreen()`. CSS `object-fit: contain` keeps the aspect ratio, `image-rendering: pixelated` turns smoothing off.

**QR code (17.5, D10).** `qrcode-generator` 2.0.4 (MIT, no dependencies; the alternative `qrcode` 1.5.4 is also MIT but pulls in `pngjs`, `yargs` and `dijkstrajs`). Error correction level M, rendered as an SVG string. Content: the Scanner_URL, `new URL(SCANNER_PATH, siteRoot()).href + formatFragment(id, name)`. **Approved 2026-11-29 as interim (D13):** `SCANNER_PATH = './'`, the site root, until the scanner spec names its route. It is one named constant, defined only in `web/src/ui/create/config.ts` (17.7).

**Fragment survives to the scanner route (17.8).** The QR link only works if the `#id=…&name=…` part reaches the scanner page. A test checks that the built Scanner_URL ends with the Fragment and that `new URL(url).hash` parses back to the same id and name. A static test checks the site entry at `SCANNER_PATH` (`web/index.html`, `web/src/main.ts` and the modules they import) and any `web/public/404.html` or redirect script: no `location.replace`, `location.assign`, `location.href =`, `history.replaceState` or `history.pushState` call unless the same expression carries `location.hash`. The test lists the files it checked. A comment at `SCANNER_PATH` and the README state that the future scanner route, and any redirect or base-path normalisation, must keep `location.hash`.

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
    uploads.py       (Delivery_Group 4) sniff, header checks, decode, RGB, Artwork_Fit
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
UPLOAD_DECODE_SLOTS = 1          # Delivery_Group 4; approved 2026-11-29
UPLOAD_SUPPORT = False           # True once Delivery_Group 4 ships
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
| `POST /label` | `multipart/form-data`: `bits` (64 characters `0`/`1`, Message index order) and exactly one of `sample_id` (text) or `artwork` (file, Delivery_Group 4) | 200 `image/png`, body = Marked_Label; headers `X-Tilemark-Bundle-Id`, `Cache-Control: no-store` | errors: JSON `{"error": "...", "field": "bits"}` |
| `OPTIONS *` | CORS preflight | handled by `CORSMiddleware` | normally not sent, see below |

**Request format (D7).** `multipart/form-data` is one of the three CORS-safelisted content types, so a `fetch` with a `FormData` body and no custom headers is a "simple" request and the browser sends no preflight. That saves one round trip on every label, and during a cold start the preflight would itself wait for the instance. The same format carries the upload in Delivery_Group 4, so there is one parser and one client call. JSON for Samples would need a preflight (`application/json` is not safelisted). `bits` is a 64-character string instead of 64 fields, so the 400 of 2.3 can name one field and the length check is a regex.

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

```
web/
  create/index.html               Create_Route entry (meta tilemark-site-root "../")
  public/models/20261129-0c5d0ac/ Web_Model_Copy: reader.onnx, contract.json, fixtures/
  public/premade/1001..1003/      label.png, label.json
  public/samples/                 Sample_Previews: sample-1.png, sample_01.png … sample_05.png
  public/ort/                     git-ignored, filled by scripts/copy-ort.mjs
  scripts/copy-ort.mjs
  src/reader/
    contract.ts    Contract type, parseContract (checks 64 / 384)
    input.ts       imageToInput
    average.ts     averageLogits, logitsToBits
    tiles.ts       wholeTileOrigins, cropTile
    reader.ts      createReaderCore
    index.ts
    __tests__/
  src/ui/
    fragment.ts        Fragment_Codec (pure)
    sessionCatalog.ts  buildSessionCatalog (pure)
    siteRoot.ts
    benchStats.ts      benchStats (pure): runs, each, median, mean, min, max
    readerBench.ts     Reader_Benchmark section of the Measure_Page (imported by measure.ts)
    create/
      main.ts          page entry: wires DOM, crypto, fetch, Reader_Core
      config.ts        SELF_CHECK_THRESHOLD, MAX_CREATE_ATTEMPTS, WAKE_TIMEOUT_MS, WAKING_UP_AFTER_MS, LABEL_TIME_MS, LABEL_REQUEST_TIMEOUT_MS, MAX_PRODUCT_NAME_LENGTH, PRE_MADE_IDS, SCANNER_PATH, server URL
      healthGate.ts    Health_Confirmed state: "waking up" vs "Making your label (attempt k of 3)"
      productId.ts     pickProductId (pure)
      productName.ts   validateProductName (pure)
      createFlow.ts    runCreate (pure orchestration with injected dependencies)
      selfCheck.ts     selfCheck (pure, uses a TileReader)
      labelClient.ts   the only module that calls the Label_Server
      decodePng.ts     createImageBitmap -> Pixels
      samples.ts  premade.ts  qr.ts  resultView.ts  createScreen.ts
      __tests__/
```

**Reader_Core** (`web/src/reader`, Requirement 13). No imports from `/web/src/ui`, no DOM or camera APIs; it reads `globalThis.crossOriginIsolated` and `performance.now()`, which also exist in Node. The ORT module is passed in, so the browser passes `onnxruntime-web/webgpu` and the Node tests pass `onnxruntime-web` (its Node build, the one `docs/model-contract.md` measured).

```ts
export interface Pixels { width: number; height: number; data: Uint8Array | Uint8ClampedArray } // RGBA
export type Provider = 'webgpu' | 'wasm'
export interface RunStats { ms: number; provider: Provider; multiThreaded: boolean }
export interface TileRead { logits: Float32Array; bits: Uint8Array; decoded: DecodeResult; stats: RunStats }
export interface ReadResult { tiles: TileRead[]; logits: Float32Array; bits: Uint8Array; decoded: DecodeResult }

export interface ReaderCoreOptions {
  ort: OrtLike                       // the onnxruntime-web module
  model: Uint8Array | string         // bytes, or an absolute URL of reader.onnx
  contract: Contract                 // from parseContract
  providers: readonly Provider[]     // tried in order; UI: ['webgpu', 'wasm'] when navigator.gpu exists, else ['wasm']
  numThreads: number                 // UI: crossOriginIsolated ? min(4, hardwareConcurrency) : 1
  wasmPaths?: string                 // absolute URL prefix
}
export function createReaderCore(o: ReaderCoreOptions): Promise<ReaderCore>  // ReaderLoadError names file and providers tried
export interface ReaderCore {
  readonly contract: Contract
  readonly provider: Provider
  readTile(tile: Pixels): Promise<TileRead>                 // one run, decoded on its own
  readTiles(tiles: readonly Pixels[]): Promise<ReadResult>  // one run per tile, then averageLogits
}

export function parseContract(json: unknown): Contract       // ContractError names MESSAGE_BITS / TILE_PX value
export function imageToInput(p: Pixels): Float32Array        // throws unless width = height = TILE_PX
export function averageLogits(list: readonly Float32Array[]): Float32Array
export function logitsToBits(logits: Float32Array): Uint8Array   // bit i = logits[i] > 0 ? 1 : 0
export function wholeTileOrigins(art: { x: number; y: number; w: number; h: number }, tile: number): Array<[number, number]>
export function cropTile(label: Pixels, x: number, y: number, tile: number): Pixels
```

`createReaderCore` creates a session with `executionProviders: [p]` for each provider in turn and keeps the first that succeeds, so `provider` is the one actually used, not a silent ORT fallback. If all fail, `ReaderLoadError` names `reader.onnx` and the providers tried (13.11).

`averageLogits` is exactly order-independent (13.6): for each index i it collects the n values, sorts them, sums them in float64 and divides by n. Float addition is not associative, so summing in input order could change the last bit of a near-zero logit and flip a bit. Sorting first fixes the order. For k copies of one float32 value x (13.7), every partial sum j·x (j ≤ 8) is exact in float64, so the average is exactly x.

`wholeTileOrigins` returns the label-pixel origins of the floor(w / T) × floor(h / T) Artwork_Squares that lie fully inside the artwork, row by row: for the Label_Layout, (169, 169) and (169, 553) (16.3, 16.4). The Pre_Made_Label_Test computes the same positions from `whole_tiles` (25.2): (round(22 × 7.68), round(22 × 7.68)) = (169, 169) and (169, round(72 × 7.68)) = (169, 553).

**Create flow** (`web/src/ui/create/createFlow.ts`), pure with injected dependencies, so the retry rules are tested in Node:

```ts
export interface CreateDeps {
  nextU32(): number                                        // crypto.getRandomValues in the browser
  requestLabel(bits: Uint8Array, sampleId: string): Promise<LabelResponse>
  decodePng(png: Blob): Promise<Pixels>
  reader: Pick<ReaderCore, 'readTile'>
  onAttempt(k: number, of: number): void
}
export type CreateOutcome =
  | { kind: 'shown'; productId: number; png: Blob; label: Pixels; bundleId: string; passed: number; attempts: number }
  | { kind: 'too-plain'; attempts: number }
  | { kind: 'client-error'; status: number; message: string }   // 4xx: show message, re-enable Create
  | { kind: 'unreachable'; reason: 'timeout' | 'network' | 'server-error' | 'no-server-url' }
export function runCreate(sampleId: string, deps: CreateDeps, cfg: CreateConfig): Promise<CreateOutcome>
```

`pickProductId(nextU32)` draws until the value is not in {0, 1001, 1002, 1003} and returns it unchanged (14.1 to 14.4). The bits come only from `encodeMessage` (14.5).

`selfCheck(label, layout, reader, productId, threshold)` crops each Whole_Tile, calls `reader.readTile` for each, counts `decoded?.id === productId`, and returns `{ passed, total, pass: passed >= threshold, stats }`. `parseSelfCheckThreshold` rejects a value that is not an integer in [1, number of Whole_Tiles].

**Label client** (`labelClient.ts`): `checkHealth(serverUrl, timers)` and `requestLabel(serverUrl, bits, sampleId, timers)`. `checkHealth` calls `fetch` with an `AbortController` that fires at `WAKE_TIMEOUT_MS` and calls `onSlow()` after `WAKING_UP_AFTER_MS`. `requestLabel` builds a `FormData` (`bits`, `sample_id`, no custom headers) and calls `fetch` with an `AbortController` that fires at `LABEL_REQUEST_TIMEOUT_MS`. Both return `{ ok: true, … }` on success (`requestLabel`: `{ ok: true, png, bundleId }`), `{ ok: false, status, message }` for 4xx, or throw `Unreachable` with reason `timeout`, `network` or `server-error` for timeouts, network errors and 5xx.

**Fragment_Codec** (`web/src/ui/fragment.ts`, Requirement 18). No imports except types.

```ts
export function formatFragment(id: number, name: string): string   // '#id=<decimal>&name=<encodeURIComponent(name)>'; RangeError on invalid input
export function parseFragment(hash: string): { id: number; name: string } | null   // never throws
```

`parseFragment` strips one leading `#`, splits on `&`, splits each pair at the first `=`, and requires exactly one `id` and exactly one `name` (duplicates give `null`; other keys are ignored). `id` must match `^[1-9][0-9]{0,9}$` and be at most 4294967295. `name` is decoded with `decodeURIComponent` inside `try` (malformed escapes give `null`); the decoded name must be 1 to 60 code points. The name is not trimmed, so every name the formatter accepts parses back unchanged.

**Session_Catalog** (`web/src/ui/sessionCatalog.ts`, Requirement 19):

```ts
export type ProductCatalog = ReadonlyMap<number, string>     // Product_ID -> display name
export function buildSessionCatalog(base: ProductCatalog, hash: string): Map<number, string>
```

It copies `base`, adds the parsed Fragment's id with its name (replacing the base name if the id is already there), and deletes the Reserved_ID. It never touches `localStorage`, `sessionStorage` or IndexedDB (19.6). Confirmation_Count and the 2-in-a-row rule stay in the scanner and are not touched (19.5).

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

The server reads the same fields from the same file with `json.load`. Input and output names are read from the Contract, not typed into code.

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
  sample_id  = "sample-1"            | artwork = <file bytes>   (Delivery_Group 4)

200 OK
Content-Type: image/png
X-Tilemark-Bundle-Id: 20261129-0c5d0ac
Cache-Control: no-store
Access-Control-Allow-Origin: https://tiennguyentony.github.io      (when the Origin is allowed)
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
| `UPLOAD_DECODE_SLOTS` | 1 (Delivery_Group 4) | approved 2026-11-29 (D2), requirement 3.8 |
| `SAMPLE_ID_RE` (server) | `^[a-z0-9_-]{1,64}$` | approved 2026-11-29 (D11), requirement 2.6 |
| `SCANNER_PATH` | `'./'` (interim) | approved 2026-11-29 (D13), requirement 17.7 |
| `PRE_MADE_IDS` | 1001, 1002, 1003 | requirement |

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

These properties apply to this feature's pure logic: the codec glue, the server's cut/pad/paste pipeline, the Artwork_Fit, the reader input conversion and logit averaging, the retry orchestration, the Fragment_Codec and the Session_Catalog. It does not apply to the model inference against fixtures, the HTTP wiring, CORS, hosting, the PNG surround equality against a fixed file, or the UI; those are covered by the integration, example and smoke tests in the Testing Strategy.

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

### Property 8: upload decoding never raises (Delivery_Group 4)

*For all* byte strings up to Max_Upload_Bytes submitted as an Uploaded_Artwork, the decode path returns either a decoded RGB image or a classified error (400, 413 or 415) and never raises an unhandled exception.

**Validates: Requirements 3.7**

### Property 9: Artwork_Fit size, scale and centre (Delivery_Group 4)

*For all* Uploaded_Artwork sizes (w, h) with w, h in [Min_Image_Side, Max_Image_Side], the Artwork_Fit produces an image of exactly 538 × 806, scales by max(538 / w, 806 / h), crops a region whose centre is within 1 px of the scaled picture's centre on each axis, and returns an input already 538 × 806 unchanged.

**Validates: Requirements 4.2, 4.3, 4.4, 4.5**

### Property 10: reader input index mapping

*For all* 384 × 384 RGBA tiles, `imageToInput` places the red, green and blue values of the pixel at column j, row i at [0][0][i][j], [0][1][i][j] and [0][2][i][j] respectively, each as the 8-bit value / 255, and drops the alpha channel.

**Validates: Requirements 13.2, 13.3**

### Property 11: logit averaging is order-independent

*For all* lists of 64-length logit arrays and all permutations of such a list, `averageLogits` returns the same array, and therefore `logitsToBits` returns the same bits.

**Validates: Requirements 13.6**

### Property 12: logit averaging is idempotent under repetition

*For all* 64-length logit arrays x and all k in [1, 8], the averaged logits and the resulting bits for the list holding x once equal those for the list holding x repeated k times.

**Validates: Requirements 13.5, 13.7**

### Property 13: Product_ID is always allowed and otherwise unchanged

*For all* sequences of random 32-bit values, `pickProductId` returns a value that is never the Reserved_ID and never a Pre_Made_ID; *for all* 32-bit values that are not in that set, it returns the value unchanged; and feeding forbidden values followed by an allowed value yields the allowed value.

**Validates: Requirements 14.2, 14.3, 14.4**

### Property 14: chosen Product_ID round-trips through the codec

*For all* Product_IDs chosen by `pickProductId`, `decodeMessage(encodeMessage(id))` returns that Product_ID.

**Validates: Requirements 14.6**

### Property 15: Whole_Tile selection count and containment

*For all* artwork widths w and heights h, `wholeTileOrigins` returns exactly floor(w / TILE_PX) × floor(h / TILE_PX) origins, each of which places a full TILE_PX × TILE_PX square inside the artwork; for the Label_Layout it returns (169, 169) and (169, 553).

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

### Property 19: Session_Catalog adds only, keeps the base, and excludes the Reserved_ID

*For all* base Product_Catalogs and all hash strings, the Session_Catalog contains every Product_ID of the base catalog, never contains the Reserved_ID, equals the base catalog (minus the Reserved_ID) when the Fragment does not parse, and otherwise additionally contains the parsed Product_ID with the parsed Product_Name.

**Validates: Requirements 19.1, 19.2, 19.3, 19.4**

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
| `reader.onnx` fails to load on every provider | — | ReaderLoadError names the file and the providers tried | 13.11 |
| a Pre_Made_Label fails to decode, or names an unexpected `bundle_id` | — | test stops, reports label, decoded result and `bundle_id`; no workaround, no ship | 25.6 |
| a fixture file is missing (server or reader tests) | — | test fails naming the file, does not skip | 8.6, 13.9 |

Client-side, the Create_Screen disables Create while attempts run (15.6), re-enables it on a 4xx, and keeps the Reader_Core load error separate from the server state (scanning the Pre_Made_Labels still needs the reader).

## Testing Strategy

Dual approach: property tests (above) for universal logic, example and integration tests for fixed behaviour, external wiring and the UI. Fixture-backed tests read their paths from environment variables and **fail with the path in the message when a file is missing, never skip** (8.6, 13.9).

- `/web`: Vitest in Node (`vitest.config.ts` `environment: 'node'`). Property tests use fast-check (≥ 100 runs each). The Reader_Core and Pre_Made_Label tests run the real model through the Node build of `onnxruntime-web` on `wasm`, the backend `docs/model-contract.md` measured. PNG fixtures are decoded in Node with `pngjs` 7.0.0 (MIT).
- `/server`: pytest with Starlette's `TestClient` (httpx). Property tests use `numpy.random.default_rng(seed)` with a fixed seed and `@pytest.mark.parametrize` over ≥ 100 generated cases; the seed and case count are in the test so a failure reproduces. The Embedder runs through ONNX Runtime on CPU.

**D9 — why not Hypothesis.** Hypothesis is licensed MPL-2.0 (file-level copyleft). The tech steering requires MIT-compatible dependencies only. MPL-2.0 is a weak copyleft that many projects accept, but it is not MIT, and keeping to "MIT-compatible only" avoids a judgement call in a hackathon repo. The seeded-RNG approach gives the same universal-input coverage for these pure NumPy functions (sizes, pixel arrays, byte strings) with only NumPy (BSD) and pytest (MIT). It loses Hypothesis's shrinking; to compensate, each property test prints the failing seed and case index so a failure can be replayed. **Approved 2026-11-29**: seeded NumPy RNG with plain pytest, fixed seeds, at least 100 cases each, no Hypothesis and no MPL-2.0 dependency (Requirement 23.10).

### Per Delivery_Group

Each Delivery_Group must leave the Web_App building and all tests passing before the next starts (23.9).

**Delivery_Group 1 — Reader_Core and fixtures.**
- Properties 10, 11, 12, 15 (reader input mapping, averaging confluence and idempotence, Whole_Tile selection).
- Integration: Reader_Check_1 on Reader_Fixtures 01–05 (13.8); logit L / 1000 tolerance from the fixtures.
- Integration: Web_Copy_Test — `reader.onnx` bytes and SHA-256, `contract.json` byte-identity against the Contract and the manifest (1.9, 1.10); `embedder.onnx` absent from the Web_Model_Copy (1.3).
- Integration: Pre_Made_Label_Test — read the 2 Whole_Tiles of 1001/1002/1003 from `label.png` directly, decode to the id, check `bundle_id` ∈ {Bundle_ID, Reader_From_Bundle_ID}; byte-identity of the copies (25.1–25.6). Measured pre-check: wrong bits 0–2 per tile, all decode.
- Example: `parseContract` throws naming the value for MESSAGE_BITS ≠ 64 / TILE_PX ≠ 384 (1.7); ReaderLoadError names the file and providers (13.11).
- Example: Run_Stats fields present; `multiThreaded` false when not cross-origin isolated (13.12–13.14, 24.4).
- Example: `benchStats` median and mean on known odd and even lists, empty list rejected (24.5). The Reader_Benchmark page itself is checked by the user on the deployed site.

**Delivery_Group 2 — Label_Server with Samples.**
- Properties 1, 2, 3, 4, 5, 6, 7 (bits, Sample_ID gate, grid count, padding, cut/paste round-trip, 8-bit round-trip, surround preservation).
- Integration: Server_Fixture_Tests — Tile_Fixtures 01–03 within Embedder_Tolerance (8.1); Whole_Label_Fixture inside-tolerance, outside-equality and 6 runs (8.2–8.4), paths from the bundle or `TILEMARK_BUNDLE_SRC` (8.5), missing file fails (8.6). Measured: 1,160 of 1,300,884 values differ by 1 level (0.089%), outside equal, 6 runs.
- Example: start-up model check pass and fail (1.4, 1.5); contract value guard (1.7); `embedder.onnx` via LFS, Server_Model_Copy byte-identity (1.1, 1.8).
- Example: endpoint happy path and each 4xx/404 branch (2.2–2.6, 2.9, 4.7); 413/415 size branches (4.6 Sample size, 6.2 run count = 6); PNG has pHYs 7680 and the bundle `tEXt` (7.7) — measured with Pillow.
- Integration (robustness): Property-style over generated multipart field combinations that every request returns 200 or a 4xx/5xx with a JSON body (2.8).
- Example: Health_Endpoint shape and Sample list (10.1, 10.3); CORS header present for an allowed Origin and absent otherwise (11.2, 11.3).
- Example: the Sample list is exactly `sample-1`, `sample_01` … `sample_05`; `manifest.json` is not a Sample; an added 538 × 806 PNG becomes a Sample without code change; a PNG of another size is left out and logged; the Sample_Folder copies are byte-identical to the bundle files (5.1–5.3, 5.6, 5.7, 4.7).

**Delivery_Group 3 — Create_Screen, Self_Check, Result_View, Fragment, fallback.**
- Properties 13, 14, 16, 17, 18, 19 (Product_ID choice, codec round-trip, self-check/retry, Fragment round-trip, parser totality, Session_Catalog).
- Edge cases: Fragment bad-id and bad-name classes return null (18.3, 18.4).
- Example: Product_Name trim and 1–60 code-point validation (15.3, 15.4); download filename carries Product_ID and Bundle_ID (17.3); QR content is the Scanner_URL for the shown id/name (17.5); isolation test (like `message.isolation.test.ts`) that the scanning modules do not import `labelClient` (21.2) and that `fragment.ts` and `sessionCatalog.ts` import no UI/DOM/camera modules (18.6).
- Example: waking-up state after 2 s only before the page is Health_Confirmed, "skip the wait" offers Pre_Made_Labels (20.2, 20.8); after the first health 200 a slow Label_Request shows "Making your label (attempt k of 3)" (20.12); unreachable on health timeout/5xx/no-Server_URL offers Pre_Made_Labels (20.3, 20.5); Pre_Made_Label shown with its id, "pre-made" label and QR (20.6).
- Example (fake timers, fake `fetch`): `LABEL_REQUEST_TIMEOUT_MS === WAKE_TIMEOUT_MS + LABEL_TIME_MS`; a Label_Request pending at Wake_Timeout is not aborted, one pending at Label_Request_Timeout is aborted; a label-request timeout or network error gives the same unreachable state and the same Pre_Made_Labels as the health path; the health request aborts at Wake_Timeout (20.11, 20.13).
- Example: Sample_Previews byte-identical to the bundle files, `samples.ts` holds exactly the 6 ids with `sample-1` default (5.4, 5.5, 5.8).
- Example: the Scanner_URL keeps the Fragment (`new URL(url).hash` parses back), `SCANNER_PATH` is defined only in `config.ts`, and the static check of the site entry and any redirect finds no hash-dropping navigation (17.7, 17.8).

**Delivery_Group 4 — Uploads (optional).**
- Properties 8, 9 (upload decode never raises; Artwork_Fit size/scale/centre/identity).
- Example: 413 over Max_Upload_Bytes and streaming stop (3.1); 415 non-image and format sniffing from content (3.2, 3.3); 413 over Max_Image_Side before decode and 400 under Min_Image_Side (3.4, 3.5); EXIF orientation and transparency-onto-white (3.6); endpoint accepts an upload when Upload_Support is on (2.10); Create_Screen upload control labelled "experimental" and client-side size/type rejection (15.5, 15.9).

### Property test configuration

- Minimum 100 generated cases per property test.
- `/web`: `fc.assert(fc.property(...), { numRuns: 100 })`; generators cover unicode and reserved URL characters for names, varied array lengths for logit lists, and full 32-bit integers for ids.
- `/server`: a fixed seed per test, ≥ 100 parametrised cases; generators cover sizes across [64, 6000], random u8 pixel arrays, and random/truncated byte strings for the upload decoder.
- Each property test comment carries the tag `Feature: create-label, Property <n>: <text>` so a failure points back to this document.
- The existing Message_Codec property tests keep passing unchanged (23.7); create-label adds no change under `web/src/codec`.
