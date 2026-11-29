"""Check embedder.onnx against contract.json (standard library only).

Run as `python -m app.model_check <bundle_dir>`. The Dockerfile runs it right after copying
the models (Requirement 12.2), and the Label_Server calls `check_embedder` at start-up before
it loads the model (Requirements 1.4, 1.5). Exit code 0 when the file matches, 1 otherwise.

This module imports nothing from the rest of `app`, because the Dockerfile copies it alone.
"""

from __future__ import annotations

import hashlib
import json
import sys
from pathlib import Path
from typing import Any

LFS_POINTER_PREFIX = b"version https://git-lfs.github.com/spec/v1"
_CHUNK = 1024 * 1024


class ModelFileError(Exception):
    """embedder.onnx is missing, an LFS pointer, or differs from the contract."""


def _expected(contract: dict[str, Any]) -> tuple[str, int, str]:
    try:
        embedder = contract["models"]["embedder"]
        name, size, digest = embedder["file"], embedder["bytes"], embedder["sha256"]
    except (KeyError, TypeError) as exc:
        raise ModelFileError(f"contract.json has no models.embedder.{exc.args[0]}") from exc
    if not isinstance(name, str) or not name or "/" in name or "\\" in name:
        raise ModelFileError(f"contract.json models.embedder.file is {name!r}, must be a file name")
    if isinstance(size, bool) or not isinstance(size, int):
        raise ModelFileError(f"contract.json models.embedder.bytes is {size!r}, must be an integer")
    if not isinstance(digest, str) or len(digest) != 64:
        raise ModelFileError(
            f"contract.json models.embedder.sha256 is {digest!r}, must be 64 hex characters"
        )
    return name, size, digest.lower()


def check_embedder(bundle_dir: Path, contract: dict[str, Any]) -> Path:
    """Raise ModelFileError unless the embedder file matches the contract; return its path."""
    name, size, digest = _expected(contract)
    path = Path(bundle_dir) / name
    if not path.is_file():
        raise ModelFileError(f"{path}: file not found")

    with path.open("rb") as f:
        head = f.read(len(LFS_POINTER_PREFIX))
    if head == LFS_POINTER_PREFIX:
        raise ModelFileError(
            f"{path}: {name} is a Git LFS pointer, not the model: "
            "run `git lfs install` and `git lfs pull`, then build again"
        )

    found_size = path.stat().st_size
    if found_size != size:
        raise ModelFileError(f"{path}: bytes expected {size}, found {found_size}")

    sha = hashlib.sha256()
    with path.open("rb") as f:
        while chunk := f.read(_CHUNK):
            sha.update(chunk)
    found_digest = sha.hexdigest()
    if found_digest != digest:
        raise ModelFileError(f"{path}: sha256 expected {digest}, found {found_digest}")
    return path


def read_contract(bundle_dir: Path) -> dict[str, Any]:
    path = Path(bundle_dir) / "contract.json"
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except OSError as exc:
        raise ModelFileError(f"{path}: cannot read ({exc.strerror or exc})") from exc
    except json.JSONDecodeError as exc:
        raise ModelFileError(f"{path}: not valid JSON ({exc})") from exc
    if not isinstance(data, dict):
        raise ModelFileError(f"{path}: not a JSON object")
    return data


def main(argv: list[str] | None = None) -> int:
    args = sys.argv[1:] if argv is None else argv
    if len(args) != 1:
        print("usage: python -m app.model_check <bundle_dir>", file=sys.stderr)
        return 1
    bundle_dir = Path(args[0])
    try:
        path = check_embedder(bundle_dir, read_contract(bundle_dir))
    except ModelFileError as exc:
        print(f"model_check: {exc}", file=sys.stderr)
        return 1
    print(f"model_check: {path} matches models.embedder bytes and sha256")
    return 0


if __name__ == "__main__":
    sys.exit(main())
