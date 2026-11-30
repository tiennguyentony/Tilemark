# Print step and Stage 1 (reader only) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a measured print step and phone step to the training simulation, prove they match the three real photos, and fine-tune the reader alone so the labels already printed read better.

**Architecture:** The two new steps live in a new module `training/printsim.py`; `simulate.py` only calls them. `train.py` gains a frozen-embedder mode that starts from the kept checkpoint's weights with a fresh optimizer. A yardstick script under `print/wraps/tools/` measures simulated captures with the same code that measured the photos.

**Tech Stack:** Python 3.12, PyTorch (training), OpenCV and numpy (print tools), onnxruntime (reading the photos).

**Spec:** `docs/superpowers/specs/2026-11-30-print-step-design.md`. This plan covers the simulation, the yardstick check and Stage 1. Stage 2 gets its own plan once Stage 1's result is known, because the spec makes Stage 2 depend on that result.

## Global Constraints

- With `simulation.effects.print` and `simulation.effects.phone` off (the default), `simulate` and `simulate_scan` give exactly today's output and consume exactly today's random draws.
- No change to the message format, the tile size or the band. The 140,000 step checkpoint has to load.
- The kept checkpoint in `training/kept/eye_model/20261126-ba0ab4d/checkpoint` is never opened in place. Copy it first, read the copy.
- No file of an existing bundle is edited.
- Work happens in a git worktree `D:/Coding/ShadowCode-wt/print-step` on branch `training/print-step`, cut from `master`. The main checkout (`D:/Coding/ShadowCode`, branch `web/create-label`) has another session's uncommitted work: no branch switch, no commit there.
- No merge, no push. Commit messages: `feat(training): ...` for code, `docs: ...` for documents.
- Python is `D:/Coding/ShadowCode/training/.venv/Scripts/python.exe` (called `$PY` below), run with the worktree's `training/` as the working directory. CPU jobs set `CUDA_VISIBLE_DEVICES=-1`.
- Scripts under `print/wraps/tools/` stay in the main checkout, untracked as they are today. They take the training folder as an argument; pass the worktree's.
- A deviation from the spec, to be told to the user: the spec says the print step applies in all three simulation modes. This plan writes it for the flattened mode only, the one the shipped reader uses. Direct mode and the locator's view refuse loudly when the new effects are on.

## Review Focus

