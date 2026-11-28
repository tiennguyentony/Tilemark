"""Provisional synthetic fixtures for Kiro's tile reader, until the real-photo fixtures exist.

    python make_demo_fixtures.py [--out export/demo-fixtures/synthetic] [--device cpu]

For product IDs 1001, 1002 and 1003: builds a label (make_label.build_label) from a
generated label picture (labelgen, held-out seeds 3, 17, 42), renders it into three
1080 x 1920 portrait camera frames (demo_test._render: tile 240, 290 and 330 px,
different rotations and tilts) and runs the reference scanner on them
(scan_photo.main --fixtures). Writes, per product, into <out>/<product_id>/:

    01_frame.png 01_patch_r0c0.png 01_patch_r1c0.png 01.json ... 03.*
                                                 scan_photo's fixtures (one patch per whole tile), plus a "synthetic" block
    label.png label.json                         the label the frames were rendered from

and <out>/index.json. Fails if any tile of any frame reads with more than 4 wrong bits
among the first 63, or if any of the scanner's tile corners is more than 1.5 px from the
rendered truth. An earlier run's fixture files in <out>/<product_id>/ are removed first.
No camera, printer or paper is involved: these frames are clean renders.
"""
from __future__ import annotations

import argparse
import contextlib
import io
import json
import shutil
import sys
import tempfile
from pathlib import Path

import numpy as np
from PIL import Image

import scan_photo
from demo_test import _map, _render
from label_layout import PX_PER_MM, Layout
from make_label import DEFAULT_CHECKPOINT, DEFAULT_CONFIG, build_label
from message import encode_message, wrong_bits

PRODUCTS = {1001: 3, 1002: 17, 1003: 42}  # product ID -> labelgen seed (held out: seeds under 256)
POSES = [  # (tile px, rotation deg, perspective) per frame
    (240, 8.0, (1.5e-4, -1.0e-4)),
    (290, -21.0, (-1.0e-4, 1.5e-4)),
    (330, 174.0, (0.8e-4, 0.8e-4)),
]
FRAME_SIZE = (1080, 1920)
BUNDLE = Path("export/20261126-ba0ab4d")
MAX_WRONG = 4
MAX_CORNER_ERR = 1.5


def picture(seed: int) -> Image.Image:
    """Generated label picture for ``seed``, large enough that make_label only shrinks it."""
    from labelgen import build_label as gen_label, render_label

    return Image.fromarray(render_label(gen_label(seed), 1300))


