# Tilemark

Tilemark hides a product ID inside artwork that tiles across a whole package, so a camera can read it from any side. Built for Kiroween 2026, category Resurrection.

## Hosting

Two copies of the site run side by side until Tony confirms the Vercel site works on his phone. Both serve the same `npm run build` output from `/web`: Vite's `base` is `'./'` and every URL a page builds is relative to the page, so one build works at the Vercel root and under `/ShadowCode/` on GitHub Pages.

| Site | URL | Cross-origin isolated | Reader |
|---|---|---|---|
| Vercel (production) | `<SITE_ORIGIN>` (known after the first Vercel deploy) | yes | multi-threaded WASM |
| GitHub Pages | https://tiennguyentony.github.io/ShadowCode/ | no | single-threaded WASM |

Pages on each site: the landing page at the root, the label maker at `create/` and the scan page at `scan/` (both added later in this spec), the race at `race/` and the benchmark at `measure/`. The GitHub Pages build gets no `VITE_LABEL_SERVER_URL`, so its label maker has no Label_Server and offers the pre-made labels for IDs 1001 to 1003. The Label_Server URL is known after the user's first Cloud Run deploy.

### The scan link keeps its Fragment

The QR code on a made label opens `<site root>scan/#id=<id>&name=<name>`. The scan page reads the label's ID and name from that Fragment (`location.hash`), so:

- the scan page route must keep `location.hash`; the page never rewrites its own URL;
- any redirect or base-path normalisation in front of `scan/` must keep the hash;
- the Vercel `trailingSlash` redirect and the GitHub Pages directory redirect (`/ShadowCode/scan` to `/ShadowCode/scan/`) keep it, because browsers carry the Fragment across a redirect whose `Location` has none.

The route lives in one value, `SCANNER_PATH = 'scan/'` in `web/src/ui/create/config.ts`. `web/src/ui/create/__tests__/scannerUrl.test.ts` checks the built URL under both hosts and checks that the scan page, its imports and `vercel.json` hold nothing that drops the hash.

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

## Label_Server

The Label_Server in `/server` hides an ID in label artwork and returns the label as a PNG. It is a Starlette app on uvicorn that runs `embedder.onnx` with ONNX Runtime on the CPU. It runs on Cloud Run.

Label_Server URL: known after the first deploy. After that deploy, Tony sets `VITE_LABEL_SERVER_URL` to that URL for Production in the Vercel project and redeploys the site (see "Vercel steps" above).

### The model file

- `server/models/20261129-0c5d0ac/embedder.onnx` (158,392,907 bytes) is larger than GitHub's 100 MiB file limit, so it is stored through Git LFS. Without LFS a clone holds a small text pointer file in its place.
- Fetch the real file once per clone, from the repository root:

  ```sh
  git lfs install
  git lfs pull
  ```

- Everything under `server/models/20261129-0c5d0ac/` is a byte-identical copy of the model bundle from `/training/export/20261129-0c5d0ac/`. Nobody edits these files.
- At start the server checks `embedder.onnx` against `models.embedder.bytes` and `models.embedder.sha256` in `contract.json`. If the size or SHA-256 differs, for example because the file is still an LFS pointer, the server does not start. The container build runs the same check (`python -m app.model_check models/20261129-0c5d0ac`) and fails with a message to run `git lfs pull`.

### Run the server locally

Python 3.12. Run from `/server`.

PowerShell:

```powershell
cd server
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements-dev.txt
python -m pytest -q
$env:ALLOWED_ORIGINS = "http://localhost:5173"
uvicorn app.main:app --port 8000
```

bash:

```sh
cd server
python3 -m venv .venv
. .venv/bin/activate
python -m pip install -r requirements-dev.txt
python -m pytest -q
ALLOWED_ORIGINS=http://localhost:5173 uvicorn app.main:app --port 8000
```

