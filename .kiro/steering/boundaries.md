---
inclusion: always
---

# Boundaries

## Ownership

- Kiro (IDE, CLI and Crew) owns `/web`, `/server`, `/.kiro`, `/print`, the repo root config, and `/docs/message-format.md`.

## Training folder

- Kiro never creates, edits, or deletes anything under `/training`.
- `/training` is written by a separate tool (Claude Code). It holds the PyTorch training code.
- The only thing that enters the app from `/training` is a model bundle: the folder `/training/export/<bundle_id>/`.
- A spec task copies a bundle unchanged into `/server/models/<bundle_id>/`.
- The web copy in `/web/public/models/<bundle_id>/` may be a subset of the bundle's files. Every file in it is byte-identical to the bundle's file, and a test checks `reader.onnx` against `bytes` and `sha256` in `contract.json`.
- Named exception: other files under `/training/export/` (for example the pre-made labels in `/training/export/demo-fixtures/`) may be copied unchanged into `/web` or `/server`. They are never edited.
- Never edit the files of a bundle.

## Message size

- The Message is exactly 64 bits in total.
- That number is frozen, because neural models are trained against it.

## Secrets, artifacts, and git

- Never commit secrets, `.env` files, model checkpoints, or datasets.
- Never add `.kiro` to `.gitignore`.
- Commit messages for `/web` work start with `web:`; for `/server` work they start with `server:`; for spec and documentation work (`/.kiro/specs`, `/.kiro/steering`, `/docs`, `README.md`) they start with `docs:`.
- Exception: commits for a task of the web-ui spec (`/.kiro/specs/web-ui`) may start with `web-ui: <task>`, for example `web-ui: task 8 label client adapter`, also when they change the spec, the run log or `/docs` with the `/web` code.
- Never commit or push directly to master. Work on a branch; only Tony merges.
