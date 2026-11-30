"""Property 4: edge padding clamps to the border pixel (design.md; Validates: Requirements 6.4).

For all artworks and all square positions (x, y), the padded Artwork_Square value equals the
artwork pixel at column min(x, w - 1) and row min(y, h - 1). Seeded NumPy RNG with plain pytest
(Decision 6), no Hypothesis. Artworks are random uint8 with w and h in [1, 1000].

The check does not reuse the clamped index arrays of ``cut_squares``. It reassembles the squares
from their (row, col) positions into one padded image and checks four regions separately: inside
the artwork, right of it (last column repeated), below it (last row repeated) and the corner
(bottom-right pixel). It also checks random single positions against art[min(y, h-1), min(x, w-1)].
"""

import numpy as np
import pytest

from app.contract import FROZEN_TILE_PX as TILE_PX
from app.pipeline import cut_squares, square_grid

SEED = 20261130
N_CASES = 100
MAX_SIDE = 1000
N_POINTS = 64
_rng = np.random.default_rng(SEED)
CASES = [(int(w), int(h)) for w, h in _rng.integers(1, MAX_SIDE + 1, size=(N_CASES, 2))]
# The range ends and the tile boundary are always covered, whatever the seed draws.
CASES += [(1, 1), (MAX_SIDE, MAX_SIDE), (TILE_PX, TILE_PX), (TILE_PX + 1, 1), (1, TILE_PX + 1)]


@pytest.mark.parametrize("index", range(len(CASES)), ids=lambda i: f"seed{SEED}-case{i}")
def test_edge_padding_clamps_to_the_border_pixel(index: int) -> None:
    w, h = CASES[index]
    where = f"seed {SEED}, case {index}, w={w}, h={h}"
    rng = np.random.default_rng([SEED, index])
    art = rng.integers(0, 256, size=(h, w, 3), dtype=np.uint8)

    squares = cut_squares(art, TILE_PX)
    rows, cols = square_grid(w, h, TILE_PX)
    assert [(r, c) for r, c, _ in squares] == [(r, c) for r in range(rows) for c in range(cols)], where

    padded = np.empty((rows * TILE_PX, cols * TILE_PX, 3), dtype=np.uint8)
    for r, c, sq in squares:
        assert sq.shape == (TILE_PX, TILE_PX, 3) and sq.dtype == np.uint8, where
        padded[r * TILE_PX : (r + 1) * TILE_PX, c * TILE_PX : (c + 1) * TILE_PX] = sq

    assert np.array_equal(padded[:h, :w], art), f"inside differs; {where}"
    assert (padded[:h, w:] == art[:, w - 1 : w]).all(), f"right padding differs; {where}"
    assert (padded[h:, :w] == art[h - 1 : h, :]).all(), f"bottom padding differs; {where}"
    assert (padded[h:, w:] == art[h - 1, w - 1]).all(), f"corner padding differs; {where}"

    # Single positions, read from the square that holds them.
    by_pos = {(r, c): sq for r, c, sq in squares}
    ys = rng.integers(0, rows * TILE_PX, size=N_POINTS)
    xs = rng.integers(0, cols * TILE_PX, size=N_POINTS)
    for y, x in zip(ys.tolist(), xs.tolist()):
        got = by_pos[(y // TILE_PX, x // TILE_PX)][y % TILE_PX, x % TILE_PX]
        want = art[min(y, h - 1), min(x, w - 1)]
        assert np.array_equal(got, want), f"pixel (x={x}, y={y}) is {got}, want {want}; {where}"
