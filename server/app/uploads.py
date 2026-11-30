"""Decode an Uploaded_Artwork and fit it to Artwork_Size (create-label Requirements 3 and 4, D2).

Delivery_Group 5. design.md, "Image checks (Delivery_Group 5)":

1. ``Image.open(BytesIO(data), formats=['PNG', 'JPEG'])`` identifies the format from the content
   only, never from a file name or a declared content type (3.2); anything else is 415 (3.3).
2. ``Image.open`` is lazy and reads only the header, so the width and height are checked against
   ``MAX_IMAGE_SIDE`` (413) and ``MIN_IMAGE_SIDE`` (400) before ``load()`` decodes any pixel (3.4,
   3.5). ``Image.MAX_IMAGE_PIXELS`` is ``MAX_IMAGE_SIDE ** 2`` so that Pillow's own
   decompression-bomb guard agrees with the setting; a header past twice that limit makes
   ``Image.open`` itself raise, which can only happen with a side over ``MAX_IMAGE_SIDE`` (413).
3. ``load()``, ``ImageOps.exif_transpose``, transparency composited onto white with
   ``Image.alpha_composite``, conversion to 8-bit RGB (3.6).
4. The Artwork_Fit: scale by ``max(538 / w, 806 / h)`` with Lanczos, then a centre crop to
   538 x 806; a picture already 538 x 806 is returned unchanged (4.1 to 4.5). Written after
   ``fit_artwork`` in ``training/make_label.py``, not imported from it.

Every Pillow error class raised while decoding (``OSError``, ``ValueError``, ``SyntaxError``,
``EOFError``, ``Image.DecompressionBombError``, ``struct.error``, ...) maps to 415, so malformed
bytes never give a 500 (3.7).

``UploadDecoder.prepare`` runs decode and fit in a worker thread under an
``asyncio.Semaphore(UPLOAD_DECODE_SLOTS)``, so at most one large upload is decoded at a time per
process (3.8, D2). Nothing is written to disk.
"""

from __future__ import annotations

import asyncio
import struct
import warnings
from dataclasses import dataclass
from io import BytesIO

import anyio.to_thread
import numpy as np
from PIL import Image, ImageOps

from app.config import MAX_IMAGE_SIDE, MIN_IMAGE_SIDE, UPLOAD_DECODE_SLOTS
from app.layout import ART_H, ART_W
from app.request import FIELD_ARTWORK, ApiError

ACCEPTED_FORMATS = ("PNG", "JPEG")

# Pillow's decompression-bomb guard agrees with Max_Image_Side (a process-wide Pillow setting).
Image.MAX_IMAGE_PIXELS = MAX_IMAGE_SIDE * MAX_IMAGE_SIDE

# Errors Pillow raises on malformed or unsupported image data.
_PILLOW_ERRORS = (
    OSError,  # includes UnidentifiedImageError
    ValueError,
    SyntaxError,
    EOFError,
    TypeError,
    IndexError,
    KeyError,
    struct.error,
    MemoryError,
    Image.DecompressionBombError,
    Image.DecompressionBombWarning,
)

_ALPHA_MODES = ("RGBA", "LA", "PA", "La", "RGBa")
_WIDE_GREY_MODES = ("I;16", "I;16B", "I;16L", "I;16N", "I")


def not_an_image() -> ApiError:
    return ApiError(415, "the artwork must be a PNG or JPEG image", FIELD_ARTWORK)


def side_too_large(max_side: int = MAX_IMAGE_SIDE) -> ApiError:
    return ApiError(
        413, f"the artwork is larger than {max_side} px on a side", FIELD_ARTWORK
    )


def side_too_small(min_side: int = MIN_IMAGE_SIDE) -> ApiError:
    return ApiError(
        400, f"the artwork must be at least {min_side} px on each side", FIELD_ARTWORK
    )


def check_size(width: int, height: int) -> None:
    """413 for a side over Max_Image_Side, else 400 for a side under Min_Image_Side."""
    if width > MAX_IMAGE_SIDE or height > MAX_IMAGE_SIDE:
        raise side_too_large()
    if width < MIN_IMAGE_SIDE or height < MIN_IMAGE_SIDE:
        raise side_too_small()


def _wide_grey_to_l(im: Image.Image) -> Image.Image:
    """A 16-bit greyscale image as 8-bit ``L`` (Pillow's own conversion clips at 255)."""
    values = np.asarray(im).astype(np.int64)
    out = np.clip(values >> 8, 0, 255).astype(np.uint8)
    key = im.info.get("transparency")
    if isinstance(key, int):
        out[values == key] = 255  # the tRNS grey key is transparent: white
    return Image.fromarray(out, mode="L")


