# Sound effects

All sounds in this folder are original, synthesized by `scripts/make-sfx.py` (sine partials, envelopes and filtered noise). No samples, recordings or third-party sound libraries are used. They are released under **CC0 1.0** (public domain dedication) by the SPØR WILD project.

| File | Plays on |
| --- | --- |
| `tap.wav` | Primary button and tab taps |
| `hold.wav` | Hold-to-catch starts |
| `catch.wav` | A catch is confirmed by the server |
| `reveal.wav` | The sticker lands on the reveal |
| `world-first.wav` | A world-first reveal |
| `scan-lock.wav` | The scanner reads a QR code |

Playback only, through `expo-audio`; no recording, no microphone permission. A mute toggle lives in Me.
