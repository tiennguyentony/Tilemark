"""Label_Layout, label surround and label composition (create-label design D3, Requirement 7).

The Label_Layout comes from the Whole_Label_Fixture's ``label.json``; sizes are derived the way
``make_label.py`` derives them, ``round(mm * PX_PER_MM)``. The surround is that fixture's
``label.png``: every Marked_Label is a copy of it with only the artwork rectangle overwritten, so
the pixels outside the artwork equal the fixture's by construction (7.4, 7.6). No OpenCV.
"""
from __future__ import annotations

import json
from dataclasses import dataclass
from pathlib import Path

import numpy as np
from PIL import Image

# Fixed Label_Layout of bundle 20261129-0c5d0ac (Requirement 7.1, 7.2). load_layout checks the
# sizes it derives from label.json against these, so a different label.json stops the server.
LABEL_W, LABEL_H = 876, 1144
ART_ORIGIN = (169, 169)
ART_W, ART_H = 538, 806
MARKER_COUNT = 4
WHITE = 255


class LayoutError(ValueError):
    """label.json or label.png does not match the Label_Layout."""


@dataclass(frozen=True)
class MarkerBox:
    """Corner_Marker ``tag_id``: top-left pixel (x, y) and side ``size`` in label pixels."""

    tag_id: int
    x: int
    y: int
    size: int


@dataclass(frozen=True)
class LabelLayout:
    label_w: int
    label_h: int
    origin: tuple[int, int]  # top-left pixel of the artwork rectangle (x, y)
    art_w: int
    art_h: int
    markers: tuple[MarkerBox, ...]
    whole_tiles: tuple[tuple[int, int], ...]  # label-pixel origins (x, y), row by row


def _px(mm: float, px_per_mm: float) -> int:
    # Python's round, as make_label.py uses, so the result matches the fixture exactly.
    return round(mm * px_per_mm)


def _field(info: dict, name: str, path: Path):
    if name not in info:
        raise LayoutError(f"{path}: missing field {name!r}")
    return info[name]


def _pair(value, name: str, path: Path) -> tuple[float, float]:
    if (
        not isinstance(value, (list, tuple))
        or len(value) < 2
        or not all(isinstance(v, (int, float)) and not isinstance(v, bool) for v in value[:2])
    ):
        raise LayoutError(f"{path}: {name} must hold two numbers, got {value!r}")
    return float(value[0]), float(value[1])


