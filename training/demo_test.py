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

BUNDLE_SRC = Path("kept/eye_model/20261126-ba0ab4d/bundle")


def _ort_session(bundle):
    import json

    import onnxruntime as ort

    name = json.loads((Path(bundle) / "contract.json").read_text())["models"]["reader"]["input"]["name"]
    return ort.InferenceSession(str(Path(bundle) / "reader.onnx"), providers=["CPUExecutionProvider"]), name


def check_flatten_contract():
    import json

    import numpy as np
    import torch
    from PIL import Image

    from geometry import flatten_from_corners

    sess, name = _ort_session(BUNDLE_SRC)
    fixtures = sorted((BUNDLE_SRC / "fixtures").glob("[0-9][0-9].json"))
    assert fixtures, "no fixtures"
    for fx in fixtures:
        meta = json.loads(fx.read_text())
        frame = np.array(Image.open(fx.parent / meta["frame"]).convert("RGB"), dtype=np.float32) / 255.0
        frame_t = torch.from_numpy(frame).permute(2, 0, 1)[None]
        corners = torch.tensor([meta["corners"]], dtype=torch.float32)
        patch = flatten_from_corners(frame_t, corners, 384)[0].permute(1, 2, 0).numpy() * 255.0
        want = np.array(Image.open(fx.parent / meta["patch"]).convert("RGB"), dtype=np.float32)
        close = (np.abs(np.round(patch) - want) <= 1).mean()
        assert close >= 0.9999, f"{fx.name}: only {close:.5f} of values within 1 level"
        x = (want / 255.0).transpose(2, 0, 1)[None].astype(np.float32)
        logits = sess.run(None, {name: x})[0][0]
        bits = (logits > 0).astype(int).tolist()
        assert bits == meta["bits"], f"{fx.name}: bits differ from the fixture"


def _render(label_png, tile_px, rot_deg=12.0, size=(1080, 1440), persp=(1.5e-4, 1.0e-4)):
    """Render the label into a grey frame; returns (frame RGB uint8, M: label continuous px -> frame continuous px)."""
    import cv2
    import numpy as np

    lab = np.array(label_png.convert("RGB"))
    h, w = lab.shape[:2]
    s = tile_px / 384.0
    a = np.deg2rad(rot_deg)
    R = np.array([[np.cos(a), -np.sin(a), 0], [np.sin(a), np.cos(a), 0], [0, 0, 1]])
    S = np.diag([s, s, 1.0])
    P = np.array([[1, 0, 0], [0, 1, 0], [persp[0], persp[1], 1.0]])
    T0 = np.array([[1, 0, -w / 2], [0, 1, -h / 2], [0, 0, 1.0]])
    T1 = np.array([[1, 0, size[0] / 2], [0, 1, size[1] / 2], [0, 0, 1.0]])
    M = T1 @ P @ R @ S @ T0
    half = np.array([[1, 0, 0.5], [0, 1, 0.5], [0, 0, 1.0]])
    M_idx = np.linalg.inv(half) @ M @ half  # OpenCV indexes pixel centres at integers
    frame = cv2.warpPerspective(lab, M_idx, size, flags=cv2.INTER_LINEAR,
                                borderMode=cv2.BORDER_CONSTANT, borderValue=(128, 128, 128))
    return frame, M


def _map(M, pts):
    import numpy as np

    p = np.c_[np.asarray(pts, dtype=np.float64), np.ones(len(pts))] @ M.T
    return p[:, :2] / p[:, 2:3]


