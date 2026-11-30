"""Property 5: cut then paste reproduces the artwork (design.md; Validates: Requirements 6.3, 6.5).

For all artworks within the limits, cutting into Artwork_Squares and pasting them back at their
positions, cropped to the artwork size, with no Embedder run, reproduces the artwork exactly.
Seeded NumPy RNG with plain pytest (Decision 6), no Hypothesis.

Two round trips per case:
- raw: ``paste_squares(cut_squares(art))`` equals ``art``; each square also holds the artwork's
  pixels wherever it overlaps the artwork (Requirement 6.3);
- through ``mark_artwork`` with an identity run function, so the squares also pass through
  ``to_input`` and ``to_u8``.

Random cases draw w and h in [1, 1000] to keep the run short. Fixed extra cases cover the tile
boundaries, Artwork_Size (538 x 806) and the Max_Image_Side ends as thin strips (6000 x 1, 1 x 6000);
a full 6000 x 6000 artwork is left out for time.
"""

import numpy as np
import pytest

from app.config import MAX_IMAGE_SIDE
from app.contract import FROZEN_TILE_PX as TILE_PX
from app.pipeline import cut_squares, mark_artwork, paste_squares, square_grid

SEED = 20261201
N_CASES = 100
MAX_SIDE = 1000
_rng = np.random.default_rng(SEED)
CASES = [(int(w), int(h)) for w, h in _rng.integers(1, MAX_SIDE + 1, size=(N_CASES, 2))]
CASES += [
    (1, 1),
    (TILE_PX, TILE_PX),
    (TILE_PX - 1, TILE_PX + 1),
    (2 * TILE_PX, 2 * TILE_PX + 1),
    (538, 806),
    (MAX_IMAGE_SIDE, 1),
    (1, MAX_IMAGE_SIDE),
]


def _identity_run(x: np.ndarray, bits: np.ndarray) -> np.ndarray:
    assert x.dtype == np.float32 and x.shape == (1, 3, TILE_PX, TILE_PX)
    return x


@pytest.mark.parametrize("index", range(len(CASES)), ids=lambda i: f"seed{SEED}-case{i}")
def test_cut_then_paste_reproduces_the_artwork(index: int) -> None:
    w, h = CASES[index]
    where = f"seed {SEED}, case {index}, w={w}, h={h}"
    rng = np.random.default_rng([SEED, index])
    art = rng.integers(0, 256, size=(h, w, 3), dtype=np.uint8)
    original = art.copy()

    squares = cut_squares(art, TILE_PX)
    rows, cols = square_grid(w, h, TILE_PX)
    assert len(squares) == rows * cols, where

    # Requirement 6.3: each square holds the artwork's pixels where it overlaps the artwork.
    for r, c, sq in squares:
        y0, x0 = r * TILE_PX, c * TILE_PX
        part = art[y0 : y0 + TILE_PX, x0 : x0 + TILE_PX]
        ph, pw = part.shape[:2]
        assert np.array_equal(sq[:ph, :pw], part), f"square ({r}, {c}) differs; {where}"

    # Requirement 6.5: raw round trip.
    pasted = paste_squares(squares, w, h, TILE_PX)
    assert pasted.shape == art.shape and pasted.dtype == np.uint8, where
    assert np.array_equal(pasted, art), f"raw round trip differs; {where}"

    # Round trip through mark_artwork with an identity run (to_input, then to_u8).
    bits = rng.integers(0, 2, size=64).astype(np.float32)
    marked = mark_artwork(art, bits, _identity_run, TILE_PX)
    assert marked.shape == art.shape and marked.dtype == np.uint8, where
    assert np.array_equal(marked, art), f"mark_artwork identity round trip differs; {where}"

    assert np.array_equal(art, original), f"input artwork was changed; {where}"
