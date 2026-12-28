"""Shrinks the BotF2 2018 art that is cleared for use (see docs/assets.md) into WebP.

Usage: python3 tools/botf2/art.py <BotF2 Resources folder> <output folder>
Kept: fan-made ship, station, shipyard and battery renders, planet and atmosphere
textures, star sprites, civilization insignias, and three music tracks by
Kenneth Welch. Everything is CC BY-SA 2.0 as stated in BotF2's Resources/COPYING.TXT.
"""
import json, os, subprocess, sys
from PIL import Image

SRC, OUT = sys.argv[1], sys.argv[2]
IMG = os.path.join(SRC, 'Images')
GROUPS = [  # source folder, output folder, longest side, quality
    ('TechObjects/Ships', 'ships', 200, 72),
    ('TechObjects/Stations', 'stations', 200, 72),
    ('TechObjects/Shipyards', 'shipyards', 200, 72),
    ('TechObjects/OrbitalBatteries', 'batteries', 200, 72),
    ('Planets', 'planets', 256, 70),
    ('Planets/Moons', 'planets/moons', 128, 70),
    ('Atmospheres', 'atmospheres', 128, 70),
    ('Stars', 'stars', 64, 80),
    ('Stars/Map', 'stars/map', 64, 80),
    ('Insignias', 'insignias', 128, 80),
]
MUSIC = ['Building the Dream v2r.ogg', 'Portal Mastery v2.ogg', 'Starlight Requiem v2r.ogg']

manifest, total = {}, 0
for src, dst, side, q in GROUPS:
    os.makedirs(os.path.join(OUT, dst), exist_ok=True)
    for f in sorted(os.listdir(os.path.join(IMG, src))):
        p = os.path.join(IMG, src, f)
        if not f.lower().endswith('.png') or not os.path.isfile(p): continue
        im = Image.open(p).convert('RGBA')
        im.thumbnail((side, side), Image.LANCZOS)
        name = f[:-4].lower().replace(' ', '_') + '.webp'
        out = os.path.join(OUT, dst, name)
        im.save(out, 'WEBP', quality=q, method=6)
        manifest.setdefault(dst, []).append(name[:-5])
        total += os.path.getsize(out)
os.makedirs(os.path.join(OUT, 'music'), exist_ok=True)
for m in MUSIC:
    out = os.path.join(OUT, 'music', m.split(' v')[0].lower().replace(' ', '_') + '.m4a')
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', os.path.join(SRC, 'Music', m), '-ac', '2', '-c:a', 'aac', '-b:a', '64k', out], check=True)
    manifest.setdefault('music', []).append(os.path.basename(out)[:-4]); total += os.path.getsize(out)
json.dump(manifest, open(os.path.join(OUT, 'manifest.json'), 'w'), indent=1, sort_keys=True)
print({k: len(v) for k, v in manifest.items()}, round(total / 1e6, 1), 'MB')