def check_scan_synthetic():
    import contextlib
    import io
    import json
    import tempfile

    import cv2
    import numpy as np
    from PIL import Image

    import scan_photo
    from label_layout import PX_PER_MM, Layout
    from make_label import build_label

    rng = np.random.default_rng(1)
    base = np.array(Image.fromarray(rng.integers(0, 256, (20, 30, 3), dtype=np.uint8)).resize((400, 300), Image.BICUBIC))
    bundle = Path("export/20261126-ba0ab4d")
    assert (bundle / "reader.onnx").exists(), "bundle not copied to export/"
    with tempfile.TemporaryDirectory() as tmp:
        out = Path(tmp) / "label"
        with contextlib.redirect_stdout(io.StringIO()):
            build_label(Image.fromarray(base), 1001, "Test", out, CHECKPOINT, Path("configs/runpod_eye.yaml"))
        label = Image.open(out / "label.png")
        meta = json.loads((out / "label.json").read_text())
        lay = Layout(tuple(meta["artwork_mm"]), meta["tag_mm"], meta["gap_mm"], meta["tile_mm"])
        frame, M = _render(label, 290)
        photo = Path(tmp) / "photo.png"
        Image.fromarray(frame).save(photo)

        def run(path, *extra):
            buf = io.StringIO()
            with contextlib.redirect_stdout(buf):
                code = scan_photo.main(["--label", str(out), "--bundle", str(bundle), str(path), *extra])
            return code, buf.getvalue()

        code, text = run(photo, "--fixtures", str(Path(tmp) / "fx"))
        print(text, end="")
        assert code == 0, f"exit {code}"
        assert "tags found: 0 1 2 3" in text, text
        px = float(re.search(r"px per tile ([\d.]+)", text).group(1))
        fx = json.loads((Path(tmp) / "fx" / "01.json").read_text())
        # Every whole tile is read, in the order of the layout's whole_tiles.
        assert len(lay.whole_tiles) == 2
        assert [(t["row"], t["col"]) for t in fx["tiles"]] == [(r, c) for r, c, _x, _y in lay.whole_tiles], fx["tiles"]
        assert text.count("wrong bits") >= len(lay.whole_tiles) + 1, text  # one line per tile, one for the frame
        true_px = []
        for tile, (row, col, tx, ty) in zip(fx["tiles"], lay.whole_tiles):
            mm = np.array([[tx, ty], [tx + 50, ty], [tx + 50, ty + 50], [tx, ty + 50]])
            truth = _map(M, mm * PX_PER_MM)
            true_px.append(scan_photo.px_per_tile(truth))
            err = np.abs(np.array(tile["corners"]) - truth).max()
            assert err <= 1.5, f"tile row {row}: corner error {err:.2f} px"
            assert tile["patch"] == f"01_patch_r{row}c{col}.png" and (Path(tmp) / "fx" / tile["patch"]).exists()
            assert len(tile["logits"]) == 64 and tile["bits"] == [int(v > 0) for v in tile["logits"]]
            assert wrong_bits(tile["bits"], encode_message(1001)) <= 4, f"tile row {row} does not read"
        # The reported size is the mean over the tiles (the render is 290 px per tile at the label's centre).
        assert abs(px - np.mean(true_px)) <= 1 and abs(px - 290) <= 8, (px, true_px)
        # The frame's logits are the mean of its tiles' logits.
        mean = np.mean([t["logits"] for t in fx["tiles"]], axis=0)
        assert np.abs(np.array(fx["logits"]) - mean).max() <= 1e-5, "frame logits are not the mean of the tiles'"
        assert fx["bits"] == [int(v > 0) for v in mean]
        assert (Path(tmp) / "fx" / "01_frame.png").exists()
        assert fx["product_id"] == 1001 and len(fx["bits"]) == 64 and len(fx["logits"]) == 64

        # tag 2 covered
        cx, cy = _map(M, np.array(lay.tag_centres_mm[2])[None] * PX_PER_MM)[0]
        covered = frame.copy()
        r = int(0.8 * 14 * PX_PER_MM * 290 / 384)
        covered[int(cy) - r:int(cy) + r, int(cx) - r:int(cx) + r] = 128
        cov = Path(tmp) / "covered.png"
        Image.fromarray(covered).save(cov)
        code, text = run(cov)
        assert code == 2, f"exit {code}"
        assert "missing" in text and "2" in text.split("missing", 1)[1], text

        # too far away
        small, _ = _render(label, 200)
        far = Path(tmp) / "far.png"
        Image.fromarray(small).save(far)
        _code, text = run(far)
        assert "move closer" in text, text


PROMPTS = Path(__file__).resolve().parent.parent / "docs" / "kiro-prompts"


