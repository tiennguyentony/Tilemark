# Demo pipeline: picture to label to scan to product (design)

Date: 2026-11-26. Status: draft for approval.

## Intent

For the Kiroween demo, show the whole journey working on real paper and a real
phone: a customer's picture becomes a label with their product code hidden in
it; the label is printed and stuck on a box; a phone scans the box and shows
the product. The demo itself stays the timed race from
`.kiro/steering/product.md`: three packages scanned by QR code (flip to find
it) against three scanned by Tilemark (any side), and Tilemark has to win.

## Decisions (the user's)

- Labels are made **beforehand on the laptop**, not live in a browser.
- The race stays.
- **Kiro builds everything in `/web` and `/print`.** Claude Code builds only in
  `/training` and hands over a model bundle plus a written prompt
  (`.kiro/steering/boundaries.md`).
- The scanner finds the tile with **printed corner markers**, not the locator.
- It is Kiroween: the app is built **with Kiro's own features** (specs,
  steering, hooks, the Kiro log), so the project shows Kiro building every
  part a user touches. The claim is that, not that it could not be done
  without Kiro.
- If the printed label does not read with a real phone, a **stronger, more
  visible mark is acceptable** for the demo (alpha 0.3, then 0.4, then 0.5).
- The real-photo test cases go in **`training/export/demo-fixtures/`**, a
  folder Kiro may read for testing only. The label layout numbers go into the
  Kiro prompts as text.

## Goals

1. `training/make_label.py`: picture + product ID in, print-ready label out,
   with a self-check that the label reads back in simulation.
2. `training/scan_photo.py`: a reference scanner in Python that reads a phone
   photo of a printed label the way the web scanner will. It is the first test
   of the neural mark on real paper and a real camera, and it gives Kiro
   fixtures with known answers.
3. The eye-model bundle (`20261126-ba0ab4d`) in `training/export/`, where the
   boundary rules say bundles land.
4. A prompt for Kiro that is enough to build the scanner and the race without
   reading `/training`.

## Non-goals

- Making labels in the browser, or exporting the 40M-parameter embedder.
- Reading from a bare patch of the box without markers (the locator path). It
  can come back later as a second mode behind the same screen.
- Calibrating the visibility target, or more training.

## Anti-goals

- A wrong product shown in the race. The scanner keeps the catalog check and
  the two-in-a-row confirmation from `.kiro/specs/scanner/requirements.md`.
- Any file under `/web` or `/print` written by Claude Code.

## Approaches considered (how the scanner finds the tile)

| | Trade-off | |
|---|---|---|
| Corner markers on the label | Reliable, classical image processing, no training; the whole label must be in view, so every side of a box gets a label | **Chosen** |
| Locator plus a search over angle and size | Keeps "any part of the box", but unmeasured; the locator's median error is 9.5 reader px against the reader's 3 | Later, if time allows |
| Train the locator further | Its held-out error plateaued from step 89,000 to 97,000 | Dropped |

## The label

All sizes on paper. The trained scale is fixed: one tile is 50 mm and 384
pixels, so the label image is 7.68 px per mm (195.07 dpi).

```
+--------------------------------------------+
| [tag 0]                          [tag 1]   |   white margin
|        +--------------------------+        |
|        |                          |        |
|        |   artwork, marked tile   |        |
|        |   by tile from its top   |        |
|        |   left corner            |        |
|        |                          |        |
|        +--------------------------+        |
| [tag 3]                          [tag 2]   |
+--------------------------------------------+
```

- **Artwork.** The customer's picture, scaled to cover 70 x 105 mm (width x
  height) and centre-cropped to exactly that, so **every label has the same
  layout** and the scanner needs one geometry for all products. That holds two
  whole 50 mm tiles, one above the other; the strip below and to the right
  is marked but not read. The size is a setting (`--artwork-mm 70x105`),
  kept the same for all labels of one demo. Marked tile by tile from
  the artwork's top-left corner with `calibration_sheet.mark_label` at alpha
  0.30 (the trained strength), all tiles carrying the same 64-bit message.
  Saved as 8-bit PNG (`quantise`).
- **Message.** The 64 bits of `/docs/message-format.md`: product ID, CRC-7,
  BCH(63,39) parity, spare 0. A Python encoder in `training/message.py`, checked
  against every test vector in that document.
