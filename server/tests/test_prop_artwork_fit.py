"""Property 9: Artwork_Fit size, scale and centre (design.md; Validates: Requirements 4.2, 4.3, 4.4, 4.5).
Feature: create-label, Property 9: Artwork_Fit size, scale and centre (Delivery_Group 5)
For all Uploaded_Artwork sizes (w, h) with w, h in [Min_Image_Side, Max_Image_Side], the
Artwork_Fit produces an image of exactly 538 x 806, scales by max(538 / w, 806 / h), crops a region
whose centre is within 1 px of the scaled picture's centre on each axis, and returns an input
already 538 x 806 unchanged. Seeded NumPy RNG with plain parametrised pytest (D9), no Hypothesis.

Two parts keep the run fast:

- ``fit_geometry`` is checked on 120 seeded sizes over the whole range plus fixed edge sizes: the
  scale factor, a scaled size that covers Artwork_Size and is the rounded ``w * scale``, a crop
  inside the scaled picture, and the crop centre within 1 px of the scaled centre (both the rounded
  and the exact scaled size).
- ``fit_artwork`` is run on 100 seeded sizes (each side still in [64, 6000], area capped so the
  synthetic pictures stay small) plus the extreme aspect ratios. A uniform RGB picture must come
  out 538 x 806 RGB with the same colour everywhere. Two float (mode ``F``) pictures hold their own
  source coordinate, one along x and one along y; ``fit_artwork`` is mode-agnostic, so their output
  reads back, at each output pixel, the source coordinate it was resampled from. The slope of that
  read-back gives the scale actually applied (within 0.1 %), and its value at the output centre
  gives the crop centre in scaled-picture pixels, which must be within 1 px of the scaled
  picture's centre ``w * scale / 2`` (and ``h * scale / 2``).
"""
import numpy as np
import pytest
from PIL import Image

from app.config import MAX_IMAGE_SIDE, MIN_IMAGE_SIDE
from app.layout import ART_H, ART_W
from app.uploads import fit_artwork, fit_geometry

SEED = 20261204
N_GEOMETRY = 120
N_IMAGE = 100
MAX_IMAGE_AREA = 2_500_000  # pixels in one synthetic picture
LANCZOS_SUPPORT = 3  # Lanczos-3 kernel radius, in pixels of the larger of source and output
SCALE_TOL = 1e-3  # relative error of the measured scale
CENTRE_TOL = 1.0  # px of the scaled picture (Requirement 4.4)
UNIFORM = (37, 142, 201)

FIXED_SIZES = [
    (MIN_IMAGE_SIDE, MIN_IMAGE_SIDE),
    (MAX_IMAGE_SIDE, MAX_IMAGE_SIDE),
    (MIN_IMAGE_SIDE, MAX_IMAGE_SIDE),
    (MAX_IMAGE_SIDE, MIN_IMAGE_SIDE),
    (ART_W - 1, ART_H),
    (ART_W + 1, ART_H + 1),
    (ART_W * 2, ART_H * 2),
    (ART_H, ART_W),
    (1000, 1000),
    (4000, 3000),
]
FIXED_IMAGE_SIZES = [
    (MIN_IMAGE_SIDE, MIN_IMAGE_SIDE),
    (MAX_IMAGE_SIDE, MIN_IMAGE_SIDE),
    (MIN_IMAGE_SIDE, MAX_IMAGE_SIDE),
    (MAX_IMAGE_SIDE, 400),
    (400, MAX_IMAGE_SIDE),
    (ART_W + 1, ART_H),
    (ART_H, ART_W),
]


def _geometry_sizes() -> list[tuple[int, int]]:
    rng = np.random.default_rng([SEED, 0])
    sides = rng.integers(MIN_IMAGE_SIDE, MAX_IMAGE_SIDE + 1, size=(N_GEOMETRY, 2))
    return FIXED_SIZES + [(int(w), int(h)) for w, h in sides]


