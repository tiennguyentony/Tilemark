"""Server_Fixture_Tests: the Embedder pipeline against the bundle's fixtures (create-label task 14).

The deploy gate (design.md, "Deploy commands"): do not deploy unless these pass.

- Tile_Fixtures 01 to 03 (Requirement 8.1): ``NN_tile.png`` through ``to_input``, one run of the
  Label_Server's Embedder with the ``bits`` of ``NN.json``, and ``to_u8``; the 8-bit output must be
  within the Embedder_Tolerance of ``NN_marked.png``.
- Whole_Label_Fixture (8.2 to 8.4): ``POST /label`` with the Sample ``sample-1`` (a byte copy of
  ``whole_label/artwork.png``, checked here by SHA-256) and the ``bits`` of ``fixture.json``. Inside
  the artwork the label must be within the Embedder_Tolerance of ``label.png``, every pixel outside
  must equal ``label.png``, and the request must make exactly ``embedder_runs`` (6) Embedder runs.
- The fixtures are read from ``server/models/20261129-0c5d0ac/`` or from the folder named by
  ``TILEMARK_BUNDLE_DIR`` (8.5); the app under test reads the same variable. A missing fixture
  file fails with its path, never a skip (8.6). Tolerances come from ``contract.json`` and from
  each fixture's JSON; a share or level limit is the stricter of the two (8.7).

Each test prints its measured numbers (run ``pytest -s`` to see them).
"""

from __future__ import annotations

import hashlib
import io
import json
import os
from collections.abc import Iterator
from dataclasses import dataclass
from pathlib import Path

import numpy as np
import pytest
from PIL import Image
from starlette.testclient import TestClient

from app.config import DEFAULT_BUNDLE_DIR, DEFAULT_SAMPLES_DIR, ENV_BUNDLE_DIR, load_settings
from app.main import create_app
from app.pipeline import to_input, to_u8

TILE_FIXTURES = ["01", "02", "03"]
WHOLE_LABEL_SAMPLE_ID = "sample-1"


def bundle_dir() -> Path:
    raw = os.environ.get(ENV_BUNDLE_DIR, "").strip()
    return Path(raw) if raw else DEFAULT_BUNDLE_DIR


def require_file(path: Path) -> Path:
    """Fail the test, naming the file, when a fixture file is missing (8.6)."""
    if not path.is_file():
        pytest.fail(f"fixture file missing: {path}")
    return path


def read_json(path: Path) -> dict:
    return json.loads(require_file(path).read_text(encoding="utf-8"))


def read_rgb(path: Path) -> np.ndarray:
    with Image.open(require_file(path)) as im:
        return np.asarray(im.convert("RGB"), dtype=np.uint8).copy()


def sha256(path: Path) -> str:
    return hashlib.sha256(require_file(path).read_bytes()).hexdigest()


@dataclass(frozen=True)
class Limit:
    levels: int
    share: float


def limit_from(contract_tol: dict, fixture_tol: dict) -> Limit:
    """The stricter of the Contract's and the fixture JSON's tolerance values (8.7)."""
    return Limit(
        levels=min(int(contract_tol["max_abs_diff_levels"]), int(fixture_tol["max_abs_diff_levels"])),
        share=min(
            float(contract_tol["max_share_of_values_differing"]),
            float(fixture_tol["max_share_of_values_differing"]),
        ),
    )


@dataclass(frozen=True)
class Diff:
    max_levels: int
    differing: int
    values: int

    @property
    def share(self) -> float:
        return self.differing / self.values

    def text(self) -> str:
        return (
            f"max abs diff {self.max_levels} levels, {self.differing} of {self.values} values "
            f"differ ({self.share:.4%})"
        )


def diff(got: np.ndarray, expected: np.ndarray) -> Diff:
    assert got.shape == expected.shape, f"shape {got.shape} differs from expected {expected.shape}"
    d = np.abs(got.astype(np.int16) - expected.astype(np.int16))
    return Diff(int(d.max(initial=0)), int(np.count_nonzero(d)), int(d.size))


def assert_within(d: Diff, limit: Limit, what: str) -> None:
    assert d.max_levels <= limit.levels and d.share <= limit.share, (
        f"{what}: {d.text()}; Embedder_Tolerance is at most {limit.levels} level(s) and "
        f"at most {limit.share:.2%} of the values differing"
    )


def bits_of(info: dict, path: Path) -> list[int]:
    bits = info.get("bits")
    if not isinstance(bits, list) or len(bits) != 64 or any(b not in (0, 1) for b in bits):
        pytest.fail(f"{path}: bits must be a list of 64 zeros and ones")
    return [int(b) for b in bits]


# --- The app under test (one Embedder session for the module) -------------------------------

@pytest.fixture(scope="module")
def contract_json() -> dict:
    return read_json(bundle_dir() / "contract.json")


