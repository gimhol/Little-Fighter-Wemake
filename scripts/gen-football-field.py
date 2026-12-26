#!/usr/bin/env python3
"""Regenerate the panoramic football-field background artwork.

The output is written to lf2s/origin/extra_data/bg/football_field/.
It needs Pillow and numpy.  All coordinates below are "background units"
(the logical 2200-unit panorama); files are painted at 2x for crisp scaling.
"""

from __future__ import annotations

import math
import random
from functools import lru_cache
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont


ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "lf2s/origin/extra_data/bg/football_field"
FONTS = Path("C:/Windows/Fonts")
W = 2200
S = 2  # output pixels per background unit


def hexrgb(value: str) -> tuple[int, int, int]:
    value = value.lstrip("#")
    return tuple(int(value[i : i + 2], 16) for i in (0, 2, 4))


def rgba(value: str | tuple[int, int, int], alpha: int = 255) -> tuple[int, int, int, int]:
    c = hexrgb(value) if isinstance(value, str) else value
    return (int(c[0]), int(c[1]), int(c[2]), int(alpha))


def mix(a: str | tuple[int, int, int], b: str | tuple[int, int, int], t: float) -> tuple[int, int, int]:
    ca = hexrgb(a) if isinstance(a, str) else a
    cb = hexrgb(b) if isinstance(b, str) else b
    return tuple(int(round(ca[i] + (cb[i] - ca[i]) * t)) for i in range(3))


@lru_cache(maxsize=256)
def font(name: str, size: float) -> ImageFont.FreeTypeFont:
    return ImageFont.truetype(str(FONTS / name), max(1, int(round(size))))


def text_width(draw: ImageDraw.ImageDraw, text: str, fnt: ImageFont.FreeTypeFont, tracking: float = 0) -> float:
    if not tracking:
        return draw.textlength(text, font=fnt)
    return sum(draw.textlength(ch, font=fnt) for ch in text) + tracking * max(0, len(text) - 1)


def draw_text(
    draw: ImageDraw.ImageDraw,
    x: float,
    y: float,
    text: str,
    fnt: ImageFont.FreeTypeFont,
    fill,
    anchor: str = "mm",
    tracking: float = 0,
):
    """Pillow text helper; supports optional letter spacing and any vertical anchor."""
    if not tracking:
        draw.text((x, y), text, font=fnt, fill=fill, anchor=anchor)
        return
    total = text_width(draw, text, fnt, tracking)
    v_anchor = anchor[1] if len(anchor) > 1 else "m"
    if anchor[0] == "m":
        cur = x - total / 2
    elif anchor[0] == "r":
        cur = x - total
    else:
        cur = x
    for ch in text:
        draw.text((cur, y), ch, font=fnt, fill=fill, anchor="l" + v_anchor)
        cur += draw.textlength(ch, font=fnt) + tracking


def fit_font(
    draw: ImageDraw.ImageDraw,
    text: str,
    name: str,
    max_width: float,
    start_size: float,
    min_size: float = 8,
    tracking: float = 0,
) -> ImageFont.FreeTypeFont:
    size = start_size
    while size > min_size:
        f = font(name, size)
        if text_width(draw, text, f, tracking) <= max_width:
            return f
        size -= 1
    return font(name, min_size)


def gradient_rgb(w: int, h: int, stops: list[tuple[float, str]]) -> np.ndarray:
    """Vertical gradient; stops are (0..1, colour)."""
    stops = [(p, hexrgb(c)) for p, c in stops]
    xs = np.array([p for p, _ in stops], dtype=np.float32)
    cols = np.array([c for _, c in stops], dtype=np.float32)
    ts = np.linspace(0, 1, h, dtype=np.float32)
    rows = np.stack([np.interp(ts, xs, cols[:, i]) for i in range(3)], axis=1)
    return np.repeat(rows[:, None, :], w, axis=1).astype(np.float32)


def save_rgba(arr: np.ndarray, name: str):
    """arr is HxWx3 or HxWx4 float/uint8."""
    if arr.dtype != np.uint8:
        arr = np.clip(np.rint(arr), 0, 255).astype(np.uint8)
    if arr.shape[2] == 3:
        arr = np.dstack([arr, np.full(arr.shape[:2], 255, dtype=np.uint8)])
    Image.fromarray(arr, "RGBA").save(OUT / name, optimize=False)
    print("wrote", name, arr.shape[1], "x", arr.shape[0])


def smooth_noise(w: int, h: int, cell: float, seed: int) -> np.ndarray:
    """Smooth value noise in [0, 1]."""
    rng = np.random.default_rng(seed)
    gw = max(2, int(math.ceil(w / cell)) + 2)
    gh = max(2, int(math.ceil(h / cell)) + 2)
    grid = rng.random((gh, gw), dtype=np.float32)
    im = Image.fromarray(grid, "F").resize((w, h), Image.Resampling.BICUBIC)
    return np.asarray(im, dtype=np.float32)


def gen_sky():
    top, dh = 980, 200
    w, h = W * S, dh * S
    # Only the strip around y=852..905 is visible during normal play, so the
    # richest colours sit there; the rest is still painted for editor views.
    colour_stops = [
        (980, "#060f24"),
        (966, "#0c1d3d"),
        (950, "#172c57"),
        (934, "#2d3268"),
        (920, "#553b7c"),
        (908, "#8b4782"),
        (899, "#ba507c"),
        (888, "#e56971"),
        (877, "#fb8d5f"),
        (865, "#ffb263"),
        (852, "#ffd083"),
        (832, "#ffd99a"),
        (795, "#f5bf8e"),
    ]
    # gradient_rgb wants t from canvas-top to canvas-bottom.  Interpolate on global y.
    gy = top - (np.arange(h, dtype=np.float32) / S)
    stop_y = np.array([y for y, _ in colour_stops], dtype=np.float32)[::-1]
    stop_c = np.array([hexrgb(c) for _, c in colour_stops], dtype=np.float32)[::-1]
    rows = np.stack([np.interp(gy, stop_y, stop_c[:, i]) for i in range(3)], axis=1)
    arr = np.repeat(rows[:, None, :], w, axis=1).astype(np.float32)
    xx = (np.arange(w, dtype=np.float32) / S)[None, :]
    yy = gy[:, None]

    # Sunset glow + sun.
    sun_x, sun_y, sun_r = 1650.0, 879.0, 17.0
    d = np.sqrt((xx - sun_x) ** 2 + (yy - sun_y) ** 2)
    halo = np.exp(-(d / 47.0) ** 1.55)
    glow_col = np.array([255, 186, 112], dtype=np.float32)
    arr = arr + halo[:, :, None] * (glow_col - arr) * 0.62
    halo_soft = np.exp(-(d / 125.0) ** 2) * 0.17
    arr = arr + halo_soft[:, :, None] * (np.array([255, 202, 143], dtype=np.float32) - arr)
    disc = np.clip((sun_r - d) * 0.9 + 0.5, 0, 1)
    r_t = np.clip(d / sun_r, 0, 1)
    disc_col = (
        np.array([255, 246, 208], dtype=np.float32)[None, None, :] * (1 - r_t[:, :, None] * 0.32)
        + np.array([255, 188, 111], dtype=np.float32)[None, None, :] * (r_t[:, :, None] * 0.32)
    )
    arr = arr * (1 - disc[:, :, None]) + disc_col * disc[:, :, None]

    base = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), "RGB").convert("RGBA")

    # -- high, thin lilac cloud streaks -------------------------------------
    def streak_layer(shapes, colour, blur, opacity):
        mask = Image.new("L", (w, h), 0)
        md = ImageDraw.Draw(mask)
        for cx, cy, rx, ry in shapes:
            px, py = cx * S, (top - cy) * S
            md.ellipse((px - rx * S, py - ry * S, px + rx * S, py + ry * S), fill=255)
        mask = mask.filter(ImageFilter.GaussianBlur(blur * S))
        a = (np.asarray(mask, dtype=np.float32) / 255.0 * opacity)
        layer = Image.new("RGBA", (w, h), rgba(colour, 0))
        layer.putalpha(Image.fromarray(np.clip(a * 255, 0, 255).astype(np.uint8), "L"))
        return layer

    high = [
        (120, 900, 120, 2.0), (180, 902, 95, 1.4), (292, 899, 100, 1.7),
        (515, 897, 105, 1.6), (590, 900, 95, 1.2), (704, 901, 68, 1.0),
        (960, 895, 98, 1.8), (1020, 893, 76, 1.3), (1125, 897, 86, 1.2),
        (1390, 901, 92, 1.4), (1445, 898, 52, 1.2), (1557, 891, 56, 0.9),
        (1690, 889, 62, 1.0), (1788, 899, 100, 1.3), (1860, 902, 92, 1.3),
        (2020, 898, 128, 1.8), (2110, 901, 80, 1.2),
    ]
    base = Image.alpha_composite(base, streak_layer(high, (255, 192, 193), 1.4, 0.38))
    cool_high = [
        (60, 905, 95, 1.1), (350, 904, 125, 1.0), (790, 904, 110, 1.2),
        (1210, 904, 98, 1.15), (1480, 903, 92, 1.0), (1910, 905, 160, 1.0), (2140, 904, 100, 1.2),
    ]
    base = Image.alpha_composite(base, streak_layer(cool_high, (224, 173, 213), 1.0, 0.32))

    # -- warm, sculpted cloud banks ----------------------------------------
    # Each bank is a union of ellipses; rows are shaded from sunlit peach to violet shadow.
    banks = [
        [(110, 891, 62, 4.8), (170, 890, 44, 6.2), (230, 891, 53, 5.4), (303, 890, 60, 4.8),
         (372, 892, 55, 3.8), (438, 893, 50, 2.6), (492, 894, 44, 1.8)],
        [(812, 891, 40, 2.4), (865, 890, 50, 4.3), (925, 889, 35, 5.0), (974, 890, 31, 3.3),
         (1020, 891, 42, 2.1)],
        [(1452, 887, 38, 3.0), (1503, 885, 41, 5.0), (1548, 886, 27, 3.3), (1592, 889, 37, 2.0)],
        [(1808, 892, 44, 3.2), (1862, 890, 50, 5.2), (1924, 890, 48, 5.8), (1990, 891, 54, 4.0),
         (2052, 893, 42, 2.6), (2115, 894, 36, 1.8)],
        [(574, 889, 27, 2.0), (605, 889, 34, 3.1), (646, 890, 29, 2.0)],
    ]
    cloud_mask = Image.new("L", (w, h), 0)
    md = ImageDraw.Draw(cloud_mask)
    for bank in banks:
        for cx, cy, rx, ry in bank:
            px, py = cx * S, (top - cy) * S
            md.ellipse((px - rx * S, py - ry * S, px + rx * S, py + ry * S), fill=255)
    cloud_mask = cloud_mask.filter(ImageFilter.GaussianBlur(0.55 * S))
    cm = np.asarray(cloud_mask, dtype=np.float32) / 255.0
    # Shade each cloud pixel by its height inside the bank: top is lit by the sun.
    top_c = np.array([255, 224, 166], dtype=np.float32)
    mid_c = np.array([236, 137, 130], dtype=np.float32)
    low_c = np.array([105, 63, 125], dtype=np.float32)
    # Upper puffs catch the setting sun; their undersides go plum/violet.
    n = smooth_noise(w, h, 12 * S, 5) - 0.5
    t = np.clip((gy[:, None] - 883.0) / 10.0 + n * 0.26, 0, 1)
    lo_to_mid = np.clip(t / 0.50, 0, 1)[:, :, None]
    mid_to_top = np.clip((t - 0.50) / 0.50, 0, 1)[:, :, None]
    ccol = low_c[None, None, :] * (1 - lo_to_mid) + mid_c[None, None, :] * lo_to_mid
    ccol = ccol * (1 - mid_to_top) + top_c[None, None, :] * mid_to_top
    # bright rim on the upper edge
    rim_mask = cloud_mask.filter(ImageFilter.GaussianBlur(0.45 * S))
    shifted = Image.new("L", (w, h), 0)
    shifted.paste(rim_mask, (0, int(1.8 * S)))
    rim = np.clip((np.asarray(rim_mask, dtype=np.float32) - np.asarray(shifted, dtype=np.float32)) / 180.0, 0, 1)
    ccol = ccol + rim[:, :, None] * (np.array([255, 232, 193], dtype=np.float32) - ccol) * 0.60
    ca = np.clip(cm * 0.86, 0, 1)
    carr = np.dstack([
        np.clip(ccol, 0, 255),
        ca * 255,
    ])
    # premultiplied alpha not needed by Pillow; colours are straight.
    cimg = Image.fromarray(np.clip(np.rint(carr), 0, 255).astype(np.uint8), "RGBA")
    base = Image.alpha_composite(base, cimg)

    # Soft golden haze right above the roof line.
    haze = np.exp(-((gy[:, None] - 851.0) / 8.0) ** 2) * 0.22
    ba = np.asarray(base, dtype=np.float32)
    ba[:, :, :3] = ba[:, :, :3] * (1 - haze[:, :, None]) + np.array([255, 205, 139], dtype=np.float32) * haze[:, :, None]

    # A few tiny birds drawn at 4x then reduced so their silhouettes stay delicate.
    birds = Image.new("RGBA", (W * 4, dh * 4), (0, 0, 0, 0))
    bd = ImageDraw.Draw(birds)
    for bx, by, sc in [(588, 891, 1.0), (603, 894, 0.8), (616, 890, 0.7), (1275, 897, 0.7), (1289, 900, 0.55)]:
        px, py = bx * 4, (top - by) * 4
        pts = [
            (px - 7 * sc, py - 2.5 * sc), (px - 2.5 * sc, py - 1.0 * sc), (px, py + 1.3 * sc),
            (px + 3.0 * sc, py - 1.4 * sc), (px + 7.5 * sc, py - 2.8 * sc),
            (px + 3.2 * sc, py - 0.3 * sc), (px, py + 3.0 * sc), (px - 2.8 * sc, py + 0.2 * sc),
        ]
        bd.polygon(pts, fill=(37, 30, 64, 200))
    birds = birds.resize((w, h), Image.Resampling.LANCZOS)
    base = Image.alpha_composite(base, birds)
    out = np.asarray(base)
    save_rgba(out[:, :, :4], "sky.png")


