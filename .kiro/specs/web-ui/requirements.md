# Requirements Document: Web UI (Direction A, "Inspection bench")

## Introduction

Tilemark hides a product ID in label artwork that repeats as a tile across the whole package, so a phone camera reads it from any side. Hackathon judges use the web app for a few minutes in two roles: a seller who makes a marked label, and a person who scans it. This spec replaces the Vite starter Home page, adds the Scan and Make a label pages, and brings the Camera check page into the same design system.

The Race page is out of scope for this spec. It keeps its own spec in `.kiro/specs/race/`.

Design source: #[[file:design/tilemark-design/HANDOFF.md]]. Tokens: #[[file:design/tilemark-design/tokens.css]].

## Glossary

- **Reader**: the existing in-browser model that finds tiles and decodes the ID.
- **Candidate**: a frame where the reader sees a possible tile but has not confirmed a product.
- **Confirmed read**: the reader has decoded and verified an ID that maps to a known product.
- **Label service**: a Cloud Run service that takes a product name and artwork and returns a marked label (contract in design.md).

## Requirements

### Requirement 1: Design foundation

**User Story:** As a judge, I want every page to look like one product, so that the demo does not read as a test page.

#### Acceptance Criteria

1. THE web app SHALL define all colours, type sizes, spacing, radii, sizes and motion values as CSS variables in `web/src/ui/tokens.css`, matching `design/tilemark-design/tokens.css`.
2. THE web app SHALL style the Home, Scan, Make a label and Camera check pages only with those variables and with shared rules in `web/src/ui/base.css`.
3. THE web app SHALL self-host IBM Plex Sans and IBM Plex Mono (weights 400 and 500, Latin subset, WOFF2) with `font-display: swap`, and SHALL ship the SIL Open Font License text in `web/public/licenses/`.
4. THE web app SHALL set `color-scheme: dark` and `<meta name="theme-color" content="#101214">` on every page in scope, with the titles `Tilemark`, `Tilemark · Scan`, `Tilemark · Make a label` and `Tilemark · Camera check`.
5. WHEN the user prefers reduced motion THEN THE web app SHALL run no transitions or animations.
6. THE web app SHALL make every interactive element at least 44 px tall and wide, and SHALL show a 2 px accent focus ring on `:focus-visible`.
7. THE web app SHALL show the crop-mark wordmark at the top of every page in scope, linking to Home.

### Requirement 2: Landing

**User Story:** As a judge opening the root URL, I want to understand Tilemark and start trying it in seconds.

#### Acceptance Criteria

1. WHEN a visitor opens `/` THEN THE app SHALL show:
   - the wordmark
   - the real marked label for ID 1001 on paper white with crop marks, captioned `ID 1001 · hidden in every 50 mm tile`
   - the headline "No barcode on the box. It reads anyway"
   - two sentences explaining Tilemark
   - a primary "Scan" action and a secondary "Make a label" action
2. WHEN the viewport is 900 px wide or more THEN THE app SHALL place the text and actions in a left column and the label on the right.
3. THE app SHALL show the line "No printer? Make a label here, then open Tilemark on your phone and scan this screen" (on the phone layout: "No printer? Make a label on a laptop, then scan the laptop screen with your phone").
4. THE app SHALL remove all Vite starter content, assets, icons and the counter.

### Requirement 3: Scan

**User Story:** As a judge, I want to point my phone at any side of a package and see which product it is.

#### Acceptance Criteria

1. THE scan page SHALL show the camera view filling the screen, with no aim box, brackets or alignment guide.
2. WHILE camera permission has not been granted THEN THE scan page SHALL show:
   - "Camera off"
   - the line "Tilemark reads the package through your camera"
   - "Chrome will ask once. Tap Allow"
   - a primary "Turn on camera" button
3. IF `getUserMedia` fails with `NotAllowedError` THEN THE scan page SHALL show:
   - "Camera blocked" in the error colour
   - "Allow camera access for this site, then reload"
   - the steps to allow it in Chrome
   - the error name and message as a muted mono line
   - a primary "Reload" button
4. IF `getUserMedia` is unavailable THEN THE scan page SHALL show "This page needs HTTPS to use the camera" with the technical line.
5. WHILE the reader model is loading THEN THE scan page SHALL show "Loading the reader" and a progress bar driven by the bytes downloaded.
6. WHILE the reader is running without a candidate THEN THE scan page SHALL show "Looking" and "Point the camera at any side of the package".
7. WHEN the reader has a candidate that is not confirmed THEN THE scan page SHALL show "Not sure yet", the hint "Hold still, or move a little closer" and a dashed neutral outline at the candidate tile, and SHALL NOT show any product.
8. WHEN the reader confirms a product THEN THE scan page SHALL:
   - outline the found tile on the video in accent, using `ReadDetail.tileCorners`
   - show an `ID 1001` tag on the outline
   - show a result sheet with "Confirmed · ID 1001", the product name at 32/40, "Read in <time> s" and a primary "Scan another" button
9. WHEN the user taps "Scan another" THEN THE scan page SHALL clear the outline and the result and return to Looking.
10. THE scan page SHALL NOT display a product name or ID before a confirmed read.

### Requirement 4: Make a label

**User Story:** As a judge playing the seller, I want to make a marked label from a product name and artwork, then download or print it.

#### Acceptance Criteria

1. THE make page SHALL show:
   - a "Product name" text field
   - an "Artwork" picker with three preset artworks and an Upload tile accepting PNG or JPG
   - a primary "Make label" button
2. IF the user taps "Make label" with an empty product name THEN THE make page SHALL show "Add a product name" under the field and SHALL NOT submit.
3. WHEN the user taps "Make label" with a name and artwork THEN THE make page SHALL:
   - send them to the label service
   - show the artwork with crop marks and "Hiding the ID in your artwork"
   - show a progress bar driven by the progress the service reports
4. WHEN the label service returns a marked label THEN THE make page SHALL show:
   - "Label ready", the product name and its ID
   - the original and the marked label side by side
   - the line "They look the same. Only the marked one reads"
   - a primary "Download" button and a secondary "Print" button
5. IF the label service fails or times out THEN THE make page SHALL return to the form with the user's name and artwork kept, and show a plain error line with the technical message as a muted mono line.
6. WHEN the viewport is 900 px wide or more THEN THE make page SHALL show the form or status in a left column and the label preview at larger size on the right.
7. WHERE the desktop result is shown, THE make page SHALL show the line "No printer? Open Tilemark on your phone, tap Scan and point it at the marked label on this screen".

### Requirement 5: Camera check page

**User Story:** As the team, I want the calibration page to look like the same app.

#### Acceptance Criteria

1. THE measure page SHALL use the tokens, the wordmark row with "Camera check" on the right, 44 px controls, plain labels without colons or pipes, and the same camera error copy as Scan.
