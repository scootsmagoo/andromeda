"""Packs the maps of people.py's figures: python tools/models/people-maps.py <work folder>. Writes src/assets/people-maps.bin
and a list of where each picture is into <work folder>/maps.json, which people-lod.mjs puts in people.bin; so run this one first.

A body's alpha says how far its cloth takes a dye: the plain weave does, stripes, buttons, ties and shoes keep their own colour."""
import io, json, sys, os
import numpy as np
from PIL import Image
D = sys.argv[1]; meta = json.load(open(D + '/meta.json')); out = bytearray(); index = dict(bodies=[], heads=[])
def put(im, q, **k):
    b = io.BytesIO(); im.save(b, 'WEBP', quality=q, method=6, **k); at = len(out); out.extend(b.getvalue()); return [at, len(b.getvalue())]
for m in meta['bodies']:
    im = Image.open(f"{D}/body-{m['name']}.png").convert('RGB'); tag = np.load(f"{D}/body-{m['name']}-tag.npy"); a = np.asarray(im).astype(np.float32); lin = (a / 255) ** 2.2; mask = np.zeros(tag.shape, np.float32); mean = []
    for r in (2, 3):
        q = tag == r
        if not q.any(): mean.append(0.1); continue
        s = lin[q]; mid = np.median(s, 0); L = lambda c: c @ np.array([.3, .6, .1]); lm = L(mid); l = L(s)
        chroma = np.linalg.norm(s / np.maximum(s.sum(1, keepdims=True), .02) - mid / max(mid.sum(), .02), axis=1); step = np.abs(np.log((l + .02) / (lm + .02)))
        mask[q] = np.exp(-(chroma / .16) ** 4 - (step / 1.5) ** 4); mean.append(round(float(lm), 4))
    im = Image.fromarray(np.dstack([a.astype(np.uint8), np.round(mask * 255).astype(np.uint8)])); nm = Image.open(f"{D}/body-{m['name']}-n.png").convert('RGB').resize((512, 512), Image.LANCZOS)
    index['bodies'].append(dict(map=put(im, 80, alpha_quality=60, exact=True), bump=put(nm, 78), mean=mean))
for m in meta['heads']:
    im = Image.open(f"{D}/head-{m['name']}.png"); a = np.asarray(im).copy(); tag = np.load(f"{D}/head-{m['name']}-tag.npy"); solid = a[..., 3] > 40
    # Colour under the see-through parts, so that hair has no dark rim.
    if (tag == 4).any(): a[(tag == 4) & ~solid, :3] = np.median(a[(tag == 4) & solid, :3], 0)
    hair = (a[(tag == 4) & solid, :3] / 255.) ** 2.2
    index['heads'].append(dict(map=put(Image.fromarray(a).resize((768, 768), Image.LANCZOS), 82, alpha_quality=80, exact=True), hair=round(float(np.median(hair @ np.array([.3, .6, .1]))), 4)))
open('src/assets/people-maps.bin', 'wb').write(out); json.dump(index, open(D + '/maps.json', 'w')); print(len(out), index['bodies'][0], index['heads'][0])