def make_product(pid: int, seed: int, out: Path, device: str) -> list[dict]:
    out.mkdir(parents=True, exist_ok=True)
    for old in out.glob("[0-9][0-9]*"):  # an earlier run's fixtures, perhaps in an older format
        old.unlink()
    with tempfile.TemporaryDirectory() as tmp:
        tmp = Path(tmp)
        label_dir = tmp / "label"
        with contextlib.redirect_stdout(io.StringIO()):
            info = build_label(picture(seed), pid, f"Product {pid}", label_dir,
                               Path(DEFAULT_CHECKPOINT), Path(DEFAULT_CONFIG), device=device)
        for name in ("label.png", "label.json"):
            shutil.copy(label_dir / name, out / name)
        label = Image.open(label_dir / "label.png")
        layout, _meta = scan_photo.layout_from_label(label_dir)

        photos, mats = [], []
        for n, (tile_px, rot, persp) in enumerate(POSES, 1):
            frame, M = _render(label, tile_px, rot, FRAME_SIZE, persp)
            path = tmp / f"{n:02d}.png"
            Image.fromarray(frame).save(path)
            photos.append(path)
            mats.append(M)

        buf = io.StringIO()
        with contextlib.redirect_stdout(buf):
            code = scan_photo.main(["--label", str(label_dir), "--bundle", str(BUNDLE),
                                    "--fixtures", str(out), *map(str, photos)])
        text = buf.getvalue()
        print(text, end="")
        assert code == 0, f"{pid}: scan_photo exit {code}"

    # scan_photo reads every whole tile, in the order of layout.whole_tiles.
    t = layout.tile_mm
    expected = encode_message(pid)
    rows = []
    for n, ((tile_px, rot, persp), M) in enumerate(zip(POSES, mats), 1):
        fx_path = out / f"{n:02d}.json"
        fx = json.loads(fx_path.read_text(encoding="utf-8"))
        assert fx["expected_bits"] == expected and fx["product_id"] == pid
        assert [(k["row"], k["col"]) for k in fx["tiles"]] == [(r, c) for r, c, _x, _y in layout.whole_tiles]
        err, tile_wrong = 0.0, []
        for tile, (row, _col, tx, ty) in zip(fx["tiles"], layout.whole_tiles):
            truth = _map(M, np.array([[tx, ty], [tx + t, ty], [tx + t, ty + t], [tx, ty + t]]) * PX_PER_MM)
            tile_err = float(np.abs(np.array(tile["corners"]) - truth).max())
            w = wrong_bits(tile["bits"], expected)
            assert tile_err <= MAX_CORNER_ERR, f"{pid} {n:02d} tile row {row}: corner error {tile_err:.2f} px"
            assert 0 <= w <= MAX_WRONG, f"{pid} {n:02d} tile row {row}: {w} wrong bits"
            tile["true_corners"], tile["corner_error_px"], tile["wrong_bits_of_63"] = truth.tolist(), tile_err, w
            err = max(err, tile_err)
            tile_wrong.append(w)
        wrong = wrong_bits(fx["bits"], expected)
        assert 0 <= wrong <= MAX_WRONG, f"{pid} {n:02d}: {wrong} wrong bits"
        fx["synthetic"] = {
            "note": "a clean render of label.png, not a photo",
            "render_px_per_tile": tile_px, "rotation_deg": rot, "perspective": list(persp),
            "corner_error_px": err, "wrong_bits_of_63": wrong, "bundle_id": info["bundle_id"],
        }
        fx_path.write_text(json.dumps(fx, indent=2), encoding="utf-8")
        rows.append({"product_id": pid, "fixture": f"{n:02d}", "render_px_per_tile": tile_px,
                     "rotation_deg": rot, "tile_wrong_bits_of_63": tile_wrong,
                     "wrong_bits_of_63": wrong, "corner_error_px": round(err, 3)})

    logits = [json.loads((out / f"{r['fixture']}.json").read_text())["logits"] for r in rows]
    avg_wrong = wrong_bits([int(v > 0) for v in np.mean(logits, axis=0)], expected)
    assert avg_wrong <= MAX_WRONG, f"{pid}: average of 3 frames has {avg_wrong} wrong bits"
    for r in rows:
        r["average_of_3_wrong_bits"] = avg_wrong
    return rows


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--out", type=Path, default=Path("export/demo-fixtures/synthetic"))
    ap.add_argument("--device", default="cpu")
    a = ap.parse_args(argv)
    assert (BUNDLE / "reader.onnx").exists(), f"bundle not found at {BUNDLE}"

    rows = []
    for pid, seed in PRODUCTS.items():
        rows += make_product(pid, seed, a.out / str(pid), a.device)
    index = {
        "what": "provisional synthetic fixtures: clean renders of each label, every whole tile read by "
                "scan_photo.py and the tiles' logits averaged per frame",
        "bundle_id": BUNDLE.name, "frame_size": list(FRAME_SIZE), "products": list(PRODUCTS),
        "fixtures": rows,
    }
    (a.out / "index.json").write_text(json.dumps(index, indent=2), encoding="utf-8")
    print("product fixture px/tile rot  tile_wrong  wrong  corner_err  avg3_wrong")
    for r in rows:
        print(f"{r['product_id']}    {r['fixture']}      {r['render_px_per_tile']}   {r['rotation_deg']:6.1f} "
              f"{str(r['tile_wrong_bits_of_63']):>10}  {r['wrong_bits_of_63']:4d}   {r['corner_error_px']:8.3f}   "
              f"{r['average_of_3_wrong_bits']:4d}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