def check_kiro_prompts():
    """Every layout and model number a Kiro prompt must state is in it, written as the prompts write it."""
    import json

    from label_layout import PX_PER_MM, Layout
    from make_label import DPI, TAG_PX

    lay = Layout((70, 105)).to_json()
    con = json.loads((Path("export/20261126-ba0ab4d") / "contract.json").read_text())
    g = lambda v: f"{v:g}"  # noqa: E731
    lit = lambda s: re.escape(s)  # noqa: E731
    num = lambda v: rf"(?<![\d.]){re.escape(g(v))}(?!\d|\.\d)"  # noqa: E731
    pt = lambda x, y: rf"[(\[]\s*{re.escape(g(x))}\s*,\s*{re.escape(g(y))}\s*[)\]]"  # noqa: E731
    mm = lambda v: rf"(?<![\d.]){re.escape(g(v))} mm"  # noqa: E731
    by = lambda w, h, unit="": lit(f"{g(w)} x {g(h)}{unit}")  # noqa: E731

    bundle = lit(con["bundle_id"])
    lo, hi = con["camera"]["trained_px_per_tile"]
    frames = con["reading"]["frames_averaged"]
    model = {
        "bundle_id": bundle,
        "TILE_PX": num(con["TILE_PX"]),
        "MESSAGE_BITS": num(con["MESSAGE_BITS"]),
        "trained px per tile": lit(f"{lo} to {hi}"),
        "frames averaged": lit(f"{frames} frames"),
    }
    sw, sh = con["camera"]["stream_px"]
    layout = {
        "label_mm": by(*lay["label_mm"], " mm"),
        "artwork_mm": by(*lay["artwork_mm"], " mm"),
        "artwork_origin_mm": pt(*lay["artwork_origin_mm"]),
        "margin_mm": mm(lay["margin_mm"]),
        "tag_mm": mm(lay["tag_mm"]),
        "gap_mm": mm(lay["gap_mm"]),
        "tile_mm": mm(lay["tile_mm"]),
        **{f"tag {k} centre": pt(*v) for k, v in lay["tag_centres_mm"].items()},
        **{f"whole tile row {t[0]}": pt(t[2], t[3]) for t in lay["whole_tiles"]},
        "dpi": lit(f"{DPI:.3f}"),
        "px per mm": lit(g(PX_PER_MM)),
        "tag drawn mm": lit(g(TAG_PX / PX_PER_MM)),
        "stream": by(sw, sh),
        "flatten size": by(con["TILE_PX"], con["TILE_PX"]),
    }
    products = {str(p): num(p) for p in (1001, 1002, 1003)}
    need = {
        "1-steering-model-bundle.md": {**model, "tile_mm": layout["tile_mm"], "flatten size": layout["flatten size"]},
        "2-spec-scanner.md": {**products, "frames averaged": model["frames averaged"],
                              "Confirmation_Count 2": r"Confirmation_Count:? 2\b"},
        "3-spec-race.md": {**products, "bundle_id": bundle, "stream": layout["stream"],
                           "label_mm": layout["label_mm"], "dpi": layout["dpi"], "px per mm": layout["px per mm"]},
        "4-spec-tile-reader.md": {**model, **layout, **products},
        "5-hook-reader-fixtures.md": {"bundle_id": bundle},
        "README.md": {**products, "bundle_id": bundle},
    }
    # Values that were right for older bundles and must not come back.
    stale = {"old trained range 154 px": r"(?<![\d.])154(?![\d.])",
             "the single-tile fixture file NN_patch.png": r"NN_patch\.png",
             "the single-tile read": r"nearest the artwork"}

    missing = []
    for name, patterns in need.items():
        text = (PROMPTS / name).read_text(encoding="utf-8")
        missing += [f"{name}: {what} ({pat})" for what, pat in patterns.items() if not re.search(pat, text)]
        missing += [f"{name}: stale {what}" for what, pat in stale.items() if re.search(pat, text)]
    assert not missing, "prompt numbers missing or stale:\n  " + "\n  ".join(missing)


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
