"""Property 8: upload decoding never raises (design.md; Validates: Requirements 3.7).

Feature: create-label, Property 8: upload decoding never raises (Delivery_Group 5)

For all byte strings up to Max_Upload_Bytes submitted as an Uploaded_Artwork, the decode path
returns either a decoded RGB image or a classified error (400, 413 or 415) and never raises an
unhandled exception. Seeded NumPy RNG with plain parametrised pytest (D9), no Hypothesis.

Each case encodes a small random PNG or JPEG (random mode, size in [32, 200] so some sides are
under Min_Image_Side, sometimes an EXIF orientation), then applies one mutation: none, truncation,
random byte flips, a random run overwritten, random bytes inserted, the magic number followed by
random bytes, or pure random bytes. Both ``decode_upload`` and ``prepare_upload_sync`` must give
an RGB result (an ``ART_H x ART_W x 3`` uint8 array for the latter) or an ``ApiError`` with status
400, 413 or 415 and field ``artwork``. Any other exception fails the test.
"""

from io import BytesIO

import numpy as np
import pytest
from PIL import Image

from app.config import MAX_IMAGE_SIDE, MAX_UPLOAD_BYTES, MIN_IMAGE_SIDE
from app.layout import ART_H, ART_W
from app.request import FIELD_ARTWORK, ApiError
from app.uploads import decode_upload, prepare_upload_sync

SEED = 20261130
N_CASES = 160
MIN_SIDE, MAX_SIDE = 32, 200
CLASSIFIED = {400, 413, 415}

PNG_MODES = ("RGB", "RGBA", "L", "LA", "P", "P-trns", "1", "I;16")
JPEG_MODES = ("RGB", "L", "CMYK")
MUTATIONS = ("none", "truncate", "flip", "overwrite", "insert", "magic-random", "random")
MAGIC = {"PNG": b"\x89PNG\r\n\x1a\n", "JPEG": b"\xff\xd8\xff"}


def _encode(rng: np.random.Generator, fmt: str) -> bytes:
    w, h = (int(v) for v in rng.integers(MIN_SIDE, MAX_SIDE + 1, size=2))
    modes = PNG_MODES if fmt == "PNG" else JPEG_MODES
    mode = modes[int(rng.integers(len(modes)))]
    pixels = rng.integers(0, 256, size=(h, w, 4), dtype=np.uint8)
    im = Image.fromarray(pixels, mode="RGBA")
    save: dict = {}
    if mode == "P-trns":
        im = im.convert("RGB").convert("P")
        save["transparency"] = int(rng.integers(256))
    elif mode == "I;16":
        grey = rng.integers(0, 65536, size=(h, w), dtype=np.uint16)
        im = Image.fromarray(grey)  # uint16 2-D gives mode I;16
        assert im.mode == "I;16"
    else:
        im = im.convert(mode)
    if fmt == "JPEG" and rng.random() < 0.5:
        exif = Image.Exif()
        exif[0x0112] = int(rng.integers(1, 9))  # Orientation
        save["exif"] = exif.tobytes()
    out = BytesIO()
    im.save(out, format=fmt, **save)
    return out.getvalue()


def _mutate(rng: np.random.Generator, data: bytes, fmt: str, kind: str) -> bytes:
    buf = bytearray(data)
    n = len(buf)
    if kind == "truncate":
        return bytes(buf[: int(rng.integers(0, n))])
    if kind == "flip":
        for i in rng.integers(0, n, size=int(rng.integers(1, 17))).tolist():
            buf[i] ^= 1 << int(rng.integers(8))
        return bytes(buf)
    if kind == "overwrite":
        start = int(rng.integers(0, n))
        run = int(rng.integers(1, 65))
        chunk = rng.integers(0, 256, size=run, dtype=np.uint8).tobytes()
        buf[start : start + run] = chunk[: max(0, n - start)]
        return bytes(buf)
    if kind == "insert":
        at = int(rng.integers(0, n + 1))
        chunk = rng.integers(0, 256, size=int(rng.integers(1, 65)), dtype=np.uint8).tobytes()
        return bytes(buf[:at]) + chunk + bytes(buf[at:])
    if kind == "magic-random":
        size = int(rng.integers(0, 4097))
        return MAGIC[fmt] + rng.integers(0, 256, size=size, dtype=np.uint8).tobytes()
    if kind == "random":
        size = int(rng.integers(0, 4097))
        return rng.integers(0, 256, size=size, dtype=np.uint8).tobytes()
    return bytes(buf)


def _case(index: int) -> tuple[str, str, bytes]:
    rng = np.random.default_rng([SEED, index])
    fmt = ("PNG", "JPEG")[index % 2]
    kind = MUTATIONS[(index // 2) % len(MUTATIONS)]
    data = _mutate(rng, _encode(rng, fmt), fmt, kind)
    assert len(data) <= MAX_UPLOAD_BYTES
    return fmt, kind, data


def _check_error(err: ApiError, where: str) -> None:
    assert err.status in CLASSIFIED, f"status {err.status}; {where}"
    assert err.field == FIELD_ARTWORK, f"field {err.field!r}; {where}"


@pytest.mark.parametrize("index", range(N_CASES), ids=lambda i: f"seed{SEED}-case{i}")
def test_upload_decoding_never_raises(index: int) -> None:
    fmt, kind, data = _case(index)
    where = f"seed {SEED}, case {index}, {fmt}, mutation {kind}, {len(data)} bytes"

    try:
        rgb = decode_upload(data)
    except ApiError as err:
        _check_error(err, where)
    else:
        assert rgb.mode == "RGB", f"mode {rgb.mode}; {where}"
        w, h = rgb.size
        assert MIN_IMAGE_SIDE <= min(w, h) and max(w, h) <= MAX_IMAGE_SIDE, where

    try:
        pixels = prepare_upload_sync(data)
    except ApiError as err:
        _check_error(err, where)
    else:
        assert pixels.shape == (ART_H, ART_W, 3) and pixels.dtype == np.uint8, where
