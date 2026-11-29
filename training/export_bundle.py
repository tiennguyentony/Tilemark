"""Export a bundle for the browser: ONNX models, contract.json and fixtures.

    python export_bundle.py checkpoints/stage1/step_00140000.pt
    python export_bundle.py --untrained
    python export_bundle.py --untrained --set train.reader_input=direct
    python export_bundle.py kept/eye_model/<id>/checkpoint/step_00140000.pt --embedder

Writes ``export/<bundle_id>/`` where bundle_id is the date plus the short git
hash, for example ``20261120-ea8f718``:

    reader.onnx      the reader, one file, for ONNX Runtime Web
    locator.onnx     only once the locator exists
    embedder.onnx    only with --embedder: (artwork tile, 64 bits) -> marked tile
    contract.json    names, shapes, value ranges, the flatten step, the camera
                     the models were trained for, checksums
    fixtures/        camera-like frames with corners, flattened patch and
                     expected logits and bits
    embedder_fixtures/   only with --embedder: artwork tiles, their bits and
                     the expected marked tiles

``/docs/model-contract.md`` explains contract.json.

``--embedder`` needs a checkpoint. Before the file is added it is checked on
EMBEDDER_HELDOUT held-out generated labels: the ONNX output against PyTorch,
and the bundle's reader.onnx reading every ONNX-marked tile as it reads the
PyTorch-marked one. If the export fails or the check fails, embedder.onnx is
removed and no contract.json is written. See ``add_embedder``.

``--reader-from export/<bundle_id>`` keeps that bundle's reader.onnx and
fixtures/ byte for byte instead of exporting them again (``reuse_reader``):

    python export_bundle.py kept/eye_model/<id>/checkpoint/step_00140000.pt --embedder --reader-from export/<id>

With a checkpoint, the models and every setting come from the checkpoint's
own saved config. With ``--untrained`` the weights are random (fixed seed) and
the config is ``--config`` plus any ``--set dotted.key=value`` overrides; such
a bundle is for wiring only and reads nothing.

Every ONNX file is run in ONNX Runtime on the fixture inputs and on random
inputs and compared with PyTorch. If the difference exceeds TOLERANCE the
script stops before contract.json is written, so a folder with a
contract.json is a folder that passed.

The locator part cannot be tried yet: no locator exists. It follows the
contract stated in models/locator.py.
"""

from __future__ import annotations

import argparse
import collections
import copy
import datetime
import hashlib
import json
import re
import shutil
import subprocess
import sys
from dataclasses import dataclass
from pathlib import Path

import numpy as np
import torch
from PIL import Image

from camera import camera_summary, check_demo, frame_size
from config import load_config
from constants import MESSAGE_BITS, TILE_PX
from data import procedural_image
from geometry import center_crop, flatten_from_corners, flatten_random_patch
from message import encode_message, wrong_bits
from models import Models, build_models
from simulate import direct_scale_range, simulate, wrap_surface

HERE = Path(__file__).resolve().parent
# 2: the `reading` block (the app averages the reader's logits over 3 frames of a scan).
# 3: `models.embedder`, `embedding` and `embedder_fixtures` (null unless exported with --embedder).
CONTRACT_VERSION = 3
OPSET = 20
# Largest allowed difference between ONNX Runtime and PyTorch, in units of the
# model's output: logits for the reader, the 0..1 pixel scale for the embedder.
TOLERANCE = 1e-4
# The embedder is checked on this many held-out generated labels before it is added.
EMBEDDER_HELDOUT = 20
# Embedder fixtures: Product_ID -> labelgen seed (held out), as in make_demo_fixtures.py.
EMBEDDER_FIXTURES = {1001: 3, 1002: 17, 1003: 42}
EMBEDDER_FIXTURE_DIR = "embedder_fixtures"
# The whole-label fixture: make_label.py's default artwork size, in mm, and its folder inside EMBEDDER_FIXTURE_DIR.
WHOLE_LABEL_ARTWORK_MM = (70.0, 105.0)
WHOLE_LABEL_DIR = "whole_label"
# What an implementation may differ by from an expected marked tile, as 8-bit
# levels: no value further off than MAX_LEVELS, and at most MAX_SHARE of the
# values off at all. Rounding a float to a level flips where two correct
# implementations straddle a half; anything more is a wiring mistake.
EMBEDDER_TOLERANCE_MAX_LEVELS = 1
EMBEDDER_TOLERANCE_MAX_SHARE = 0.01
# BCH(63,39) corrects this many wrong bits among the first 63 (/docs/message-format.md).
MAX_WRONG = 4
IMAGE_INPUT = {
    "layout": "NCHW: [batch, channel, row, column], rows top to bottom",
    "channel_order": "RGB",
    "range": [0.0, 1.0],
    "scale": "8-bit value divided by 255",
}
READER_INPUTS = ("flattened", "direct")
CORNER_ORDER = ["top-left", "top-right", "bottom-right", "bottom-left"]
# Fixture frames: [width, height] in the 9:16 shape of the phone stream, and a
# surface large enough to fill them. Portrait on purpose: a flatten that mixes
# up width and height passes on a square frame and fails on this one.
FIXTURE_FRAME_PX = [768, 1366]
FIXTURE_SURFACE_REPEAT = 5
COORDINATES = (
    "x to the right, y down, in pixels of the image. The top-left corner of the image is (0, 0) "
    "and the centre of the pixel in column j, row i is (j + 0.5, i + 0.5)."
)


# -- small helpers ------------------------------------------------------------


def git(*args: str) -> str:
    return subprocess.run(["git", *args], cwd=HERE, capture_output=True, text=True, check=True).stdout.strip()


def git_state() -> dict:
    """Commit of the repository and whether /training differs from it."""
    try:
        return {
            "commit": git("rev-parse", "HEAD"),
            "short": git("rev-parse", "--short", "HEAD"),
            "dirty": bool(git("status", "--porcelain", "--", ".")),
        }
    except (OSError, subprocess.CalledProcessError) as exc:
        raise SystemExit(f"cannot read the git commit, which the bundle id needs: {exc}") from exc


def to_uint8(image: torch.Tensor) -> np.ndarray:
    """(3,H,W) in [0,1] -> (H,W,3) uint8, rounding to the nearest level."""
    return (image.clamp(0.0, 1.0) * 255.0).round().to(torch.uint8).permute(1, 2, 0).cpu().numpy()


def from_uint8(pixels: np.ndarray) -> torch.Tensor:
    """(H,W,3) uint8 -> (1,3,H,W) float32 in [0,1]. This is the browser's conversion too."""
    return torch.from_numpy(pixels).permute(2, 0, 1).unsqueeze(0).float() / 255.0


def sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def write_json(path: Path, data: dict) -> None:
    """Indented JSON with lists of plain values kept on one line."""
    text = json.dumps(data, indent=2)
    text = re.sub(r"\[\s+([^\[\]{}]*?)\s+\]", lambda m: "[" + re.sub(r"\s+", " ", m.group(1)) + "]", text)
    path.write_text(text + "\n", encoding="utf-8")