def paste_rounded_gradient(
    dst: Image.Image,
    x0: float,
    y0: float,
    x1: float,
    y1: float,
    radius: float,
    stops: list[tuple[float, str]],
    outline=None,
    outline_w: float = 0,
):
    """Paint a rounded, vertically shaded rectangle onto an RGBA canvas (render pixels)."""
    x0, y0, x1, y1 = [int(round(v)) for v in (x0, y0, x1, y1)]
    ww, hh = max(1, x1 - x0), max(1, y1 - y0)
    grad = Image.fromarray(np.clip(gradient_rgb(ww, hh, stops), 0, 255).astype(np.uint8), "RGB").convert("RGBA")
    mask = Image.new("L", (ww, hh), 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, ww - 1, hh - 1), radius=max(0, int(round(radius))), fill=255)
    grad.putalpha(mask)
    dst.alpha_composite(grad, (x0, y0))
    if outline is not None and outline_w > 0:
        ImageDraw.Draw(dst).rounded_rectangle(
            (x0, y0, x1 - 1, y1 - 1), radius=max(0, int(round(radius))), outline=outline, width=max(1, int(round(outline_w)))
        )


def draw_flame(draw: ImageDraw.ImageDraw, cx: float, cy: float, size: float, outer, inner=None):
    """Small stylized flame icon, size is full height."""
    pts = [
        (-0.02, -0.52), (0.05, -0.26), (0.22, -0.36), (0.30, -0.10), (0.30, 0.15),
        (0.18, 0.39), (0.0, 0.50), (-0.20, 0.40), (-0.32, 0.16), (-0.29, -0.05),
        (-0.17, -0.20), (-0.10, -0.05), (0.02, -0.14), (-0.11, -0.34),
    ]
    poly = [(cx + x * size, cy + y * size) for x, y in pts]
    draw.polygon(poly, fill=outer)
    if inner is not None:
        pts2 = [
            (0.02, -0.10), (0.18, 0.04), (0.21, 0.20), (0.11, 0.37), (0.0, 0.43),
            (-0.12, 0.36), (-0.18, 0.21), (-0.12, 0.10), (-0.04, 0.16), (-0.03, 0.0),
        ]
        draw.polygon([(cx + x * size, cy + y * size) for x, y in pts2], fill=inner)


def draw_star(draw: ImageDraw.ImageDraw, cx: float, cy: float, outer: float, inner: float, points: int, fill, rotation: float = -90):
    pts = []
    for i in range(points * 2):
        ang = math.radians(rotation + i * 180 / points)
        rr = outer if i % 2 == 0 else inner
        pts.append((cx + math.cos(ang) * rr, cy + math.sin(ang) * rr))
    draw.polygon(pts, fill=fill)


