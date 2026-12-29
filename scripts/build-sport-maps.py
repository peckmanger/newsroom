"""Builds the terrain of the ski jumping hills.

Run by hand when a hill is added; the result is committed, so neither CI nor the app needs this.
  pip install requests pillow numpy
  python scripts/build-sport-maps.py

Heights: Terrain Tiles on AWS. Writes src/data/hills.json.
"""
import base64, io, json, math, os
from concurrent.futures import ThreadPoolExecutor

import numpy as np
import requests
from PIL import Image

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')

# Start and end of the jump (OpenStreetMap), used as the axis of the model.
HILLS = {
    'oberstdorf': ((47.404297, 10.295434), (47.406395, 10.291749)),
    'garmisch': ((47.479079, 11.120341), (47.481544, 11.117215)),
    'innsbruck': ((47.246721, 11.399828), (47.249449, 11.399418)),
    'bischofshofen': ((47.415305, 13.204288), (47.414701, 13.208793)),
}
GRID, STEP = 73, 7.0  # terrain grid of a hill: 73 x 73 points, 7 m apart

tiles = {}
def tile(z, x, y):
    if (z, x, y) not in tiles:
        r = requests.get(f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png', timeout=30)
        a = np.array(Image.open(io.BytesIO(r.content)).convert('RGB')).astype(float)
        tiles[z, x, y] = a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768
    return tiles[z, x, y]

def height(la, lo, z=14):
    n = 2 ** z * 256
    x = (lo + 180) / 360 * n - .5
    y = (1 - math.asinh(math.tan(math.radians(la))) / math.pi) / 2 * n - .5
    i, j, u, v = int(y), int(x), y % 1, x % 1
    g = lambda r, c: tile(z, c // 256, r // 256)[r % 256, c % 256]
    return g(i, j) * (1 - u) * (1 - v) + g(i, j + 1) * (1 - u) * v + g(i + 1, j) * u * (1 - v) + g(i + 1, j + 1) * u * v

def hill(item):
    name, ((la0, lo0), (la1, lo1)) = item
    k = math.cos(math.radians(la0))
    ex, ey = (lo1 - lo0) * 111320 * k, (la1 - la0) * 111320
    length = math.hypot(ex, ey)
    ux, uy = ex / length, ey / length
    # Grid in the hill's own axes: x along the jump, z to its right, origin at the start of the inrun.
    x0, z0 = length / 2 - GRID // 2 * STEP, -(GRID // 2) * STEP
    at = lambda x, z: (la0 + (x * uy - z * ux) / 111320, lo0 + (x * ux + z * uy) / 111320 / k)
    h = [round(height(*at(x0 + i * STEP, z0 + j * STEP)) * 10) for i in range(GRID) for j in range(GRID)]
    base = min(h)
    print(name, round(length), 'm', base / 10, max(h) / 10, 'axis', [round(height(*at(x, 0))) for x in range(0, int(length) + 1, 25)], flush=True)
    return name, {'length': round(length), 'x0': x0, 'z0': z0, 'n': GRID, 'step': STEP, 'base': base / 10, 'h': base64.b64encode(np.array(h, 'int32').__sub__(base).astype('<u2').tobytes()).decode()}

if __name__ == '__main__':
    with ThreadPoolExecutor(5) as ex:
        hills = dict(ex.map(hill, HILLS.items()))
    json.dump(hills, open(os.path.join(ROOT, 'src/data/hills.json'), 'w'), separators=(',', ':'))
