"""Make the small phone copies of the website pictures.

For every event photo, member-story picture and member logo listed in config.json this makes a
smaller copy next to it, named <name>-sm.webp. Phones on slow mobile data then download the small
copy; big screens still get the normal file. The website also works without the small copies.

Run it after you add or change a photo, a story picture or a logo:
    python tools/make-image-sizes.py
Needs Python 3 with Pillow (pip install pillow).

Sizes (the website expects exactly these):
    event photos          640 px wide
    member-story pictures 240 px wide
    member logos          half size (85 px tall)
"""
import json
import os
import sys

from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def small_path(src):
    base, ext = os.path.splitext(src)
    return base + '-sm' + ext


def make(src_url, size_for, quality):
    if not (isinstance(src_url, str) and src_url.startswith('/assets/media/') and src_url.endswith('.webp')):
        return 'skip (not a .webp in assets/media): %s' % src_url
    src = os.path.join(ROOT, src_url.lstrip('/').replace('/', os.sep))
    if not os.path.isfile(src):
        return 'MISSING: %s' % src_url
    dst = small_path(src)
    with Image.open(src) as im:
        w, h = im.size
        size = size_for(w, h)
        if not size:
            if os.path.exists(dst):
                os.remove(dst)  # source is already small: no copy needed
            return 'small enough already: %s (%dx%d)' % (src_url, w, h)
        if os.path.exists(dst) and os.path.getmtime(dst) >= os.path.getmtime(src):
            return 'up to date: %s' % src_url
        out = im.convert('RGBA' if im.mode in ('RGBA', 'LA', 'P') else 'RGB').resize(size, Image.LANCZOS)
        out.save(dst, 'WEBP', quality=quality, method=6)
    return 'made %s %dx%d -> %dx%d (%d KB -> %d KB)' % (
        src_url, w, h, size[0], size[1], os.path.getsize(src) // 1024, os.path.getsize(dst) // 1024)


def main():
    with open(os.path.join(ROOT, 'config.json'), encoding='utf-8') as f:
        cfg = json.load(f)
    jobs = []
    for p in cfg.get('photos') or []:
        jobs.append((p.get('src'), lambda w, h: (640, round(h * 640 / w)) if w > 640 else None, 78))
    for t in cfg.get('testimonials') or []:
        jobs.append((t.get('thumb'), lambda w, h: (240, round(h * 240 / w)) if w > 240 else None, 78))
    for l in cfg.get('logos') or []:
        jobs.append((l.get('src'), lambda w, h: ((w + 1) // 2, (h + 1) // 2) if h > 100 else None, 86))
    problems = 0
    for src, size_for, q in jobs:
        msg = make(src, size_for, q)
        problems += msg.startswith('MISSING')
        print(msg)
    print('done' + (' with %d missing file(s)' % problems if problems else ''))
    return 1 if problems else 0


if __name__ == '__main__':
    sys.exit(main())
