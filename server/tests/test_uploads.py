"""Unit tests for the upload checks in ``app.uploads`` (create-label task 25.4).

Validates: Requirements 3.2, 3.3, 3.4, 3.5, 3.6 (and the 3.8 decode slots).

Upload_Support is still off (endpoint wiring is task 26.1), so these tests call the module
directly. ``decode_upload`` takes the upload bytes and nothing else: it never sees a file name
or a declared content type. The "non-image named .png" and "PNG declared as text/plain" cases
therefore reduce to "the decision depends on the content only" (3.2), checked here by the
signature and by the outcome for each content. The endpoint-level versions, with a real file
name and content type in the multipart form, belong to task 26.2.
"""

import asyncio
import inspect
import struct
import threading
import time
import zlib
from io import BytesIO

import numpy as np
import pytest
from PIL import Image, ImageFile

import app.uploads as uploads
from app.config import MAX_IMAGE_SIDE, MIN_IMAGE_SIDE
from app.layout import ART_H, ART_W
from app.request import FIELD_ARTWORK, ApiError
from app.uploads import UploadDecoder, decode_upload, prepare_upload_sync

RED = (255, 0, 0)
BLUE = (0, 0, 255)
WHITE = (255, 255, 255)


def _png(im: Image.Image, **save) -> bytes:
    out = BytesIO()
    im.save(out, format="PNG", **save)
    return out.getvalue()


def _chunk(cid: bytes, body: bytes) -> bytes:
    return struct.pack(">I", len(body)) + cid + body + struct.pack(">I", zlib.crc32(cid + body))


def _header_only_png(width: int, height: int) -> bytes:
    """A PNG signature, a valid IHDR and an IDAT whose data is not zlib: no pixel can decode."""
    ihdr = struct.pack(">IIBBBBB", width, height, 8, 2, 0, 0, 0)  # 8-bit RGB
    return b"\x89PNG\r\n\x1a\n" + _chunk(b"IHDR", ihdr) + _chunk(b"IDAT", b"not zlib data")


def _expect(data: bytes, status: int) -> ApiError:
    with pytest.raises(ApiError) as info:
        decode_upload(data)
    assert info.value.status == status
    assert info.value.field == FIELD_ARTWORK
    return info.value


# 3.2: content decides, never the name or declared type


def test_decode_takes_only_the_bytes() -> None:
    assert list(inspect.signature(decode_upload).parameters) == ["data"]
    assert list(inspect.signature(prepare_upload_sync).parameters) == ["data"]


def test_non_image_content_gives_415_whatever_the_name() -> None:
    # What an upload named "artwork.png" with text content delivers to the module.
    err = _expect(b"this is a text file, saved as artwork.png\n", 415)
    assert "PNG" in err.message and "JPEG" in err.message  # names the accepted formats (3.3)


def test_png_content_is_accepted_whatever_the_declared_type() -> None:
    # What an upload declared as text/plain with PNG content delivers to the module.
    rgb = decode_upload(_png(Image.new("RGB", (80, 90), RED)))
    assert rgb.mode == "RGB" and rgb.size == (80, 90)


def test_other_image_format_gives_415() -> None:
    out = BytesIO()
    Image.new("RGB", (80, 80), RED).save(out, format="GIF")
    _expect(out.getvalue(), 415)


# 3.4: over Max_Image_Side is 413 before any pixel decode


def test_6001_px_side_gives_413_from_the_header_only() -> None:
    # The IDAT data is not zlib, so load() would fail with 415: a 413 shows it was never called.
    assert MAX_IMAGE_SIDE == 6000
    err = _expect(_header_only_png(MAX_IMAGE_SIDE + 1, 64), 413)
    assert str(MAX_IMAGE_SIDE) in err.message
    _expect(_header_only_png(64, MAX_IMAGE_SIDE + 1), 413)


def test_6001_px_side_gives_413_without_calling_load(monkeypatch: pytest.MonkeyPatch) -> None:
    data = _png(Image.new("RGB", (MAX_IMAGE_SIDE + 1, 64), RED))
    calls: list[int] = []

    def no_load(self):  # noqa: ANN001, ANN202
        calls.append(1)
        raise AssertionError("load() called for an oversized upload")

    monkeypatch.setattr(ImageFile.ImageFile, "load", no_load)
    _expect(data, 413)
    assert calls == []


