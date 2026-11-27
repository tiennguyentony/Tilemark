"""Plain-script checks for the demo pipeline: python demo_test.py."""
import re
import sys
from pathlib import Path

from message import _encode, crc7, encode_message, wrong_bits

FORMAT_DOC = Path(__file__).resolve().parent.parent / "docs" / "message-format.md"


def _clean_vectors():
    text = FORMAT_DOC.read_text(encoding="utf-8")
    block = text.split("<!-- tilemark-test-vectors:begin -->", 1)[1]
    block = re.split(r"<!-- tilemark-test-vectors:end -->", block, 1)[0]
    block = block.split("### Corrupted test vectors")[0]
    rows = re.findall(r"^\|\s*(\d+)\s*\|[^|]*\|[^|]*\|[^|]*\|\s*`([01]{64})`", block, re.M)
    return [(int(i), [int(c) for c in b]) for i, b in rows]


def check_message():
    vectors = _clean_vectors()
    assert len(vectors) == 6, f"expected 6 clean vectors, parsed {len(vectors)}"
    for pid, bits in vectors:
        # Product_ID 0 is reserved in encode_message, so the doc's 0 vector
        # is checked against the unguarded core.
        got = _encode(pid) if pid == 0 else encode_message(pid)
        assert got == bits, f"vector {pid}: encoder output differs from the doc"
        assert wrong_bits(got, bits) == 0
    assert (crc7(0), crc7(1), crc7(2)) == (0x7F, 0x76, 0x6D), "crc7 values"
    assert encode_message(1001)[63] == 0, "spare bit must be 0"
    flipped = list(encode_message(1001))
    flipped[5] ^= 1
    flipped[63] ^= 1  # spare bit is not counted
    assert wrong_bits(flipped, encode_message(1001)) == 1, "wrong_bits"
    for bad in (0, -1, 2**32):
        try:
            encode_message(bad)
        except ValueError as e:
            assert "1 to 4294967295" in str(e), f"message for {bad}: {e}"
        else:
            raise AssertionError(f"encode_message({bad}) did not raise")


CHECKPOINT = Path(__file__).resolve().parent / "kept/eye_model/20261126-ba0ab4d/checkpoint/step_00140000.pt"


def check_layout():
    from label_layout import Layout

    lay = Layout((70, 105))
    assert lay.label_mm == (114.0, 149.0), lay.label_mm
    assert lay.margin_mm == 22.0
    assert lay.tag_centres_mm == {0: (11, 11), 1: (103, 11), 2: (103, 138), 3: (11, 138)}, lay.tag_centres_mm
    assert lay.whole_tiles == [(0, 0, 22, 22), (1, 0, 22, 72)], lay.whole_tiles
    try:
        Layout((40, 105))
    except ValueError as e:
        assert "at least one whole 50 mm tile" in str(e)
    else:
        raise AssertionError("Layout((40, 105)) did not raise")


def check_make_label():
    import contextlib
    import io
    import json
    import tempfile

    import cv2
    import numpy as np
    from PIL import Image

    from label_layout import PX_PER_MM, Layout
    from make_label import build_label

    rng = np.random.default_rng(0)
    picture = Image.fromarray(rng.integers(0, 256, (300, 400, 3), dtype=np.uint8))
    with tempfile.TemporaryDirectory() as tmp:
        out = Path(tmp)
        buf = io.StringIO()
        with contextlib.redirect_stdout(buf):
            info = build_label(picture, 1001, "Test", out, CHECKPOINT, Path("configs/runpod_eye.yaml"))
        assert "upscal" in buf.getvalue().lower(), "no upscaling warning on stdout"
        lay = Layout((70, 105))
        img = Image.open(out / "label.png")
        want = (round(114 * PX_PER_MM), round(149 * PX_PER_MM))
        assert img.size == want, f"{img.size} != {want}"
        assert abs(img.info["dpi"][0] - 195.07) < 0.01, img.info["dpi"]
        gray = cv2.cvtColor(np.array(img.convert("RGB")), cv2.COLOR_RGB2GRAY)
        det = cv2.aruco.ArucoDetector(cv2.aruco.getPredefinedDictionary(cv2.aruco.DICT_APRILTAG_36h11))
        corners, ids, _ = det.detectMarkers(gray)
        assert ids is not None and set(ids.flatten().tolist()) == {0, 1, 2, 3}, ids
        for c, i in zip(corners, ids.flatten()):
            cx, cy = c[0].mean(axis=0)
            ex, ey = (v * PX_PER_MM for v in lay.tag_centres_mm[int(i)])
            assert abs(cx - ex) <= 2 and abs(cy - ey) <= 2, f"tag {i} at {(cx, cy)} not {(ex, ey)}"
        ax, ay = (round(v * PX_PER_MM) for v in lay.artwork_origin_mm)
        art = np.array(img.convert("RGB"))[ay:ay + 100, ax:ax + 100]
        assert (art < 250).any(), "artwork is white"
        meta = json.loads((out / "label.json").read_text())
        from message import encode_message
        assert meta["product_id"] == 1001
        assert meta["message_bits"] == "".join(map(str, encode_message(1001))) and len(meta["message_bits"]) == 64
        assert meta["bundle_id"] == "20261126-ba0ab4d", meta["bundle_id"]
        assert meta["artwork_mm"] == [70, 105] and "tag_centres_mm" in meta
        assert "selfcheck_share" in info
        assert (out / "selfcheck.txt").exists()
        pdf = out / "label.pdf"
        assert pdf.exists()
        import re
        box = re.search(rb"/MediaBox\s*\[\s*0\s+0\s+([\d.]+)\s+([\d.]+)\s*\]", pdf.read_bytes())
        assert box, "no MediaBox in label.pdf"
        w, h = float(box.group(1)), float(box.group(2))
        assert abs(w - 595) <= 2 and abs(h - 842) <= 2, (w, h)


def main():
    failed = False
    for name, fn in list(globals().items()):
        if name.startswith("check_") and callable(fn):
            try:
                fn()
                print(f"{name} PASS")
            except Exception as e:  # noqa: BLE001
                failed = True
                print(f"{name} FAIL: {e}")
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main()
