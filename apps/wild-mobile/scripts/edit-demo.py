"""Edits the SPØR WILD demo from raw Seeker screen recordings (adb screenrecord, 1200x2670, variable frame rate).

usage: python scripts/edit-demo.py <recordings dir> <out dir> <music.wav>
Outputs: spor-wild-demo.mp4 (1920x1080), spor-wild-demo-vertical.mp4 (1080x1920), still-*.png, contact-sheet.jpg.
Every frame comes from the recordings; edits are cuts, 2x speed-ups of waiting moments, captions, a blur over the
wallet's balance strip, title and end cards. Audio = an original synthesized track (scripts/make-music.py, CC0) plus
the app's own bundled SFX (assets/sfx, CC0) placed on the catch / reveal / scan / seal moments.
"""
import os
import sys
import wave
from fractions import Fraction

import av
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

REC, OUT, MUSIC = sys.argv[1], sys.argv[2], sys.argv[3]
APP = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FPS = 30
XFADE = 6  # frames, between beats
os.makedirs(OUT, exist_ok=True)

FONT_DISPLAY = os.path.join(APP, 'assets/fonts/Baloo2_800ExtraBold.ttf')
FONT_TEXT = os.path.join(APP, 'assets/fonts/Nunito_800ExtraBold.ttf')
ACCENT = (255, 210, 63)
REPO = 'github.com/DjuraArchaeoloper/spore-seeker-zero'

# Wallet balance strip in the Solflare frames of the seal take (source seconds, box in recording pixels).
BLUR = {'b7': [(9.6, 22.7, (0, 390, 1200, 730)), (9.6, 12.3, (0, 1720, 1200, 2070))]}

