"""Geometry of a printed label, all in mm: the artwork, four AprilTag corner markers, and the 50 mm tiles."""
from __future__ import annotations

from dataclasses import dataclass

PX_PER_MM = 384 / 50


@dataclass(frozen=True)
class Layout:
    artwork_mm: tuple[float, float]
    tag_mm: float = 14.0
    gap_mm: float = 4.0
    tile_mm: float = 50.0

    def __post_init__(self):
        w, h = self.artwork_mm
        if w < self.tile_mm or h < self.tile_mm:
            raise ValueError(
                f"the artwork {w} x {h} mm must hold at least one whole {self.tile_mm:g} mm tile")

    @property
    def margin_mm(self) -> float:
        """The tag's outer quiet zone: tag + gap + 4 mm."""
        return self.tag_mm + self.gap_mm + 4.0

    @property
    def label_mm(self) -> tuple[float, float]:
        w, h = self.artwork_mm
        return (w + 2 * self.margin_mm, h + 2 * self.margin_mm)

    @property
    def artwork_origin_mm(self) -> tuple[float, float]:
        return (self.margin_mm, self.margin_mm)

    @property
    def tag_centres_mm(self) -> dict[int, tuple[float, float]]:
        """Tag ids 0 to 3 clockwise from the top left; each tag's black square spans centre +- tag/2."""
        w, h = self.artwork_mm
        near = self.margin_mm - self.gap_mm - self.tag_mm / 2
        far_x = self.margin_mm + w + self.gap_mm + self.tag_mm / 2
        far_y = self.margin_mm + h + self.gap_mm + self.tag_mm / 2
        return {0: (near, near), 1: (far_x, near), 2: (far_x, far_y), 3: (near, far_y)}

    @property
    def whole_tiles(self) -> list[tuple[int, int, float, float]]:
        """(row, col, x, y) of every whole tile, counted from the artwork's top left; x, y on the label in mm."""
        w, h = self.artwork_mm
        ox, oy = self.artwork_origin_mm
        return [
            (r, c, ox + c * self.tile_mm, oy + r * self.tile_mm)
            for r in range(int(h // self.tile_mm))
            for c in range(int(w // self.tile_mm))
        ]

    def to_json(self) -> dict:
        return {
            "artwork_mm": list(self.artwork_mm),
            "tag_mm": self.tag_mm,
            "gap_mm": self.gap_mm,
            "tile_mm": self.tile_mm,
            "margin_mm": self.margin_mm,
            "label_mm": list(self.label_mm),
            "artwork_origin_mm": list(self.artwork_origin_mm),
            "tag_centres_mm": {str(k): list(v) for k, v in self.tag_centres_mm.items()},
            "whole_tiles": [list(t) for t in self.whole_tiles],
        }
