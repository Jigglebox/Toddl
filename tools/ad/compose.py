#!/usr/bin/env python3
"""Builds the Toddl social ad from the footage capture.js filmed.

    python3 tools/ad/compose.py                    every size and ending
    python3 tools/ad/compose.py --still 4.5        one frame per size, to check a moment
    python3 tools/ad/compose.py --only 9x16-soon   just one video

The whole ad is the STORY list below: what plays when, and which
words sit above and below it. Sizes and endings are tables too,
so a new aspect ratio or a new last line is one entry.
"""
import argparse, bisect, glob, json, os, subprocess, sys
from PIL import Image, ImageDraw, ImageFilter, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
WORK = os.environ.get('AD_WORK', '/tmp/ad')
OUT = os.environ.get('AD_OUT', os.path.join(WORK, 'out'))
WORDS = os.path.join(HERE, '..', '..', 'www', 'audio', 'words')
FPS = 30

INK, SOFT, RED, SAGE, CREAM, WHITE = '#574f47', '#8a8178', '#d4635a', '#7f9a6c', '#faf6ef', '#fffdf9'

# name: canvas, then where the headline, the footage card and the caption sit
# (centre y), the card's width, and the games grid (columns, tile width, centre y). 9:16 keeps clear of the TikTok/Reels
# buttons: nothing in the top 150 px or the bottom 370 px.
SIZES = {
    '9x16': dict(w=1080, h=1920, head=420, card=990, card_w=984, cap=1470, mid=880, cols=2, tile=400, grid=1085),
    '4x5':  dict(w=1080, h=1350, head=215, card=715, card_w=860, cap=1172, mid=660, cols=3, tile=330, grid=800),
}

# The last line of the ad. Toddl is not in the stores yet: use 'soon'
# until it is, then 'now'.
ENDINGS = {
    'soon': 'Coming soon to the App Store and Google Play',
    'now':  'Free on the App Store and Google Play',
}

# One entry per shot, and few of them: each idea gets one unhurried
# shot. scene, where in the capture it starts, how long it shows.
#   speed  plays faster (those shots are silent)     crop  x0,y0,x1,y1 of the capture
#   grid   several games playing side by side, each (scene, start, name)
#   live   (or a grid start of None) footage that runs on the ad's own clock:
#          the piano, whose playing is the soundtrack
# Words: head (above the card), cap (below it), sub (small pill under the
# caption), tag (small pill above the headline). A list is a line; a line
# is plain text or (text, colour) pieces.
REC = (18, 110, 782, 490)      # the recorder's card inside the 800x600 capture
ADDON = 'YOUR VOICE ADD-ON'
STORY = [
    # the game first, so the idea lands before the how
    dict(scene='bubbles', src=4.7, dur=4.0,
         head=['What if their favorite game', [('spoke in ', INK), ('your voice?', RED)]]),
    # one continuous take of the recorder: ready, 3-2-1, recording, saved
    dict(scene='recorder', src=1.2, dur=6.4, speed=1.42, crop=REC, sound=False, tag=ADDON,
         head=[[('1. ', RED), ('Record a word', INK)]],
         cap=['Mom, Dad, Grandma, Grandpa.', 'It takes a few seconds.']),
    dict(scene='bubbles', src=0.2, dur=4.5, tag=ADDON,
         head=[[('2. ', RED), ('They pop a bubble', INK)], [('and hear ', INK), ('you', RED)]],
         cap=[[('\u201cDog!\u201d', RED)]], cap_at=2.2, cap_size=120, sub='IN YOUR VOICE'),
    # the reveal: the song under the whole ad is the Piano game, in step
    dict(scene='piano', live=True, dur=3.9,
         head=['Hear that song?', [('They\u2019re playing it', RED)]],
         cap=['Follow the glow, play a real song.']),
    dict(dur=4.6, head=['7 calm games', 'for ages 1 to 3'],
         grid=[('shapes', 1.0, 'Shapes'), ('colors', 1.8, 'Colors'), ('garden', 3.2, 'Garden'),
               ('piano', None, 'Piano'), ('abc', 0.6, 'ABC'), ('blocks', 0.0, 'Blocks')]),
    dict(dur=3.5, head=['Made calm', 'on purpose'],
         points=['No ads', 'No scores or timers', 'Works offline', 'Nothing collected']),
    dict(dur=3.6, end=True),
]
# The soundtrack is the Piano game itself, playing one song under the
# whole ad. LEAD is how long before its first note the ad begins.
BED = dict(scene='piano', mark='first-note', lead=0.35, gain_db=0)
XFADE = 0.4

