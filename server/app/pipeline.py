"""Cut the artwork into Embedder squares, mark each one, and put the artwork back together.

Pure NumPy: no ONNX Runtime import. The Embedder is passed in as ``run(tile, bits)`` so the
pipeline can be tested without a model (Requirement 6).

Method (design.md, "Server design"): the artwork is cut from the top left into TILE_PX squares;
squares that reach past the right or bottom edge are padded with the border pixel (column
min(x, w - 1), row min(y, h - 1)), like ``mode="replicate"`` in the training reference. Each square
gets its own Embedder run. Output values are rounded as floor(clip(v, 0, 1) * 255 + 0.5).
"""

from __future__ import annotations

from typing import Callable

import numpy as np

Square = tuple[int, int, np.ndarray]  # (row, col, uint8[T, T, 3])
RunFn = Callable[[np.ndarray, np.ndarray], np.ndarray]


def square_grid(w: int, h: int, tile: int) -> tuple[int, int]:
    """(rows, cols) = (ceil(h / tile), ceil(w / tile))."""
    if w < 1 or h < 1 or tile < 1:
        raise ValueError(f"square_grid needs w, h and tile of at least 1, got {w}, {h}, {tile}")
    return -(-h // tile), -(-w // tile)


def _check_art(art: np.ndarray) -> None:
    if art.ndim != 3 or art.shape[2] != 3 or art.dtype != np.uint8:
        raise ValueError(f"artwork must be uint8[H, W, 3], got {art.dtype}{list(art.shape)}")


def cut_squares(art: np.ndarray, tile: int) -> list[Square]:
    """The artwork's squares, row by row; edge squares padded by clamping to the last column and row."""
    _check_art(art)
    h, w = art.shape[:2]
    rows, cols = square_grid(w, h, tile)
    ys = np.minimum(np.arange(rows * tile), h - 1)
    xs = np.minimum(np.arange(cols * tile), w - 1)
    padded = art[ys[:, None], xs[None, :]]
    return [
        (r, c, padded[r * tile : (r + 1) * tile, c * tile : (c + 1) * tile].copy())
        for r in range(rows)
        for c in range(cols)
    ]


def paste_squares(squares: list[Square], w: int, h: int, tile: int) -> np.ndarray:
    """Put each square back at its (row, col) and crop to w x h."""
    rows, cols = square_grid(w, h, tile)
    out = np.zeros((rows * tile, cols * tile, 3), dtype=np.uint8)
    seen = set()
    for r, c, sq in squares:
        if not (0 <= r < rows and 0 <= c < cols):
            raise ValueError(f"square ({r}, {c}) is outside the {rows} x {cols} grid")
        if (r, c) in seen:
            raise ValueError(f"square ({r}, {c}) is given twice")
        if sq.shape != (tile, tile, 3):
            raise ValueError(f"square ({r}, {c}) has shape {sq.shape}, must be ({tile}, {tile}, 3)")
        seen.add((r, c))
        out[r * tile : (r + 1) * tile, c * tile : (c + 1) * tile] = sq
    if len(seen) != rows * cols:
        raise ValueError(f"{len(seen)} squares given, the grid has {rows * cols}")
    return np.ascontiguousarray(out[:h, :w])


def to_input(square: np.ndarray) -> np.ndarray:
    """uint8[T, T, 3] RGB -> float32[1, 3, T, T] with value / 255."""
    x = square.astype(np.float32) / np.float32(255.0)
    return np.ascontiguousarray(x.transpose(2, 0, 1)[None])


def to_u8(marked: np.ndarray) -> np.ndarray:
    """float32[1, 3, T, T] -> uint8[T, T, 3] with floor(clip(v, 0, 1) * 255 + 0.5)."""
    if marked.ndim != 4 or marked.shape[0] != 1 or marked.shape[1] != 3:
        raise ValueError(f"Embedder output must be [1, 3, T, T], got {list(marked.shape)}")
    v = np.clip(marked.astype(np.float32), 0.0, 1.0)
    q = np.floor(v * np.float32(255.0) + np.float32(0.5))
    return np.ascontiguousarray(q[0].transpose(1, 2, 0).astype(np.uint8))


def mark_artwork(art: np.ndarray, bits: np.ndarray, run: RunFn, tile: int) -> np.ndarray:
    """Mark every square of ``art`` with one ``run(to_input(square), bits)`` call and paste them back."""
    _check_art(art)
    h, w = art.shape[:2]
    marked: list[Square] = []
    for r, c, sq in cut_squares(art, tile):
        out = np.asarray(run(to_input(sq), bits))
        if out.shape != (1, 3, tile, tile):
            raise ValueError(f"Embedder output has shape {list(out.shape)}, must be [1, 3, {tile}, {tile}]")
        marked.append((r, c, to_u8(out)))
    return paste_squares(marked, w, h, tile)
