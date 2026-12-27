# Packs the rendered PNGs into webp: <key>.webp (still), <key>-turn.webp (11 frames side by side), hero.webp, hero-phone.webp
import sys, glob, os
import numpy as np
from PIL import Image
src, out = sys.argv[1:3]; os.makedirs(out, exist_ok=True); total = 0
def soften(im, side=.17):
    # the soft shadow must fade out before the picture ends, or its square edge shows on the coloured tile
    a = np.asarray(im).astype('float32').copy(); h, w = a.shape[:2]; al = a[..., 3]; m = min(w, h) * side
    x = np.arange(w, dtype='float32'); y = np.arange(h, dtype='float32'); e = np.minimum(np.minimum(x, w - 1 - x)[None, :], np.minimum(y, h - 1 - y)[:, None]) / m
    f = np.clip(e, 0, 1); f = f * f * (3 - 2 * f); solid = np.clip((np.maximum(al - 150, a[..., :3].max(2) - 40)) / 60, 0, 1)
    a[..., 3] = al * (solid + (1 - solid) * f); return Image.fromarray(a.astype('uint8'), 'RGBA')
def put(im, name, q):
    global total; p = os.path.join(out, name + '.webp'); im.save(p, quality=q, method=6, alpha_quality=80); total += os.path.getsize(p)
for f in sorted(glob.glob(src + '/seq/*_05.png')):
    k = os.path.basename(f)[:-7]; frames = [soften(Image.open(f'{src}/seq/{k}_{i:02d}.png').convert('RGBA')) for i in range(11)]
    w, h = frames[0].size; strip = Image.new('RGBA', (w * 11, h)); [strip.paste(fr, (i * w, 0)) for i, fr in enumerate(frames)]; put(strip, k + '-turn', 74)
    big = f'{src}/out/{k}.png'; im = Image.open(big).convert('RGBA'); put(soften(im) if im.width >= 600 else frames[5], k, 80)
for a, b in (('hero_desk', 'hero'), ('hero_mob', 'hero-phone')):
    if os.path.exists(f'{src}/out/{a}.png'): put(soften(Image.open(f'{src}/out/{a}.png').convert('RGBA'), .13), b, 82)
print(total // 1024, 'KB')
