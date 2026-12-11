#!/usr/bin/env python3
"""Concussive Shot's icon: an original swirl (a cyan vortex on deep blue-black, its arms brightening to white at the
heart), painted with cairo. Writes public/abilities/concussive.webp (256 × 256)."""
import math, io
import cairocffi as cairo
from PIL import Image, ImageFilter

S = 512
surf = cairo.ImageSurface(cairo.FORMAT_ARGB32, S, S)
g = cairo.Context(surf)
bg = cairo.RadialGradient(S / 2, S / 2, 10, S / 2, S / 2, S * 0.62)
bg.add_color_stop_rgb(0, 0.05, 0.12, 0.2); bg.add_color_stop_rgb(1, 0.01, 0.02, 0.05)
g.set_source(bg); g.paint()

def arms(width, alpha, light):
    """Three arms curling into the centre, drawn opaque in a layer (fading to black along the arm) and added on top
    (so pieces never bead or gap where they meet)."""
    g.push_group()
    g.set_source_rgb(0, 0, 0); g.paint()
    g.set_line_cap(cairo.LINE_CAP_ROUND)
    for k in range(3):
        a0 = k * 2 * math.pi / 3
        pts = []
        for i in range(220):
            t = i / 219
            r = 18 + 205 * t ** 1.15
            a = a0 + 2.4 * math.pi * (1 - t) ** 0.9
            pts.append((S / 2 + r * math.cos(a), S / 2 + r * math.sin(a), t))
        for (x0, y0, t0), (x1, y1, t1) in reversed(list(zip(pts, pts[1:]))):  # (outside in: the brighter heart on top)
            c = (0.55 + 0.45 * light * (1 - t0), 0.92, 1.0) if light else (0.2, 0.75, 0.95)
            f = 1 - 0.8 * t0
            g.set_source_rgb(*(v * f for v in c))
            g.set_line_width(width * (1.25 - 0.85 * t0))
            g.move_to(x0, y0); g.line_to(x1, y1); g.stroke()
    g.pop_group_to_source()
    g.set_operator(cairo.OPERATOR_ADD); g.paint_with_alpha(alpha); g.set_operator(cairo.OPERATOR_OVER)

arms(46, 0.25, 0)   # the glow
arms(26, 0.55, 0)
arms(12, 0.95, 1)   # the bright core of each arm
buf = io.BytesIO(surf.write_to_png()); buf.seek(0)
im = Image.open(buf).convert('RGB')
glow = im.filter(ImageFilter.GaussianBlur(10))
im = Image.blend(glow, im, 0.7)
im.resize((256, 256), Image.LANCZOS).save('public/abilities/concussive.webp', 'WEBP', quality=90)
print('ok')
