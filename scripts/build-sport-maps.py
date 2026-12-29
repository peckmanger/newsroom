"""Builds the biathlon course maps and the terrain of the ski jumping hills.

Run by hand when a venue is added; the results are committed, so neither CI nor the app needs this.
  pip install pyarrow requests pillow numpy rasterio shapely pyproj
  python scripts/build-sport-maps.py <land_use.json>

<land_use.json>: rows of Overture Maps' base/land_use theme around the venues (OpenStreetMap data, ODbL),
each with "class", "geometry" (WKB as hex) and "bbox".
Satellite pictures: Copernicus Sentinel-2 L2A (sentinel-cogs on AWS). Heights: Terrain Tiles on AWS.
Writes public/sport/<venue>.webp, src/data/courses.json and src/data/hills.json.
"""
import base64, io, json, math, os, sys
from concurrent.futures import ThreadPoolExecutor

import numpy as np
import requests
os.environ.update(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR', GDAL_HTTP_TIMEOUT='40', GDAL_HTTP_MAX_RETRY='3')
import rasterio
from PIL import Image, ImageFilter
from rasterio.transform import from_bounds
from rasterio.warp import Resampling, reproject, transform_bounds
from shapely import wkb
from shapely.geometry import LineString, Point, box

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
COGS = '/vsicurl/https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/'
HALF, PX = 800, 900  # metres from the middle to the edge, picture size

# Middle of the shooting range (or of the course), and a clear winter scene.
# Hochfilzen, Nové Město, Le Grand-Bornand and Kontiolahti are missing: their courses are not mapped in OpenStreetMap.
COURSES = {
    'pokljuka': (46.3441, 13.9211, '33/T/VM/2026/3/S2A_33TVM_20260307_0_L2A'),
    'ruhpolding': (47.71435, 12.64785, '33/T/UN/2026/1/S2C_33TUN_20260127_0_L2A'),
    'otepaa': (58.05135, 26.5032, '35/V/ME/2026/3/S2B_35VME_20260314_0_L2A'),
    'oberhof': (50.7080, 10.6931, '32/U/PB/2025/3/S2C_32UPB_20250309_0_L2A'),
    'oestersund': (63.1906, 14.65775, '33/V/VL/2025/2/S2B_33VVL_20250225_0_L2A'),
    'oslo': (59.96525, 10.6685, '32/V/NM/2025/3/S2B_32VNM_20250320_0_L2A'),
    'antholz': (46.88575, 12.15295, '32/T/QS/2025/3/S2C_32TQS_20250303_0_L2A'),
}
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

def course(item, rows):
    name, (la, lo, scene) = item
    k = math.cos(math.radians(la))
    dx, dy = HALF / 111320 / k, HALF / 111320
    bounds = (lo - dx, la - dy, lo + dx, la + dy)
    with rasterio.open(COGS + scene + '/TCI.tif') as d:
        w = rasterio.windows.from_bounds(*transform_bounds('EPSG:4326', d.crs, *bounds), d.transform)
        w = rasterio.windows.Window(int(w.col_off) - 12, int(w.row_off) - 12, int(w.width) + 24, int(w.height) + 24)
        a = d.read(window=w, boundless=True)
        o = np.zeros((3, PX, PX), 'uint8')
        reproject(a, o, src_transform=d.window_transform(w), src_crs=d.crs, dst_transform=from_bounds(*transform_bounds('EPSG:4326', 'EPSG:3857', *bounds), PX, PX), dst_crs='EPSG:3857', resampling=Resampling.lanczos)
    img = o.transpose(1, 2, 0).astype(float) / 255
    # Shading from the terrain adds the relief that 10 m pixels cannot show.
    n = 150
    z = np.array([[height(la + dy - 2 * dy * (r + .5) / n, lo - dx + 2 * dx * (c + .5) / n) for c in range(n)] for r in range(n)])
    gy, gx = np.gradient(z, 2 * HALF / n)
    shade = (1 + .7 * gx + .7 * gy) / np.sqrt(1 + gx ** 2 + gy ** 2) / 1.2
    shade = np.array(Image.fromarray(np.clip(shade * 127, 0, 255).astype('uint8')).resize((PX, PX), Image.BICUBIC)).astype(float) / 127
    # One calm winter look for all venues: soft highlights, little colour, a cool tint.
    lum = img.mean(2, keepdims=True)
    lo_, hi_ = np.percentile(lum, 1), np.percentile(lum, 97)
    img = np.clip((img * .35 + lum * .65 - lo_) / max(.2, hi_ - lo_), 0, None)
    img = 1 - np.exp(-1.7 * img ** .85)
    img = img * (.6 + .4 * shade[..., None])
    img = np.clip(img * np.array([.84, .94, 1.0]) + np.array([.03, .055, .09]), 0, 1)
    pic = Image.fromarray((img * 255).astype('uint8')).filter(ImageFilter.UnsharpMask(3, 90, 2))
    pic.save(os.path.join(ROOT, f'public/sport/{name}.webp'), quality=80, method=6)

    project = lambda x, y: ((x - lo) * 111320 * k, (y - la) * 111320)
    area = box(-HALF, -HALF, HALF, HALF)
    lines, rng, seen = [], None, set()
    for r in rows:
        g = wkb.loads(bytes.fromhex(r['geometry']))
        for p in getattr(g, 'geoms', [g]):
            if r['class'] == 'nordic' and p.geom_type == 'LineString' and r['id'] not in seen:
                c = LineString([project(*q) for q in p.coords]).intersection(area)
                for q in getattr(c, 'geoms', [c]):
                    if q.geom_type == 'LineString' and q.length > 25 and q.distance(Point(0, 0)) < 450:
                        m = max(2, round(q.length / 30) + 1)
                        pts = [q.interpolate(i / (m - 1), normalized=True) for i in range(m)]
                        lines.append([[round(500 + t.x / HALF * 500), round(500 - t.y / HALF * 500), round(height(la + t.y / 111320, lo + t.x / 111320 / k))] for t in pts])
            tags = str(r.get('source_tags'))
            if p.geom_type == 'Polygon' and ("'shooting'" in tags or "'pitch'" in tags and "'biathlon'" in tags or r['class'] == 'range'):
                c = p.centroid
                x, y = project(c.x, c.y)
                if abs(x) < 120 and abs(y) < 120:
                    rng = [[round(500 + u / HALF * 500), round(500 - v / HALF * 500)] for u, v in (project(*q) for q in p.exterior.coords)]
        seen.add(r['id'])
    hs = [t[2] for q in lines for t in q]
    print(name, scene, len(lines), 'lines', 'range' if rng else 'no range', min(hs, default=0), max(hs, default=0), flush=True)
    return name, {'lines': lines, 'range': rng, 'low': min(hs, default=0), 'high': max(hs, default=0)}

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
    rows = json.load(open(sys.argv[1]))
    with ThreadPoolExecutor(5) as ex:
        courses = dict(ex.map(lambda i: course(i, rows), COURSES.items()))
        hills = dict(ex.map(hill, HILLS.items()))
    json.dump(courses, open(os.path.join(ROOT, 'src/data/courses.json'), 'w'), separators=(',', ':'))
    json.dump(hills, open(os.path.join(ROOT, 'src/data/hills.json'), 'w'), separators=(',', ':'))
