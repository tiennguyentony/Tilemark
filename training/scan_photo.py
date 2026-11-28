"""Reference scanner: read a phone photo of a Tilemark label the way the web scanner will.

    python scan_photo.py --label labels/mug --bundle export/20261126-ba0ab4d photo1.jpg [photo2.jpg ...]
                         [--fixtures OUTDIR]

Finds the four AprilTag 36h11 corners, maps every whole tile of the label into
the frame, flattens each (geometry.flatten_from_corners, the exact function the
bundle fixtures were made with) and runs reader.onnx on CPU. A frame's logits
are the mean of its tiles' logits; several photos are averaged after that.

Coordinates: continuous pixel coordinates, the centre of the pixel in column j,
row i is (j + 0.5, i + 0.5); the label image is drawn so that label pixel
column j covers mm [j / 7.68, (j + 1) / 7.68). OpenCV's corner output puts
pixel centres on integers, so detected points get +0.5.

Exit codes: 0 average within 4 wrong bits, 1 not, 2 a photo lacks a tag.
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

import cv2
import numpy as np
import torch
from PIL import Image

from geometry import flatten_from_corners
from label_layout import Layout
from message import encode_message, wrong_bits

TILE_PX = 384
MIN_PX_PER_TILE, MAX_PX_PER_TILE = 231, 340
MAX_WRONG = 4


def shrink(image: np.ndarray, short_px: int = 1080) -> np.ndarray:
    """Area-average the image so its short side is short_px; smaller images are returned unchanged."""
    h, w = image.shape[:2]
    short = min(h, w)
    if short <= short_px:
        return image
    k = short_px / short
    return cv2.resize(image, (round(w * k), round(h * k)), interpolation=cv2.INTER_AREA)


def find_tags(frame: np.ndarray) -> dict[int, np.ndarray]:
    """Tag id -> centre (x, y) in the continuous pixel convention, for AprilTag 36h11 ids 0 to 3."""
    gray = cv2.cvtColor(frame, cv2.COLOR_RGB2GRAY) if frame.ndim == 3 else frame
    det = cv2.aruco.ArucoDetector(cv2.aruco.getPredefinedDictionary(cv2.aruco.DICT_APRILTAG_36h11))
    corners, ids, _ = det.detectMarkers(gray)
    tags: dict[int, np.ndarray] = {}
    if ids is not None:
        for c, i in zip(corners, ids.flatten()):
            if int(i) in (0, 1, 2, 3):
                tags[int(i)] = c[0].astype(np.float64).mean(axis=0) + 0.5
    return tags


def _homography(layout: Layout, tags: dict[int, np.ndarray]) -> np.ndarray:
    ids = sorted(layout.tag_centres_mm)
    src = np.array([layout.tag_centres_mm[i] for i in ids], dtype=np.float32)
    dst = np.array([tags[i] for i in ids], dtype=np.float32)
    return cv2.getPerspectiveTransform(src, dst).astype(np.float64)


def _map(h: np.ndarray, pts: np.ndarray) -> np.ndarray:
    p = np.c_[pts, np.ones(len(pts))] @ h.T
    return p[:, :2] / p[:, 2:3]


def tile_corners(layout: Layout, tags: dict[int, np.ndarray]) -> np.ndarray:
    """(T, 4, 2) frame corners (TL, TR, BR, BL as printed) of every whole tile, in the order of layout.whole_tiles."""
    h = _homography(layout, tags)
    t = layout.tile_mm
    return np.stack([
        _map(h, np.array([[x, y], [x + t, y], [x + t, y + t], [x, y + t]], dtype=np.float64))
        for _row, _col, x, y in layout.whole_tiles
    ])


def px_per_tile(corners: np.ndarray) -> float:
    """Mean side length of the tile's quadrilateral in frame pixels."""
    return float(np.mean([np.linalg.norm(corners[i] - corners[(i + 1) % 4]) for i in range(4)]))


def load_session(bundle: Path):
    """(InferenceSession, input name) for the bundle's reader, on CPU."""
    import onnxruntime as ort

    bundle = Path(bundle)
    name = json.loads((bundle / "contract.json").read_text())["models"]["reader"]["input"]["name"]
    sess = ort.InferenceSession(str(bundle / "reader.onnx"), providers=["CPUExecutionProvider"])
    return sess, name


