# Makes the two pictures that cover the head from the ones in lab/data.js.
# The originals have blocks of unrelated color right next to the used areas.
# These bleed in at every border between two areas and show up as dashed lines
# on the neck and around the hairline. Here every unused pixel takes the color
# of the nearest used one.
#
#   python3 lab/head/textures.py        (needs numpy and Pillow)
import base64, io, json, pathlib
import numpy as np
from PIL import Image

here = pathlib.Path(__file__).parent
raw = json.loads((here.parent / 'data.js').read_text().split('export default ')[1].strip().rstrip(';'))['raw']
uv = np.frombuffer(base64.b64decode(raw[2]), np.float32).reshape(-1, 2)
triangles = np.frombuffer(base64.b64decode(raw[3]), np.uint32).reshape(-1, 3)
size = 2048

# Pixels whose centre lies inside a triangle of the head.
used = np.zeros((size, size), bool)
for corners in uv[triangles] * size - .5:
    (ax, ay), (bx, by), (cx, cy) = corners
    x0, x1 = max(0, int(np.floor(min(ax, bx, cx)))), min(size - 1, int(np.ceil(max(ax, bx, cx))))
    y0, y1 = max(0, int(np.floor(min(ay, by, cy)))), min(size - 1, int(np.ceil(max(ay, by, cy))))
    if x1 < x0 or y1 < y0: continue
    y, x = np.mgrid[y0:y1 + 1, x0:x1 + 1]
    area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay)
    if abs(area) < 1e-9: continue
    u = ((bx - x) * (cy - y) - (cx - x) * (by - y)) / area
    v = ((cx - x) * (ay - y) - (ax - x) * (cy - y)) / area
    used[y0:y1 + 1, x0:x1 + 1] |= (u >= 0) & (v >= 0) & (u + v <= 1)
print('used', round(used.mean() * 100, 1), '%')

# Nearest used pixel for every pixel, by jump flooding.
y, x = np.mgrid[0:size, 0:size].astype(np.int32)
ny, nx = np.where(used, y, -99999), np.where(used, x, -99999)
def far(ny, nx): return (ny - y).astype(np.int64) ** 2 + (nx - x).astype(np.int64) ** 2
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

for index, name, quality in ((4, 'color', 90), (6, 'normal', 92)):
    picture = np.asarray(Image.open(io.BytesIO(base64.b64decode(raw[index]))).convert('RGB'))
    out = Image.fromarray(picture[ny, nx])
    out.save(here / f'{name}.webp', quality=quality, method=6)
    print(name, (here / f'{name}.webp').stat().st_size, 'bytes')
