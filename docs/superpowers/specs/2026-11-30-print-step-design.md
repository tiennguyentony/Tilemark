# Print step for the training simulation (design)

Date: 2026-11-30. Status: draft for approval.

## Intent

Labels printed by a print shop do not read. The reader has only ever seen a
simulated camera, never a simulated print. This design adds what print and a
phone's own image processing do to the picture, sets it from measurements of
real prints, and retrains in two stages so that a printed label reads from one
ordinary phone frame. A real user scans once and cannot be asked to reshoot.

## What was measured

Three photos of one A4 print (one print shop, one phone) in `print/photo/`,
measured with `print/wraps/tools/print_transfer.py`, `pool_logits.py` and
`pool_decode.py`. Outputs are in `print/wraps/reads/`. Levels are on the 0 to
255 scale; sizes are in artwork px (384 px = 50 mm).

| What | Measured on paper | The simulation today (`runpod_eye` config) |
|---|---|---|
| Size of the reader's response to the mark | 15 to 18 in the file, 1.6 to 3.0 in the photo | not measured |
| Mark left at fine detail (1 to 8 px) | at most 0.23 Tomb & Truffle, 0.15 Hearth & Hex, 0.45 Slurpernatural | blur only; no step shrinks small differences this much |
| Local colour gain at the cream background | 0.23 to 0.39 (Hearth & Hex) | lowest reachable about 0.56 (contrast 0.7 x gamma) |
| Background colour, file to photo | cream (232, 220, 197) to (188, 190, 190); red (204, 66, 58) to (187, 110, 81) and (202, 135, 105) | brightness +-0.15, channel +-0.05, no mixing between channels |
| Artwork brightness detail left | 0.9 to 1.2 (above 1 is phone sharpening) | blur only, never above 1 |
| Artwork colour detail left | 0.42 to 0.54 at 1 to 2 px, 0.61 to 0.73 at 2 to 4 px, 0.80 to 0.89 at 4 to 8 px | JPEG 4:2:0 and blur |
| Grain, per channel, 1 to 2 px band | 2.5 to 2.7 Hearth & Hex, 3.8 to 4.3 Tomb & Truffle, 5.2 to 8.1 Slurpernatural | white noise up to 10 levels per camera pixel |
| Grain, shape | fixed on the paper. First read as coarser than white; the reader later showed it is fine, finer than the mark (see "Corrected after Stage 1") | new in every frame, same at all sizes |
| Mark found against grain, per pixel and band | 0.08 to 0.27 | not measured |

Reading the same photos (`print/wraps/reads/pool_decode.txt`): Tomb & Truffle
has 13 wrong bits as shot and 2 after a 1 px blur; Hearth & Hex 16 to 19;
Slurpernatural 21 to 27. In Hearth & Hex the same 17 bits are wrong in more
than half the squares, so averaging does not help.

Limits of the measurement:

- "Mark left" has a floor: the unmarked Slurpernatural print scores 0.11 to
  0.23 by the same measure. The figures above are upper bounds.
- The colour gain for Tomb & Truffle is not usable; its artwork colours lie
  along one line, so the fit cannot see off that line.
- A printer's dot screen was looked for and not established. The check was
  confused by patterns in the artwork.

## Goals

1. **The simulation matches paper.** Run through the new steps, the three
   marked files give the same measurements as the three photos (the yardstick
   check below). This is checked before any training is paid for.
2. **Stage 1, reader only.** A reader fine-tuned with the new steps reads the
   prints that already exist, with the embedder untouched. Pass lines, using
   `pool_logits.py` and `pool_decode.py` as they are, squares as shot (no
   blur), 285 px per tile:
   - Tomb & Truffle: at least 21 of the 42 squares read alone (4 wrong bits or
     fewer). Today: 0.
   - Hearth & Hex: all 28 squares pooled give 8 wrong bits or fewer. Today: 19.
   - Slurpernatural: reported, no pass line. Its mark is weak in the file
     itself (45 of 119 squares read alone there).
   - Unmarked Slurpernatural print: closest catalog ID stays at 20 wrong bits
     or more. Today: 28 to 32.
   - `acceptance.py` with the print step off: "decodable with 3 frames" stays
     at 0.80 or above. Today: 0.895.
3. **Stage 2, embedder and reader.** The same three artworks, marked again
   with the Stage 2 embedder as 260 x 130 mm wraps without corner markers
   (`print/wraps/tools/mark_wrap.py`), printed by the same shop and
   photographed once each without special care: at any distance where the
   whole label is in the frame, hand-held, room light. Read like Stage 1: the
   photo shrunk to 285 px per tile, squares as shot. At least 80% of the
   squares of each label read alone.

## Non-goals

- Finding the label without corner markers (the locator), and the scanner
  changes tested on 2026-11-30 (softening, pooling, catalog rule). Those are
  separate work in `/web`.
- A model of the printer's dot screen. Not established by measurement; it
  comes back only if the yardstick check fails without it.
- Calibrating the visibility target. It stays at 1.0, provisional.
- Any change to the message format, the tile size or the band. The 140,000
  step checkpoint has to load.