def to_rgb(im: Image.Image) -> Image.Image:
    """``im`` as 8-bit RGB with any transparency composited onto white (3.6)."""
    if im.mode in _WIDE_GREY_MODES:
        im = _wide_grey_to_l(im)
    if im.mode in _ALPHA_MODES or "transparency" in im.info:
        rgba = im.convert("RGBA")
        white = Image.new("RGBA", rgba.size, (255, 255, 255, 255))
        return Image.alpha_composite(white, rgba).convert("RGB")
    if im.mode == "RGB":
        return im
    return im.convert("RGB")


def decode_upload(data: bytes) -> Image.Image:
    """The Uploaded_Artwork ``data`` as an 8-bit RGB image, upright; raises ``ApiError``.

    415 when the content is not PNG or JPEG or does not decode; 413 when a side is over
    Max_Image_Side and 400 when a side is under Min_Image_Side, both before any pixel decode.
    """
    try:
        with warnings.catch_warnings():
            warnings.simplefilter("error", Image.DecompressionBombWarning)
            im = Image.open(BytesIO(data), formats=list(ACCEPTED_FORMATS))
    except Image.DecompressionBombError as err:
        raise side_too_large() from err  # over 2 x Max_Image_Side ** 2 pixels in the header
    except _PILLOW_ERRORS as err:
        raise not_an_image() from err
    with im:
        width, height = im.size
        check_size(width, height)  # header only; no pixel decoded yet (3.4, 3.5)
        try:
            with warnings.catch_warnings():
                warnings.simplefilter("error", Image.DecompressionBombWarning)
                im.load()
                upright = ImageOps.exif_transpose(im)
                rgb = to_rgb(upright)
                rgb.load()
        except _PILLOW_ERRORS as err:
            raise not_an_image() from err
    return rgb


@dataclass(frozen=True)
class FitGeometry:
    """The Artwork_Fit of a ``width`` x ``height`` picture: scaled size and crop origin."""

    scale: float
    scaled_w: int
    scaled_h: int
    left: int
    top: int


def fit_geometry(width: int, height: int) -> FitGeometry:
    """Scale ``max(ART_W / width, ART_H / height)``, then the centred ``ART_W x ART_H`` crop.

    The scaled size is rounded and never below Artwork_Size on either axis, so the crop is
    always inside the scaled picture and its centre is within 0.5 px of the picture's centre.
    """
    if width <= 0 or height <= 0:
        raise ValueError(f"picture size must be positive, got {width} x {height}")
    scale = max(ART_W / width, ART_H / height)
    scaled_w = max(ART_W, round(width * scale))
    scaled_h = max(ART_H, round(height * scale))
    return FitGeometry(
        scale=scale,
        scaled_w=scaled_w,
        scaled_h=scaled_h,
        left=(scaled_w - ART_W) // 2,
        top=(scaled_h - ART_H) // 2,
    )


def fit_artwork(im: Image.Image) -> Image.Image:
    """The Artwork_Fit (4.1 to 4.5): Lanczos scale to cover Artwork_Size, then a centre crop.

    A picture already ``ART_W x ART_H`` is returned unchanged (the same object).

    The crop is done by Pillow's ``resize(box=...)``: only the source region that maps onto the
    crop of the scaled picture is resampled (Lanczos still reads its neighbours). The result is
    the scale-then-crop of ``fit_geometry`` without building the whole scaled picture, which for
    a 6000 x 64 upload would be 75562 x 806 pixels (design: resize intermediates under 20 MB).
    """
    if im.size == (ART_W, ART_H):
        return im
    width, height = im.size
    g = fit_geometry(width, height)
    box = (
        g.left / g.scale,
        g.top / g.scale,
        min(float(width), (g.left + ART_W) / g.scale),
        min(float(height), (g.top + ART_H) / g.scale),
    )
    return im.resize((ART_W, ART_H), Image.Resampling.LANCZOS, box=box)


def prepare_upload_sync(data: bytes) -> np.ndarray:
    """Decode, convert and fit ``data``: the Artwork as ``uint8[ART_H, ART_W, 3]``."""
    rgb = decode_upload(data)
    try:
        art = fit_artwork(rgb)
        pixels = np.asarray(art, dtype=np.uint8).copy()
    except _PILLOW_ERRORS as err:
        raise not_an_image() from err
    if pixels.shape != (ART_H, ART_W, 3):
        raise not_an_image()
    return pixels


class UploadDecoder:
    """Decode and fit uploads in a worker thread, at most ``slots`` at a time (3.8, D2).

    The app creates one per process at start-up, so its semaphore is the one of the process.
    """

    def __init__(self, slots: int = UPLOAD_DECODE_SLOTS) -> None:
        if slots < 1:
            raise ValueError(f"slots must be at least 1, got {slots}")
        self.slots = slots
        self._slots = asyncio.Semaphore(slots)

    async def prepare(self, data: bytes) -> np.ndarray:
        """The Artwork of the Uploaded_Artwork ``data``; raises ``ApiError`` (400, 413, 415)."""
        async with self._slots:
            return await anyio.to_thread.run_sync(prepare_upload_sync, data)
