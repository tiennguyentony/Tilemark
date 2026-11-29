# Requirements Document

## Introduction

Create-label lets a visitor of the Tilemark site make a marked label of their own and scan it. The visitor picks a sample artwork (or, once the optional Delivery_Group 4 ships, uploads an artwork marked experimental), types a product name and presses Create. The browser picks a random Product_ID, builds the 64-bit Message with the existing Message_Codec (`encodeMessage` in `/web/src/codec/message.ts`), and sends the artwork choice and the 64 bits to the Label_Server. The Label_Server runs `embedder.onnx` once per Artwork_Square with the same 64 bits, places the marked artwork on a white label with four corner markers, and returns the label as a PNG. The browser then reads every Whole_Tile of the returned label with the Reader_Core and shows the label only if enough Whole_Tiles decode to the Product_ID just embedded.

The feature has three parts:

- **Label_Server** (`/server`, Python, ONNX Runtime, no PyTorch): one label endpoint, one health endpoint, fixture tests against the Model_Bundle, a container image with the model inside, and deploy commands for Google Cloud Run that the user runs.
- **Reader_Core** (`/web/src/reader`): the shared in-browser reader. It loads `reader.onnx` and `contract.json` from the Web_Model_Copy, turns a 384 × 384 RGBA tile into reader input (`imageToInput` in `/docs/model-contract.md`), runs the reader, averages logits across tiles, sets bit i to 1 when the averaged logit i is greater than 0, decodes with `decodeMessage`, and reports Run_Stats (time taken, execution provider used, and whether WASM ran multi-threaded). The tile-reader spec (prompt in `/docs/kiro-prompts/4-spec-tile-reader.md`) later adds tag detection and the flatten step from camera frames on top of the Reader_Core. Those two steps are out of scope here.
- **Create_Screen** and **Result_View** (`/web/src/ui`): the screens, the self-check, the PNG download, the full-screen view, the QR code, and the fallback to Pre_Made_Labels when the Label_Server is asleep or unreachable.

All numbers about the model come from the Model_Bundle `20261129-0c5d0ac` (`contract_version` 3). The Message stays 64 bits and the tile stays 384 px (boundaries steering); code reads both values as `MESSAGE_BITS` and `TILE_PX` from `contract.json`.