## Anti-goals

- A reader that reads paper but also reads unmarked artwork as a product.
- A simulation fitted so closely to this one shop and phone that others fail.
  Every range is wider than what was measured.
- Old runs no longer reproducible. With the new steps off, the simulation's
  output and its random draws are exactly what they are today.
- Any edit to an existing bundle's files.

## Approaches considered

| | Trade-off | |
|---|---|---|
| A. Measured print step, retrain in two stages | Stage 1 is tested on the photos we already have, for about $1 of GPU, before any reprint | **picked** |
| B. Same print step, retrain embedder and reader in one go | New marks need a new print before anything can be tested; a wrong simulation is found late | no |
| C. Learn the print with a small network from photo and file pairs | Three photos of one shop; it would learn that shop's page | no |
| D. No print step; make the mark stronger (alpha 0.4, 0.5) and reprint | Print shrinks the mark 3 to 4 times on cream, so alpha would have to rise far more; does nothing for grain | only as a fallback |

A was picked by Claude; the user asked for the print step design and left the
how open.

## Design

### Order of steps

New steps in bold:

surface, **print (tone and colour, then grain)**, perspective, blur, colour
(light and exposure), resolution, sensor noise, **phone processing (sharpening,
colour smoothing)**, JPEG.

### Print step

One function in `training/printsim.py`, called by `training/simulate.py` on
the whole wrapped surface before perspective, in the flattened mode; direct
mode and the locator's view refuse the new effects. Every range scales with
`strength`, like the existing effects.

**Tone and colour.** A monotone, differentiable map per sample:

- mixing between channels (loss of saturation and a hue turn), so that the
  measured cream and red both land inside the range of outputs
- a tone curve whose slope at the light end can fall to 0.2. Across draws the
  local gain at a light colour such as (232, 220, 197) covers 0.2 to 1.0
- a paper white below 1.0 and a black above 0.0

**Grain.** Noise that belongs to the paper:

- drawn once per sample over the whole surface (it must not repeat from tile
  to tile), and shared by every frame of `simulate_scan`
- fine: finer than the mark, with little of it at the mark's own sizes (see
  "Corrected after Stage 1"; this bullet first said "coarser than white")
- mostly brightness, with a smaller colour part (measured colour-difference
  grain is 0.3 to 1.1 levels where brightness grain is 2.5 to 8)
- stronger where there is more ink: the red label has 2 to 3 times the grain
  of the cream ones
- its size is set by the reading check (see "Corrected after Stage 1")

### Phone step

Applied per frame at camera resolution, after sensor noise and before JPEG:

- sharpening of brightness, so that artwork brightness detail left covers 1.0
  to 1.3
- smoothing of the two colour-difference channels, so that colour detail left
  in the 1 to 2 px band covers 0.35 to 1.0

### Config

`simulation.effects.print` and `simulation.effects.phone`, both false in
`default.yaml`, with their ranges under `simulation.print` and
`simulation.phone`. A new config for each stage derives from
`runpod_eye.yaml` and switches them on.

### Yardstick check (before any training)

A script under `print/wraps/tools/` sends the three marked files through the
new simulation at strength 1, 50 draws each, and measures them as
`print_transfer.py` measures a photo. It passes when each photo's figure lies
between the 5th and 95th percentile of the draws, for: mark left (1 to 8 px),
colour detail left, grain per band, local colour gain (Hearth & Hex and
Slurpernatural only) and the background colour. If it fails, the ranges are
changed, not the pass rule.