t = 0.0
for s in STORY:
    s['t0'] = t; t += s['dur']
TOTAL = t


# ---------- drawing ----------

def font(size, weight=800):
    f = ImageFont.truetype(os.path.join(HERE, 'fonts', 'Nunito.ttf'), size)
    f.set_variation_by_axes([weight])
    return f

def ease(k):
    k = max(0.0, min(1.0, k))
    return k * k * (3 - 2 * k)

def text_block(lines, size, max_w, weight=900, color=INK, gap=1.12):
    """Centred lines as one RGBA image, shrunk until the widest fits."""
    lines = [[(l, color)] if isinstance(l, str) else l for l in lines]
    while True:
        f = font(size, weight)
        widths = [sum(f.getlength(txt) for txt, _ in l) for l in lines]
        if max(widths) <= max_w or size <= 30: break
        size -= 4
    lh = int(size * gap)
    im = Image.new('RGBA', (int(max(widths)) + 8, lh * len(lines) + size // 3), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    for i, l in enumerate(lines):
        x = (im.width - widths[i]) / 2
        for txt, col in l:
            d.text((x, i * lh), txt, font=f, fill=col); x += f.getlength(txt)
    return im

def pill(text, size, fg, bg, pad=(34, 16)):
    f = font(size, 900); w = int(f.getlength(text))
    im = Image.new('RGBA', (w + pad[0] * 2, size + pad[1] * 2 + 8), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    d.rounded_rectangle((0, 0, im.width - 1, im.height - 1), radius=im.height // 2, fill=bg)
    d.text((pad[0], pad[1] - 2), text, font=f, fill=fg)
    return im

def background(w, h):
    """The app's home screen mood: pale sky into warm cream, a soft sun."""
    top, mid, bot = (232, 238, 240), (250, 246, 239), (243, 234, 217)
    col = Image.new('RGB', (1, h))
    for y in range(h):
        k = y / (h - 1); a, b, k2 = (top, mid, k / 0.45) if k < 0.45 else (mid, bot, (k - 0.45) / 0.55)
        col.putpixel((0, y), tuple(int(a[i] + (b[i] - a[i]) * k2) for i in range(3)))
    bg = col.resize((w, h)).convert('RGBA')
    q = Image.new('RGBA', (w // 4, h // 4), (240, 222, 160, 0))  # glow at quarter size
    ImageDraw.Draw(q).ellipse((w // 8 - 95, 10, w // 8 + 95, 200), fill=(240, 222, 160, 120))
    bg.alpha_composite(q.filter(ImageFilter.GaussianBlur(34)).resize((w, h)))
    return bg

def put(canvas, im, cx, cy, alpha=1.0, dy=0):
    """Paste an RGBA image centred at cx, cy with an overall opacity."""
    if alpha <= 0.004: return
    if alpha < 0.996:
        im = im.copy(); im.putalpha(im.getchannel('A').point(lambda v: int(v * alpha)))
    canvas.alpha_composite(im, (int(cx - im.width / 2), int(cy - im.height / 2 + dy)))

_scenes, _shadow, _mask = {}, {}, {}

def scene(name):
    if name not in _scenes:
        d = os.path.join(WORK, 'frames', name)
        m = json.load(open(os.path.join(d, 'meta.json')))
        m['files'] = sorted(glob.glob(os.path.join(d, '*.jpg')))
        m['t0'] = m['times'][0] if m['times'] else 0
        m['rel'] = [x - m['t0'] for x in m['times']]
        _scenes[name] = m
    return _scenes[name]

def live(now):
    """Where the soundtrack's footage is at this moment of the ad."""
    m = scene(BED['scene'])
    return next(k['t'] for k in m['marks'] if k['label'] == BED['mark']) - m['t0'] - BED['lead'] + now

def card(scene_name, src_t, w, crop=None, zoom=0.0, r=46, edge=8):
    """One moment of footage as a rounded card with a white edge and a shadow."""
    m = scene(scene_name)
    i = max(0, min(len(m['files']) - 1, bisect.bisect_right(m['rel'], src_t) - 1))
    im = Image.open(m['files'][i]).convert('RGB')
    if crop: im = im.crop(crop)
    if zoom:                                                     # slow push-in on a still
        iw, ih = im.size
        im = im.crop((int(iw * zoom / 2), int(ih * zoom / 2), int(iw - iw * zoom / 2), int(ih - ih * zoom / 2)))
    cw, ch = w, int(w * im.height / im.width)
    im = im.resize((cw, ch), Image.LANCZOS)
    key, pad = (cw, ch), 70
    if key not in _mask:
        mk = Image.new('L', (cw, ch), 0); ImageDraw.Draw(mk).rounded_rectangle((0, 0, cw - 1, ch - 1), radius=r, fill=255)
        _mask[key] = mk
        sh = Image.new('RGBA', ((cw + pad * 2) // 4, (ch + pad * 2) // 4), (96, 80, 60, 0))
        ImageDraw.Draw(sh).rounded_rectangle((pad // 4, pad // 4 + 5, (pad + cw) // 4, (pad + ch) // 4 + 5), radius=r // 4, fill=(96, 80, 60, 70))
        sh = sh.filter(ImageFilter.GaussianBlur(5)).resize((cw + pad * 2, ch + pad * 2))
        ImageDraw.Draw(sh).rounded_rectangle((pad - edge, pad - edge, pad + cw + edge - 1, pad + ch + edge - 1), radius=r + edge, fill=WHITE)
        _shadow[key] = sh
    out = _shadow[key].copy()
    out.paste(im, (pad, pad), _mask[key])
    return out

def icon(size):
    im = Image.open(os.path.join(HERE, '..', '..', 'resources', 'icon-only.png')).convert('RGB').resize((size, size), Image.LANCZOS)
    mk = Image.new('L', (size, size), 0); ImageDraw.Draw(mk).rounded_rectangle((0, 0, size - 1, size - 1), radius=int(size * 0.225), fill=255)
    out = Image.new('RGBA', (size + 80, size + 80), (0, 0, 0, 0))
    sh = Image.new('RGBA', out.size, (0, 0, 0, 0)); ImageDraw.Draw(sh).rounded_rectangle((40, 52, 40 + size, 52 + size), radius=int(size * 0.225), fill=(96, 80, 60, 80))
    out.alpha_composite(sh.filter(ImageFilter.GaussianBlur(16))); out.paste(im, (40, 40), mk)
    return out

def tick(size):
    im = Image.new('RGBA', (size, size), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    d.ellipse((0, 0, size - 1, size - 1), fill=SAGE); s = size / 100
    d.line([(27 * s, 52 * s), (44 * s, 68 * s), (74 * s, 34 * s)], fill=WHITE, width=int(11 * s), joint='curve')
    return im


class Ad:
    def __init__(self, size, ending):
        self.L = L = SIZES[size]; self.ending = ENDINGS[ending]
        self.bg = background(L['w'], L['h'])
        self.cache = {}

    def art(self, key, make):
        if key not in self.cache: self.cache[key] = make()
        return self.cache[key]

    def words(self, canvas, shot, i, now):
        """Headline, tag and caption of this shot."""
        L, W = self.L, self.L['w']
        o, owner = shot, i; start, stop = o['t0'], o['t0'] + o['dur']
        k = ease((now - start) / 0.4) * ease((stop - now) / 0.25)
        rise = (1 - ease((now - start) / 0.4)) * 26
        if o.get('head'):
            head = self.art(('head', owner), lambda: text_block(o['head'], 92, W - 120))
            put(canvas, head, W / 2, L['head'], k, rise)
            if o.get('tag'):
                tag = self.art(('tag', o['tag']), lambda: pill(o['tag'], 30, WHITE, RED))
                put(canvas, tag, W / 2, L['head'] - head.height / 2 - 46, k, rise)
        if o.get('cap'):
            at = start + o.get('cap_at', 0.25)
            kc = ease((now - at) / 0.3) * ease((stop - now) / 0.25)
            cap = self.art(('cap', owner), lambda: text_block(o['cap'], o.get('cap_size', 56), W - 160, 800, SOFT))
            put(canvas, cap, W / 2, L['cap'], kc, (1 - ease((now - at) / 0.3)) * 20)
            if o.get('sub'):
                put(canvas, self.art(('sub', o['sub']), lambda: pill(o['sub'], 34, WHITE, SAGE)), W / 2, L['cap'] + cap.height / 2 + 34, kc)

    def points(self, canvas, shot, now):
        L, W = self.L, self.L['w']; local = now - shot['t0']; out = ease((shot['dur'] - local) / 0.25)
        tk = self.art('tick', lambda: tick(64)); step = 104
        y0 = L['mid'] + 40 - step * (len(shot['points']) - 1) / 2
        rows = [self.art(('pt', p), lambda p=p: text_block([p], 66, W - 320, 800)) for p in shot['points']]
        left = (W - (max(r.width for r in rows) + 92)) / 2
        for n, row in enumerate(rows):
            k = ease((local - 0.45 - n * 0.32) / 0.3) * out; y = y0 + n * step
            put(canvas, tk, left + 32, y, k); put(canvas, row, left + 92 + row.width / 2, y + 10, k, (1 - k) * 14)

    def end(self, canvas, shot, now):
        L, W = self.L, self.L['w']; local = now - shot['t0']; y = L['mid']
        put(canvas, self.art('icon', lambda: icon(300)), W / 2, y - 330, ease(local / 0.4), (1 - ease(local / 0.4)) * 30)
        k = ease((local - 0.25) / 0.4)
        put(canvas, self.art('name', lambda: text_block(['Toddl'], 170, W - 120)), W / 2, y - 60, k)
        put(canvas, self.art('line', lambda: text_block(['Calm little games', 'for ages 1 to 3'], 64, W - 160, 800, SOFT)), W / 2, y + 120, k)
        k = ease((local - 0.7) / 0.4)
        put(canvas, self.art('cta', lambda: self.cta()), W / 2, y + 310, k, (1 - k) * 20)
        put(canvas, self.art('fine', lambda: text_block(['Your Voice is an optional add-on.'], 34, W - 200, 700, SOFT)), W / 2, y + 420, k)

    def cta(self):
        size = 46
        while font(size, 900).getlength(self.ending) > self.L['w'] - 190: size -= 2
        return pill(self.ending, size, WHITE, SAGE, (42, 26))

    def visual(self, shot, local):
        """What this shot shows under its words: a footage card, the games grid, or nothing."""
        L = self.L; now = shot['t0'] + local
        if shot.get('scene'):
            at = live(now) if shot.get('live') else shot['src'] + local * shot.get('speed', 1.0)
            return [(card(shot['scene'], at, L['card_w'], shot.get('crop')), L['w'] / 2, L['card'])]
        out = []
        for n, (name, src, label) in enumerate(shot.get('grid', [])):
            still = len(scene(name)['files']) < 60                 # Blocks is a still: push in slowly
            c = card(name, live(now) if src is None else src + (0 if still else local), L['tile'], zoom=0.07 * local / shot['dur'] if still else 0, r=26, edge=5)
            th = c.height - 140; gap = 34; cols = L['cols']; rows = -(-len(shot['grid']) // cols)
            x = L['w'] / 2 + (n % cols - (cols - 1) / 2) * (L['tile'] + gap)
            y = L['grid'] + (n // cols - (rows - 1) / 2) * (th + gap + 26)
            out.append((c, x, y))
            out.append((self.art(('name', label), lambda label=label: pill(label, 34, INK, WHITE, (26, 10))), x, y + th / 2 + 2))
        return out

    def frame(self, now):
        canvas = self.bg.copy()
        i = max(n for n, s in enumerate(STORY) if s['t0'] <= now + 1e-6)
        shot = STORY[i]; local = now - shot['t0']
        k = ease(local / XFADE) if i else 1.0
        if k < 1:                                                  # the shot before, fading out
            prev = STORY[i - 1]
            for im, x, y in self.visual(prev, prev['dur']): put(canvas, im, x, y, 1 - k)
        for im, x, y in self.visual(shot, local): put(canvas, im, x, y, k)
        if shot.get('end'): self.end(canvas, shot, now)
        else:
            self.words(canvas, shot, i, now)
            if shot.get('points'): self.points(canvas, shot, now)
        return canvas.convert('RGB')


# ---------- sound ----------

def soundtrack(path):
    """The piano's song under the app's own sounds from each shot, with
    the words it spoke. tools/ad/voice/<word>.wav or .mp3 replaces a word
    with a real recording (a parent's 'Dog!')."""
    ins, chains, mix = [], [], []
    def add(file, flt):
        ins.extend(['-i', file]); n = len(mix)
        chains.append(f'[{n}:a]aresample=48000:async=1:first_pts=0,aformat=channel_layouts=stereo,{flt}[a{n}]'); mix.append(f'[a{n}]')   # async: put back skipped silence
    m = scene(BED['scene'])
    add(os.path.join(WORK, 'frames', BED['scene'], 'audio.webm'),
        f"atrim=start={live(0) - (m['audioStart'] - m['t0']):.3f},asetpts=PTS-STARTPTS,volume={BED['gain_db']}dB,afade=t=out:st={TOTAL - 1.0}:d=1.0")
    for s in STORY:
        if not s.get('scene') or s.get('sound') is False or s.get('speed') or s.get('live'): continue
        name, src = s['scene'], s['src']
        m = scene(name); ms = int(s['t0'] * 1000)
        if m.get('audioStart') and m['times']:
            a0 = src - (m['audioStart'] - m['t0'])        # this shot's start inside the recording
            if a0 >= 0 and os.path.exists(os.path.join(WORK, 'frames', name, 'audio.webm')):
                add(os.path.join(WORK, 'frames', name, 'audio.webm'),
                    f"atrim=start={a0:.3f}:end={a0 + s['dur']:.3f},asetpts=PTS-STARTPTS,afade=t=in:d=0.04,afade=t=out:st={s['dur'] - 0.12:.3f}:d=0.12,adelay={ms}:all=1")
        for p in m['plays']:
            at = p['t'] - m['t0'] - src; word = os.path.basename(p['src']).split('.')[0]
            if not (0 <= at < s['dur'] - 0.25) or 'audio/words/' not in p['src']: continue
            own = [f for f in (os.path.join(HERE, 'voice', word + e) for e in ('.wav', '.mp3', '.m4a')) if os.path.exists(f)]
            add(own[0] if own else os.path.join(WORDS, word + '.mp3'), f"volume={'3dB' if own else '0dB'},adelay={int((s['t0'] + at) * 1000)}:all=1")
    graph = ';'.join(chains) + ';' + ''.join(mix) + f'amix=inputs={len(mix)}:normalize=0:duration=longest,apad,atrim=end={TOTAL},loudnorm=I=-16:TP=-1.5:LRA=11[out]'
    subprocess.run(['ffmpeg', '-v', 'error', '-y'] + ins + ['-filter_complex', graph, '-map', '[out]', '-ar', '48000', path], check=True)


def render(size, ending, audio):
    ad = Ad(size, ending); L = ad.L
    out = os.path.join(OUT, f'toddl-ad-{size}-{ending}.mp4')
    ff = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f"{L['w']}x{L['h']}",
        '-r', str(FPS), '-i', '-', '-i', audio, '-c:v', 'libx264', '-preset', 'medium', '-crf', '17', '-pix_fmt', 'yuv420p',
        '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', '-shortest', out], stdin=subprocess.PIPE)
    for n in range(int(round(TOTAL * FPS))):
        ff.stdin.write(ad.frame(n / FPS).tobytes())
    ff.stdin.close(); ff.wait()
    print(out, f'{TOTAL:.1f}s')


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('--still', type=float, nargs='*')
    ap.add_argument('--only', nargs='*')
    args = ap.parse_args()
    os.makedirs(OUT, exist_ok=True)
    combos = [(s, e) for s in SIZES for e in ENDINGS if not args.only or f'{s}-{e}' in args.only]
    if args.still is not None:
        for s, e in combos:
            ad = Ad(s, e)
            for ts in args.still:
                ad.frame(ts).save(os.path.join(OUT, f'still-{s}-{e}-{ts:05.1f}.jpg'), quality=88)
        sys.exit()
    audio = os.path.join(OUT, 'soundtrack.wav'); soundtrack(audio)
    for s, e in combos: render(s, e, audio)