# (recording, src start, src end, speed, captions [(t0, t1, headline, detail)] in segment output seconds)
# A new beat starts with 'beat': crossfade into it.
CUTS = [
    {'beat': 1, 'rec': 'b12', 'a': 2.0, 'b': 4.1, 'cap': [(0, 99, 'Every Solana token is a creature.', 'SPØR WILD · Solana Seeker')]},
    {'rec': 'b12', 'a': 5.0, 'b': 12.6, 'cap': [(0, 99, 'Every Solana token is a creature.', 'live tokens, live habitats')]},
    {'beat': 2, 'rec': 'b12', 'a': 13.6, 'b': 32.6, 'cap': [
        (0, 8.6, 'Hold to catch', 'a real token: $QST'),
        (8.6, 13.4, '$QST · Common', 'rarity = live 24 h swaps'),
        (13.4, 99, 'A CoinGecko fact, timestamped', "Collecting doesn't buy the token."),
    ]},
    {'beat': 3, 'rec': 'b3', 'a': 0.4, 'b': 3.4, 'cap': [(0, 99, 'The market is the world', 'four live habitats')]},
    {'rec': 'b3', 'a': 3.4, 'b': 6.3, 'cap': [(0, 99, 'Hatchery Shoals', 'brand-new tokens')]},
    {'rec': 'b3', 'a': 6.3, 'b': 9.3, 'cap': [(0, 99, 'Fossil Reef', 'long-running tokens')]},
    {'rec': 'b3', 'a': 9.3, 'b': 12.3, 'cap': [(0, 99, 'Quiet Deep', 'rarely traded tokens')]},
    {'rec': 'b3', 'a': 12.3, 'b': 15.4, 'cap': [(0, 99, "Storm Belt = today's biggest movers", '(live CoinGecko data)')]},
    {'rec': 'b3', 'a': 16.3, 'b': 19.3, 'speed': 2, 'cap': [(0, 99, 'Catch #2', 'from the Storm Belt')]},
    {'rec': 'b3', 'a': 19.3, 'b': 28.6, 'cap': [(0, 3.3, 'Catch #2', 'from the Storm Belt'), (3.3, 99, '$Blip: a world first', 'nobody had caught it before')]},
    {'rec': 'b3', 'a': 29.8, 'b': 31.4, 'hold': 1.4, 'cap': [(0, 99, 'The album fills up', '2 / 497 species')]},
    {'beat': 4, 'rec': 'b4', 'a': 3.2, 'b': 14.0, 'speed': 2, 'cap': [(0, 99, 'Scan any Solana Pay QR', 'never pays, only discovers')]},
    {'rec': 'b4', 'a': 14.0, 'b': 19.0, 'cap': [(0, 99, 'Scan any Solana Pay QR', 'never pays, only discovers')]},
    {'rec': 'b4', 'a': 27.6, 'b': 37.4, 'cap': [(0, 4.2, 'FROM YOUR SCAN', 'a USDC Solana Pay code'), (4.2, 99, '$USDC · world first', 'scanning never pays or signs')]},
    {'beat': 5, 'rec': 'b5', 'a': 10.6, 'b': 13.4, 'cap': [(0, 99, 'Save with your wallet', 'restore it on any phone')]},
    # The wallet's biometric prompt records as black (34.94-36.16 s): cut around it.
    {'rec': 'b5', 'a': 30.8, 'b': 34.9, 'cap': [(0, 99, 'Mobile Wallet Adapter', '+ Sign In With Solana')]},
    {'rec': 'b5', 'a': 36.2, 'b': 38.6, 'cap': [(0, 99, 'Mobile Wallet Adapter', '+ Sign In With Solana')]},
    {'rec': 'b5', 'a': 51.6, 'b': 54.0, 'cap': [(0, 99, '10 creatures restored', 'same wallet, any phone')]},
    {'rec': 'b5', 'a': 69.8, 'b': 74.0, 'cap': [(0, 99, 'Collection saved', 'Verified Seeker stamp')]},
    {'beat': 6, 'rec': 'b5', 'a': 75.0, 'b': 78.6, 'cap': [(0, 99, 'Seeker Genesis Token verified on mainnet', 'your SPØR organism joins the hunt')]},
    {'rec': 'b5', 'a': 79.0, 'b': 87.4, 'cap': [(0, 99, 'Seeker Genesis Token verified on mainnet', 'your SPØR organism joins the hunt')]},
    {'beat': 7, 'rec': 'b7', 'a': 0.4, 'b': 3.6, 'cap': [(0, 99, 'You found it first', 'seal it on Solana')]},
    {'rec': 'b7', 'a': 3.6, 'b': 6.8, 'speed': 2, 'cap': [(0, 99, 'You found it first', 'seal it on Solana')]},
    {'rec': 'b7', 'a': 10.0, 'b': 11.0, 'cap': [(0, 99, 'Your wallet approves', 'Solflare · devnet')]},
    {'rec': 'b7', 'a': 12.4, 'b': 15.4, 'cap': [(0, 99, 'Your wallet approves', 'Solflare · devnet')]},
    # Solflare's fingerprint prompt records as black (18.03-18.86 s): cut around it.
    {'rec': 'b7', 'a': 16.0, 'b': 18.0, 'cap': [(0, 99, 'Your wallet approves', 'the game pays the fee')]},
    {'rec': 'b7', 'a': 18.9, 'b': 21.8, 'cap': [(0, 99, 'Your wallet approves', 'the game pays the fee')]},
    {'rec': 'b7', 'a': 22.8, 'b': 27.0, 'cap': [(0, 99, 'Sealed on Solana', 'a devnet Memo transaction')]},
    {'rec': 'b7', 'a': 39.0, 'b': 43.0, 'cap': [(0, 99, 'On Solana Explorer', 'Success · finalized')]},
    {'rec': 'b7', 'a': 64.2, 'b': 65.8, 'hold': 1.6, 'cap': [(0, 99, 'The world-first memo', 'SPOR-WILD:first:<mint>:…')]},
    {'beat': 8, 'rec': 'b8', 'a': 0.2, 'b': 3.2, 'cap': [(0, 99, 'Come back tomorrow', 'the market moved')]},
    {'rec': 'b8', 'a': 6.2, 'b': 9.2, 'cap': [(0, 99, 'Come back tomorrow', 'the market moved')]},
    {'rec': 'b8', 'a': 17.0, 'b': 20.0, 'cap': [(0, 99, 'Since you caught it', 'swaps then 4,870, now 4,477')]},
    {'rec': 'b8', 'a': 34.0, 'b': 37.0, 'cap': [(0, 99, 'Show it to a friend', 'they scan it, they catch it')]},
    {'rec': 'b8b', 'a': 3.9, 'b': 6.4, 'hold': 0.6, 'cap': [(0, 99, 'Daily expedition + weekly route', 'Compete')]},
]
# App SFX at source moments: (recording, src second, sound)
SFX = [
    ('b12', 18.6, 'hold'), ('b12', 20.9, 'catch'), ('b12', 22.8, 'reveal'),
    ('b3', 19.4, 'hold'), ('b3', 21.7, 'catch'), ('b3', 23.2, 'world-first'),
    ('b4', 14.6, 'scan-lock'), ('b4', 28.0, 'hold'), ('b4', 30.3, 'catch'), ('b4', 32.0, 'world-first'),
    ('b7', 3.5, 'tap'), ('b7', 24.6, 'world-first'),
    ('b8', 34.2, 'tap'),
]
TITLE_S, END_S = 2.0, 3.0
# Submission stills: first output frame at or after (recording, source second).
STILLS = {'still-1-world-first.png': ('b3', 24.6), 'still-2-sealed.png': ('b7', 25.6), 'still-3-companion.png': ('b5', 82.0)}


