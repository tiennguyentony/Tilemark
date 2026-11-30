"""Property 2: Sample_ID syntax gate (design.md; Validates: Requirements 2.6; Decision 7).

For all strings, the Label_Endpoint's Sample_ID check accepts the string if and only if it matches
``^[a-z0-9_-]{1,64}$``, and a rejected string produces a 400 without any file-system access.
Accepted strings are looked up only in the in-memory Sample dictionary: a Sample_ID in it gives a
Label_Request, any other valid Sample_ID gives a 404 naming it, also without file-system access.
Seeded NumPy RNG with plain pytest (Decision 6), no Hypothesis.

Each case goes through ``read_label_request`` as a full multipart body (valid ``bits``, one
``sample_id`` part, UTF-8 encoded), so the gate is tested where the endpoint runs it. A spy replaces
``builtins.open``, ``io.open``, ``os.open`` and ``pathlib.Path.open`` for the call and fails the
test if any of them is called. Invalid strings come in kinds: ``..`` and path traversal, ``/``,
``\\``, upper case, non-ASCII Unicode (including look-alikes of a-z and Unicode digits), length 65
and longer, the empty string, whitespace and control characters, and other ASCII punctuation. Each
case is checked against an independent oracle (length 1 to 64, every character in a-z, 0-9, ``_``,
``-``) before it is used, so a generator mistake cannot pass silently.
"""

from __future__ import annotations

import asyncio
import builtins
import io
import os
import pathlib
import string

import numpy as np
import pytest
from starlette.requests import Request

from app.contract import FROZEN_MESSAGE_BITS as MESSAGE_BITS
from app.request import ApiError, LabelRequest, read_label_request

SEED = 20261204
N_VALID = 120
N_INVALID = 160

BOUNDARY = "tmPropSampleId9c41"
BITS = ("01" * MESSAGE_BITS)[:MESSAGE_BITS]
ALLOWED = string.ascii_lowercase + string.digits + "_-"
# The six Sample_IDs of Decision 7; values are stand-ins, the gate never reads them.
SAMPLES = {name: object() for name in
           ("sample-1", "sample_01", "sample_02", "sample_03", "sample_04", "sample_05")}

UNICODE = [
    "\u00e4", "\u00e9", "\u00df", "\u0131",  # a umlaut, e acute, sharp s, dotless i
    "\u017f", "\u212a", "\u0430", "\u03bf",  # long s, Kelvin sign, Cyrillic a, Greek omicron
    "\uff41", "\uff10", "\u0661", "\u2010",  # fullwidth a and 0, Arabic-Indic 1, Unicode hyphen
    "\u2013", "\u00a0", "\u200b", "\u4e2d",  # en dash, NBSP, zero-width space, CJK
    "\U0001d41a", "\U0001f600",              # mathematical bold a, emoji (astral plane)
]
WHITESPACE = [" ", "\t", "\n", "\r", "\x0b", "\x0c", "\x00", "\x7f"]
OTHER_ASCII = [c for c in string.punctuation if c not in "_-/\\."] + ["."]
INVALID_KINDS = ("dotdot", "slash", "backslash", "upper", "unicode", "too_long",
                 "whitespace", "other_ascii")


def _is_valid(text: str) -> bool:
    """Independent oracle for ``^[a-z0-9_-]{1,64}$`` (no regex)."""
    return 1 <= len(text) <= 64 and all(c in ALLOWED for c in text)


def _word(rng: np.random.Generator, length: int) -> str:
    return "".join(ALLOWED[int(i)] for i in rng.integers(0, len(ALLOWED), size=length))


def _insert(rng: np.random.Generator, text: str, piece: str) -> str:
    pos = int(rng.integers(0, len(text) + 1))
    return text[:pos] + piece + text[pos:]


def _valid(index: int) -> str:
    fixed = list(SAMPLES) + ["a", "0", "_", "-", "z" * 64, "sample_99", "sample-01", "--"]
    if index < len(fixed):
        return fixed[index]
    rng = np.random.default_rng([SEED, 0, index])
    length = 64 if index % 10 == 0 else int(rng.integers(1, 65))
    return _word(rng, length)


def _invalid(index: int) -> str:
    fixed = ["", "..", "../sample-1", "..\\sample-1", "sample-1/../sample_01", "/etc/passwd",
             "C:\\Windows", "Sample-1", "SAMPLE_01", "s\u00e4mple", "a" * 65, "sample-1\n",
             " sample-1", "sample-1.png", "./sample-1", "sample\x00-1"]
    if index < len(fixed):
        return fixed[index]
    rng = np.random.default_rng([SEED, 1, index])
    kind = INVALID_KINDS[index % len(INVALID_KINDS)]
    base = _word(rng, int(rng.integers(1, 40)))
    if kind == "dotdot":
        return _insert(rng, base, ["..", "../", "..\\", "/.."][int(rng.integers(0, 4))])
    if kind == "slash":
        return _insert(rng, base, "/")
    if kind == "backslash":
        return _insert(rng, base, "\\")
    if kind == "upper":
        pos = int(rng.integers(0, len(base) + 1))
        return base[:pos] + string.ascii_uppercase[int(rng.integers(0, 26))] + base[pos:]
    if kind == "unicode":
        return _insert(rng, base, UNICODE[int(rng.integers(0, len(UNICODE)))])
    if kind == "too_long":
        length = 65 if rng.integers(0, 2) else int(rng.integers(66, 300))
        return _word(rng, length)
    if kind == "whitespace":
        return _insert(rng, base, WHITESPACE[int(rng.integers(0, len(WHITESPACE)))])
    return _insert(rng, base, OTHER_ASCII[int(rng.integers(0, len(OTHER_ASCII)))])