def gen_skyline():
    """Distant skyline, floodlight masts and the big video scoreboard.

    The layer sits behind the roof: only the part from y=852 upward shows during play.
    """
    top, dh, R = 920, 88, 4
    ow, oh = W * R, dh * R

    def X(x: float) -> float:
        return x * R

    def Y(y: float) -> float:
        return (top - y) * R

    canvas = Image.new("RGBA", (ow, oh), (0, 0, 0, 0))
    d = ImageDraw.Draw(canvas)
    mast_xs = [360, 790, 1410, 1840]

    # --- soft warm halos around the lamp banks -----------------------------
    glow = Image.new("RGBA", (ow, oh), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    for xc in mast_xs:
        cx, cy = X(xc), Y(894)
        gd.ellipse((cx - 118 * R, cy - 44 * R, cx + 118 * R, cy + 44 * R), fill=(255, 184, 105, 80))
        gd.ellipse((cx - 58 * R, cy - 25 * R, cx + 58 * R, cy + 25 * R), fill=(255, 225, 157, 110))
    glow = glow.filter(ImageFilter.GaussianBlur(18 * R))
    canvas = Image.alpha_composite(canvas, glow)
    d = ImageDraw.Draw(canvas)

    # --- very distant city roofs and hills --------------------------------
    rng = random.Random(83)
    skyline = Image.new("RGBA", (ow, oh), (0, 0, 0, 0))
    sd = ImageDraw.Draw(skyline)
    sd.rectangle((0, Y(840), ow, oh), fill=(31, 29, 65, 255))
    x = -10.0
    while x < W + 10:
        bw = rng.uniform(12, 44)
        # Keep the distant roofs under the stadium canopy.  Only the masts,
        # sky and scoreboard are meant to rise above the roofline.
        bh = rng.uniform(0.5, 4.0)
        by = 840 + bh
        col = mix("#25244f", "#3c315f", rng.random())
        sd.rectangle((X(x), Y(by), X(x + bw), Y(839)), fill=rgba(col))
        if rng.random() < 0.70:
            # tiny warm windows
            cols = max(1, int(bw / 6))
            for cc in range(cols):
                if rng.random() < 0.55:
                    wx = x + 2.5 + cc * 5.0
                    wy = by - rng.uniform(3, 7)
                    sd.rectangle((X(wx), Y(wy), X(wx + 1.5), Y(wy - 1.3)), fill=(255, 209, 130, 180))
        if rng.random() < 0.15:
            sd.line((X(x + bw / 2), Y(by), X(x + bw / 2), Y(by + rng.uniform(3, 7))), fill=(44, 40, 81, 255), width=R)
        x += bw + rng.uniform(1, 5)
    skyline = skyline.filter(ImageFilter.GaussianBlur(0.35 * R))
    # Only the part above the roof is needed, but let the silhouette continue below.
    canvas = Image.alpha_composite(canvas, skyline)
    d = ImageDraw.Draw(canvas)

    # --- four floodlight masts --------------------------------------------
    for xc in mast_xs:
        # tapered steel mast
        top_w, bottom_w = 5.4, 3.2
        poly = [
            (X(xc - top_w), Y(884)), (X(xc + top_w), Y(884)),
            (X(xc + bottom_w), Y(830)), (X(xc - bottom_w), Y(830)),
        ]
        d.polygon(poly, fill=(14, 25, 45, 255))
        # edge light from the setting sun
        d.line((X(xc - top_w + 0.7), Y(884), X(xc - bottom_w + 0.6), Y(830)), fill=(117, 103, 109, 220), width=max(1, int(R * 0.55)))
        d.line((X(xc + top_w - 0.8), Y(884), X(xc + bottom_w - 0.6), Y(830)), fill=(48, 71, 98, 230), width=max(1, int(R * 0.55)))
        # cross-bracing on the visible part
        yy = 832.0
        while yy < 882:
            draw_y = yy + 6.5
            d.line((X(xc - 3.0), Y(yy), X(xc + 3.0), Y(draw_y)), fill=(53, 71, 96, 230), width=max(1, int(R * 0.5)))
            d.line((X(xc + 3.0), Y(yy), X(xc - 3.0), Y(draw_y)), fill=(46, 61, 88, 210), width=max(1, int(R * 0.5)))
            yy += 6.5
        # bracket under the lamp bank
        d.line((X(xc), Y(884), X(xc), Y(878.5)), fill=(14, 25, 45, 255), width=int(R * 3.6))
        d.line((X(xc - 20), Y(882.8), X(xc), Y(878.7)), fill=(22, 37, 60, 255), width=int(R * 1.5))
        d.line((X(xc + 20), Y(882.8), X(xc), Y(878.7)), fill=(22, 37, 60, 255), width=int(R * 1.5))

        # lamp housing (slightly flared)
        bank = [(X(xc - 49), Y(902.4)), (X(xc - 45.5), Y(903.3)), (X(xc + 45.5), Y(903.3)),
                (X(xc + 49), Y(902.4)), (X(xc + 47), Y(883.2)), (X(xc + 44.2), Y(881.8)),
                (X(xc - 44.2), Y(881.8)), (X(xc - 47), Y(883.2))]
        d.polygon(bank, fill=(8, 17, 32, 255))
        d.line(bank + [bank[0]], fill=(72, 91, 115, 255), width=max(1, int(R * 0.7)))
        # glowing lamp tiles: 6 columns x 2 rows
        cols, rows = 6, 2
        lamp_w, lamp_h, gap_x, gap_y = 10.8, 6.3, 2.3, 2.3
        inner_w = cols * lamp_w + (cols - 1) * gap_x
        left = xc - inner_w / 2
        top_y = 900.0
        for rr in range(rows):
            for cc in range(cols):
                lx = left + cc * (lamp_w + gap_x)
                ty = top_y - rr * (lamp_h + gap_y)
                warm = 1.0 - rng.uniform(0.0, 0.11)
                ctop = tuple(int(v * warm) for v in (255, 250, 222))
                cbot = tuple(int(v * warm) for v in (255, 213, 124))
                d.rounded_rectangle((X(lx), Y(ty), X(lx + lamp_w), Y(ty - lamp_h)), radius=int(R * 1.25), fill=(255, 232, 167, 255))
                # hot core
                d.rounded_rectangle(
                    (X(lx + 1.3), Y(ty - 0.9), X(lx + lamp_w - 1.3), Y(ty - lamp_h + 1.2)),
                    radius=int(R * 0.9), fill=rgba(ctop, 255),
                )
                d.ellipse((X(lx + 2.6), Y(ty - 2.0), X(lx + lamp_w - 2.6), Y(ty - lamp_h + 2.1)), fill=rgba(cbot, 220))
        # tiny warm front rim
        d.line((X(xc - 44.5), Y(902.1), X(xc + 44.5), Y(902.1)), fill=(255, 225, 156, 110), width=max(1, int(R * 0.45)))

    # Keep the distant skyline / floodlights on their own layer behind the roof.
    out = canvas.resize((W * S, dh * S), Image.Resampling.LANCZOS)
    out.save(OUT / "skyline.png")
    print("wrote skyline.png", out.size[0], "x", out.size[1])

    # --- centre video scoreboard (own layer, drawn in front of the roof) ----
    canvas = Image.new("RGBA", (ow, oh), (0, 0, 0, 0))
    d = ImageDraw.Draw(canvas)
    sx0, sx1, sy_top, sy_bot = 922.0, 1278.0, 902.0, 846.5
    scx = (sx0 + sx1) / 2

    # coloured halo behind the frame
    sg = Image.new("RGBA", (ow, oh), (0, 0, 0, 0))
    sgd = ImageDraw.Draw(sg)
    sgd.rounded_rectangle((X(sx0 - 5), Y(sy_top + 3), X(sx1 + 5), Y(sy_bot - 2)), radius=int(9 * R), fill=(243, 170, 90, 100))
    sgd.rounded_rectangle((X(sx0 + 8), Y(sy_top + 1.5), X(sx1 - 8), Y(sy_bot - 0.5)), radius=int(8 * R), fill=(84, 189, 205, 68))
    sg = sg.filter(ImageFilter.GaussianBlur(4.6 * R))
    canvas = Image.alpha_composite(canvas, sg)
    d = ImageDraw.Draw(canvas)

    # outer frame, then screen
    paste_rounded_gradient(
        canvas, X(sx0), Y(sy_top), X(sx1), Y(sy_bot), 8.5 * R,
        [(0, "#24314b"), (0.12, "#111d34"), (0.65, "#081323"), (1, "#050a14")],
        outline=(231, 181, 104, 255), outline_w=1.05 * R,
    )
    d = ImageDraw.Draw(canvas)
    paste_rounded_gradient(
        canvas, X(sx0 + 4.6), Y(sy_top - 4.7), X(sx1 - 4.6), Y(sy_bot + 4.8), 4.2 * R,
        [(0, "#0b1d3b"), (0.55, "#101737"), (1, "#21103f")],
        outline=(40, 69, 93, 255), outline_w=0.55 * R,
    )
    d = ImageDraw.Draw(canvas)

    # inner screen subtle diagonal light sheen
    sheen = Image.new("RGBA", (ow, oh), (0, 0, 0, 0))
    shd = ImageDraw.Draw(sheen)
    shd.polygon([(X(sx0 + 15), Y(sy_top - 6)), (X(sx0 + 128), Y(sy_top - 6)),
                 (X(sx0 + 75), Y(sy_bot + 6)), (X(sx0 + 15), Y(sy_bot + 6))], fill=(128, 194, 236, 16))
    shd.polygon([(X(sx1 - 90), Y(sy_top - 6)), (X(sx1 - 24), Y(sy_top - 6)),
                 (X(sx1 - 24), Y(sy_bot + 6)), (X(sx1 - 142), Y(sy_bot + 6))], fill=(238, 143, 206, 12))
    smask = Image.new("L", (ow, oh), 0)
    ImageDraw.Draw(smask).rounded_rectangle((X(sx0 + 5), Y(sy_top - 5), X(sx1 - 5), Y(sy_bot + 5)), radius=int(4 * R), fill=255)
    sheen.putalpha(ImageChops_multiply(sheen.getchannel("A"), smask))
    canvas = Image.alpha_composite(canvas, sheen)
    d = ImageDraw.Draw(canvas)

    # golden title ribbon
    paste_rounded_gradient(
        canvas, X(sx0 + 9), Y(sy_top - 8.4), X(sx1 - 9), Y(sy_top - 19.4), 2.3 * R,
        [(0, "#ffe19a"), (0.45, "#ffd078"), (1, "#eaa44f")],
    )
    d = ImageDraw.Draw(canvas)
    title_c = "#1b1e3c"
    title_f = font("bahnschrift.ttf", 7.6 * R)
    draw_text(d, X(scx), Y(888.2), "LEGACY ARENA", title_f, title_c, anchor="mm", tracking=1.25 * R)

    # score row
    main_y = 874.7
    score_f = font("ariblk.ttf", 22.5 * R)
    team_l = font("ariblk.ttf", 9.6 * R)
    # home side colour is warm, away side is icy blue
    draw_text(d, X(984), Y(main_y), "FLAME", team_l, "#ffd48b", anchor="mm", tracking=0.35 * R)
    draw_text(d, X(1216), Y(main_y), "FROST", team_l, "#bfe8ff", anchor="mm", tracking=0.35 * R)
    # soft shadow for the big score
    draw_text(d, X(scx + 0.8), Y(main_y - 0.8), "2 : 1", score_f, (4, 8, 21, 255), anchor="mm")
    draw_text(d, X(scx), Y(main_y), "2 : 1", score_f, "#fff8de", anchor="mm")
    # tiny home/away indicator bars under the team names
    d.rounded_rectangle((X(950), Y(866.7), X(1018), Y(865.1)), radius=int(0.8 * R), fill=(255, 157, 111, 235))
    d.rounded_rectangle((X(1182), Y(866.7), X(1250), Y(865.1)), radius=int(0.8 * R), fill=(104, 202, 240, 235))

    # ticker bar
    d.rounded_rectangle((X(sx0 + 9), Y(861.8), X(sx1 - 9), Y(852.6)), radius=int(2.2 * R), fill=(4, 12, 27, 238))
    ticker_f = font("consolab.ttf", 5.9 * R)
    draw_text(d, X(scx - 54), Y(857.1), "78:24", ticker_f, "#ffd47d", anchor="mm", tracking=0.2 * R)
    d.ellipse((X(scx - 23.4), Y(858.4), X(scx - 20.8), Y(855.8)), fill="#ef7a70")
    draw_text(d, X(scx + 43), Y(857.1), "CHAMPIONS FINAL", ticker_f, "#9cdcf2", anchor="mm", tracking=0.26 * R)

    # LED scanlines over the screen area
    for gy in np.arange(890.0, 850.0, -1.2):
        d.line((X(sx0 + 6), Y(gy), X(sx1 - 6), Y(gy)), fill=(0, 0, 0, 26), width=max(1, int(R * 0.23)))

    # thin highlights at frame corners
    d.line((X(sx0 + 10), Y(sy_top - 1.5), X(sx0 + 42), Y(sy_top - 1.5)), fill=(255, 230, 177, 150), width=max(1, int(R * 0.45)))
    d.line((X(sx1 - 42), Y(sy_top - 1.5), X(sx1 - 10), Y(sy_top - 1.5)), fill=(255, 230, 177, 150), width=max(1, int(R * 0.45)))

    out = canvas.resize((W * S, dh * S), Image.Resampling.LANCZOS)
    out.save(OUT / "scoreboard.png")
    print("wrote scoreboard.png", out.size[0], "x", out.size[1])


def ImageChops_multiply(a: Image.Image, b: Image.Image) -> Image.Image:
    from PIL import ImageChops
    return ImageChops.multiply(a, b)


HOME_KIT = ["#e94f4f", "#f26b5e", "#f79359", "#ffbf5c", "#ffd684", "#b82e4d", "#7e2945", "#f6ecde", "#283d62", "#5f6fa3"]
AWAY_KIT = ["#19b9bf", "#36c9da", "#62d5ef", "#a4e5fb", "#eef9ff", "#2478bb", "#285ea7", "#6b72df", "#a58df5", "#16899a"]
NEUTRAL_KIT = ["#ffd166", "#f5efe0", "#ef6c74", "#c44772", "#3b82c4", "#59c7dc", "#f2a35f", "#7656c9", "#2c426d", "#e0535a"]
SKIN = ["#f8d6b8", "#f1c19b", "#dfaa80", "#c68b66", "#9e674d", "#7c4c3d", "#5c392f", "#ffdcc5", "#e8b58d", "#b77a58"]
HAIR = ["#1d1a23", "#2b2026", "#3e2a25", "#593720", "#7b4a27", "#a87435", "#d6a552", "#ead7a5", "#622a32", "#252738", "#b7b4b2"]
ACCENT = ["#fff3d3", "#ffd166", "#ff6b79", "#59d8e8", "#ffffff", "#ff9a5e", "#c59bff", "#59d8a0"]


def kit_for(x: float, rng: random.Random, upper: bool = False) -> tuple[str, str, str]:
    """Home red/gold end, a bright neutral centre, and a teal/ice away end."""
    r = rng.random()
    if x < 630:
        kit = HOME_KIT
    elif x < 870:
        kit = HOME_KIT if r < 0.72 else NEUTRAL_KIT
    elif x < 1330:
        kit = NEUTRAL_KIT if r < 0.58 else (HOME_KIT if r < 0.81 else AWAY_KIT)
    elif x < 1570:
        kit = AWAY_KIT if r < 0.72 else NEUTRAL_KIT
    else:
        kit = AWAY_KIT
    col = rng.choice(kit)
    skin = rng.choice(SKIN)
    hair = rng.choice(HAIR)
    if upper:
        # seats are in the shade of the roof - slightly cooler and quieter
        col = "#" + "".join(f"{int(v):02x}" for v in mix(col, "#172944", 0.46))
        skin = "#" + "".join(f"{int(v):02x}" for v in mix(skin, "#222e4a", 0.31))
        hair = "#" + "".join(f"{int(v):02x}" for v in mix(hair, "#0f192a", 0.36))
    return col, skin, hair


def draw_fan(draw: ImageDraw.ImageDraw, R: float, X, Y, x: float, gy: float, s: float, rng: random.Random, palette=None, quiet=False):
    """One stylised supporter, in background units. (x, gy) is the centre of the head."""
    if palette is None:
        col, skin, hair = kit_for(x, rng)
    else:
        col, skin, hair = palette
    c2 = "#" + "".join(f"{int(v):02x}" for v in mix(col, "#ffffff", 0.21))
    cdark = "#" + "".join(f"{int(v):02x}" for v in mix(col, "#111526", 0.27))
    raised = rng.random() < (0.055 if quiet else 0.15)
    if raised:
        # two little arms either side of the head
        for sign in (-1, 1):
            hx = x + sign * rng.uniform(1.8, 2.8) * s
            hy = gy + rng.uniform(2.0, 4.3) * s
            draw.line((X(x + sign * 1.55 * s), Y(gy - 1.25 * s), X(hx), Y(hy)), fill=rgba(c2), width=max(1, int(R * 0.7 * s)))
            rr = 0.62 * s
            draw.ellipse((X(hx - rr), Y(hy + rr), X(hx + rr), Y(hy - rr)), fill=rgba(skin))
    # shoulders / torso
    bw, bh = 4.25 * s, 3.25 * s
    by0, by1 = gy - 1.6 * s, gy - 1.6 * s - bh
    draw.rounded_rectangle((X(x - bw / 2), Y(by0), X(x + bw / 2), Y(by1)), radius=max(1, int(R * bw * 0.33)), fill=rgba(col))
    # shaded lower body / fold
    draw.rounded_rectangle(
        (X(x - bw * 0.36), Y(by1 + bh * 0.28), X(x + bw * 0.36), Y(by1 + bh * 0.04)),
        radius=max(1, int(R * bw * 0.18)), fill=rgba(cdark, 210),
    )
    # neck and head
    nr = 0.72 * s
    draw.ellipse((X(x - nr), Y(gy - 0.8 * s), X(x + nr), Y(gy - 2.05 * s)), fill=rgba(skin))
    hr = 1.25 * s
    draw.ellipse((X(x - hr), Y(gy + hr), X(x + hr), Y(gy - hr)), fill=rgba(hair))
    fr = 1.02 * s
    draw.ellipse((X(x - fr), Y(gy + fr - 0.34 * s), X(x + fr), Y(gy - fr - 0.34 * s)), fill=rgba(skin))
    # hair tuft / cap at the top
    style = rng.random()
    if quiet:
        style = 0.30 if rng.random() < 0.80 else 0.66
    if style < 0.42:
        draw.pieslice((X(x - hr), Y(gy + hr + 0.15 * s), X(x + hr), Y(gy - hr + 0.15 * s)), 188, 352, fill=rgba(hair))
    elif style < 0.60:
        draw.pieslice((X(x - hr * 1.05), Y(gy + hr + 0.35 * s), X(x + hr * 1.05), Y(gy - hr + 0.35 * s)), 178, 362, fill=rgba(rng.choice(ACCENT)))
    elif style < 0.75:
        # bun
        draw.ellipse((X(x - 0.55 * s), Y(gy + hr + 0.5 * s), X(x + 0.55 * s), Y(gy + hr - 0.6 * s)), fill=rgba(hair))
    if rng.random() < (0.17 if quiet else 0.25):
        sc = rng.choice(ACCENT)
        draw.rounded_rectangle(
            (X(x - bw * 0.56), Y(gy - 1.13 * s), X(x + bw * 0.56), Y(gy - 1.95 * s)),
            radius=max(1, int(R * 0.55 * s)), fill=rgba(sc),
        )


def gen_stand():
    """Roof, hospitality boxes, press fascia and the shaded upper deck."""
    top, dh, R = 852, 82, 4
    ow, oh = W * R, dh * R

    def X(x: float) -> float:
        return x * R

    def Y(y: float) -> float:
        return (top - y) * R

    canvas = Image.new("RGBA", (ow, oh), (0, 0, 0, 0))
    rng = random.Random(271828)

    # ------------------------------------------------------------------ roof
    roof_bottom = 839.2

    def roof_top(x: float) -> float:
        # a shallow arch: highest at the centre, feathering down at the two ends
        return 852.0 - 3.2 * (abs(x - W / 2) / (W / 2)) ** 1.7

    pts_top = [(X(x), Y(roof_top(x))) for x in np.arange(0, W + 0.1, 5)]
    roof_poly = pts_top + [(X(W), Y(roof_bottom)), (X(0), Y(roof_bottom))]
    roof_mask = Image.new("L", (ow, oh), 0)
    ImageDraw.Draw(roof_mask).polygon(roof_poly, fill=255)
    roof_grad = np.zeros((oh, ow, 4), dtype=np.float32)
    y0p, y1p = int(Y(852.0)), int(Y(838.5))
    stop_p = [(0, "#29496a"), (0.22, "#1b3654"), (0.55, "#11243e"), (1, "#091526")]
    grad_rows = gradient_rgb(ow, y1p - y0p, stop_p)
    roof_grad[y0p:y1p, :, :3] = grad_rows
    roof_grad[y0p:y1p, :, 3] = 255
    roof_img = Image.fromarray(np.clip(np.rint(roof_grad), 0, 255).astype(np.uint8), "RGBA")
    roof_img.putalpha(roof_mask)
    canvas = Image.alpha_composite(canvas, roof_img)
    d = ImageDraw.Draw(canvas)

    # standing seams / corrugated steel ribs following the arch
    for idx, x in enumerate(np.arange(3, W, 6.2)):
        ty = roof_top(float(x))
        d.line((X(float(x)), Y(ty - 0.8), X(float(x)), Y(roof_bottom - 0.4)), fill=(74, 112, 146, 80 if idx % 2 else 110), width=max(1, int(R * 0.55)))
    # broad soft specular sweep on the metal
    spec = Image.new("RGBA", (ow, oh), (0, 0, 0, 0))
    sd = ImageDraw.Draw(spec)
    sd.polygon([(X(700), Y(853)), (X(1450), Y(853)), (X(1650), Y(838)), (X(460), Y(838))], fill=(211, 168, 119, 32))
    spec = spec.filter(ImageFilter.GaussianBlur(5 * R))
    spec.putalpha(ImageChops_multiply(spec.getchannel("A"), roof_mask))
    canvas = Image.alpha_composite(canvas, spec)
    d = ImageDraw.Draw(canvas)
    # warm rim along the top edge
    rim_pts = [(X(x), Y(roof_top(x))) for x in np.arange(0, W + 0.1, 4)]
    d.line(rim_pts, fill=(255, 183, 108, 95), width=max(2, int(R * 2.0)), joint="curve")
    d.line(rim_pts, fill=(255, 222, 161, 245), width=max(1, int(R * 0.9)), joint="curve")

    # ---------------------------------------------------------- front fascia
    # bright LED fascia just below the roof edge
    paste_rounded_gradient(
        canvas, X(0), Y(840.8), X(W), Y(833.2), 0.01 * R,
        [(0, "#203852"), (0.25, "#112840"), (1, "#061222")],
    )
    d = ImageDraw.Draw(canvas)
    d.line((X(0), Y(840.3), X(W), Y(840.3)), fill=(255, 202, 123, 240), width=max(1, int(R * 0.7)))
    d.line((X(0), Y(838.8), X(W), Y(838.8)), fill=(48, 79, 105, 130), width=max(1, int(R * 0.4)))
    # small sponsor / stadium wordmark in the centre and diamond marks in outer bays
    fascia_font = font("bahnschrift.ttf", 5.3 * R)
    draw_text(d, X(1100), Y(837.1), "L E G A C Y   A R E N A", fascia_font, "#f6cb80", anchor="mm", tracking=0.55 * R)
    for bay in range(8):
        centre = bay * 275 + 137.5
        if not (840 < centre < 1360):
            draw_star(d, X(centre), Y(836.9), 2.4 * R, 1.1 * R, 4, (245, 193, 112, 230))
            d.line((X(centre - 26), Y(837.1), X(centre - 8), Y(837.1)), fill=(190, 151, 102, 150), width=max(1, int(R * 0.35)))
            d.line((X(centre + 8), Y(837.1), X(centre + 26), Y(837.1)), fill=(190, 151, 102, 150), width=max(1, int(R * 0.35)))

    # --------------------------------------------------- hospitality windows
    suite_top, suite_bot = 833.3, 813.6
    d.rectangle((X(0), Y(suite_top), X(W), Y(suite_bot)), fill=(6, 14, 27, 255))
    for bay in range(8):
        bx0, bx1 = bay * 275.0 + 6.0, (bay + 1) * 275.0 - 6.0
        # outer warm interior
        warm_top = rng.choice(["#ffe3a1", "#ffd998", "#ffd28b", "#ffe7ad"])
        warm_bot = rng.choice(["#e78a50", "#dc7c50", "#cc6b4f", "#e6955c"])
        paste_rounded_gradient(
            canvas, X(bx0), Y(suite_top - 0.8), X(bx1), Y(suite_bot + 0.4), 1.4 * R,
            [(0, "#6f4250"), (0.055, warm_top), (0.42, warm_bot), (0.82, "#8b4350"), (1, "#3a2035")],
        )
        d = ImageDraw.Draw(canvas)
        # vertical mullions splitting each hospitality box into glazed panes
        n_panes = 6
        pane_w = (bx1 - bx0) / n_panes
        for j in range(1, n_panes):
            mx = bx0 + j * pane_w
            d.rectangle((X(mx - 0.75), Y(suite_top - 0.8), X(mx + 0.75), Y(suite_bot + 0.5)), fill=(20, 27, 44, 245))
            d.line((X(mx - 0.5), Y(suite_top - 1.5), X(mx - 0.5), Y(suite_bot + 1)), fill=(98, 92, 104, 110), width=max(1, int(R * 0.3)))
        # little interior details: chandeliers, silhouettes, tables
        for j in range(n_panes):
            px0 = bx0 + j * pane_w
            # ceiling light
            lx = px0 + pane_w * 0.5
            d.ellipse((X(lx - 1.25), Y(suite_top - 2.2), X(lx + 1.25), Y(suite_top - 4.3)), fill=(255, 248, 209, 235))
            if j % 2 == 0:
                # standing silhouette at the glass
                hx = px0 + pane_w * rng.uniform(0.35, 0.68)
                hr = rng.uniform(1.1, 1.5)
                hy = 821.7 + rng.uniform(-0.6, 0.6)
                d.ellipse((X(hx - hr), Y(hy + hr), X(hx + hr), Y(hy - hr)), fill=(66, 35, 47, 235))
                d.rounded_rectangle((X(hx - 2.6), Y(hy - 0.7), X(hx + 2.6), Y(suite_bot + 0.6)), radius=int(1.2 * R), fill=(62, 34, 47, 235))
            else:
                # a seated guest / table lamp
                hx = px0 + pane_w * rng.uniform(0.32, 0.72)
                hr = rng.uniform(0.95, 1.25)
                hy = 820.5 + rng.uniform(-0.5, 0.5)
                d.ellipse((X(hx - hr), Y(hy + hr), X(hx + hr), Y(hy - hr)), fill=(79, 41, 49, 225))
                d.rounded_rectangle((X(hx - 2.2), Y(hy - 1.1), X(hx + 2.2), Y(suite_bot + 0.5)), radius=int(1.1 * R), fill=(72, 37, 48, 225))
        # warm glow behind the glass at the ceiling edge + subtle glass reflection
        d.line((X(bx0 + 2), Y(suite_top - 1.1), X(bx1 - 2), Y(suite_top - 1.1)), fill=(255, 244, 197, 180), width=max(1, int(R * 0.65)))
        d.line((X(bx0 + 2), Y(suite_bot + 1.3), X(bx1 - 2), Y(suite_bot + 1.3)), fill=(255, 210, 134, 130), width=max(1, int(R * 0.45)))
        # glass shine stripes
        sheen = Image.new("RGBA", (ow, oh), (0, 0, 0, 0))
        shd = ImageDraw.Draw(sheen)
        for j in range(n_panes):
            px0 = bx0 + j * pane_w
            if rng.random() < 0.62:
                shd.polygon([(X(px0 + 2.5), Y(suite_top - 1.4)), (X(px0 + 8.2), Y(suite_top - 1.4)),
                             (X(px0 + 3.4), Y(suite_bot + 1.4)), (X(px0 + 1.5), Y(suite_bot + 1.4))], fill=(255, 244, 208, 26))
        canvas = Image.alpha_composite(canvas, sheen)
        d = ImageDraw.Draw(canvas)

    # structural columns between bays and at the two ends
    for bay in range(9):
        px = bay * 275.0
        px = min(max(px, 3.0), W - 3.0)
        d.rounded_rectangle((X(px - 3.6), Y(suite_top + 0.4), X(px + 3.6), Y(suite_bot - 0.6)), radius=int(1.1 * R), fill=(12, 24, 41, 255))
        d.line((X(px - 2.3), Y(suite_top + 0.5), X(px - 2.3), Y(suite_bot - 0.8)), fill=(83, 108, 133, 210), width=max(1, int(R * 0.65)))
        d.line((X(px + 1.9), Y(suite_top), X(px + 1.9), Y(suite_bot - 0.8)), fill=(35, 54, 78, 230), width=max(1, int(R * 0.55)))
        # tiny warm brackets at the top of each column
        d.rounded_rectangle((X(px - 4.4), Y(suite_top + 1.6), X(px + 4.4), Y(suite_top - 0.3)), radius=int(0.8 * R), fill=(222, 168, 103, 240))

    # ------------------------------------------------------- upper seating tier
    deck_top, deck_bot = 813.9, 770.0
    d.rectangle((X(0), Y(deck_top), X(W), Y(deck_bot)), fill=(7, 16, 30, 255))
    # stepped concrete seating bands
    rows = 10
    row_gap = 4.25
    first_row_y = 810.7
    for r in range(rows):
        y_top = first_row_y + 1.7 - r * row_gap
        y_bot = y_top - row_gap + 0.35
        if y_top > deck_top:
            y_top = deck_top
        fill = "#11233a" if r % 2 == 0 else "#0c1a2e"
        d.rectangle((X(0), Y(y_top), X(W), Y(y_bot)), fill=rgba(fill))
        d.line((X(0), Y(y_top), X(W), Y(y_top)), fill=(28, 52, 78, 140), width=max(1, int(R * 0.35)))
    # gently lit dark aisles between bays
    for bay in range(9):
        px = bay * 275.0
        if bay in (0, 8):
            px = 8 if bay == 0 else W - 8
        d.rectangle((X(px - 4.2), Y(deck_top), X(px + 4.2), Y(deck_bot)), fill=(7, 15, 28, 252))
        d.line((X(px - 3.0), Y(deck_top), X(px - 3.0), Y(deck_bot)), fill=(54, 72, 93, 135), width=max(1, int(R * 0.4)))
        for yy in np.arange(deck_top - 2.1, deck_bot, -row_gap):
            d.line((X(px - 2.8), Y(yy), X(px + 2.8), Y(yy)), fill=(98, 113, 127, 115), width=max(1, int(R * 0.35)))

    # tiny shaded fans filling the upper bowl
    for r in range(rows - 1, -1, -1):
        gy = first_row_y - r * row_gap
        s = 0.61 + (rows - 1 - r) / (rows - 1) * 0.28
        step = 4.55 * s + 0.40
        x = rng.uniform(0, step)
        row_shift = rng.uniform(0, 1.4)
        while x < W:
            near_aisle = min(abs(x - 275 * b) for b in range(9)) < (4.7 + 1.7 * s)
            if near_aisle or rng.random() < 0.035:
                x += step * rng.uniform(0.8, 1.2)
                continue
            # a tiny bit of jitter in height/scale - avoids a mechanical grid
            sc = s * rng.uniform(0.9, 1.1)
            palette = kit_for(x, rng, upper=True)
            draw_fan(d, R, X, Y, x, gy + row_shift + rng.uniform(-0.25, 0.25), sc * 0.88, rng, palette, quiet=True)
            x += step * rng.uniform(0.88, 1.14)

    # Roof shade mutes the upper-tier mosaic so that the bright lower tier,
    # LED boards and pitch remain the focal points.
    shade = Image.new("RGBA", (ow, oh), (0, 0, 0, 0))
    shd = ImageDraw.Draw(shade)
    shd.rectangle((X(0), Y(deck_top), X(W), Y(deck_bot)), fill=(7, 20, 41, 58))
    shd.rectangle((X(0), Y(deck_top + 0.1), X(W), Y(deck_top - 6.0)), fill=(6, 18, 38, 62))
    canvas = Image.alpha_composite(canvas, shade)
    d = ImageDraw.Draw(canvas)

    # cool metallic safety rail along the front edge (partly hidden by lower tier)
    d.rectangle((X(0), Y(774.6), X(W), Y(772.8)), fill=(27, 43, 62, 240))
    d.line((X(0), Y(774.2), X(W), Y(774.2)), fill=(115, 140, 162, 180), width=max(1, int(R * 0.45)))

    out = canvas.resize((W * S, dh * S), Image.Resampling.LANCZOS)
    out.save(OUT / "stand.png")
    print("wrote stand.png", out.size[0], "x", out.size[1])


def _stamp_waving_flag(canvas: Image.Image, R: float, x: float, top_rel: float, w: float, h: float,
                       palette: tuple[str, str, str], style: str, phase: float, direction: int = 1):
    """A little wind-blown flag, kept crisp by supersampling its tiny cloth."""
    pad = 7
    fw, fh = int(math.ceil(w * R)) + pad * 2, int(math.ceil((h + 8) * R)) + pad * 2
    mask = Image.new("L", (fw, fh), 0)
    md = ImageDraw.Draw(mask)

    def cloth_y(t: float) -> float:
        return pad + (math.sin(phase + t * math.pi * 2.15) * 1.45 + math.sin(phase * 0.7 + t * math.pi * 4.3) * 0.45) * R + t * 0.6 * R

    top_pts = [(pad + direction * w * R * t, cloth_y(t)) for t in np.linspace(0, 1, 23)]
    bot_pts = [(pad + direction * w * R * t, cloth_y(t) + h * R * (1.0 - 0.10 * math.sin(math.pi * t))) for t in np.linspace(1, 0, 23)]
    md.polygon(top_pts + bot_pts, fill=255)
    pattern = Image.new("RGBA", (fw, fh), (0, 0, 0, 0))
    pd = ImageDraw.Draw(pattern)
    a, b, c = palette
    if style == "hoops":
        # hoops perpendicular to the flag pole
        for i, col in enumerate([a, b, a, c, a]):
            x0 = pad + direction * (w * R * i / 5.0)
            x1 = pad + direction * (w * R * (i + 1) / 5.0 + 1)
            pd.rectangle((min(x0, x1), 0, max(x0, x1), fh), fill=rgba(col))
    elif style == "sash":
        pd.rectangle((0, 0, fw, fh), fill=rgba(a))
        for off in (-0.2, 1.0, 2.2):
            pd.polygon([(pad + direction * w * R * (off + 0.34), 0), (pad + direction * w * R * (off + 0.62), 0),
                        (pad + direction * w * R * (off + 0.02), fh), (pad + direction * w * R * (off - 0.26), fh)], fill=rgba(c))
        pd.rectangle((0, pad + 1.9 * R, fw, pad + 2.8 * R), fill=rgba(b))
        pd.rectangle((0, pad + (h - 3.3) * R, fw, pad + (h - 2.4) * R), fill=rgba(b))
    elif style == "checker":
        pd.rectangle((0, 0, fw, fh), fill=rgba(a))
        cs = w * R / 5.2
        for iy in range(-1, 8):
            for ix in range(-1, 9):
                if (ix + iy) % 2 == 0:
                    x0 = pad + direction * ix * cs
                    y0 = pad + iy * cs * 0.72
                    pd.rectangle((min(x0, x0 + direction * cs), y0, max(x0, x0 + direction * cs), y0 + cs * 0.72), fill=rgba(b))
        pd.rectangle((0, pad + 2.0 * R, fw, pad + 3.0 * R), fill=rgba(c))
        pd.rectangle((0, pad + (h - 3.2) * R, fw, pad + (h - 2.2) * R), fill=rgba(c))
    else:
        # horizontal bands in the club colours
        for i, col in enumerate([a, b, c, b, a]):
            y0 = pad + (h * R) * i / 5.0
            y1 = pad + (h * R) * (i + 1) / 5.0 + 1
            pd.rectangle((0, y0, fw, y1), fill=rgba(col))
    # gentle light/shadow along the waving folds
    for i in range(7):
        t = (i + 0.5) / 7
        xx = pad + direction * w * R * t
        pd.line((xx, 0, xx, fh), fill=(255, 255, 255, 24) if i % 2 else (0, 0, 0, 28), width=max(1, int(R * 1.1)))
    pattern.putalpha(ImageChops_multiply(pattern.getchannel("A"), mask))
    canvas.alpha_composite(pattern, (int(round(x * R)) - pad, int(round(top_rel * R)) - pad))


def gen_crowd():
    """The bright, lively lower tier: supporters, scarves, flags and tifo banners."""
    top, dh, R = 774, 54, 4
    ow, oh = W * R, dh * R
    rng = random.Random(20261226)

    base = gradient_rgb(ow, oh, [(0, "#172e49"), (0.42, "#10253e"), (1, "#09182b")])
    canvas = Image.fromarray(np.clip(base, 0, 255).astype(np.uint8), "RGB").convert("RGBA")
    d = ImageDraw.Draw(canvas)
    rows = 10
    row_gap = 4.42
    first_head_y = 769.9  # global background y of the back row's heads

    def X(x: float) -> float:
        return x * R

    def Y(y: float) -> float:
        return (top - y) * R

    # stepped seating bands
    for r in range(rows):
        gy = first_head_y - r * row_gap
        y_top = min(774.0, gy + row_gap / 2)
        y_bot = gy - row_gap / 2
        col = "#132b47" if r % 2 == 0 else "#0e223a"
        d.rectangle((0, Y(y_top), ow, Y(y_bot)), fill=rgba(col))
        d.line((0, Y(y_top), ow, Y(y_top)), fill=(41, 70, 98, 125), width=max(1, int(R * 0.42)))
        # seat back hints peeking out between supporters
        seat_col = (31, 57, 84, 135) if r % 2 == 0 else (26, 50, 77, 120)
        for sx in np.arange(2.0 + (r % 2) * 2.2, W, 6.4):
            d.rounded_rectangle((X(sx), Y(gy + 1.15), X(sx + 3.0), Y(gy - 1.4)), radius=int(0.65 * R), fill=seat_col)

    # stairways / gangways break the wall of colour into human-scale blocks
    gangways = [275.0 * b for b in range(1, 8)]
    for gx in gangways:
        d.rectangle((X(gx - 5.6), 0, X(gx + 5.6), oh), fill=(8, 18, 33, 255))
        for r in range(rows):
            gy = first_head_y - r * row_gap
            d.line((X(gx - 4.7), Y(gy + 1.5), X(gx + 4.7), Y(gy + 1.5)), fill=(70, 87, 105, 180), width=max(1, int(R * 0.62)))
        d.line((X(gx - 5.0), 0, X(gx - 5.0), oh), fill=(53, 70, 89, 165), width=max(1, int(R * 0.55)))
        d.line((X(gx + 5.0), 0, X(gx + 5.0), oh), fill=(4, 10, 20, 230), width=max(1, int(R * 0.6)))

    # the front-tier supporters (drawn back to front so raised arms overlap naturally)
    for r in range(rows):
        gy = first_head_y - r * row_gap
        s = 0.72 + r / (rows - 1) * 0.35
        step = 5.55 * s + 0.25
        x = rng.uniform(0, step)
        while x < W:
            if min(abs(x - g) for g in gangways) < 6.6 or rng.random() < 0.035:
                x += step * rng.uniform(0.86, 1.16)
                continue
            sc = s * rng.uniform(0.92, 1.08)
            palette = kit_for(x, rng)
            draw_fan(d, R, X, Y, x, gy + rng.uniform(-0.28, 0.28), sc, rng, palette)
            x += step * rng.uniform(0.86, 1.16)

    # large, readable pieces of fan choreography: flags first, then banners.
    flag_defs = [
        # x, top-rel, width, height, palette, style, phase, direction
        (116, 11.5, 29, 14.5, ("#d53f4c", "#ffd166", "#7a1f39"), "sash", 0.2, 1),
        (496, 13.2, 26, 13.0, ("#b82e4d", "#ffe4b0", "#f79359"), "hoops", 1.4, 1),
        (726, 13.4, 24, 12.5, ("#ffd166", "#1c3055", "#e94f4f"), "checker", 2.3, 1),
        (858, 11.6, 27, 13.8, ("#8a2241", "#ffd684", "#f26b5e"), "sash", 2.9, 1),
        (1338, 11.2, 27, 13.8, ("#168f9f", "#eafaff", "#ffd166"), "sash", 0.7, -1),
        (1776, 10.8, 30, 14.5, ("#168fa3", "#d8f7ff", "#1c65a8"), "hoops", 1.1, 1),
        (1942, 13.0, 26, 13.2, ("#2478bb", "#eefaff", "#59d8e8"), "checker", 2.0, 1),
        (2080, 10.4, 25, 14.0, ("#0f798d", "#f4fbff", "#6b72df"), "sash", 2.8, -1),
    ]
    for fx, ftop, fw, fh, pal, style, phase, direction in flag_defs:
        # pole held by a supporter below; small gold finial on top
        d.line((X(fx), Y(774 - 49.6), X(fx), Y(774 - (ftop - 0.8))), fill=(27, 31, 44, 220), width=max(2, int(R * 1.25)))
        d.line((X(fx), Y(774 - 49.6), X(fx), Y(774 - (ftop - 0.8))), fill=(234, 220, 190, 245), width=max(1, int(R * 0.6)))
        d.ellipse((X(fx - 1.0), Y(774 - (ftop - 1.7)), X(fx + 1.0), Y(774 - (ftop + 0.2))), fill=(255, 210, 115, 250))
        _stamp_waving_flag(canvas, R, fx + 0.35, ftop, fw, fh, pal, style, phase, direction)
    d = ImageDraw.Draw(canvas)

    # --- tifo banners hanging over the front rail -------------------------
    banners = [
        # x0, x1, top-rel, bottom-rel, gradient, outline, text, text colour, font, start size, tracking
        (70, 360, 8.0, 25.5, [(0, "#9b1b38"), (0.52, "#cf3447"), (1, "#97213c")], (255, 209, 134, 245),
         "WE ARE ONE", "#fff2d4", "ariblk.ttf", 14.8, 0.55),
        (920, 1280, 5.8, 24.2, [(0, "#09182f"), (0.55, "#112b4d"), (1, "#17385a")], (251, 190, 96, 255),
         "WE ARE LEGACY", "#ffe3a0", "ariblk.ttf", 14.8, 0.45),
        (1502, 1722, 10.6, 25.7, [(0, "#075a76"), (0.55, "#09889a"), (1, "#0d7088")], (213, 246, 255, 255),
         "BLUE FOREVER", "#f2fdff", "segoeuib.ttf", 12.2, 1.25),
    ]
    for x0, x1, rtop, rbot, stops, outline, text, tcol, fname, start, tracking in banners:
        paste_rounded_gradient(canvas, X(x0), rtop * R, X(x1), rbot * R, 1.8 * R, stops, outline=outline, outline_w=0.85 * R)
        d = ImageDraw.Draw(canvas)
        # Translucent stitching/folds go on a separate overlay, so the alpha is
        # blended against the banner rather than punching holes in it.
        cloth_fx = Image.new("RGBA", (ow, oh), (0, 0, 0, 0))
        cfd = ImageDraw.Draw(cloth_fx)
        cfd.rounded_rectangle((X(x0 + 2.6), (rtop + 2.1) * R, X(x1 - 2.6), (rbot - 2.0) * R), radius=int(1.2 * R), outline=(255, 232, 185, 105), width=max(1, int(R * 0.38)))
        # soft vertical folds, kept inside the banner edge
        for i, frac in enumerate((0.12, 0.28, 0.44, 0.60, 0.77, 0.90)):
            fx = x0 + (x1 - x0) * frac
            cfd.polygon([(X(fx - 2.6), (rtop + 2.3) * R), (X(fx + 1.0), (rtop + 2.3) * R),
                         (X(fx + 3.8), (rbot - 2.2) * R), (X(fx + 0.2), (rbot - 2.2) * R)], fill=(255, 244, 220, 24) if i % 2 == 0 else (3, 10, 24, 38))
        canvas = Image.alpha_composite(canvas, cloth_fx)
        d = ImageDraw.Draw(canvas)
        # lettering: light tracking for big cloth banners
        f = fit_font(d, text, fname, (x1 - x0 - 22) * R, start * R, 7 * R, tracking=tracking * R)
        cy = (rtop + rbot) * 0.5 * R + 0.15 * R
        shadow_col = rgba(mix(tcol, "#030817", 0.73))
        draw_text(d, X((x0 + x1) / 2 + 0.6), cy + 0.75 * R, text, f, shadow_col, anchor="mm", tracking=tracking * R)
        draw_text(d, X((x0 + x1) / 2), cy, text, f, tcol, anchor="mm", tracking=tracking * R)
        # little brass eyelets / stitching dots at the corners
        for ex in (x0 + 3.1, x1 - 3.1):
            for ey in (rtop + 2.0, rbot - 2.0):
                d.ellipse((X(ex - 0.65), ey * R - 0.65 * R, X(ex + 0.65), ey * R + 0.65 * R), fill=(255, 233, 172, 210))
        # tiny stars flanking the centre banner title
        if text == "WE ARE LEGACY":
            draw_star(d, X(x0 + 21), cy, 3.4 * R, 1.45 * R, 5, (255, 210, 122, 235))
            draw_star(d, X(x1 - 21), cy, 3.4 * R, 1.45 * R, 5, (255, 210, 122, 235))

    # front rail / crush barrier just above the LED boards
    rail_top = 46.9
    d.rectangle((0, rail_top * R, ow, oh), fill=(7, 17, 31, 255))
    d.line((0, rail_top * R + 0.25 * R, ow, rail_top * R + 0.25 * R), fill=(113, 143, 163, 220), width=max(1, int(R * 0.65)))
    d.line((0, (rail_top + 1.4) * R, ow, (rail_top + 1.4) * R), fill=(36, 60, 83, 235), width=max(1, int(R * 0.55)))
    for px in np.arange(34, W, 71.0):
        d.rounded_rectangle((X(px - 2.2), rail_top * R, X(px + 2.2), oh), radius=int(R * 0.5), fill=(20, 39, 58, 255))
        d.line((X(px - 1.2), (rail_top + 0.5) * R, X(px - 1.2), oh), fill=(89, 116, 139, 190), width=max(1, int(R * 0.4)))
        d.ellipse((X(px - 1.1), (rail_top + 0.1) * R, X(px + 1.1), (rail_top + 2.0) * R), fill=(151, 159, 158, 240))

    out = canvas.resize((W * S, dh * S), Image.Resampling.LANCZOS)
    out.save(OUT / "crowd.png")
    print("wrote crowd.png", out.size[0], "x", out.size[1])


def _draw_football_icon(d: ImageDraw.ImageDraw, cx: float, cy: float, r: float, ink: str, light: str):
    d.ellipse((cx - r, cy - r, cx + r, cy + r), fill=rgba(light), outline=rgba(ink), width=max(2, int(r * 0.13)))
    inner = r * 0.35
    pent = []
    for i in range(5):
        ang = -math.pi / 2 + i * 2 * math.pi / 5
        pent.append((cx + math.cos(ang) * inner, cy + math.sin(ang) * inner))
    d.polygon(pent, fill=rgba(ink))
    for px, py in pent:
        dx, dy = px - cx, py - cy
        ln = max(1.0, math.hypot(dx, dy))
        d.line((px, py, cx + dx / ln * r * 0.94, cy + dy / ln * r * 0.94), fill=rgba(ink), width=max(1, int(r * 0.09)))


def _draw_trophy_icon(d: ImageDraw.ImageDraw, cx: float, cy: float, h: float):
    gold, hi, shade = "#ffd36b", "#fff2bc", "#d68d34"
    top = cy - h * 0.48
    bowl_h = h * 0.46
    # handles
    for sgn in (-1, 1):
        bb = (cx + sgn * h * 0.34 - h * 0.18, top + h * 0.02, cx + sgn * h * 0.34 + h * 0.18, top + h * 0.36)
        d.arc(bb, 100 if sgn == -1 else 260, 260 if sgn == -1 else 420, fill=rgba(gold), width=max(2, int(h * 0.062)))
    # bowl
    d.rounded_rectangle((cx - h * 0.27, top, cx + h * 0.27, top + bowl_h), radius=int(h * 0.12), fill=rgba(gold))
    d.rectangle((cx - h * 0.255, top, cx + h * 0.255, top + h * 0.085), fill=rgba(hi))
    d.polygon([(cx + h * 0.10, top + h * 0.08), (cx + h * 0.255, top + h * 0.08), (cx + h * 0.19, top + bowl_h - h * 0.04), (cx + h * 0.10, top + bowl_h - h * 0.04)], fill=rgba(shade))
    # stem and base
    d.rounded_rectangle((cx - h * 0.07, top + bowl_h - 1, cx + h * 0.07, cy + h * 0.28), radius=int(h * 0.04), fill=rgba(gold))
    d.rounded_rectangle((cx - h * 0.22, cy + h * 0.23, cx + h * 0.22, cy + h * 0.34), radius=int(h * 0.055), fill=rgba(shade))
    d.rounded_rectangle((cx - h * 0.31, cy + h * 0.34, cx + h * 0.31, cy + h * 0.49), radius=int(h * 0.06), fill=rgba(gold))
    d.rounded_rectangle((cx - h * 0.24, cy + h * 0.36, cx + h * 0.24, cy + h * 0.395), radius=int(h * 0.025), fill=rgba(hi))
    draw_star(d, cx, top + h * 0.21, h * 0.107, h * 0.045, 5, rgba("#a8591f"))


def _draw_spark_icon(d: ImageDraw.ImageDraw, cx: float, cy: float, outer: float, fill, secondary=None, small=True):
    draw_star(d, cx, cy, outer, outer * 0.24, 4, fill, rotation=0)
    if secondary is not None:
        draw_star(d, cx + outer * 0.72, cy - outer * 0.64, outer * 0.40, outer * 0.10, 4, secondary, rotation=0)
        draw_star(d, cx - outer * 0.67, cy - outer * 0.48, outer * 0.25, outer * 0.065, 4, secondary, rotation=0)


def _draw_drop_icon(d: ImageDraw.ImageDraw, cx: float, cy: float, h: float):
    light, mid, dark = "#f0ffff", "#b8f8ff", "#6de4ef"
    top = cy - h * 0.46
    pts = [(cx, top), (cx + h * 0.19, top + h * 0.28), (cx + h * 0.27, top + h * 0.48),
           (cx + h * 0.24, top + h * 0.77), (cx + h * 0.11, top + h * 0.92), (cx, top + h * 0.95),
           (cx - h * 0.11, top + h * 0.92), (cx - h * 0.24, top + h * 0.77), (cx - h * 0.27, top + h * 0.48),
           (cx - h * 0.19, top + h * 0.28)]
    d.polygon(pts, fill=rgba(light))
    d.ellipse((cx - h * 0.20, top + h * 0.44, cx + h * 0.14, top + h * 0.85), fill=rgba(mid))
    d.ellipse((cx - h * 0.15, top + h * 0.50, cx + h * 0.02, top + h * 0.79), fill=rgba(dark))
    d.ellipse((cx - h * 0.17, top + h * 0.49, cx - h * 0.07, top + h * 0.67), fill=rgba("#ffffff"))
    # tiny bubbles
    d.ellipse((cx + h * 0.36, top + h * 0.14, cx + h * 0.48, top + h * 0.24), outline=rgba(light, 230), width=max(1, int(h * 0.035)))
    d.ellipse((cx + h * 0.46, top + h * 0.40, cx + h * 0.55, top + h * 0.49), outline=rgba(light, 210), width=max(1, int(h * 0.03)))


def _draw_shield_icon(d: ImageDraw.ImageDraw, cx: float, cy: float, h: float):
    w = h * 0.76
    top = cy - h * 0.48
    pts = [(cx - w * 0.5, top + h * 0.06), (cx - w * 0.25, top), (cx, top + h * 0.04), (cx + w * 0.25, top),
           (cx + w * 0.5, top + h * 0.06), (cx + w * 0.48, top + h * 0.55), (cx + w * 0.3, top + h * 0.80),
           (cx, top + h * 0.98), (cx - w * 0.3, top + h * 0.80), (cx - w * 0.48, top + h * 0.55)]
    d.polygon([(cx + (px - cx) * 1.06, cy + (py - cy) * 1.05) for px, py in pts], fill=rgba("#ffe6a4"))
    d.polygon(pts, fill=rgba("#f5b842"))
    inner = [(cx + (px - cx) * 0.82, cy + (py - cy) * 0.84) for px, py in pts]
    d.polygon(inner, fill=rgba("#5a1732"))
    d.line([(cx - w * 0.34, top + h * 0.30), (cx + w * 0.34, top + h * 0.66)], fill=rgba("#ffd16e"), width=max(1, int(h * 0.06)))
    lf = font("impact.ttf", h * 0.44)
    d.text((cx, cy + h * 0.015), "LF", font=lf, fill=rgba("#fff4d5"), anchor="mm")


def gen_board():
    """Panoramic LED perimeter boards with original in-world sponsors."""
    top, dh, R = 725, 45, 4
    ow, oh = W * R, dh * R

    def X(x: float) -> float:
        return x * R

    canvas = Image.new("RGBA", (ow, oh), (4, 11, 21, 255))
    d = ImageDraw.Draw(canvas)
    # thin metal top and bottom capping rails
    d.rectangle((0, 0, ow, 1.15 * R), fill=(12, 24, 39, 255))
    d.line((0, 0.35 * R, ow, 0.35 * R), fill=(84, 105, 124, 220), width=max(1, int(0.42 * R)))
    d.rectangle((0, 42.9 * R, ow, oh), fill=(4, 10, 19, 255))
    d.line((0, 43.4 * R, ow, 43.4 * R), fill=(39, 57, 77, 220), width=max(1, int(0.45 * R)))

    themes = [
        dict(name="flame", stops=[(0, "#ff9a4e"), (0.42, "#f85f47"), (1, "#bd2544")], ink="#fff9e8", sub="#57162f"),
        dict(name="wemake", stops=[(0, "#0c315e"), (0.55, "#0a5f80"), (1, "#078191")], ink="#ffffff", sub="#a8ebf8"),
        dict(name="golden", stops=[(0, "#ffe78b"), (0.45, "#ffd05b"), (1, "#f5a435")], ink="#321842", sub="#563067"),
        dict(name="legacy", stops=[(0, "#652ec0"), (0.5, "#47208f"), (1, "#271252")], ink="#ffe2a0", sub="#d7c1ff"),
        dict(name="aqua", stops=[(0, "#15c9c3"), (0.48, "#04a4b2"), (1, "#087f9f")], ink="#ffffff", sub="#d2fcff"),
        dict(name="nova", stops=[(0, "#8b42e8"), (0.5, "#b339bb"), (1, "#d73083")], ink="#fffbe8", sub="#ffe1a6"),
        dict(name="legacyfc", stops=[(0, "#9a273e"), (0.52, "#671b37"), (1, "#3b1029")], ink="#fff0c9", sub="#f6c777"),
        dict(name="flamegold", stops=[(0, "#ffd864"), (0.5, "#ffb345"), (1, "#ed7834")], ink="#5b1735", sub="#7f2a42"),
    ]

    for i, theme in enumerate(themes):
        px0, px1 = i * 275.0, (i + 1) * 275.0
        x0, x1 = px0 + 3.2, px1 - 3.2
        # dark bezel around each display
        d.rounded_rectangle((X(x0 - 1.0), 2.35 * R, X(x1 + 1.0), 42.9 * R), radius=int(3.4 * R), fill=(3, 9, 18, 255))
        paste_rounded_gradient(
            canvas, X(x0), 3.15 * R, X(x1), 42.0 * R, int(2.8 * R), theme["stops"],
            outline=(97, 126, 147, 170), outline_w=0.34 * R,
        )
        d = ImageDraw.Draw(canvas)
        ink, sub = theme["ink"], theme["sub"]
        # soft lighting shapes / diagonal ribbons (kept clear of the headlines)
        if theme["name"] == "flamegold":
            shade = "#ffe79d"
            d.polygon([(X(x1 - 5), 4.1 * R), (X(x1 - 35), 4.1 * R), (X(x1 - 77), 41.2 * R), (X(x1 - 5), 41.2 * R)], fill=rgba(mix(shade, theme["stops"][0][1], 0.38)))
        # brand artwork
        cxm = px0 + 38.5
        cym = 22.1 * R
        if theme["name"] in ("flame", "flamegold"):
            flame_outer = "#fff9e4" if theme["name"] == "flame" else "#5b1735"
            flame_inner = "#ffd36b" if theme["name"] == "flame" else "#ffb54d"
            draw_flame(d, X(cxm), cym, 34.0 * R, rgba(flame_outer), rgba(flame_inner))
            main = "FLAME"
            f_main = fit_font(d, main, "ariblk.ttf", 188 * R, 24.5 * R, 12 * R)
            draw_text(d, X(px0 + 165), 18.8 * R, main, f_main, rgba(ink), anchor="mm")
            draw_text(d, X(px0 + 165), 32.7 * R, "ENERGY", font("bahnschrift.ttf", 7.6 * R), rgba(sub), anchor="mm", tracking=2.6 * R)
        elif theme["name"] == "wemake":
            # pixel-gem mark
            gem_hi, gem_mid, gem_lo = "#ccffff", "#4bdcef", "#1477cf"
            for pts, col in [
                ([(38.5, 8.0), (52, 22), (38.5, 36), (25, 22)], gem_mid),
                ([(38.5, 8.0), (52, 22), (38.5, 26), (25, 22)], gem_hi),
                ([(25, 22), (38.5, 26), (38.5, 36), (29, 26)], gem_lo),
            ]:
                d.polygon([(X(px0 + x), y * R) for x, y in pts], fill=rgba(col))
            d.line([(X(px0 + 38.5), 8 * R), (X(px0 + 38.5), 36 * R)], fill=rgba("#ffffff"), width=max(1, int(0.7 * R)))
            main = "WEMAKE"
            f_main = fit_font(d, main, "ariblk.ttf", 185 * R, 23.0 * R, 12 * R, tracking=0.25 * R)
            draw_text(d, X(px0 + 164), 18.9 * R, main, f_main, rgba(ink), anchor="mm", tracking=0.25 * R)
            draw_text(d, X(px0 + 161), 32.7 * R, "LEGACY FLAME WAR", font("bahnschrift.ttf", 6.5 * R), rgba(sub), anchor="mm", tracking=1.05 * R)
        elif theme["name"] == "golden":
            _draw_football_icon(d, X(cxm), cym, 11.9 * R, "#2b163c", "#fff6dc")
            main = "GOLDEN GOAL"
            f_main = fit_font(d, main, "ariblk.ttf", 190 * R, 19.8 * R, 10 * R, tracking=0.0)
            draw_text(d, X(px0 + 166), 18.4 * R, main, f_main, rgba(ink), anchor="mm")
            draw_text(d, X(px0 + 165), 31.9 * R, "OFFICIAL MATCH BALL", font("bahnschrift.ttf", 6.6 * R), rgba(sub), anchor="mm", tracking=1.1 * R)
        elif theme["name"] == "legacy":
            _draw_trophy_icon(d, X(px0 + 38.5), cym, 34 * R)
            main = "LEGACY CUP"
            f_main = fit_font(d, main, "ariblk.ttf", 190 * R, 21.5 * R, 10 * R)
            draw_text(d, X(px0 + 164), 18.0 * R, main, f_main, rgba(ink), anchor="mm")
            draw_text(d, X(px0 + 164), 32.0 * R, "CHAMPIONS FINAL", font("bahnschrift.ttf", 7.1 * R), rgba(sub), anchor="mm", tracking=1.6 * R)
            # tiny stars around the icon
            _draw_spark_icon(d, X(px0 + 18), 11.0 * R, 4.7 * R, rgba("#ffe08a"), rgba("#ffe08a"))
            _draw_spark_icon(d, X(px0 + 58), 34.0 * R, 3.8 * R, rgba("#ffbf73"), None)
        elif theme["name"] == "aqua":
            _draw_drop_icon(d, X(px0 + 39), cym, 34 * R)
            main = "AQUA"
            f_main = fit_font(d, main, "ariblk.ttf", 178 * R, 26.0 * R, 12 * R, tracking=0.8 * R)
            draw_text(d, X(px0 + 161), 18.8 * R, main, f_main, rgba(ink), anchor="mm", tracking=0.8 * R)
            draw_text(d, X(px0 + 161), 32.7 * R, "PURE HYDRATION", font("bahnschrift.ttf", 7.0 * R), rgba(sub), anchor="mm", tracking=1.35 * R)
            # decorative wave line at far right
            pts = [(px0 + 226 + k * 3.1, 17.3 + math.sin(k * 1.3) * 1.7) for k in range(12)]
            d.line([(X(x), y * R) for x, y in pts], fill=rgba(sub), width=max(1, int(0.7 * R)), joint="curve")
        elif theme["name"] == "nova":
            _draw_spark_icon(d, X(px0 + 38.5), cym, 15.5 * R, rgba("#ffe886"), rgba("#fff5cf"))
            main = "NOVA"
            f_main = fit_font(d, main, "ariblk.ttf", 178 * R, 26.0 * R, 12 * R, tracking=0.6 * R)
            draw_text(d, X(px0 + 161), 18.8 * R, main, f_main, rgba(ink), anchor="mm", tracking=0.6 * R)
            draw_text(d, X(px0 + 161), 32.5 * R, "SPORT ENERGY", font("bahnschrift.ttf", 7.8 * R), rgba(sub), anchor="mm", tracking=1.12 * R)
            # tiny orbit dots
            _draw_spark_icon(d, X(px0 + 240), 12.6 * R, 4.3 * R, rgba("#ffefb0"), None)
        elif theme["name"] == "legacyfc":
            _draw_shield_icon(d, X(px0 + 38.5), cym, 34 * R)
            main = "LEGACY FC"
            f_main = fit_font(d, main, "ariblk.ttf", 188 * R, 22.0 * R, 10 * R, tracking=0.15 * R)
            draw_text(d, X(px0 + 165), 18.5 * R, main, f_main, rgba(ink), anchor="mm", tracking=0.15 * R)
            draw_text(d, X(px0 + 165), 32.2 * R, "EST. 2026  ·  HOME END", font("bahnschrift.ttf", 6.45 * R), rgba(sub), anchor="mm", tracking=1.05 * R)

        # subtle glossy highlight near the top of each panel
        d.line((X(x0 + 3), 4.45 * R, X(x1 - 3), 4.45 * R), fill=rgba(mix("#ffffff", theme["stops"][0][1], 0.45)), width=max(1, int(0.38 * R)))

    out = canvas.resize((W * S, dh * S), Image.Resampling.LANCZOS)
    arr = np.asarray(out, dtype=np.float32).copy()
    # LED pixel grid: every third output pixel is slightly darker.
    hh, ww = arr.shape[:2]
    grid = np.ones((hh, ww), dtype=np.float32)
    grid[:, 2::3] *= 0.86
    grid[2::3, :] *= 0.89
    # Smooth dot-matrix shimmer rather than hard black lines
    arr[:, :, :3] *= grid[:, :, None]
    save_rgba(arr, "board.png")


def gen_grass():
    """Lush, softly mottled turf base texture (the stripes/shadows layer sits above)."""
    top, dh = 680.5, 700
    w, h = W * S, dh * S
    base = gradient_rgb(w, h, [
        (0.00, "#237b46"),
        (0.20, "#2b8c4d"),
        (0.48, "#2d964c"),
        (0.75, "#298f46"),
        (1.00, "#217b3e"),
    ])
    rng = np.random.default_rng(8281701)
    # Several scales of organic variation: broad weather patches, medium tufts,
    # then fine per-pixel grain.  Kept low-contrast so player sprites stay readable.
    n_broad = smooth_noise(w, h, 145 * S, 11) - 0.5
    n_patch = smooth_noise(w, h, 38 * S, 12) - 0.5
    n_tuft = smooth_noise(w, h, 11 * S, 13) - 0.5
    n_hue = smooth_noise(w, h, 85 * S, 14) - 0.5
    wav = smooth_noise(w, h, 42 * S, 15) - 0.5
    lum = 1.0 + n_broad * 0.048 + n_patch * 0.052 + n_tuft * 0.060 + wav * 0.030
    arr = base * lum[:, :, None]
    # Slight yellow/blue temperature drift across the lawn
    arr[:, :, 0] += n_hue * 7.5 + n_patch * 4.0
    arr[:, :, 1] += n_broad * 4.2
    arr[:, :, 2] += -n_hue * 4.0 + n_tuft * 1.5
    # Fine pixel grain
    lum_grain = rng.normal(0.0, 4.6, (h, w)).astype(np.float32)
    grain_rgb = rng.normal(0.0, 1.0, (h, w, 3)).astype(np.float32)
    arr += lum_grain[:, :, None] + grain_rgb * 1.65
    # Short vertical streaks mimic the fine nap of a freshly cut lawn.
    streak = rng.normal(0.0, 1.0, (h // 2, w)).astype(np.float32)
    streak = np.repeat(streak, 2, axis=0)
    streak_u8 = np.clip(streak * 32.0 + 128.0, 0, 255).astype(np.uint8)
    streak_img = Image.fromarray(streak_u8, "L").filter(ImageFilter.GaussianBlur(0.42))
    streak = (np.asarray(streak_img, dtype=np.float32) - 128.0) / 32.0
    arr += streak[:, :, None] * 6.8
    # A little extra blue-green in the shaded top/apron and warmth near the near side
    yy = np.linspace(0, 1, h, dtype=np.float32)[:, None]
    arr[:, :, 0] += (yy - 0.3) * 4.0
    base_img = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), "RGB").convert("RGBA")
    del arr, base, n_broad, n_patch, n_tuft, n_hue, wav, lum, grain_rgb, streak, streak_img

    # Thousands of tiny hand-painted grass blades catch the light.  Drawing them
    # on one transparent overlay lets us composite true alpha against the base.
    blades = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    bd = ImageDraw.Draw(blades)
    light_cols = [(126, 198, 99), (151, 214, 112), (100, 182, 88), (119, 191, 91)]
    dark_cols = [(13, 86, 44), (22, 99, 49), (29, 110, 53), (8, 72, 40)]
    for _ in range(128000):
        x = rng.uniform(0, w)
        y = rng.uniform(0, h)
        light = rng.random() < 0.48
        col = rng.choice(light_cols if light else dark_cols)
        alpha = int(rng.uniform(22, 72) if light else rng.uniform(19, 61))
        ln = rng.uniform(2.8, 10.5)
        dx = rng.normal(0.0, ln * 0.34)
        # mostly upright little tufts with the occasional leaning blade
        bd.line((x, y, x + dx, y - ln), fill=(col[0], col[1], col[2], alpha), width=1)
    # A handful of broader, very soft light-catching tufts for painterly depth
    tufts = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    td = ImageDraw.Draw(tufts)
    for _ in range(1650):
        x = rng.uniform(0, w)
        y = rng.uniform(0, h)
        rr = rng.uniform(3.0, 12.0) * S * 0.5
        c = "#8ecb73" if rng.random() < 0.55 else "#125d36"
        td.ellipse((x - rr * 1.8, y - rr * 0.55, x + rr * 1.8, y + rr * 0.55), fill=rgba(c, int(rng.uniform(12, 30))))
    tufts = tufts.filter(ImageFilter.GaussianBlur(1.4 * S))
    out = Image.alpha_composite(base_img, tufts)
    out = Image.alpha_composite(out, blades)
    # The fine-grain turf is opaque and compresses much better as an indexed
    # 256-colour PNG (about 2.6 MB instead of 13.7 MB) with no visible loss.
    indexed = out.convert("RGB").quantize(colors=256, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.FLOYDSTEINBERG)
    indexed.save(OUT / "grass.png", optimize=True)
    print("wrote grass.png", indexed.size[0], "x", indexed.size[1], "(256 colours)")


def gen_stripes():
    """Transparent overlay: mowing bands, floodlight pools, soft wear and sheen."""
    top, dh = 680.5, 700
    w, h = W * S, dh * S
    xx = (np.arange(w, dtype=np.float32) / S)[None, :]
    yy = (top - np.arange(h, dtype=np.float32) / S)[:, None]
    pre = np.zeros((h, w, 3), dtype=np.float32)
    aacc = np.zeros((h, w), dtype=np.float32)

    def add(color: str | tuple[int, int, int], a: np.ndarray):
        nonlocal pre, aacc
        c = np.array(hexrgb(color) if isinstance(color, str) else color, dtype=np.float32)
        aa = np.clip(a, 0, 0.95).astype(np.float32)
        pre = pre * (1 - aa[:, :, None]) + c[None, None, :] * aa[:, :, None]
        aacc = aacc * (1 - aa) + aa

    # --- 16 alternating mowing bands, each with a gentle brush-direction ramp --
    nb = 16
    bw = W / nb
    band_f = xx / bw
    band = np.floor(band_f).astype(np.int32)
    u = band_f - band
    even = (band % 2 == 0)
    # warm sunlit cut vs cooler deeper cut
    a_even = (0.072 + 0.074 * (u ** 1.08)) * even
    a_odd = (0.070 + 0.078 * ((1 - u) ** 1.05)) * (~even)
    # crisp, anti-aliased transitions (blend only within ~1 output px)
    edge = np.minimum(u, 1 - u) * bw * S
    soft = np.clip(edge + 0.25, 0, 1)
    add((255, 236, 168), (a_even * soft).astype(np.float32))
    add((7, 48, 39), (a_odd * soft).astype(np.float32))

    # --- warm pools of floodlight spilling across the field ------------------
    pool = np.zeros((h, w), dtype=np.float32)
    for xc, yc, sx, sy, strength in [
        (360, 510, 255, 184, 0.050), (790, 545, 240, 170, 0.046),
        (1410, 525, 250, 178, 0.052), (1840, 500, 245, 180, 0.045),
        (1080, 300, 430, 218, 0.020),
    ]:
        pool += strength * np.exp(-((xx - xc) / sx) ** 2 - ((yy - yc) / sy) ** 2)
    # large venue-light bloom coming from the sun side on the right
    pool += 0.035 * np.exp(-((xx - 1650) / 620) ** 2 - ((yy - 600) / 205) ** 2)
    add((255, 244, 194), pool.astype(np.float32))

    # --- cool shadowing toward the far corners and outer apron --------------
    edge_x = np.abs(xx - W / 2) / (W / 2)
    cool = (edge_x ** 3.0) * 0.085
    add((4, 41, 49), cool.astype(np.float32) * np.ones((h, 1), dtype=np.float32))
    # bottom apron below the pitch gets a little deeper shade
    apron = np.clip((yy - 10) / 28.0, 0, 1) * 0.035
    add((3, 34, 30), apron.astype(np.float32) * np.ones((1, w), dtype=np.float32))

    # --- worn, dry patches: goalmouths, penalty spots, centre spot -----------
    wn = smooth_noise(w, h, 24 * S, 71)
    wn2 = smooth_noise(w, h, 8 * S, 72)
    warp_x = (smooth_noise(w, h, 70 * S, 73) - 0.5) * 32.0
    warp_y = (smooth_noise(w, h, 58 * S, 74) - 0.5) * 23.0
    for cx, cy, rx, ry, strength in [
        (95, 352, 72, 61, 0.30), (2105, 352, 72, 61, 0.30),
        (266, 351, 29, 20, 0.17), (1934, 351, 29, 20, 0.17),
        (1100, 352, 33, 21, 0.14),
        (240, 490, 25, 18, 0.10), (1960, 213, 25, 18, 0.10),
    ]:
        dx = (xx - cx + warp_x) / rx
        dy = (yy - cy + warp_y) / ry
        shape = np.exp(-((dx * dx + dy * dy) ** 1.35) * 1.45)
        speck = np.clip((wn - 0.34) * 1.8, 0, 1) * (0.55 + 0.45 * wn2)
        alpha = np.clip(shape * speck * strength, 0, 0.5)
        add((174, 157, 103), alpha.astype(np.float32))
        # a thin fringe of yellowed grass around the bare patch
        fr = np.exp(-(((dx * dx + dy * dy - 0.74) / 0.33) ** 2))
        add((157, 165, 82), (fr * speck * strength * 0.24).astype(np.float32))

    out = np.zeros((h, w, 4), dtype=np.float32)
    nz = aacc > 1e-6
    out[:, :, :3][nz] = pre[nz] / aacc[nz, None]
    out[:, :, 3] = aacc * 255.0
    save_rgba(out, "stripes.png")


def gen_lines():
    """Crisp, gently worn pitch markings plus mesh goal nets rendered at 2x."""
    top, dh, R = 680.5, 658, 4
    ow, oh = W * R, dh * R
    main = Image.new("L", (ow, oh), 0)
    d = ImageDraw.Draw(main)
    lw = int(round(2.85 * R))

    def pt(x: float, y: float):
        return (x * R, y * R)

    def polyline(points, fill=255, width=lw):
        d.line([pt(x, y) for x, y in points], fill=fill, width=width, joint="curve")

    # Outer boundary, halfway line
    L, Rr, T, B = 60.0, 2140.0, 25.5, 633.0
    polyline([(L, T), (Rr, T), (Rr, B), (L, B), (L, T)])
    polyline([(1100.0, T), (1100.0, B)])

    # Penalty areas and six-yard boxes
    for left in (True, False):
        px = (lambda x: x) if left else (lambda x: W - x)
        goal_x = L if left else Rr
        # penalty box
        polyline([(goal_x, 142.0), (px(385.0), 142.0), (px(385.0), 517.0), (goal_x, 517.0)])
        # six-yard box
        polyline([(goal_x, 234.0), (px(190.0), 234.0), (px(190.0), 424.0), (goal_x, 424.0)])
        # penalty arc: ellipse where it emerges from beyond the penalty box
        spot_x = px(260.0)
        spot_px = spot_x * R
        bbox = (spot_px - 194.0 * R, 329.5 * R - 95.0 * R, spot_px + 194.0 * R, 329.5 * R + 95.0 * R)
        if left:
            d.arc(bbox, start=-49.7, end=49.7, fill=255, width=lw)
        else:
            d.arc(bbox, start=130.3, end=229.7, fill=255, width=lw)
        # penalty spot (softly flattened by the same perspective as the circles)
        rx, ry = 3.25, 2.05
        d.ellipse(((spot_x - rx) * R, (329.5 - ry) * R, (spot_x + rx) * R, (329.5 + ry) * R), fill=255)

    # Centre circle and centre spot
    d.ellipse(((1100 - 202.0) * R, (329.5 - 90.0) * R, (1100 + 202.0) * R, (329.5 + 90.0) * R), outline=255, width=lw)
    d.ellipse(((1100 - 3.45) * R, (329.5 - 2.15) * R, (1100 + 3.45) * R, (329.5 + 2.15) * R), fill=255)

    # Corner arcs (same elliptical perspective as the original field)
    for cx, cy, start, end in [
        (L, T, 0.5, 89.5), (Rr, T, 90.5, 179.5), (L, B, 270.5, 359.5), (Rr, B, 180.5, 269.5),
    ]:
        rx, ry = 30.0, 16.5
        d.arc(((cx - rx) * R, (cy - ry) * R, (cx + rx) * R, (cy + ry) * R), start=start, end=end, fill=255, width=lw)

    # thicker little corner kicks? no - keep the corner spot subtle
    for cx, cy in [(L, T), (Rr, T), (L, B), (Rr, B)]:
        d.ellipse(((cx - 1.6) * R, (cy - 1.0) * R, (cx + 1.6) * R, (cy + 1.0) * R), fill=255)

    # ------------------------------------------------------------ goal nets
    net = Image.new("L", (ow, oh), 0)
    nd = ImageDraw.Draw(net)
    for left in (True, False):
        mx = (lambda x: x) if left else (lambda x: W - x)
        # A softly veiled, tapered net behind each goal line.
        mouth_top, mouth_bot = 167.0, 492.0
        back_x, front_x = 9.0, L
        back_top, back_bot = 178.0, 481.0
        corners = [(mx(front_x), mouth_top), (mx(back_x), back_top), (mx(back_x), back_bot), (mx(front_x), mouth_bot)]
        poly = [pt(x, y) for x, y in corners]
        # sort x coords for bounding mask (mirror-independent)
        xa, xb = sorted((pt(back_x, 0)[0], pt(front_x, 0)[0]))
        pmask = Image.new("L", (ow, oh), 0)
        ImageDraw.Draw(pmask).polygon(poly, fill=255)
        nd.polygon(poly, fill=24)

        grid = Image.new("L", (ow, oh), 0)
        gd = ImageDraw.Draw(grid)
        gw = max(1, int(round(0.74 * R)))
        # depth-wise warp threads
        for x in np.arange(back_x + 3.2, front_x - 1.0, 4.6):
            t = (x - back_x) / (front_x - back_x)
            yt = back_top + (mouth_top - back_top) * t
            yb = back_bot + (mouth_bot - back_bot) * t
            gd.line((pt(mx(x), yt), pt(mx(x), yb)), fill=145, width=gw)
        # horizontal weft threads, clipped to the tapered outline below
        for y in np.arange(back_top + 2.0, back_bot - 1.0, 5.2):
            gd.line((pt(back_x, y), pt(front_x, y)), fill=145, width=gw)
        grid = ImageChops_multiply(grid, pmask)
        net = Image.fromarray(np.maximum(np.asarray(net), np.asarray(grid)), "L")
        nd = ImageDraw.Draw(net)
        # back rail / side rails of the goal frame
        fw = int(round(1.9 * R))
        nd.line((pt(mx(back_x), back_top), pt(mx(back_x), back_bot)), fill=232, width=fw)
        nd.line((pt(mx(front_x), mouth_top), pt(mx(back_x), back_top)), fill=222, width=int(round(1.45 * R)))
        nd.line((pt(mx(front_x), mouth_bot), pt(mx(back_x), back_bot)), fill=222, width=int(round(1.45 * R)))
        # goal posts sit on the goal line and catch a little extra highlight
        for py in (mouth_top, mouth_bot):
            rx, ry = 2.65, 2.65
            nd.ellipse(((mx(front_x) - rx) * R, (py - ry) * R, (mx(front_x) + rx) * R, (py + ry) * R), fill=255)
            nd.ellipse(((mx(front_x) - rx * 0.54) * R, (py - ry * 0.54) * R, (mx(front_x) + rx * 0.54) * R, (py + ry * 0.54) * R), fill=255)

    fullmask = Image.fromarray(np.maximum(np.asarray(main), np.asarray(net)), "L")
    outw, outh = W * S, int(round(dh * S))
    mask_img = fullmask.resize((outw, outh), Image.Resampling.LANCZOS)
    m = np.asarray(mask_img, dtype=np.float32) / 255.0

    # A subtle contact shadow, slightly down/right, then warm-white paint with
    # a tiny amount of grass grain showing through.
    shift_px, shift_py = 2, 2
    shifted = np.zeros_like(m)
    shifted[shift_py:, shift_px:] = m[:-shift_py, :-shift_px]
    sh_img = Image.fromarray(np.clip(shifted * 255, 0, 255).astype(np.uint8), "L").filter(ImageFilter.GaussianBlur(1.25))
    sa = np.asarray(sh_img, dtype=np.float32) / 255.0 * 0.31
    grain = smooth_noise(outw, outh, 9 * S, 88)
    la = m * (0.935 + 0.065 * grain)
    line_col = np.array([246, 247, 232], dtype=np.float32)
    line_col2 = np.array([228, 242, 221], dtype=np.float32)
    tint = np.clip(smooth_noise(outw, outh, 34 * S, 89)[:, :, None], 0, 1)
    lc = line_col[None, None, :] * (1 - tint * 0.55) + line_col2[None, None, :] * (tint * 0.55)
    sc = np.array([7, 29, 21], dtype=np.float32)
    out_a = la + sa * (1 - la)
    out_rgb = (lc * la[:, :, None] + sc[None, None, :] * (sa * (1 - la))[:, :, None])
    out = np.zeros((outh, outw, 4), dtype=np.float32)
    nz = out_a > 1e-6
    out[:, :, :3][nz] = out_rgb[nz] / out_a[nz, None]
    out[:, :, 3] = out_a * 255.0
    save_rgba(out, "lines.png")


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    random.seed(1701)
    gen_sky()
    gen_skyline()
    gen_stand()
    gen_crowd()
    gen_board()
    gen_grass()
    gen_stripes()
    gen_lines()


if __name__ == "__main__":
    main()
