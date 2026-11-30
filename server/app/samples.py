"""Load the Samples from the Sample_Folder at start-up (create-label Requirements 4.6, 4.7, 5; D11).

A Sample is a PNG file of exactly Artwork_Size (538 x 806) whose file name without ``.png`` matches
``SAMPLE_ID_RE``. Its Sample_ID is that file name without the extension. Every other file is left
out: non-PNG files (``manifest.json`` included) and folders silently, and PNG-named files with a
bad name, another size, a non-RGB mode or unreadable bytes with one log line naming the file.

Samples are used as they are. They never pass through the Artwork_Fit and are never converted:
a PNG that is not 8-bit RGB (for example RGBA or palette) is logged and left out, because a
conversion would change the pixels the web's Sample_Preview shows.

The result is a dict ``Sample_ID -> uint8[806, 538, 3]`` (read-only arrays), sorted by Sample_ID.
Requests look Samples up only in this dict, never in the file system.
"""

from __future__ import annotations

import logging
import re
from pathlib import Path

import numpy as np
from PIL import Image

from app.config import SAMPLE_ID_RE
from app.layout import ART_H, ART_W

log = logging.getLogger("tilemark.samples")

_SAMPLE_ID = re.compile(SAMPLE_ID_RE)
PNG_SUFFIX = ".png"


class SampleError(RuntimeError):
    """The Sample_Folder cannot be listed."""


def _load_one(path: Path) -> np.ndarray | None:
    """The Sample's pixels, or None (with a log line) when the file is not a usable Sample."""
    try:
        with Image.open(path) as im:
            fmt, mode, size = im.format, im.mode, im.size
            if fmt != "PNG":
                log.warning("Sample %s left out: not a PNG file (format %s)", path.name, fmt)
                return None
            if size != (ART_W, ART_H):
                log.warning(
                    "Sample %s left out: size %d x %d, Artwork_Size is %d x %d",
                    path.name, size[0], size[1], ART_W, ART_H,
                )
                return None
            if mode != "RGB":
                log.warning(
                    "Sample %s left out: mode %s (size %d x %d), a Sample must be RGB",
                    path.name, mode, size[0], size[1],
                )
                return None
            pixels = np.asarray(im, dtype=np.uint8).copy()
    except (OSError, ValueError, SyntaxError, EOFError, Image.DecompressionBombError) as err:
        log.warning("Sample %s left out: cannot read the image: %s", path.name, err)
        return None
    if pixels.shape != (ART_H, ART_W, 3):
        log.warning("Sample %s left out: pixel array shape %s", path.name, list(pixels.shape))
        return None
    pixels.setflags(write=False)
    return pixels


def load_samples(samples_dir: Path) -> dict[str, np.ndarray]:
    """List and load the Samples of ``samples_dir``; raises SampleError if it cannot be listed."""
    samples_dir = Path(samples_dir)
    try:
        entries = sorted(samples_dir.iterdir(), key=lambda p: p.name)
    except OSError as err:
        raise SampleError(f"cannot list the Sample_Folder {samples_dir}: {err}") from err

    samples: dict[str, np.ndarray] = {}
    for path in entries:
        if path.suffix.lower() != PNG_SUFFIX or not path.is_file():
            continue  # not a PNG file: manifest.json, folders and the like are not Samples (5.6)
        sample_id = path.name[: -len(PNG_SUFFIX)]
        if path.suffix != PNG_SUFFIX or not _SAMPLE_ID.fullmatch(sample_id):
            log.warning(
                "Sample %s left out: the name must be <Sample_ID>.png with Sample_ID matching %s",
                path.name, SAMPLE_ID_RE,
            )
            continue
        pixels = _load_one(path)
        if pixels is not None:
            samples[sample_id] = pixels
    log.info("Samples: %s", ", ".join(samples) or "(none)")
    return samples