- `python -m pytest -q` runs every server test, including the Server_Fixture_Tests against the bundle's fixtures. A missing fixture file fails its test and names the path.
- `ALLOWED_ORIGINS` is a comma-separated list of browser origins that may call the server, for example `http://localhost:5173,http://localhost:4173` for the Vite dev server and `npm run preview`. Each entry is scheme, host and optional port, with no path or trailing slash. Unset or empty means no browser origin is allowed.
- `TILEMARK_BUNDLE_DIR` is the bundle folder. It defaults to `server/models/20261129-0c5d0ac`; set it only to use a copy elsewhere, for example `$env:TILEMARK_BUNDLE_DIR = "D:\bundles\20261129-0c5d0ac"` or `TILEMARK_BUNDLE_DIR=/path/to/20261129-0c5d0ac`.
- Check that it runs: open `http://localhost:8000/health`. Once the label maker exists (added later in this spec), use the local server from the site in development by setting `VITE_LABEL_SERVER_URL=http://localhost:8000` in `web/.env.local` (git-ignored) and running `npm run dev` in `/web`.

### CORS and logs

- CORS only limits which web pages can call the server from a visitor's browser. The Label_Server is public: any non-browser client (curl, a script) can call it, because the deploy uses `--allow-unauthenticated`.
- `ALLOWED_ORIGINS` holds production origins only. While GitHub Pages is live it holds `https://tiennguyentony.github.io` and the Vercel production URL `<SITE_ORIGIN>`; after the GitHub Pages deploy is removed (task 31) it holds `<SITE_ORIGIN>` only. Vercel preview origins are never listed.
- The app turns off uvicorn's access log and writes one JSON line per label request (`status`, `ms`, `source`, `upload_bytes`). Cloud Run's own platform request log, outside the container, still records every HTTP request.

### Deploy to Cloud Run (Tony runs these)

Kiro never runs these commands. Tony runs them from the repository root with his own Google Cloud credentials (`gcloud auth login` first). Replace `<PROJECT_ID>`, `<REGION>` (for example `europe-west1`) and `<SITE_ORIGIN>` (the Vercel production URL, `https://<project>.vercel.app`, once it is reported).

Before deploying:

- `git lfs pull` must have run, so that `embedder.onnx` is the real model and not a pointer.
- `--source .` uploads the `/server` folder to Cloud Build, about 170 MB, of which `embedder.onnx` is 158 MB. `server/.gcloudignore` leaves out `tests/`, `.venv/` and the caches. Cloud Build then builds `server/Dockerfile`.
- The commands run the model check and the server tests first, and deploy only if both pass.

The service settings: minimum 0 and maximum 2 instances, 2 GiB memory, 2 CPU with start-up CPU boost, at most 4 requests per instance at once (`--concurrency 4`), a 120 s request timeout, and public access.

#### PowerShell

On Windows, `gcloud` runs through a `.cmd` wrapper, and Google's escaping help says that `^` must then be written `^^^^` ([gcloud topic escaping](https://docs.cloud.google.com/sdk/gcloud/reference/topic/escaping)). To avoid that, the PowerShell commands pass `ALLOWED_ORIGINS` in a small YAML file through `--env-vars-file`. The file sits in the temp folder, outside the upload, and holds no secret.

```powershell
git lfs install; git lfs pull
cd server
$envFile = Join-Path $env:TEMP "tilemark-label-env.yaml"
'ALLOWED_ORIGINS: "https://tiennguyentony.github.io,<SITE_ORIGIN>"' | Set-Content -Path $envFile -Encoding ascii
python -m app.model_check models/20261129-0c5d0ac
if ($LASTEXITCODE -eq 0) { python -m pytest -q }
if ($LASTEXITCODE -ne 0) {
  Write-Error "Model check or server tests failed: not deploying"
} else {
  gcloud run deploy tilemark-label `
    --project <PROJECT_ID> `
    --region <REGION> `
    --source . `
    --min-instances 0 --max-instances 2 `
    --memory 2Gi --cpu 2 --cpu-boost `
    --concurrency 4 --timeout 120 `
    --allow-unauthenticated `
    --env-vars-file $envFile
}
```

