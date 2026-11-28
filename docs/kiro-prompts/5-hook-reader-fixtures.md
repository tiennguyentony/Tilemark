# Prompt 5: hook that runs the fixture tests on save

Paste everything below the line into Kiro. Hand it over after the `tile-reader` spec has its fixture tests.

---

Create a new hook file `.kiro/hooks/reader-fixtures-on-save.json`, in the same format as `.kiro/hooks/codec-test-on-save.json` (version, name, trigger `PostFileSave`, description, matcher, an `agent` action with a prompt).

- **Matcher:** TypeScript files under `web/src/reader/`, written like the codec hook's matcher (both slash directions): `web[\\\\/]src[\\\\/]reader[\\\\/].*\\.(ts|tsx)$` in the JSON.
- **Action prompt:** a file under `web/src/reader` was saved. Run the reader's fixture tests (`cd web && npx vitest run src/reader --reporter=verbose 2>&1`) and `cd web && npx tsc --noEmit -p .`. Report, one line per fixture (product ID and fixture number, and whether it is from `synthetic/` or `photos/` in `training/export/demo-fixtures/`): over both of its tiles, the largest corner difference in px (limit 1), the largest patch difference in levels (limit 1), the largest logit difference as a fraction of L (limit 1/1000), whether the bits of each tile and of the frame are identical, and whether the decoded product ID equals `product_id`. Then the bundle check (`reader.onnx` sha256 against `contract.json`, bundle `20261126-ba0ab4d`), any type errors, and a one-line summary. If the fixtures folder is missing, say so and name the path; do not report a pass.
- The hook only runs tests and reports. It never edits files and never writes in `/training`.

Then do the usual repo steps: work on a branch (not master), commit with a message starting `web:`, and add an entry to `docs/kiro-log.md` (Feature: hook) as `.kiro/steering/kiro-log.md` says. Each later hook run that changes code gets its own log entry.
