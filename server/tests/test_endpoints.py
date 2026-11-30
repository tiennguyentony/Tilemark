"""Endpoint unit tests for server/app/main.py through Starlette's TestClient (create-label 13.5).

The real app is started once per module (lifespan: model check, contract, layout, Samples and the
Embedder session). Only the two required label requests (``sample-1`` and ``sample_03``) run the
real Embedder; the other branches either fail validation before the Embedder or swap in a
stand-in Embedder on the app state for the duration of one test.
"""

from __future__ import annotations

import dataclasses
import io
import json
import logging
from collections.abc import Iterator
from contextlib import contextmanager

import numpy as np
import pytest
from PIL import Image
from starlette.testclient import TestClient

from app.config import DEFAULT_SAMPLES_DIR, MAX_BODY_BYTES, load_settings
from app.main import BUNDLE_ID_HEADER, create_app

BUNDLE_ID = "20261129-0c5d0ac"
PAGES_ORIGIN = "https://tiennguyentony.github.io"
VERCEL_ORIGIN = "https://shadowcode.vercel.app"
PREVIEW_ORIGIN = "https://shadowcode-git-web-create-label-tony.vercel.app"
ALLOWED = (PAGES_ORIGIN, VERCEL_ORIGIN)
SAMPLE_IDS = ["sample-1", "sample_01", "sample_02", "sample_03", "sample_04", "sample_05"]
BITS = "0110" * 16
ACAO = "access-control-allow-origin"
LOG_FIELDS = {"status", "ms", "source", "upload_bytes"}


@pytest.fixture(scope="module")
def client() -> Iterator[TestClient]:
    settings = load_settings({"ALLOWED_ORIGINS": ",".join(ALLOWED)})
    with TestClient(create_app(settings)) as test_client:
        yield test_client


class StandInEmbedder:
    """Returns the artwork unchanged, or raises when ``fail`` is set; counts calls."""

    def __init__(self, fail: bool = False) -> None:
        self.fail = fail
        self.calls = 0

    async def mark(self, art: np.ndarray, bits: np.ndarray) -> np.ndarray:
        self.calls += 1
        if self.fail:
            raise RuntimeError("forced failure with a secret-looking message")
        return art


@contextmanager
def stand_in(client: TestClient, embedder: StandInEmbedder) -> Iterator[StandInEmbedder]:
    state = client.app.state.tilemark
    client.app.state.tilemark = dataclasses.replace(state, embedder=embedder)
    try:
        yield embedder
    finally:
        client.app.state.tilemark = state


def post_label(client: TestClient, origin: str | None = None, **fields: str | bytes):
    files = {}
    for name, value in fields.items():
        if name == "artwork":
            files[name] = ("a.png", value, "image/png")
        else:
            files[name] = (None, value)
    headers = {"Origin": origin} if origin else {}
    return client.post("/label", files=files, headers=headers)


def request_log_lines(caplog: pytest.LogCaptureFixture) -> list[dict]:
    return [json.loads(r.getMessage()) for r in caplog.records if r.name == "tilemark.request"]


# --- /health (10.1, 10.3) -------------------------------------------------------------------

def test_health_shape_and_sample_list(client):
    res = client.get("/health")
    assert res.status_code == 200
    body = res.json()
    assert set(body) == {"status", "bundle_id", "samples", "uploads"}
    assert body["status"] == "ok" and body["bundle_id"] == BUNDLE_ID and body["uploads"] is True
    assert sorted(body["samples"]) == sorted(SAMPLE_IDS)
    on_disk = sorted(p.stem for p in DEFAULT_SAMPLES_DIR.glob("*.png"))
    assert sorted(body["samples"]) == on_disk


# --- POST /label with the real Embedder (2.2) -----------------------------------------------

@pytest.mark.parametrize("sample_id", ["sample-1", "sample_03"])
def test_sample_gives_label_png(client, sample_id):
    runs_before = client.app.state.tilemark.embedder.runs
    res = post_label(client, VERCEL_ORIGIN, bits=BITS, sample_id=sample_id)
    assert res.status_code == 200
    assert res.headers["content-type"] == "image/png"
    assert res.headers[BUNDLE_ID_HEADER] == BUNDLE_ID
    assert res.headers["cache-control"] == "no-store"
    assert res.headers[ACAO] == VERCEL_ORIGIN
    assert BUNDLE_ID_HEADER.lower() in res.headers["access-control-expose-headers"].lower()
    assert res.content[:8] == b"\x89PNG\r\n\x1a\n"
    with Image.open(io.BytesIO(res.content)) as img:
        assert img.size == (876, 1144)
    assert client.app.state.tilemark.embedder.runs > runs_before  # the real Embedder ran


# --- 400 / 404 branches name their field (2.3 to 2.6, 2.9) ----------------------------------

