"""Property 6: 8-bit to input and back is the identity (design.md; Validates: Requirements 6.7).

For all 8-bit RGB squares, ``to_u8(to_input(square))`` equals the square, and ``to_input`` places
channel c of the pixel at column j, row i at position [0][c][i][j] as value / 255 in NCHW RGB order.
Seeded NumPy RNG with plain pytest (Decision 6), no Hypothesis.

Random cases are TILE_PX squares (the size the Embedder sees). One fixed case holds every value
0 to 255 in every channel, with the channels offset so that R, G and B differ at each pixel.
"""

import numpy as np
import pytest

from app.contract import FROZEN_TILE_PX as TILE_PX
from app.pipeline import to_input, to_u8

SEED = 20261202
N_CASES = 100
N_POINTS = 64  # single-pixel checks of the NCHW index mapping per case


def _all_values_square() -> np.ndarray:
    v = np.arange(TILE_PX * TILE_PX, dtype=np.int64).reshape(TILE_PX, TILE_PX)
    return np.stack([v % 256, (v + 85) % 256, (v + 170) % 256], axis=-1).astype(np.uint8)


def _square(index: int) -> np.ndarray:
    if index == N_CASES:
        return _all_values_square()
    rng = np.random.default_rng([SEED, index])
    return rng.integers(0, 256, size=(TILE_PX, TILE_PX, 3), dtype=np.uint8)


@pytest.mark.parametrize("index", range(N_CASES + 1), ids=lambda i: f"seed{SEED}-case{i}")
def test_u8_to_input_and_back_is_the_identity(index: int) -> None:
    where = f"seed {SEED}, case {index}"
    square = _square(index)
    original = square.copy()

    x = to_input(square)
    assert x.dtype == np.float32, where
    assert x.shape == (1, 3, TILE_PX, TILE_PX), where

    # NCHW RGB mapping, whole planes: x[0][c][i][j] == square[i][j][c] / 255.
    for c in range(3):
        expected = square[:, :, c].astype(np.float32) / np.float32(255.0)
        assert np.array_equal(x[0, c], expected), f"channel {c} plane differs; {where}"

    # NCHW RGB mapping, single points read by explicit index.
    rng = np.random.default_rng([SEED, index, 1])
    for i, j, c in zip(
        rng.integers(0, TILE_PX, N_POINTS),
        rng.integers(0, TILE_PX, N_POINTS),
        rng.integers(0, 3, N_POINTS),
    ):
        i, j, c = int(i), int(j), int(c)
        got = float(x[0][c][i][j])
        want = float(np.float32(int(square[i][j][c])) / np.float32(255.0))
        assert got == want, f"x[0][{c}][{i}][{j}] = {got}, want {want}; {where}"

    back = to_u8(x)
    assert back.dtype == np.uint8 and back.shape == square.shape, where
    assert np.array_equal(back, square), f"to_u8(to_input(square)) differs; {where}"

    assert np.array_equal(square, original), f"input square was changed; {where}"
