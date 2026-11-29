"""PNG chunks of a Marked_Label (Requirement 7.7), parsed directly with struct."""
import io
import struct
import zlib

import numpy as np
import pytest
from PIL import Image

from app.config import DEFAULT_BUNDLE_DIR
from app.contract import load_contract
from app.png import BUNDLE_ID_KEY, encode_label_png

PNG_SIGNATURE = b"\x89PNG\r\n\x1a\n"


def chunks(data: bytes) -> list[tuple[bytes, bytes]]:
    """(type, body) of every chunk; checks the signature and each CRC."""
    assert data[:8] == PNG_SIGNATURE
    out, pos = [], 8
    while pos < len(data):
        (length,) = struct.unpack(">I", data[pos:pos + 4])
        ctype = data[pos + 4:pos + 8]
        body = data[pos + 8:pos + 8 + length]
        (crc,) = struct.unpack(">I", data[pos + 8 + length:pos + 12 + length])
        assert crc == zlib.crc32(ctype + body), ctype
        out.append((ctype, body))
        pos += 12 + length
    assert out[-1][0] == b"IEND"
    return out


@pytest.fixture(scope="module")
def contract():
    return load_contract(DEFAULT_BUNDLE_DIR)


@pytest.fixture(scope="module")
def label():
    rng = np.random.default_rng(1207)
    return rng.integers(0, 256, size=(1144, 876, 3), dtype=np.uint8)


@pytest.fixture(scope="module")
def png(label, contract):
    return encode_label_png(label, contract.bundle_id, contract.print_dpi)


def test_ihdr_is_8_bit_rgb(png):
    ctype, body = chunks(png)[0]
    assert ctype == b"IHDR"
    width, height, depth, colour, _comp, _filt, _interlace = struct.unpack(">IIBBBBB", body)
    assert (width, height) == (876, 1144)
    assert depth == 8
    assert colour == 2


def test_phys_is_7680_per_metre(png, contract):
    assert contract.print_dpi == pytest.approx(195.072)
    phys = [body for ctype, body in chunks(png) if ctype == b"pHYs"]
    assert len(phys) == 1
    assert struct.unpack(">IIB", phys[0]) == (7680, 7680, 1)


def test_text_holds_bundle_id(png, contract):
    texts = [body for ctype, body in chunks(png) if ctype == b"tEXt"]
    assert texts == [BUNDLE_ID_KEY.encode("latin-1") + b"\x00" + contract.bundle_id.encode("ascii")]


def test_pixels_round_trip(png, label):
    with Image.open(io.BytesIO(png)) as img:
        assert img.mode == "RGB"
        assert np.array_equal(np.asarray(img), label)


@pytest.mark.parametrize(
    "array",
    [
        np.zeros((4, 4), dtype=np.uint8),
        np.zeros((4, 4, 4), dtype=np.uint8),
        np.zeros((4, 4, 3), dtype=np.float32),
        np.zeros((4, 4, 3), dtype=np.uint16),
    ],
    ids=["2d", "rgba", "float32", "uint16"],
)
def test_rejects_bad_array(array):
    with pytest.raises(ValueError, match="uint8"):
        encode_label_png(array, "20261129-0c5d0ac", 195.072)


@pytest.mark.parametrize("bundle_id", ["", "bündel"])
def test_rejects_bad_bundle_id(bundle_id):
    with pytest.raises(ValueError, match="bundle_id"):
        encode_label_png(np.zeros((4, 4, 3), dtype=np.uint8), bundle_id, 195.072)


@pytest.mark.parametrize("dpi", [0, -1.0, float("nan")])
def test_rejects_bad_dpi(dpi):
    with pytest.raises(ValueError, match="print_dpi"):
        encode_label_png(np.zeros((4, 4, 3), dtype=np.uint8), "20261129-0c5d0ac", dpi)
