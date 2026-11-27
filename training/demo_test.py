"""Plain-script checks for the demo pipeline: python demo_test.py."""
import re
import sys
from pathlib import Path

from message import _encode, crc7, encode_message, wrong_bits

FORMAT_DOC = Path(__file__).resolve().parent.parent / "docs" / "message-format.md"


def _clean_vectors():
    text = FORMAT_DOC.read_text(encoding="utf-8")
    block = text.split("<!-- tilemark-test-vectors:begin -->", 1)[1]
    block = re.split(r"<!-- tilemark-test-vectors:end -->", block, 1)[0]
    block = block.split("### Corrupted test vectors")[0]
    rows = re.findall(r"^\|\s*(\d+)\s*\|[^|]*\|[^|]*\|[^|]*\|\s*`([01]{64})`", block, re.M)
    return [(int(i), [int(c) for c in b]) for i, b in rows]


def check_message():
    vectors = _clean_vectors()
    assert len(vectors) == 6, f"expected 6 clean vectors, parsed {len(vectors)}"
    for pid, bits in vectors:
        # Product_ID 0 is reserved in encode_message, so the doc's 0 vector
        # is checked against the unguarded core.
        got = _encode(pid) if pid == 0 else encode_message(pid)
        assert got == bits, f"vector {pid}: encoder output differs from the doc"
        assert wrong_bits(got, bits) == 0
    assert (crc7(0), crc7(1), crc7(2)) == (0x7F, 0x76, 0x6D), "crc7 values"
    assert encode_message(1001)[63] == 0, "spare bit must be 0"
    flipped = list(encode_message(1001))
    flipped[5] ^= 1
    flipped[63] ^= 1  # spare bit is not counted
    assert wrong_bits(flipped, encode_message(1001)) == 1, "wrong_bits"
    for bad in (0, -1, 2**32):
        try:
            encode_message(bad)
        except ValueError as e:
            assert "1 to 4294967295" in str(e), f"message for {bad}: {e}"
        else:
            raise AssertionError(f"encode_message({bad}) did not raise")


def main():
    failed = False
    for name, fn in list(globals().items()):
        if name.startswith("check_") and callable(fn):
            try:
                fn()
                print(f"{name} PASS")
            except Exception as e:  # noqa: BLE001
                failed = True
                print(f"{name} FAIL: {e}")
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main()
