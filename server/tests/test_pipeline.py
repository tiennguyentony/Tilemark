"""Sanity checks for app.pipeline. The seeded property tests are in test_prop_*.py (tasks 11.2 to 11.5)."""

import ast
from pathlib import Path

import numpy as np
import pytest

from app import pipeline
from app.pipeline import cut_squares, mark_artwork, paste_squares, square_grid, to_input, to_u8

T = 384


def test_square_grid_artwork_size():
    assert square_grid(538, 806, T) == (3, 2)
    assert square_grid(384, 384, T) == (1, 1)
    assert square_grid(385, 1, T) == (1, 2)


def test_edge_padding_small():
    art = np.arange(2 * 3 * 3, dtype=np.uint8).reshape(2, 3, 3)
    [(r, c, sq)] = cut_squares(art, 4)
    assert (r, c) == (0, 0)
    assert np.array_equal(sq[:2, :3], art)
    assert np.array_equal(sq[1, 3], art[1, 2])
    assert np.array_equal(sq[3, 3], art[1, 2])
    assert np.array_equal(sq[3, 0], art[1, 0])


def test_cut_paste_round_trip():
    art = np.random.default_rng(1).integers(0, 256, (806, 538, 3), dtype=np.uint8)
    assert np.array_equal(paste_squares(cut_squares(art, T), 538, 806, T), art)


def test_to_input_and_to_u8():
    sq = np.random.default_rng(2).integers(0, 256, (T, T, 3), dtype=np.uint8)
    x = to_input(sq)
    assert x.dtype == np.float32 and x.shape == (1, 3, T, T)
    assert x[0, 2, 5, 7] == np.float32(sq[5, 7, 2]) / np.float32(255)
    assert np.array_equal(to_u8(x), sq)
    # clip, and round half up (np.round would give 2 for 2.5)
    v = np.array([-1.0, 2.0, 2.5 / 255, 0.4 / 255], dtype=np.float32).reshape(1, 1, 1, 4)
    out = to_u8(np.repeat(v, 3, axis=1))
    assert out[0, :, 0].tolist() == [0, 255, 3, 0]


def test_mark_artwork_one_run_per_square_each_on_its_own_square():
    art = np.random.default_rng(3).integers(0, 256, (806, 538, 3), dtype=np.uint8)
    bits = np.zeros((1, 64), dtype=np.float32)
    inputs = []

    def run(tile, b):
        assert b is bits
        inputs.append(tile.copy())
        return 1.0 - tile  # invert: a per-square result that depends on the square

    out = mark_artwork(art, bits, run, T)
    assert len(inputs) == 6
    expected = [to_input(sq) for _, _, sq in cut_squares(art, T)]
    for got, want in zip(inputs, expected):
        assert np.array_equal(got, want)
    assert np.array_equal(out, 255 - art)


def test_mark_artwork_rejects_wrong_output_shape():
    art = np.zeros((10, 10, 3), dtype=np.uint8)
    with pytest.raises(ValueError, match="Embedder output"):
        mark_artwork(art, np.zeros((1, 64), np.float32), lambda t, b: t[:, :, :5], T)


def test_pipeline_imports_no_onnxruntime():
    tree = ast.parse(Path(pipeline.__file__).read_text(encoding="utf-8"))
    names = {a.name.split(".")[0] for n in ast.walk(tree) if isinstance(n, ast.Import) for a in n.names}
    names |= {(n.module or "").split(".")[0] for n in ast.walk(tree) if isinstance(n, ast.ImportFrom)}
    assert names <= {"__future__", "typing", "numpy"}
