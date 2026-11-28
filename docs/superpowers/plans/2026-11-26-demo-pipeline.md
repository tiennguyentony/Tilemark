# Demo pipeline (training side) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the Claude Code side of the demo: a Python message encoder, a label maker that turns a picture and a product ID into a printable marked label with AprilTag corner markers, a reference scanner that reads phone photos of it, the bundle in `training/export/`, and the prompts that let Kiro build the web side.

**Architecture:** Three small scripts in `training/` on top of the existing models:
- `message.py`: the 64-bit format;
- `make_label.py`: layout, marking with `calibration_sheet.mark_label`, a self-check through `simulate.simulate_scan`;
- `scan_photo.py`: tags, homography, `geometry.flatten_from_corners`, `reader.onnx` through onnxruntime.

One shared layout module keeps the label maker and the scanner on the same numbers. Tests are a plain script, `demo_test.py`, in the style of `smoke_test.py` (no pytest in the venv).

**Tech Stack:** Python 3.12, PyTorch, Pillow, onnxruntime, opencv-python (new, Apache-2.0; for `cv2.aruco` tag generation and detection).

**Spec:** `docs/superpowers/specs/2026-11-26-demo-pipeline-design.md`

## Global Constraints

- Nothing under `/web`, `/print` or `.kiro` is written by this plan. The only files leaving `/training` are `training/export/20261126-ba0ab4d/` (bundle, copied unchanged) and `training/export/demo-fixtures/`. The prompts go in `docs/kiro-prompts/`.
- Message: 64 bits exactly as `docs/message-format.md`; must equal every clean test vector there.
- Tile: 50 mm = 384 px, so the label image is 7.68 px per mm (195.072 dpi).
- Artwork 70 x 105 mm (width x height) by default, centre-cropped; marked tile by tile from its top-left at alpha 0.30.
- Tags: AprilTag 36h11, IDs 0, 1, 2, 3 at top-left, top-right, bottom-right, bottom-left. Each is 14 mm including its black border, 4 mm clear of the artwork on both axes, on white.
- Trained camera range: 231 to 340 px per tile in a frame 1,080 px on its short side.
- Pass lines: self-check share of 3-frame reads with at most 4 wrong bits in the first 63 is at least 0.80. Paper test: at least 4 of 5 sets per label.
- Demo product IDs: 1001, 1002, 1003.
- Commits on branch `training/eye-model-loss` (or a new `training/demo-pipeline`); never on master; no push unless asked.

## Review Focus

1. **A picture smaller than the artwork at 195 dpi** (say 400 x 300 px) should be upscaled with a printed warning, not refused. Test in Task 2.
2. **A photo with only 3 tags visible** (finger over one): the scanner should say which tag is missing and exit 2, not crash or guess. Test in Task 3.
3. **A photo where the tile is outside 231 to 340 px**: the scanner should still read, but print "move closer" or "move farther". Test in Task 3.
4. **A product ID outside 1 to 2^32 - 1** (0, negative, too large): refused with a message naming the range. Test in Task 1.
5. **A label PDF printed with "fit to page"** changes the scale. The PDF page carries a 100 mm ruler line and "print at 100%"; `scan_photo.py` prints the measured mm per tile from the tags, so a mis-scaled print shows. Test in Task 2 (the ruler is drawn) and Task 3 (the scale report).

---

### Task 1: `message.py`, the 64-bit format

**Files:**
- Create: `training/message.py`
- Create: `training/demo_test.py`

**Interfaces:**
- Produces: `encode_message(product_id: int) -> list[int]` (64 ints, 0 or 1, index i is Message index i); `crc7(product_id: int) -> int`; `wrong_bits(bits, message) -> int` (count of mismatches in indices 0 to 62).

- [ ] **Step 1: Write the failing tests** in `demo_test.py`, as `check_message()`:
  - the six clean vectors of `docs/message-format.md`, parsed from the file between `<!-- tilemark-test-vectors:begin -->` and the end marker (columns Product_ID and Message bits), each equal to `encode_message(id)`;
  - `crc7(0) == 0x7F`, `crc7(1) == 0x76`, `crc7(2) == 0x6D`;
  - `encode_message(1001)[63] == 0`;
  - `encode_message(0)`, `encode_message(-1)` and `encode_message(2**32)` raise `ValueError` naming "1 to 4294967295". Product_ID 0 is reserved.

  A `main()` runs every `check_*` and prints PASS or FAIL per check, exit 1 on any failure.
