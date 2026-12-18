"""Small, dependency-free multi-resolution Windows app icon, matching the game badge."""

import math
import struct
import zlib


def png(n):
    def block(tag, body):
        raw = tag + body
        return struct.pack(">I", len(body)) + raw + struct.pack(">I", zlib.crc32(raw))

    def pixel(x, y):
        if max(abs(x) - 12, 0) ** 2 + max(abs(y) - 12, 0) ** 2 > 11**2:
            return (0, 0, 0, 0)
        c, s = math.cos(0.65), math.sin(0.65)
        x, y = (x + 1) * c + (y - 1) * s, (y - 1) * c - (x + 1) * s
        track = abs(abs(x) - 10.5) < 3.25 and abs(y) < 12.5
        ring = x * x + y * y
        body = abs(x) < 9 and -9 < y < 10
        barrel = abs(x) < 2.3 and -18.2 < y < 0
        if barrel or ((track or body) and not 24 < ring < 50):
            return (17, 23, 32, 255)
        return (193, 246, 105, 255)

    image = bytearray()
    for j in range(n):
        image.append(0)
        for i in range(n):
            colors = [
                pixel((i + x) * 48 / n - 24, (j + y) * 48 / n - 24)
                for x in (0.25, 0.75)
                for y in (0.25, 0.75)
            ]
            image.extend(sum(p) // 4 for p in zip(*colors))
    return (
        b"\x89PNG\r\n\x1a\n"
        + block(b"IHDR", struct.pack(">IIBBBBB", n, n, 8, 6, 0, 0, 0))
        + block(b"IDAT", zlib.compress(image, 9))
        + block(b"IEND", b"")
    )


def make_icon(path):
    sizes = [16, 24, 32, 48, 64, 128, 256]
    head = struct.pack("<HHH", 0, 1, len(sizes))
    data = b""
    for n in sizes:
        part = png(n)
        head += struct.pack(
            "<BBBBHHII", n % 256, n % 256, 0, 0, 1, 32, len(part), 6 + 16 * len(sizes) + len(data)
        )
        data += part
    path.write_bytes(head + data)
