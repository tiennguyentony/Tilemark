"""Sample listing (create-label Requirements 4.7, 5.2, 5.3, 5.6, 5.7; Decision 7)."""
import logging
import shutil
from pathlib import Path

import numpy as np
import pytest
from PIL import Image

from app.config import DEFAULT_SAMPLES_DIR
from app.layout import ART_H, ART_W
from app.samples import SampleError, load_samples

LOGGER = "tilemark.samples"
SHIPPED_IDS = ["sample-1", "sample_01", "sample_02", "sample_03", "sample_04", "sample_05"]


def write_png(path: Path, w: int = ART_W, h: int = ART_H, mode: str = "RGB", fmt: str = "PNG") -> None:
    rng = np.random.default_rng(7)
    channels = {"RGB": 3, "RGBA": 4}.get(mode)
    shape = (h, w, channels) if channels else (h, w)
    Image.fromarray(rng.integers(0, 256, shape, dtype=np.uint8), mode).save(path, format=fmt)


def left_out_lines(caplog: pytest.LogCaptureFixture, name: str) -> list[str]:
    return [r.getMessage() for r in caplog.records if r.name == LOGGER and name in r.getMessage()
            and "left out" in r.getMessage()]


@pytest.fixture
def folder(tmp_path: Path) -> Path:
    """A temp copy of the shipped Sample_Folder."""
    dst = tmp_path / "samples"
    shutil.copytree(DEFAULT_SAMPLES_DIR, dst)
    return dst


def test_shipped_list_is_exactly_the_six_samples():
    samples = load_samples(DEFAULT_SAMPLES_DIR)
    assert list(samples) == SHIPPED_IDS
    for pixels in samples.values():
        assert pixels.shape == (ART_H, ART_W, 3)
        assert pixels.dtype == np.uint8
        assert not pixels.flags.writeable


def test_manifest_is_not_a_sample(caplog):
    assert (DEFAULT_SAMPLES_DIR / "manifest.json").is_file()
    with caplog.at_level(logging.INFO, logger=LOGGER):
        samples = load_samples(DEFAULT_SAMPLES_DIR)
    assert "manifest" not in samples
    assert left_out_lines(caplog, "manifest") == []


def test_samples_are_the_file_pixels_unchanged():
    samples = load_samples(DEFAULT_SAMPLES_DIR)
    with Image.open(DEFAULT_SAMPLES_DIR / "sample_03.png") as im:
        assert np.array_equal(samples["sample_03"], np.asarray(im))


def test_extra_png_of_artwork_size_adds_its_sample_id(folder):
    write_png(folder / "extra_7.png")
    assert list(load_samples(folder)) == sorted(SHIPPED_IDS + ["extra_7"])


def test_png_of_another_size_is_left_out_and_logged(folder, caplog):
    write_png(folder / "small.png", w=ART_W - 1, h=ART_H)
    with caplog.at_level(logging.WARNING, logger=LOGGER):
        samples = load_samples(folder)
    assert list(samples) == SHIPPED_IDS
    lines = left_out_lines(caplog, "small.png")
    assert len(lines) == 1 and f"{ART_W - 1} x {ART_H}" in lines[0]


@pytest.mark.parametrize("name", ["Upper.png", "with space.png", "x" * 65 + ".png", "dot.name.png", "caps.PNG"])
def test_bad_name_is_left_out_and_logged(folder, caplog, name):
    write_png(folder / name)
    with caplog.at_level(logging.WARNING, logger=LOGGER):
        samples = load_samples(folder)
    assert list(samples) == SHIPPED_IDS
    assert len(left_out_lines(caplog, name)) == 1


@pytest.mark.parametrize("mode", ["RGBA", "L"])
def test_non_rgb_png_is_left_out_and_logged(folder, caplog, mode):
    write_png(folder / "odd_mode.png", mode=mode)
    with caplog.at_level(logging.WARNING, logger=LOGGER):
        samples = load_samples(folder)
    assert list(samples) == SHIPPED_IDS
    lines = left_out_lines(caplog, "odd_mode.png")
    assert len(lines) == 1 and f"mode {mode}" in lines[0]


def test_unreadable_png_is_left_out_and_logged(folder, caplog):
    (folder / "broken.png").write_bytes(b"\x89PNG\r\n\x1a\nnot really a png")
    with caplog.at_level(logging.WARNING, logger=LOGGER):
        samples = load_samples(folder)
    assert list(samples) == SHIPPED_IDS
    assert len(left_out_lines(caplog, "broken.png")) == 1


def test_jpeg_named_png_is_left_out_and_logged(folder, caplog):
    write_png(folder / "photo.png", fmt="JPEG")
    with caplog.at_level(logging.WARNING, logger=LOGGER):
        samples = load_samples(folder)
    assert list(samples) == SHIPPED_IDS
    lines = left_out_lines(caplog, "photo.png")
    assert len(lines) == 1 and "JPEG" in lines[0]


def test_folders_and_other_files_are_ignored_silently(folder, caplog):
    (folder / "sub.png").mkdir()
    (folder / "notes.txt").write_text("x")
    with caplog.at_level(logging.WARNING, logger=LOGGER):
        samples = load_samples(folder)
    assert list(samples) == SHIPPED_IDS
    assert [r for r in caplog.records if r.name == LOGGER and r.levelno >= logging.WARNING] == []


def test_missing_folder_raises(tmp_path):
    with pytest.raises(SampleError, match="cannot list"):
        load_samples(tmp_path / "absent")
