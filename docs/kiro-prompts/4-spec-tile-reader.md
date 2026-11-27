# Prompt 4: spec `tile-reader`

Paste everything below the line into Kiro.

---

Create a new spec `tile-reader` in `.kiro/specs/tile-reader/` through the spec workflow: `requirements.md` first (EARS acceptance criteria, in the style of `.kiro/specs/scanner/requirements.md`), then `design.md`, then `tasks.md`. Then carry out the tasks. Code goes in `web/src/reader/`. The steering file `.kiro/steering/model-bundle.md` applies to it.

**What it does.** It turns one camera frame of a printed Tilemark label into a Decode_Result for the scanner (spec `scanner`). A Python reference scanner in `/training` does the same steps and wrote test fixtures with the answers; your output must match them. You do not need to read `/training` code: everything is below and in `docs/model-contract.md`.

**Inputs.**
- The model bundle `20261126-ba0ab4d` in `training/export/20261126-ba0ab4d/` (`reader.onnx`, `contract.json`). Copy the folder unchanged to `web/public/models/20261126-ba0ab4d/`, then read every model number from `contract.json`. In a worktree other than `D:\Coding\ShadowCode` the folder is not there (git-ignored): take it from the path in `TILEMARK_BUNDLE_SRC`. Ask Tony before committing `reader.onnx` (8.3 MB).
- `docs/model-contract.md`: "The path of one frame", "What the reader is given" (the flatten step, with JavaScript `homography` and `flatten` code that is checked against fixtures; reuse it), "Running the reader", "The fixtures" and "ONNX Runtime Web" (use `wasm` or `webgpu`, never `webgl`; `ort.env.wasm.wasmPaths` must be an absolute URL).
- The label layout, the same for every demo label. Units are millimetres on the printed label, origin at its top-left corner, x right, y down. Each product's `label.json` holds the same numbers; read them from there or keep one copy in code with a test against `label.json`.
  - Label 114 x 149 mm. Artwork 70 x 105 mm (width x height), top-left at (22, 22); margin 22 mm.
  - Four AprilTag 36h11 markers, 14 mm wide (black border included), 4 mm clear of the artwork. Tag ID and centre: 0 top-left (11, 11), 1 top-right (103, 11), 2 bottom-right (103, 138), 3 bottom-left (11, 138). The tag IDs say which way up the label is.
  - Tiles are 50 mm. The whole tiles have top-left corners (22, 22) (row 0) and (22, 72) (row 1). Read the whole tile nearest the artwork centre (57, 74.5): the one at (22, 72), with corners (22, 72), (72, 72), (72, 122), (22, 122).
  - `label.png` is 7.68 px per mm (195.072 dpi). The tags are drawn 108 px wide, so 14.0625 mm; use the 14 mm layout centres above, as the reference does.

**Per frame** (pure functions on `{ width, height, data }` RGBA pixels, no camera or DOM imports):
1. The frame is the camera stream, 1080 x 1920 portrait. A frame whose short side is over 1080 px is first shrunk to 1080 on its short side by area averaging.
2. Find the four tags, IDs 0 to 3 of the AprilTag 36h11 family. js-aruco2 (MIT) and OpenCV.js are both possible; check that the one you choose has the 36h11 dictionary. A tag's centre is the mean of its four corners, in the contract's pixel convention: the centre of the pixel in column j, row i is (j + 0.5, i + 0.5). OpenCV reports corners with pixel centres on whole numbers, so the reference adds 0.5; find out your detector's convention and convert. A constant 0.5 px offset against the fixtures means the conversion is wrong.
3. If any of tags 0 to 3 is missing, there is no read for this frame; return the hint "show all four corners" and which tags are missing.
4. Fit the homography from the four tag centres in label millimetres to their centres in frame pixels (an exact four-point solve, as `homography` in the contract does).
5. Push the tile's four corners through it, in the order top-left, top-right, bottom-right, bottom-left as printed (from the tags, not from the screen: a label held upside down still gives the printed top-left first). These are the flatten corners.
6. Pixels per tile = the mean length of the four sides of that quadrilateral. The trained range is 231 to 340 px per tile (`camera.trained_px_per_tile`). Under 231 give the hint "closer", over 340 "farther". Read anyway.
7. Flatten to 384 x 384 (`TILE_PX`) exactly as `contract.json` `flatten` says, without rounding, and run `reader.onnx`: 64 logits (`MESSAGE_BITS`).
8. Average the logits over the last 3 frames that gave a read (`reading.frames_averaged`; fewer at the start of a scan). Empty the window when a frame finds none of the four tags. Bit i is 1 if the averaged logit i is greater than 0.
9. Decode the 64 bits with `decodeMessage` from `web/src/codec/message.ts`. The result goes to the scanner, which applies the catalog check and the 2-in-a-row rule. Whether the scanner gets a result after every frame or once per 3 frames is decided in the `scanner` design; follow it.