def load_layout(label_json: Path, px_per_mm: float) -> LabelLayout:
    """Derive the Label_Layout in label pixels from ``label.json`` and PX_PER_MM."""
    label_json = Path(label_json)
    try:
        info = json.loads(label_json.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as err:
        raise LayoutError(f"{label_json}: cannot read label.json: {err}") from err
    if not isinstance(info, dict):
        raise LayoutError(f"{label_json}: label.json must be an object")

    lw, lh = _pair(_field(info, "label_mm", label_json), "label_mm", label_json)
    aw, ah = _pair(_field(info, "artwork_mm", label_json), "artwork_mm", label_json)
    ox, oy = _pair(_field(info, "artwork_origin_mm", label_json), "artwork_origin_mm", label_json)
    tag_px = _field(info, "tag_drawn_px", label_json)
    if not isinstance(tag_px, int) or isinstance(tag_px, bool) or tag_px < 2 or tag_px % 2:
        raise LayoutError(f"{label_json}: tag_drawn_px must be an even integer, got {tag_px!r}")
    half = tag_px // 2

    centres = _field(info, "tag_centres_mm", label_json)
    if not isinstance(centres, dict) or sorted(centres) != [str(k) for k in range(MARKER_COUNT)]:
        raise LayoutError(f"{label_json}: tag_centres_mm must have keys 0 to {MARKER_COUNT - 1}")
    markers = []
    for k in range(MARKER_COUNT):
        cx, cy = _pair(centres[str(k)], f"tag_centres_mm[{k}]", label_json)
        markers.append(
            MarkerBox(k, _px(cx, px_per_mm) - half, _px(cy, px_per_mm) - half, tag_px)
        )

    tiles = _field(info, "whole_tiles", label_json)
    if not isinstance(tiles, list) or not tiles:
        raise LayoutError(f"{label_json}: whole_tiles must be a non-empty list")
    whole_tiles = []
    for i, entry in enumerate(tiles):
        if not isinstance(entry, (list, tuple)) or len(entry) != 4:
            raise LayoutError(f"{label_json}: whole_tiles[{i}] must be [row, col, x_mm, y_mm]")
        x, y = _pair(entry[2:], f"whole_tiles[{i}]", label_json)
        whole_tiles.append((_px(x, px_per_mm), _px(y, px_per_mm)))

    layout = LabelLayout(
        label_w=_px(lw, px_per_mm),
        label_h=_px(lh, px_per_mm),
        origin=(_px(ox, px_per_mm), _px(oy, px_per_mm)),
        art_w=_px(aw, px_per_mm),
        art_h=_px(ah, px_per_mm),
        markers=tuple(markers),
        whole_tiles=tuple(whole_tiles),
    )
    expected = ((LABEL_W, LABEL_H), ART_ORIGIN, (ART_W, ART_H))
    derived = ((layout.label_w, layout.label_h), layout.origin, (layout.art_w, layout.art_h))
    if derived != expected:
        raise LayoutError(
            f"{label_json}: derived label size, artwork origin and artwork size {derived} "
            f"differ from the Label_Layout {expected}"
        )
    for m in layout.markers:
        if m.x < 0 or m.y < 0 or m.x + m.size > layout.label_w or m.y + m.size > layout.label_h:
            raise LayoutError(f"{label_json}: Corner_Marker {m.tag_id} at ({m.x}, {m.y}) leaves the label")
    return layout


def _outside_mask(layout: LabelLayout) -> np.ndarray:
    """True for label pixels outside the artwork rectangle and outside the marker squares."""
    mask = np.ones((layout.label_h, layout.label_w), dtype=bool)
    ox, oy = layout.origin
    mask[oy : oy + layout.art_h, ox : ox + layout.art_w] = False
    for m in layout.markers:
        mask[m.y : m.y + m.size, m.x : m.x + m.size] = False
    return mask


def load_surround(label_png: Path, layout: LabelLayout) -> np.ndarray:
    """Load the Whole_Label_Fixture's ``label.png`` as uint8[H, W, 3] and check it (7.3, 7.5).

    Raises LayoutError unless the image is RGB of the label size, every pixel outside the artwork
    rectangle and the marker squares is (255, 255, 255), and each marker square holds only the
    values 0 and 255.
    """
    label_png = Path(label_png)
    try:
        with Image.open(label_png) as im:
            mode, size = im.mode, im.size
            if mode != "RGB":
                raise LayoutError(f"{label_png}: label.png must be RGB, got mode {mode}")
            surround = np.asarray(im, dtype=np.uint8).copy()
    except OSError as err:
        raise LayoutError(f"{label_png}: cannot read label.png: {err}") from err
    if size != (layout.label_w, layout.label_h):
        raise LayoutError(
            f"{label_png}: label.png is {size[0]} x {size[1]}, "
            f"the Label_Layout needs {layout.label_w} x {layout.label_h}"
        )

    outside = surround[_outside_mask(layout)]
    not_white = int(np.count_nonzero(np.any(outside != WHITE, axis=1)))
    if not_white:
        raise LayoutError(
            f"{label_png}: {not_white} pixels outside the artwork and the Corner_Markers are not white"
        )
    for m in layout.markers:
        square = surround[m.y : m.y + m.size, m.x : m.x + m.size]
        bad = np.unique(square[(square != 0) & (square != WHITE)])
        if bad.size:
            raise LayoutError(
                f"{label_png}: Corner_Marker {m.tag_id} at ({m.x}, {m.y}) holds values other than "
                f"0 and 255: {bad[:8].tolist()}"
            )
    surround.setflags(write=False)
    return surround


def compose_label(surround: np.ndarray, marked_art: np.ndarray, layout: LabelLayout) -> np.ndarray:
    """A copy of ``surround`` with the artwork rectangle overwritten by ``marked_art``."""
    if surround.shape != (layout.label_h, layout.label_w, 3) or surround.dtype != np.uint8:
        raise LayoutError(
            f"surround must be uint8[{layout.label_h}, {layout.label_w}, 3], "
            f"got {surround.dtype}{list(surround.shape)}"
        )
    if marked_art.shape != (layout.art_h, layout.art_w, 3) or marked_art.dtype != np.uint8:
        raise LayoutError(
            f"marked artwork must be uint8[{layout.art_h}, {layout.art_w}, 3], "
            f"got {marked_art.dtype}{list(marked_art.shape)}"
        )
    label = surround.copy()
    ox, oy = layout.origin
    label[oy : oy + layout.art_h, ox : ox + layout.art_w] = marked_art
    return label
