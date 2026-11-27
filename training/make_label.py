"""Turn a customer picture and a product ID into a printable, marked label with four AprilTag corners.

    python make_label.py --picture photo.jpg --id 1001 --name "Mug" --out labels/mug \
        --checkpoint kept/eye_model/20261126-ba0ab4d/checkpoint/step_00140000.pt

Writes label.png (print at 195.072 dpi = 7.68 px/mm), label.pdf (A4, with a
100 mm ruler to check the print scale), label.json and selfcheck.txt in --out.
Exit 0 if the simulated read-back reads at least 0.80 of the scans, else 1.
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

import cv2
import numpy as np
import torch
from PIL import Image, ImageDraw, ImageFont

from constants import TILE_PX
from label_layout import PX_PER_MM, Layout
from message import encode_message, wrong_bits

DPI = PX_PER_MM * 25.4  # 195.072
TAG_PX = round(14 * PX_PER_MM)  # 108
SCANS = 16
FRAMES = 3
PASS_SHARE = 0.80
DEFAULT_CHECKPOINT = "kept/eye_model/20261126-ba0ab4d/checkpoint/step_00140000.pt"
DEFAULT_CONFIG = "configs/runpod_eye.yaml"
OVERRIDES = ["schedule.image_loss.follow_visibility.target=1.0"]


def _px(mm: float) -> int:
    return round(mm * PX_PER_MM)


def fit_artwork(picture: Image.Image, artwork_mm) -> tuple[Image.Image, float]:
    """The picture scaled to cover the artwork (Lanczos), centre-cropped; and the scale used."""
    w, h = _px(artwork_mm[0]), _px(artwork_mm[1])
    picture = picture.convert("RGB")
    scale = max(w / picture.width, h / picture.height)
    new = (max(w, round(picture.width * scale)), max(h, round(picture.height * scale)))
    picture = picture.resize(new, Image.LANCZOS)
    left, top = (new[0] - w) // 2, (new[1] - h) // 2
    return picture.crop((left, top, left + w, top + h)), scale


def _load_trainer(checkpoint: Path, config: Path, device: str):
    from checkpoint import load_checkpoint
    from config import load_config
    from train import Trainer

    cfg = load_config(str(config), OVERRIDES)
    cfg["loss"]["lpips_weight"] = 0.0
    trainer = Trainer(cfg, torch.device(device))
    load_checkpoint(trainer, checkpoint)
    trainer.embedder.eval()
    trainer.reader.eval()
    return trainer, cfg


def draw_tags(canvas: Image.Image, layout: Layout) -> None:
    dictionary = cv2.aruco.getPredefinedDictionary(cv2.aruco.DICT_APRILTAG_36h11)
    for tag_id, (cx, cy) in layout.tag_centres_mm.items():
        tag = cv2.aruco.generateImageMarker(dictionary, tag_id, TAG_PX)
        canvas.paste(Image.fromarray(tag).convert("RGB"), (_px(cx) - TAG_PX // 2, _px(cy) - TAG_PX // 2))


@torch.no_grad()
def self_check(trainer, cfg, marked: torch.Tensor, bits: list[int], layout: Layout) -> tuple[float, int]:
    """Share of simulated scans (SCANS per whole tile, FRAMES frames averaged) with at most 4 wrong bits."""
    from geometry import flatten_random_patch
    from simulate import simulate_scan, wrap_surface

    device = trainer.device
    strength = float(cfg["schedule"]["sim_strength"]["max_strength"])
    repeat, jitter = int(cfg["surface"]["repeat"]), float(cfg["flatten"]["corner_jitter_px"])
    good = total = 0
    torch.manual_seed(0)
    for row, col, _x, _y in layout.whole_tiles:
        tile = marked[..., row * TILE_PX:(row + 1) * TILE_PX, col * TILE_PX:(col + 1) * TILE_PX]
        tiles = tile.expand(SCANS, -1, -1, -1).contiguous().to(device)
        logits = []
        for shot in simulate_scan(wrap_surface(tiles, repeat), cfg, strength, FRAMES):
            patch, _ = flatten_random_patch(shot.frame, shot.homography, tile_px=TILE_PX, corner_jitter_px=jitter)
            logits.append(trainer.reader(patch).float().cpu())
        read = (torch.stack(logits).mean(dim=0) > 0).int()
        good += sum(wrong_bits(r.tolist(), bits) <= 4 for r in read)
        total += SCANS
    return good / total, total


def write_pdf(label: Image.Image, path: Path, name: str, product_id: int) -> None:
    a4 = Image.new("RGB", (round(210 / 25.4 * DPI), round(297 / 25.4 * DPI)), "white")
    x0 = y0 = _px(10)
    a4.paste(label, (x0, y0))
    draw = ImageDraw.Draw(a4)
    y = y0 + label.height + _px(10)
    draw.line([(x0, y), (x0 + _px(100), y)], fill="black", width=3)
    for x in (x0, x0 + _px(100)):
        draw.line([(x, y - 12), (x, y + 12)], fill="black", width=3)
    font = ImageFont.load_default(size=28)
    draw.text((x0, y + 20), "print at 100% (actual size): the line is 100 mm", fill="black", font=font)
    draw.text((x0, y + 60), f"{name}  (product ID {product_id})", fill="black", font=font)
    a4.save(path, "PDF", resolution=DPI)


def build_label(
    picture: Image.Image, product_id: int, name: str, out_dir: Path, checkpoint: Path, config: Path,
    artwork_mm=(70, 105), alpha: float = 0.3, device: str = "cpu",
) -> dict:
    from calibration_sheet import _p95, mark_label, quantise

    layout = Layout(tuple(artwork_mm))
    bits = encode_message(product_id)
    out_dir = Path(out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)

    art, scale = fit_artwork(picture, layout.artwork_mm)
    if scale > 1:
        print(f"WARNING: the picture is upscaled {scale:.2f}x to fill the artwork; it will print soft. "
              f"Use a picture of at least {_px(layout.artwork_mm[0])} x {_px(layout.artwork_mm[1])} px.")

    trainer, cfg = _load_trainer(Path(checkpoint), Path(config), device)
    clean = torch.from_numpy(np.array(art)).permute(2, 0, 1).float().div(255.0)[None].to(trainer.device)
    bits_t = torch.tensor([bits], dtype=torch.float32, device=trainer.device)
    with torch.no_grad():
        residual = mark_label(trainer.embedder, clean, bits_t, alpha)
        marked = quantise((clean + residual).clamp(0, 1))
        p95 = _p95(clean, marked, cfg)
    marked_img = Image.fromarray((marked[0].permute(1, 2, 0).cpu().numpy() * 255.0 + 0.5).astype(np.uint8))

    lw, lh = layout.label_mm
    label = Image.new("RGB", (_px(lw), _px(lh)), "white")
    label.paste(marked_img, (_px(layout.artwork_origin_mm[0]), _px(layout.artwork_origin_mm[1])))
    draw_tags(label, layout)
    label.save(out_dir / "label.png", dpi=(DPI, DPI))
    write_pdf(label, out_dir / "label.pdf", name, product_id)

    share, scans = self_check(trainer, cfg, marked.cpu(), bits, layout)
    text = (f"self-check: {share:.3f} of {scans} simulated scans read with at most 4 wrong bits "
            f"({SCANS} per whole tile, {FRAMES} frames averaged); pass at {PASS_SHARE:.2f}\n"
            f"visibility: p95 delta E of the most visible 50 mm window = {p95:.3f}\n")
    (out_dir / "selfcheck.txt").write_text(text, encoding="utf-8")

    info = {
        "product_id": product_id,
        "name": name,
        "message_bits": "".join(map(str, bits)),
        "bundle_id": Path(checkpoint).resolve().parent.parent.name,
        "alpha": alpha,
        "dpi": DPI,
        "tag_drawn_px": TAG_PX,
        "tag_drawn_mm": TAG_PX / PX_PER_MM,
        "source_scale": scale,
        "selfcheck_scans": scans,
        "visibility_p95": p95,
        **layout.to_json(),
    }
    (out_dir / "label.json").write_text(json.dumps(info, indent=2), encoding="utf-8")
    return {**info, "selfcheck_share": share}


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--picture", required=True, type=Path)
    ap.add_argument("--id", required=True, type=int, dest="product_id")
    ap.add_argument("--name", required=True)
    ap.add_argument("--out", required=True, type=Path)
    ap.add_argument("--checkpoint", type=Path, default=Path(DEFAULT_CHECKPOINT))
    ap.add_argument("--config", type=Path, default=Path(DEFAULT_CONFIG))
    ap.add_argument("--artwork-mm", default="70x105")
    ap.add_argument("--alpha", type=float, default=0.3)
    ap.add_argument("--device", default="cpu")
    a = ap.parse_args(argv)
    w, h = (float(v) for v in a.artwork_mm.lower().split("x"))
    info = build_label(Image.open(a.picture), a.product_id, a.name, a.out, a.checkpoint, a.config,
                       (w, h), a.alpha, a.device)
    print((a.out / "selfcheck.txt").read_text(encoding="utf-8"), end="")
    return 0 if info["selfcheck_share"] >= PASS_SHARE else 1


if __name__ == "__main__":
    sys.exit(main())
