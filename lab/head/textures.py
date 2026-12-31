# Makes the two pictures that cover the head from the ones in lab/data.js.
#
# The original colour picture was painted with its own studio light: white glare
# on both sides of the face and neck, a dark cap of short hair and a pale
# underside. It also has blocks of unrelated colour next to the used areas,
# which show up as dashed lines on the neck. Here all of that becomes plain skin:
#
#   1. find the pixels that really are skin, by their colour
#   2. spread their colour through space over everything else, so both sides of
#      a cut in the picture get the same colour
#   3. take out most of the painted light and shade
#   4. put eyes, brows, lips and nostrils back, without the painted glare
#
#   node lab/assets.mjs && python3 lab/head/textures.py     (needs numpy and Pillow)
import base64, io, json, pathlib, struct
import numpy as np
from PIL import Image

here = pathlib.Path(__file__).parent
raw = json.loads((here.parent / 'data.js').read_text().split('export default ')[1].strip().rstrip(';'))['raw']
size = 2048

def picture(index): return np.asarray(Image.open(io.BytesIO(base64.b64decode(raw[index]))).convert('RGB')).astype(np.float32) / 255
def linear(c): return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
def screen(c): return np.where(c <= .0031308, c * 12.92, 1.055 * np.maximum(c, 1e-9) ** (1 / 2.4) - .055)
def ramp(x, a, b): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)

# ---- The head -------------------------------------------------------------------
data = (here.parents[1] / 'src/generated/head.bin').read_bytes()
points, corners = struct.unpack('<II', data[:8])
place = np.frombuffer(data, np.float32, 3 * points, 8).reshape(-1, 3)
uv = np.frombuffer(data, np.float32, 2 * points, 8 + 24 * points).reshape(-1, 2)
triangles = np.frombuffer(data, np.uint16, corners, 8 + 32 * points).reshape(-1, 3).astype(np.int64)

# Where on the head each used pixel lies.
at = np.zeros((size, size, 3), np.float32)
used = np.zeros((size, size), bool)
for t, ((ax, ay), (bx, by), (cx, cy)) in zip(triangles, uv[triangles].astype(np.float64) * size - .5):
    x0, x1 = max(0, int(np.floor(min(ax, bx, cx)))), min(size - 1, int(np.ceil(max(ax, bx, cx))))
    y0, y1 = max(0, int(np.floor(min(ay, by, cy)))), min(size - 1, int(np.ceil(max(ay, by, cy))))
    area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay)
    if x1 < x0 or y1 < y0 or abs(area) < 1e-9: continue
    y, x = np.mgrid[y0:y1 + 1, x0:x1 + 1]
    u = ((bx - x) * (cy - y) - (cx - x) * (by - y)) / area
    v = ((cx - x) * (ay - y) - (ax - x) * (cy - y)) / area
    inside = (u >= -1e-6) & (v >= -1e-6) & (u + v <= 1 + 1e-6)
    yy, xx = y[inside], x[inside]
    at[yy, xx] = np.stack([u[inside], v[inside], 1 - u[inside] - v[inside]], 1) @ place[t]
    used[yy, xx] = True

def shrink(a):
    b = a.copy()
    b[1:] &= a[:-1]; b[:-1] &= a[1:]; b[:, 1:] &= a[:, :-1]; b[:, :-1] &= a[:, 1:]
    return b

# Nearest pixel of `good` for every pixel, by jump flooding.
def nearest(good):
    y, x = np.mgrid[0:size, 0:size].astype(np.int32)
    ny, nx = np.where(good, y, -99999), np.where(good, x, -99999)
    far = lambda ny, nx: (ny - y).astype(np.int64) ** 2 + (nx - x).astype(np.int64) ** 2
    step = 1024
    while step:
        for dy in (-step, 0, step):
            for dx in (-step, 0, step):
                if not dy and not dx: continue
                oy, ox = np.full_like(ny, -99999), np.full_like(nx, -99999)
                sy, sx = slice(max(0, dy), size + min(0, dy)), slice(max(0, dx), size + min(0, dx))
                ty, tx = slice(max(0, -dy), size + min(0, -dy)), slice(max(0, -dx), size + min(0, -dx))
                oy[sy, sx], ox[sy, sx] = ny[ty, tx], nx[ty, tx]
                better = far(oy, ox) < far(ny, nx)
                ny, nx = np.where(better, oy, ny), np.where(better, ox, nx)
        step //= 2
    return ny, nx

# How many pixels each used pixel is away from the edge of its area, up to 12.
edge, layer = np.zeros((size, size), np.float32), used
for _ in range(12):
    layer = shrink(layer)
    edge += layer
clean = nearest(edge >= 3) # The outermost pixels already hold some of the blocks.
row, column = np.mgrid[0:size, 0:size]
own = (np.hypot(clean[0] - row, clean[1] - column) < 6)[used] # False on slivers without a middle.

# ---- Averages in space ------------------------------------------------------------
P = at[used]
cell, low = 1.5, P.min(0) - 6
shape = tuple(np.ceil((P.max(0) + 6 - low) / cell).astype(int) + 2)
q = (P - low) / cell; i0 = np.floor(q).astype(np.int64); f = q - i0
spots, shares = [], []
for k in range(8):
    o = np.array([k & 1, k >> 1 & 1, k >> 2])
    j = i0 + o; w = np.prod(np.where(o, f, 1 - f), 1)
    spots.append(np.ravel_multi_index(j.T, shape)); shares.append(w)
