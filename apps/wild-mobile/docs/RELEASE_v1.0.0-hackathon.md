# SPØR WILD v1.0.0-hackathon

Every Solana token is a creature. Catch them on your Seeker.

**Install:** download `spor-wild-release.apk`, check it against `spor-wild-release.apk.sha256`, then run `adb install -r spor-wild-release.apk`. It installs as **SPØR WILD** (`com.spor.wild`) on Android, next to any SPØR app. The game plays on Solana **devnet**; nothing costs money.

| | |
| --- | --- |
| Package | `com.spor.wild`, version 1.0.0 (versionCode 1) |
| ABIs | arm64-v8a (Seeker, phones), x86_64 (emulators) |
| Size | 64076442 bytes (61.1 MiB) |
| SHA-256 | `0c75aaa6bc976dacef72b2626faa17b14c089608bc166b731a11654a2b80b1e1` |
| Signing cert SHA-256 | `28:95:92:E1:A2:29:41:1A:98:BE:01:20:38:28:DA:E3:3D:EB:E7:2A:AD:78:F6:7D:6B:00:5B:26:AD:63:2D:24` |
| Server | https://spor-wild.vercel.app (production) |
| Source | branch `feat/wild-mobile`, commit `178b87d` |

## What's in it

- Four live habitats built from CoinGecko on-chain data (new pools, long-running pools, today's movers, rarely traded), drawn as lit painterly scenes at 120 FPS on the Seeker.
- Hold-to-catch encounters, a sticker reveal with world-first stamp, foil and confetti, and an album that grows.
- Scan to Discover: any Solana token QR (address or Solana Pay `spl-token`) becomes an encounter. WILD never opens links or signs anything from a scan.
- Show to a friend: a 10-minute signed creature code another phone scans to get its own encounter.
- Save your collection with Sign In With Solana (a message, no fee). Restore on any phone.
- Seeker perks: Verified Seeker (SGT) and your SPØR organism as a companion.
- World-first seal: a devnet Memo transaction your wallet signs, with an Explorer link.
- Sound effects (CC0) with a mute toggle. Permissions: camera and network only.

Testing steps for judges are in the repository README under "Install and test".

*SPØR WILD is a game. Catching a creature never buys, sells or holds a token. Market data: Data provided by CoinGecko.*
