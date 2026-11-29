"""Property 3: square grid count and one run per square (design.md; Validates: Requirements 6.1, 6.2).

For all artwork widths w and heights h in [1, Max_Image_Side], the number of Artwork_Squares is
ceil(w / TILE_PX) x ceil(h / TILE_PX), and ``mark_artwork`` calls the Embedder run exactly that many
times, once per square. Seeded NumPy RNG with plain pytest (Decision 6), no Hypothesis.

Speed: the artwork is ``np.zeros`` uint8, and the per-square float conversions ``to_input`` and
``to_u8`` are swapped (monkeypatch) for stand-ins that return one preallocated array each. The
real ``square_grid``, ``cut_squares``, ``paste_squares`` and the ``mark_artwork`` loop still run.
With the real conversions 105 cases took 81 s; the conversions have their own test (Property 6).
"""

import math

import numpy as np
import pytest

from app import pipeline
from app.config import MAX_IMAGE_SIDE
from app.contract import FROZEN_TILE_PX as TILE_PX
from app.pipeline import mark_artwork, square_grid

SEED = 20261129
N_CASES = 100
_rng = np.random.default_rng(SEED)
CASES = [(int(w), int(h)) for w, h in _rng.integers(1, MAX_IMAGE_SIDE + 1, size=(N_CASES, 2))]
# The range ends are always covered, whatever the seed draws.
CASES += [(1, 1), (MAX_IMAGE_SIDE, MAX_IMAGE_SIDE), (TILE_PX, TILE_PX), (TILE_PX + 1, 1)]

BITS = np.zeros((1, 64), dtype=np.float32)
_IN = np.zeros((1, 3, TILE_PX, TILE_PX), dtype=np.float32)
_SQ = np.zeros((TILE_PX, TILE_PX, 3), dtype=np.uint8)


@pytest.fixture
def cheap_conversions(monkeypatch: pytest.MonkeyPatch) -> list[int]:
    """Swap the float conversions for stand-ins; returns [to_input calls, to_u8 calls]."""
    counts = [0, 0]

    def to_input(square: np.ndarray) -> np.ndarray:
        assert square.shape == (TILE_PX, TILE_PX, 3)
        counts[0] += 1
        return _IN

    def to_u8(marked: np.ndarray) -> np.ndarray:
        counts[1] += 1
        return _SQ

    monkeypatch.setattr(pipeline, "to_input", to_input)
    monkeypatch.setattr(pipeline, "to_u8", to_u8)
    return counts


def _count_runs(w: int, h: int, counts: list[int]) -> int:
    """Number of Embedder runs ``mark_artwork`` makes for a w x h artwork."""
    art = np.zeros((h, w, 3), dtype=np.uint8)
    calls = 0

    def run(tile: np.ndarray, bits: np.ndarray) -> np.ndarray:
        nonlocal calls
        assert tile is _IN and bits is BITS
        calls += 1
        return tile

    out = mark_artwork(art, BITS, run, TILE_PX)
    assert out.shape == (h, w, 3)
    assert counts == [calls, calls]  # every square is converted once, run once, pasted once
    return calls


@pytest.mark.parametrize("index", range(len(CASES)), ids=lambda i: f"seed{SEED}-case{i}")
def test_square_grid_count_and_one_run_per_square(index: int, cheap_conversions: list[int]) -> None:
    w, h = CASES[index]
    where = f"seed {SEED}, case {index}, w={w}, h={h}"
    rows, cols = math.ceil(h / TILE_PX), math.ceil(w / TILE_PX)
    assert square_grid(w, h, TILE_PX) == (rows, cols), where
    assert _count_runs(w, h, cheap_conversions) == rows * cols, where


def test_artwork_size_538_by_806_is_six_runs(cheap_conversions: list[int]) -> None:
    assert square_grid(538, 806, TILE_PX) == (3, 2)
    assert _count_runs(538, 806, cheap_conversions) == 6


def test_artwork_size_538_by_806_is_six_runs_with_real_conversions() -> None:
    calls = 0

    def run(tile: np.ndarray, bits: np.ndarray) -> np.ndarray:
        nonlocal calls
        calls += 1
        return tile

    mark_artwork(np.zeros((806, 538, 3), dtype=np.uint8), BITS, run, TILE_PX)
    assert calls == 6
