#!/usr/bin/env python3
"""Builds the Google Play screenshots from the real app.

    AD_WORK=/tmp/shots AD_VIEW=960x540@2 AD_STILLS=1 node tools/ad/capture.js \\
        home bubbles shapes colors garden piano abc blocks
    python3 tools/store/shots.py

The scenes are the social ad's (tools/ad/capture.js), saved as stills.
Each screenshot is one entry in SHOTS: the scene, which still to use,
the headline, the smaller line under it, and the game's card colour
from the home screen. Output lands in $SHOTS_OUT (default
/tmp/shots/out) as play-<n>-<scene>.png, 1920x1080.
"""
import glob, os, sys
from PIL import Image, ImageDraw, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', 'ad'))
from compose import INK, SOFT, font, put, text_block   # the ad's type and layout helpers

WORK = os.environ.get('AD_WORK', '/tmp/shots')
OUT = os.environ.get('SHOTS_OUT', os.path.join(WORK, 'out'))
W, H = 1920, 1080
CARD_W, CARD_Y, RADIUS = 1400, 650, 40       # the app screen: width, centre y, corner

# scene, still (index into the capture; None = the last), headline, line under it, colours
SHOTS = [
    ('home',    None, 'Seven calm little games',        'For ages 1 to 3. No ads, no scores, no timers.',       ('#efe7d4', '#e4d9bf')),
    ('bubbles', 4,    'Pop a bubble, hear the word',    'First words, spoken slowly and clearly',               ('#e6eef6', '#cfdfee')),
    ('shapes',  14,   'Match the shapes',               'Chunky pieces for small hands',                        ('#eaf0e0', '#d5e2c2')),
    ('colors',  9,    'Sort the colors',                'Every ball finds its bowl',                            ('#f7e9dc', '#eed5bc')),
    ('garden',  24,   'Water the garden',               'Count from one to five as it grows',                   ('#efe9f5', '#dccfe8')),
    ('piano',   28,   'Play a first piano',             'Follow the glow through songs they know',              ('#f3ece0', '#e5d8c0')),
    ('abc',     6,    'Trace every letter',             'A to Z, one finger at a time',                         ('#e6f0ee', '#cbe0da')),
    ('blocks',  None, 'Build with blocks',              'Wooden blocks to stack and tumble in 3D',                ('#f5e8e4', '#e9d1c8')),
]

def backdrop(top, bottom):
    col = Image.new('RGB', (1, 2)); col.putpixel((0, 0), Image.new('RGB', (1, 1), top).getpixel((0, 0)))
    col.putpixel((0, 1), Image.new('RGB', (1, 1), bottom).getpixel((0, 0)))
    return col.resize((W, H), Image.BILINEAR).convert('RGBA')

def screen(path):
    """The app screen as a rounded card with a soft shadow, on a transparent margin."""
    im = Image.open(path).convert('RGB')
    im = im.resize((CARD_W, round(CARD_W * im.height / im.width)), Image.LANCZOS)
    mask = Image.new('L', im.size, 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, im.width - 1, im.height - 1), radius=RADIUS, fill=255)
    pad = 80
    out = Image.new('RGBA', (im.width + pad * 2, im.height + pad * 2), (0, 0, 0, 0))
    shadow = Image.new('L', out.size, 0)
    shadow.paste(mask.point(lambda v: v * 70 // 255), (pad, pad + 14))
    out.putalpha(shadow.filter(ImageFilter.GaussianBlur(26)))
    out.paste((87, 79, 71), (0, 0, out.width, out.height), out.getchannel('A'))   # shadow in the ink colour
    out.paste(im, (pad, pad), mask)
    ImageDraw.Draw(out).rounded_rectangle((pad, pad, pad + im.width - 1, pad + im.height - 1),
                                          radius=RADIUS, outline=(255, 253, 249, 255), width=6)
    return out

def still(scene, index):
    frames = sorted(glob.glob(os.path.join(WORK, 'frames', scene, '*.png')))
    if not frames: sys.exit(f'no stills for {scene}: run capture.js with AD_STILLS=1 first')
    return frames[-1 if index is None else min(index, len(frames) - 1)]

if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    want = sys.argv[1:]
    for n, (scene, index, head, sub, colours) in enumerate(SHOTS, 1):
        if want and scene not in want: continue
        canvas = backdrop(*colours)
        put(canvas, text_block([head], 104, W - 200), W / 2, 112)
        put(canvas, text_block([sub], 46, W - 240, weight=700, color=SOFT), W / 2, 214)
        put(canvas, screen(still(scene, index)), W / 2, CARD_Y)
        path = os.path.join(OUT, f'play-{n}-{scene}.png')
        canvas.convert('RGB').save(path)
        print(path)
