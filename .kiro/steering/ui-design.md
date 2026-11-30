---
inclusion: always
---

# Tilemark UI design rules

Applies to everything under `/web`. The full handoff is #[[file:design/tilemark-design/HANDOFF.md]] and the tokens are #[[file:design/tilemark-design/tokens.css]]. Screen references are in `design/tilemark-design/designs/` (reference markup with inline styles, not runnable pages).

- Use only the CSS variables in `web/src/ui/tokens.css`. No hard-coded colours, sizes or spacing in page styles.
- Dark only: `color-scheme: dark`, `<meta name="theme-color" content="#101214">` on every page.
- One bright element per screen: the camera view (Scan, Race) or the label (Landing, Make a label).
- `--tm-accent` means one thing: the hidden mark was seen, or Tilemark's race result. It is never a button colour. The focus ring is the only other use.
- Primary button: off-white `--tm-text` fill with `--tm-bg` text, 48 px tall, one per screen, at the bottom on phone.
- IBM Plex Sans for UI, IBM Plex Mono for every figure, ID, time and debug line, with tabular numbers. Weights 400 and 500 only. IDs are written `ID 1001`.
- Copy: short, present tense, no exclamation marks, no trailing period on one-line messages. No "revolutionary", "seamless", "AI-powered".
- Scan has no aim box or alignment guide. Never show a product name before a read is confirmed.
- Crop marks only in the wordmark glyph and around label previews.
- Motion: 140 ms press and colour, 300 ms for the read, one curve, nothing loops, no hover lift or shadow, all inside `prefers-reduced-motion: no-preference`.
- Touch targets at least 44 px. Real `<button>`, `<a href>`, `<input>` + `<label>`. Focus ring `outline: 2px solid var(--tm-accent); outline-offset: 2px` on `:focus-visible`.
- No gradients, glows, glass, emoji, icon sets or stock images. The only drawn marks are the crop marks, status dots, tile outlines and verdict bars.
- Do not add screens, settings, accounts or navigation that the spec does not list.
