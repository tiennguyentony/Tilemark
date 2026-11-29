# Kiro prompts for the demo pipeline

Claude Code writes nothing in `/web`, `/print` or `.kiro` (`.kiro/steering/boundaries.md`). These are the prompts Tony pastes into Kiro, one at a time, in this order. Each is self-contained: Kiro needs no other context than the repo. The design behind them is `docs/superpowers/specs/2026-11-26-demo-pipeline-design.md`, "How Kiro builds it".

| # | Prompt | Kiro feature | Produces |
|---|---|---|---|
| 1 | `1-steering-model-bundle.md` | Steering | `.kiro/steering/model-bundle.md`: loaded for `web/src/reader/**`; points at `docs/model-contract.md`, the bundle and the fixtures; never edit bundle files, never write in `/training`. |
| 2 | `2-spec-scanner.md` | Spec (design, tasks) | `.kiro/specs/scanner/design.md` and `tasks.md` for the existing requirements, then the code: catalog check, 2 reads in a row, the app's catalog 1001, 1002, 1003 with placeholder names. |
| 3 | `3-spec-race.md` | Spec (new) | `.kiro/specs/race/`, then the race screen in `/web` (QR mode, Tilemark mode, timers, results side by side) and two print pages in `/print` (A4 page of the three QR codes; the three labels at exact size). |
| 4 | `4-spec-tile-reader.md` | Spec (new) | `.kiro/specs/tile-reader/`, then `web/src/reader/`: tags, homography, the corners of both whole tiles, flatten, reader (ONNX Runtime Web), the two tiles' logits averaged, 3-frame logit average, `decodeMessage`; the bundle copied to `web/public/models/20261126-ba0ab4d/`; tests against the fixtures. |
| 5 | `5-hook-reader-fixtures.md` | Hook | `.kiro/hooks/reader-fixtures-on-save.json`: on save of reader code, run the fixture tests and report per fixture. |

Every prompt also asks for a branch (not master), `web:` commit messages and an entry in `docs/kiro-log.md`.

## Before handing them over

- Prompts 1 to 3 need nothing from `/training` beyond what is already in the repo.
- Prompt 4 needs, in the main checkout `D:\Coding\ShadowCode`:
  - the bundle `training/export/20261126-ba0ab4d/` (copied from `training/kept/eye_model/20261126-ba0ab4d/bundle/`);
  - the fixtures in `training/export/demo-fixtures/`. The synthetic set is made by `cd training && .venv/Scripts/python.exe make_demo_fixtures.py` (CPU, a few minutes): labels for 1001, 1002 and 1003 from generated pictures, three rendered frames each, both whole tiles read by `scan_photo.py`. It is the acceptance set until the real-photo set (`photos/<product_id>/`, written after the paper test) exists.
  Both folders are git-ignored. If Kiro works in another worktree, set `TILEMARK_DEMO_FIXTURES` and `TILEMARK_BUNDLE_SRC` to these folders.
- Prompt 5 goes after prompt 4 has its fixture tests.
- For the labels print page (prompt 3), copy each real label to `print/labels/<product_id>.png` once `make_label.py` has made it (`training/labels/<name>/label.png`). The synthetic labels in `training/export/demo-fixtures/synthetic/<product_id>/label.png` can stand in for a rehearsal.

## Checking the numbers

`cd training && .venv/Scripts/python.exe demo_test.py` runs `check_kiro_prompts`, which checks that every layout number from `label_layout.Layout((70, 105)).to_json()` and every model number from the bundle's `contract.json` (`TILE_PX`, `MESSAGE_BITS`, the trained 231 to 340 px per tile, 3 frames averaged, the bundle ID) is stated in the prompts that need it. Rerun it after editing a prompt.