- **Markers.** AprilTag 36h11, IDs 0, 1, 2, 3 at top-left, top-right,
  bottom-right, bottom-left, 14 mm wide (black border included), each 4 mm
  clear of the artwork on both axes, on white. Unique IDs tell the scanner
  which way up the label is, so it reads once, not four times. 36h11 is in
  both OpenCV (`cv2.aruco.DICT_APRILTAG_36h11`) and js-aruco2, so the browser
  has a choice of library.
- **Size check.** With the defaults the label is about 110 mm wide. The phone
  sees 159 mm (at 20 cm) to 234 mm (at 28 cm) across a 1,080 px portrait
  stream (`contract.json`, `camera`), so the whole label fits across the
  trained distance range.
- **Outputs**, in `training/labels/<name>/` (git-ignored):
  - `label.png` at 195.07 dpi (the DPI is written in the file);
  - `label.pdf`, one A4 page, the label at exact size, to print at 100 percent;
  - `label.json` (below);
  - `selfcheck.txt`.

`label.json` holds everything the scanner needs, in millimetres, origin at
the top-left corner of the printed label, x right, y down:

```json
{
  "product_id": 1001,
  "message_bits": "0101...",
  "tile_mm": 50,
  "artwork_mm": {"x": 22, "y": 22, "width": 70, "height": 105},
  "tiles": [{"row": 0, "col": 0, "x": 22, "y": 22}, {"row": 1, "col": 0, "x": 22, "y": 72}],
  "markers": {"family": "tag36h11", "size_mm": 14,
              "centres_mm": {"0": [11, 11], "1": [103, 11], "2": [103, 138], "3": [11, 138]}},
  "bundle_id": "20261126-ba0ab4d", "alpha": 0.3
}
```

(The numbers are examples; the tool writes the real ones.) `tiles` lists the
whole tiles only; partial tiles at the right and bottom edges are marked too,
but are not to be read.

**Self-check.** Each whole tile is read through the training camera
simulation, 3 frames averaged as the contract says, 16 times. The tool prints
the share of reads with at most 4 wrong bits among the first 63, and fails
(exit code 1) under 0.80, the acceptance pass line. It also prints the most
visible window's masked visibility, as the label sheets do.

## The reference scanner (`scan_photo.py`)

Given a photo and the label's `label.json`:

0. Photos are camera-app stills. Each is first shrunk (area averaging) to
   1,080 px on its short side, the width of the scanner's video stream, so
   the tile lands in the trained 231 to 340 px range at 20 to 28 cm. The
   shrunk frame is what the fixture stores and what Kiro's scanner is fed.
1. Detect the four tags with `cv2.aruco` and take their centres.
2. Fit the homography from label millimetres to photo pixels with the four
   centres.
3. For every whole tile (two with the default artwork), push its four
   corners through the homography: these are the flatten corners, in the
   contract's order (top-left, top-right, bottom-right, bottom-left).
4. Report the tile size in photo pixels, the mean over the tiles. The trained
   range is 231 to 340 px per tile at a 1,080 px wide stream; outside it, say
   so.
5. Flatten each tile to 384 x 384 exactly as `contract.json` `flatten` says
   and run `reader.onnx` with onnxruntime on each. The frame's logits are the
   mean of the tiles' logits; threshold them at 0.
6. Compare the 64 bits with the label's message: wrong bits among the first
   63, and whether that is within the BCH limit of 4.
7. Save each tile's corners, patch PNG and logits, and the frame's logits, as
   a fixture for Kiro.

Several photos of one label (say 3 from a hand-held scan) can be given at
once; their frame logits are averaged before step 6, as the app will.

**The paper test.** Print the three labels, then for each label take 5
hand-held sets of 3 photos at 20 to 28 cm. It passes when at least 4 of the 5
sets per label read within the BCH limit. If it fails, remake the labels at
alpha 0.4, then 0.5, and test again. Fixtures from a passing set (frame,
corners, patch, logits, expected bits, product ID) go to
`training/export/demo-fixtures/`.

It uses `label.json` for the geometry and compares with the known message.
It does not run the BCH decoder: the TypeScript codec in `/web` is the decoder
of record.

## The bundle

