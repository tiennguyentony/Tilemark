# Prompt 3: spec `race` (race screen and print pages)

Paste everything below the line into Kiro.

---

Create a new spec `race` in `.kiro/specs/race/` through the spec workflow: `requirements.md` first (EARS acceptance criteria, in the style of `.kiro/specs/scanner/requirements.md`), then `design.md`, then `tasks.md`. Then carry out the tasks.

**The demo** (`.kiro/steering/product.md`): a timed race on a phone. Three packages are scanned by QR code (the packer has to turn each box to find the code), then the same three by Tilemark (any side works). Tilemark has to win on total time. Each box has a QR code on one side only and a Tilemark label on every side.

**Products.** Use the catalog module from the `scanner` spec: product IDs 1001, 1002 and 1003, names "Product 1001", "Product 1002", "Product 1003" (Tony fills in the real names in that one place), Confirmation_Count 2.

**The race screen** (`/web`, a page of its own next to `web/measure/`):
- Camera: the rear camera at 1080 x 1920 portrait, the same stream in both modes.
- Two modes, QR and Tilemark, each with its own timer. Start starts the clock. Each product counts once, in any order; the screen shows each product's name and its time from start as it is found. The clock stops when all three products have been found.
- **QR mode.** The QR code holds the product ID as decimal text, for example `1001`. Read it with `BarcodeDetector` (format `qr_code`) where the browser has it, otherwise with jsQR. jsQR's license is Apache-2.0, not MIT: list it in the design as a permissive dependency under the "MIT-compatible" rule of `.kiro/steering/tech.md`, or ask Tony if unsure. Text that is not a catalog ID is ignored.
- **Tilemark mode.** Each processed frame goes to the tile reader (spec `tile-reader`, prompt 4 of `docs/kiro-prompts/`), which returns a Decode_Result or `null` plus a hint ("show all four corners", "closer", "farther"); the Decode_Results go to the scanner, and a product counts when the scanner reports it as the Shown_Product. Show the hint on screen. If the `tile-reader` spec is not built yet, write the race against its interface (a function from one RGBA frame to `{ result, hint }`) with a stand-in, and leave a task open to wire the real one.
- **Results.** Both totals side by side, each product's time per mode, and the difference between the totals. A reset clears both modes.
- A small debug line shows the model `bundle_id` (`20261126-ba0ab4d`) and the frames processed per second in Tilemark mode.

**Print pages** (`/print`, plain pages printed from a desktop browser):
1. **QR codes.** One A4 page with the three QR codes, each holding the decimal product ID, with the product name and ID printed under it, at least 30 mm wide with a 4-module quiet zone, and cut lines. Generate the QR codes with an MIT-licensed generator, for example the `qrcode` npm package.
2. **Labels.** A page that lays out the three Tilemark labels at exact size. The labels are PNG files made in `/training` by Claude Code: each `label.png` is 195.072 dpi (7.68 px per mm) and the label is 114 x 149 mm (width x height). Tony copies them to `print/labels/1001.png`, `print/labels/1002.png`, `print/labels/1003.png`; you do not copy anything out of `/training`. Size each image in millimetres (CSS `width: 114mm; height: 149mm`, `@page { size: A4 }`), never by pixels. One portrait A4 sheet (210 x 297 mm) holds one label upright, or two turned 90 degrees (149 x 114 mm each, 228 mm stacked); turning is fine, the scanner finds the label's top from its corner markers. Give each product a number of copies (default 6, one per side of a box). Each sheet carries a 100 mm ruler line and the text "print at 100% (actual size)", so a scaled print is caught with a ruler. If a file is missing, draw its 114 x 149 mm outline with the product ID instead.

**Acceptance.**
- Vitest tests for the timer and results logic (pure functions: start, product found, duplicate ignored, finish after three, reset), with a fake clock.
- A test that the QR text parser accepts `1001`, `1002`, `1003` and ignores anything else (`1004`, `0`, ` 1001x`, empty).
- The labels page: a test or a printed check that each label element measures 114 x 149 mm in CSS millimetres.
- `npm test` and `npm run build` pass in `/web`.

**Boundaries.** Write only in `/web`, `/print` and `.kiro/specs/race/`. Never create, edit or delete anything under `/training`. Work on a branch, not master. Commit messages start with `web:`. Add one entry per spec task to `docs/kiro-log.md` (Feature: spec), as `.kiro/steering/kiro-log.md` says.