# -- loading the models ---------------------------------------------------------


def load_models(args: argparse.Namespace) -> tuple[Models, dict, dict]:
    """Returns (models on the CPU in eval mode, config, facts about where they came from)."""
    if args.untrained:
        cfg = load_config(args.config, args.overrides)
        torch.manual_seed(args.seed)
        models = build_models(cfg)
        source = {"trained": False, "checkpoint_step": None}
    else:
        if args.overrides:
            raise SystemExit("overrides only apply with --untrained; a checkpoint brings its own config")
        state = torch.load(args.checkpoint, map_location="cpu", weights_only=True)
        cfg = state["config"]
        models = build_models(cfg)
        named = models.named()
        if set(state["models"]) != set(named):
            raise SystemExit(f"{args.checkpoint} holds {sorted(state['models'])}, its config builds {sorted(named)}")
        for name, module in named.items():
            module.load_state_dict(state["models"][name])
        source = {"trained": True, "checkpoint_step": int(state["step"])}
    if cfg["train"]["reader_input"] not in READER_INPUTS:
        raise SystemExit(f"train.reader_input must be one of {READER_INPUTS}")
    for module in models.named().values():
        module.cpu().float().eval()
    return models, cfg, source


# -- fixtures -------------------------------------------------------------------


@torch.no_grad()
def make_fixtures(models: Models, cfg: dict, directory: Path, count: int, seed: int) -> list[dict]:
    """Write the fixture images and return one record per fixture.

    Each fixture is made the way a training sample is: a generated tile is
    marked with random bits, repeated, and put through the print-and-camera
    simulation. Two things differ from training: the frame is portrait
    (FIXTURE_FRAME_PX) and the tile is repeated more often to fill it. The
    frame is then saved as an 8-bit PNG, and everything after
    that starts from the saved pixels, so the browser can reproduce the chain
    exactly: frame PNG -> flatten with the listed corners -> patch PNG ->
    reader -> logits.

    The flatten is done in float64 so the reference patch does not depend on
    float32 rounding.
    """
    directory.mkdir(parents=True)
    direct = cfg["train"]["reader_input"] == "direct"
    sim_cfg = copy.deepcopy(cfg)
    sim_cfg["simulation"]["enabled"] = True
    sim_cfg["simulation"]["frame_px"] = list(FIXTURE_FRAME_PX)
    repeat = max(int(cfg["surface"]["repeat"]), FIXTURE_SURFACE_REPEAT)
    rng = np.random.default_rng(seed)
    torch.manual_seed(seed + 1)
    strengths = np.linspace(0.2, 1.0, count) if count > 1 else np.array([1.0])
    records = []
    for index, strength in enumerate(strengths, start=1):
        tile = from_uint8(procedural_image(rng, TILE_PX))
        embedded = torch.randint(0, 2, (1, MESSAGE_BITS)).float()
        marked = (tile + models.embedder(tile, embedded)).clamp(0.0, 1.0)
        surface = wrap_surface(marked, repeat)
        sim = simulate(surface, sim_cfg, float(strength), direct=direct)

        frame_pixels = to_uint8(sim.frame[0])
        frame = from_uint8(frame_pixels)
        height, width = frame.shape[-2:]
        if direct:
            top, left = (height - TILE_PX) // 2, (width - TILE_PX) // 2
            corners = torch.tensor(
                [[left, top], [left + TILE_PX, top], [left + TILE_PX, top + TILE_PX], [left, top + TILE_PX]],
                dtype=torch.float64,
            )
            patch = center_crop(frame, TILE_PX)
        else:
            # True corners of one tile-sized square of the surface, no jitter.
            # Rounded first, so the numbers in the JSON are the numbers used.
            _, exact = flatten_random_patch(frame, sim.homography, TILE_PX, corner_jitter_px=0.0)
            corners = (exact[0].double() * 1000.0).round() / 1000.0
            patch = flatten_from_corners(frame.double(), corners.unsqueeze(0), TILE_PX)
        patch_pixels = to_uint8(patch[0])

        name = f"{index:02d}"
        Image.fromarray(frame_pixels).save(directory / f"{name}_frame.png")
        Image.fromarray(patch_pixels).save(directory / f"{name}_patch.png")
        records.append(
            {
                "name": name,
                "frame": frame,
                "reader_input": from_uint8(patch_pixels),
                "json": {
                    "frame": f"{name}_frame.png",
                    "frame_size": [width, height],
                    "corners": [[round(float(x), 3), round(float(y), 3)] for x, y in corners.tolist()],
                    "patch": f"{name}_patch.png",
                    "simulation_strength": round(float(strength), 3),
                    "embedded_bits": [int(b) for b in embedded[0].tolist()],
                },
            }
        )
    return records


# -- ONNX export and check ------------------------------------------------------


@dataclass
class ModelSpec:
    name: str
    module: torch.nn.Module
    examples: dict[str, torch.Tensor]  # input name -> example input, in the order forward() takes them
    output_name: str
    input_docs: dict[str, dict]
    output_doc: dict


class MarkedTile(torch.nn.Module):
    """What embedder.onnx computes: (tile, bits) -> the marked tile, at the strength the embedder was trained at."""

    def __init__(self, embedder: torch.nn.Module):
        super().__init__()
        self.embedder = embedder

    def forward(self, tile: torch.Tensor, bits: torch.Tensor) -> torch.Tensor:
        return (tile + self.embedder(tile, bits)).clamp(0.0, 1.0)


def model_specs(models: Models, cfg: dict) -> list[ModelSpec]:
    if cfg["train"]["reader_input"] == "flattened":
        content = (
            "One flattened patch: a square of the surface exactly one tile period on a side, upright, "
            "starting anywhere within the tile pattern. Made by the flatten step below."
        )
    else:
        content = "The centre crop of the camera frame, not flattened. See center_crop below."
    specs = [
        ModelSpec(
            name="reader",
            module=models.reader,
            examples={"image": torch.rand(1, 3, TILE_PX, TILE_PX)},
            output_name="logits",
            input_docs={"image": {"content": content}},
            output_doc={
                "content": (
                    "One number per message bit. logits[0][i] belongs to Message index i of "
                    "/docs/message-format.md. Bit i is 1 when the number is greater than 0, else 0."
                ),
                "range": "any real number",
            },
        )
    ]
    if models.locator is not None:
        frame_w, frame_h = frame_size(cfg)
        specs.append(
            ModelSpec(
                name="locator",
                module=models.locator,
                examples={"frame": torch.rand(1, 3, frame_h, frame_w)},
                output_name="corners",
                input_docs={"frame": {"content": "One camera frame."}},
                output_doc={
                    "content": (
                        "Four corners of one tile-sized square of the surface, as (x, y) in pixels of "
                        "the input frame. They go straight into the flatten step."
                    ),
                    "corner_order": CORNER_ORDER,
                    "coordinates": COORDINATES,
                    "range": "frame pixels; a corner may lie outside the frame",
                },
            )
        )
    return specs


