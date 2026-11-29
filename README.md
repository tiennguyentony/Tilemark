# Tilemark

Tilemark hides a product ID inside artwork that tiles across a whole package, so a camera can read it from any side. Built for Kiroween 2026, category Resurrection.

## Hosting

Two copies of the site run side by side until Tony confirms the Vercel site works on his phone. Both serve the same `npm run build` output from `/web`: Vite's `base` is `'./'` and every URL a page builds is relative to the page, so one build works at the Vercel root and under `/ShadowCode/` on GitHub Pages.

| Site | URL | Cross-origin isolated | Reader |
|---|---|---|---|
| Vercel (production) | `<SITE_ORIGIN>` (known after the first Vercel deploy) | yes | multi-threaded WASM |
| GitHub Pages | https://tiennguyentony.github.io/ShadowCode/ | no | single-threaded WASM |

Pages on each site: the landing page at the root, the label maker at `create/` and the scan page at `scan/` (both added later in this spec), the race at `race/` and the benchmark at `measure/`. The GitHub Pages build gets no `VITE_LABEL_SERVER_URL`, so its label maker has no Label_Server and offers the pre-made labels for IDs 1001 to 1003. The Label_Server URL is known after the user's first Cloud Run deploy.

### Why the COOP and COEP headers

`vercel.json` sends `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: require-corp` on every response. With both headers the page is cross-origin isolated (`crossOriginIsolated` is `true`), which lets the browser use `SharedArrayBuffer`. ONNX Runtime Web needs that to run the reader on several WASM threads (`numThreads = min(4, hardwareConcurrency)`). GitHub Pages cannot send these headers, so the reader there runs on one thread. Because of COEP, every page loads its files from its own origin; the only cross-origin requests go to the Label_Server, which answers with CORS headers.

### Vercel steps (Tony runs these)

Kiro holds no Vercel credentials and runs none of these steps.

1. In Vercel, import the GitHub repository as a new project. Leave the Root Directory unchanged: `vercel.json` is at the repository root and sets the install command, build command and output folder (`web/dist`).
2. Leave Git LFS support off. The only LFS file is `server/models/<bundle_id>/embedder.onnx`, which the site does not use; Vercel then clones it as a small pointer file.
3. Report the production URL so `<SITE_ORIGIN>` here and in the Label_Server's `ALLOWED_ORIGINS` can be filled in.
4. Once the Label_Server URL is known, set `VITE_LABEL_SERVER_URL` to it for the Production environment and redeploy.

Preview deployments have their own origins, which are not in the Label_Server's `ALLOWED_ORIGINS`. The label maker on a preview falls back to the pre-made labels.

### GitHub Pages

GitHub Pages keeps deploying through `.github/workflows/deploy-web.yml` until Tony confirms the Vercel site works on his phone. Switching it off is task 31 of the create-label spec and runs only when Tony asks for it.
