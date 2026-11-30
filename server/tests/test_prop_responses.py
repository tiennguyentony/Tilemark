"""Seeded robustness test for POST /label responses (create-label 13.6; Requirement 2.8).

For every generated request body, the response is either 200 ``image/png`` (a PNG signature) or a
4xx with a JSON body ``{"error": <non-empty string>, ...}``. Client input never gives a 500: the
cases here are all client mistakes, so a 5xx is a bug in ``request.py`` or ``main.py``.

Seeded NumPy RNG with plain pytest (Decision 6), no Hypothesis. Bodies are built byte by byte so
that malformed multipart can be sent: a boundary that differs from the header's, no boundary
parameter, truncated bodies, a wrong or missing content type, duplicate fields, huge field names,
parts without a name or with a non-form-data disposition, header lines without a colon, non-ASCII
and random bytes. Valid combinations of ``bits``, ``sample_id``, ``artwork`` and unknown fields are
mixed in. A stand-in Embedder (returns the artwork unchanged) replaces the real one, so no model
runs; the 200 path still composes and encodes the real label PNG.
"""

from __future__ import annotations

import dataclasses
from collections.abc import Iterator

import numpy as np
import pytest
from starlette.testclient import TestClient

from app.config import load_settings
from app.main import create_app

SEED = 20261206
N_CASES = 160
PNG_SIGNATURE = b"\x89PNG\r\n\x1a\n"
VALID_BITS = "0110" * 16
SAMPLE_IDS = ["sample-1", "sample_01", "sample_02", "sample_03", "sample_04", "sample_05"]
BAD_SAMPLE_IDS = ["../sample-1", "Sample-1", "a" * 65, "", "sample 1", "s\u00e9", "a/b", "a\\b"]
UNKNOWN_SAMPLE_IDS = ["sample_99", "x", "sample-2"]
KINDS = (
    "valid", "fields", "duplicate", "huge_name", "bad_boundary", "no_boundary", "truncated",
    "wrong_type", "no_type", "no_name", "not_form_data", "bad_header", "garbage", "empty",
)


class StandInEmbedder:
    """Returns the artwork unchanged; counts calls."""

    def __init__(self) -> None:
        self.calls = 0

    async def mark(self, art: np.ndarray, bits: np.ndarray) -> np.ndarray:
        self.calls += 1
        return art


@pytest.fixture(scope="module")
def client() -> Iterator[TestClient]:
    settings = load_settings({"ALLOWED_ORIGINS": "https://tiennguyentony.github.io"})
    with TestClient(create_app(settings)) as test_client:
        state = test_client.app.state.tilemark
        test_client.app.state.tilemark = dataclasses.replace(state, embedder=StandInEmbedder())
        try:
            yield test_client
        finally:
            test_client.app.state.tilemark = state


def _pick(rng: np.random.Generator, items):
    return items[int(rng.integers(len(items)))]


def _random_bits(rng: np.random.Generator) -> str:
    choice = int(rng.integers(5))
    if choice == 0:
        return "".join(_pick(rng, "01") for _ in range(64))
    if choice == 1:
        return "".join(_pick(rng, "01") for _ in range(int(rng.integers(0, 130))))
    if choice == 2:
        return VALID_BITS[:-1] + _pick(rng, ["2", " ", "\n", "\u0661", "x"])
    if choice == 3:
        return VALID_BITS + "\r\n"
    return VALID_BITS


def _random_sample_id(rng: np.random.Generator) -> str:
    return _pick(rng, [SAMPLE_IDS, BAD_SAMPLE_IDS, UNKNOWN_SAMPLE_IDS][int(rng.integers(3))])


def _part(name: bytes | None, value: bytes, filename: bytes | None = None,
          disposition: bytes = b"form-data") -> bytes:
    header = b"Content-Disposition: " + disposition
    if name is not None:
        header += b'; name="' + name + b'"'
    if filename is not None:
        header += b'; filename="' + filename + b'"\r\nContent-Type: image/png'
    return header + b"\r\n\r\n" + value


def _body(boundary: bytes, parts: list[bytes]) -> bytes:
    out = b""
    for part in parts:
        out += b"--" + boundary + b"\r\n" + part + b"\r\n"
    return out + b"--" + boundary + b"--\r\n"


def _field_parts(rng: np.random.Generator) -> list[bytes]:
    """A random subset of bits / sample_id / artwork / unknown fields, in random order."""
    parts = []
    if rng.random() < 0.85:
        parts.append(_part(b"bits", _random_bits(rng).encode("utf-8")))
    if rng.random() < 0.85:
        parts.append(_part(b"sample_id", _random_sample_id(rng).encode("utf-8")))
    if rng.random() < 0.2:
        art = PNG_SIGNATURE + rng.bytes(int(rng.integers(0, 200)))
        parts.append(_part(b"artwork", art, filename=b"a.png"))
    for _ in range(int(rng.integers(0, 3))):
        parts.append(_part(b"extra_" + str(int(rng.integers(100))).encode(), rng.bytes(8)))
    order = rng.permutation(len(parts))
    return [parts[i] for i in order]


