"""Property 1: bits string round-trips to the Embedder input (design.md; Validates: Requirements 2.3, 2.7).

For all strings of exactly 64 characters each ``0`` or ``1``, ``parse_bits`` returns a float32
array of shape [1, 64] whose value at [0][i] is the i-th character as 0.0 or 1.0, and reading the
values back as characters reproduces the string. For all other strings (any other length, or any
character outside ``{'0', '1'}``) ``parse_bits`` raises an ApiError that names the ``bits`` field.
Seeded NumPy RNG with plain pytest (Decision 6), no Hypothesis.

Invalid strings come in kinds: wrong length (including the fixed lengths 0, 63 and 65), one or more
characters replaced by another ASCII character, whitespace inserted, a trailing newline or CRLF,
and Unicode digits that are not ASCII ``0``/``1`` (Arabic-Indic, Devanagari, fullwidth, superscript).
Each generated case is checked against the oracle "length is 64 and every character is 0 or 1"
before it is used, so a generator mistake cannot pass silently.
"""

import numpy as np
import pytest

from app.contract import FROZEN_MESSAGE_BITS as MESSAGE_BITS
from app.request import ApiError, parse_bits

SEED = 20261203
N_VALID = 100
N_INVALID = 120

WHITESPACE = [" ", "\t", "\n", "\r", "\x0b", "\x0c", "\u00a0", "\u2003", "\u3000"]
UNICODE_DIGITS = [
    "\u0660", "\u0661",  # Arabic-Indic 0 and 1
    "\u0966", "\u0967",  # Devanagari 0 and 1
    "\uff10", "\uff11",  # fullwidth 0 and 1
    "\u2070", "\u00b9",  # superscript 0 and 1
    "\U0001d7ce", "\U0001d7cf",  # mathematical bold 0 and 1
]
OTHER_ASCII = [chr(c) for c in range(0x21, 0x7F) if chr(c) not in "01"]
INVALID_KINDS = ("length", "other_char", "whitespace", "trailing_newline", "unicode_digit")


def _is_valid(text: str) -> bool:
    return len(text) == MESSAGE_BITS and set(text) <= {"0", "1"}


def _bit_string(rng: np.random.Generator, length: int) -> str:
    return "".join("1" if b else "0" for b in rng.integers(0, 2, size=length))


def _valid(index: int) -> str:
    fixed = ["0" * MESSAGE_BITS, "1" * MESSAGE_BITS, "01" * (MESSAGE_BITS // 2)]
    if index < len(fixed):
        return fixed[index]
    return _bit_string(np.random.default_rng([SEED, 0, index]), MESSAGE_BITS)


def _replace(rng: np.random.Generator, text: str, pool: list[str]) -> str:
    chars = list(text)
    count = int(rng.integers(1, 4))
    for pos in rng.choice(len(chars), size=count, replace=False):
        chars[int(pos)] = pool[int(rng.integers(0, len(pool)))]
    return "".join(chars)


def _invalid(index: int) -> str:
    fixed = ["", "0" * 63, "1" * 65, _valid(3)[:63], _valid(3) + "0"]
    if index < len(fixed):
        return fixed[index]
    rng = np.random.default_rng([SEED, 1, index])
    base = _bit_string(rng, MESSAGE_BITS)
    kind = INVALID_KINDS[index % len(INVALID_KINDS)]
    if kind == "length":
        length = int(rng.integers(0, 3 * MESSAGE_BITS))
        if length == MESSAGE_BITS:
            length += 1 + int(rng.integers(0, MESSAGE_BITS))
        return _bit_string(rng, length)
    if kind == "other_char":
        return _replace(rng, base, OTHER_ASCII)
    if kind == "whitespace":
        ws = WHITESPACE[int(rng.integers(0, len(WHITESPACE)))]
        where = int(rng.integers(0, 3))
        if where == 0:
            return ws + base                       # leading
        if where == 1:
            return base + ws                       # trailing
        return _replace(rng, base, WHITESPACE)     # in place, length stays 64
    if kind == "trailing_newline":
        return base + ("\n" if rng.integers(0, 2) else "\r\n")
    return _replace(rng, base, UNICODE_DIGITS)     # unicode_digit, length stays 64


@pytest.mark.parametrize("index", range(N_VALID), ids=lambda i: f"seed{SEED}-valid{i}")
def test_valid_bits_round_trip_to_the_embedder_input(index: int) -> None:
    text = _valid(index)
    where = f"seed {SEED}, valid case {index}, text {text!r}"
    assert _is_valid(text), f"generator produced an invalid string; {where}"

    bits = parse_bits(text, MESSAGE_BITS)

    assert isinstance(bits, np.ndarray), where
    assert bits.dtype == np.float32, where
    assert bits.shape == (1, MESSAGE_BITS), where
    for i, ch in enumerate(text):
        want = 1.0 if ch == "1" else 0.0
        assert float(bits[0][i]) == want, f"bits[0][{i}] = {bits[0][i]}, want {want}; {where}"
    back = "".join("1" if float(v) == 1.0 else "0" for v in bits[0])
    assert back == text, f"reading the values back gives {back!r}; {where}"


@pytest.mark.parametrize("index", range(N_INVALID), ids=lambda i: f"seed{SEED}-invalid{i}")
def test_invalid_bits_raise_naming_the_bits_field(index: int) -> None:
    text = _invalid(index)
    where = f"seed {SEED}, invalid case {index}, text {text!r}"
    assert not _is_valid(text), f"generator produced a valid string; {where}"

    with pytest.raises(ApiError) as info:
        parse_bits(text, MESSAGE_BITS)

    assert info.value.field == "bits", where
    assert info.value.status == 400, where


def test_invalid_cases_cover_every_kind_and_the_fixed_lengths() -> None:
    texts = [_invalid(i) for i in range(N_INVALID)]
    lengths = {len(t) for t in texts}
    assert {0, MESSAGE_BITS - 1, MESSAGE_BITS + 1} <= lengths
    assert any(t.endswith("\n") for t in texts)
    assert any(set(t) & set(WHITESPACE) for t in texts)
    assert any(set(t) & set(UNICODE_DIGITS) for t in texts)
    assert any(set(t) & set(OTHER_ASCII) for t in texts)
