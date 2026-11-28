"""Anonymous participant codes (SDD 8).

A code is 8 symbols of Crockford base 32 (no I, L, O, U) plus one check
symbol, shown as XXXX-XXXX-C. It is made from random bytes supplied by the
caller (the web page uses `crypto.getRandomValues`), never from anything the
participant types, so it cannot be traced back to a name or roll number. The
check symbol catches every single wrong symbol when a student writes the code down.
"""

from __future__ import annotations

from collections.abc import Sequence

ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"
ENTROPY_BYTES = 5  # 40 bits = 8 symbols of 5 bits
_BODY_SYMBOLS = 8


def _check_symbol(body: str) -> str:
    """Weighted sum of symbol values modulo 32.

    The weights 1, 3, 5, ... are odd, so every weight is invertible modulo 32 and
    any single wrong symbol changes the check symbol.
    """
    total = sum((2 * index + 1) * ALPHABET.index(symbol) for index, symbol in enumerate(body))
    return ALPHABET[total % len(ALPHABET)]


def make_code(entropy: Sequence[int]) -> str:
    """Participant code from exactly ENTROPY_BYTES random bytes (0..255 each)."""
    if len(entropy) != ENTROPY_BYTES or any(not 0 <= byte <= 255 for byte in entropy):
        raise ValueError(f"participant code needs {ENTROPY_BYTES} random bytes")
    number = int.from_bytes(bytes(entropy), "big")
    body = "".join(ALPHABET[(number >> (5 * (7 - i))) & 31] for i in range(_BODY_SYMBOLS))
    return f"{body[:4]}-{body[4:]}-{_check_symbol(body)}"


def is_valid_code(code: str) -> bool:
    """True if `code` has the right shape and check symbol."""
    parts = code.split("-")
    if len(parts) != 3 or len(parts[0]) != 4 or len(parts[1]) != 4 or len(parts[2]) != 1:
        return False
    body = parts[0] + parts[1]
    if any(symbol not in ALPHABET for symbol in body + parts[2]):
        return False
    return _check_symbol(body) == parts[2]