1. A config saved before this change (a kept run's `resolved.json`) has no `print` or `phone` keys: the simulation must behave as off, not raise. Test in Task 4.
2. A surface that is not square or not a multiple of the tile (the 2000 x 1000 wraps the yardstick sends through, odd sizes): the grain must still be made. Test in Task 2.
3. Pixels at exactly 0 and exactly 1: the tone map must give finite values and finite gradients there. Test in Task 1.
4. The laptop sleeps or the run is stopped mid-way: a frozen run must resume from its own checkpoint, and `train.init_from` must be ignored once one exists. Test in Task 5.
5. Strength just above 0: every new step must be close to doing nothing, with no jump at 0. Tests in Tasks 1 to 3.

---

### Task 1: Worktree, and the print tone map

**Files:**
- Create: `training/printsim.py`
- Modify: `training/configs/default.yaml` (the `simulation:` block)
- Modify: `training/smoke_test.py` (new check, called from `run_smoke` after `check_scan(trainer)`)
- Move in: `docs/superpowers/specs/2026-11-30-print-step-design.md`, `docs/superpowers/plans/2026-11-30-print-step-stage1.md`

**Interfaces:**
- Produces: `printsim.ToneDraws(mix, slope, white, black)`, `printsim.tone_draws(batch: int, p: dict, strength: float, device, dtype) -> ToneDraws`, `printsim.apply_tone(x: Tensor, draws: ToneDraws) -> Tensor`. `p` is `cfg["simulation"]["print"]`.

- [ ] **Step 1: Make the worktree and move the two documents into it**

```bash
cd /d/Coding/ShadowCode && git worktree add -b training/print-step ../ShadowCode-wt/print-step master
mkdir -p ../ShadowCode-wt/print-step/docs/superpowers/plans
mv docs/superpowers/specs/2026-11-30-print-step-design.md ../ShadowCode-wt/print-step/docs/superpowers/specs/
mv docs/superpowers/plans/2026-11-30-print-step-stage1.md ../ShadowCode-wt/print-step/docs/superpowers/plans/
cd ../ShadowCode-wt/print-step && git add docs/superpowers && git commit -m "docs: print step design and Stage 1 plan"
```

Before the commit, change one sentence of the spec to match this plan: under "Print step", "in all three modes (flattened, direct, the locator's view)" becomes "in the flattened mode; direct mode and the locator's view refuse the new effects".

Expected: `git branch --show-current` prints `training/print-step`; `git -C /d/Coding/ShadowCode branch --show-current` still prints `web/create-label`.

- [ ] **Step 2: Add the config keys to `default.yaml`**

Under `simulation.effects` add `print: false` and `phone: false`. Add beside `simulation.noise`:

```yaml
  print:                       # effects.print; flattened mode only. Ranges are their values at strength 1.
    tone:
      highlight_slope: 0.2     # slope of the tone curve at the light end, uniform in [this, 1]
      paper_white: 0.72        # paper white, uniform in [this, 1]
      black: 0.12              # darkest print, uniform in [0, this]
      desaturation: 0.6        # share of each channel replaced by brightness, uniform in [0, this]
      mix: 0.25                # +- extra mixing between channels (a hue turn); greys stay grey
    grain:
      sigma: 0.10              # standard deviation at full ink, uniform in [0, this]
      chroma: 0.15             # the coloured part, as a fraction of the brightness part
      ink: 4.0                 # grain at full ink is (1 + ink) times the grain on bare paper
      fine_px: [0.4, 1.2]      # Gaussian width of the fine cut-off, log-uniform, in surface px
      coarse_ratio: [2.5, 5.0] # the coarse cut-off is this many times wider, uniform
  phone:                       # effects.phone; per frame, at camera resolution, between noise and JPEG
    sharpen: 0.6               # unsharp-mask amount on brightness, uniform in [0, this]
    sharpen_radius_px: 1.0     # Gaussian width of the unsharp mask, in camera px
    chroma_blur_px: 1.5        # Gaussian width of the blur of the colour-difference channels, uniform in [0, this]
```

- [ ] **Step 3: Write the failing check `check_print_tone(cfg)` in `smoke_test.py`**

```python
def check_print_tone(cfg: dict) -> None:
    from printsim import apply_tone, tone_draws
    p = cfg["simulation"]["print"]
    generator = torch.Generator().manual_seed(0)
    x = torch.rand(4, 3, 16, 16, generator=generator, dtype=torch.float64)
    x[0, :, 0, 0], x[0, :, 0, 1] = 0.0, 1.0
    assert torch.equal(apply_tone(x, tone_draws(4, p, 0.0, x.device, x.dtype)), x), "strength 0 is not the identity"
    near = apply_tone(x, tone_draws(4, p, 1e-6, x.device, x.dtype))
    assert (near - x).abs().max() < 1e-5, "a jump just above strength 0"
    torch.manual_seed(0)
    cream = torch.tensor([232, 220, 197], dtype=torch.float64).div(255).view(1, 3, 1, 1).repeat(512, 1, 1, 1)
    draws = tone_draws(512, p, 1.0, x.device, x.dtype)
    step = 0.01
    together = (apply_tone(cream + step, draws) - apply_tone(cream - step, draws)) / (2 * step)
    assert together.min() > 0, "the tone map is not monotone"
    one = torch.eye(3, dtype=torch.float64).view(3, 3, 1, 1) * step     # one channel moved at a time: the gain the photos gave
    gain = torch.stack([(apply_tone(cream + one[c], draws) - apply_tone(cream - one[c], draws))[:, c] / (2 * step) for c in range(3)])
    assert gain.min() < 0.25 and gain.max() > 0.9, f"local gain at cream covers {gain.min():.2f} to {gain.max():.2f}, wanted 0.2 to 1.0"
    red = torch.tensor([204, 66, 58], dtype=torch.float64).div(255).view(1, 3, 1, 1).repeat(512, 1, 1, 1)
    for name, colour, seen in (("cream", cream, [188, 190, 190]), ("red", red, [187, 110, 81])):
        out = apply_tone(colour, draws).flatten(1) * 255
        low, high = torch.quantile(out, 0.01, dim=0), torch.quantile(out, 0.99, dim=0)
        target = torch.tensor(seen, dtype=torch.float64)
        assert ((low <= target) & (target <= high)).all(), f"the measured {name} {seen} is outside what the draws give ({low.tolist()} to {high.tolist()})"
    edge = x.clone().requires_grad_(True)
    toned = apply_tone(edge, tone_draws(4, p, 1.0, x.device, x.dtype))
    toned.sum().backward()
    assert torch.isfinite(toned).all() and torch.isfinite(edge.grad).all(), "not finite at 0 or 1"
    assert toned.min() >= 0 and toned.max() <= 1, "the tone map leaves 0 to 1"
```

- [ ] **Step 4: Run it and see it fail**

Run from the worktree's `training/`: `CUDA_VISIBLE_DEVICES=-1 $PY -c "import smoke_test as s; from config import load_config; s.check_print_tone(load_config('configs/smoke.yaml', []))"`
Expected: `ModuleNotFoundError: No module named 'printsim'`.

- [ ] **Step 5: Implement `ToneDraws`, `tone_draws` and `apply_tone` in `training/printsim.py`**

The formula, which the check does not determine:

```
d      = U * desaturation * s                      U: a fresh uniform [0,1) per sample
mix    = (1 - d) * I + d * (ones x luma) + E       luma = (0.299, 0.587, 0.114); E = (2U - 1) * mix * s per entry, each row minus its mean
slope  = 1 - U * (1 - highlight_slope) * s
white  = 1 - U * (1 - paper_white) * s
black  = U * black * s
m      = mix @ rgb, clamped to [0, 1]
curve  = 1 - (slope * (1 - m) + (1 - slope) * (1 - m)^2)
out    = black + (white - black) * curve
```

Draw order: desaturation, E, slope, white, black. If the measured cream or red is out of reach, change the ranges in `default.yaml`, not the tolerances.

- [ ] **Step 6: Run the check and see it pass; add the call to `run_smoke`**

Run: the Step 4 command. Expected: no output, exit 0. Then add `check_print_tone(cfg)` after `check_scan(trainer)` in `run_smoke`.

- [ ] **Step 7: Commit**

```bash
git add training/printsim.py training/configs/default.yaml training/smoke_test.py
git commit -m "feat(training): print tone map (printsim.py), off by default"
```

---

### Task 2: Print grain

**Files:**
- Modify: `training/printsim.py`, `training/smoke_test.py`

**Interfaces:**
- Consumes: `tone_draws`, `apply_tone` (Task 1).
- Produces: `printsim.print_grain(x: Tensor, p: dict, strength: float) -> Tensor` (adds grain, draws its own numbers, no clamp) and `printsim.print_surface(x: Tensor, p: dict, strength: float) -> Tensor` (tone, then grain, clamped to 0..1). `p` is `cfg["simulation"]["print"]`.

- [ ] **Step 1: Write the failing check `check_print_grain(cfg)`**

```python
def check_print_grain(cfg: dict) -> None:
    from printsim import print_grain, print_surface
    p = copy.deepcopy(cfg["simulation"]["print"])
    flat = torch.full((8, 3, 3 * TILE_PX, 3 * TILE_PX), 0.5)
    assert torch.equal(print_grain(flat, p["grain"], 0.0), flat), "strength 0 is not the identity"
    torch.manual_seed(0)
    grain = print_grain(flat, p["grain"], 1.0) - flat
    sd = grain.std(dim=(1, 2, 3))
    assert sd.max() <= p["grain"]["sigma"] * 1.05 and sd.max() > 0.3 * p["grain"]["sigma"], f"grain size {sd.tolist()}"
    a, b = grain[:, :, :TILE_PX, :TILE_PX].flatten(1), grain[:, :, :TILE_PX, TILE_PX:2 * TILE_PX].flatten(1)
    repeat = torch.nn.functional.cosine_similarity(a, b, dim=1).abs().max().item()
    assert repeat < 0.1, f"the grain repeats with the tile (likeness {repeat:.2f})"
    spectrum = torch.fft.rfft2(grain.mean(dim=1)).abs() ** 2
    fy = torch.fft.fftfreq(grain.shape[-2]).view(-1, 1)
    fx = torch.fft.rfftfreq(grain.shape[-1]).view(1, -1)
    period = 1.0 / torch.sqrt(fx**2 + fy**2).clamp_min(1e-9)
    inside = spectrum[:, (period >= 1.2) & (period <= 12.0)].sum() / spectrum[:, period < 1e8].sum()
    assert inside > 0.6, f"only {inside:.2f} of the grain's power lies between 1.2 and 12 px"
    colour = (grain - grain.mean(dim=1, keepdim=True)).std() / grain.mean(dim=1).std()
    assert 0.02 < colour < 0.5, f"coloured part of the grain is {colour:.2f} of the brightness part"
    dark, light = torch.full((8, 3, 256, 256), 0.2), torch.full((8, 3, 256, 256), 0.9)
    torch.manual_seed(1); g_dark = (print_grain(dark, p["grain"], 1.0) - dark).std()
    torch.manual_seed(1); g_light = (print_grain(light, p["grain"], 1.0) - light).std()
    assert 1.8 < g_dark / g_light < 3.5, f"grain on heavy ink is {g_dark / g_light:.1f} times the grain on light paper, wanted 2 to 3"
    odd = torch.rand(1, 3, 250, 333)
    assert print_surface(odd, p, 1.0).shape == odd.shape, "an odd-sized surface changes shape"
    wide = print_surface(torch.rand(1, 3, 1000, 2000), p, 1.0)
    assert wide.min() >= 0 and wide.max() <= 1 and torch.isfinite(wide).all()
    assert torch.equal(print_surface(odd, p, 0.0), odd), "print_surface at strength 0 is not the identity"
    leaf = torch.rand(1, 3, 64, 64, requires_grad=True)
    print_surface(leaf, p, 1.0).sum().backward()
    assert torch.isfinite(leaf.grad).all() and leaf.grad.abs().sum() > 0, "no gradient through the print step"
```

- [ ] **Step 2: Run it and see it fail**

Run: `CUDA_VISIBLE_DEVICES=-1 $PY -c "import smoke_test as s; from config import load_config; s.check_print_grain(load_config('configs/smoke.yaml', []))"`
Expected: `ImportError: cannot import name 'print_grain'`.

- [ ] **Step 3: Implement `print_grain(x, p, strength)` and `print_surface(x, p, strength)`**

`print_grain` takes the `grain` sub-dict; `print_surface` takes the whole `print` dict and calls `apply_tone(x, tone_draws(...))` first, then `print_grain`, then clamps. The grain, which the check does not determine:

```
n      = randn(B,1,H,W) + chroma * randn(B,3,H,W)
s1     = log-uniform in fine_px;  s2 = s1 * uniform(coarse_ratio)           per sample
filter = exp(-2 pi^2 s1^2 f^2) - exp(-2 pi^2 s2^2 f^2)                      f: cycles per px, applied with rfft2 / irfft2
n      = filtered n, each sample scaled to standard deviation 1 over all channels
amount = U * sigma * strength                                                per sample
ink    = 1 - min over the three channels of x
out    = x + amount * (1 + ink_factor * ink) / (1 + ink_factor) * n          ink_factor: the config's `ink`
```

Draw order: the two `randn`, `s1`, the ratio, `amount`. At `strength <= 0` return `x` itself without drawing.

- [ ] **Step 4: Run the check and see it pass; add the call to `run_smoke` after `check_print_tone(cfg)`**

- [ ] **Step 5: Commit**

```bash
git add training/printsim.py training/smoke_test.py
git commit -m "feat(training): print grain, fixed on the surface and coarser than white"
```

---

### Task 3: Phone step

**Files:**
- Modify: `training/printsim.py`, `training/smoke_test.py`

**Interfaces:**
- Produces: `printsim.PhoneDraws(sharpen, chroma_sigma)` (each `(B,)`), `printsim.phone_draws(batch: int, p: dict, strength: float, device, dtype) -> PhoneDraws`, `printsim.phone_process(x: Tensor, draws: PhoneDraws, p: dict) -> Tensor`. `p` is `cfg["simulation"]["phone"]`. No clamp inside.

- [ ] **Step 1: Write the failing check `check_phone_step(cfg)`**

```python
def check_phone_step(cfg: dict) -> None:
    from printsim import PhoneDraws, phone_draws, phone_process
    p = cfg["simulation"]["phone"]
    generator = torch.Generator().manual_seed(0)
    x = torch.rand(2, 3, 96, 96, generator=generator, dtype=torch.float64)
    same = phone_process(x, phone_draws(2, p, 0.0, x.device, x.dtype), p)
    assert (same - x).abs().max() < 1e-9, "strength 0 changes the frame"
    luma = lambda t: 0.299 * t[:, 0] + 0.587 * t[:, 1] + 0.114 * t[:, 2]
    fine = lambda t: t - torch.nn.functional.avg_pool2d(t, 5, stride=1, padding=2)
    full = PhoneDraws(torch.full((2,), p["sharpen"], dtype=x.dtype), torch.full((2,), p["chroma_blur_px"], dtype=x.dtype))
    out = phone_process(x, full, p)
    sharper = fine(luma(out).unsqueeze(1)).std() / fine(luma(x).unsqueeze(1)).std()
    assert 1.15 < sharper < 1.7, f"brightness detail is {sharper:.2f} times the original, wanted 1.2 to 1.6 at full strength"
    chroma = lambda t: t[:, 2] - luma(t)
    softer = fine(chroma(out).unsqueeze(1)).std() / fine(chroma(x).unsqueeze(1)).std()
    assert softer < 0.45, f"colour detail left is {softer:.2f}, wanted under 0.45 at full strength"
    grey = torch.rand(2, 1, 96, 96, generator=generator, dtype=torch.float64).repeat(1, 3, 1, 1)
    tint = phone_process(grey, full, p)
    assert (tint - tint.mean(dim=1, keepdim=True)).abs().max() < 1e-9, "a grey frame comes out coloured"
    torch.manual_seed(0)
    d = phone_draws(4096, p, 1.0, x.device, x.dtype)
    assert d.sharpen.min() >= 0 and d.sharpen.max() <= p["sharpen"] and d.chroma_sigma.max() <= p["chroma_blur_px"]
    leaf = x.clone().requires_grad_(True)
    phone_process(leaf, full, p).sum().backward()
    assert torch.isfinite(leaf.grad).all()
```

- [ ] **Step 2: Run it and see it fail** (`ImportError: cannot import name 'PhoneDraws'`), with the Task 2 command and `check_phone_step`.

- [ ] **Step 3: Implement `PhoneDraws`, `phone_draws`, `phone_process`**

Split into brightness and the two colour differences with the same coefficients `simulate.jpeg_approx` uses. Brightness: `y + sharpen * (y - gaussian(y, sharpen_radius_px))`. Colour differences: a Gaussian blur of width `chroma_sigma` per sample, built as one kernel per sample and applied with reflection at the border (as `simulate.apply_blur` does; a width of 0 is the single-pixel kernel). Work out the change in each of the three planes and add it to `x` through the inverse matrix, so that zero draws return `x` exactly (the JPEG coefficients are rounded and do not invert to 1e-9). Draw order: sharpen, chroma_sigma, each `U * range * strength`.

- [ ] **Step 4: Run the check and see it pass; add the call to `run_smoke` after `check_print_grain(cfg)`**

- [ ] **Step 5: Commit**

```bash
git add training/printsim.py training/smoke_test.py
git commit -m "feat(training): phone step (sharpening, colour smoothing)"
```

---

### Task 4: Wire both steps into the flattened simulation

**Files:**
- Modify: `training/simulate.py` (`_scene`, `_sensor_draws`, `_sensor`, `_camera`, `simulate`, `simulate_scan`, `_simulate_direct`, `simulate_view`, the module docstring's list of steps)
- Modify: `training/smoke_test.py`

**Interfaces:**
- Consumes: `print_surface`, `phone_draws`, `phone_process` (Tasks 2 and 3).
- Produces: `simulate(surface, cfg, strength, direct=False, print_strength: float | None = None)` and `simulate_scan(surface, cfg, strength, frames, print_strength: float | None = None)`. `print_strength` scales the two new steps; `None` means `strength`.

- [ ] **Step 1: Record today's output, before touching `simulate.py`**

Write `training/runs/print_step/reference.py` (the `runs/` folder is git-ignored): with `configs/smoke.yaml`, every effect present in the config on, `camera_px_per_tile=[231,340]`, a seeded 2 x 3 x 1152 x 1152 surface made as `check_scan` makes it, save to `reference.pt` the frames and homographies of `simulate` under seeds 1 and 2 and of `simulate_scan(frames=3)` under seed 3, plus the value of `torch.rand(1)` drawn right after each call.
Run: `CUDA_VISIBLE_DEVICES=-1 $PY runs/print_step/reference.py save`. Expected: `saved reference.pt`.

- [ ] **Step 2: Write the failing check `check_print_wiring(trainer)`**

```python
def check_print_wiring(trainer: Trainer) -> None:
    from simulate import simulate_scan, simulate_view, _simulate_direct
    cfg = copy.deepcopy(trainer.cfg)
    cfg["simulation"]["enabled"] = True
    cfg["simulation"]["effects"] = {name: True for name in cfg["simulation"]["effects"]}
    generator = torch.Generator().manual_seed(0)
    coarse = torch.rand(2, 3, 12, 12, generator=generator)
    surface = F.interpolate(coarse, size=(3 * TILE_PX, 3 * TILE_PX), mode="bicubic", align_corners=False).clamp(0.0, 1.0)

    off = copy.deepcopy(cfg)
    off["simulation"]["effects"]["print"] = off["simulation"]["effects"]["phone"] = False
    old = copy.deepcopy(off)                      # a config saved before this change: no such keys at all
    for key in ("print", "phone"):
        del old["simulation"]["effects"][key], old["simulation"][key]
    torch.manual_seed(1); a = simulate(surface, off, 1.0); after_a = torch.rand(1)
    torch.manual_seed(1); b = simulate(surface, old, 1.0); after_b = torch.rand(1)
    assert torch.equal(a.frame, b.frame) and torch.equal(after_a, after_b), "an old config is not the same as the new steps off"

    torch.manual_seed(1); on = simulate(surface, cfg, 1.0)
    assert (on.frame - a.frame).abs().mean() > 0.01, "the new steps change nothing"
    torch.manual_seed(1); (first,) = simulate_scan(surface, cfg, 1.0, frames=1)
    assert torch.equal(first.frame, on.frame), "a one-frame scan is not simulate with the new steps on"
    torch.manual_seed(1); none = simulate(surface, cfg, 1.0, print_strength=0.0)
    assert torch.equal(none.frame, a.frame), "print_strength 0 is not the new steps off"

    quiet = copy.deepcopy(cfg)                    # only print on: its grain is the scan's, so the frames are equal
    quiet["simulation"]["effects"].update(noise=False, jpeg=False, phone=False)
    torch.manual_seed(2); scan = simulate_scan(surface, quiet, 1.0, frames=3)
    assert torch.equal(scan[1].frame, scan[0].frame) and torch.equal(scan[2].frame, scan[0].frame), "the grain differs between frames of a scan"
    quiet["simulation"]["effects"]["phone"] = True   # the phone step draws per frame
    torch.manual_seed(2); scan = simulate_scan(surface, quiet, 1.0, frames=3)
    assert not torch.equal(scan[1].frame, scan[0].frame), "the phone step is the same in every frame"

    leaf = surface.clone().requires_grad_(True)
    simulate(leaf, cfg, 1.0).frame.sum().backward()
    assert torch.isfinite(leaf.grad).all() and leaf.grad.abs().sum() > 0, "no gradient through the simulation"

    for call in (lambda: _simulate_direct(surface[:, :, :TILE_PX, :TILE_PX], cfg, 1.0),
                 lambda: simulate_view(surface[:, :, :TILE_PX, :TILE_PX], cfg, 1.0, (360, 640), (60.0, 120.0))):
        try:
            call()
        except NotImplementedError as error:
            assert "flattened" in str(error)
        else:
            raise AssertionError("direct mode or the locator's view took the new steps without a word")
```

- [ ] **Step 3: Run it and see it fail**

Run: `CUDA_VISIBLE_DEVICES=-1 $PY -c "import smoke_test as s, torch; from config import load_config; from train import Trainer; s.check_print_wiring(Trainer(load_config('configs/smoke.yaml', ['camera_px_per_tile=[231,340]']), torch.device('cpu')))"`
Expected: `TypeError: simulate() got an unexpected keyword argument 'print_strength'` or the "change nothing" assertion.

- [ ] **Step 4: Wire the steps in `simulate.py`**

- `_scene(surface, cfg, strength, print_strength=None)`: first thing, when `effects.get("print")` and both strengths are above 0, `surface = print_surface(surface, sim["print"], print_strength)`. Nothing else in `_scene` changes.
- `_sensor_draws(batch, cfg, strength, like, print_strength=None)` returns `(sigma, quality, phone)`; `phone` is `phone_draws(...)` when `effects.get("phone")` and the strength is above 0, else `None`, drawn after `quality`.
- `_sensor(frame, sigma, quality, chroma, phone=None, phone_cfg=None)`: after the noise and its clamp, before JPEG, `frame = phone_process(frame, phone, phone_cfg).clamp(0.0, 1.0)` when `phone` is given. `_camera` passes both through, per sample (`PhoneDraws` sliced `[i : i + 1]`).
- `simulate` and `simulate_scan` take `print_strength` and pass it on; `None` becomes `strength`.
- `_simulate_direct` and `simulate_view` start with: if `effects.get("print")` or `effects.get("phone")`, `raise NotImplementedError("simulation.effects.print and simulation.effects.phone are written for the flattened mode only")`.
- Read every effect key with `.get(name, False)` for the two new names only.
- Update the module docstring's numbered list: print first, phone between noise and JPEG.

- [ ] **Step 5: Run the check, and compare with the reference from Step 1**

Run: the Step 3 command; expected exit 0. Then `CUDA_VISIBLE_DEVICES=-1 $PY runs/print_step/reference.py compare`; expected: `identical: 2 simulate calls, 1 scan of 3 frames, and the next random draw after each`. Then add `check_print_wiring(trainer)` to `run_smoke` after `check_phone_step(cfg)`, and run the existing `check_scan` and `check_locator_view` the same way; both must still pass.

- [ ] **Step 6: Commit**

```bash
git add training/simulate.py training/smoke_test.py
git commit -m "feat(training): print and phone steps in the flattened simulation; off is identical to before"
```

---

### Task 5: Frozen embedder, starting weights, print ramp

**Files:**
- Modify: `training/train.py` (`Trainer.__init__`, `image_loss_scale`, `update_visibility`, `forward`, `train_step`, new `print_strength`, the resume block in `main`)
- Modify: `training/checkpoint.py` (new `load_models`)
- Modify: `training/configs/default.yaml`, `training/smoke_test.py`

**Interfaces:**
- Consumes: `simulate(..., print_strength=...)` (Task 4).
- Produces: config keys `train.freeze_embedder: false`, `train.init_from: null`, `schedule.print_strength: null` (or `{start_step, ramp_steps}`); `checkpoint.load_models(trainer, path) -> None` (band check and model weights only; step, optimizer and schedule state untouched); `Trainer.print_strength() -> float`.

- [ ] **Step 1: Write the failing check `check_freeze(device_name)`**

```python
def check_freeze(device_name: str) -> None:
    from checkpoint import load_latest_checkpoint, load_models, save_checkpoint
    device = torch.device(device_name)
    with tempfile.TemporaryDirectory(prefix="tilemark_freeze_") as tmp:
        root = Path(tmp)
        (root / "data").mkdir()
        make_tiny_dataset(root / "data")
        base = [f"data.train_dir={(root / 'data').as_posix()}", "train.total_steps=6"]
        torch.manual_seed(0)
        first = Trainer(load_config(HERE / "configs" / "smoke.yaml", base), device)
        batches = infinite(make_loader(first.cfg, device))
        for _ in range(2):
            first.train_step(next(batches))
        start = save_checkpoint(first, root / "start", keep=0)

        frozen_cfg = load_config(HERE / "configs" / "smoke.yaml", base)
        frozen_cfg["train"]["freeze_embedder"] = True
        frozen_cfg["simulation"]["enabled"] = True
        frozen_cfg["simulation"]["effects"].update(print=True, phone=True)
        frozen_cfg["schedule"]["sim_strength"] = {"start_step": 0, "ramp_steps": 0, "max_strength": 1.0}
        frozen_cfg["schedule"]["print_strength"] = {"start_step": 0, "ramp_steps": 4}
        trainer = Trainer(frozen_cfg, device)
        load_models(trainer, start)
        assert trainer.step == 0, "load_models moved the step"
        held = {id(q) for group in trainer.optimizer.param_groups for q in group["params"]}
        assert held == {id(q) for q in trainer.reader.parameters()}, "the optimizer holds more than the reader"
        assert trainer.print_strength() == 0.0
        before_e = [q.detach().clone() for q in trainer.embedder.parameters()]
        before_r = [q.detach().clone() for q in trainer.reader.parameters()]
        for _ in range(3):
            metrics = trainer.train_step(next(batches))
        assert metrics["image_scale"] == 0.0, "an image loss is on while the embedder is frozen"
        assert not trainer.embedder.training, "the frozen embedder is in training mode"
        assert all(torch.equal(a, b) for a, b in zip(before_e, trainer.embedder.parameters())), "the frozen embedder moved"
        assert any(not torch.equal(a, b) for a, b in zip(before_r, trainer.reader.parameters())), "the reader did not move"
        assert trainer.print_strength() == 0.75, f"print ramp at step 3 of 4 is {trainer.print_strength()}"

        save_checkpoint(trainer, root / "run", keep=0)
        again = Trainer(frozen_cfg, device)
        assert load_latest_checkpoint(again, root / "run") is not None and again.step == 3, "a frozen run does not resume"
        again.train_step(next(batches))

        plain = Trainer(load_config(HERE / "configs" / "smoke.yaml", base), device)
        assert plain.print_strength() == plain.sim_strength(), "without schedule.print_strength the new steps do not follow sim_strength"
```

- [ ] **Step 2: Run it and see it fail**

Run: `CUDA_VISIBLE_DEVICES=-1 $PY -c "import smoke_test as s; s.check_freeze('cpu')"`
Expected: `ImportError: cannot import name 'load_models'`.

- [ ] **Step 3: Implement**

- `checkpoint.load_models(trainer, path)`: `torch.load` as `load_checkpoint` does, then the band check and the model `load_state_dict` loop of `_restore`, moved into a shared helper that `_restore` also calls.
- `Trainer.__init__`: read `cfg["train"].get("freeze_embedder", False)` into `self.frozen`. When frozen: `self.embedder.requires_grad_(False)` and `self.params` is the reader's parameters only.
- `train_step`: `self.embedder.eval()` when frozen, else `.train()`.
- `forward`: when frozen, compute `residual` under `torch.no_grad()`.
- `image_loss_scale`: return `0.0` when frozen. `update_visibility`: return at once when frozen.
- `print_strength()`: with `schedule.print_strength` null or missing, `self.sim_strength()`; else `self.sim_strength()` times a linear ramp from 0 at `start_step` to 1 after `ramp_steps` steps (0 steps: 1 from `start_step`).
- `forward` passes `print_strength=self.print_strength()` to `simulate`.
- `main`, in the resume block: when no checkpoint was found in `checkpoint.dir` (or `--fresh`) and `train.init_from` is set, call `load_models(trainer, cfg["train"]["init_from"])` and print `starting at step 0 from the models of <path>, with a fresh optimizer`. When a checkpoint was found, `init_from` is not read.
- `default.yaml`: the three keys, each with a one-line comment.

- [ ] **Step 4: Run the check and see it pass; add `check_freeze(str(device))` to `run_smoke` after `check_reading_check(str(device))`**

- [ ] **Step 5: Run the whole smoke test**

Run: `CUDA_VISIBLE_DEVICES=-1 $PY smoke_test.py` (about 15 minutes on the CPU; run in the background).
Expected last line: `PASS: bit accuracy ...`.

- [ ] **Step 6: Commit**

```bash
git add training/train.py training/checkpoint.py training/configs/default.yaml training/smoke_test.py
git commit -m "feat(training): frozen embedder, train.init_from, and a ramp of its own for the print steps"
```

---

### Task 6: The yardstick check

**Files (main checkout, untracked):**
- Modify: `D:/Coding/ShadowCode/print/wraps/tools/print_transfer.py` (into functions; same printed output)
- Create: `D:/Coding/ShadowCode/print/wraps/tools/sim_transfer.py`
**Files (worktree):**
- Modify: `training/configs/default.yaml` (the calibrated ranges), `docs/runs.md` (a new section)

**Interfaces:**
- Consumes: `printsim.print_surface`, `printsim.phone_draws`, `simulate._camera` (Tasks 2 to 4).
- Produces: in `print_transfer.py`, `place(clean, photo, px_per_tile=None) -> (flat, seen, native)` (`flat` float32 0..1 on the artwork grid; with `px_per_tile` the photo is area-shrunk to that size first) and `measure(clean, marked, flat, seen) -> dict[str, float]` with keys `mark_left_1_2`, `mark_left_2_4`, `mark_left_4_8`, `colour_left_*` (mean of the Cb and Cr "a"), `bright_left_*` (the Y "a"), `grain_*` (mean over R, G, B of the direct fit's grain, in levels), `gain_r`, `gain_g`, `gain_b` (the diagonal of the colour gain), `bg_r`, `bg_g`, `bg_b` (the middle colour in the photo, in levels).

- [ ] **Step 1: Turn `print_transfer.py` into `place`, `measure` and a `main()` that prints what it prints today**

Verify: run it on the Tomb & Truffle photo as on 2026-11-30 and `diff` the output against `print/wraps/reads/transfer_tomb.txt`. Expected: no difference.

- [ ] **Step 2: Write `sim_transfer.py`**

`python -I -u sim_transfer.py <training dir> <config.yaml> <out.txt>`. For each of Tomb & Truffle (`20261130_105002.jpg`), Hearth & Hex (`20261130_104951.jpg`) and Slurpernatural (`20261130_103339.jpg`, crop `0,0.44,1,1`):

1. `real = measure(clean, marked, *place(clean, photo, px_per_tile=285)[:2])`.
2. 50 draws, seeds 0 to 49: the marked file as a `(1,3,1000,2000)` tensor through `print_surface(x, sim["print"], 1.0)`, then `simulate._camera(frame, None, quality=tensor([90.]), ratios=[285/384], chroma=True, phone=phone_draws(...), phone_cfg=sim["phone"])`, then a shift by a random amount within 0.5 px each way (it stands in for the 0.4 to 0.75 px placement error measured on the photos), then `measure(clean, marked, flat, all_true)`.
3. For each figure print the photo's value, the draws' 5th and 95th percentile, and `pass` or `FAIL`. Figures that count: `mark_left_*`, `colour_left_*`, `grain_*`, `bg_*` for all three; `gain_*` for Hearth & Hex and Slurpernatural only. `bright_left_*` is printed and does not count.

Exit code 0 only when every counting figure passes.

- [ ] **Step 3: Run it**

Run: `cd <worktree>/training && CUDA_VISIBLE_DEVICES=-1 $PY -I -u D:/Coding/ShadowCode/print/wraps/tools/sim_transfer.py <worktree>/training configs/default.yaml D:/Coding/ShadowCode/print/wraps/reads/yardstick_round1.txt`
Expected: a table; most likely some `FAIL` lines on the first round.

- [ ] **Step 4: Change the ranges in `default.yaml` until it passes, at most five rounds**

Only the values under `simulation.print` and `simulation.phone` change; the pass rule and the checks of Tasks 1 to 3 do not. After each change rerun those three checks and the yardstick, saving `yardstick_roundN.txt`. If a figure still fails after five rounds, stop: write down which, and report to the user (the spec's "back to measuring" row) before any training.

- [ ] **Step 5: Record and commit**

Add a section "Print step: the yardstick check" to `docs/runs.md` with the final table and the final ranges.

```bash
git add training/configs/default.yaml docs/runs.md
git commit -m "feat(training): print and phone ranges set against the three photos (yardstick check passes)"
```

---

### Task 7: Stage 1 config and a dry run

**Files:**
- Create: `training/configs/print_reader.yaml`
- Modify: `training/smoke_test.py`

**Interfaces:**
- Consumes: the config keys of Tasks 1 and 5.

- [ ] **Step 1: Write the failing check `check_print_reader_config()`**

```python
def check_print_reader_config() -> None:
    cfg = load_config(HERE / "configs" / "print_reader.yaml", ["train.init_from=x.pt"])
    eye = load_config(HERE / "configs" / "runpod_eye.yaml", ["schedule.image_loss.follow_visibility.target=1.0", "data.num_workers=4"])
    assert cfg["train"]["freeze_embedder"] is True and cfg["train"]["total_steps"] == 30000 and cfg["train"]["batch_size"] == 8
    assert cfg["simulation"]["effects"]["print"] is True and cfg["simulation"]["effects"]["phone"] is True
    assert cfg["schedule"]["sim_strength"] == {"start_step": 0, "ramp_steps": 0, "max_strength": 1.0}
    assert cfg["schedule"]["print_strength"] == {"start_step": 0, "ramp_steps": 5000}
    assert cfg["camera_px_per_tile"] == eye["camera_px_per_tile"] and cfg["band"] == eye["band"], "the band must match the checkpoint's"
    assert not (cfg.get("reading_check") or {}).get("enabled"), "the reading watch steers the embedder, which is frozen"
```

- [ ] **Step 2: Run it and see it fail** (`FileNotFoundError` for `print_reader.yaml`).

- [ ] **Step 3: Write `configs/print_reader.yaml`**

`base: runpod_eye.yaml`, with a header comment in the style of `probe_eye.yaml` (what it is, the spec's path, the command). Overrides: `train` (`freeze_embedder: true`, `init_from: null` set on the command line, `total_steps: 30000`, `expect_gpu: "RTX 4070"`), `simulation.effects` (`print: true`, `phone: true`), `schedule.sim_strength` and `schedule.print_strength` as in the check, `schedule.image_loss.follow_visibility` (`target: 1.0`, `min_bit_acc: null`), `data.num_workers: 4`, `log.dir: runs/print_reader/logs`, `checkpoint` (`dir: runs/print_reader/checkpoints`, `keep: 3`), and off as in `probe_eye.yaml`: `early_stop`, `image_loss_check`, `reading_check: null`, `budget`.

- [ ] **Step 4: Run the check and see it pass; add it to `run_smoke` after `check_eye_config()`**

- [ ] **Step 5: Copy the kept checkpoint and do a 200-step dry run on the GPU**

```bash
mkdir -p runs/print_reader/init && cp /d/Coding/ShadowCode/training/kept/eye_model/20261126-ba0ab4d/checkpoint/* runs/print_reader/init/
$PY train.py --config configs/print_reader.yaml train.init_from=runs/print_reader/init/<the checkpoint file> train.total_steps=200 checkpoint.dir=runs/print_reader_dry/checkpoints log.dir=runs/print_reader_dry/logs
```

Expected: the line `starting at step 0 from the models of ...`; bit accuracy in the first 100 steps above 0.80 (the print ramp has barely started, so the reader still reads); no out-of-memory error; a steps-per-second figure. Write the speed down: 30,000 steps at that speed is the Stage 1 run's length.

- [ ] **Step 6: Commit**

```bash
git add training/configs/print_reader.yaml training/smoke_test.py
git commit -m "feat(training): Stage 1 config, reader only with the print steps (print_reader.yaml)"
```

---

### Task 8: The Stage 1 run and its verdict

**Files:**
- Create (git-ignored): `training/runs/print_reader/`, a bundle under `training/export/`
- Create (main checkout, untracked): `print/wraps/reads/stage1/`
- Modify: `docs/runs.md`

**Interfaces:**
- Consumes: everything above; `print/wraps/tools/pool_logits.py` and `pool_decode.py` unchanged.

- [ ] **Step 1: Start the run in the background**

```bash
$PY train.py --config configs/print_reader.yaml --keep-awake train.init_from=runs/print_reader/init/<the checkpoint file>
```

On the laptop's RTX 4070; it holds the GPU for the length found in Task 7 (expected 2 to 3 hours). If it is interrupted, the same command resumes it from `runs/print_reader/checkpoints`.

- [ ] **Step 2: When it ends, check the training log**

Expected: bit accuracy over the last 1,000 steps at 0.85 or above with the print steps at full strength. Below 0.70 means the reader cannot learn this simulation: stop and report before exporting.

- [ ] **Step 3: Export the reader**

```bash
mkdir -p runs/print_reader/final && cp runs/print_reader/checkpoints/<newest> runs/print_reader/final/ && $PY export_bundle.py runs/print_reader/final/<newest> --embedder
```

Expected: a new folder `training/export/<bundle id>/` with `reader.onnx`, `embedder.onnx` (the frozen embedder, so the same weights as before) and `contract.json`. No existing bundle folder is touched. If `export_bundle.py` cannot build the frozen run's trainer from the checkpoint, fix that in `export_bundle.py` in this task and commit it as `feat(training): export a frozen-embedder run`.

- [ ] **Step 4: Read the three photos with the new reader**

Run `pool_logits.py` four times as on 2026-11-30 (same crops) with the new `reader.onnx`, outputs to `print/wraps/reads/stage1/`, then `pool_decode.py` on the four files into `print/wraps/reads/stage1/pool_decode.txt`.

- [ ] **Step 5: Run the acceptance test with the print steps off**

```bash
$PY acceptance.py --config configs/print_reader.yaml --checkpoint runs/print_reader/final/<newest> --out runs/print_reader/acceptance simulation.effects.print=false simulation.effects.phone=false
```

- [ ] **Step 6: Compare with the spec's pass lines and write the verdict**

| Pass line (spec, Goal 2) | Where to read it |
|---|---|
| Tomb & Truffle: 21 or more of 42 squares read alone, as shot, 285 px | the `285 / as shot` cell's bracket in `stage1/pool_decode.txt` |
| Hearth & Hex: 8 wrong bits or fewer, all squares pooled, as shot, 285 px | the `285 px, as shot` line |
| Unmarked Slurpernatural: closest catalog ID at 20 wrong bits or more | the UNMARKED block |
| "Decodable with 3 frames" at 0.80 or above, print off | `runs/print_reader/acceptance/<step>/results.md` |
| Slurpernatural marked | reported only |

Add a section "Print step: Stage 1" to `docs/runs.md`: the run's length and speed, the table above with today's and the new figures, and which row of the spec's "What the result means" table applies.

- [ ] **Step 7: Commit, then report to the user**

```bash
git add docs/runs.md && git commit -m "docs: Stage 1 of the print step, results on the three photos"
```

The report names the outcome row and what it means for Stage 2. No merge and no push.