def font(path, size):
    return ImageFont.truetype(path, size)


def wrap(draw, text, fnt, width):
    words, lines, line = text.split(), [], ''
    for w in words:
        trial = (line + ' ' + w).strip()
        if draw.textlength(trial, font=fnt) <= width or not line:
            line = trial
        else:
            lines.append(line)
            line = w
    lines.append(line)
    return lines


def shadow_text(img, xy, lines, fnt, fill, anchor_center=False, gap=8):
    d = ImageDraw.Draw(img)
    x, y = xy
    for ln in lines:
        w = d.textlength(ln, font=fnt)
        lx = x - w / 2 if anchor_center else x
        for dx, dy in ((3, 4), (0, 4), (3, 0)):
            d.text((lx + dx, y + dy), ln, font=fnt, fill=(0, 0, 0))
        d.text((lx, y), ln, font=fnt, fill=fill)
        y += fnt.size + gap
    return y


class Source:
    """Sequential frame access by time for one recording (VFR safe)."""

    def __init__(self, name):
        self.c = av.open(os.path.join(REC, name + '.mp4'))
        self.v = self.c.streams.video[0]
        self.it = self.c.decode(self.v)
        self.cur = None
        self.nxt = None

    def at(self, t):
        if self.cur is None:
            self.cur = next(self.it)
            self.nxt = next(self.it, None)
        while self.nxt is not None and float(self.nxt.pts * self.nxt.time_base) <= t:
            self.cur, self.nxt = self.nxt, next(self.it, None)
        return self.cur, float(self.cur.pts * self.cur.time_base)


def rounded(img, r):
    mask = Image.new('L', img.size, 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, img.size[0] - 1, img.size[1] - 1), r, fill=255)
    return mask