def test_header_only_png_within_limits_reaches_load_and_gives_415() -> None:
    # Control for the header-only test: inside the limits the bad IDAT is decoded and fails.
    _expect(_header_only_png(64, 64), 415)


# 3.5: under Min_Image_Side is 400


@pytest.mark.parametrize("size", [(MIN_IMAGE_SIDE - 1, 100), (100, MIN_IMAGE_SIDE - 1)])
def test_63_px_side_gives_400(size: tuple[int, int]) -> None:
    assert MIN_IMAGE_SIDE == 64
    err = _expect(_png(Image.new("RGB", size, RED)), 400)
    assert str(MIN_IMAGE_SIDE) in err.message


def test_64_px_sides_are_accepted() -> None:
    assert decode_upload(_png(Image.new("RGB", (64, 64), RED))).size == (64, 64)


# 3.6: 8-bit RGB, EXIF orientation applied, transparency onto white


def test_exif_orientation_6_is_applied() -> None:
    # Stored 100 x 70: left half red, right half blue. Orientation 6 means "rotate 90 degrees
    # clockwise to display", so the upright picture is 70 x 100 with red on top, blue below.
    pixels = np.zeros((70, 100, 3), dtype=np.uint8)
    pixels[:, :50] = RED
    pixels[:, 50:] = BLUE
    exif = Image.Exif()
    exif[0x0112] = 6
    data = _png(Image.fromarray(pixels, mode="RGB"), exif=exif.tobytes())

    rgb = decode_upload(data)
    assert rgb.size == (70, 100)
    assert rgb.getpixel((35, 10)) == RED
    assert rgb.getpixel((35, 90)) == BLUE


def test_transparent_pixel_becomes_white() -> None:
    im = Image.new("RGBA", (64, 64), (*RED, 255))
    im.putpixel((5, 7), (0, 0, 0, 0))  # fully transparent black
    rgb = decode_upload(_png(im))
    assert rgb.mode == "RGB"
    assert rgb.getpixel((5, 7)) == WHITE
    assert rgb.getpixel((0, 0)) == RED


def test_palette_transparency_becomes_white() -> None:
    im = Image.new("P", (64, 64), 1)
    im.putpalette([0, 0, 0, *RED] + [0] * (254 * 3))
    im.putpixel((3, 3), 0)
    rgb = decode_upload(_png(im, transparency=0))
    assert rgb.getpixel((3, 3)) == WHITE
    assert rgb.getpixel((0, 0)) == RED


def test_greyscale_becomes_8_bit_rgb() -> None:
    rgb = decode_upload(_png(Image.new("L", (64, 64), 128)))
    assert rgb.mode == "RGB" and rgb.getpixel((0, 0)) == (128, 128, 128)


def test_prepare_returns_the_artwork_array() -> None:
    pixels = prepare_upload_sync(_png(Image.new("RGB", (300, 200), RED)))
    assert pixels.shape == (ART_H, ART_W, 3) and pixels.dtype == np.uint8
    assert (pixels == RED).all()


# 3.8: UploadDecoder slots


def test_upload_decoder_needs_at_least_one_slot() -> None:
    with pytest.raises(ValueError):
        UploadDecoder(0)
    assert UploadDecoder().slots == 1


def test_upload_decoder_runs_one_decode_at_a_time(monkeypatch: pytest.MonkeyPatch) -> None:
    lock = threading.Lock()
    state = {"running": 0, "peak": 0}

    def slow_prepare(data: bytes) -> np.ndarray:
        with lock:
            state["running"] += 1
            state["peak"] = max(state["peak"], state["running"])
        time.sleep(0.05)
        with lock:
            state["running"] -= 1
        return np.zeros((ART_H, ART_W, 3), dtype=np.uint8)

    monkeypatch.setattr(uploads, "prepare_upload_sync", slow_prepare)

    async def run() -> list[np.ndarray]:
        decoder = UploadDecoder(1)
        return await asyncio.gather(*(decoder.prepare(b"x") for _ in range(4)))

    results = asyncio.run(run())
    assert len(results) == 4
    assert state["peak"] == 1


def test_upload_decoder_passes_errors_through() -> None:
    async def run() -> None:
        await UploadDecoder().prepare(b"not an image")

    with pytest.raises(ApiError) as info:
        asyncio.run(run())
    assert info.value.status == 415