**Fixtures.** In `training/export/demo-fixtures/`, one folder per product, `synthetic/<product_id>/` now and `photos/<product_id>/` after the paper test. The synthetic set (clean renders of labels for 1001, 1002 and 1003, three 1080 x 1920 frames each at about 248, 281 and 335 px per tile, tilted, the third turned 174 degrees) is the acceptance set until the photo set exists; after that both must pass. Each folder has `label.json`, `label.png`, and per frame `NN_frame.png` (the 1080 x 1920 frame), `NN_patch.png` (the flattened patch, 8-bit) and `NN.json` with `frame_size`, `corners` (the reference's flatten corners), `logits`, `bits`, `expected_bits` and `product_id`. The folder is git-ignored and exists only in the main checkout `D:\Coding\ShadowCode`; tests find it through the environment variable `TILEMARK_DEMO_FIXTURES`, default `../training/export/demo-fixtures` from `/web`, and fail (not skip) with the path in the message when it is missing. Decode PNGs in Node with an MIT-licensed decoder (for example `pngjs`); in a browser use `createImageBitmap` with `colorSpaceConversion: 'none'` and `premultiplyAlpha: 'none'`.

**Acceptance** (Vitest in Node, onnxruntime-web `wasm`), for every fixture of every product:
1. **Corners.** Your steps 2 to 5 on `NN_frame.png` with that folder's `label.json` give corners within 1 px of `corners`, in x and in y, in the same order.
2. **Patch.** Flattening `NN_frame.png` with the fixture's `corners` and `roundToLevels` on gives values within 1 level of `NN_patch.png`, every value.
3. **Bits.** The reader on `NN_patch.png` gives logits within L / 1000 of `logits` (L = the largest absolute value in `logits`) and bits identical to `bits`.
4. **Product.** `decodeMessage(bits)` returns `product_id`. The whole pipeline on the product's frames in order (your own corners, no rounding, 3-frame average) also decodes to `product_id`; report how many bits differ from the fixture `bits` (0 expected on the synthetic set).
5. **Bundle.** `web/public/models/20261126-ba0ab4d/reader.onnx` has the `sha256` and `bytes` of `models.reader` in `contract.json`, and the contract says `trained: true`, `reader_input: flattened`, `TILE_PX` 384, `MESSAGE_BITS` 64.
6. A test that a frame with one tag covered returns no read and names the missing tag.
7. Measure and record in the design the time per frame on the laptop for tag detection, flatten and the reader, against the 100 ms per attempt target in `.kiro/steering/tech.md`.

`npm test` and `npm run build` pass in `/web`.

**Boundaries.** Never create, edit or delete anything under `/training`; read the bundle and the fixtures only. Copy the bundle unchanged and never edit its files. Write only in `/web` and `.kiro/specs/tile-reader/`. Work on a branch, not master. Commit messages start with `web:`. Add one entry per spec task to `docs/kiro-log.md` (Feature: spec), as `.kiro/steering/kiro-log.md` says.