def embedder_spec(models: Models) -> ModelSpec:
    return ModelSpec(
        name="embedder",
        module=MarkedTile(models.embedder).eval(),
        examples={"tile": torch.rand(1, 3, TILE_PX, TILE_PX), "bits": torch.randint(0, 2, (1, MESSAGE_BITS)).float()},
        output_name="marked",
        input_docs={
            "tile": {
                **IMAGE_INPUT,
                "content": (
                    "One tile of the artwork, TILE_PX pixels on a side, at the print scale of embedding.px_per_mm. "
                    "Not marked yet."
                ),
            },
            "bits": {
                "layout": "[batch, bit]",
                "values": "0.0 or 1.0",
                "content": (
                    "The message. bits[0][i] is Message index i of /docs/message-format.md: the 64 bits the "
                    "message codec gives for a Product_ID, error correction and checksum included."
                ),
            },
        },
        output_doc={
            **{k: IMAGE_INPUT[k] for k in ("layout", "channel_order", "range")},
            "content": (
                "The same tile with the mark added, already limited to the range. Multiply by 255 and round "
                "to get the 8-bit tile to print."
            ),
            "to_8_bit": "round(value * 255)",
        },
    )


def export_onnx(spec: ModelSpec, path: Path) -> dict:
    """Export one model to a single ONNX file and return what the file declares."""
    import onnx

    torch.onnx.export(
        spec.module,
        tuple(spec.examples.values()),
        str(path),
        input_names=list(spec.examples),
        output_names=[spec.output_name],
        opset_version=OPSET,
        dynamo=True,
        external_data=False,  # ONNX Runtime Web loads one file
        verbose=False,
    )
    model = onnx.load(str(path), load_external_data=False)
    onnx.checker.check_model(model)

    def describe(value) -> dict:
        dims = [d.dim_value if d.HasField("dim_value") else d.dim_param for d in value.type.tensor_type.shape.dim]
        return {"name": value.name, "shape": dims, "dtype": onnx.helper.tensor_dtype_to_np_dtype(value.type.tensor_type.elem_type).name}

    declared_in = [describe(value) for value in model.graph.input]
    (output,) = model.graph.output
    declared_out = describe(output)
    if [d["name"] for d in declared_in] != list(spec.examples) or declared_out["name"] != spec.output_name:
        raise SystemExit(f"{path.name}: the exporter renamed an input or output: {declared_in}, {declared_out}")
    if any(not isinstance(d, int) for value in [*declared_in, declared_out] for d in value["shape"]):
        raise SystemExit(f"{path.name}: expected fixed shapes, got {declared_in}, {declared_out}")
    external = [t.name for t in model.graph.initializer if t.data_location == onnx.TensorProto.EXTERNAL]
    if external or model.functions:
        raise SystemExit(f"{path.name}: not self-contained (external data: {external}, functions: {len(model.functions)})")
    domains = {n.domain or "ai.onnx" for n in model.graph.node}
    if domains != {"ai.onnx"}:
        raise SystemExit(f"{path.name}: uses operators outside the standard ONNX set: {sorted(domains)}")
    operators = collections.Counter(n.op_type for n in model.graph.node)
    opset = {o.domain or "ai.onnx": o.version for o in model.opset_import}
    return {
        "inputs": declared_in,
        "output": declared_out,
        "opset": opset["ai.onnx"],
        "operators": dict(sorted(operators.items())),
    }


@torch.no_grad()
def compare_with_pytorch(spec: ModelSpec, path: Path, inputs: dict[str, torch.Tensor]) -> tuple[list[dict], dict[str, np.ndarray]]:
    """Run a one-input ONNX file in ONNX Runtime and PyTorch on the same inputs."""
    import onnxruntime as ort

    (input_name,) = spec.examples
    session = ort.InferenceSession(str(path), providers=["CPUExecutionProvider"])
    rows, reference = [], {}
    for label, x in inputs.items():
        want = spec.module(x).numpy()
        got = session.run([spec.output_name], {input_name: x.numpy()})[0]
        reference[label] = want
        row = {
            "input": label,
            "max_abs_diff": float(np.abs(got - want).max()),
            "largest_output": float(np.abs(want).max()),
        }
        if spec.name == "reader":
            row["bits_equal"] = int(((got > 0) == (want > 0)).sum())
        rows.append(row)
    return rows, reference


# -- a reader taken from an earlier bundle ----------------------------------------------

# What a bundle that reuses a reader must say exactly as the bundle the reader came from.
SAME_AS_READER_BUNDLE = (
    "trained", "checkpoint_step", "reader_input", "MESSAGE_BITS", "TILE_PX",
    "flatten", "center_crop", "camera", "reading", "bits", "fixtures",
)


@torch.no_grad()
def reuse_reader(source: Path, bundle: Path, models: Models) -> tuple[dict, dict]:
    """Copy reader.onnx and fixtures/ from the bundle ``source`` into ``bundle``, byte for byte.

    A re-export with another torch version gives a reader.onnx that computes the same numbers but is
    not the same file, and the app checks the file's sha256. So a bundle that only adds a model keeps
    the reader it already serves. Checked here: the copy has the sha256 its contract states, and it is
    this checkpoint's reader (ONNX Runtime on the source's fixture patches against the checkpoint's
    PyTorch reader, within TOLERANCE).

    Returns (the source bundle's contract, the ``reader_from`` block for the new contract).
    """
    import onnxruntime as ort

    contract = json.loads((source / "contract.json").read_text(encoding="utf-8"))
    entry = contract["models"]["reader"]
    if contract["models"].get("locator") is not None:
        raise SystemExit(f"{source} has a locator; --reader-from copies the reader only")
    fixtures = contract["fixtures"]
    shutil.copy2(source / entry["file"], bundle / entry["file"])
    shutil.copytree(source / fixtures["directory"], bundle / fixtures["directory"])
    if sha256(bundle / entry["file"]) != entry["sha256"]:
        raise SystemExit(f"{source / entry['file']} does not have the sha256 its contract.json states")

    session = ort.InferenceSession(str(bundle / entry["file"]), providers=["CPUExecutionProvider"])
    worst = 0.0
    for name in fixtures["names"]:
        fixture = json.loads((bundle / fixtures["directory"] / f"{name}.json").read_text(encoding="utf-8"))
        patch = from_uint8(np.array(Image.open(bundle / fixtures["directory"] / fixture["patch"]).convert("RGB")))
        got = session.run([entry["output"]["name"]], {entry["input"]["name"]: patch.numpy()})[0]
        worst = max(worst, float(np.abs(got - models.reader(patch).numpy()).max()))
    if worst > TOLERANCE:
        raise SystemExit(
            f"{source / entry['file']} is not this checkpoint's reader: on its own fixtures it differs from the "
            f"checkpoint by {worst:.3e}, more than {TOLERANCE:g}. No contract.json written; do not use {bundle}."
        )
    print(f"\n{entry['file']} and {fixtures['directory']}/ copied from {source.name}, sha256 {entry['sha256'][:12]}... as its contract states")
    print(f"  against this checkpoint's reader in PyTorch, on its {len(fixtures['names'])} fixture patches: worst difference {worst:.3e}  PASS")
    return contract, {
        "bundle_id": contract["bundle_id"],
        "files": f"{entry['file']} and {fixtures['directory']}/ are that bundle's files, byte for byte",
        "why": "a re-export gives a file that computes the same numbers but has another sha256",
        "git_commit": contract["git_commit"],
        "created": contract["created"],
        "exported_with": contract["exported_with"],
        "max_abs_diff_against_this_checkpoint": worst,
        "verification": "verification.reader is that bundle's own; the line above is this export's check on the copied file",
    }


