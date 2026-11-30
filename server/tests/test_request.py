"""Unit tests for server/app/request.py (create-label task 13.1).

Property tests for ``parse_bits`` and the Sample_ID gate are tasks 13.2 and 13.3; endpoint tests
through the app are task 13.5.
"""

from __future__ import annotations

import asyncio
import builtins
import io
import tempfile

import numpy as np
import pytest
from starlette.requests import Request

from app.request import ApiError, LabelRequest, parse_bits, read_label_request

BOUNDARY = "tmBoundary7f3a"
BITS = "01" * 32
SAMPLES = {"sample-1": object(), "sample_01": object()}


def multipart(*parts: tuple[str, bytes, str | None]) -> bytes:
    """A multipart/form-data body from (name, data, filename-or-None) parts."""
    out = io.BytesIO()
    for name, data, filename in parts:
        disp = f'form-data; name="{name}"'
        if filename is not None:
            disp += f'; filename="{filename}"'
        out.write(f"--{BOUNDARY}\r\nContent-Disposition: {disp}\r\n".encode())
        if filename is not None:
            out.write(b"Content-Type: application/octet-stream\r\n")
        out.write(b"\r\n" + data + b"\r\n")
    out.write(f"--{BOUNDARY}--\r\n".encode())
    return out.getvalue()


def make_request(body: bytes, *, content_type: str | None = None, length: bool = True,
                 chunk: int = 64 * 1024, receive_guard: bool = False) -> Request:
    headers = []
    ctype = f"multipart/form-data; boundary={BOUNDARY}" if content_type is None else content_type
    if ctype:
        headers.append((b"content-type", ctype.encode()))
    if length:
        headers.append((b"content-length", str(len(body)).encode()))
    chunks = [body[i:i + chunk] for i in range(0, len(body), chunk)] or [b""]
    state = {"i": 0}

    async def receive():
        if receive_guard:
            raise AssertionError("the body was read")
        i = state["i"]
        state["i"] += 1
        return {"type": "http.request", "body": chunks[i], "more_body": i < len(chunks) - 1}

    scope = {"type": "http", "method": "POST", "path": "/label", "headers": headers}
    return Request(scope, receive)


def run(request: Request, upload_support: bool = False, **kw) -> LabelRequest:
    return asyncio.run(read_label_request(
        request, upload_support, samples=SAMPLES, message_bits=64, **kw))


def error_of(request: Request, upload_support: bool = False, **kw) -> ApiError:
    with pytest.raises(ApiError) as info:
        run(request, upload_support, **kw)
    return info.value


def test_parse_bits_maps_bit_i_to_index_i():
    text = "1" + "0" * 62 + "1"
    bits = parse_bits(text, 64)
    assert bits.dtype == np.float32 and bits.shape == (1, 64)
    assert bits[0, 0] == 1 and bits[0, 63] == 1 and bits[0, 1:63].sum() == 0


@pytest.mark.parametrize("text", ["", "0" * 63, "0" * 65, "0" * 63 + "2", BITS + "\n",
                                  " " + BITS[1:], "0" * 63 + "١"])
def test_parse_bits_rejects_naming_bits(text):
    with pytest.raises(ApiError) as info:
        parse_bits(text, 64)
    assert (info.value.status, info.value.field) == (400, "bits")


def test_valid_sample_request():
    req = run(make_request(multipart(("bits", BITS.encode(), None),
                                     ("sample_id", b"sample_01", None))))
    assert req.sample_id == "sample_01" and req.artwork is None
    assert np.array_equal(req.bits, parse_bits(BITS, 64))


def test_content_length_over_cap_is_413_before_reading():
    body = multipart(("bits", BITS.encode(), None), ("sample_id", b"x" * 200, None))
    err = error_of(make_request(body, receive_guard=True), max_body_bytes=100)
    assert err.status == 413


def test_streamed_count_over_cap_is_413_without_content_length():
    body = multipart(("bits", BITS.encode(), None), ("sample_id", b"x" * 500, None))
    err = error_of(make_request(body, length=False, chunk=50), max_body_bytes=300)
    assert err.status == 413


@pytest.mark.parametrize("ctype", ["", "application/json", "multipart/form-data"])
def test_wrong_content_type_is_400(ctype):
    err = error_of(make_request(b"{}", content_type=ctype))
    assert err.status == 400


def test_truncated_body_is_400():
    body = multipart(("bits", BITS.encode(), None), ("sample_id", b"sample-1", None))
    assert error_of(make_request(body[:-20])).status == 400


def test_order_bits_before_sample_fields():
    err = error_of(make_request(multipart(("bits", b"012", None))))
    assert (err.status, err.field) == (400, "bits")


@pytest.mark.parametrize("parts", [
    [("bits", BITS.encode(), None)],
    [("bits", BITS.encode(), None), ("sample_id", b"sample-1", None),
     ("artwork", b"png", "a.png")],
])
def test_both_or_neither_is_400_naming_both(parts):
    err = error_of(make_request(multipart(*parts)))
    assert err.status == 400 and "sample_id" in err.message and "artwork" in err.message


def test_upload_without_support_is_400_not_size_error():
    body = multipart(("bits", BITS.encode(), None), ("artwork", b"x" * 1000, "a.png"))
    err = error_of(make_request(body), max_upload_bytes=10)
    assert (err.status, err.message) == (400, "uploads are not supported")


def test_upload_with_support_and_part_cap():
    body = multipart(("bits", BITS.encode(), None), ("artwork", b"x" * 1000, "a.png"))
    assert run(make_request(body), True).artwork == b"x" * 1000
    assert error_of(make_request(body), True, max_upload_bytes=999).status == 413


@pytest.mark.parametrize("sample_id", [b"", b"../sample-1", b"Sample-1", b"a/b", b"a" * 65,
                                       b"sample-1\n", "s\u00e4mple".encode()])
def test_bad_sample_id_is_400(sample_id):
    err = error_of(make_request(multipart(("bits", BITS.encode(), None),
                                          ("sample_id", sample_id, None))))
    assert (err.status, err.field) == (400, "sample_id")


def test_unknown_sample_id_is_404_naming_it():
    err = error_of(make_request(multipart(("bits", BITS.encode(), None),
                                          ("sample_id", b"sample_99", None))))
    assert err.status == 404 and "sample_99" in err.message


def test_duplicate_field_is_400():
    body = multipart(("bits", BITS.encode(), None), ("bits", BITS.encode(), None),
                     ("sample_id", b"sample-1", None))
    assert error_of(make_request(body)).status == 400


def test_large_upload_parses_without_touching_disk(monkeypatch):
    """Requirement 9.2: a 4 MiB file part is parsed with no file or temp file opened."""
    def no_disk(*args, **kwargs):
        raise AssertionError("request parsing touched the file system")

    for name in ("NamedTemporaryFile", "TemporaryFile", "SpooledTemporaryFile", "mkstemp"):
        monkeypatch.setattr(tempfile, name, no_disk)
    monkeypatch.setattr(builtins, "open", no_disk)
    monkeypatch.setattr(io, "open", no_disk)
    data = bytes(range(256)) * (4 * 4096)
    body = multipart(("bits", BITS.encode(), None), ("artwork", data, "big.png"))
    assert run(make_request(body), True).artwork == data