def phone_image(frame_img, src_name, src_t):
    for (t0, t1, box) in BLUR.get(src_name, []):
        if t0 <= src_t <= t1:
            region = frame_img.crop(box)
            small = region.resize((max(1, region.width // 150), max(1, region.height // 150)), Image.BILINEAR)
            region = small.resize(region.size, Image.BICUBIC).filter(ImageFilter.GaussianBlur(40))
            frame_img.paste(region, box[:2])
    return frame_img


def compose_wide(ph, cap):
    bg = ph.resize((96, 214)).filter(ImageFilter.GaussianBlur(4))
    bg = bg.resize((1920, int(1920 * 214 / 96))).crop((0, int((1920 * 214 / 96 - 1080) / 2), 1920, int((1920 * 214 / 96 - 1080) / 2) + 1080))
    bg = Image.blend(bg, Image.new('RGB', bg.size, (10, 12, 24)), 0.55)
    h = 1040
    w = round(1200 * h / 2670)
    p = ph.resize((w, h), Image.LANCZOS)
    x, y = (1920 - w) // 2, 20
    sh = Image.new('L', (w + 60, h + 60), 0)
    ImageDraw.Draw(sh).rounded_rectangle((30, 30, w + 30, h + 30), 44, fill=170)
    bg.paste((0, 0, 0), (x - 30 + 6, y - 30 + 12), sh.filter(ImageFilter.GaussianBlur(18)))
    bg.paste(p, (x, y), rounded(p, 38))
    if cap:
        head, detail = cap
        d = ImageDraw.Draw(bg)
        fh, fd = font(FONT_DISPLAY, 64), font(FONT_TEXT, 50)
        lw = x - 110
        lines = wrap(d, head, fh, lw)
        total = len(lines) * (fh.size + 8)
        shadow_text(bg, (60, 540 - total / 2), lines, fh, (255, 255, 255))
        rx = x + w + 50
        dl = wrap(d, detail, fd, 1920 - rx - 50)
        total = len(dl) * (fd.size + 8)
        shadow_text(bg, (rx, 540 - total / 2), dl, fd, ACCENT)
    return bg


def compose_tall(ph, cap):
    bg = ph.resize((54, 120)).filter(ImageFilter.GaussianBlur(3)).resize((1080, 2400)).crop((0, 240, 1080, 2160))
    bg = Image.blend(bg, Image.new('RGB', bg.size, (10, 12, 24)), 0.55)
    h = 1440
    w = round(1200 * h / 2670)
    p = ph.resize((w, h), Image.LANCZOS)
    x, y = (1080 - w) // 2, 250
    bg.paste(p, (x, y), rounded(p, 40))
    if cap:
        head, detail = cap
        d = ImageDraw.Draw(bg)
        fh, fd = font(FONT_DISPLAY, 60), font(FONT_TEXT, 48)
        lines = wrap(d, head, fh, 1000)[:2]
        total = len(lines) * (fh.size + 6)
        shadow_text(bg, (540, 245 / 2 - total / 2), lines, fh, (255, 255, 255), anchor_center=True, gap=6)
        dl = wrap(d, detail, fd, 1000)[:2]
        total = len(dl) * (fd.size + 6)
        shadow_text(bg, (540, y + h + (1920 - y - h) / 2 - total / 2), dl, fd, ACCENT, anchor_center=True, gap=6)
    return bg


def card(size, kind):
    W, H = size
    plate = Image.open(os.path.join(APP, 'assets/habitats/storm.webp')).convert('RGB')
    pw, ph = plate.size
    scale = max(W / pw, H / ph)
    plate = plate.resize((int(pw * scale) + 1, int(ph * scale) + 1)).filter(ImageFilter.GaussianBlur(10))
    plate = plate.crop(((plate.width - W) // 2, (plate.height - H) // 2, (plate.width - W) // 2 + W, (plate.height - H) // 2 + H))
    img = Image.blend(plate, Image.new('RGB', (W, H), (12, 10, 30)), 0.35)
    tall = H > W
    if kind == 'title':
        y = H * (0.36 if not tall else 0.40)
        y = shadow_text(img, (W / 2, y), ['SPØR WILD'], font(FONT_DISPLAY, 150 if not tall else 130), (255, 255, 255), True)
        shadow_text(img, (W / 2, y + 10), wrap(ImageDraw.Draw(img), 'Every Solana token is a creature.', font(FONT_TEXT, 56), W - 120), font(FONT_TEXT, 56), ACCENT, True)
    else:
        f1, f2 = font(FONT_DISPLAY, 96 if not tall else 84), font(FONT_TEXT, 48)
        y = H * (0.28 if not tall else 0.30)
        y = shadow_text(img, (W / 2, y), wrap(ImageDraw.Draw(img), 'SPØR WILD · Every token is a creature.', f1, W - 120), f1, (255, 255, 255), True)
        y = shadow_text(img, (W / 2, y + 30), wrap(ImageDraw.Draw(img), REPO, f2, W - 80), f2, ACCENT, True)
        y = shadow_text(img, (W / 2, y + 30), ['Data provided by CoinGecko'], f2, (255, 255, 255), True)
        shadow_text(img, (W / 2, y + 6), ['Built on Solana Mobile'], f2, (255, 255, 255), True)
    return img


def plan():
    """Output frame list: (kind, payload) where payload is (cut index, src time) for video frames."""
    frames, marks, t_out = [], [], TITLE_S
    frames += [('title', None)] * int(TITLE_S * FPS)
    for i, c in enumerate(CUTS):
        speed = c.get('speed', 1)
        n = int(round((c['b'] - c['a']) / speed * FPS))
        start_out = len(frames) / FPS
        marks.append((i, start_out, speed))
        for k in range(n):
            frames.append(('cut', (i, c['a'] + k * speed / FPS, k / FPS)))
        for k in range(int(c.get('hold', 0) * FPS)):
            frames.append(('cut', (i, c['b'] - 0.02, (n + k) / FPS)))
    frames += [('end', None)] * int(END_S * FPS)
    return frames, marks


def caption_for(c, seg_t):
    for t0, t1, h, d in c['cap']:
        if t0 <= seg_t < t1:
            return (h, d)
    return None


def sfx_times(marks):
    out = []
    for rec, src_t, sound in SFX:
        for i, start_out, speed in marks:
            c = CUTS[i]
            if c['rec'] == rec and c['a'] <= src_t <= c['b']:
                out.append((start_out + (src_t - c['a']) / speed, sound))
                break
    return out


def render():
    frames, marks = plan()
    dur = len(frames) / FPS
    print(f'planned {len(frames)} frames = {dur:.2f} s')
    title_w, end_w = card((1920, 1080), 'title'), card((1920, 1080), 'end')
    title_t, end_t = card((1080, 1920), 'title'), card((1080, 1920), 'end')

    outs = {}
    for key, (W, H) in {'wide': (1920, 1080), 'tall': (1080, 1920)}.items():
        name = 'spor-wild-demo.mp4' if key == 'wide' else 'spor-wild-demo-vertical.mp4'
        c = av.open(os.path.join(OUT, name + '.video.mp4'), 'w')
        s = c.add_stream('libx264', rate=FPS, options={'preset': 'medium', 'profile': 'high'})
        s.width, s.height, s.pix_fmt = W, H, 'yuv420p'
        s.bit_rate = 10_000_000 if key == 'wide' else 9_000_000
        s.codec_context.time_base = Fraction(1, FPS)
        outs[key] = (c, s)

    sources, prev = {}, {'wide': None, 'tall': None}
    beat_start = {i for i, cdef in enumerate(CUTS) if 'beat' in cdef and i > 0}
    fade_left = 0
    last_cut = None
    stills = {}
    for idx, (kind, payload) in enumerate(frames):
        if kind == 'title':
            imgs = {'wide': title_w, 'tall': title_t}
        elif kind == 'end':
            imgs = {'wide': end_w, 'tall': end_t}
        else:
            i, src_t, seg_t = payload
            cdef = CUTS[i]
            if i != last_cut and i in beat_start:
                fade_left = XFADE
            last_cut = i
            src = sources.get(cdef['rec'])
            if src is None or src_t < getattr(src, 'last_t', 0) - 0.01:
                src = sources[cdef['rec']] = Source(cdef['rec'])
            src.last_t = src_t
            fr, _ = src.at(src_t)
            ph = phone_image(fr.to_image().convert('RGB'), cdef['rec'], src_t)
            cap = caption_for(cdef, seg_t)
            imgs = {'wide': compose_wide(ph, cap), 'tall': compose_tall(ph, cap)}
        if kind == 'end' and frames[idx - 1][0] != 'end':
            fade_left = XFADE
        for key, img in imgs.items():
            if fade_left and prev[key] is not None:
                a = 1 - fade_left / (XFADE + 1)
                img = Image.blend(prev[key], img, a)
            c, s = outs[key]
            vf = av.VideoFrame.from_image(img)
            vf.pts = idx
            vf.time_base = Fraction(1, FPS)
            for pkt in s.encode(vf):
                c.mux(pkt)
            if not fade_left:
                prev[key] = img
        if fade_left:
            fade_left -= 1
            if not fade_left:
                prev = {k: v for k, v in imgs.items()}
        t = idx / FPS
        if kind == 'cut':
            for name, (rec, at) in STILLS.items():
                if name not in stills and CUTS[payload[0]]['rec'] == rec and payload[1] >= at:
                    stills[name] = imgs['wide']
        if idx % 300 == 0:
            print(f'  {t:6.1f}s', flush=True)
    for key, (c, s) in outs.items():
        for pkt in s.encode():
            c.mux(pkt)
        c.close()
    for name, img in stills.items():
        img.save(os.path.join(OUT, name))
    return dur, marks


def audio(dur, marks):
    sr = 48000
    n = int(dur * sr)
    with wave.open(MUSIC) as w:
        m = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).reshape(-1, 2).astype(np.float32) / 32768
        msr = w.getframerate()
    idx = (np.arange(n) * msr / sr).astype(int)
    idx = np.clip(idx, 0, len(m) - 1)
    mix = m[idx] * 0.42
    fade = int(2.5 * sr)
    mix[-fade:] *= np.linspace(1, 0, fade)[:, None]
    for t, sound in sfx_times(marks):
        with wave.open(os.path.join(APP, 'assets/sfx', sound + '.wav')) as w:
            x = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(np.float32) / 32768
            xsr = w.getframerate()
        x = x[(np.arange(int(len(x) * sr / xsr)) * xsr / sr).astype(int)]
        i = int(t * sr)
        j = min(n, i + len(x))
        if i >= n:
            continue
        # duck the music under each effect
        mix[i:j] *= 0.6
        mix[i:j, 0] += x[: j - i] * 0.9
        mix[i:j, 1] += x[: j - i] * 0.9
    mix = np.clip(mix, -0.98, 0.98)
    return mix, sr


def mux(name, mix, sr):
    vid = av.open(os.path.join(OUT, name + '.video.mp4'))
    out = av.open(os.path.join(OUT, name), 'w')
    vin = vid.streams.video[0]
    vout = out.add_stream_from_template(vin)
    aout = out.add_stream('aac', rate=sr)
    aout.layout = 'stereo'
    aout.bit_rate = 192_000
    for pkt in vid.demux(vin):
        if pkt.dts is None:
            continue
        pkt.stream = vout
        out.mux(pkt)
    pcm = (mix * 32767).astype(np.int16)
    step = 1024
    for k in range(0, len(pcm), step):
        chunk = pcm[k:k + step]
        f = av.AudioFrame.from_ndarray(np.ascontiguousarray(chunk).reshape(1, -1), format='s16', layout='stereo')
        f.sample_rate = sr
        f.pts = k
        f.time_base = Fraction(1, sr)
        for pkt in aout.encode(f):
            out.mux(pkt)
    for pkt in aout.encode(None):
        out.mux(pkt)
    out.close()
    vid.close()
    os.remove(os.path.join(OUT, name + '.video.mp4'))


def contact_sheet(name):
    c = av.open(os.path.join(OUT, name))
    v = c.streams.video[0]
    thumbs, nxt = [], 0.0
    fnt = font(FONT_TEXT, 22)
    for fr in c.decode(v):
        t = float(fr.pts * fr.time_base)
        if t + 1e-6 >= nxt:
            im = fr.to_image().resize((384, 216))
            d = ImageDraw.Draw(im)
            d.rectangle((0, 0, 86, 30), fill=(0, 0, 0))
            d.text((6, 2), f'{int(t // 60)}:{int(t % 60):02d}', font=fnt, fill=(255, 210, 63))
            thumbs.append(im)
            nxt += 5.0
    cols = 6
    rows = (len(thumbs) + cols - 1) // cols
    sheet = Image.new('RGB', (cols * 384, rows * 216), (15, 15, 15))
    for k, im in enumerate(thumbs):
        sheet.paste(im, ((k % cols) * 384, (k // cols) * 216))
    sheet.save(os.path.join(OUT, 'contact-sheet.jpg'), quality=82)
    return len(thumbs)


if __name__ == '__main__':
    dur, marks = render()
    mix, sr = audio(dur, marks)
    mux('spor-wild-demo.mp4', mix, sr)
    mux('spor-wild-demo-vertical.mp4', mix, sr)
    print('contact sheet frames:', contact_sheet('spor-wild-demo.mp4'))
    for name in ('spor-wild-demo.mp4', 'spor-wild-demo-vertical.mp4'):
        c = av.open(os.path.join(OUT, name))
        print(name, f'{c.duration / 1e6:.2f} s', f'{os.path.getsize(os.path.join(OUT, name)) / 1e6:.1f} MB',
              [(s.type, getattr(s, "width", None), getattr(s, "height", None)) for s in c.streams])
