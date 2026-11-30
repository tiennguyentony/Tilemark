"""Read the values the Label_Server needs from a bundle's contract.json.

MESSAGE_BITS (64) and TILE_PX (384) are frozen; a contract with other values stops the
server with an error naming the value (Requirement 1.7).
"""

from __future__ import annotations

import json
import math
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

FROZEN_MESSAGE_BITS = 64
FROZEN_TILE_PX = 384


class ContractError(ValueError):
    """contract.json is missing a value, has the wrong type, or breaks a frozen size."""


@dataclass(frozen=True)
class Tolerance:
    max_abs_diff_levels: int
    max_share_of_values_differing: float


@dataclass(frozen=True)
class Contract:
    bundle_id: str
    message_bits: int
    tile_px: int
    px_per_mm: float
    print_dpi: float
    tile_mm: float
    embedder_file: str
    embedder_bytes: int
    embedder_sha256: str
    embedder_tile_input: str
    embedder_bits_input: str
    embedder_output: str
    reader_file: str
    tolerance: Tolerance
    whole_label_tolerance: Tolerance
    raw: dict[str, Any] = field(repr=False, compare=False)


def _get(data: Any, path: str) -> Any:
    node = data
    for key in path.split("."):
        if isinstance(node, list) and key.isdigit() and int(key) < len(node):
            node = node[int(key)]
        elif isinstance(node, dict) and key in node:
            node = node[key]
        else:
            raise ContractError(f"contract.json has no {path}")
    return node


def _int(data: Any, path: str) -> int:
    value = _get(data, path)
    if isinstance(value, bool) or not isinstance(value, int):
        raise ContractError(f"contract.json {path} is {value!r}, must be an integer")
    return value


def _number(data: Any, path: str) -> float:
    value = _get(data, path)
    if isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value):
        raise ContractError(f"contract.json {path} is {value!r}, must be a finite number")
    if value <= 0:
        raise ContractError(f"contract.json {path} is {value!r}, must be greater than 0")
    return float(value)


def _str(data: Any, path: str) -> str:
    value = _get(data, path)
    if not isinstance(value, str) or not value:
        raise ContractError(f"contract.json {path} is {value!r}, must be a non-empty string")
    return value


def _tolerance(data: Any, path: str) -> Tolerance:
    return Tolerance(
        max_abs_diff_levels=_int(data, f"{path}.max_abs_diff_levels"),
        max_share_of_values_differing=_number(data, f"{path}.max_share_of_values_differing"),
    )


def parse_contract(data: Any) -> Contract:
    """Check and pick the values of a parsed contract.json."""
    if not isinstance(data, dict):
        raise ContractError("contract.json is not a JSON object")

    message_bits = _int(data, "MESSAGE_BITS")
    if message_bits != FROZEN_MESSAGE_BITS:
        raise ContractError(f"MESSAGE_BITS is {message_bits}, must be {FROZEN_MESSAGE_BITS}")
    tile_px = _int(data, "TILE_PX")
    if tile_px != FROZEN_TILE_PX:
        raise ContractError(f"TILE_PX is {tile_px}, must be {FROZEN_TILE_PX}")

    px_per_mm = _number(data, "embedding.px_per_mm")
    tile_mm = _number(data, "embedding.tile_mm")
    if not math.isclose(px_per_mm * tile_mm, tile_px, rel_tol=0, abs_tol=1e-6):
        raise ContractError(
            f"embedding.px_per_mm is {px_per_mm}: px_per_mm x tile_mm ({tile_mm}) "
            f"must equal TILE_PX ({tile_px})"
        )

    inputs = _get(data, "models.embedder.inputs")
    if not isinstance(inputs, list) or len(inputs) != 2:
        raise ContractError(f"contract.json models.embedder.inputs is {inputs!r}, must list 2 inputs")

    return Contract(
        bundle_id=_str(data, "bundle_id"),
        message_bits=message_bits,
        tile_px=tile_px,
        px_per_mm=px_per_mm,
        print_dpi=_number(data, "embedding.print_dpi"),
        tile_mm=tile_mm,
        embedder_file=_str(data, "models.embedder.file"),
        embedder_bytes=_int(data, "models.embedder.bytes"),
        embedder_sha256=_str(data, "models.embedder.sha256"),
        embedder_tile_input=_str(data, "models.embedder.inputs.0.name"),
        embedder_bits_input=_str(data, "models.embedder.inputs.1.name"),
        embedder_output=_str(data, "models.embedder.output.name"),
        reader_file=_str(data, "models.reader.file"),
        tolerance=_tolerance(data, "embedder_fixtures.tolerance"),
        whole_label_tolerance=_tolerance(
            data, "embedder_fixtures.whole_label.tolerance.inside_artwork"
        ),
        raw=data,
    )


def load_contract(bundle_dir: Path) -> Contract:
    """Read `<bundle_dir>/contract.json` and check it."""
    path = Path(bundle_dir) / "contract.json"
    try:
        text = path.read_text(encoding="utf-8")
    except OSError as exc:
        raise ContractError(f"cannot read {path}: {exc.strerror or exc}") from exc
    try:
        data = json.loads(text)
    except json.JSONDecodeError as exc:
        raise ContractError(f"{path} is not valid JSON: {exc}") from exc
    return parse_contract(data)
