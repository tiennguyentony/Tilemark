"""Byte identity of the Server_Model_Copy and the Samples (create-label task 10.4).

Every file listed in `tests/bundle_manifest.json` must exist under
`server/models/20261129-0c5d0ac/` (key `files`) or `server/samples/` (key `samples`) with the
recorded bytes and SHA-256. When the Model_Bundle folder exists (`TILEMARK_BUNDLE_SRC`, default
`../training/export/20261129-0c5d0ac` from `/server`), each copy must also equal its bundle file
byte for byte.

A clone without `git lfs pull` has a small pointer file in place of `embedder.onnx`. That is a
failure here, with the message to run `git lfs pull`, never a skip.
"""

from __future__ import annotations

import hashlib
import json
import os
from pathlib import Path

import pytest

from app.model_check import LFS_POINTER_PREFIX

SERVER_DIR = Path(__file__).resolve().parent.parent
MANIFEST_PATH = SERVER_DIR / "tests" / "bundle_manifest.json"
MANIFEST = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
BUNDLE_ID = MANIFEST["bundle_id"]
MODEL_DIR = SERVER_DIR / "models" / BUNDLE_ID
SAMPLES_DIR = SERVER_DIR / "samples"
DEFAULT_BUNDLE_SRC = SERVER_DIR.parent / "training" / "export" / BUNDLE_ID

_CHUNK = 1024 * 1024

# (copy path, path inside the bundle, bytes, sha256)
COPIES = [
    (MODEL_DIR / f["path"], f["path"], f["bytes"], f["sha256"].lower())
    for f in MANIFEST["files"]
] + [
    (SAMPLES_DIR / f["path"], f["source"], f["bytes"], f["sha256"].lower())
    for f in MANIFEST["samples"]["files"]
]
IDS = [str(copy.relative_to(SERVER_DIR).as_posix()) for copy, *_ in COPIES]


def _require_file(path: Path) -> None:
    if not path.is_file():
        pytest.fail(f"{path}: file not found")
    with path.open("rb") as f:
        head = f.read(len(LFS_POINTER_PREFIX))
    if head == LFS_POINTER_PREFIX:
        pytest.fail(
            f"{path}: is a Git LFS pointer, not the file: run `git lfs install` and `git lfs pull`"
        )


def _sha256(path: Path) -> str:
    sha = hashlib.sha256()
    with path.open("rb") as f:
        while chunk := f.read(_CHUNK):
            sha.update(chunk)
    return sha.hexdigest()


def _same_bytes(a: Path, b: Path) -> bool:
    with a.open("rb") as fa, b.open("rb") as fb:
        while True:
            ca, cb = fa.read(_CHUNK), fb.read(_CHUNK)
            if ca != cb:
                return False
            if not ca:
                return True


def _bundle_src() -> Path | None:
    """The Model_Bundle folder, or None when the default folder is absent.

    An explicit TILEMARK_BUNDLE_SRC that does not exist fails with its path.
    """
    raw = os.environ.get("TILEMARK_BUNDLE_SRC")
    if raw:
        path = Path(raw).resolve()
        if not path.is_dir():
            pytest.fail(f"TILEMARK_BUNDLE_SRC {path}: folder not found")
        return path
    return DEFAULT_BUNDLE_SRC if DEFAULT_BUNDLE_SRC.is_dir() else None


def test_manifest_lists_both_copy_sets():
    assert MANIFEST["target"] == f"server/models/{BUNDLE_ID}"
    assert MANIFEST["samples"]["target"] == "server/samples"
    paths = {f["path"] for f in MANIFEST["files"]}
    assert {"contract.json", "embedder.onnx", "reader.onnx"} <= paths
    sample_paths = {f["path"] for f in MANIFEST["samples"]["files"]}
    assert sample_paths == {
        "sample-1.png",
        "sample_01.png",
        "sample_02.png",
        "sample_03.png",
        "sample_04.png",
        "sample_05.png",
        "manifest.json",
    }


@pytest.mark.parametrize(("copy", "source", "size", "digest"), COPIES, ids=IDS)
def test_copy_has_recorded_bytes_and_sha256(copy, source, size, digest):
    _require_file(copy)
    found_size = copy.stat().st_size
    assert found_size == size, f"{copy}: bytes expected {size}, found {found_size}"
    found_digest = _sha256(copy)
    assert found_digest == digest, f"{copy}: sha256 expected {digest}, found {found_digest}"


@pytest.mark.parametrize(("copy", "source", "size", "digest"), COPIES, ids=IDS)
def test_copy_equals_bundle_file(copy, source, size, digest):
    src_dir = _bundle_src()
    if src_dir is None:
        pytest.skip(f"{DEFAULT_BUNDLE_SRC}: Model_Bundle folder absent; set TILEMARK_BUNDLE_SRC")
    src = src_dir / source
    if not src.is_file():
        pytest.fail(f"{src}: bundle file not found")
    _require_file(copy)
    assert _same_bytes(copy, src), f"{copy}: differs from bundle file {src}"
