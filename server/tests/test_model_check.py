"""Unit tests for `app.model_check` and `app.contract` (create-label task 10.5).

The changed-byte, wrong-size and LFS-pointer cases use a small temp bundle: a fake
`embedder.onnx` of a few KB and a `contract.json` whose `models.embedder.bytes` and `sha256`
describe that fake file. This tests the same code path as the 158 MB model without copying it.
One test checks the real Server_Model_Copy.
"""

from __future__ import annotations

import copy
import hashlib
import json
import re
from pathlib import Path

import pytest

from app import contract as contract_mod
from app import model_check
from app.contract import ContractError, load_contract, parse_contract
from app.model_check import ModelFileError, check_embedder, main, read_contract

SERVER_DIR = Path(__file__).resolve().parent.parent
REAL_BUNDLE = SERVER_DIR / "models" / "20261129-0c5d0ac"
REAL_CONTRACT = json.loads((REAL_BUNDLE / "contract.json").read_text(encoding="utf-8"))

FAKE_MODEL = bytes(range(256)) * 16  # 4096 bytes


def _fake_bundle(root: Path, data: bytes = FAKE_MODEL) -> Path:
    """Write a temp bundle whose contract describes `data` as embedder.onnx."""
    bundle = root / "bundle"
    bundle.mkdir()
    (bundle / "embedder.onnx").write_bytes(data)
    contract = copy.deepcopy(REAL_CONTRACT)
    contract["models"]["embedder"]["bytes"] = len(data)
    contract["models"]["embedder"]["sha256"] = hashlib.sha256(data).hexdigest()
    (bundle / "contract.json").write_text(json.dumps(contract), encoding="utf-8")
    return bundle


# --- model_check -------------------------------------------------------------------------


def test_real_embedder_matches_contract():
    assert check_embedder(REAL_BUNDLE, read_contract(REAL_BUNDLE)) == REAL_BUNDLE / "embedder.onnx"
    assert main([str(REAL_BUNDLE)]) == 0


def test_fake_bundle_passes(tmp_path):
    bundle = _fake_bundle(tmp_path)
    assert check_embedder(bundle, read_contract(bundle)) == bundle / "embedder.onnx"


def test_one_changed_byte_fails_naming_expected_and_found_sha256(tmp_path, capsys):
    bundle = _fake_bundle(tmp_path)
    expected = hashlib.sha256(FAKE_MODEL).hexdigest()
    changed = bytearray(FAKE_MODEL)
    changed[1000] ^= 0x01
    (bundle / "embedder.onnx").write_bytes(bytes(changed))
    found = hashlib.sha256(changed).hexdigest()

    with pytest.raises(ModelFileError) as info:
        check_embedder(bundle, read_contract(bundle))
    message = str(info.value)
    assert "embedder.onnx" in message
    assert f"sha256 expected {expected}, found {found}" in message

    assert main([str(bundle)]) == 1
    assert found in capsys.readouterr().err


def test_wrong_size_fails_naming_expected_and_found_bytes(tmp_path):
    bundle = _fake_bundle(tmp_path)
    (bundle / "embedder.onnx").write_bytes(FAKE_MODEL[:-1])
    with pytest.raises(ModelFileError, match=f"bytes expected {len(FAKE_MODEL)}, found {len(FAKE_MODEL) - 1}"):
        check_embedder(bundle, read_contract(bundle))
    assert main([str(bundle)]) == 1


def test_lfs_pointer_fails_with_git_lfs_pull_message(tmp_path, capsys):
    bundle = _fake_bundle(tmp_path)
    pointer = (
        "version https://git-lfs.github.com/spec/v1\n"
        f"oid sha256:{REAL_CONTRACT['models']['embedder']['sha256']}\n"
        f"size {REAL_CONTRACT['models']['embedder']['bytes']}\n"
    )
    (bundle / "embedder.onnx").write_text(pointer, encoding="ascii", newline="\n")
    with pytest.raises(ModelFileError, match="Git LFS pointer") as info:
        check_embedder(bundle, read_contract(bundle))
    assert "git lfs install" in str(info.value) and "git lfs pull" in str(info.value)

    assert main([str(bundle)]) == 1
    assert "git lfs pull" in capsys.readouterr().err


def test_missing_file_fails_naming_path(tmp_path):
    bundle = _fake_bundle(tmp_path)
    (bundle / "embedder.onnx").unlink()
    with pytest.raises(ModelFileError, match="file not found") as info:
        check_embedder(bundle, read_contract(bundle))
    assert str(bundle / "embedder.onnx") in str(info.value)


def test_main_without_bundle_dir_prints_usage(capsys):
    assert main([]) == 1
    assert "usage" in capsys.readouterr().err


def test_model_check_imports_nothing_else_from_app():
    source = Path(model_check.__file__).read_text(encoding="utf-8")
    assert not re.search(r"^\s*(from|import)\s+(app\b|\.)", source, re.MULTILINE)


# --- contract ----------------------------------------------------------------------------


def test_real_contract_loads():
    c = load_contract(REAL_BUNDLE)
    assert c.bundle_id == "20261129-0c5d0ac"
    assert c.message_bits == 64 and c.tile_px == 384
    assert c.px_per_mm * c.tile_mm == pytest.approx(384)
    assert c.embedder_file == "embedder.onnx"
    assert c.embedder_bytes == 158_392_907


@pytest.mark.parametrize(
    ("key", "value", "message"),
    [
        ("MESSAGE_BITS", 63, "MESSAGE_BITS is 63, must be 64"),
        ("TILE_PX", 256, "TILE_PX is 256, must be 384"),
    ],
)
def test_frozen_size_change_raises_naming_the_value(tmp_path, key, value, message):
    data = copy.deepcopy(REAL_CONTRACT)
    data[key] = value
    with pytest.raises(ContractError, match=re.escape(message)):
        parse_contract(data)
    (tmp_path / "contract.json").write_text(json.dumps(data), encoding="utf-8")
    with pytest.raises(ContractError, match=re.escape(message)):
        load_contract(tmp_path)


def test_px_per_mm_times_tile_mm_must_equal_tile_px():
    data = copy.deepcopy(REAL_CONTRACT)
    data["embedding"]["px_per_mm"] = data["embedding"]["px_per_mm"] + 1
    with pytest.raises(ContractError, match=r"px_per_mm x tile_mm .* must equal TILE_PX \(384\)") as info:
        parse_contract(data)
    assert str(data["embedding"]["px_per_mm"]) in str(info.value)


def test_frozen_constants():
    assert contract_mod.FROZEN_MESSAGE_BITS == 64
    assert contract_mod.FROZEN_TILE_PX == 384