def _image_sizes() -> list[tuple[int, int]]:
    rng = np.random.default_rng([SEED, 1])
    sizes = []
    for _ in range(N_IMAGE):
        w = int(rng.integers(MIN_IMAGE_SIDE, MAX_IMAGE_SIDE + 1))
        h_max = min(MAX_IMAGE_SIDE, MAX_IMAGE_AREA // w)
        h = int(rng.integers(MIN_IMAGE_SIDE, h_max + 1))
        if rng.integers(2):
            w, h = h, w
        sizes.append((w, h))
    return FIXED_IMAGE_SIZES + sizes


def _coordinate_ramp(w: int, h: int, axis: int) -> Image.Image:
    """A mode ``F`` picture whose pixel (row i, column j) holds j (axis 1) or i (axis 0)."""
    n = (h, w)[axis]
    shape = [1, 1]
    shape[axis] = n
    values = np.broadcast_to(np.arange(n, dtype=np.float32).reshape(shape), (h, w))
    return Image.fromarray(np.ascontiguousarray(values), mode="F")


def _measure(profile: np.ndarray, scale: float) -> tuple[float, float]:
    """Measured (scale, crop centre in scaled px) from one output row or column of a ramp.

    ``profile[k]`` is the source coordinate (pixel-centre convention) that output pixel k was
    resampled from. Pixels within the Lanczos support of a picture border are left out, because
    Pillow renormalises the clipped kernel there.
    """
    n = profile.size
    margin = int(np.ceil(LANCZOS_SUPPORT * max(1.0, scale))) + 2
    k = np.arange(n, dtype=np.float64)
    inner = slice(margin, n - margin)
    slope, _ = np.polyfit(k[inner], profile[inner].astype(np.float64), 1)
    # Output position n / 2 lies between pixels n/2 - 1 and n/2; +0.5 turns the pixel-centre
    # source coordinate into a continuous one, and * scale puts it in scaled-picture pixels.
    centre_src = (float(profile[n // 2 - 1]) + float(profile[n // 2])) / 2 + 0.5
    return 1.0 / slope, centre_src * scale


@pytest.mark.parametrize("size", _geometry_sizes(), ids=lambda s: f"{s[0]}x{s[1]}")
def test_fit_geometry_scale_and_centre(size: tuple[int, int]) -> None:
    w, h = size
    g = fit_geometry(w, h)
    assert g.scale == max(ART_W / w, ART_H / h)  # 4.3
    exact_w, exact_h = w * g.scale, h * g.scale
    # The scaled picture covers Artwork_Size and is the rounded w * scale, h * scale.
    assert g.scaled_w >= ART_W and g.scaled_h >= ART_H
    assert abs(g.scaled_w - exact_w) <= 0.5 + 1e-9
    assert abs(g.scaled_h - exact_h) <= 0.5 + 1e-9
    # The crop is exactly Artwork_Size and inside the scaled picture (4.2).
    assert 0 <= g.left and g.left + ART_W <= g.scaled_w
    assert 0 <= g.top and g.top + ART_H <= g.scaled_h
    # The crop centre is within 1 px of the scaled picture's centre (4.4).
    cx, cy = g.left + ART_W / 2, g.top + ART_H / 2
    assert abs(cx - g.scaled_w / 2) <= 1 and abs(cy - g.scaled_h / 2) <= 1
    assert abs(cx - exact_w / 2) <= 1 and abs(cy - exact_h / 2) <= 1


@pytest.mark.parametrize("size", _image_sizes(), ids=lambda s: f"{s[0]}x{s[1]}")
def test_fit_artwork_size_scale_and_centre(size: tuple[int, int]) -> None:
    w, h = size
    scale = max(ART_W / w, ART_H / h)
    # 4.2: exactly Artwork_Size, still 8-bit RGB.
    out = fit_artwork(Image.new("RGB", (w, h), UNIFORM))
    assert out.size == (ART_W, ART_H) and out.mode == "RGB"
    assert np.all(np.asarray(out) == np.array(UNIFORM, dtype=np.uint8))
    # 4.3 and 4.4: measured scale and crop centre on each axis.
    for axis, n_src in ((1, w), (0, h)):
        ramp = fit_artwork(_coordinate_ramp(w, h, axis))
        assert ramp.size == (ART_W, ART_H)
        values = np.asarray(ramp, dtype=np.float64)
        profile = values[ART_H // 2, :] if axis == 1 else values[:, ART_W // 2]
        measured_scale, centre = _measure(profile, scale)
        assert abs(measured_scale / scale - 1) <= SCALE_TOL, (axis, measured_scale, scale)
        assert abs(centre - n_src * scale / 2) <= CENTRE_TOL, (axis, centre, n_src * scale / 2)


@pytest.mark.parametrize("mode", ["RGB", "L", "RGBA"])
def test_fit_artwork_identity(mode: str) -> None:
    rng = np.random.default_rng([SEED, 2])
    channels = {"RGB": 3, "L": 1, "RGBA": 4}[mode]
    data = rng.integers(0, 256, size=(ART_H, ART_W, channels), dtype=np.uint8)
    im = Image.fromarray(data[:, :, 0] if channels == 1 else data, mode=mode)
    before = np.asarray(im).copy()
    out = fit_artwork(im)
    assert out is im  # 4.5: returned unchanged, the same object
    assert np.array_equal(np.asarray(out), before)
    g = fit_geometry(ART_W, ART_H)
    assert (g.scale, g.scaled_w, g.scaled_h, g.left, g.top) == (1.0, ART_W, ART_H, 0, 0)