def _request(sample_id: str) -> Request:
    body = (
        f"--{BOUNDARY}\r\nContent-Disposition: form-data; name=\"bits\"\r\n\r\n{BITS}\r\n"
        f"--{BOUNDARY}\r\nContent-Disposition: form-data; name=\"sample_id\"\r\n\r\n"
    ).encode() + sample_id.encode("utf-8", "surrogatepass") + f"\r\n--{BOUNDARY}--\r\n".encode()
    headers = [(b"content-type", f"multipart/form-data; boundary={BOUNDARY}".encode()),
               (b"content-length", str(len(body)).encode())]
    sent = {"done": False}

    async def receive():
        if sent["done"]:
            return {"type": "http.disconnect"}
        sent["done"] = True
        return {"type": "http.request", "body": body, "more_body": False}

    scope = {"type": "http", "method": "POST", "path": "/label", "headers": headers}
    return Request(scope, receive)


@pytest.fixture
def fs_spy(monkeypatch: pytest.MonkeyPatch) -> list[str]:
    """Replaces the file-open functions; every call is recorded and the test asserts none."""
    calls: list[str] = []

    def spy(name: str):
        def fake(*args, **kwargs):
            calls.append(f"{name}{args!r}")
            raise AssertionError(f"the Sample_ID gate touched the file system: {name}{args!r}")
        return fake

    monkeypatch.setattr(builtins, "open", spy("open"))
    monkeypatch.setattr(io, "open", spy("io.open"))
    monkeypatch.setattr(os, "open", spy("os.open"))
    monkeypatch.setattr(pathlib.Path, "open", spy("Path.open"))
    return calls


def _gate(sample_id: str) -> LabelRequest | ApiError:
    request = _request(sample_id)
    try:
        return asyncio.run(read_label_request(
            request, False, samples=SAMPLES, message_bits=MESSAGE_BITS))
    except ApiError as err:
        return err


@pytest.mark.parametrize("index", range(N_VALID), ids=lambda i: f"seed{SEED}-valid{i}")
def test_valid_sample_id_passes_the_gate(index: int, fs_spy: list[str]) -> None:
    text = _valid(index)
    where = f"seed {SEED}, valid case {index}, text {text!r}"
    assert _is_valid(text), f"generator produced an invalid string; {where}"

    result = _gate(text)

    assert fs_spy == [], where
    if text in SAMPLES:
        assert isinstance(result, LabelRequest), f"got {result!r}; {where}"
        assert result.sample_id == text and result.artwork is None, where
    else:
        assert isinstance(result, ApiError), f"got {result!r}; {where}"
        assert (result.status, result.field) == (404, "sample_id"), f"{result!r}; {where}"
        assert text in result.message, f"{result!r}; {where}"


@pytest.mark.parametrize("index", range(N_INVALID), ids=lambda i: f"seed{SEED}-invalid{i}")
def test_invalid_sample_id_is_400_without_file_access(index: int, fs_spy: list[str]) -> None:
    text = _invalid(index)
    where = f"seed {SEED}, invalid case {index}, text {text!r}"
    assert not _is_valid(text), f"generator produced a valid string; {where}"

    result = _gate(text)

    assert fs_spy == [], where
    assert isinstance(result, ApiError), f"got {result!r}; {where}"
    assert (result.status, result.field) == (400, "sample_id"), f"{result!r}; {where}"


def test_cases_cover_every_kind_and_the_boundaries() -> None:
    valid = [_valid(i) for i in range(N_VALID)]
    invalid = [_invalid(i) for i in range(N_INVALID)]
    assert set(SAMPLES) <= set(valid)
    assert sum(v not in SAMPLES for v in valid) >= 100
    assert {1, 64} <= {len(v) for v in valid}
    assert {0, 65} <= {len(t) for t in invalid}
    assert any(len(t) > 65 for t in invalid)
    assert any(".." in t for t in invalid)
    assert any("/" in t for t in invalid)
    assert any("\\" in t for t in invalid)
    assert any(any(c.isupper() for c in t) for t in invalid)
    assert any(any(ord(c) > 127 for c in t) for t in invalid)
    assert any(any(ord(c) > 0xFFFF for c in t) for t in invalid)
    assert any(set(t) & set(WHITESPACE) for t in invalid)
    assert any(set(t) & set(OTHER_ASCII) for t in invalid)


def test_the_spy_catches_file_access(fs_spy: list[str]) -> None:
    """The spy is live: each patched function records and fails when called."""
    for call in (lambda: open("x"), lambda: io.open("x"), lambda: os.open("x", 0),
                 lambda: pathlib.Path("x").open()):
        with pytest.raises(AssertionError):
            call()
    assert len(fs_spy) == 4
