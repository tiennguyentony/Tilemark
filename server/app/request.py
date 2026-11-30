"""Read and validate a Label_Request (create-label design, "Server design").

``read_label_request`` streams the body of ``POST /label`` through a multipart parser with size
caps, in memory, and checks it in the validation order of the design:

1. body size: ``Content-Length`` or the streamed byte count over ``MAX_BODY_BYTES`` -> 413;
2. content type not ``multipart/form-data`` (checked before the body is read) or an unparseable
   body -> 400;
3. ``bits`` not 64 characters ``0``/``1`` -> 400 naming ``bits``;
4. ``sample_id`` and ``artwork`` both present or both missing -> 400 naming both;
5. ``artwork`` present without Upload_Support -> 400 "uploads are not supported";
6. ``sample_id`` not fully matching ``SAMPLE_ID_RE`` -> 400, before any lookup;
7. unknown Sample_ID -> 404 naming it.

With Upload_Support an ``artwork`` part over ``MAX_UPLOAD_BYTES`` gives 413 while the body is
streaming, as soon as the part passes the limit, and the rest of the body is not read (3.1).
Without Upload_Support the part is only bounded by ``MAX_BODY_BYTES``, so it gets the 400 of
step 5 rather than a size error (2.9).

Nothing touches the disk (Requirement 9.2). Starlette's ``request.form()`` would spool file parts
over 1 MiB to a temporary file, so it is not used. Each chunk of ``request.stream()`` is fed to
``python_multipart``'s low-level ``MultipartParser``, whose callbacks append each known part to a
``bytearray``; that parser has no file backend at all, and the whole body is never buffered.
Samples are looked up only in the in-memory dictionary built at start-up, never by joining a path
from the request.
"""

from __future__ import annotations

import re
from collections.abc import Mapping
from dataclasses import dataclass
from typing import Any

import numpy as np
from python_multipart.exceptions import MultipartParseError
from python_multipart.multipart import MultipartParser, MultipartState, parse_options_header

from app.config import MAX_BODY_BYTES, MAX_UPLOAD_BYTES, SAMPLE_ID_RE

FIELD_BITS = "bits"
FIELD_SAMPLE_ID = "sample_id"
FIELD_ARTWORK = "artwork"
FIELD_BOTH = f"{FIELD_SAMPLE_ID},{FIELD_ARTWORK}"

_SAMPLE_ID = re.compile(SAMPLE_ID_RE)
_FORM_FIELDS = (FIELD_BITS, FIELD_SAMPLE_ID, FIELD_ARTWORK)


class ApiError(Exception):
    """A Label_Request is rejected with ``status``; ``field`` names the form field, if any."""

    def __init__(self, status: int, message: str, field: str | None = None) -> None:
        super().__init__(message)
        self.status = status
        self.message = message
        self.field = field

    def __repr__(self) -> str:
        return f"ApiError({self.status}, {self.message!r}, {self.field!r})"


@dataclass(frozen=True)
class LabelRequest:
    bits: np.ndarray  # float32[1, MESSAGE_BITS], bit i of the Message_Bits at [0][i]
    sample_id: str | None
    artwork: bytes | None


def parse_bits(text: str, message_bits: int) -> np.ndarray:
    """``text`` of exactly ``message_bits`` characters ``0``/``1`` as float32[1, message_bits]."""
    if not isinstance(text, str) or not re.fullmatch(rf"[01]{{{message_bits}}}", text):
        raise ApiError(
            400, f"bits must be {message_bits} characters, each 0 or 1", FIELD_BITS
        )
    digits = np.frombuffer(text.encode("ascii"), dtype=np.uint8) - ord("0")
    return digits.astype(np.float32).reshape(1, message_bits)


def _too_large(max_upload_bytes: int) -> ApiError:
    return ApiError(
        413, f"the request is too large: the artwork limit is {max_upload_bytes} bytes"
    )


def _artwork_too_large(max_upload_bytes: int) -> ApiError:
    return ApiError(
        413, f"the artwork is larger than {max_upload_bytes} bytes", FIELD_ARTWORK
    )


def _part_name(headers: dict[bytes, bytes]) -> str:
    disposition, disp_params = parse_options_header(headers.get(b"content-disposition", b""))
    raw_name = disp_params.get(b"name")
    if disposition != b"form-data" or raw_name is None:
        raise ApiError(400, "a multipart part has no form-data name")
    return raw_name.decode("latin-1")


def _boundary(content_type: str | None) -> bytes:
    if not content_type:
        raise ApiError(400, "the request must be multipart/form-data")
    mime, params = parse_options_header(content_type)
    boundary = params.get(b"boundary")
    if mime != b"multipart/form-data" or not boundary:
        raise ApiError(400, "the request must be multipart/form-data with a boundary")
    return boundary


