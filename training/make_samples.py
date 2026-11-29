"""Unmarked sample artworks for the web app's "pick a sample label" list, added to a bundle.

    python make_samples.py --bundle export/20261129-0c5d0ac [--count 5] [--device cuda]

Writes <bundle>/samples/sample_01.png ... and <bundle>/samples/manifest.json, and nothing else in the
bundle. An earlier samples/ folder is replaced. The full record of every seed tried goes to --log.

Each sample is a generated label (labelgen.py: made-up words, logos built from shapes, no real brand)
drawn straight at the artwork size of make_label.py's default label, 70 x 105 mm = 538 x 806 px, with
no mark in it.

Seeds are taken in order from FIRST_SEED, which lies outside both labelgen.TRAIN_SEEDS (training) and
labelgen.HELDOUT_SEEDS (every evaluation draws from those). A seed is skipped when its label is not
close to the 2:3 shape of the artwork (more than MAX_CROP of a side would be cut off).

A label is kept only if it reads once marked: for each of PRODUCT_IDS it is marked by
make_label.build_label and the bundle's reader.onnx reads every whole tile of label.png, once, with
nothing in between; every tile must decode (at most MAX_WRONG wrong among the first 63 bits). The same
is asked of the artwork marked tile by tile with the bundle's embedder.onnx, which is how the app will
mark it. A label that fails is dropped and the next seed is tried.
"""
from __future__ import annotations

import argparse
import contextlib
import hashlib
import io
import json
import math
import shutil
import sys
import tempfile
from pathlib import Path

import numpy as np
import torch
from PIL import Image

from constants import TILE_PX
from label_layout import PX_PER_MM, Layout
from labelgen import HELDOUT_SEEDS, TRAIN_SEEDS, build_label as generate_label, render_label
from make_label import DEFAULT_CHECKPOINT, DEFAULT_CONFIG, build_label
from message import encode_message, wrong_bits

HERE = Path(__file__).resolve().parent
FIRST_SEED = 2_000_000
ARTWORK_MM = (70.0, 105.0)
PRODUCT_IDS = (1001, 1002, 1003)   # the demo's products
MAX_WRONG = 4                      # BCH(63,39) corrects this many wrong bits among the first 63
MAX_CROP = 0.05                    # largest share of a label's side that fitting it to the artwork may cut off
MAX_TRIED = 2000


def artwork_px(layout: Layout) -> tuple[int, int]:
    return round(layout.artwork_mm[0] * PX_PER_MM), round(layout.artwork_mm[1] * PX_PER_MM)


def crop_share(label, size: tuple[int, int]) -> float:
    """The share of the label's longer-fitting side that a cover-and-centre-crop to ``size`` cuts off."""
    k = max(size[0] / label.width, size[1] / label.height)
    return max(1.0 - size[0] / (label.width * k), 1.0 - size[1] / (label.height * k))


def render_artwork(label, size: tuple[int, int]) -> np.ndarray:
    """The label drawn at the scale that just covers ``size`` [width, height] and centre-cropped: (H, W, 3) uint8."""
    width, height = size
    long_side = math.ceil(max(label.width, label.height) * max(width / label.width, height / label.height))
    while True:
        picture = render_label(label, long_side)
        if picture.shape[1] >= width and picture.shape[0] >= height:
            break
        long_side += 1
    top, left = (picture.shape[0] - height) // 2, (picture.shape[1] - width) // 2
    return np.ascontiguousarray(picture[top:top + height, left:left + width])