- [ ] **Step 2: Run** `.venv/Scripts/python.exe demo_test.py`. Expected: FAIL, `No module named 'message'`.
- [ ] **Step 3: Implement** CRC-7 from the pseudocode in the format doc, then BCH parity as the remainder of `d(x) * x^24` divided by `g(x) = 0x1DB2777`, using integer polynomial long division. The parity's x^23 coefficient goes to index 39.
- [ ] **Step 4: Run** `demo_test.py`. Expected: `check_message PASS`.
- [ ] **Step 5: Commit** `feat(training): Python message encoder checked against the format's test vectors`.

### Task 2: `label_layout.py` and `make_label.py`

**Files:**
- Create: `training/label_layout.py`
- Create: `training/make_label.py`
- Modify: `training/demo_test.py` (add `check_layout`, `check_make_label`)
- Modify: `training/requirements.txt` (`opencv-python` under a `# make_label.py, scan_photo.py only` comment)
- Modify: `training/.gitignore` (add `labels/`)

**Interfaces:**
- Consumes: `encode_message`; `calibration_sheet.mark_label`, `quantise`, `_p95`; `simulate.simulate_scan`, `wrap_surface`; `geometry.flatten_random_patch`; `checkpoint.load_checkpoint`; `train.Trainer`.
- Produces:
  - `label_layout.Layout`, a frozen dataclass: `artwork_mm: tuple[float, float]`, `tag_mm = 14.0`, `gap_mm = 4.0`, `tile_mm = 50.0`.
  - Properties: `margin_mm` (= tag + gap + 4, the tag's outer quiet zone), `label_mm: tuple[float, float]`, `artwork_origin_mm`, `tag_centres_mm: dict[int, tuple[float, float]]`, `whole_tiles: list[tuple[int, int, float, float]]` (row, col, x, y), `to_json() -> dict`.
  - `PX_PER_MM = 384 / 50`.
  - `make_label.py` CLI: `--picture PATH --id INT --name TEXT --out DIR [--checkpoint PATH] [--config PATH] [--artwork-mm 70x105] [--alpha 0.3]`. It writes `label.png`, `label.pdf`, `label.json` and `selfcheck.txt` in `DIR`. Exit 0 on a passing self-check, 1 below 0.80.

- [ ] **Step 1: Write the failing tests:**
  - `check_layout`: for `Layout((70, 105))`, `label_mm == (114.0, 149.0)` (22 mm margins). The tag centres are 0: (11, 11), 1: (103, 11), 2: (103, 138) and 3: (11, 138). `whole_tiles` is (0, 0, 22, 22) and (1, 0, 22, 72). `Layout((40, 105))` raises `ValueError` ("at least one whole 50 mm tile").
  - `check_make_label`, CPU, on a 400 x 300 random-noise picture with `--checkpoint kept/eye_model/20261126-ba0ab4d/checkpoint/step_00140000.pt`:
    - `label.png` is round(114 × 7.68) × round(149 × 7.68) px and its DPI is 195.07 within 0.01;
    - `cv2.aruco` with `DICT_APRILTAG_36h11` finds IDs {0, 1, 2, 3} in it, with centres within 2 px of the layout's;
    - the pixels at the artwork are not white;
    - `label.json` has `product_id`, `message_bits` (64 chars, equal to `encode_message`), `bundle_id` "20261126-ba0ab4d" and the layout fields;
    - the stdout has the upscaling warning;
    - `label.pdf` exists, and its first page is A4 at 72 dpi (595 × 842 points) as Pillow writes it.
- [ ] **Step 2: Run** `demo_test.py`. Expected: FAIL on `check_layout`.
- [ ] **Step 3: Implement `label_layout.py`.** All in mm. The tag's black square spans centre ± 7 mm. The artwork origin is (margin, margin).
- [ ] **Step 4: Implement `make_label.py`:**
  - Load the picture as RGB. Scale it to cover the artwork in px (round(mm × 7.68)) with Lanczos, centre-crop, and print a warning if the scale is above 1.
  - Mark: `mark_label(trainer.embedder, artwork, bits, alpha)`, then `quantise((artwork + residual).clamp(0, 1))`.
  - Paste the marked artwork on a white canvas, and draw the tags from `cv2.aruco.generateImageMarker` resized with nearest neighbour to the tag's px size.
  - Save the PNG with `dpi=(195.072, 195.072)`.
  - The PDF is an A4 page at 195.072 dpi with the label at top-left plus 10 mm, a 100 mm ruler line, and the text "print at 100% (actual size): the line is 100 mm" and the product name and ID.
  - Self-check: for each whole tile, cut it from the marked artwork. Run 16 seeded scans of `simulate_scan(wrap_surface(tile, cfg.surface.repeat), cfg, max_strength, 3)`, each frame flattened with `flatten_random_patch` as in `acceptance.read_scans`. Average the logits over the 3 frames and count `wrong_bits <= 4`. Also report `_p95` of the artwork.
  - Config default `configs/runpod_eye.yaml` with `schedule.image_loss.follow_visibility.target=1.0`, LPIPS weight 0.
- [ ] **Step 5: Run** `demo_test.py`. Expected: every check PASS. Then run once by hand on a real photo with `--id 1001` and look at `label.png`.
- [ ] **Step 6: Commit** `feat(training): label maker with AprilTag corners and a simulated read-back`.

### Task 3: `scan_photo.py`, the reference scanner, and the bundle

**Files:**
- Create: `training/scan_photo.py`
- Modify: `training/demo_test.py` (add `check_flatten_contract`, `check_scan_synthetic`)
- Copy: `training/kept/eye_model/20261126-ba0ab4d/bundle/` to `training/export/20261126-ba0ab4d/` (unchanged; `sha256` of every file equal)

**Interfaces:**
- Consumes: `Layout`, `encode_message`, `wrong_bits`, `geometry.flatten_from_corners`.
- Produces:
  - `shrink(image: np.ndarray, short_px=1080) -> np.ndarray` (area averaging);
  - `find_tags(frame) -> dict[int, np.ndarray]` (centres, px);
  - `tile_corners(layout, tags) -> np.ndarray (T,4,2)` for every whole tile, in the order of `layout.whole_tiles` (changed on 2026-11-27; first written as the one tile nearest the artwork centre);
  - `read_patch(session, patch) -> np.ndarray (64,)` logits.
  - CLI: `scan_photo.py --label DIR --bundle export/20261126-ba0ab4d PHOTO [PHOTO ...] [--fixtures OUTDIR]`.
  - It prints, per photo: tags found, px per tile, the range note ("move closer" below 231, "move farther" above 340), mm per tile measured from the tags against 50, and wrong bits. Then it prints wrong bits for the logits averaged over all the photos given.
  - Exit codes: 0 when the average is within 4 wrong bits; 1 when it isn't; 2 when a photo lacks a tag (naming the missing IDs).

- [ ] **Step 1: Write the failing tests:**
  - `check_flatten_contract`: for each `fixtures/NN.json` of the bundle, `flatten_from_corners` of `NN_frame.png` with its corners equals `NN_patch.png` within 1 level in at least 99.99% of values, and onnxruntime on that patch gives `bits` equal to the fixture's `bits`.
  - `check_scan_synthetic`:
    - Take the `label.png` from Task 2's test with ID 1001 and render it into a 1080 × 1440 grey frame with a known homography: a 12-degree rotation, mild perspective, tile 290 px.
    - The scanner finds 4 tags, reports px per tile within 3 of 290, and gives corners within 1.5 px of the true ones.
    - It reports wrong bits ≤ 4, with exit 0.
    - Covering tag 2 with grey gives exit 2 and the output names "2".
    - A version scaled to tile 200 px prints "move closer".
- [ ] **Step 2: Run** `demo_test.py`. Expected: FAIL on `check_flatten_contract` (module missing).
- [ ] **Step 3: Implement `scan_photo.py`:**
  - `cv2.aruco.ArucoDetector` with `DICT_APRILTAG_36h11`; tag centre = mean of its 4 corners.
  - Fit the homography from the 4 layout tag centres (mm) to the frame centres (`cv2.getPerspectiveTransform`), then map the chosen tile's corners (mm) through it.
  - Flatten with `geometry.flatten_from_corners` on the float frame (0 to 1), then run onnxruntime CPU with `contract.json` `models.reader.input.name`.
  - `--fixtures` writes `NN_frame.png` (the shrunk frame), `NN.json` (corners, logits, bits, expected message, product_id) and `NN_patch.png`.
- [ ] **Step 4: Copy the bundle** with `shutil.copytree` and verify every file's sha256 against the source.
- [ ] **Step 5: Run** `demo_test.py`. Expected: all PASS.
- [ ] **Step 6: Commit** `feat(training): reference photo scanner and fixture writer`.

### Task 4: Kiro prompts

**Files:**
- Create: `docs/kiro-prompts/README.md` (the order to hand them over and what each produces)
- Create: `docs/kiro-prompts/1-steering-model-bundle.md`
- Create: `docs/kiro-prompts/2-spec-scanner.md`
- Create: `docs/kiro-prompts/3-spec-race.md`
- Create: `docs/kiro-prompts/4-spec-tile-reader.md`
- Create: `docs/kiro-prompts/5-hook-reader-fixtures.md`

**Interfaces:**
- Consumes: the layout numbers from `Layout((70, 105)).to_json()`, the bundle path, the fixtures path, `docs/model-contract.md` sections "The path of one frame" and "ONNX Runtime Web".

- [ ] **Step 1: Write each prompt** as text the user pastes into Kiro. Each prompt:
  - asks Kiro to create the spec (requirements, then design, then tasks) or the steering or hook file itself;
  - states the inputs by path and the numbers from the Global Constraints;
  - states the acceptance checks. For `tile-reader`, its tests run the fixtures in `training/export/demo-fixtures/`: corners within 1 px, patch within 1 level, identical bits, decoded product ID equal;
  - restates the boundaries: copy the bundle unchanged to `web/public/models/20261126-ba0ab4d/`, never write in `/training`, commits start with `web:`, work on a branch, log the session in `docs/kiro-log.md`.

  `2-spec-scanner.md` builds on `.kiro/specs/scanner/requirements.md` as it stands, with the catalog 1001, 1002 and 1003 and N = 2. `3-spec-race.md` covers:
  - the timer;
  - the QR mode, where the QR code holds the product ID as decimal text, read with `BarcodeDetector` or jsQR (MIT);
  - the Tilemark mode;
  - the results;
  - the A4 print page in `/print` for the three QR codes;
  - a page that lays out the three `label.png` files at exact size.
- [ ] **Step 2: Check** every number in the prompts against `Layout((70, 105)).to_json()` and `contract.json`, with a short script that greps the prompts for each value.
- [ ] **Step 3: Commit** `docs: Kiro prompts for the tile reader, scanner, race, steering and hook`.

### Task 5: The paper test (after the user prints)

**Files:**
- Modify: `docs/runs.md` (new section "Paper test")

- [ ] **Step 1:** The user supplies three pictures and names. Run `make_label.py` for IDs 1001, 1002 and 1003. All three self-checks pass, or the alpha is raised as the spec says.
- [ ] **Step 2:** The user prints the PDFs at 100% and checks the 100 mm line with a ruler. They take 5 sets of 3 photos per label at 20 to 28 cm.
- [ ] **Step 3:** Run `scan_photo.py` on each set. The test passes when at least 4 of the 5 sets per label read with 4 or fewer wrong bits. If it fails, remake at alpha 0.4, then 0.5.
- [ ] **Step 4:** Write fixtures from one passing set per label to `training/export/demo-fixtures/`. Record the results in `docs/runs.md`.
- [ ] **Step 5: Commit** `docs: paper test of the demo labels`.
