"""Read and validate a Label_Request (create-label design, "Server design").

``read_label_request`` reads the body of ``POST /label`` with a size cap, parses it in memory and
checks it in the validation order of the design:

1. body size: ``Content-Length`` or the streamed byte count over ``MAX_BODY_BYTES`` -> 413;
2. content type not ``multipart/form-data`` or an unparseable body -> 400;
3. ``bits`` not 64 characters ``0``/``1`` -> 400 naming ``bits``;
4. ``sample_id`` and ``artwork`` both present or both missing -> 400 naming both;
5. ``artwork`` present without Upload_Support -> 400 "uploads are not supported";
6. ``sample_id`` not fully matching ``SAMPLE_ID_RE`` -> 400, before any lookup;
7. unknown Sample_ID -> 404 naming it.

With Upload_Support an ``artwork`` part over ``MAX_UPLOAD_BYTES`` gives 413 after step 5.

Nothing touches the disk (Requirement 9.2). Starlette's ``request.form()`` would spool file parts
over 1 MiB to a temporary file, so it is not used. The body is read into a ``bytearray`` and parsed
by ``python_multipart``'s low-level ``MultipartParser``, whose callbacks append each part to a
``bytearray``; that parser has no file backend at all. Samples are looked up only in the in-memory
dictionary built at start-up, never by joining a path from the request.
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


async def read_body(
    request: Any, max_body_bytes: int = MAX_BODY_BYTES, max_upload_bytes: int = MAX_UPLOAD_BYTES
) -> bytes:
    """The request body, read into memory; 413 as soon as it passes ``max_body_bytes``."""
    length = request.headers.get("content-length")
    if length is not None:
        length = length.strip()
        if not length.isdigit():
            raise ApiError(400, "the Content-Length header is not a number")
        if int(length) > max_body_bytes:
            raise _too_large(max_upload_bytes)  # before reading any of the body
    body = bytearray()
    async for chunk in request.stream():
        if len(body) + len(chunk) > max_body_bytes:
            raise _too_large(max_upload_bytes)  # chunked bodies without Content-Length too
        body += chunk
    return bytes(body)


def parse_form(content_type: str | None, body: bytes) -> dict[str, bytes]:
    """The parts of a ``multipart/form-data`` body by field name, parsed in memory.

    Unknown field names are ignored. A known field sent twice, a part without a name or a body
    that is not complete multipart gives 400.
    """
    if not content_type:
        raise ApiError(400, "the request must be multipart/form-data")
    mime, params = parse_options_header(content_type)
    boundary = params.get(b"boundary")
    if mime != b"multipart/form-data" or not boundary:
        raise ApiError(400, "the request must be multipart/form-data with a boundary")
    if not body:
        # MultipartParser rejects max_size=0 with a ValueError from its constructor.
        raise ApiError(400, "the multipart body is incomplete")

    parts: list[tuple[dict[bytes, bytes], bytearray]] = []
    header_field = bytearray()
    header_value = bytearray()

    def on_part_begin() -> None:
        parts.append(({}, bytearray()))

    def on_header_field(data: bytes, start: int, end: int) -> None:
        header_field.extend(data[start:end])

    def on_header_value(data: bytes, start: int, end: int) -> None:
        header_value.extend(data[start:end])

    def on_header_end() -> None:
        parts[-1][0][bytes(header_field).lower()] = bytes(header_value)
        header_field.clear()
        header_value.clear()

    def on_part_data(data: bytes, start: int, end: int) -> None:
        parts[-1][1].extend(data[start:end])

    parser = MultipartParser(
        boundary,
        {
            "on_part_begin": on_part_begin,
            "on_header_field": on_header_field,
            "on_header_value": on_header_value,
            "on_header_end": on_header_end,
            "on_part_data": on_part_data,
        },
        max_size=len(body),
    )
    try:
        parser.write(body)
        parser.finalize()
    except (MultipartParseError, ValueError) as err:
        raise ApiError(400, "the multipart body cannot be parsed") from err
    if parser.state != MultipartState.END:
        raise ApiError(400, "the multipart body is incomplete")

    fields: dict[str, bytes] = {}
    for headers, data in parts:
        disposition, disp_params = parse_options_header(headers.get(b"content-disposition", b""))
        raw_name = disp_params.get(b"name")
        if disposition != b"form-data" or raw_name is None:
            raise ApiError(400, "a multipart part has no form-data name")
        name = raw_name.decode("latin-1")
        if name not in _FORM_FIELDS:
            continue
        if name in fields:
            raise ApiError(400, f"the field {name} appears more than once", name)
        fields[name] = bytes(data)
    return fields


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
    body = await read_body(request, max_body_bytes, max_upload_bytes)          # (1)
    fields = parse_form(request.headers.get("content-type"), body)             # (2)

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
        if len(artwork) > max_upload_bytes:
            raise ApiError(
                413, f"the artwork is larger than {max_upload_bytes} bytes", FIELD_ARTWORK
            )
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
