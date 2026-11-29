"""Write a Marked_Label as a PNG (Requirement 7.7).

8-bit RGB (colour type 2), a pHYs chunk at PRINT_DPI (Pillow writes int(dpi / 0.0254 + 0.5)
pixels per metre, 7680 for 195.072 dpi) and a ``tEXt`` chunk ``tilemark-bundle-id``.
"""

from __future__ import annotations

import io

import numpy as np
from PIL import Image
from PIL.PngImagePlugin import PngInfo

BUNDLE_ID_KEY = "tilemark-bundle-id"


def encode_label_png(label: np.ndarray, bundle_id: str, print_dpi: float) -> bytes:
    """PNG bytes of ``label`` (uint8[H, W, 3]) with pHYs at ``print_dpi`` and the Bundle_ID text chunk."""
    if label.ndim != 3 or label.shape[2] != 3 or label.dtype != np.uint8:
        raise ValueError(f"label must be uint8[H, W, 3], got {label.dtype}{list(label.shape)}")
    if not bundle_id or not bundle_id.isascii():
        raise ValueError(f"bundle_id must be a non-empty ASCII string, got {bundle_id!r}")
    if not print_dpi > 0:
        raise ValueError(f"print_dpi must be positive, got {print_dpi}")
    info = PngInfo()
    info.add_text(BUNDLE_ID_KEY, bundle_id)  # ASCII value -> tEXt chunk
    buf = io.BytesIO()
    Image.fromarray(np.ascontiguousarray(label)).save(
        buf, "PNG", dpi=(print_dpi, print_dpi), pnginfo=info
    )
    return buf.getvalue()