Conditions, so that the check can fail (Claude's call):

- Both sides at 285 camera px per tile. The photos are close-ups (630 to 934
  photo px per tile) and are area-shrunk to 285 first, as `pool_logits.py`
  does. The table in "What was measured" is at the photos' own resolution, so
  the photos are measured again at 285 for this check.
- In the simulation only the two new steps vary. Perspective, the existing
  blur, the existing colour step and sensor noise are off; resolution is fixed
  at 285; JPEG is fixed at quality 90.
- The phone step's ranges are in camera px at the simulated resolution.
  Because the photos are close-ups, they say little about how the phone
  sharpens and smooths at scan distance. Those two ranges stay wide until the
  `phone_gratings.py` page is photographed at scan distance in Stage 2.

### Stage 1: reader only

- `train.py` gains a way to freeze the embedder: no gradient, not in the
  optimizer, image and visibility losses off.
- Start from a copy of the 140,000 step checkpoint in
  `training/kept/eye_model/20261126-ba0ab4d/checkpoint` (copied into the new
  run's folder, never opened in place), with a fresh optimizer.
- Existing effects at full strength from the first step; the two new effects
  ramp from 0 to 1 over the first 5,000 steps. 30,000 steps, batch 8.
- Cost: about 1.5 hours and $1 on the pod used before (5.6 to 6.6 steps a
  second at $0.73 an hour). The laptop's RTX 4070 is an alternative.
- Export a bundle with the new reader and the unchanged embedder, then run the
  Goal 2 pass lines on the three photos.

Why the embedder stays frozen: the labels already printed, and the three
photos of them, stay valid. They are the only real test data there is.

What the result means:

| Stage 1 result | Meaning | Next |
|---|---|---|
| Tomb & Truffle and Hearth & Hex both pass | The simulation matches paper | Stage 2, to make labels that read from one square |
| Tomb & Truffle passes, Hearth & Hex does not | The simulation is right; too little of the mark is left on light paper | Stage 2 is required |
| Tomb & Truffle improves (10 or more squares read alone) but stays under 21 | The simulation is partly right | Adjust the ranges against the yardstick and rerun Stage 1, at most twice; then treat as the next row |
| Tomb & Truffle does not improve | The simulation is wrong | Back to measuring (dot screen, the `phone_gratings.py` page); no Stage 2 yet |
| The unmarked print comes closer than 20 wrong bits to a catalog ID | The reader has started to see marks that are not there | The reader is not exported; stop and look before anything else |
| `acceptance.py` with the print step off falls under 0.80 | The reader has forgotten clean captures | Rerun Stage 1 with the new steps applied to half of each batch |

In Stage 1 the run's reading guard and reading watch (`follow_visibility.min_bit_acc`,
the stop under 0.75) are off: they steer the embedder, which is frozen.

### Stage 2: embedder and reader together

- Fine-tune both from the Stage 1 state with the new effects on, so the
  embedder learns to put the mark where print keeps it. 40,000 steps, about 2
  hours and $1.50.
- Visibility is judged on the file, as today, with the same target (1.0).
- When reading under simulated print and the visibility target pull against
  each other, **reading wins** (Claude's proposal; see Open decisions). The
  run keeps its reading guard, so the mark may grow up to the cap the embedder
  already has (alpha 0.3) and no further.
- Pre-print check for wraps: a new script under `print/wraps/tools/` runs a
  marked wrap through the simulation with the new steps on and reports the
  share of single squares that read from one frame. A wrap goes to print only
  at 80% or more. A label like Slurpernatural is caught here. (`make_label.py`
  has such a check, but for the 70 x 105 mm labels with corner markers and
  three averaged frames; it is not changed.)
- Print sheet: the three new wraps, an unmarked copy of each (the control),
  and the `phone_gratings.py` page. One photo of each label, and one saved
  frame of each from the phone's 1080 x 1920 stream at scan distance, then
  Goal 3.
- If the labels look worse on paper than today's print, that is the user's
  call to accept or not; there is no calibrated visibility target yet.

### Tests

In `training/smoke_test.py`, as `check_*` functions like the existing ones:

- with both new effects off, `simulate` gives bit-identical output to today
  under the same seed
- a one-frame `simulate_scan` still equals `simulate`; across the frames of a
  scan the grain is the same and the phone step's draws differ
- the grain does not repeat with the tile period
- the tone map is monotone and its local gain stays inside the stated range
- gradients reach the surface through both new steps

## Corrected after Stage 1 (2026-11-30)

The first Stage 1 run failed (`docs/runs.md`, "Print step: Stage 1"). Two
things in this design were wrong, and are changed here:

- **The yardstick.** Matching what can be measured in the pictures (mark
  left, grain, colour) was not enough: 40 of 42 figures matched and the
  simulated print was still far harder to read than the real one, and hard
  in a different way. The check that counts is the **reading check**
  (`print/wraps/tools/sim_read.py`): the shipped reader reads simulated
  captures and the real photos the same way, as shot and softened by 1 px,
  and each photo's wrong bits must lie between the 5th and 95th percentile
  of the simulated ones. It runs before any training.
- **The grain.** It was shaped from a leftover that also held placement
  error and colour-map misfit, and came out coarse. On real paper a 1 px
  blur takes Tomb & Truffle from 13 wrong bits to 2; only grain finer than
  the mark allows that. The grain's amplitude now rises with frequency.

Also: the phone step's widths are in camera pixels at scan distance (285
per tile); the tools scale them when a picture is at another size.

## Limits and risks

- One print shop, one phone, three photos. The same photos set the ranges and
  test Stage 1. Only summary figures from them enter training, never pixels.
- Hearth & Hex may not be recoverable from the existing print at all.
- The photos were placed using the clean artwork. A phone cannot do that yet;
  this design does not change that.
- All real data so far are still photos. The app reads the phone's video
  stream, which the phone processes differently. The stream frames saved in
  Stage 2 are the first check of that.

## Open decisions (the user's)

1. **Who writes under `/training`.** Every code change here is under
   `/training`, plus scripts under `print/`. `.kiro/steering/boundaries.md`
   says `/training` is written by Claude Code. The ground rules of the
   2026-11-30 chat say Claude must not create, edit or delete anything under
   `/training`. One of the two has to give before building starts.
2. **Stage 2: reading or looks.** Proposed: reading wins, up to the existing
   cap. The other way round keeps today's look and may leave Goal 3 out of
   reach. This can wait until Stage 1 is done.

## Left to the builder

- the formulas of the tone curve, the mixing and the grain filter, and their
  parameter names
- where the new random draws sit, as long as the tests above hold
- how the frozen embedder is switched on in the config
- how the bundle with a new reader and the old embedder is exported
- the name and layout of the yardstick script