def flatten(frame: np.ndarray, corners: np.ndarray) -> np.ndarray:
    """(384, 384, 3) float32 patch, 0..1, from an RGB uint8 frame."""
    f = torch.from_numpy(frame.astype(np.float32) / 255.0).permute(2, 0, 1)[None]
    c = torch.from_numpy(corners.astype(np.float32))[None]
    return flatten_from_corners(f, c, TILE_PX)[0].permute(1, 2, 0).numpy()


def read_patch(session, patch: np.ndarray) -> np.ndarray:
    """Logits (64,) for a (384, 384, 3) patch in 0..1. `session` is the (InferenceSession, input name) pair."""
    sess, name = session
    x = np.ascontiguousarray(patch.transpose(2, 0, 1)[None], dtype=np.float32)
    return sess.run(None, {name: x})[0][0]


def layout_from_label(label_dir: Path) -> tuple[Layout, dict]:
    meta = json.loads((Path(label_dir) / "label.json").read_text())
    layout = Layout(tuple(meta["artwork_mm"]), meta["tag_mm"], meta["gap_mm"], meta["tile_mm"])
    return layout, meta


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--label", required=True, type=Path, help="folder with label.json")
    ap.add_argument("--bundle", required=True, type=Path, help="folder with reader.onnx and contract.json")
    ap.add_argument("--fixtures", type=Path, help="write NN_frame.png, NN_patch.png, NN.json here")
    ap.add_argument("photos", nargs="+", type=Path)
    a = ap.parse_args(argv)

    layout, meta = layout_from_label(a.label)
    bits = encode_message(meta["product_id"])
    session = load_session(a.bundle)
    if a.fixtures:
        a.fixtures.mkdir(parents=True, exist_ok=True)

    all_logits, missing_any = [], False
    for n, path in enumerate(a.photos, 1):
        print(f"{path}")
        frame = shrink(np.array(Image.open(path).convert("RGB")))
        tags = find_tags(frame)
        print(f"  tags found: {' '.join(map(str, sorted(tags))) or 'none'}")
        gone = [i for i in sorted(layout.tag_centres_mm) if i not in tags]
        if gone:
            print(f"  missing tag(s): {' '.join(map(str, gone))}")
            missing_any = True
            continue
        corners = tile_corners(layout, tags)
        ppt = float(np.mean([px_per_tile(c) for c in corners]))
        print(f"  px per tile {ppt:.1f}")
        if ppt < MIN_PX_PER_TILE:
            print(f"  move closer (trained range {MIN_PX_PER_TILE} to {MAX_PX_PER_TILE} px per tile)")
        elif ppt > MAX_PX_PER_TILE:
            print(f"  move farther (trained range {MIN_PX_PER_TILE} to {MAX_PX_PER_TILE} px per tile)")
        stem = f"{n:02d}"
        tiles = []
        for (row, col, _x, _y), quad in zip(layout.whole_tiles, corners):
            patch = flatten(frame, quad)
            tile_logits = read_patch(session, patch)
            tile_read = [int(v > 0) for v in tile_logits]
            print(f"  tile row {row} col {col}: wrong bits {wrong_bits(tile_read, bits)} of 63")
            tiles.append({"row": row, "col": col, "corners": quad.tolist(),
                          "patch": f"{stem}_patch_r{row}c{col}.png",
                          "logits": [float(v) for v in tile_logits], "bits": tile_read})
            if a.fixtures:
                Image.fromarray(np.clip(patch * 255.0 + 0.5, 0, 255).astype(np.uint8)).save(a.fixtures / tiles[-1]["patch"])
        logits = np.mean([t["logits"] for t in tiles], axis=0)  # the frame's logits: the mean over its tiles
        all_logits.append(logits)
        read = [int(v > 0) for v in logits]
        print(f"  {len(tiles)} tile(s) averaged: wrong bits {wrong_bits(read, bits)} of 63")
        if a.fixtures:
            Image.fromarray(frame).save(a.fixtures / f"{stem}_frame.png")
            (a.fixtures / f"{stem}.json").write_text(json.dumps({
                "frame": f"{stem}_frame.png", "frame_size": [frame.shape[1], frame.shape[0]],
                "tiles": tiles,
                "logits": [float(v) for v in logits], "bits": read,
                "expected_bits": bits, "product_id": meta["product_id"],
            }, indent=2), encoding="utf-8")

    if missing_any:
        return 2
    mean = np.mean(all_logits, axis=0)
    wrong = wrong_bits([int(v > 0) for v in mean], bits)
    print(f"average over {len(all_logits)} photo(s): wrong bits {wrong} of 63")
    return 0 if wrong <= MAX_WRONG else 1


if __name__ == "__main__":
    sys.exit(main())
