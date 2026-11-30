"""Endpoint tests for uploads on ``POST /label`` (create-label task 26.2).

Validates: Requirements 2.4, 2.10, 3.1 (and, at endpoint level, 3.2 and 3.3 deferred from 25.4).

The app, the ``client`` fixture and the helpers come from ``test_endpoints``. The oversize test
drives the ASGI app directly: Starlette's TestClient reads a generator body to the end before the
app sees it, so it cannot show that the app stops reading early.
"""

from __future__ import annotations

import io
import logging
from collections.abc import Iterator

import anyio
import pytest
from PIL import Image

from app.config import MAX_BODY_BYTES, MAX_UPLOAD_BYTES
from test_endpoints import (  # noqa: F401  (client is a pytest fixture)
    BITS,
    BUNDLE_ID,
    BUNDLE_ID_HEADER,
    StandInEmbedder,
    client,
    request_log_lines,
    stand_in,
)

BOUNDARY = "tilemark-test-boundary"
CHUNK = 16 * 1024


def _png(size: tuple[int, int] = (300, 200)) -> bytes:
    out = io.BytesIO()
    Image.new("RGB", size, (200, 40, 40)).save(out, format="PNG")
    return out.getvalue()


def _post(client, artwork: tuple[str, bytes, str], **fields: str):
    files = {name: (None, value) for name, value in fields.items()}
    files["artwork"] = artwork
    return client.post("/label", files=files)


def _assert_label_png(res) -> None:
    assert res.status_code == 200
    assert res.headers["content-type"] == "image/png"
    assert res.headers[BUNDLE_ID_HEADER] == BUNDLE_ID
    assert res.content[:8] == b"\x89PNG\r\n\x1a\n"
    with Image.open(io.BytesIO(res.content)) as img:
        assert img.size == (876, 1144)


# --- 2.10: a valid upload is marked -----------------------------------------------------------

def test_valid_upload_gives_label_png(client, caplog):
    caplog.set_level(logging.INFO, logger="tilemark")
    data = _png()
    runs_before = client.app.state.tilemark.embedder.runs
    res = _post(client, ("artwork.png", data, "image/png"), bits=BITS)
    _assert_label_png(res)
    assert client.app.state.tilemark.embedder.runs > runs_before  # the real Embedder ran
    lines = request_log_lines(caplog)
    assert lines[-1]["source"] == "upload" and lines[-1]["upload_bytes"] == len(data)


# --- 3.2, 3.3: the content decides, not the name or declared type ----------------------------

def test_non_image_named_png_is_415(client):
    with stand_in(client, StandInEmbedder()) as embedder:
        res = _post(client, ("artwork.png", b"plain text, not a picture\n", "image/png"),
                    bits=BITS)
    assert res.status_code == 415
    body = res.json()
    assert body["field"] == "artwork" and "PNG" in body["error"] and "JPEG" in body["error"]
    assert embedder.calls == 0


def test_png_declared_text_plain_is_accepted(client):
    with stand_in(client, StandInEmbedder()) as embedder:
        res = _post(client, ("notes.txt", _png(), "text/plain"), bits=BITS)
    _assert_label_png(res)
    assert embedder.calls == 1


# --- 2.4: both sample_id and artwork ---------------------------------------------------------

def test_sample_id_and_artwork_together_is_400(client):
    with stand_in(client, StandInEmbedder()) as embedder:
        res = _post(client, ("artwork.png", _png(), "image/png"), bits=BITS, sample_id="sample-1")
    assert res.status_code == 400
    assert res.json()["field"] == "sample_id,artwork"
    assert embedder.calls == 0


# --- 3.1: an oversize chunked artwork is 413 before the body is read -------------------------

def _oversize_chunks() -> list[bytes]:
    """A multipart body whose artwork part passes MAX_UPLOAD_BYTES while the body as a whole
    stays under MAX_BODY_BYTES, so only the artwork cap can stop it."""
    head = (
        f"--{BOUNDARY}\r\nContent-Disposition: form-data; name=\"bits\"\r\n\r\n{BITS}\r\n"
        f"--{BOUNDARY}\r\nContent-Disposition: form-data; name=\"artwork\"; "
        f"filename=\"big.png\"\r\nContent-Type: image/png\r\n\r\n"
    ).encode()
    tail = f"\r\n--{BOUNDARY}--\r\n".encode()
    artwork = b"\x89PNG\r\n\x1a\n" + b"\0" * (MAX_UPLOAD_BYTES + 32 * 1024)
    body = head + artwork + tail
    assert len(body) < MAX_BODY_BYTES
    return [body[i:i + CHUNK] for i in range(0, len(body), CHUNK)]


def test_oversize_chunked_artwork_is_413_before_the_whole_body_is_read(client):
    chunks = _oversize_chunks()
    consumed = 0

    def body() -> Iterator[bytes]:
        nonlocal consumed
        for chunk in chunks:
            consumed += 1
            yield chunk

    gen = body()
    sent: list[dict] = []

    async def receive() -> dict:
        chunk = next(gen, None)
        if chunk is None:
            return {"type": "http.request", "body": b"", "more_body": False}
        return {"type": "http.request", "body": chunk, "more_body": True}

    async def send(message: dict) -> None:
        sent.append(message)

    scope = {
        "type": "http", "asgi": {"version": "3.0"}, "http_version": "1.1",
        "method": "POST", "scheme": "http", "path": "/label", "raw_path": b"/label",
        "query_string": b"", "root_path": "", "client": ("testclient", 50000),
        "server": ("testserver", 80),
        "headers": [  # no Content-Length: the body is chunked
            (b"host", b"testserver"),
            (b"content-type", f"multipart/form-data; boundary={BOUNDARY}".encode()),
            (b"transfer-encoding", b"chunked"),
        ],
        "state": {},
    }
    anyio.run(client.app, scope, receive, send)

    start = next(m for m in sent if m["type"] == "http.response.start")
    assert start["status"] == 413
    payload = b"".join(m.get("body", b"") for m in sent if m["type"] == "http.response.body")
    assert b'"field":"artwork"' in payload and str(MAX_UPLOAD_BYTES).encode() in payload
    assert consumed < len(chunks)
    # Reading stops in the chunk where the artwork passes the limit.
    assert consumed * CHUNK < MAX_UPLOAD_BYTES + 2 * CHUNK