After task 31 (GitHub Pages deploy removed), the YAML line becomes `'ALLOWED_ORIGINS: "<SITE_ORIGIN>"'`.

Untested alternative to the YAML file, following Google's Windows note: `--set-env-vars "^^^^;^^^^ALLOWED_ORIGINS=https://tiennguyentony.github.io,<SITE_ORIGIN>"`. If you use it, check the result with the describe command below.

#### bash

```sh
git lfs install && git lfs pull
cd server
if python -m app.model_check models/20261129-0c5d0ac && python -m pytest -q; then
  gcloud run deploy tilemark-label \
    --project <PROJECT_ID> \
    --region <REGION> \
    --source . \
    --min-instances 0 --max-instances 2 \
    --memory 2Gi --cpu 2 --cpu-boost \
    --concurrency 4 --timeout 120 \
    --allow-unauthenticated \
    --set-env-vars "^;^ALLOWED_ORIGINS=https://tiennguyentony.github.io,<SITE_ORIGIN>"
else
  echo "Model check or server tests failed: not deploying" >&2
fi
```

`--set-env-vars` normally splits its value on commas, which would cut `ALLOWED_ORIGINS` in two. The leading `^;^` tells gcloud to split on `;` instead, so the comma stays inside the value ([gcloud topic escaping](https://docs.cloud.google.com/sdk/gcloud/reference/topic/escaping)). The double quotes keep bash from reading the `;` as a command separator. After task 31 the line becomes `--set-env-vars "ALLOWED_ORIGINS=<SITE_ORIGIN>"`.

The YAML file works in bash too: write `ALLOWED_ORIGINS: "https://tiennguyentony.github.io,<SITE_ORIGIN>"` to a file outside `/server` and pass `--env-vars-file <file>` instead of `--set-env-vars`.

#### After the deploy

Read the service URL and the origins the service got:

```sh
gcloud run services describe tilemark-label --project <PROJECT_ID> --region <REGION> --format "value(status.url)"
gcloud run services describe tilemark-label --project <PROJECT_ID> --region <REGION> --format "yaml(spec.template.spec.containers[0].env)"
```

The env output must show one `ALLOWED_ORIGINS` entry whose value holds both origins, separated by a comma. Open `<service URL>/health`; it answers `{"status": "ok", ...}`. The first request after an idle period waits for a cold start. Then report the URL, so it can replace "known after the first deploy" here, and set `VITE_LABEL_SERVER_URL` to it in the Vercel project for Production and redeploy the site.

#### Alternative with Docker

For a local Docker build instead of Cloud Build. Run the model check and tests first, as above. The Artifact Registry repository `tilemark` must exist once (`gcloud artifacts repositories create tilemark --repository-format docker --location <REGION> --project <PROJECT_ID>`), and `gcloud auth configure-docker <REGION>-docker.pkg.dev` lets Docker push to it.

```sh
docker build -t <REGION>-docker.pkg.dev/<PROJECT_ID>/tilemark/label:20261129-0c5d0ac server
docker push <REGION>-docker.pkg.dev/<PROJECT_ID>/tilemark/label:20261129-0c5d0ac
gcloud run deploy tilemark-label --image <REGION>-docker.pkg.dev/<PROJECT_ID>/tilemark/label:20261129-0c5d0ac \
  --project <PROJECT_ID> --region <REGION> \
  --min-instances 0 --max-instances 2 --memory 2Gi --cpu 2 --cpu-boost \
  --concurrency 4 --timeout 120 --allow-unauthenticated \
  --set-env-vars "^;^ALLOWED_ORIGINS=https://tiennguyentony.github.io,<SITE_ORIGIN>"
```

In PowerShell, use the same lines with `` ` `` line ends and `--env-vars-file $envFile` as above. To run the image locally: `docker run --rm -p 8080:8080 -e ALLOWED_ORIGINS=http://localhost:5173 <image>`, then open `http://localhost:8080/health`.
