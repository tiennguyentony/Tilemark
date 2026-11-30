"""Sanity checks for app.layout on the real Whole_Label_Fixture. The seeded property test is task 12.2."""
import json
from pathlib import Path

import numpy as np
import pytest
from PIL import Image

from app.config import DEFAULT_BUNDLE_DIR
from app.contract import load_contract
from app.layout import LayoutError, compose_label, load_layout, load_surround

WHOLE = DEFAULT_BUNDLE_DIR / "embedder_fixtures" / "whole_label"


@pytest.fixture(scope="module")
def layout():
    return load_layout(WHOLE / "label.json", load_contract(DEFAULT_BUNDLE_DIR).px_per_mm)


def test_layout_from_label_json(layout):
    assert (layout.label_w, layout.label_h) == (876, 1144)
    assert layout.origin == (169, 169)
    assert (layout.art_w, layout.art_h) == (538, 806)
    assert [(m.tag_id, m.x, m.y, m.size) for m in layout.markers] == [
        (0, 30, 30, 108), (1, 737, 30, 108), (2, 737, 1006, 108), (3, 30, 1006, 108),
    ]
    assert layout.whole_tiles == ((169, 169), (169, 553))


def test_surround_of_fixture(layout):
    surround = load_surround(WHOLE / "label.png", layout)
    assert surround.shape == (1144, 876, 3) and surround.dtype == np.uint8


def test_compose_overwrites_only_artwork(layout):
    surround = load_surround(WHOLE / "label.png", layout)
    art = np.asarray(Image.open(WHOLE / "artwork.png").convert("RGB"))
    label = compose_label(surround, art, layout)
    assert np.array_equal(label[169:975, 169:707], art)
    outside = np.ones((1144, 876), dtype=bool)
    outside[169:975, 169:707] = False
    assert np.array_equal(label[outside], surround[outside])
    assert label is not surround


def test_surround_rejects_non_white_outside(layout, tmp_path):
    surround = np.array(Image.open(WHOLE / "label.png").convert("RGB"))
    surround[5, 500] = (254, 255, 255)
    path = tmp_path / "label.png"
    Image.fromarray(surround).save(path)
    with pytest.raises(LayoutError, match="not white"):
        load_surround(path, layout)


def test_surround_rejects_grey_marker(layout, tmp_path):
    surround = np.array(Image.open(WHOLE / "label.png").convert("RGB"))
    surround[40, 40] = (128, 128, 128)
    path = tmp_path / "label.png"
    Image.fromarray(surround).save(path)
    with pytest.raises(LayoutError, match="Corner_Marker 0"):
        load_surround(path, layout)


def test_surround_rejects_wrong_size(layout, tmp_path):
    path = tmp_path / "label.png"
    Image.new("RGB", (875, 1144), "white").save(path)
    with pytest.raises(LayoutError, match="875 x 1144"):
        load_surround(path, layout)


def test_layout_rejects_other_label_size(tmp_path):
    info = json.loads((WHOLE / "label.json").read_text(encoding="utf-8"))
    info["label_mm"] = [120.0, 149.0]
    path = tmp_path / "label.json"
    path.write_text(json.dumps(info), encoding="utf-8")
    with pytest.raises(LayoutError, match="differ from the Label_Layout"):
        load_layout(path, 7.68)