class FormReader:
    """Parse a ``multipart/form-data`` body chunk by chunk, in memory.

    Each known part is appended to its own ``bytearray``; the body as a whole is never buffered
    and nothing is written to a file. Unknown field names are dropped as they stream past. A
    known field sent twice or a part without a form-data name gives 400. With
    ``artwork_cap`` set, the ``artwork`` part gives 413 as soon as it passes that many bytes,
    so the caller stops reading the body there (3.1).
    """

    def __init__(self, boundary: bytes, max_size: int, artwork_cap: int | None) -> None:
        self.fields: dict[str, bytearray] = {}
        self._artwork_cap = artwork_cap
        self._headers: dict[bytes, bytes] = {}
        self._header_field = bytearray()
        self._header_value = bytearray()
        self._current: bytearray | None = None
        self._current_name: str | None = None
        self._parser = MultipartParser(
            boundary,
            {
                "on_part_begin": self._on_part_begin,
                "on_header_field": self._on_header_field,
                "on_header_value": self._on_header_value,
                "on_header_end": self._on_header_end,
                "on_headers_finished": self._on_headers_finished,
                "on_part_data": self._on_part_data,
            },
            max_size=max(1, max_size),  # MultipartParser rejects max_size=0
        )

    def _on_part_begin(self) -> None:
        self._headers = {}
        self._current = None
        self._current_name = None

    def _on_header_field(self, data: bytes, start: int, end: int) -> None:
        self._header_field.extend(data[start:end])

    def _on_header_value(self, data: bytes, start: int, end: int) -> None:
        self._header_value.extend(data[start:end])

    def _on_header_end(self) -> None:
        self._headers[bytes(self._header_field).lower()] = bytes(self._header_value)
        self._header_field.clear()
        self._header_value.clear()

    def _on_headers_finished(self) -> None:
        name = _part_name(self._headers)
        if name not in _FORM_FIELDS:
            return
        if name in self.fields:
            raise ApiError(400, f"the field {name} appears more than once", name)
        self._current = self.fields[name] = bytearray()
        self._current_name = name

    def _on_part_data(self, data: bytes, start: int, end: int) -> None:
        if self._current is None:
            return
        self._current.extend(data[start:end])
        cap = self._artwork_cap
        if cap is not None and self._current_name == FIELD_ARTWORK and len(self._current) > cap:
            raise _artwork_too_large(cap)

    def write(self, chunk: bytes) -> None:
        try:
            self._parser.write(chunk)
        except (MultipartParseError, ValueError) as err:
            raise ApiError(400, "the multipart body cannot be parsed") from err

    def finish(self) -> dict[str, bytes]:
        try:
            self._parser.finalize()
        except (MultipartParseError, ValueError) as err:
            raise ApiError(400, "the multipart body cannot be parsed") from err
        if self._parser.state != MultipartState.END:
            raise ApiError(400, "the multipart body is incomplete")
        return {name: bytes(data) for name, data in self.fields.items()}


async def read_form(
    request: Any,
    *,
    max_body_bytes: int = MAX_BODY_BYTES,
    max_upload_bytes: int = MAX_UPLOAD_BYTES,
    artwork_cap: int | None = None,
) -> dict[str, bytes]:
    """The known parts of the ``multipart/form-data`` body of ``request``, by field name.

    1. ``Content-Length`` over ``max_body_bytes`` -> 413 before reading any of the body.
    2. A content type that is not ``multipart/form-data`` with a boundary -> 400, unread.
    3. The body streams into ``FormReader``; 413 as soon as the byte count passes
       ``max_body_bytes`` (chunked bodies too), or the ``artwork`` part passes ``artwork_cap``.
    """
    length = request.headers.get("content-length")
    if length is not None:
        length = length.strip()
        if not length.isdigit():
            raise ApiError(400, "the Content-Length header is not a number")
        if int(length) > max_body_bytes:
            raise _too_large(max_upload_bytes)  # before reading any of the body
    reader = FormReader(_boundary(request.headers.get("content-type")), max_body_bytes, artwork_cap)
    received = 0
    async for chunk in request.stream():
        received += len(chunk)
        if received > max_body_bytes:
            raise _too_large(max_upload_bytes)  # chunked bodies without Content-Length too
        if chunk:
            reader.write(chunk)
    return reader.finish()


async def read_label_request(
    request: Any,
    upload_support: bool,
    *,
    samples: Mapping[str, Any],
    message_bits: int,
    max_body_bytes: int = MAX_BODY_BYTES,
    max_upload_bytes: int = MAX_UPLOAD_BYTES,
) -> LabelRequest:
    """Read and validate ``POST /label``; raises ``ApiError(status, message, field)``.

    ``request`` needs ``headers`` (case-insensitive ``get``) and an async ``stream()``, as a
    Starlette ``Request`` has. ``samples`` is the in-memory Sample dictionary from start-up.
    """
    fields = await read_form(                                                  # (1), (2)
        request,
        max_body_bytes=max_body_bytes,
        max_upload_bytes=max_upload_bytes,
        artwork_cap=max_upload_bytes if upload_support else None,
    )

    raw_bits = fields.get(FIELD_BITS)                                          # (3)
    try:
        bits_text = raw_bits.decode("ascii") if raw_bits is not None else ""
    except UnicodeDecodeError:
        bits_text = ""
    bits = parse_bits(bits_text, message_bits)

    raw_sample_id = fields.get(FIELD_SAMPLE_ID)                                # (4)
    artwork = fields.get(FIELD_ARTWORK)
    if (raw_sample_id is None) == (artwork is None):
        raise ApiError(400, "send exactly one of sample_id or artwork", FIELD_BOTH)

    if artwork is not None:
        if not upload_support:                                                 # (5)
            raise ApiError(400, "uploads are not supported", FIELD_ARTWORK)
        if len(artwork) > max_upload_bytes:  # already stopped while streaming; kept as a guard
            raise _artwork_too_large(max_upload_bytes)
        return LabelRequest(bits=bits, sample_id=None, artwork=artwork)

    try:                                                                       # (6)
        sample_id = raw_sample_id.decode("ascii")
    except UnicodeDecodeError:
        sample_id = None
    if sample_id is None or not _SAMPLE_ID.fullmatch(sample_id):
        raise ApiError(
            400, "sample_id must be 1 to 64 characters from a-z, 0-9, _ and -", FIELD_SAMPLE_ID
        )
    if sample_id not in samples:                                               # (7)
        raise ApiError(404, f"unknown Sample_ID {sample_id}", FIELD_SAMPLE_ID)
    return LabelRequest(bits=bits, sample_id=sample_id, artwork=None)