Why "every tile" means every Whole_Tile: the Label_Layout holds a 70 × 105 mm artwork, which is 538 × 806 px at 7.68 px per mm. That artwork holds 1 column and 2 rows of complete 384 px squares (`whole_tiles` in the bundle's `label.json`: row 0 and row 1 of column 0). The other 4 Artwork_Squares are marked but cover less than one tile period of the artwork, so the reader cannot be given a full 384 × 384 patch from them without the flatten step. The self-check therefore reads the 2 Whole_Tiles.

Hosting: the Web_App stays on GitHub Pages at the Site_Origin. GitHub Pages cannot send the COOP and COEP headers that cross-origin isolation needs, so `SharedArrayBuffer` is unavailable there and ONNX Runtime Web's WASM runs single-threaded (Requirement 24). This spec adds no coi-serviceworker. The Measure_Page gets a Reader_Benchmark, and the scanner spec decides the hosting from its numbers (Requirement 24.5, 24.6).

Decisions approved 2026-11-29: the user approved the design with 8 decisions, listed at the top of `tasks.md`. This document was updated on 2026-11-29 to agree with them: Self_Check_Threshold 2 (16.5), Max_Concurrency 4 with a 120 s request timeout (12.7, 12.8), Upload_Decode_Slots 1 (3.8), Wake_Timeout and Label_Time placeholders and the Label_Request_Timeout (20.2, 20.3, 20.9, 20.11 to 20.13), the Scanner_Path (17.7, 17.8), seeded server property tests (23.10), six Samples and the Sample_ID rule (2.6, 5.1, 5.6 to 5.8), and the Reader_Benchmark (24.5, 24.6).

Out of scope: tag detection, the flatten step, the scanner screen beyond the Fragment_Codec and the Session_Catalog function (Requirement 19), artwork layouts other than the fixed Label_Layout, user accounts, storing labels, and any change to `/training`.

## Delivery order

The tasks follow four Delivery_Groups in this order. Each Delivery_Group SHALL leave the Web_App building, all tests passing and the site working before the next Delivery_Group starts (Requirement 23.9). Requirements 22 (README) and 23 (project rules) apply to every Delivery_Group; each Delivery_Group adds its own part of the README.

1. **Reader_Core and its fixture tests:** Requirement 1.2, 1.3, 1.6, 1.7 (Reader_Core side), 1.9, 1.10; Requirement 13; Requirement 21.1; Requirement 24; Requirement 25 (Pre_Made_Label copies and decode test).
2. **Label_Server with Samples only (no uploads):** Requirement 1.1, 1.4 to 1.8 (Label_Server side), 1.11; Requirement 2 except 2.10; Requirement 4.6 and 4.7 (Sample size checks); Requirement 5.1 to 5.3, 5.6 and 5.7; Requirements 6 to 12; Requirement 23.10.
3. **Create_Screen, Self_Check, Result_View, Fragment and fallback:** Requirement 5.4, 5.5 and 5.8; Requirement 14; Requirement 15 except 15.5 and 15.9; Requirements 16 to 20; Requirement 21.2 and 21.3.
4. **Uploads (optional; the user may skip this Delivery_Group):** Requirement 2.10; Requirement 3; Requirement 4.1 to 4.5; Requirement 15.5 and 15.9. Without Delivery_Group 4 the Label_Server accepts only Sample_IDs and the Create_Screen shows only the Samples.

Delivery_Groups 1 to 3 depend on no criterion of Delivery_Group 4.

## Glossary

- **Label_Server**: The Python HTTP service in `/server` that makes Marked_Labels.
- **Label_Endpoint**: The Label_Server endpoint that receives a Label_Request and returns a Marked_Label.
- **Health_Endpoint**: The Label_Server endpoint that reports that the service is running and which Model_Bundle it serves.
- **Label_Request**: One request to the Label_Endpoint. It carries one artwork choice (a Sample_ID, or, with Upload_Support, an Uploaded_Artwork) and the Message_Bits.
- **Message**: The 64-bit value defined in `/docs/message-format.md` (Product_ID, CRC, parity, spare bit).
- **Message_Bits**: The 64 bits of one Message, each 0 or 1, in Message index order. The browser makes them with `encodeMessage`.
- **Message_Codec**: The module `/web/src/codec/message.ts` (`encodeMessage`, `decodeMessage`).
- **Product_ID**: An unsigned 32-bit integer in [0, 2^32 − 1].
- **Reserved_ID**: Product_ID 0, never assigned to a product (`/docs/message-format.md`).
- **Pre_Made_IDs**: The Product_IDs 1001, 1002 and 1003, used by the Pre_Made_Labels.
- **Model_Bundle**: The folder `/training/export/20261129-0c5d0ac/`, written by the training tool. Its files are never edited.
- **Server_Model_Copy**: The byte-identical copy of the Model_Bundle in `/server/models/<bundle_id>/`.
- **Web_Model_Copy**: The folder `/web/public/models/<bundle_id>/` holding byte-identical copies of the Model_Bundle files the browser needs: `reader.onnx`, `contract.json` and the `fixtures/` folder.
- **Bundle_ID**: The `bundle_id` value in `contract.json` (currently `20261129-0c5d0ac`).
- **Embedder**: The model file `embedder.onnx` of the Model_Bundle: inputs `tile` [1, 3, 384, 384] and `bits` [1, 64], output `marked` [1, 3, 384, 384], all float32 in [0, 1].
- **Reader**: The model file `reader.onnx` of the Model_Bundle: input `image` [1, 3, 384, 384], output `logits` [1, 64].
- **Contract**: The file `contract.json` of the Model_Bundle, described in `/docs/model-contract.md`.
- **TILE_PX**: The Contract value `TILE_PX`, 384.
- **MESSAGE_BITS**: The Contract value `MESSAGE_BITS`, 64.
- **PX_PER_MM**: The Contract value `embedding.px_per_mm`, 7.68.
- **PRINT_DPI**: The Contract value `embedding.print_dpi`, 195.072. One printed tile at PRINT_DPI is 50 mm wide.
- **Artwork**: An RGB picture of exactly Artwork_Size, ready for marking.
- **Artwork_Size**: 538 × 806 px (width × height), which is 70 × 105 mm at PX_PER_MM.
- **Sample**: A PNG Artwork file in the Sample_Folder, named by a Sample_ID. Files in the Sample_Folder that are not PNG files (for example `manifest.json`) are not Samples.
- **Sample_ID**: The name of a Sample, equal to its file name without the `.png` extension, for example `sample-1` or `sample_01`. A Sample_ID uses only the characters `[a-z0-9_-]` and has 1 to 64 characters.
- **Sample_Folder**: The folder `/server/samples/` from which the Label_Server lists and reads Samples. It holds `sample-1.png`, a byte-identical copy of the Model_Bundle's `embedder_fixtures/whole_label/artwork.png`, and byte-identical copies of the Model_Bundle's `samples/sample_01.png` to `samples/sample_05.png` and `samples/manifest.json`, with their names kept.
- **Bundle_Samples**: The files `samples/sample_01.png` to `samples/sample_05.png` of the Model_Bundle, each 538 × 806 RGB (checked 2026-11-29).
- **Sample_Preview**: The copy of a Sample's PNG file in `/web/public/samples/`, byte-identical to the Model_Bundle file it came from, used by the Create_Screen to show the Sample without a request to the Label_Server.
- **Uploaded_Artwork**: An image file the visitor uploads in a Label_Request.
- **Artwork_Fit**: The step that turns an Uploaded_Artwork into an Artwork: scale with Lanczos resampling so the picture covers Artwork_Size, then crop the centre to Artwork_Size. Reference: `fit_artwork` in `training/make_label.py` (reference only, never imported).
- **Artwork_Square**: One TILE_PX × TILE_PX square of the Artwork grid that starts at the Artwork's top-left pixel. Square (r, c) has its top-left at pixel (c × TILE_PX, r × TILE_PX) of the Artwork.
- **Edge_Padding**: Filling the part of an Artwork_Square that lies outside the Artwork by repeating the Artwork's last column (to the right) and last row (below).
- **Marked_Artwork**: The Artwork after every Artwork_Square was run through the Embedder with the same Message_Bits, pasted back, cropped to Artwork_Size and rounded with round(value × 255).
- **Label_Layout**: The fixed label geometry of the Model_Bundle's `embedder_fixtures/whole_label/label.json`: a white label of 876 × 1144 px (114 × 149 mm), the Artwork's top-left at pixel (169, 169), and four Corner_Markers.
- **Corner_Marker**: An AprilTag 36h11 marker, ids 0 to 3 clockwise from the top left, 108 px square, centred at `tag_centres_mm` × PX_PER_MM, with its top-left pixel at round(centre in px) − 54 on each axis. Its pixels are defined by the Whole_Label_Fixture's `label.png` at that position; the design decides whether the Label_Server draws the markers or takes the label surround from `label.png`.
- **Marked_Label**: The PNG image returned by the Label_Endpoint: the Label_Layout with the Marked_Artwork placed at the Artwork origin.
- **Whole_Tile**: An Artwork_Square that lies fully inside the Artwork. For Artwork_Size the Whole_Tiles are (row 0, column 0) and (row 1, column 0), at label pixels (169, 169) and (169, 553).
- **Tile_Fixtures**: The Model_Bundle files `embedder_fixtures/01..03` (`NN_tile.png`, `NN_marked.png`, `NN.json`).
- **Whole_Label_Fixture**: The Model_Bundle folder `embedder_fixtures/whole_label/` (`artwork.png`, `label.png`, `label.json`, `fixture.json`).
- **Embedder_Tolerance**: The Contract tolerance for marked pixels: no 8-bit value more than 1 level from the expected value, and at most 1% of the values differing at all.
- **Reader_Fixtures**: The Model_Bundle files `fixtures/01..05` (`NN_frame.png`, `NN_patch.png`, `NN.json`).
- **Reader_Check_1**: Check 1 of `/docs/model-contract.md`: decode `NN_patch.png`, build the input with `imageToInput`, run the Reader, and require every logit to be within L / 1000 of the expected logit, where L is the largest absolute expected logit of that fixture.
- **Reader_Core**: The module in `/web/src/reader` that loads the Reader and the Contract, converts tiles, runs the Reader, averages logits, decodes and returns Run_Stats.
- **Server_Fixture_Tests**: The Label_Server tests that check the Embedder pipeline against the Tile_Fixtures and the Whole_Label_Fixture.
- **Create_Screen**: The web screen at the Create_Route where the visitor makes a label.
- **Create_Route**: The site path `/create` under the site's base path.
- **Result_View**: The web view that shows a Marked_Label after it passed the Self_Check.
- **Self_Check**: The browser step that reads every Whole_Tile of a Marked_Label with the Reader_Core and counts the Whole_Tiles that decode to the embedded Product_ID.
- **Self_Check_Threshold**: The named, configurable minimum number of Whole_Tiles that must decode to the embedded Product_ID for the Self_Check to pass. Approved 2026-11-29: 2, so both Whole_Tiles of the Label_Layout must decode on their own.
- **Create_Attempt**: One round of choose Product_ID, build Message_Bits, call the Label_Endpoint and run the Self_Check.
- **Max_Create_Attempts**: 3, the most Create_Attempts per press of Create.
- **Product_Name**: The name the visitor types for the product.
- **Pre_Made_Label**: One of the labels in `/training/export/demo-fixtures/synthetic/{1001,1002,1003}/` (`label.png`, `label.json`), copied byte-identical into `/web` under the named exception of the boundaries steering, and never edited. Each `label.json` names the `bundle_id` that made the label (currently `20261126-ba0ab4d`) and lists its Whole_Tiles in `whole_tiles` as [row, column, x mm, y mm] measured from the label's top-left corner.
- **Pre_Made_Label_Test**: The Reader_Core test that reads the Whole_Tiles of each Pre_Made_Label and checks the decoded Product_ID and the label's `bundle_id` (Requirement 25).
- **Reader_From_Bundle_ID**: The Contract value `reader_from.bundle_id` (currently `20261126-ba0ab4d`): the bundle whose `reader.onnx` and `fixtures/` the Model_Bundle carries byte for byte.
- **Web_Copy_Test**: The test that checks the Web_Model_Copy against the Model_Bundle and the Contract (Requirement 1.9 and 1.10).
- **Scanner_URL**: The site URL of the scanner screen with a Fragment that carries a Product_ID and a Product_Name. It is the Scanner_Path resolved against the site root, followed by the Fragment.
- **Scanner_Path**: The named configuration value `SCANNER_PATH` that holds the path of the scanner screen relative to the site root. Approved 2026-11-29 as an interim value: `./`, the site root, until the scanner spec fixes its route.
- **Fragment**: The URL fragment of the form `#id=<decimal Product_ID>&name=<percent-encoded Product_Name>`.
- **Fragment_Codec**: The web module that formats a Product_ID and Product_Name into a Fragment and parses a Fragment back.
- **Session_Catalog**: The Product_Catalog of the scanner spec (`.kiro/specs/scanner/requirements.md`) for one browser session, extended with the Product_ID of a parsed Fragment.
- **Server_URL**: The Label_Server base URL, supplied to the web build through a build-time environment variable.
- **Site_Origin**: `https://tiennguyentony.github.io`, the origin of the GitHub Pages site.
- **Allowed_Origins**: The Label_Server setting that lists the origins allowed by CORS. In production it holds only the Site_Origin.
- **Wake_Timeout**: The named, configurable time (`WAKE_TIMEOUT_MS`) the Create_Screen waits for the Health_Endpoint during a cold start before treating the Label_Server as unreachable. Its value is set from the Cold_Start_Time. Until the Cold_Start_Time is known, Wake_Timeout holds the placeholder 30 s, marked "unmeasured" in code and docs (approved 2026-11-29).
- **Cold_Start_Time**: The time from a request to a Label_Server with zero running instances until the Health_Endpoint responds, measured by the user after the first deploy and reported to the Kiro_Agent.
- **Label_Time**: The named, configurable time (`LABEL_TIME_MS`) allowed for the Label_Server to make one Marked_Label once it is awake. Until the user reports a measured warm label time, Label_Time holds the placeholder 20 s, marked "unmeasured" in code and docs (approved 2026-11-29).
- **Label_Request_Timeout**: The time (`LABEL_REQUEST_TIMEOUT_MS`) after which the Create_Screen aborts a pending Label_Request: Wake_Timeout + Label_Time. It covers a Label_Server that went back to sleep while the page stayed open.
- **Health_Confirmed**: The page state reached when the Health_Endpoint has answered with status 200 at least once since the page was opened.
- **Max_Upload_Bytes**: The largest accepted Uploaded_Artwork, 10 MiB (10,485,760 bytes), as a named setting.
- **Max_Image_Side**: The largest accepted width or height of an Uploaded_Artwork, 6000 px, as a named setting.
- **Min_Image_Side**: The smallest accepted width or height of an Uploaded_Artwork, 64 px, as a named setting.
- **Max_Product_Name_Length**: The largest accepted Product_Name length, 60 characters, as a named setting.
- **Max_Concurrency**: The named number of requests one Cloud Run instance of the Label_Server takes at once, set with `--concurrency` in the Deploy_Commands. Approved 2026-11-29: 4.
- **Server_Request_Timeout**: The Cloud Run request timeout of the Label_Server, set with `--timeout` in the Deploy_Commands. Approved 2026-11-29: 120 s.
- **Upload_Decode_Slots**: The named number (`UPLOAD_DECODE_SLOTS`) of Uploaded_Artworks one Label_Server process decodes and fits at once. Approved 2026-11-29: 1.
- **Upload_Support**: The optional ability, delivered by Delivery_Group 4, of the Label_Server to accept an Uploaded_Artwork and of the Create_Screen to offer an upload control.
- **Delivery_Group**: One of the four ordered groups of requirements in the Delivery order section. Delivery_Group 4 is optional.
- **Run_Stats**: The facts the Reader_Core returns with each Reader run: the time taken in milliseconds, the Execution_Provider actually used, and the Multi_Threaded flag.
- **Execution_Provider**: The ONNX Runtime Web backend that ran the Reader, `wasm` or `webgpu`.
- **Multi_Threaded**: A flag that is true when the Reader ran on `wasm` with more than 1 thread (`numThreads` > 1) in a cross-origin isolated page, and false otherwise.
- **Cross_Origin_Isolation**: The browser state reported by the global `crossOriginIsolated` value, which needs COOP and COEP response headers and which `SharedArrayBuffer` and multi-threaded WASM require.
- **Measure_Page**: The existing page `web/measure/index.html` with its script `web/src/ui/measure.ts`, built to `dist/measure/index.html`.
- **Reader_Benchmark**: The section of the Measure_Page that runs the Reader_Core 20 times on one tile and shows the timing and threading facts of Requirement 24.5.
- **Design_Document**: The file `.kiro/specs/create-label/design.md` of this spec.
- **Demo_Pipeline_Branch**: The git branch `training/demo-pipeline`.
- **Work_Branch**: The git branch the Kiro_Agent creates from master after the user merged the Demo_Pipeline_Branch into master, and on which the Kiro_Agent commits the Feature.
- **Web_App**: The Vite + TypeScript site in `/web`, deployed to GitHub Pages by `.github/workflows/deploy-web.yml`.
- **Repository**: The git repository `tiennguyentony/ShadowCode`.
- **Feature**: All code, configuration and documentation added or changed by this spec.
- **Kiro_Agent**: Kiro (IDE, CLI or Crew) carrying out the tasks of this spec.
- **README**: The file `/README.md`.
- **Deploy_Commands**: The shell commands in the README that build the container image and deploy the Label_Server to Cloud Run.

## Requirements

### Requirement 1: Model bundle copies

**User Story:** As the developer, I want the server and the web app to use unchanged copies of one model bundle, so that both behave exactly as the bundle's contract and fixtures describe.

#### Acceptance Criteria

1. THE Server_Model_Copy SHALL contain every file of the Model_Bundle with bytes identical to the Model_Bundle file of the same relative path.
2. THE Web_Model_Copy SHALL contain `reader.onnx`, `contract.json` and the `fixtures/` folder of the Model_Bundle with bytes identical to the Model_Bundle files of the same relative paths.
3. THE Web_Model_Copy SHALL omit `embedder.onnx`, because the browser does not run the Embedder and the file (158,392,907 bytes) exceeds GitHub's 100 MiB limit for a plain file.
4. WHEN the Label_Server starts, THE Label_Server SHALL compare the byte count and SHA-256 of `embedder.onnx` in the Server_Model_Copy with the Contract values `models.embedder.bytes` and `models.embedder.sha256`.
5. IF the byte count or SHA-256 of `embedder.onnx` differs from the Contract values, THEN THE Label_Server SHALL stop with an error that names the file, the expected value and the found value, and SHALL NOT serve any request.
6. THE Label_Server and the Reader_Core SHALL read MESSAGE_BITS, TILE_PX, PX_PER_MM and PRINT_DPI from the Contract.
7. IF the Contract gives a MESSAGE_BITS other than 64 or a TILE_PX other than 384, THEN THE Label_Server and the Reader_Core SHALL stop with an error that names the value, because the 64-bit Message and the 384 px tile are frozen.
8. THE Repository SHALL store `embedder.onnx` in the Server_Model_Copy through Git LFS, as routed by the root `.gitattributes`.
9. THE Web_Copy_Test SHALL pass only when the byte count and SHA-256 of `reader.onnx` in the Web_Model_Copy equal the Contract values `models.reader.bytes` and `models.reader.sha256`.
10. THE Web_Copy_Test SHALL pass only when `contract.json` in the Web_Model_Copy is byte-identical to `contract.json` of the Model_Bundle.
11. THE root `.gitattributes` comment SHALL state that `embedder.onnx` is committed through Git LFS under `/server/models/<bundle_id>/`, and that the Web_Model_Copy under `/web/public/models/<bundle_id>/` holds no `embedder.onnx`.

### Requirement 2: Label endpoint request

**User Story:** As the web app, I want one endpoint that takes an artwork choice and 64 bits, so that I can get a marked label for an ID I chose.

#### Acceptance Criteria

1. THE Label_Endpoint SHALL accept a Label_Request that carries a Sample_ID plus Message_Bits.
2. WHEN the Label_Endpoint receives a valid Label_Request, THE Label_Endpoint SHALL respond with status 200, content type `image/png`, and a Marked_Label body.
3. IF a Label_Request carries Message_Bits whose count is not MESSAGE_BITS, or any bit that is not 0 or 1, THEN THE Label_Endpoint SHALL respond with status 400 and an error message that names the Message_Bits field.
4. IF a Label_Request carries both a Sample_ID and an Uploaded_Artwork, or neither, THEN THE Label_Endpoint SHALL respond with status 400 and an error message that names the two fields.
5. IF a Label_Request carries a Sample_ID that is not a Sample in the Sample_Folder, THEN THE Label_Endpoint SHALL respond with status 404 and an error message that names the Sample_ID.
6. IF a Label_Request carries a Sample_ID that is empty, contains characters outside `[a-z0-9_-]` or is longer than 64 characters, THEN THE Label_Endpoint SHALL respond with status 400 without reading the file system.
7. THE Label_Endpoint SHALL use the Message_Bits unchanged as the `bits` input of every Embedder run, with bit i of the Message_Bits as `bits[0][i]`.
8. FOR ALL Label_Requests, THE Label_Endpoint SHALL respond with either a Marked_Label or a status 4xx or 5xx error with a JSON error message, so that no request ends without a response.
9. IF a Label_Request carries an Uploaded_Artwork and the Label_Server lacks Upload_Support, THEN THE Label_Endpoint SHALL respond with status 400 and an error message that states that uploads are not supported.
10. WHERE Upload_Support is delivered, THE Label_Endpoint SHALL accept a Label_Request that carries an Uploaded_Artwork in place of the Sample_ID, plus Message_Bits.

### Requirement 3: Uploaded artwork limits

**User Story:** As the operator, I want uploads capped and checked, so that a large, broken or non-image file cannot crash or overload the server.

This requirement belongs to Delivery_Group 4 (optional) and applies only WHERE Upload_Support is delivered.

#### Acceptance Criteria

1. IF an Uploaded_Artwork is larger than Max_Upload_Bytes, THEN THE Label_Endpoint SHALL respond with status 413 and an error message that states Max_Upload_Bytes, and SHALL stop reading the upload once Max_Upload_Bytes is exceeded.
2. THE Label_Endpoint SHALL decide whether an Uploaded_Artwork is an image from the file content, regardless of the file name and the declared content type.
3. IF an Uploaded_Artwork is not a PNG or JPEG image, or cannot be decoded, THEN THE Label_Endpoint SHALL respond with status 415 and an error message that names the accepted formats.
4. IF an Uploaded_Artwork has a width or height greater than Max_Image_Side, THEN THE Label_Endpoint SHALL respond with status 413 and an error message that states Max_Image_Side, without decoding the pixel data.
5. IF an Uploaded_Artwork has a width or height less than Min_Image_Side, THEN THE Label_Endpoint SHALL respond with status 400 and an error message that states Min_Image_Side.
6. WHEN an Uploaded_Artwork passes the checks in this requirement, THE Label_Server SHALL convert the image to 8-bit RGB, using the EXIF orientation and compositing any transparency onto white, before the Artwork_Fit.
7. FOR ALL byte strings up to Max_Upload_Bytes sent as an Uploaded_Artwork, THE Label_Endpoint SHALL respond with either a Marked_Label or a status 400, 413 or 415 error, so that malformed input does not cause a status 500 response.
8. THE Label_Server SHALL decode and fit at most Upload_Decode_Slots (1) Uploaded_Artworks at a time per process, so that Max_Concurrency 4 stays within the 2 GiB memory limit.

### Requirement 4: Artwork fit for uploads

**User Story:** As a visitor uploading my own artwork, I want it scaled and cropped to the label's artwork area, so that any picture shape gives a valid label.

Criteria 1 to 5 belong to Delivery_Group 4 (optional) and apply only WHERE Upload_Support is delivered. Criteria 6 and 7 cover Samples and belong to Delivery_Group 2.

#### Acceptance Criteria

1. WHEN the Label_Server receives a valid Uploaded_Artwork, THE Label_Server SHALL produce an Artwork with the Artwork_Fit.
2. FOR ALL Uploaded_Artwork sizes accepted by Requirement 3, THE Artwork_Fit SHALL produce an Artwork of exactly Artwork_Size.
3. FOR ALL Uploaded_Artwork sizes accepted by Requirement 3, THE Artwork_Fit SHALL scale by the factor max(538 / width, 806 / height), so that the scaled picture covers Artwork_Size on both axes.
4. FOR ALL Uploaded_Artwork sizes accepted by Requirement 3, THE Artwork_Fit SHALL crop a region whose centre is within 1 px of the centre of the scaled picture on each axis.
5. WHEN the Artwork_Fit receives a picture that is already Artwork_Size, THE Artwork_Fit SHALL return the picture unchanged.
6. THE Label_Server SHALL leave a Sample unchanged by the Artwork_Fit, and SHALL use a Sample as the Artwork only when the Sample is exactly Artwork_Size.
7. IF a file in the Sample_Folder is not exactly Artwork_Size, THEN THE Label_Server SHALL leave that file out of the Sample list and SHALL log the file name and size.

### Requirement 5: Samples

**User Story:** As the product owner, I want sample artworks to come from a folder, so that more samples can be added later without code changes.

#### Acceptance Criteria

1. THE Sample_Folder SHALL contain `sample-1.png`, a byte-identical copy of the Model_Bundle's `embedder_fixtures/whole_label/artwork.png`, and byte-identical copies of the Bundle_Samples and of the Model_Bundle's `samples/manifest.json`, each with its file name kept.
2. THE Label_Server SHALL list as Samples the PNG files of Artwork_Size in the Sample_Folder, with each Sample_ID equal to the file name without its extension.
3. WHEN a PNG file of Artwork_Size is added to the Sample_Folder and the Label_Server is restarted, THE Label_Server SHALL accept the new Sample_ID in Label_Requests without any code change.
4. THE Create_Screen SHALL show a preview image of each Sample next to its choice control.
5. THE Create_Screen SHALL select `sample-1` as the default artwork choice.
6. THE Label_Server SHALL ignore every file in the Sample_Folder that is not a PNG file, including `manifest.json`, and SHALL not list such a file as a Sample.
7. THE Label_Server SHALL list exactly the Sample_IDs `sample-1`, `sample_01`, `sample_02`, `sample_03`, `sample_04` and `sample_05` for the Sample_Folder of this spec.
8. THE Web_App SHALL hold a Sample_Preview for each of the 6 Samples in `/web/public/samples/`, byte-identical to the Model_Bundle file the Sample was copied from.

### Requirement 6: Square cutting and edge padding

**User Story:** As the developer, I want the artwork cut into model-sized squares exactly as the contract says, so that every part of the artwork gets its own mark.

#### Acceptance Criteria

1. FOR ALL Artwork widths w and heights h from 1 to Max_Image_Side, THE Label_Server SHALL cut ceil(w / TILE_PX) × ceil(h / TILE_PX) Artwork_Squares and SHALL run the Embedder exactly once per Artwork_Square.
2. WHEN the Label_Server marks an Artwork of Artwork_Size, THE Label_Server SHALL run the Embedder exactly 6 times.
3. FOR ALL Artworks, THE Label_Server SHALL give each Artwork_Square the pixels of the Artwork at the same positions wherever the Artwork_Square overlaps the Artwork.
4. FOR ALL Artworks, THE Label_Server SHALL fill each Artwork_Square pixel at column x and row y that lies outside the Artwork with the Artwork pixel at column min(x, w − 1) and row min(y, h − 1), where w and h are the Artwork width and height.
5. FOR ALL Artworks, WHEN the Artwork_Squares are pasted back at their positions and cropped to the Artwork width and height without any Embedder run, THE Label_Server SHALL reproduce the Artwork exactly (round-trip property of cutting and pasting).
6. THE Label_Server SHALL give every Embedder run its own Artwork_Square, so that no marked square is copied to another position.
7. THE Label_Server SHALL convert 8-bit pixels to Embedder input as value / 255 in RGB channel order and NCHW layout, and SHALL convert Embedder output to 8-bit pixels as round(value × 255).
8. THE Label_Server SHALL run the Embedder with ONNX Runtime on the CPU, without PyTorch.

### Requirement 7: Label layout and corner markers

**User Story:** As a visitor, I want the label to have the same layout and corner markers as the bundle's own label, so that the scanner can find and read it.

#### Acceptance Criteria

1. THE Label_Server SHALL make every Marked_Label 876 × 1144 px with the Label_Layout.
2. THE Label_Server SHALL place the top-left pixel of the Marked_Artwork at pixel (169, 169) of the Marked_Label.
3. THE Label_Server SHALL draw Corner_Marker id k with its top-left pixel at (round(cx_k × PX_PER_MM) − 54, round(cy_k × PX_PER_MM) − 54), where (cx_k, cy_k) is `tag_centres_mm[k]` of the Label_Layout, for k = 0, 1, 2, 3.
4. THE Label_Server SHALL produce the 108 × 108 px region of each Corner_Marker with pixels identical to the same region of the Whole_Label_Fixture's `label.png`.
5. THE Label_Server SHALL make every Marked_Label pixel that lies outside the Marked_Artwork and outside the four Corner_Markers white (255, 255, 255).
6. FOR ALL Message_Bits and Artworks, THE Label_Server SHALL produce a Marked_Label whose pixels outside the Marked_Artwork are identical to the pixels outside the artwork in the Whole_Label_Fixture's `label.png`.
7. THE Label_Server SHALL write the Marked_Label as an 8-bit RGB PNG with a pHYs chunk of 7680 pixels per metre on both axes (PRINT_DPI) and a text chunk that holds the Bundle_ID.

### Requirement 8: Server fixture tests

**User Story:** As the developer, I want the server checked against the bundle's own fixtures, so that a wiring mistake is found before anything is deployed.

#### Acceptance Criteria

1. THE Server_Fixture_Tests SHALL run the Label_Server's Embedder pipeline on `NN_tile.png` with the `bits` of `NN.json` for each of the Tile_Fixtures 01, 02 and 03, and SHALL pass each Tile_Fixture only when the 8-bit output is within the Embedder_Tolerance of `NN_marked.png`.
2. THE Server_Fixture_Tests SHALL run the Label_Endpoint with the Whole_Label_Fixture's `artwork.png` and the `bits` of `fixture.json`, and SHALL pass only when the pixels inside the artwork area are within the Embedder_Tolerance of `label.png`.
3. THE Server_Fixture_Tests SHALL pass the Whole_Label_Fixture only when every pixel outside the artwork area equals the pixel of `label.png` at the same position.
4. THE Server_Fixture_Tests SHALL count the Embedder runs for the Whole_Label_Fixture and SHALL pass only when the count equals `embedder_runs` of `fixture.json` (6).
5. THE Server_Fixture_Tests SHALL read the fixtures from the Server_Model_Copy, or from the folder named by a bundle-path environment variable when that variable is set.
6. IF a fixture file is missing, THEN THE Server_Fixture_Tests SHALL fail with an error that names the missing file, rather than skip.
7. THE Server_Fixture_Tests SHALL read the tolerance values from the Contract and from each fixture's JSON file.

### Requirement 9: Privacy, limits and secrets on the server

**User Story:** As a visitor, I want my upload forgotten after the response, so that the service keeps nothing of mine.

#### Acceptance Criteria

1. THE Label_Server SHALL hold Uploaded_Artworks, Artworks and Marked_Labels only in memory, and SHALL release them when the response is sent.
2. THE Label_Server SHALL write no Uploaded_Artwork, Artwork, Marked_Label or Message_Bits to disk, a database or any external service.
3. THE Label_Server SHALL log for each Label_Request only the status code, the duration, the artwork source kind (Sample_ID or upload) and the upload byte count.
4. THE Label_Server SHALL run with no secrets, API keys or credentials in its code, its configuration files or its container image.
5. THE Label_Server SHALL process at most one Embedder run at a time per instance, so that a burst of requests waits in line instead of exceeding the 2 GiB memory limit.

### Requirement 10: Health endpoint

**User Story:** As the web app and the operator, I want a health endpoint that names the bundle, so that I can tell the server is awake and which model it serves.

#### Acceptance Criteria

1. WHEN the Health_Endpoint receives a GET request, THE Health_Endpoint SHALL respond with status 200 and a JSON body that holds a status field and the Bundle_ID.
2. THE Health_Endpoint SHALL respond only after the Embedder is loaded, so that a status 200 response means the Label_Endpoint can serve requests.
3. THE Health_Endpoint SHALL include the list of Sample_IDs in its JSON body.

### Requirement 11: CORS

**User Story:** As the operator, I want browsers to call the server only from the Tilemark site, so that other sites cannot use it through a visitor's browser.

#### Acceptance Criteria

1. THE Label_Server SHALL read Allowed_Origins from an environment variable.
2. WHEN a request carries an Origin header that is in Allowed_Origins, THE Label_Server SHALL respond with an `Access-Control-Allow-Origin` header equal to that origin.
3. IF a request carries an Origin header that is not in Allowed_Origins, THEN THE Label_Server SHALL respond without any `Access-Control-Allow-Origin` header.
4. THE Deploy_Commands SHALL set Allowed_Origins to the Site_Origin only.
5. THE README SHALL state that CORS limits only browser calls, and that the Label_Server is publicly reachable by non-browser clients.

### Requirement 12: Container image and Cloud Run deploy

**User Story:** As the user, I want a container with the model inside and deploy commands I run myself, so that I control the Google credentials.

#### Acceptance Criteria

1. THE Label_Server Dockerfile SHALL copy the Server_Model_Copy and the Sample_Folder into the container image, so that the container needs no download at start.
2. IF the `embedder.onnx` file given to the container build is a Git LFS pointer instead of the model, THEN THE container build SHALL fail with an error that tells the user to run `git lfs pull`.
3. THE Deploy_Commands SHALL deploy to Cloud Run with minimum instances 0, maximum instances 2, 2 GiB memory, 2 CPU and unauthenticated (public) access.
4. THE Deploy_Commands SHALL run the Server_Fixture_Tests before the image build, and SHALL stop before the image build if any Server_Fixture_Test fails.
5. THE README SHALL give the Deploy_Commands for the user to run with the user's own Google Cloud credentials.
6. THE Kiro_Agent SHALL run no command that uses Google Cloud credentials, and SHALL leave the Deploy_Commands to the user.
7. THE Deploy_Commands SHALL set the Cloud Run `--concurrency` flag to Max_Concurrency (4), because image decoding, the Artwork_Fit and PNG writing run outside the one-Embedder-run-at-a-time rule of Requirement 9.5 and add memory per request.
8. THE Deploy_Commands SHALL set the Cloud Run `--timeout` flag to Server_Request_Timeout (120 s).

### Requirement 13: Reader core

**User Story:** As the developer, I want one in-browser reader core that matches the bundle's reader exactly, so that the self-check and the later camera scanner use the same tested code.

#### Acceptance Criteria

1. THE Reader_Core SHALL load `reader.onnx` and `contract.json` from the Web_Model_Copy.
2. THE Reader_Core SHALL convert a 384 × 384 RGBA tile into Reader input as `imageToInput` in `/docs/model-contract.md` defines: RGB channels only, value / 255, NCHW layout, alpha dropped.
3. FOR ALL 384 × 384 RGBA tiles, THE Reader_Core input conversion SHALL put the red, green and blue value of the pixel at column j, row i at input positions [0][0][i][j], [0][1][i][j] and [0][2][i][j], each equal to the 8-bit value / 255.
4. THE Reader_Core SHALL run the Reader with the ONNX Runtime Web `wasm` or `webgpu` execution provider, and SHALL use no `webgl` execution provider.
5. WHEN the Reader_Core is given one or more tiles, THE Reader_Core SHALL average the logits element-wise across those tiles, set bit i to 1 when the averaged logit i is greater than 0 and to 0 otherwise, and decode the bits with `decodeMessage`.
6. FOR ALL lists of logit arrays, THE Reader_Core averaging SHALL be independent of the order of the arrays (confluence property).
7. FOR ALL logit arrays, THE Reader_Core SHALL give the same bits for a list holding that one array as for a list holding that array repeated k times, for k from 1 to 8 (idempotence of averaging).
8. THE Reader_Core SHALL pass Reader_Check_1 on each of the Reader_Fixtures 01 to 05.
9. IF a Reader_Fixture file is missing, THEN THE Reader_Check_1 test SHALL fail with an error that names the missing file, rather than skip.
10. THE Reader_Core SHALL take plain pixel data (width, height and an RGBA byte array) and SHALL have no imports from UI modules, DOM APIs or camera APIs, so that the Reader_Core tests run in Node under Vitest.
11. IF `reader.onnx` fails to load, THEN THE Reader_Core SHALL report an error that names the file and the execution provider tried.
12. WHEN the Reader_Core completes a Reader run, THE Reader_Core SHALL return Run_Stats as part of the result: the time taken in milliseconds, the Execution_Provider actually used, and the Multi_Threaded flag.
13. THE Reader_Core SHALL set the Multi_Threaded flag to true only when the Execution_Provider is `wasm`, `numThreads` is greater than 1, and the global `crossOriginIsolated` value is true.
14. WHILE the page lacks Cross_Origin_Isolation, THE Reader_Core SHALL run the Reader on single-threaded WASM or on `webgpu`, and SHALL report the Multi_Threaded flag as false.

### Requirement 14: Product_ID choice

**User Story:** As a visitor, I want every label I create to carry a fresh ID, so that my label does not collide with the reserved ID or the pre-made labels.

#### Acceptance Criteria

1. WHEN a Create_Attempt starts, THE Create_Screen SHALL choose the Product_ID from 32 random bits given by `crypto.getRandomValues`.
2. FOR ALL random 32-bit values, THE Create_Screen SHALL choose a Product_ID that is not the Reserved_ID and not one of the Pre_Made_IDs.
3. IF the random value is the Reserved_ID or one of the Pre_Made_IDs, THEN THE Create_Screen SHALL draw a new random value.
4. FOR ALL random 32-bit values that are not the Reserved_ID and not a Pre_Made_ID, THE Create_Screen SHALL use the value unchanged as the Product_ID, so that every allowed Product_ID can be chosen.
5. THE Create_Screen SHALL build the Message_Bits with `encodeMessage` of the Message_Codec, and SHALL contain no other implementation of the Message.
6. FOR ALL Product_IDs chosen by the Create_Screen, `decodeMessage` applied to the Message_Bits SHALL return that Product_ID (round-trip property).

### Requirement 15: Create screen

**User Story:** As a visitor, I want to pick an artwork, name my product and press Create, so that I get a label of my own in a few steps.

#### Acceptance Criteria

1. THE Create_Screen SHALL be reachable at the Create_Route of the deployed site.
2. THE Create_Screen SHALL offer the Samples as artwork choices, and SHALL show no upload control unless Upload_Support is delivered.
3. THE Create_Screen SHALL offer a Product_Name text field that accepts 1 to Max_Product_Name_Length characters after leading and trailing white space is removed.
4. WHILE the Product_Name is empty after trimming or longer than Max_Product_Name_Length, THE Create_Screen SHALL disable the Create button and show the accepted length.
5. WHERE Upload_Support is delivered, IF the visitor chooses an upload larger than Max_Upload_Bytes or of a type other than PNG or JPEG, THEN THE Create_Screen SHALL show an error that states the limit, without sending a Label_Request.
6. WHEN the visitor presses Create, THE Create_Screen SHALL start the first Create_Attempt and SHALL disable the Create button until the Create_Attempts end.
7. THE Create_Screen SHALL send the Product_Name nowhere; the Label_Request SHALL carry only the artwork choice and the Message_Bits.
8. IF the Label_Endpoint responds with a status 4xx error, THEN THE Create_Screen SHALL show the error message from the response and SHALL re-enable the Create button.
9. WHERE Upload_Support is delivered, THE Create_Screen SHALL offer an upload control next to the Samples, labelled "experimental".

### Requirement 16: Self-check and retry

**User Story:** As a visitor, I want the site to read my label before showing it, so that I only get labels that actually scan.

#### Acceptance Criteria

1. WHEN the Create_Screen receives a Marked_Label, THE Create_Screen SHALL run the Self_Check on every Whole_Tile of the Marked_Label, reading each Whole_Tile as 8-bit pixels from the decoded PNG.
2. THE Self_Check SHALL read each Whole_Tile separately with the Reader_Core and SHALL count a Whole_Tile as passed when `decodeMessage` returns the Product_ID of the current Create_Attempt.
3. THE Self_Check SHALL take the Whole_Tile positions from the Label_Layout, so that a Marked_Label of Artwork_Size gives 2 Whole_Tiles at label pixels (169, 169) and (169, 553).
4. FOR ALL Artwork sizes, THE Self_Check SHALL select exactly the Artwork_Squares that lie fully inside the Artwork, which is floor(w / TILE_PX) × floor(h / TILE_PX) Whole_Tiles for an Artwork of width w and height h.
5. THE Self_Check SHALL read Self_Check_Threshold from a named configuration value set to 2 (of 2 Whole_Tiles), as approved on 2026-11-29.
6. WHEN the number of passed Whole_Tiles is greater than or equal to Self_Check_Threshold, THE Create_Screen SHALL show the Marked_Label in the Result_View.
7. IF the number of passed Whole_Tiles is less than Self_Check_Threshold and fewer than Max_Create_Attempts Create_Attempts have run, THEN THE Create_Screen SHALL start a new Create_Attempt with a fresh random Product_ID chosen as Requirement 14 states.
8. IF Max_Create_Attempts Create_Attempts have run and none passed the Self_Check, THEN THE Create_Screen SHALL show a message that the artwork is too plain to carry a mark and suggest choosing a sample or a busier picture.
9. WHILE Create_Attempts run, THE Create_Screen SHALL show which Create_Attempt of Max_Create_Attempts is running.

### Requirement 17: Result view

**User Story:** As a visitor, I want to see, download, enlarge and scan my label, so that I can print it or show it on a screen.

#### Acceptance Criteria

1. THE Result_View SHALL show the Artwork the visitor chose and the Marked_Label side by side.
2. THE Result_View SHALL offer a PNG download of the Marked_Label with bytes identical to the Label_Endpoint response, so that the pHYs chunk gives 7680 pixels per metre (PRINT_DPI) and one tile prints 50 mm wide.
3. THE Result_View SHALL name the downloaded file with the Product_ID and the Bundle_ID.
4. THE Result_View SHALL offer a full-screen view of the Marked_Label that keeps the label's aspect ratio and scales the label with nearest-neighbour or no smoothing.
5. THE Result_View SHALL show a QR code that encodes the Scanner_URL for the Product_ID and Product_Name of the shown label.
6. THE Result_View SHALL show the Product_ID and the Product_Name of the shown label.
7. THE Web_App SHALL define the Scanner_Path in exactly one named configuration value, `SCANNER_PATH`, set to `./` (the site root) until the scanner spec fixes the scanner route.
8. THE Web_App SHALL keep the Fragment from the Scanner_URL in the QR code to the page at the Scanner_Path: the site entry at the Scanner_Path and any redirect, 404 handling or base-path normalisation in the Web_App SHALL keep `location.hash` unchanged.

### Requirement 18: URL fragment

**User Story:** As a visitor, I want the QR code to open the scanner with my product's ID and name, so that the scanner recognises a label I just made.

#### Acceptance Criteria

1. THE Fragment_Codec SHALL format a Product_ID and Product_Name as `#id=<decimal Product_ID>&name=<Product_Name percent-encoded with encodeURIComponent>`.
2. FOR ALL Product_IDs in [1, 2^32 − 1] and all Product_Names of 1 to Max_Product_Name_Length characters, parsing the formatted Fragment with the Fragment_Codec SHALL return the same Product_ID and Product_Name (round-trip property).
3. IF a Fragment has no `id`, an `id` that is not a decimal integer in [1, 2^32 − 1], or an `id` with leading zeros, signs or white space, THEN THE Fragment_Codec SHALL return no result.
4. IF a Fragment has a missing or empty `name`, a `name` that is not valid percent-encoding, or a decoded `name` longer than Max_Product_Name_Length, THEN THE Fragment_Codec SHALL return no result.
5. FOR ALL strings given to the Fragment_Codec parser, THE Fragment_Codec SHALL return either a result or no result without throwing an exception.
6. THE Fragment_Codec SHALL have no imports from UI modules, DOM APIs or camera APIs.

### Requirement 19: Scanner accepts the fragment

**User Story:** As a visitor scanning my own label, I want the scanner to know my new ID, so that the catalog check of the scanner spec does not discard it.

The scanner screen itself is out of scope. In scope are the Fragment_Codec (Requirement 18) and one function that builds the Session_Catalog.

#### Acceptance Criteria

1. WHEN the scanner page opens with a Fragment that the Fragment_Codec parses, THE Session_Catalog SHALL contain the parsed Product_ID with the parsed Product_Name as its display name, in addition to the Product_IDs of the base Product_Catalog.
2. IF the scanner page opens with a Fragment that the Fragment_Codec does not parse, THEN THE Session_Catalog SHALL equal the base Product_Catalog.
3. FOR ALL base Product_Catalogs and parsed Fragments, THE Session_Catalog SHALL contain every Product_ID of the base Product_Catalog (the fragment only adds).
4. THE Session_Catalog SHALL keep the Reserved_ID out, regardless of the Fragment.
5. THE Session_Catalog SHALL leave the scanner spec's Confirmation_Count and consecutive-match rule unchanged, so that a fragment-provided Product_ID is shown only after 2 consecutive Decode_Attempts return the Product_ID.
6. THE Session_Catalog SHALL last for the browser session of the scanner page only, and SHALL store nothing in persistent browser storage.

### Requirement 20: Sleeping or unreachable server

**User Story:** As a visitor, I want to know when the server is waking up, and still have labels to scan when it is down, so that the demo never stalls on the server.

#### Acceptance Criteria

1. WHEN the Create_Screen opens, THE Create_Screen SHALL send a request to the Health_Endpoint.
2. WHILE the page is not yet Health_Confirmed and a request to the Label_Server is pending for longer than 2 seconds and less than Wake_Timeout, THE Create_Screen SHALL show a "waking up" state that explains that the server starts on demand.
3. IF the Health_Endpoint gives no response within Wake_Timeout, or the health request fails with a network error or a status 5xx error, THEN THE Create_Screen SHALL show that the server is unreachable and offer the Pre_Made_Labels.
4. THE Create_Screen SHALL label each offered Pre_Made_Label as "pre-made" next to the label image.
5. IF the web build has no Server_URL, THEN THE Create_Screen SHALL treat the Label_Server as unreachable and offer the Pre_Made_Labels.
6. WHEN the visitor chooses a Pre_Made_Label, THE Create_Screen SHALL show the Pre_Made_Label in the Result_View with its Product_ID from the Pre_Made_IDs, a QR code for its Scanner_URL, and the "pre-made" label.
7. THE Web_App SHALL serve the Pre_Made_Labels from files in `/web`, so that offering them needs no request to the Label_Server.
8. WHILE the Create_Screen shows the "waking up" state, THE Create_Screen SHALL offer the Pre_Made_Labels as a "skip the wait" choice.
9. WHILE the Cold_Start_Time is unknown, THE Web_App SHALL set Wake_Timeout to the placeholder 30 s, marked "unmeasured" next to the value in code and in the README.
10. WHEN the user reports the measured Cold_Start_Time, THE Kiro_Agent SHALL set Wake_Timeout from the Cold_Start_Time as the design states, record the measured Cold_Start_Time and its date in the README, and remove the "unmeasured" marks.
11. WHILE the user has not reported a measured warm label time, THE Web_App SHALL set Label_Time to the placeholder 20 s, marked "unmeasured" next to the value in code and in the README, and SHALL set Label_Request_Timeout to Wake_Timeout + Label_Time.
12. WHILE the page is Health_Confirmed and a Label_Request is pending, THE Create_Screen SHALL show "Making your label (attempt k of 3)", with k the running Create_Attempt, in place of the "waking up" state.
13. IF a Label_Request gives no response within Label_Request_Timeout, or fails with a network error or a status 5xx error, THEN THE Create_Screen SHALL show that the server is unreachable and offer the Pre_Made_Labels exactly as Requirement 20.3 states for the health request.

### Requirement 21: Scanning without the server

**User Story:** As a shopper, I want scanning to work with the server down, so that the checkout demo depends only on the site.

#### Acceptance Criteria

1. THE Reader_Core SHALL load every file it needs from the site origin, without any request to the Label_Server.
2. THE Web_App modules used for scanning (Reader_Core, Message_Codec, Fragment_Codec and Session_Catalog) SHALL have no imports of the module that calls the Label_Server.
3. THE Web_App build SHALL read the Server_URL from a build-time environment variable, and SHALL contain no Label_Server URL in source code.

### Requirement 22: README

**User Story:** As a new developer, I want one README that explains the live site, local setup and the model file, so that I can run both parts myself.

#### Acceptance Criteria

1. THE README SHALL list the live site URL and the live Label_Server URL, with the Label_Server URL marked as known after the first deploy.
2. THE README SHALL give the commands to install, test and run `/web` locally, including the environment variable for the Server_URL.
3. THE README SHALL give the commands to install, test and run `/server` locally, including the environment variables for Allowed_Origins and the bundle path.
4. THE README SHALL state that `embedder.onnx` is stored through Git LFS, that `git lfs install` and `git lfs pull` fetch the model, and that the Server_Model_Copy is a byte-identical copy of the Model_Bundle checked by size and SHA-256 at start.
5. THE README SHALL give the Deploy_Commands of Requirement 12.

### Requirement 23: Project rules

**User Story:** As Tony, the maintainer, I want the feature to follow the project rules, so that the frozen model contract and the repository stay intact.

#### Acceptance Criteria

1. THE Feature SHALL keep the Message at 64 bits and the tile at 384 px.
2. THE Feature SHALL create, edit or delete no file under `/training`.
3. THE Feature SHALL use only dependencies with MIT-compatible licences and no paid dependencies, and SHALL use no PyTorch in `/server`.
4. THE Repository SHALL keep `/.kiro` committed and out of `.gitignore`.
5. THE Repository SHALL contain no secrets, `.env` files, model checkpoints or datasets.
6. THE Feature SHALL be committed on the Work_Branch, with commit messages that start with `web:` for `/web` work, `server:` for `/server` work, and `docs:` for spec and documentation work (`/.kiro/specs`, `/.kiro/steering`, `/docs`, `README.md`).
7. THE Web_App test suite SHALL keep all existing Message_Codec property tests passing.
8. THE Kiro_Agent SHALL do the Feature's work only on the Work_Branch, created from master after the user merged the Demo_Pipeline_Branch into master, and SHALL commit nothing on the Demo_Pipeline_Branch or on master.
9. WHEN the Kiro_Agent finishes a Delivery_Group, THE Repository SHALL build the Web_App, pass all Web_App and Label_Server tests that exist at that point, and keep the deployed site working.
10. THE Label_Server property tests SHALL use plain pytest with a NumPy random generator created from a fixed seed, run at least 100 cases each, and use no Hypothesis (MPL-2.0).

### Requirement 24: Hosting and single-threaded reading

**User Story:** As the developer, I want the design to state what GitHub Pages hosting means for the reader's speed, so that timing results are read correctly.

#### Acceptance Criteria

1. THE Web_App SHALL stay hosted on GitHub Pages at the Site_Origin.
2. THE Design_Document SHALL state that GitHub Pages cannot send the COOP and COEP headers needed for Cross_Origin_Isolation, so that `SharedArrayBuffer` is unavailable and ONNX Runtime Web's WASM runs single-threaded on the deployed site.
3. THE Design_Document SHALL state what single-threaded WASM means for the time of one Reader run and of the Self_Check, measured against the targets of 100 ms per decode attempt and 500 ms per successful read.
4. WHILE the deployed site lacks Cross_Origin_Isolation, THE Reader_Core SHALL read tiles and report Run_Stats as Requirement 13.12 to 13.14 state.
5. THE Measure_Page SHALL offer a Reader_Benchmark that runs the Reader_Core 20 times on one tile after session creation and shows the time of each run in milliseconds, the median and mean, the Execution_Provider used, `numThreads` and the `crossOriginIsolated` value, readable on a phone on the deployed site.
6. THE Feature SHALL add no coi-serviceworker and no other change to the hosting of the Web_App; the scanner spec decides the hosting from the Reader_Benchmark numbers.

### Requirement 25: Pre-made label checks

**User Story:** As the developer, I want each pre-made label proven readable by the shipped reader, so that the fallback labels scan when the server is down.

#### Acceptance Criteria

1. THE Web_App SHALL hold each Pre_Made_Label's `label.png` and `label.json` byte-identical to the file of the same name in `/training/export/demo-fixtures/synthetic/<Product_ID>/`.
2. THE Pre_Made_Label_Test SHALL take the Whole_Tile positions of each Pre_Made_Label from the `whole_tiles` list of that label's `label.json`, at label pixel (round(x mm × PX_PER_MM), round(y mm × PX_PER_MM)).
3. THE Pre_Made_Label_Test SHALL read each Whole_Tile of `label.png` directly as a TILE_PX × TILE_PX patch with the Reader_Core, without the flatten step, because `label.png` is drawn at PX_PER_MM.
4. THE Pre_Made_Label_Test SHALL pass only when every Whole_Tile, read separately, decodes to 1001, 1002 and 1003 for the Pre_Made_Labels of folders 1001, 1002 and 1003 respectively.
5. THE Pre_Made_Label_Test SHALL pass only when the `bundle_id` of each Pre_Made_Label's `label.json` equals either the Bundle_ID or the Reader_From_Bundle_ID.
6. IF a Pre_Made_Label fails to decode to its Product_ID or names a `bundle_id` other than the Bundle_ID and the Reader_From_Bundle_ID, THEN THE Kiro_Agent SHALL stop work on the Pre_Made_Labels and report the label, the decoded result and the `bundle_id` to the user, without shipping that Pre_Made_Label and without any workaround.
