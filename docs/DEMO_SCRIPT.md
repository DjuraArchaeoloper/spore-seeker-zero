# SPØR WILD: demo video (3:00 max)

One take per shot, recorded on the Seeker. Times are cumulative. Voice-over lines are suggestions; keep them short and let the game make noise.

## Recording settings

- **Seeker screen:** `adb shell screenrecord --bit-rate 20000000 --size 1200x2670 /sdcard/shot01.mp4`, max 180 s per file. Or use the Seeker's own screen recorder with sound on, since the effects are part of the feel. Pull files with `adb pull /sdcard/shot01.mp4`.
- **Before you record:** do-not-disturb on, battery above 50 %, brightness 80 %, sound effects on (Me → Sound effects), and the Seeker wallet unlocked on a devnet-ready account. Start from a **fresh install** for shot 1 (Settings → Apps → SPØR WILD → Storage → Clear), and check that the seal fee payer is funded.
- **Second phone or emulator** for shots 4 and 8: Pixel emulator at 1080×2400, recorded with `adb -s emulator-5554 shell screenrecord`.
- **Edit:** 1080×1920 vertical (or 1920×1080 with the phone centred over a blurred Storm Belt plate). Hard cuts. Caption each feature in one line, bottom third, Baloo or a similar rounded bold. Music low under the SFX.
- **Hands B-roll:** iPhone or camera at 4K30, phone held over a dark desk with a lamp from top-left (it matches the in-game light direction).

## Shot list

| # | Time | Shot | On screen | Voice-over / caption |
| --- | --- | --- | --- | --- |
| 1 | 0:00–0:20 | **Live creature and first catch** | Fresh install, Welcome with creatures swimming over the lit Reef. Tap *Catch your first creature*, hold the ring (ticks at each quarter), release on the catch. | "Every Solana token is a creature. This one is real, live, right now." |
| 2 | 0:20–0:35 | **Reveal** | Anticipation glow → flash → sticker slaps into the card → stats tick in → *Catch another*. Pause on the CoinGecko fact line. | "Its rarity, mood and the fact on the card all come from CoinGecko's live on-chain data." |
| 3 | 0:35–0:55 | **Storm Belt: real movers** | Tap the Storm tile. Purple storm, lightning flicker, the tray of today's biggest movers. Open one; the reveal says "Price in this monitored pool moved +X% over 24 hours". | "Storm Belt is today's biggest movers. The market changes, so the wild does too." |
| 4 | 0:55–1:10 | **Scan a Solana Pay QR** | Scan button → point at a printed Solana Pay code (`docs/demo-qr/1-usdc-solana-pay.png`) → lock-on sound → water transition → encounter. Then the web-link code: refused in plain words. | "Any token QR becomes an encounter. WILD never opens links or signs anything from a scan." |
| 5 | 1:10–1:25 | **Show to a friend** | Species page → *Show to a friend* → QR with countdown. Second phone scans it → "FROM A FRIEND" encounter → hold → catch. | "Show a creature to a friend. They still have to catch it." |
| 6 | 1:25–1:45 | **Save to wallet** | Me → *Save to wallet* → Seeker wallet sign sheet (SIWS) → "Saved!". | "Save your album with one signature. No transaction, no fee." |
| 7 | 1:45–2:00 | **Reinstall → restore** | Cut: uninstall, reinstall (speed ramp), Welcome → *Restore with your wallet* → sign → album is back. | "New phone? Sign in and it's all back." |
| 8 | 2:00–2:20 | **Seeker perks** | Me shows the *Verified Seeker* stamp (SGT). Back on Catch, the SPØR organism companion swims beside you. | "Seeker owners get a verified stamp, and their SPØR organism swims with them." |
| 9 | 2:20–2:40 | **Devnet world-first seal** | Catch an uncaught species: WORLD FIRST stamp slams down, foil, confetti. *Seal on Solana* → wallet sign sheet → *Sealed on Solana* → tap → Solana Explorer (devnet) showing the `SPOR-WILD:first:` memo. | "Find a species first and seal it on Solana. The game pays the fee." |
| 10 | 2:40–3:00 | **Album growing + come back tomorrow** | Album scroll: stickers, silhouettes of what's still out there, fresh-catch drop-in. End on the species page "Since you caught it" change. Title card: "Come back tomorrow. The market moved." | "Come back tomorrow. The market moved." |

## B-roll (cutaways, 1–2 s each)

- Thumb pressing and holding the ring, shot over the shoulder.
- Two phones facing each other for Show to a friend.
- A Solana Pay QR printed on a coffee-shop counter card being scanned.
- Slow pan across the Seeker on the desk with Storm Belt lightning on screen.
- Close-up of the sticker foil shimmering on a world first, from screen recording at 2× zoom.

## Checklist before you hit record

- [ ] Seal fee payer funded (devnet), so shot 9 can complete.
- [ ] A species is still uncaught for shot 9 (Storm Belt usually has several).
- [ ] The second device has WILD installed and is on the same server.
- [ ] The SPØR organism wallet is the one you save with in shot 6 (companion in shot 8).
- [ ] Notifications are off on both devices.
