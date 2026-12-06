"""Synthesizes SPØR WILD's sound effects (original, generated here, released CC0; see assets/sfx/LICENSES.md).

Short, soft and bright, to sit under the haptics rather than over them. 44.1 kHz mono 16-bit WAV.
Run from apps/wild-mobile:  python scripts/make-sfx.py
"""
import wave
from pathlib import Path

import numpy as np

RATE = 44100
OUT = Path("assets/sfx")


def env(n, attack=0.004, decay=6.0):
    t = np.arange(n) / RATE
    a = np.clip(t / attack, 0, 1)
    return a * np.exp(-t * decay)


def tone(freq, seconds, decay=6.0, partials=((1, 1.0), (2, 0.25), (3, 0.08)), attack=0.004):
    n = int(seconds * RATE)
    t = np.arange(n) / RATE
    wave_ = sum(amp * np.sin(2 * np.pi * freq * mult * t) for mult, amp in partials)
    return wave_ * env(n, attack, decay)


def place(buffer, sound, at):
    start = int(at * RATE)
    end = min(len(buffer), start + len(sound))
    buffer[start:end] += sound[: end - start]


def write(name, data, gain=0.5):
    data = data / max(1e-6, np.max(np.abs(data))) * gain
    pcm = (np.clip(data, -1, 1) * 32767).astype(np.int16)
    with wave.open(str(OUT / f"{name}.wav"), "wb") as f:
        f.setnchannels(1)
        f.setsampwidth(2)
        f.setframerate(RATE)
        f.writeframes(pcm.tobytes())


rng = np.random.default_rng(3)
OUT.mkdir(parents=True, exist_ok=True)

# UI tap: a tiny wooden click.
write("tap", tone(1450, 0.05, decay=90, partials=((1, 1.0), (2.7, 0.3))), gain=0.35)

# Hold start: a soft rising swell (the ring starts charging).
n = int(0.5 * RATE)
t = np.arange(n) / RATE
sweep = np.sin(2 * np.pi * (260 * t + 380 * t * t))
write("hold", sweep * np.clip(t / 0.08, 0, 1) * np.exp(-t * 3.2) * (0.7 + 0.3 * np.sin(2 * np.pi * 14 * t)), gain=0.32)

# Catch: a bubbly pop with a two-note chime.
buf = np.zeros(int(0.55 * RATE))
noise = rng.normal(0, 1, int(0.05 * RATE)) * env(int(0.05 * RATE), 0.001, 60)
place(buf, noise * 0.5, 0)
place(buf, tone(880, 0.5, decay=7), 0.01)
place(buf, tone(1318.5, 0.45, decay=7.5), 0.08)
write("catch", buf, gain=0.5)

# Reveal: a sparkling upward arpeggio (C6 E6 G6 C7).
buf = np.zeros(int(0.9 * RATE))
for i, f in enumerate([1046.5, 1318.5, 1568.0, 2093.0]):
    place(buf, tone(f, 0.5, decay=8, partials=((1, 1.0), (2, 0.18))), i * 0.07)
write("reveal", buf, gain=0.45)

# World first: a brighter fanfare with a shimmer tail.
buf = np.zeros(int(1.6 * RATE))
for i, f in enumerate([784.0, 1046.5, 1318.5, 1568.0, 2093.0]):
    place(buf, tone(f, 0.7, decay=4.5), i * 0.09)
for i, f in enumerate([1046.5, 1318.5, 1568.0]):
    place(buf, tone(f, 1.0, decay=2.6, partials=((1, 1.0), (2, 0.3))), 0.5)
shimmer = rng.normal(0, 1, int(1.0 * RATE)) * env(int(1.0 * RATE), 0.2, 3.0)
shimmer = np.convolve(shimmer, np.ones(3) / 3, mode="same") - np.convolve(shimmer, np.ones(40) / 40, mode="same")
place(buf, shimmer * 0.12, 0.45)
write("world-first", buf, gain=0.55)

# Scan lock-on: two quick rising beeps.
buf = np.zeros(int(0.26 * RATE))
place(buf, tone(1174.7, 0.09, decay=30, partials=((1, 1.0),)), 0)
place(buf, tone(1568.0, 0.12, decay=24, partials=((1, 1.0),)), 0.1)
write("scan-lock", buf, gain=0.4)

total = sum(p.stat().st_size for p in OUT.glob("*.wav"))
print(f"{len(list(OUT.glob('*.wav')))} sounds, {total / 1e3:.0f} kB")
