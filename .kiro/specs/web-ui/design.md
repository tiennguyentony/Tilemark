# Design Document: Web UI (Direction A, "Inspection bench")

## Overview

One visual system for Home, Scan, Make a label and Camera check, taken from the design canvas.

- Full handoff: #[[file:design/tilemark-design/HANDOFF.md]]
- Tokens: #[[file:design/tilemark-design/tokens.css]]
- Every screen state has a reference file in `design/tilemark-design/designs/`, and the component sheet is `A-Handoff.dc.html`. These files are reference markup with inline styles, not runnable pages: ignore the `<x-dc>`, `<helmet>` and `<sc-if>` tags and the `data-dc-script` block.
- The `A-Race-*` designs are out of scope here; the race keeps its own spec.

## Architecture

Vite multi-page app. Add the two new pages to `build.rollupOptions.input` in `vite.config.ts`.

| Page | HTML | Script | Reference designs |
|---|---|---|---|
| Home | `web/index.html` | `web/src/main.ts` | `Main`, `A-Landing-Desktop` |
| Scan (new) | `web/scan/index.html` | `web/src/ui/scan.ts` | `A-Scan-*` |
| Make a label (new) | `web/make/index.html` | `web/src/ui/make.ts` | `A-Make-*` |
| Camera check | `web/measure/index.html` | `web/src/ui/measure.ts` | none; apply tokens and copy rules |

Shared files in `web/src/ui/`:

- **`tokens.css`:** copied from the handoff, including the `@font-face` rules. Linked first on every page in scope.
- **`base.css`:** shared rules, so the inline `<style>` blocks keep only page layout:
  - body and links
  - buttons: primary, secondary and text, each with default, pressed and disabled states
  - text field: default, focus and error
  - focus ring, error text, status line, progress bar, and a visually hidden helper
- **`wordmark.ts`:** the inline SVG crop-mark glyph (16 px, 1 px stroke, `currentColor`) plus "Tilemark", as a link to `/`. Optional page name on the right in `--tm-text-3`.
- **`cropMarks.ts`:** wraps a label preview in four pairs of crop marks (1 px, 12 px long, starting 4 px outside each corner).
- **`cameraErrors.ts`:** maps `getUserMedia` failures to plain copy for Scan and Camera check, keeping `name: message` for the muted line.
- **`tileOverlay.ts`:** a canvas over the video that draws quadrilaterals from `ReadDetail.tileCorners`, mapped from frame pixels to the `object-fit: cover` video box. Two styles:
  - candidate: 2 px dashed `--tm-bg` at 70 %
  - confirmed: 2 px `--tm-accent`, with an `ID nnnn` tag
- **`labelService.ts`:** the client for the Cloud Run label service (below).
- **`progress.ts`:** a helper that reads a `fetch` response body and reports downloaded bytes against `Content-Length`, for the reader model download.

Reuse the existing reader, camera and config modules (today used by the race page) without changing their behaviour. Do not change the `ReaderHint` type; map hints to display copy in the UI.

Fonts: IBM Plex Sans and IBM Plex Mono, 400 and 500, Latin subset, WOFF2 in `web/public/fonts/`, with the OFL text in `web/public/licenses/IBM-Plex-OFL.txt`. Tony approved the OFL licence. Note the exception in `.kiro/steering/tech.md`.

## Label service (Cloud Run)

The make page calls the Label_Server in `/server` (create-label spec), deployed on Cloud Run, the same service `/create/` uses. The web app reads its base URL from `VITE_LABEL_SERVER_URL` (one env var for both pages, documented in `web/.env.example`), with `/create/`'s URL rules: `https://…`, or `http://localhost:<port>` for development.

Contract (from `server/app/main.py` and `server/app/request.py`; confirmed against the deployed service on 2026-11-30, tasks 8 and 9):

```
POST {base}/label
  Content-Type: multipart/form-data   (no custom headers, so no CORS preflight)
  bits:      64 characters 0/1, encodeMessage(id)
  sample_id: a Sample_ID from GET /health     } exactly one of the two
  artwork:   PNG or JPEG file, at most 10 MiB } (each side 64 to 6000 px)
→ 200 image/png (876 x 1144 px, 195.072 dpi), header X-Tilemark-Bundle-Id
→ 400 / 404 / 413 / 415 / 500 JSON { "error": "…", "field"?: "…" }

GET {base}/health
→ 200 { "status": "ok", "bundle_id": "…", "samples": [ … ], "uploads": true }
```

- The page picks the product ID like `/create/` (random 32-bit, never 0 or 1001 to 1003) and never sends the product name.
- The reply is synchronous (3 to 4 s warm). There is no progress, so the marking state shows "Usually 3 to 4 s" and no bar. The client gives up after 60 s with "The label took too long. Try again".
- The service allows CORS only for the origins in its `ALLOWED_ORIGINS` env var (`server/app/config.py`), set on Cloud Run. Include the web origin and `http://localhost:5173` for development.
- Download saves the returned PNG as `tilemark-<id>.png`.
- Print opens the browser print dialog with only the marked label, at 114 × 149 mm.
- With `VITE_LABEL_SERVER_URL` empty, `npm run dev` uses a mock that returns the artwork unmarked; a production build shows "Label service not configured".
## Scan states

```
cameraOff --Turn on camera--> requesting
requesting --granted--> loadingReader --ready--> looking
requesting --NotAllowedError--> blocked --Reload--> (page reload)
looking --candidate--> notSure --lost--> looking
looking|notSure --confirmed--> confirmed --Scan another--> looking
any --stream ended--> stopped ("Camera stopped. Reload to continue")
```

- The bottom panel is a solid `--tm-bg` block with a status line (6 px dot + mono 14/20) and one hint at 20/28.
- A confirmed read replaces the panel with the result sheet (`--tm-surface`, 16 px top radius).
- "Read in" time runs from the start of Looking to the confirmed read.
- The loading progress bar uses `progress.ts`. If the model is already cached and loads in under 300 ms, skip the loading state.

## Make a label states

```
form --Make label (valid)--> submitting --202--> marking --done--> result
submitting|marking --failed or timeout--> form (inputs kept, error shown)
```

- Preset artworks live in `web/public/artwork/` (three PNGs at 114 : 149).
- The result shows the original and the marked image at the same size, so they look identical.

## Landing content

- The label image is the real marked label for ID 1001, copied to `web/public/label-1001.png`.
- Product names for IDs 1001 to 1003 come from `web/src/config.ts`.
- Tony supplies both. Until then, keep the current values and show no label image.

## Accessibility

- Contrast on `--tm-bg`: text 16.1:1, secondary 8.0:1, muted 5.0:1, accent 9.6:1, error 4.8:1.
- Every page has an `<h1>`, visually hidden where the design shows none.
- The status line uses `role="status"`, and errors use `role="alert"`.
- Progress bars use `role="progressbar"` with `aria-valuenow`.

## Testing

- Unit-test:
  - the Scan and Make a label state reducers
  - the camera-error mapping
  - the label service client against a mocked `fetch` (done, failed, timeout)
  - the `tileCorners` → video-box mapping for `object-fit: cover` at portrait and landscape aspect ratios
- Check each page at 375 × 812 and 1280 × 800 against the reference designs, and once with reduced motion on.

## Inputs still needed from Tony

1. The Cloud Run base URL: https://tilemark-label-809072094932.us-central1.run.app (contract confirmed, see above).
2. The product names for IDs 1001 to 1003.
3. The marked label PNG for ID 1001.