# -- the embedder -------------------------------------------------------------------


def levels(image: np.ndarray) -> np.ndarray:
    """0..1 floats -> whole 8-bit levels (contract: round(value * 255)), as integers that can be subtracted."""
    return np.rint(np.clip(image, 0.0, 1.0) * 255.0).astype(np.int16)


@torch.no_grad()
def add_embedder(models: Models, bundle: Path, reader_entry: dict, seed: int, checkpoint: Path) -> tuple[dict, dict, dict]:
    """Export embedder.onnx into the bundle, check it and write its fixtures.

    The check, on EMBEDDER_HELDOUT held-out generated labels (labelgen.ACCEPTANCE_SEEDS, one tile each,
    each with the message of a different Product_ID) and on the fixture tiles: the ONNX output against
    PyTorch, and the bundle's reader.onnx reading both marked tiles after rounding to 8 bits, with nothing
    in between (no print, no camera). It passes when the outputs are within TOLERANCE and the reader gets
    the same number of wrong bits from every ONNX-marked tile as from its PyTorch-marked tile.

    Whether a tile decodes (at most MAX_WRONG wrong among its first 63 bits, what the error correction
    repairs) is recorded, not required: the model does not decode every tile on one clean read. That base
    rate is measured on all the held-out acceptance tiles and goes into the contract.

    Returns (models.embedder, verification.embedder, embedder_fixtures) for the contract. If the export
    fails, the check fails or the whole-label fixture does not come out within its tolerance,
    embedder.onnx and its fixtures are removed and the script stops before contract.json is written.
    """
    import onnxruntime as ort

    from labelgen import ACCEPTANCE_SEEDS, render_tile

    spec = embedder_spec(models)
    path = bundle / f"{spec.name}.onnx"
    fixture_dir = bundle / EMBEDDER_FIXTURE_DIR

    def stop(reason: str):
        path.unlink(missing_ok=True)
        shutil.rmtree(fixture_dir, ignore_errors=True)
        raise SystemExit(f"\n{path.name} was not added: {reason}. No contract.json written; do not use {bundle}.")

    try:
        declared = export_onnx(spec, path)
    except (Exception, SystemExit) as exc:
        stop(f"the export failed ({type(exc).__name__}: {exc})")

    embedder = ort.InferenceSession(str(path), providers=["CPUExecutionProvider"])
    reader = ort.InferenceSession(str(bundle / reader_entry["file"]), providers=["CPUExecutionProvider"])
    reader_in, reader_out = reader_entry["input"]["name"], reader_entry["output"]["name"]

    def read(pixels: np.ndarray, message: list[int]) -> int:
        """Wrong bits among the first 63 when reader.onnx reads these 8-bit levels (1,3,H,W)."""
        logits = reader.run([reader_out], {reader_in: (pixels / 255.0).astype(np.float32)})[0][0]
        return wrong_bits([int(v > 0) for v in logits], message)

    def mark(tile_pixels: np.ndarray, message: list[int]) -> np.ndarray:
        """embedder.onnx on one (384,384,3) uint8 tile: the raw output, (1,3,384,384) float32."""
        feeds = {"tile": from_uint8(tile_pixels).numpy(), "bits": np.array([message], dtype=np.float32)}
        return embedder.run([spec.output_name], feeds)[0]

    def check(tile_pixels: np.ndarray, product_id: int) -> tuple[dict, np.ndarray]:
        message = encode_message(product_id)
        tile, bits = from_uint8(tile_pixels), torch.tensor([message], dtype=torch.float32)
        want = spec.module(tile, bits).numpy()
        got = mark(tile_pixels, message)
        want8, got8 = levels(want), levels(got)
        row = {
            "product_id": product_id,
            "max_abs_diff": float(np.abs(got - want).max()),
            "max_abs_diff_levels": int(np.abs(got8 - want8).max()),
            "values_differing": int((got8 != want8).sum()),
            "values": int(got8.size),
            "wrong_bits_of_63": read(got8, message),
            "wrong_bits_of_63_pytorch_marked": read(want8, message),
            "wrong_bits_of_63_unmarked": read(levels(tile.numpy()), message),
            "psnr_db": float(-10.0 * np.log10(np.mean((want8 - levels(tile.numpy())).astype(np.float64) ** 2) / 255.0**2)),
        }
        return row, want8

    rng = np.random.default_rng(seed + 3)
    heldout = []
    for label_seed in ACCEPTANCE_SEEDS[:EMBEDDER_HELDOUT]:
        row, _ = check(render_tile(int(label_seed)), int(rng.integers(1, 2**32)))
        heldout.append({"labelgen_seed": int(label_seed), **row})

    # The base rate: every held-out acceptance tile, marked by the ONNX file and read once. The first
    # EMBEDDER_HELDOUT are the rows above; the rest need no PyTorch run.
    clean_wrong = {row["labelgen_seed"]: row["wrong_bits_of_63"] for row in heldout}
    for label_seed in ACCEPTANCE_SEEDS[EMBEDDER_HELDOUT:]:
        message = encode_message(int(rng.integers(1, 2**32)))
        clean_wrong[int(label_seed)] = read(levels(mark(render_tile(int(label_seed)), message)), message)
    counts = np.array(list(clean_wrong.values()))
    clean_read = {
        "what": (
            f"every held-out acceptance tile (labelgen.py seeds {min(clean_wrong)} to {max(clean_wrong)}), each marked by "
            f"{path.name} with a different Product_ID's message, rounded to 8 bits and read once by {reader_entry['file']}: "
            "no print, no camera, no averaging"
        ),
        "tiles": int(counts.size),
        "decoded": int((counts <= MAX_WRONG).sum()),
        "decoded_means": f"at most {MAX_WRONG} wrong among the first 63 bits, which the error correction repairs",
        "no_wrong_bit": int((counts == 0).sum()),
        "mean_wrong_bits": round(float(counts.mean()), 3),
        "wrong_bits_histogram": {str(k): int((counts == k).sum()) for k in sorted(set(counts.tolist()))},
        "undecoded_labelgen_seeds": [s for s, w in clean_wrong.items() if w > MAX_WRONG],
    }

    fixture_dir.mkdir()
    fixtures = []
    for index, (product_id, label_seed) in enumerate(EMBEDDER_FIXTURES.items(), start=1):
        name = f"{index:02d}"
        tile_pixels = render_tile(label_seed)
        row, want8 = check(tile_pixels, product_id)
        Image.fromarray(tile_pixels).save(fixture_dir / f"{name}_tile.png")
        Image.fromarray(want8[0].transpose(1, 2, 0).astype(np.uint8)).save(fixture_dir / f"{name}_marked.png")
        write_json(fixture_dir / f"{name}.json", {
            "tile": f"{name}_tile.png",
            "marked": f"{name}_marked.png",
            "product_id": product_id,
            "bits": encode_message(product_id),
            "labelgen_seed": label_seed,
            "tolerance": {
                "max_abs_diff_levels": EMBEDDER_TOLERANCE_MAX_LEVELS,
                "max_share_of_values_differing": EMBEDDER_TOLERANCE_MAX_SHARE,
            },
            "onnxruntime_cpu": {k: row[k] for k in ("max_abs_diff", "max_abs_diff_levels", "values_differing", "values")},
            "reader_wrong_bits_of_63": row["wrong_bits_of_63_pytorch_marked"],
            "psnr_db": round(row["psnr_db"], 2),
        })
        fixtures.append({"fixture": name, "labelgen_seed": label_seed, **row})

    rows = heldout + fixtures
    worst = max(row["max_abs_diff"] for row in rows)
    unequal = [row for row in rows if row["wrong_bits_of_63"] != row["wrong_bits_of_63_pytorch_marked"]]
    print(f"\n{path.name}: ONNX Runtime against PyTorch, tolerance {TOLERANCE:g} (0..1 scale), and {reader_entry['file']} reading the ONNX-marked tile")
    print("  tile          Product_ID   max |difference|   in levels   values off   wrong of 63: ONNX-marked  PyTorch-marked  unmarked   PSNR")
    for row in rows:
        label = f"fixture {row['fixture']}" if "fixture" in row else f"label {row['labelgen_seed']:<3d}"
        print(
            f"  {label:12s}  {row['product_id']:>10d}   {row['max_abs_diff']:.3e}          {row['max_abs_diff_levels']:d}        "
            f"{row['values_differing']:>6d}       {row['wrong_bits_of_63']:>10d}  {row['wrong_bits_of_63_pytorch_marked']:>14d}  "
            f"{row['wrong_bits_of_63_unmarked']:>8d}   {row['psnr_db']:.1f} dB"
        )
    decoded = sum(r["wrong_bits_of_63"] <= MAX_WRONG for r in heldout)
    print(
        f"  worst difference {worst:.3e} ({worst * 255.0:.4f} levels); {len(rows) - len(unequal)} of {len(rows)} tiles read "
        f"the same number of wrong bits ONNX-marked as PyTorch-marked; {decoded} of {len(heldout)} held-out tiles decode "
        f"(at most {MAX_WRONG} wrong of 63), {sum(r['wrong_bits_of_63'] == 0 for r in heldout)} with no wrong bit"
    )
    print(
        f"  clean single read, all {clean_read['tiles']} held-out tiles: {clean_read['decoded']} decode, "
        f"{clean_read['no_wrong_bit']} with no wrong bit, mean {clean_read['mean_wrong_bits']} wrong; "
        f"not decoded: seeds {clean_read['undecoded_labelgen_seeds']}"
    )
    if worst > TOLERANCE:
        stop(f"ONNX and PyTorch differ by {worst:.3e}, more than {TOLERANCE:g}")
    if unequal:
        stop(f"{len(unequal)} ONNX-marked tile(s) do not read as their PyTorch-marked tile does: " + ", ".join(
            f"{'fixture ' + r['fixture'] if 'fixture' in r else 'label ' + str(r['labelgen_seed'])} "
            f"({r['wrong_bits_of_63']} wrong against {r['wrong_bits_of_63_pytorch_marked']})"
            for r in unequal))

    try:
        whole_label = whole_label_fixture(fixture_dir / WHOLE_LABEL_DIR, mark, checkpoint, models.embedder.alpha)
    except (Exception, SystemExit) as exc:
        stop(f"the whole-label fixture failed ({type(exc).__name__}: {exc})")
    print(
        f"  whole label ({whole_label['artwork_size'][0]} x {whole_label['artwork_size'][1]} px artwork, "
        f"{whole_label['embedder_runs']} runs): against make_label.py's label, largest difference "
        f"{whole_label['onnxruntime_cpu']['max_abs_diff_levels']} level(s), "
        f"{whole_label['onnxruntime_cpu']['values_differing']} of {whole_label['onnxruntime_cpu']['values']} values differ; "
        f"make_label.py's self-check {whole_label['selfcheck_share']:.3f}"
    )
    print("  PASS")

    by_name = {d["name"]: d for d in declared["inputs"]}
    entry = {
        "file": path.name,
        "bytes": path.stat().st_size,
        "sha256": sha256(path),
        "opset": declared["opset"],
        "operators": declared["operators"],
        "inputs": [{**by_name[name], **spec.input_docs[name]} for name in spec.examples],
        "output": {**declared["output"], **spec.output_doc},
        "strength": models.embedder.alpha,
        "strength_means": "the trained mark strength (alpha); it is fixed inside the file",
    }
    verification = {
        "passed": True,
        "max_abs_diff": worst,
        "max_abs_diff_unit": "the 0..1 pixel scale; times 255 for 8-bit levels",
        "pass_rule": (
            f"the ONNX output is within {TOLERANCE:g} of PyTorch's, and {reader_entry['file']} reads the same number of "
            "wrong bits (first 63) from every ONNX-marked tile as from its PyTorch-marked tile, each rounded to 8 bits "
            "and read once with nothing in between. Whether a tile decodes is recorded, not required: see clean_single_read"
        ),
        "heldout_tiles": len(heldout),
        "heldout_tiles_reading_as_pytorch_marked": len(heldout),
        "heldout_tiles_decoded": decoded,
        "heldout_tiles_from": f"labelgen.py held-out seeds {heldout[0]['labelgen_seed']} to {heldout[-1]['labelgen_seed']}, one tile each, each with a different Product_ID's message",
        "clean_single_read": clean_read,
        "inputs": rows,
    }
    fixtures_block = {
        "directory": EMBEDDER_FIXTURE_DIR,
        "names": [row["fixture"] for row in fixtures],
        "files_per_fixture": ["<name>_tile.png", "<name>_marked.png", "<name>.json"],
        "expected_values_from": "PyTorch, reading <name>_tile.png as 8-bit RGB divided by 255, the output rounded to 8 bits",
        "bits_follow_message_format": True,
        "tiles_from": "generated labels (labelgen.py, held-out seeds); no dataset, no customer picture",
        "tolerance": {
            "max_abs_diff_levels": EMBEDDER_TOLERANCE_MAX_LEVELS,
            "max_share_of_values_differing": EMBEDDER_TOLERANCE_MAX_SHARE,
            "means": (
                "round your output to 8 bits and compare with <name>_marked.png: no value may be more than "
                f"max_abs_diff_levels away, and at most max_share_of_values_differing of the {3 * TILE_PX * TILE_PX:,} "
                "values may differ at all"
            ),
        },
        "whole_label": whole_label,
    }
    return entry, verification, fixtures_block