@pytest.fixture(scope="module")
def client() -> Iterator[TestClient]:
    root = bundle_dir()
    whole = root / "embedder_fixtures" / "whole_label"
    for name in ("contract.json", "embedder.onnx"):
        require_file(root / name)
    for name in ("label.json", "label.png"):
        require_file(whole / name)
    settings = load_settings({ENV_BUNDLE_DIR: str(root)})
    with TestClient(create_app(settings)) as test_client:
        yield test_client


# --- 8.6: a missing fixture file fails naming the file ----------------------------------------

def test_missing_fixture_file_fails_naming_the_file(tmp_path):
    missing = tmp_path / "embedder_fixtures" / "04_tile.png"
    with pytest.raises(pytest.fail.Exception) as failed:
        require_file(missing)
    assert str(missing) in str(failed.value)


# --- 8.1: Tile_Fixtures 01 to 03 ------------------------------------------------------------

@pytest.mark.parametrize("name", TILE_FIXTURES)
def test_tile_fixture_within_embedder_tolerance(client, contract_json, name):
    folder = bundle_dir() / "embedder_fixtures"
    info_path = folder / f"{name}.json"
    info = read_json(info_path)
    tile = read_rgb(folder / info.get("tile", f"{name}_tile.png"))
    expected = read_rgb(folder / info.get("marked", f"{name}_marked.png"))
    bits = np.asarray([bits_of(info, info_path)], dtype=np.float32)
    limit = limit_from(contract_json["embedder_fixtures"]["tolerance"], info["tolerance"])

    embedder = client.app.state.tilemark.embedder
    runs_before = embedder.runs
    got = to_u8(embedder.run(to_input(tile), bits))
    assert embedder.runs == runs_before + 1

    d = diff(got, expected)
    rec = info.get("onnxruntime_cpu", {})
    print(
        f"\nTile_Fixture {name}: {d.text()}; contract onnxruntime_cpu: "
        f"{rec.get('max_abs_diff_levels')} levels, {rec.get('values_differing')} of {rec.get('values')}"
    )
    assert_within(d, limit, f"Tile_Fixture {name}")


# --- 8.2 to 8.4: Whole_Label_Fixture through POST /label -------------------------------------

def test_whole_label_fixture_through_post_label(client, contract_json):
    whole = bundle_dir() / "embedder_fixtures" / "whole_label"
    fixture_path = whole / "fixture.json"
    fixture = read_json(fixture_path)
    artwork_path = whole / fixture.get("artwork", "artwork.png")
    expected = read_rgb(whole / fixture.get("label", "label.png"))

    # "artwork.png as a Sample": the Sample sample-1 is a byte copy of the fixture's artwork.png.
    sample_path = DEFAULT_SAMPLES_DIR / f"{WHOLE_LABEL_SAMPLE_ID}.png"
    assert sha256(sample_path) == sha256(artwork_path), (
        f"{sample_path} is not a byte copy of {artwork_path}"
    )
    state = client.app.state.tilemark
    assert np.array_equal(state.samples[WHOLE_LABEL_SAMPLE_ID], read_rgb(artwork_path))

    bits = "".join(str(b) for b in bits_of(fixture, fixture_path))
    limit = limit_from(
        contract_json["embedder_fixtures"]["whole_label"]["tolerance"]["inside_artwork"],
        fixture["tolerance"]["inside_artwork"],
    )
    ox, oy = fixture["artwork_origin_px"]
    aw, ah = fixture["artwork_size"]
    assert state.layout.origin == (ox, oy) and (state.layout.art_w, state.layout.art_h) == (aw, ah)

    runs_before = state.embedder.runs
    res = client.post("/label", files={"bits": (None, bits), "sample_id": (None, WHOLE_LABEL_SAMPLE_ID)})
    runs = state.embedder.runs - runs_before
    assert res.status_code == 200, res.text
    with Image.open(io.BytesIO(res.content)) as im:
        assert im.mode == "RGB"
        got = np.asarray(im, dtype=np.uint8)
    assert got.shape == expected.shape, f"label is {got.shape}, label.png is {expected.shape}"

    inside = np.zeros(expected.shape[:2], dtype=bool)
    inside[oy : oy + ah, ox : ox + aw] = True
    d_in = diff(got[inside], expected[inside])
    outside_diff = int(np.count_nonzero(np.any(got[~inside] != expected[~inside], axis=1)))
    outside_px = int(np.count_nonzero(~inside))
    rec = fixture.get("onnxruntime_cpu", {})
    print(
        f"\nWhole_Label_Fixture: inside the artwork {d_in.text()}; contract onnxruntime_cpu: "
        f"{rec.get('max_abs_diff_levels')} levels, {rec.get('values_differing')} of "
        f"{rec.get('values')}; outside {outside_diff} of {outside_px} pixels differ; "
        f"{runs} Embedder runs (embedder_runs {fixture['embedder_runs']})"
    )

    assert_within(d_in, limit, "Whole_Label_Fixture inside the artwork")
    assert outside_diff == 0, f"{outside_diff} of {outside_px} pixels outside the artwork differ from label.png"
    assert runs == fixture["embedder_runs"], f"{runs} Embedder runs, fixture.json embedder_runs is {fixture['embedder_runs']}"