def _valid_parts(rng: np.random.Generator) -> list[bytes]:
    return [_part(b"bits", VALID_BITS.encode()),
            _part(b"sample_id", _pick(rng, SAMPLE_IDS).encode())]


def _case(rng: np.random.Generator, kind: str) -> tuple[str | None, bytes]:
    """(Content-Type header or None, body) for one generated case of ``kind``."""
    boundary = b"tm" + rng.bytes(6).hex().encode()
    multipart = "multipart/form-data; boundary=" + boundary.decode()
    if kind == "valid":
        return multipart, _body(boundary, _valid_parts(rng))
    if kind == "fields":
        return multipart, _body(boundary, _field_parts(rng))
    if kind == "duplicate":
        parts = _valid_parts(rng)
        parts.append(parts[int(rng.integers(len(parts)))])
        return multipart, _body(boundary, parts)
    if kind == "huge_name":
        name = b"n" * int(rng.integers(1_000, 200_000))
        return multipart, _body(boundary, _valid_parts(rng) + [_part(name, b"v")])
    if kind == "bad_boundary":
        return "multipart/form-data; boundary=other" + boundary.decode(), _body(
            boundary, _valid_parts(rng))
    if kind == "no_boundary":
        return "multipart/form-data", _body(boundary, _valid_parts(rng))
    if kind == "truncated":
        body = _body(boundary, _valid_parts(rng))
        return multipart, body[: int(rng.integers(0, len(body) - 1))]
    if kind == "wrong_type":
        body = _body(boundary, _valid_parts(rng))
        ctype = _pick(rng, ["application/json", "text/plain", "application/x-www-form-urlencoded",
                            "multipart/mixed; boundary=" + boundary.decode(), "image/png", ";;"])
        return ctype, body
    if kind == "no_type":
        return None, _body(boundary, _valid_parts(rng))
    if kind == "no_name":
        return multipart, _body(boundary, _valid_parts(rng) + [_part(None, b"v")])
    if kind == "not_form_data":
        disposition = _pick(rng, [b"attachment", b"inline", b"", b"form-data-x"])
        return multipart, _body(boundary, [_part(b"bits", VALID_BITS.encode(),
                                                 disposition=disposition)])
    if kind == "bad_header":
        broken = _pick(rng, [b"NoColonHere\r\n\r\nv", b"\r\n\r\nv", b": empty-name\r\n\r\nv",
                             b"Content-Disposition: form-data; name=\"\xff\xfe\"\r\n\r\nv",
                             b"Content-Disposition: form-data; name=bits\r\n\r\n" + b"\x00" * 64])
        return multipart, _body(boundary, _valid_parts(rng) + [broken])
    if kind == "garbage":
        return multipart, rng.bytes(int(rng.integers(1, 4_000)))
    if kind == "empty":
        return _pick(rng, [multipart, None]), b""
    raise AssertionError(kind)


def _cases() -> list[tuple[str, str | None, bytes]]:
    rng = np.random.default_rng(SEED)
    cases = []
    for i in range(N_CASES):
        kind = KINDS[i % len(KINDS)] if i < 2 * len(KINDS) else _pick(rng, KINDS)
        ctype, body = _case(rng, kind)
        cases.append((kind, ctype, body))
    return cases


def test_cases_cover_every_kind():
    cases = _cases()
    assert len(cases) >= 100
    assert {kind for kind, _, _ in cases} == set(KINDS)


def test_every_response_is_png_or_json_error(client):
    seen_ok = 0
    seen_error = 0
    failures = []
    for index, (kind, ctype, body) in enumerate(_cases()):
        headers = {} if ctype is None else {"Content-Type": ctype}
        res = client.post("/label", content=body, headers=headers)
        status = res.status_code
        ok = False
        if status == 200:
            ok = (res.headers.get("content-type") == "image/png"
                  and res.content[:8] == PNG_SIGNATURE)
            seen_ok += ok
        elif 400 <= status < 500:
            try:
                payload = res.json()
            except ValueError:
                payload = None
            ok = (res.headers.get("content-type", "").startswith("application/json")
                  and isinstance(payload, dict)
                  and isinstance(payload.get("error"), str) and payload["error"] != "")
            seen_error += ok
        if not ok:
            failures.append((index, kind, ctype, status, res.content[:120]))
    assert failures == [], failures
    assert seen_ok > 0 and seen_error > 0