def whole_label_fixture(directory: Path, mark, checkpoint: Path, alpha: float) -> dict:
    """One whole label made by make_label.py, as a fixture: artwork.png, label.png, label.json, fixture.json.

    The artwork is a generated label (held out) already at the label's artwork size, so make_label.py
    does not resample it and artwork.png -> label.png is only: mark tile by tile, paste, draw the corner
    markers. label.png and label.json are make_label.build_label's own output for the first Product_ID
    of EMBEDDER_FIXTURES. ``mark(tile uint8, message) -> (1,3,T,T) float`` is embedder.onnx; the artwork
    is marked with it tile by tile, the way the app will, and compared with label.png inside the fixture
    tolerance. Returns the fixture's entry for the contract (also written as fixture.json).
    """
    import contextlib
    import io
    import tempfile

    from label_layout import PX_PER_MM, Layout
    from labelgen import build_label as generate_label, render_label
    from make_label import DEFAULT_CONFIG, TAG_PX, build_label, fit_artwork

    product_id, label_seed = next(iter(EMBEDDER_FIXTURES.items()))
    message = encode_message(product_id)
    layout = Layout(WHOLE_LABEL_ARTWORK_MM)
    artwork, _ = fit_artwork(Image.fromarray(render_label(generate_label(label_seed), 1300)), layout.artwork_mm)
    directory.mkdir()
    artwork.save(directory / "artwork.png")
    with tempfile.TemporaryDirectory() as tmp:
        with contextlib.redirect_stdout(io.StringIO()):
            info = build_label(artwork, product_id, f"Product {product_id}", Path(tmp), Path(checkpoint),
                               HERE / DEFAULT_CONFIG, artwork_mm=layout.artwork_mm, alpha=alpha)
        for name in ("label.png", "label.json"):
            shutil.copy(Path(tmp) / name, directory / name)
    if info["source_scale"] != 1.0:
        raise SystemExit(f"make_label.py resampled the artwork (scale {info['source_scale']}); the fixture needs it untouched")

    art = np.array(artwork)
    height, width = art.shape[:2]
    rows, cols = -(-height // TILE_PX), -(-width // TILE_PX)
    padded = np.pad(art, ((0, rows * TILE_PX - height), (0, cols * TILE_PX - width), (0, 0)), mode="edge")
    marked = np.zeros((rows * TILE_PX, cols * TILE_PX, 3), dtype=np.int16)
    for r in range(rows):
        for c in range(cols):
            window = (slice(r * TILE_PX, (r + 1) * TILE_PX), slice(c * TILE_PX, (c + 1) * TILE_PX))
            marked[window] = levels(mark(padded[window], message))[0].transpose(1, 2, 0)
    marked = marked[:height, :width]

    label = np.array(Image.open(directory / "label.png").convert("RGB")).astype(np.int16)
    left, top = (round(v * PX_PER_MM) for v in layout.artwork_origin_mm)
    difference = np.abs(marked - label[top:top + height, left:left + width])
    result = {
        "max_abs_diff_levels": int(difference.max()),
        "values_differing": int((difference > 0).sum()),
        "values": int(difference.size),
    }
    if (result["max_abs_diff_levels"] > EMBEDDER_TOLERANCE_MAX_LEVELS
            or result["values_differing"] > EMBEDDER_TOLERANCE_MAX_SHARE * result["values"]):
        raise SystemExit(f"embedder.onnx, tile by tile, is outside the tolerance against make_label.py's label: {result}")

    entry = {
        "directory": f"{EMBEDDER_FIXTURE_DIR}/{directory.name}",
        "artwork": "artwork.png",
        "artwork_size": [width, height],
        "label": "label.png",
        "label_size": [int(label.shape[1]), int(label.shape[0])],
        "layout": "label.json",
        "size_order": "[width, height]",
        "product_id": product_id,
        "bits": message,
        "labelgen_seed": label_seed,
        "made_by": "training/make_label.py, build_label; label.png and label.json are its files, unchanged",
        "artwork_origin_px": [left, top],
        "squares": [cols, rows],
        "squares_order": "[columns, rows]",
        "embedder_runs": rows * cols,
        "steps": (
            "Mark artwork.png as embedding.whole_label and embedding.edge_tiles say, with bits, and round to 8 bits. "
            "Start from a white picture of label_size, paste the marked artwork with its top left at "
            "artwork_origin_px, and draw the four corner markers."
        ),
        "markers": (
            f"AprilTag 36h11, ids 0 to 3 clockwise from the top left, each drawn {TAG_PX} px square "
            "(OpenCV cv2.aruco.generateImageMarker), centred at label.json's tag_centres_mm times px_per_mm, "
            "its top left at round(centre in px) - " + str(TAG_PX // 2)
        ),
        "tolerance": {
            "inside_artwork": {
                "max_abs_diff_levels": EMBEDDER_TOLERANCE_MAX_LEVELS,
                "max_share_of_values_differing": EMBEDDER_TOLERANCE_MAX_SHARE,
            },
            "outside_artwork": "equal to label.png: white, and the four markers",
        },
        "onnxruntime_cpu": result,
        "selfcheck_share": info["selfcheck_share"],
        "selfcheck_means": (
            f"make_label.py's own check of this label: the share of {info['selfcheck_scans']} simulated scans "
            "(3 frames averaged, each whole tile) that read with at most 4 wrong bits"
        ),
    }
    write_json(directory / "fixture.json", entry)
    return entry


def embedding_contract(cfg: dict, models: Models, clean_read: dict) -> dict:
    """How a whole label is marked with embedder.onnx. Reference: calibration_sheet.mark_label, make_label.build_label."""
    tile_mm = float((cfg.get("demo") or {}).get("tile_mm", 50))
    px_per_mm = TILE_PX / tile_mm
    return {
        "passes_per_label": "one embedder run per tile of the label; see whole_label",
        "clean_single_read": {
            "decoded": clean_read["decoded"],
            "tiles": clean_read["tiles"],
            "means": (
                "the measured base rate: of that many held-out tiles marked by embedder.onnx and read once by "
                "reader.onnx with no print and no camera, this many decode. A freshly marked tile that does not "
                "decode on one read is the model's rate, not a wiring mistake; the scanner averages the logits "
                "of a label's tiles and of 3 frames (reading). Details: verification.embedder.clean_single_read"
            ),
        },
        "tile_mm": tile_mm,
        "px_per_mm": px_per_mm,
        "print_dpi": round(px_per_mm * 25.4, 3),
        "scale": "bring the artwork to px_per_mm before marking, and print the marked picture at print_dpi, so one tile prints tile_mm wide",
        "strength": models.embedder.alpha,
        "whole_label": (
            "One embedder run per tile. Cut the artwork into TILE_PX squares starting at its top left, run each "
            "square with the same 64 bits, and put each output back where its square came from. The embedder "
            "looks at the artwork, so the output for one square is not the output for another: do not repeat "
            "one marked tile over the label."
        ),
        "edge_tiles": (
            "Where the artwork ends inside a square, fill the rest of the square by repeating the artwork's "
            "last column and last row, run it, and keep only the part that covers the artwork."
        ),
        "runs_for": "ceil(width / TILE_PX) * ceil(height / TILE_PX) runs for artwork of width x height pixels",
        "bits": "the same 64 bits for every tile of one label",
        "to_8_bit": "round(value * 255)",
        "reference_code": "training/calibration_sheet.py, mark_label; training/make_label.py, build_label",
    }


# -- contract ---------------------------------------------------------------------


def flatten_contract() -> dict:
    return {
        "input": "the camera frame as RGB, and four corners in frame pixels",
        "corner_order": CORNER_ORDER,
        "corner_format": "[x, y]",
        "coordinates": COORDINATES,
        "target_size": [TILE_PX, TILE_PX],
        "target_corners": [[0, 0], [TILE_PX, 0], [TILE_PX, TILE_PX], [0, TILE_PX]],
        "mapping": (
            "Find the homography H (3x3, perspective) that takes the four target_corners to the four "
            "frame corners, in the order listed. For the output pixel in column j, row i, compute "
            "(u, v, w) = H * (j + 0.5, i + 0.5, 1) and read the frame at (x, y) = (u / w, v / w)."
        ),
        "interpolation": "bilinear",
        "interpolation_detail": (
            "Blend the four frame pixels whose centres surround (x, y): with fx = x - 0.5 and "
            "fy = y - 0.5, the columns are floor(fx) and floor(fx) + 1 with weights 1 - frac(fx) and "
            "frac(fx), and the same for rows. No smoothing or mipmapping before sampling."
        ),
        "outside_frame": "pixels outside the frame count as 0 (black)",
        "colour": "no colour conversion; sample the 8-bit RGB values as they are",
        "output": (
            "float values; divide by 255 to get the reader input. In use, do not round. When checking against "
            "a fixture, round to whole 8-bit levels first: the expected logits come from the 8-bit patch."
        ),
        "reference_code": "training/geometry.py, flatten_from_corners",
    }


def crop_contract(cfg: dict) -> dict:
    d = cfg["simulation"]["direct"]
    low, high = direct_scale_range(cfg)
    return {
        "size": [TILE_PX, TILE_PX],
        "position": "centred: left = (frame width - size) // 2, top = (frame height - size) // 2",
        "resampling": "none; the crop copies frame pixels",
        "trained_rotation_deg": d["rotation_deg"],
        "trained_rotation_near_right_angles_deg": d.get("rotation_near_right_angles_deg"),
        "trained_px_per_tile": [round(low * TILE_PX), round(high * TILE_PX)],
        "trained_px_per_tile_means": "width of one printed tile in the crop, in pixels, seen straight on",
        "trained_scale": [round(low, 4), round(high, 4)],
        "simulated_frame_px": [TILE_PX, TILE_PX],
        "simulated_frame_px_order": "[width, height]",
        "simulated_frame_is": "the crop itself: training draws only the square the reader is given",
    }


def camera_contract(cfg: dict, models: Models) -> dict | None:
    """The camera the models were trained for, and the band the code started in."""
    camera = camera_summary(cfg)
    if camera is None:
        return None
    band = models.band
    camera["starting_band"] = {
        "cycles_per_tile": [round(band.low_cycles, 1), round(band.high_cycles, 1)],
        "grating_step": band.grating_step,
        "camera_px_per_cycle_of_highest": (
            None if band.px_per_cycle_low is None
            else [round(band.px_per_cycle_low, 2), round(band.px_per_cycle_high, 2)]
        ),
        "note": "where training starts; the trained code is free to sit elsewhere",
    }
    return camera


def reading_contract() -> dict:
    """How the reader's output is meant to be used: acceptance reads 3 correlated frames averaged."""
    return {
        "frames_averaged": 3,
        "frames_averaged_means": "average the reader's logits over the last 3 frames of one scan, then read the bits",
        "scan_distance_cm": [19, 28],
        "scan_distance_means": "phone to print; the trained camera range (camera.trained_px_per_tile) is this distance on the measured phone",
    }


def build_contract(
    bundle_id: str, repo: dict, source: dict, cfg: dict, models: Models, model_entries: dict,
    fixture_names: list[str], checks: dict, embedder_fixtures: dict | None = None,
) -> dict:
    import onnx
    import onnxruntime as ort

    flattened = cfg["train"]["reader_input"] == "flattened"
    return {
        "contract_version": CONTRACT_VERSION,
        "bundle_id": bundle_id,
        "created": datetime.datetime.now().astimezone().isoformat(timespec="seconds"),
        "git_commit": repo["commit"],
        "git_dirty": repo["dirty"],
        "trained": source["trained"],
        "checkpoint_step": source["checkpoint_step"],
        "reader_input": cfg["train"]["reader_input"],
        "MESSAGE_BITS": MESSAGE_BITS,
        "TILE_PX": TILE_PX,
        "models": model_entries,
        "flatten": flatten_contract() if flattened else None,
        "center_crop": None if flattened else crop_contract(cfg),
        "camera": camera_contract(cfg, models),
        "reading": reading_contract(),
        "embedding": (
            embedding_contract(cfg, models, checks["embedder"]["clean_single_read"]) if model_entries.get("embedder") else None
        ),
        "bits": {
            "rule": "bit i = 1 if logits[i] > 0 else 0",
            "order": "index i is Message index i in /docs/message-format.md",
            "decoding": "error correction and checksum are not part of the models; see /docs/message-format.md",
        },
        "fixtures": {
            "directory": "fixtures",
            "names": fixture_names,
            "files_per_fixture": ["<name>_frame.png", "<name>_patch.png", "<name>.json"],
            "expected_values_from": "PyTorch, reading <name>_patch.png as 8-bit RGB divided by 255",
            "compare": "the logits, not only the bits; /docs/model-contract.md says how closely",
            "embedded_bits_follow_message_format": False,
            "frames_from": "generated images put through the training simulation; no camera, no dataset",
            "frame_size": list(FIXTURE_FRAME_PX) if flattened else [TILE_PX, TILE_PX],
            "frame_size_order": "[width, height]",
            "frame_is": (
                "a portrait window onto the surface at TILE_PX pixels per tile, in the 9:16 shape of the "
                "camera stream but not at its size; a real frame is camera.stream_px"
                if flattened
                else "the TILE_PX square the reader is given, in camera pixels; it stands for the centre of a real frame"
            ),
        },
        "embedder_fixtures": embedder_fixtures,
        "verification": {
            "what": "each ONNX file run in ONNX Runtime (CPU) against PyTorch (CPU, float32) on the same inputs",
            "tolerance": TOLERANCE,
            **checks,
        },
        "exported_with": {
            "torch": torch.__version__,
            "onnx": onnx.__version__,
            "onnxruntime": ort.__version__,
        },
    }


# -- main -------------------------------------------------------------------------


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    source = parser.add_mutually_exclusive_group(required=True)
    source.add_argument("checkpoint", nargs="?", help="checkpoint file written by train.py")
    source.add_argument("--untrained", action="store_true", help="random weights; for wiring the browser only")
    parser.add_argument("--config", default=str(HERE / "configs" / "default.yaml"), help="config for --untrained")
    parser.add_argument("--set", dest="overrides", action="append", default=[], metavar="KEY=VALUE",
                        help="config override for --untrained, e.g. --set train.reader_input=direct")
    parser.add_argument("--out", default=str(HERE / "export"), help="folder the bundle folder is created in")
    parser.add_argument("--fixtures", type=int, default=5, help="number of fixture frames")
    parser.add_argument("--seed", type=int, default=0, help="seed for the fixtures and for --untrained weights")
    parser.add_argument("--embedder", action="store_true",
                        help="also export embedder.onnx and its fixtures, after checking it on held-out labels")
    parser.add_argument("--reader-from", metavar="BUNDLE",
                        help="copy reader.onnx and fixtures/ from this bundle folder byte for byte instead of exporting them again")
    args = parser.parse_args()
    if (args.embedder or args.reader_from) and args.untrained:
        raise SystemExit("--embedder and --reader-from need a checkpoint: their checks compare against its models")
    # The ONNX exporter prints characters a Windows console code page cannot encode.
    for stream in (sys.stdout, sys.stderr):
        stream.reconfigure(encoding="utf-8", errors="replace")

    repo = git_state()
    bundle_id = f"{datetime.date.today():%Y%m%d}-{repo['short']}"
    bundle = Path(args.out) / bundle_id
    models, cfg, source = load_models(args)
    check_demo(cfg)
    reader_source = Path(args.reader_from).resolve() if args.reader_from else None
    if reader_source is not None and reader_source == bundle.resolve():
        raise SystemExit(f"--reader-from is the folder this bundle would be written to ({bundle}); a new bundle gets a new folder")
    if bundle.exists():
        print(f"replacing existing {bundle}")
        shutil.rmtree(bundle)
    bundle.mkdir(parents=True)

    model_entries: dict = {"reader": None, "locator": None, "embedder": None}
    checks: dict = {}
    failed = False
    source_contract = reader_from = None
    if reader_source is not None:
        source_contract, reader_from = reuse_reader(reader_source, bundle, models)
        model_entries["reader"] = source_contract["models"]["reader"]
        checks["reader"] = source_contract["verification"]["reader"]
        fixtures, specs = [], []
    else:
        fixtures = make_fixtures(models, cfg, bundle / "fixtures", args.fixtures, args.seed)
        specs = model_specs(models, cfg)
    generator = torch.Generator().manual_seed(args.seed + 2)

    for spec in specs:
        path = bundle / f"{spec.name}.onnx"
        declared = export_onnx(spec, path)
        (input_name,) = spec.examples
        key = "reader_input" if spec.name == "reader" else "frame"
        inputs = {f"fixture {f['name']}": f[key] for f in fixtures}
        for n in range(3):
            inputs[f"random {n + 1}"] = torch.rand(spec.examples[input_name].shape, generator=generator)
        rows, reference = compare_with_pytorch(spec, path, inputs)
        worst = max(row["max_abs_diff"] for row in rows)
        passed = worst <= TOLERANCE
        failed |= not passed
        checks[spec.name] = {"passed": passed, "max_abs_diff": worst, "inputs": rows}

        print(f"\n{path.name}: ONNX Runtime against PyTorch, tolerance {TOLERANCE:g}")
        for row in rows:
            bits = f"   bits equal {row['bits_equal']}/{MESSAGE_BITS}" if "bits_equal" in row else ""
            print(f"  {row['input']:12s} max |difference| {row['max_abs_diff']:.3e}   largest output {row['largest_output']:.3f}{bits}")
        print(f"  {'PASS' if passed else 'FAIL'}: worst difference {worst:.3e}")

        model_entries[spec.name] = {
            "file": path.name,
            "bytes": path.stat().st_size,
            "sha256": sha256(path),
            "opset": declared["opset"],
            "operators": declared["operators"],
            "input": {**declared["inputs"][0], **IMAGE_INPUT, **spec.input_docs[input_name]},
            "output": {**declared["output"], **spec.output_doc},
        }
        for fixture in fixtures:
            want = reference[f"fixture {fixture['name']}"][0]
            if spec.name == "reader":
                bits = [int(v > 0) for v in want]
                embedded = fixture["json"]["embedded_bits"]
                fixture["json"]["logits"] = [float(v) for v in want]
                fixture["json"]["bits"] = bits
                fixture["json"]["bits_equal_to_embedded"] = sum(int(a == b) for a, b in zip(bits, embedded))
            else:
                fixture["json"]["locator_corners"] = [[float(x), float(y)] for x, y in want]

    if failed:
        raise SystemExit(f"\nONNX and PyTorch disagree by more than {TOLERANCE:g}. No contract.json written; do not use {bundle}.")

    embedder_fixtures = None
    if args.embedder:
        model_entries["embedder"], checks["embedder"], embedder_fixtures = add_embedder(
            models, bundle, model_entries["reader"], args.seed, Path(args.checkpoint))

    for fixture in fixtures:
        write_json(bundle / "fixtures" / f"{fixture['name']}.json", fixture["json"])
    fixture_names = source_contract["fixtures"]["names"] if source_contract else [f["name"] for f in fixtures]
    contract = build_contract(
        bundle_id, repo, source, cfg, models, model_entries, fixture_names, checks, embedder_fixtures)
    if source_contract:
        # The reader and its fixtures are another bundle's: everything said about them must be what that bundle says.
        changed = [key for key in SAME_AS_READER_BUNDLE if contract[key] != source_contract[key]]
        if changed:
            raise SystemExit(
                f"\nthis checkpoint's contract differs from {source_contract['bundle_id']}'s in {changed}; "
                f"its reader cannot be reused. No contract.json written; do not use {bundle}."
            )
        contract["reader_from"] = reader_from
    write_json(bundle / "contract.json", contract)

    print(f"\n{bundle}")
    for path in sorted(p for p in bundle.rglob("*") if p.is_file()):
        print(f"  {path.stat().st_size:>10,d}  {path.relative_to(bundle).as_posix()}")
    print(f"\nbundle_id {bundle_id}   trained {source['trained']}   reader_input {cfg['train']['reader_input']}")
    if repo["dirty"]:
        print("note: /training has uncommitted changes, so the commit in the bundle id is not the exact code that made it (git_dirty: true)")


if __name__ == "__main__":
    main()