Copy `training/kept/eye_model/20261126-ba0ab4d/bundle/` unchanged to
`training/export/20261126-ba0ab4d/` (git-ignored). `trained: true`,
`reader_input: flattened`, `checkpoint_step` 140000. Kiro copies it to
`web/public/models/20261126-ba0ab4d/`.

## The demo products

Three product IDs, chosen now so Kiro can build the catalog: **1001, 1002,
1003**. Names and pictures come from the user; each picture goes through
`make_label.py` with its ID. Each box gets a Tilemark label on every side and
one QR code on one side only.

## How Kiro builds it

Claude Code writes nothing in `/web`, `/print` or `.kiro`. It hands the user
one prompt per item below, and Kiro creates the files.

| Kiro feature | What |
|---|---|
| Spec `tile-reader` (new) | Markers → homography → corners of both whole tiles → flatten → reader (ONNX Runtime Web) → mean of the two tiles' logits → 3-frame logit average → `decodeMessage`. Requirements include matching the fixtures. |
| Spec `scanner` (requirements exist) | Kiro writes its design and tasks: catalog check, two reads in a row. |
| Spec `race` (new) | Race screen; QR codes and an A4 print page for the labels in `/print`. |
| Steering `model-bundle.md` (new) | `fileMatch` on the reader code: points at `docs/model-contract.md`, the bundle folder and the fixtures; never edit bundle files. |
| Hook (new) | On save of reader code: run the fixture conformance tests. |
| Kiro log | One entry per spec task, as `.kiro/steering/kiro-log.md` already requires. |

## What Kiro builds

- A scanner screen: camera at 1080 x 1920 portrait. Per processed frame:
  - detect the four tags;
  - fit the homography;
  - find the corners of both whole tiles;
  - check the tile's size and show "closer" or "farther" when it is out of range;
  - flatten each tile, run the reader on each and average the two tiles'
    logits;
  - average the logits over the last 3 frames and decode with
    `web/src/codec/message.ts`;
  - apply the scanner rules (catalog, two in a row).
- The tile geometry comes from `label.json`. All demo labels share one layout
  (fixed artwork size), so the scanner holds one geometry, not one per product.
- The race screen: a timer, three packages, QR mode and Tilemark mode, the
  times side by side.
- QR codes for the three products in `/print`.

## Open points for the builder

1. **Which tile to read.** Decided on 2026-11-27: every whole tile is read
   and the tiles' logits are averaged per frame. The first design read only
   the whole tile nearest the artwork's centre. On the user's bottle picture
   that tile (row 1, mostly white) read 0.875 of 96 simulated scans and the
   other 0.969; the two averaged read 0.979. Each tile was simulated on its
   own, so the two draws are independent, which the two tiles of one real
   frame are not. It costs a second flatten and a second reader run per frame.
2. **Mark strength** stays at alpha 0.30. If the real print reads badly,
   raise it in `make_label.py` (`--alpha`), and recheck visibility.

## Risks

- **The neural mark has never been read from paper by a real camera.** Every
  number so far is simulated. `scan_photo.py` on phone photos of a home print
  is the first real test. It comes before anything else is built on top.
- **The printer.** An inkjet or laser changes colours and adds its own
  pattern. If the read fails on paper, the first things to try are a higher
  alpha and a different printer setting (photo paper, best quality).
- **js-aruco2 or OpenCV.js speed** on the phone, inside the 100 ms per frame
  target. Kiro measures it.

## Order

1. Claude Code: `message.py`, `make_label.py`, `scan_photo.py`, the bundle in
   `training/export/`.
2. User: three pictures and names; print; photograph.
3. Claude Code: the paper test; fixtures to `training/export/demo-fixtures/`.
4. Kiro prompts handed over. The `scanner` and `race` prompts don't depend on
   the paper test and can go first. The `tile-reader` prompt goes once the
   fixtures exist.

## Appendix: the Kiro prompts

Written into `docs/kiro-prompts/` (a Claude Code file under `/docs`, which
Kiro reads) after approval: one per spec, one for the steering file, one for
the hook. Each states:
- what to build;
- the inputs and their paths;
- the numbers above;
- the acceptance checks: fixtures within 1 px for corners, 1 level for the
  patch, and identical bits;
- the boundaries: no bundle edits, `web:` commits, work on a branch, a log
  entry.
