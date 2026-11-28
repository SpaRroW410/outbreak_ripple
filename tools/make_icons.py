"""Draw the PNG app icons (same design as web/icons/icon.svg) with the standard library.

Run `python -m tools.make_icons` after changing the design; the PNGs are committed.
"any" icons have rounded corners; the "maskable" icon fills the square and keeps the
rings inside the central safe zone so Android can crop it to any shape.
"""

from __future__ import annotations

import math
import struct
import zlib
from pathlib import Path

ICONS = Path(__file__).resolve().parent.parent / "web" / "icons"
BLUE = (11, 92, 138)
WHITE = (255, 255, 255)
GOLD = (255, 211, 110)
# (radius, half stroke width, opacity) on a 512 grid, as in icon.svg
RINGS = ((72, 14, 1.0), (136, 10, 0.75), (196, 7, 0.45))
DOT = 26
SAMPLES = 3  # sub-pixel samples per axis, for smooth edges

Colour = tuple[float, float, float]


def _blend(base: Colour, top: tuple[int, int, int], alpha: float) -> Colour:
    return (base[0] + (top[0] - base[0]) * alpha, base[1] + (top[1] - base[1]) * alpha,
            base[2] + (top[2] - base[2]) * alpha)


def _point(x: float, y: float, corner: float, scale: float) -> tuple[Colour, float]:
    """Colour and coverage at one point of the 512 grid."""
    if corner > 0:
        cx, cy = min(max(x, corner), 512 - corner), min(max(y, corner), 512 - corner)
        if math.hypot(x - cx, y - cy) > corner:
            return (0.0, 0.0, 0.0), 0.0
    colour: Colour = (float(BLUE[0]), float(BLUE[1]), float(BLUE[2]))
    distance = math.hypot(x - 256, y - 256) / scale
    for radius, half_width, opacity in RINGS:
        if abs(distance - radius) <= half_width:
            colour = _blend(colour, WHITE, opacity)
    if distance <= DOT:
        colour = _blend(colour, GOLD, 1.0)
    return colour, 1.0


def draw(size: int, maskable: bool) -> bytes:
    """RGBA pixel rows (with PNG filter bytes) for one icon."""
    corner = 0.0 if maskable else 96.0
    scale = 0.8 if maskable else 1.0  # keep rings in the maskable safe zone
    rows = bytearray()
    step = 512 / size
    for py in range(size):
        rows.append(0)
        for px in range(size):
            red = green = blue = cover = 0.0
            for sy in range(SAMPLES):
                for sx in range(SAMPLES):
                    x = (px + (sx + 0.5) / SAMPLES) * step
                    y = (py + (sy + 0.5) / SAMPLES) * step
                    colour, alpha = _point(x, y, corner, scale)
                    red += colour[0] * alpha
                    green += colour[1] * alpha
                    blue += colour[2] * alpha
                    cover += alpha
            n = SAMPLES * SAMPLES
            if cover > 0:
                rows += bytes((round(red / cover), round(green / cover), round(blue / cover),
                               round(255 * cover / n)))
            else:
                rows += bytes((0, 0, 0, 0))
    return bytes(rows)


def png(size: int, pixels: bytes) -> bytes:
    """A minimal PNG file (8-bit RGBA)."""
    def chunk(kind: bytes, data: bytes) -> bytes:
        return (struct.pack(">I", len(data)) + kind + data
                + struct.pack(">I", zlib.crc32(kind + data) & 0xFFFFFFFF))
    header = struct.pack(">IIBBBBB", size, size, 8, 6, 0, 0, 0)
    return (b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", header)
            + chunk(b"IDAT", zlib.compress(pixels, 9)) + chunk(b"IEND", b""))


def main() -> None:
    """Write icon-192.png, icon-512.png and icon-maskable-512.png."""
    for name, size, maskable in (("icon-192.png", 192, False), ("icon-512.png", 512, False),
                                 ("icon-maskable-512.png", 512, True)):
        (ICONS / name).write_bytes(png(size, draw(size, maskable)))
        print(f"wrote {ICONS / name}")


if __name__ == "__main__":
    main()