class Bundle:
    """The bundle's reader.onnx and embedder.onnx in ONNX Runtime on the CPU."""

    def __init__(self, folder: Path):
        import onnxruntime as ort

        self.contract = json.loads((folder / "contract.json").read_text(encoding="utf-8"))
        models = self.contract["models"]
        if models.get("embedder") is None:
            raise SystemExit(f"{folder} has no embedder.onnx; samples are for a bundle that can mark them")
        self.reader = ort.InferenceSession(str(folder / models["reader"]["file"]), providers=["CPUExecutionProvider"])
        self.embedder = ort.InferenceSession(str(folder / models["embedder"]["file"]), providers=["CPUExecutionProvider"])
        self.reader_io = (models["reader"]["input"]["name"], models["reader"]["output"]["name"])
        self.embedder_io = ([i["name"] for i in models["embedder"]["inputs"]], models["embedder"]["output"]["name"])

    def wrong(self, tile: np.ndarray, message: list[int]) -> int:
        """Wrong bits among the first 63 when reader.onnx reads this (384, 384, 3) uint8 tile once."""
        x = (tile.transpose(2, 0, 1)[None].astype(np.float32)) / np.float32(255.0)
        logits = self.reader.run([self.reader_io[1]], {self.reader_io[0]: x})[0][0]
        return wrong_bits([int(v > 0) for v in logits], message)

    def mark(self, artwork: np.ndarray, message: list[int]) -> np.ndarray:
        """The artwork marked tile by tile with embedder.onnx, as contract.embedding says: (H, W, 3) uint8."""
        (tile_name, bits_name), output = self.embedder_io
        height, width = artwork.shape[:2]
        rows, cols = -(-height // TILE_PX), -(-width // TILE_PX)
        padded = np.pad(artwork, ((0, rows * TILE_PX - height), (0, cols * TILE_PX - width), (0, 0)), mode="edge")
        marked = np.zeros_like(padded)
        bits = np.array([message], dtype=np.float32)
        for r in range(rows):
            for c in range(cols):
                window = (slice(r * TILE_PX, (r + 1) * TILE_PX), slice(c * TILE_PX, (c + 1) * TILE_PX))
                x = (padded[window].transpose(2, 0, 1)[None].astype(np.float32)) / np.float32(255.0)
                y = self.embedder.run([output], {tile_name: x, bits_name: bits})[0][0]
                marked[window] = np.rint(np.clip(y, 0.0, 1.0) * 255.0).astype(np.uint8).transpose(1, 2, 0)
        return marked[:height, :width]


def whole_tiles(picture: np.ndarray, layout: Layout, origin: tuple[int, int]) -> list[np.ndarray]:
    """The whole tiles of the artwork whose top left is at ``origin`` (x, y) in ``picture``, in layout.whole_tiles order."""
    x0, y0 = origin
    return [picture[y0 + r * TILE_PX:y0 + (r + 1) * TILE_PX, x0 + c * TILE_PX:x0 + (c + 1) * TILE_PX]
            for r, c, _x, _y in layout.whole_tiles]


def check(artwork: np.ndarray, layout: Layout, bundle: Bundle, checkpoint: Path, device: str) -> dict:
    """Mark the artwork for each of PRODUCT_IDS and read every whole tile. Returns the record and ``passed``."""
    origin = tuple(round(v * PX_PER_MM) for v in layout.artwork_origin_mm)
    record: dict = {}
    for product_id in PRODUCT_IDS:
        message = encode_message(product_id)
        with tempfile.TemporaryDirectory() as tmp:
            with contextlib.redirect_stdout(io.StringIO()):
                info = build_label(Image.fromarray(artwork), product_id, f"Product {product_id}", Path(tmp),
                                   checkpoint, HERE / DEFAULT_CONFIG, artwork_mm=layout.artwork_mm, device=device)
            label = np.array(Image.open(Path(tmp) / "label.png").convert("RGB"))
        assert info["source_scale"] == 1.0, f"make_label.py resampled the artwork (scale {info['source_scale']})"
        record[str(product_id)] = {
            "wrong_bits_of_63_per_tile": [bundle.wrong(t, message) for t in whole_tiles(label, layout, origin)],
            "wrong_bits_of_63_per_tile_onnx_marked": [
                bundle.wrong(t, message) for t in whole_tiles(bundle.mark(artwork, message), layout, (0, 0))],
            "selfcheck_share": info["selfcheck_share"],
            "visibility_p95": round(float(info["visibility_p95"]), 3),
        }
    worst = max(w for r in record.values()
                for w in r["wrong_bits_of_63_per_tile"] + r["wrong_bits_of_63_per_tile_onnx_marked"])
    return {"by_product_id": record, "worst_wrong_bits": worst, "passed": worst <= MAX_WRONG}


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--bundle", required=True, type=Path, help="bundle folder with reader.onnx and embedder.onnx")
    ap.add_argument("--count", type=int, default=5)
    ap.add_argument("--first-seed", type=int, default=FIRST_SEED)
    ap.add_argument("--checkpoint", type=Path, default=HERE / DEFAULT_CHECKPOINT)
    ap.add_argument("--device", default="cuda" if torch.cuda.is_available() else "cpu", help="for make_label.py")
    ap.add_argument("--log", type=Path, default=HERE / "runs" / "samples" / "results.json")
    a = ap.parse_args(argv)
    for stream in (sys.stdout, sys.stderr):
        stream.reconfigure(encoding="utf-8", errors="replace")

    bundle = Bundle(a.bundle)
    layout = Layout(ARTWORK_MM)
    size = artwork_px(layout)
    kept, tried, skipped = [], [], []
    for seed in range(a.first_seed, a.first_seed + MAX_TRIED):
        if len(kept) == a.count:
            break
        assert seed not in TRAIN_SEEDS and seed not in HELDOUT_SEEDS, f"seed {seed} is a training or held-out seed"
        label = generate_label(seed)
        cut = crop_share(label, size)
        if cut > MAX_CROP:
            skipped.append(seed)
            continue
        artwork = render_artwork(label, size)
        result = {"seed": seed, "kind": label.kind, "label_units": [label.width, label.height], "crop_share": round(cut, 4),
                  **check(artwork, layout, bundle, a.checkpoint, a.device)}
        tried.append(result)
        rows = "  ".join(f"{pid}: {r['wrong_bits_of_63_per_tile']} onnx {r['wrong_bits_of_63_per_tile_onnx_marked']} "
                         f"self-check {r['selfcheck_share']:.3f}" for pid, r in result["by_product_id"].items())
        print(f"seed {seed} ({label.kind}): {rows}  ->  {'KEPT' if result['passed'] else 'FAILED'}", flush=True)
        if result["passed"]:
            kept.append((result, artwork))
    if len(kept) < a.count:
        raise SystemExit(f"only {len(kept)} of {a.count} samples found in {MAX_TRIED} seeds; nothing written")

    folder = a.bundle / "samples"
    if folder.exists():
        shutil.rmtree(folder)
    folder.mkdir()
    samples = []
    for index, (result, artwork) in enumerate(kept, start=1):
        name = f"sample_{index:02d}.png"
        Image.fromarray(artwork).save(folder / name)
        samples.append({
            "file": name,
            "seed": result["seed"],
            "size": [size[0], size[1]],
            "kind": result["kind"],
            "bytes": (folder / name).stat().st_size,
            "sha256": hashlib.sha256((folder / name).read_bytes()).hexdigest(),
            "check": result["by_product_id"],
        })
    failed = [r["seed"] for r in tried if not r["passed"]]
    manifest = {
        "what": "unmarked sample artworks for a 'pick a sample label' list; mark them with embedder.onnx as contract.embedding says",
        "bundle_id": bundle.contract["bundle_id"],
        "made_by": "training/make_samples.py",
        "marked": False,
        "size": [size[0], size[1]],
        "size_order": "[width, height]",
        "size_mm": list(ARTWORK_MM),
        "px_per_mm": PX_PER_MM,
        "pictures_from": "training/labelgen.py: generated labels, every word and number made up, logos built from shapes; no real brand, no photo",
        "seeds_from": (
            f"labelgen seeds from {a.first_seed} up, outside the training seeds ({TRAIN_SEEDS.start} to {TRAIN_SEEDS.stop - 1}) "
            f"and the held-out seeds evaluation draws from ({HELDOUT_SEEDS.start} to {HELDOUT_SEEDS.stop - 1})"
        ),
        "check": {
            "product_ids": list(PRODUCT_IDS),
            "rule": (
                f"kept only if, for each Product_ID, every whole tile decodes (at most {MAX_WRONG} wrong among the first 63 bits) "
                "when reader.onnx reads it once from the label make_label.py made, and again from the artwork marked "
                "tile by tile with embedder.onnx; no print or camera in between"
            ),
            "per_sample": "check.<Product_ID>: wrong bits per whole tile for both markings, make_label.py's self-check share, visibility p95",
            "failed_seeds": failed,
        },
        "samples": samples,
    }
    (folder / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    a.log.parent.mkdir(parents=True, exist_ok=True)
    a.log.write_text(json.dumps({"bundle_id": bundle.contract["bundle_id"], "first_seed": a.first_seed, "device": a.device,
                                 "kept": [r["seed"] for r, _ in kept], "failed": failed,
                                 "skipped_for_shape": skipped, "tried": tried}, indent=2) + "\n", encoding="utf-8")
    print(f"\nkept seeds {[r['seed'] for r, _ in kept]}; failed seeds {failed}; {len(skipped)} seeds skipped for their shape")
    print(f"wrote {folder} ({len(samples)} samples, manifest.json) and {a.log}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
