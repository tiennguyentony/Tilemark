# Prompt 2: spec `scanner` (design and tasks)

Paste everything below the line into Kiro.

---

The spec `.kiro/specs/scanner/` has a finished `requirements.md`. Write its `design.md`, then its `tasks.md`, through the spec workflow, and then carry out the tasks. Keep the requirements as they stand. If the design shows a requirement is wrong, stop and ask Tony; do not edit `requirements.md` on your own.

**What the scanner is.** A pure TypeScript module (no camera, no DOM) that takes one Decode_Result per Decode_Attempt (`decodeMessage` in `web/src/codec/message.ts` returns `{ id, correctedBits }` or `null`) and returns the Shown_Product or nothing. Requirements 1 to 4: catalog check, Product_ID 0 never shown, the same Catalog_ID on Confirmation_Count consecutive Decode_Attempts, Confirmation_Count read from the configuration and accepted only as 2 or 3, no default.

**The app's configuration** (put it in one module that the race screen also uses):
- Product_Catalog: product IDs 1001, 1002 and 1003, with display names "Product 1001", "Product 1002" and "Product 1003". Tony replaces the names later, so the names live in that one place.
- Confirmation_Count: 2.

**Where Decode_Results come from.** The tile reader (a later spec, `tile-reader`) produces one Decode_Result per processed camera frame. It decodes the average of the reader's logits over the last 3 frames (`reading.frames_averaged` in the bundle's `contract.json`, see `docs/model-contract.md`, "How to read a scan"). So two consecutive Decode_Attempts share 2 of their 3 frames and are not independent. In the design, state what this does to the argument of Requirement 2 ("N independent false accepts"), and compare the two choices: decode after every frame (sliding window), or decode once per 3 new frames (separate windows). For each, give the least number of frames and the time a successful read takes at the 100 ms per attempt target, against the 500 ms target in `.kiro/steering/tech.md`. Recommend one and ask Tony to choose before the tasks that depend on it.

**Acceptance.**
- Vitest unit tests and fast-check property tests for every acceptance criterion of Requirements 1 to 4, including Requirement 2.10 and 2.11 as properties over random sequences of Decode_Results with Confirmation_Count 2 and 3.
- Configuration errors (Requirement 3.3 and 3.4) tested for 0, 1, 4, -1, 2.5, `NaN`, `Infinity`, a string and a missing value.
- A test that the app configuration holds exactly 1001, 1002, 1003 and Confirmation_Count 2.
- The documentation items of Requirements 1.6, 2.12, 2.13, 3.5, 3.6 and 4.3 go in a comment block at the top of the module or in the design, with the numbers 2.9 × 10⁻⁴ and 0.031% from the "Residual risk" section of `docs/message-format.md`.
- `npm test` and `npm run build` pass in `/web`.

**Boundaries.** Write only in `/web` and `.kiro/specs/scanner/`. Never create, edit or delete anything under `/training`. Work on a branch, not master. Commit messages start with `web:`. Add one entry per spec task to `docs/kiro-log.md` (Feature: spec), as `.kiro/steering/kiro-log.md` says.
