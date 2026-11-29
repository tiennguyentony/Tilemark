"""The 64-bit Message format of docs/message-format.md (the authority).

Layout, Message index 0 to 63: ID_Field 0-31 (MSB first), CRC_Field 32-38
(CRC-7, MSB first), Parity_Field 39-62 (BCH(63,39), x^23 at index 39),
Spare_Field 63 (always 0).
"""

ID_MIN = 1
ID_MAX = 2**32 - 1
_GEN = 0x1DB2777  # BCH(63,39) generator g(x), degree 24


def crc7(product_id: int) -> int:
    """CRC-7 (poly 0x09, init 0, no reflection, final XOR 0x7F) over the 32 ID bits."""
    reg = 0x00
    for b in range(31, -1, -1):
        fb = ((reg >> 6) & 1) ^ ((product_id >> b) & 1)
        reg = (reg << 1) & 0x7F
        if fb:
            reg ^= 0x09
    return reg ^ 0x7F


def _bch_parity(data: int) -> int:
    """Remainder of data(x) * x^24 divided by g(x); data is the 39 ID+CRC bits."""
    rem = data << 24
    for bit in range(62, 23, -1):
        if (rem >> bit) & 1:
            rem ^= _GEN << (bit - 24)
    return rem


def _encode(product_id: int) -> list[int]:
    """Unguarded core (allows the reserved Product_ID 0, used by doc vector checks)."""
    crc = crc7(product_id)
    data = (product_id << 7) | crc
    word = (data << 24) | _bch_parity(data)  # 63-bit codeword, MSB = index 0
    return [(word >> (62 - i)) & 1 for i in range(63)] + [0]


def encode_message(product_id: int) -> list[int]:
    """64 ints (0 or 1); index i is Message index i. Product_ID 0 is reserved."""
    if (not isinstance(product_id, int) or isinstance(product_id, bool)
            or not ID_MIN <= product_id <= ID_MAX):
        raise ValueError(
            f"Product_ID must be an integer from 1 to 4294967295, got {product_id!r}")
    return _encode(product_id)


def wrong_bits(bits, message) -> int:
    """Count of mismatches between bits and message in indices 0 to 62."""
    return sum(1 for i in range(63) if int(bits[i]) != int(message[i]))