def splat(v): return sum(np.bincount(s, w * v, np.prod(shape)) for s, w in zip(spots, shares)).reshape(shape)
def sample(g): g = g.ravel(); return sum(g[s] * w for s, w in zip(spots, shares))
waves = [np.fft.fftfreq(2 * n) for n in shape[:2]] + [np.fft.rfftfreq(2 * shape[2])]
def blurs(v, sigmas):
    F = np.fft.rfftn(splat(v), [2 * n for n in shape], (0, 1, 2))
    for s in sigmas:
        g = [np.exp(-2 * (np.pi * w * s / cell) ** 2) for w in waves]
        yield np.maximum(sample(np.fft.irfftn(F * g[0][:, None, None] * g[1][None, :, None] * g[2][None, None, :], [2 * n for n in shape], (0, 1, 2))[tuple(slice(n) for n in shape)]), 0)

# ---- Which pixels are skin ---------------------------------------------------------
color = linear(picture(4))[clean][used]
red = color[:, 0] / (color[:, 2] + .004)
x, y, z = np.abs(P[:, 0]), P[:, 1], P[:, 2]
def zone(cx, cz, w, h, soft=.45, front=-45): # An oval on the front of the face, soft at its rim.
    d = np.sqrt(((x - cx) / w) ** 2 + ((z - cz) / h) ** 2)
    return (1 - ramp(d, 1, 1 + soft)) * (y < front)
tone = np.array([.2126, .7152, .0722])
bright = color @ tone
eyes, lids, lips = zone(33.5, 33, 12.5, 5, .35), zone(33.5, 33.5, 16, 8.5, .35), zone(0, -34.5, 27, 13.5, .3)
dark = np.maximum(zone(36, 48, 27, 7, .35), zone(9, 3, 12, 7, .4)) * (1 - ramp(bright, .045, .075)) # Brows and nostrils.
feature = np.maximum.reduce([lids, dark, lips]) * own

skin = ramp(red, 2.7, 3.9) * (1 - feature) * own * (1 - ramp(z, 50, 58)) # The cap shades the forehead.
(near,), (all_,) = blurs(skin, [2.]), blurs(np.ones(len(P)), [2.])
skin *= ramp(near / all_, .55, .92)

# The colour of the surrounding skin, sharper where there is more of it.
sigmas = [70, 34, 20, 13]
weight = list(blurs(skin, sigmas)); room = list(blurs(np.ones(len(P)), sigmas))
mean = [np.stack(c, 1) for c in zip(*[blurs(skin * color[:, k], sigmas) for k in range(3)])]
field = None
for w, r, m in zip(weight, room, mean):
    here_ = m / np.maximum(w, 1e-9)[:, None]
    field = here_ if field is None else field + (here_ - field) * ramp(w / r, .03, .30)[:, None]
typical = np.median((field @ tone)[skin > .5])
# Painted light and shade is mostly wide. Take most of it out.
level = ((typical / (field @ tone)) ** .6)[:, None]
print('skin', *np.round(screen(np.median((field * level)[skin > .5], 0)) * 255))

# White glare on top of a colour: find how much of the pixel is that, and remove it.
def matte(c, base):
    glare = np.array([.93, .96, 1.])
    m = np.stack([np.broadcast_to(base, c.shape), np.broadcast_to(glare, c.shape)], 2)
    k = np.linalg.solve(np.einsum('nij,nik->njk', m, m) + np.eye(2) * 1e-9, np.einsum('nij,ni->nj', m, c)[..., None])[..., 0]
    return np.maximum(c - np.maximum(k[:, 1:], 0) * glare, .004)
lip = np.median(color[(lips > .9) & (red > 2.2)], 0)
detail = color.copy()
ring = (feature > 0) & (lips == 0); detail[ring] = matte(color[ring], field[ring])
mouth = lips > 0; detail[mouth] = matte(color[mouth], lip)
detail += (color - detail) * eyes[:, None]
out = field * level
out += (detail - out) * feature[:, None]
# Both sides of a cut show the average of the two.
seam = (1 - ramp(edge[used], 3, 11)) * (1 - feature)
(count,) = blurs(np.ones(len(P)), [1.6])
both = np.stack([next(blurs(out[:, k], [1.6])) for k in range(3)], 1) / count[:, None]
out += (both - out) * seam[:, None]

fill = nearest(used)
def save(name, values, quality):
    p = np.zeros((size, size, 3), np.float32); p[used] = values
    Image.fromarray((np.clip(p[fill], 0, 1) * 255 + .5).astype(np.uint8)).save(here / f'{name}.webp', quality=quality, method=6)
    print(name, (here / f'{name}.webp').stat().st_size, 'bytes')
save('color', screen(out), 90)

# ---- Fine shape --------------------------------------------------------------------
# Only eyes, nose, lips and ears have real detail. Elsewhere the picture holds noise.
bumps = picture(6)[clean][used] * 2 - 1
ears = ramp(x, 66, 71) * ramp(z, -25, -15) * (1 - ramp(z, 45, 52)) * (y > -30)
face = (1 - ramp(np.sqrt((x / 62) ** 2 + ((z - 8) / 66) ** 2), .8, 1.1)) * (y < -45)
strength = np.maximum.reduce([feature, face * .8, ears]) * ramp(edge[used], 3, 10)
bumps[:, :2] *= strength[:, None]
bumps[:, 2] = np.sqrt(np.maximum(0, 1 - (bumps[:, :2] ** 2).sum(1)))
save('normal', bumps * .5 + .5, 90)