@pytest.mark.parametrize("fields, status, field", [
    ({"sample_id": "sample-1"}, 400, "bits"),
    ({"bits": "01" * 31, "sample_id": "sample-1"}, 400, "bits"),
    ({"bits": BITS[:-1] + "2", "sample_id": "sample-1"}, 400, "bits"),
    ({"bits": BITS}, 400, "sample_id,artwork"),
    ({"bits": BITS, "sample_id": "sample-1", "artwork": b"\x89PNG"}, 400, "sample_id,artwork"),
    ({"bits": BITS, "sample_id": "../sample-1"}, 400, "sample_id"),
    ({"bits": BITS, "sample_id": "Sample-1"}, 400, "sample_id"),
    ({"bits": BITS, "sample_id": "a" * 65}, 400, "sample_id"),
    ({"bits": BITS, "sample_id": "sample_99"}, 404, "sample_id"),
])
def test_error_branch_names_its_field(client, fields, status, field):
    with stand_in(client, StandInEmbedder()) as embedder:
        res = post_label(client, **fields)
    assert res.status_code == status
    assert res.headers["content-type"].startswith("application/json")
    body = res.json()
    assert body["field"] == field and body["error"]
    if status == 404:
        assert "sample_99" in body["error"]
    assert embedder.calls == 0


def test_malformed_artwork_part_is_415(client):
    # Upload_Support is on (task 26.1): a broken PNG reaches app.uploads and gets 415 (3.3).
    res = post_label(client, bits=BITS, artwork=b"\x89PNG\r\n\x1a\n" + b"x" * 100)
    assert res.status_code == 415
    assert res.json() == {"error": "the artwork must be a PNG or JPEG image", "field": "artwork"}


def test_non_multipart_body_is_400_json(client):
    res = client.post("/label", content=b'{"bits": "0"}',
                      headers={"Content-Type": "application/json"})
    assert res.status_code == 400 and "error" in res.json()


def test_body_over_max_body_bytes_is_413(client):
    body = b"x" * (MAX_BODY_BYTES + 1)
    res = client.post("/label", content=body,
                      headers={"Content-Type": "multipart/form-data; boundary=b"})
    assert res.status_code == 413
    assert "error" in res.json()


# --- CORS (11.2, 11.3, 11.4) ----------------------------------------------------------------

@pytest.mark.parametrize("origin", ALLOWED)
def test_cors_header_equals_each_allowed_origin(client, origin):
    res = client.get("/health", headers={"Origin": origin})
    assert res.status_code == 200
    assert res.headers[ACAO] == origin
    assert "access-control-allow-credentials" not in res.headers


@pytest.mark.parametrize("origin", [PREVIEW_ORIGIN, "https://example.com"])
def test_cors_header_absent_for_other_origin(client, origin):
    res = client.get("/health", headers={"Origin": origin})
    assert res.status_code == 200
    assert ACAO not in res.headers
    err = post_label(client, origin, bits=BITS, sample_id="sample_99")
    assert err.status_code == 404 and ACAO not in err.headers


@pytest.mark.parametrize("origin", ALLOWED)
def test_cors_preflight_for_allowed_origin(client, origin):
    res = client.options("/label", headers={"Origin": origin,
                                            "Access-Control-Request-Method": "POST"})
    assert res.status_code == 200
    assert res.headers[ACAO] == origin
    assert "POST" in res.headers["access-control-allow-methods"]


def test_cors_preflight_for_other_origin_is_refused(client):
    res = client.options("/label", headers={"Origin": PREVIEW_ORIGIN,
                                            "Access-Control-Request-Method": "POST"})
    assert res.status_code == 400
    assert ACAO not in res.headers


def test_error_responses_carry_cors_headers(client):
    res = post_label(client, PAGES_ORIGIN, bits="0", sample_id="sample-1")
    assert res.status_code == 400 and res.headers[ACAO] == PAGES_ORIGIN


# --- Forced internal error (2.8) ------------------------------------------------------------

def test_forced_internal_error_is_json_500_with_cors(client):
    with stand_in(client, StandInEmbedder(fail=True)) as embedder:
        res = post_label(client, PAGES_ORIGIN, bits=BITS, sample_id="sample-1")
    assert embedder.calls == 1
    assert res.status_code == 500
    assert res.json() == {"error": "internal error"}
    assert res.headers[ACAO] == PAGES_ORIGIN
    assert "secret-looking" not in res.text


# --- The request log line (9.3) -------------------------------------------------------------

def test_log_line_holds_only_the_four_fields(client, caplog):
    caplog.set_level(logging.INFO, logger="tilemark")
    with stand_in(client, StandInEmbedder()):
        assert post_label(client, bits=BITS, sample_id="sample_02").status_code == 200
    assert post_label(client, bits=BITS, sample_id="sample_99").status_code == 404
    with stand_in(client, StandInEmbedder(fail=True)):
        assert post_label(client, bits=BITS, sample_id="sample_02").status_code == 500
    lines = request_log_lines(caplog)
    assert [line["status"] for line in lines] == [200, 404, 500]
    for line in lines:
        assert set(line) == LOG_FIELDS
        assert isinstance(line["ms"], int) and line["ms"] >= 0
        assert line["upload_bytes"] == 0
    assert [line["source"] for line in lines] == ["sample", None, "sample"]
    text = caplog.text
    for secret in (BITS, "sample_02", "sample_99", "secret-looking"):
        assert secret not in text
