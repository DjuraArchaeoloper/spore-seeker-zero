"""Original upbeat background track for the SPØR WILD demo video, synthesized from scratch (CC0).

usage: python scripts/make-music.py <out.wav> [seconds]
112 BPM, A minor pop progression (Am - F - C - G), soft kick/snare/hats, warm bass, plucked arpeggio and a pad.
Deterministic (fixed seed). No samples, no third-party audio.
"""
import sys
import wave

import numpy as np

SR = 44100
BPM = 112
BEAT = 60 / BPM
out_path = sys.argv[1]
seconds = float(sys.argv[2]) if len(sys.argv) > 2 else 180.0
n = int(SR * seconds)
rng = np.random.default_rng(7)
L = np.zeros(n)
R = np.zeros(n)


def note(midi):
    return 440.0 * 2 ** ((midi - 69) / 12)


def add(buf, start, sig, gain=1.0):
    i = int(start * SR)
    if i >= n:
        return
    j = min(n, i + len(sig))
    buf[i:j] += sig[: j - i] * gain


def env(length, a=0.005, d=0.2, s=0.0, r=0.05):
    t = np.arange(int(length * SR)) / SR
    e = np.minimum(1, t / max(a, 1e-4))
    decay = np.exp(-np.maximum(0, t - a) / max(d, 1e-4))
    e = e * (s + (1 - s) * decay)
    tail = int(r * SR)
    if tail and len(e) > tail:
        e[-tail:] *= np.linspace(1, 0, tail)
    return e


def kick():
    t = np.arange(int(0.35 * SR)) / SR
    f = 50 + 90 * np.exp(-t / 0.03)
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.12)


def snare():
    t = np.arange(int(0.25 * SR)) / SR
    noise = rng.standard_normal(len(t))
    noise = np.convolve(noise, np.ones(3) / 3, mode='same')
    return (0.7 * noise * np.exp(-t / 0.06) + 0.4 * np.sin(2 * np.pi * 190 * t) * np.exp(-t / 0.05))


def hat():
    t = np.arange(int(0.06 * SR)) / SR
    noise = rng.standard_normal(len(t))
    noise = noise - np.convolve(noise, np.ones(8) / 8, mode='same')  # high-pass
    return noise * np.exp(-t / 0.012)


def pluck(freq, length=0.35):
    t = np.arange(int(length * SR)) / SR
    sig = np.sin(2 * np.pi * freq * t) + 0.35 * np.sin(2 * np.pi * 2 * freq * t) + 0.15 * np.sin(2 * np.pi * 3 * freq * t)
    return sig * env(length, 0.003, 0.12)


def bass(freq, length):
    t = np.arange(int(length * SR)) / SR
    saw = 2 * ((freq * t) % 1) - 1
    soft = np.convolve(saw, np.ones(24) / 24, mode='same')  # low-pass
    return (0.6 * np.sin(2 * np.pi * freq * t) + 0.5 * soft) * env(length, 0.01, 0.35, 0.5, 0.04)


def pad(freqs, length):
    t = np.arange(int(length * SR)) / SR
    sig = sum(np.sin(2 * np.pi * f * t + 0.3 * np.sin(2 * np.pi * 0.25 * t)) + 0.3 * np.sin(2 * np.pi * f * 1.004 * t) for f in freqs)
    e = np.minimum(1, t / 0.4) * np.minimum(1, (length - t) / 0.4)
    return sig * e / len(freqs)


# Am F C G (root midi, chord tones)
CHORDS = [(57, [57, 60, 64]), (53, [53, 57, 60]), (48, [48, 52, 55]), (55, [55, 59, 62])]
bar = 4 * BEAT
bars = int(seconds / bar) + 1
for b in range(bars):
    t0 = b * bar
    root, tones = CHORDS[b % 4]
    section = b // 8  # 8-bar sections: intro (light), then full
    full = section >= 1 and (seconds - t0) > 4 * bar
    # drums
    for beat in range(4):
        tb = t0 + beat * BEAT
        if full or beat in (0, 2):
            add(L, tb, kick(), 0.9 if beat in (0, 2) else 0.0) if beat in (0, 2) else None
            add(R, tb, kick(), 0.9) if beat in (0, 2) else None
        if full and beat in (1, 3):
            s = snare()
            add(L, tb, s, 0.32)
            add(R, tb, s, 0.32)
        for half in range(2):
            h = hat()
            g = 0.10 if half else 0.14
            add(L, tb + half * BEAT / 2, h, g * (1.0 if full else 0.6))
            add(R, tb + half * BEAT / 2, h, g * 0.8 * (1.0 if full else 0.6))
    # bass: root on the beat, octave pop on the off-beat
    for beat in range(4):
        tb = t0 + beat * BEAT
        f = note(root - 12)
        add(L, tb, bass(f, BEAT * 0.9), 0.34)
        add(R, tb, bass(f, BEAT * 0.9), 0.34)
        if full:
            add(L, tb + BEAT / 2, bass(f * 2, BEAT * 0.4), 0.12)
            add(R, tb + BEAT / 2, bass(f * 2, BEAT * 0.4), 0.12)
    # pad
    p = pad([note(m) for m in tones], bar)
    add(L, t0, p, 0.16)
    add(R, t0, p, 0.16)
    # arpeggio (eighths), panned
    pattern = [0, 1, 2, 1, 0, 2, 1, 2] if b % 2 == 0 else [0, 2, 1, 2, 0, 1, 2, 1]
    for k, idx in enumerate(pattern):
        f = note(tones[idx] + 12)
        pl = pluck(f)
        g = 0.20 if full else 0.15
        pan = 0.35 if k % 2 else -0.35
        add(L, t0 + k * BEAT / 2, pl, g * (1 - pan))
        add(R, t0 + k * BEAT / 2, pl, g * (1 + pan))

# Fade in/out, soft limit, normalize to -3 dBFS.
fade_in, fade_out = int(1.0 * SR), int(3.0 * SR)
for buf in (L, R):
    buf[:fade_in] *= np.linspace(0, 1, fade_in)
    buf[-fade_out:] *= np.linspace(1, 0, fade_out)
mix = np.stack([L, R], axis=1)
mix = np.tanh(mix * 0.9)
mix = mix / np.max(np.abs(mix)) * 0.707
pcm = (mix * 32767).astype(np.int16)
with wave.open(out_path, 'wb') as w:
    w.setnchannels(2)
    w.setsampwidth(2)
    w.setframerate(SR)
    w.writeframes(pcm.tobytes())
print(f'{out_path}: {seconds:.1f}s, {BPM} BPM')
