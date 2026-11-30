"""Property 7: the label surround is preserved outside the artwork (design.md; Validates: Requirements 7.6).

For all marked artworks of Artwork_Size (538 x 806), ``compose_label`` produces a label equal to
the loaded surround at every pixel outside the artwork rectangle (169, 169)-(707, 975), and equal
to the marked artwork inside it. Seeded NumPy RNG with plain pytest (Decision 6), no Hypothesis.

``compose_label`` takes no Message_Bits: the bits only shape the marked artwork, so random uint8
artworks cover every artwork the Embedder can return. The real surround is the Whole_Label_Fixture's
``label.png``, loaded once per module through ``load_surround``. The expected pixels come from a
second, independent read of ``label.png`` with Pillow, and that reference is also used to check
that the surround array is never changed by ``compose_label``.
"""

import numpy as np
import pytest
from PIL import Image

from app.config import DEFAULT_BUNDLE_DIR
from app.contract import load_contract
from app.layout import compose_label, load_layout, load_surround

WHOLE = DEFAULT_BUNDLE_DIR / "embedder_fixtures" / "whole_label"
SEED = 20261130
N_CASES = 100
ART_W, ART_H = 538, 806
X0, Y0, X1, Y1 = 169, 169, 169 + ART_W, 169 + ART_H  # (707, 975) exclusive


@pytest.fixture(scope="module")
def bench():
    layout = load_layout(WHOLE / "label.json", load_contract(DEFAULT_BUNDLE_DIR).px_per_mm)
    surround = load_surround(WHOLE / "label.png", layout)
    with Image.open(WHOLE / "label.png") as im:
        reference = np.array(im.convert("RGB"), dtype=np.uint8)
    outside = np.ones(reference.shape[:2], dtype=bool)
    outside[Y0:Y1, X0:X1] = False
    assert np.array_equal(surround, reference)
    return layout, surround, reference, outside


def _artwork(index: int) -> np.ndarray:
    rng = np.random.default_rng([SEED, index])
    kind = index % 4
    if kind == 0:  # uniform noise
        return rng.integers(0, 256, size=(ART_H, ART_W, 3), dtype=np.uint8)
    if kind == 1:  # flat colour, including pure white and pure black on some cases
        colour = rng.integers(0, 256, size=3, dtype=np.uint8)
        if index % 8 == 1:
            colour[:] = 255 if index % 16 == 1 else 0
        return np.broadcast_to(colour, (ART_H, ART_W, 3)).copy()
    if kind == 2:  # extremes only, 0 and 255
        return (rng.integers(0, 2, size=(ART_H, ART_W, 3), dtype=np.uint8) * 255).astype(np.uint8)
    # A marked-artwork-like image: smooth base plus small residual, clipped to uint8.
    base = rng.integers(0, 256, size=(1, 1, 3)).astype(np.int16)
    residual = rng.integers(-12, 13, size=(ART_H, ART_W, 3), dtype=np.int16)
    return np.clip(base + residual, 0, 255).astype(np.uint8)


@pytest.mark.parametrize("index", range(N_CASES), ids=lambda i: f"seed{SEED}-case{i}")
def test_surround_is_preserved_outside_the_artwork(bench, index: int) -> None:
    layout, surround, reference, outside = bench
    where = f"seed {SEED}, case {index}"
    art = _artwork(index)
    art_before = art.copy()

    label = compose_label(surround, art, layout)

    assert label.shape == reference.shape and label.dtype == np.uint8, where
    assert not np.shares_memory(label, surround), f"label shares memory with the surround; {where}"
    assert np.array_equal(label[outside], reference[outside]), f"surround differs outside; {where}"
    assert np.array_equal(label[Y0:Y1, X0:X1], art), f"artwork differs inside; {where}"
    assert np.array_equal(surround, reference), f"surround array was changed; {where}"
    assert np.array_equal(art, art_before), f"marked artwork was changed; {where}"
