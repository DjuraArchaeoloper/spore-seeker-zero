# SPØR WILD v1.0.1-longtail-hackathon

Every Solana token is a creature. Catch them on your Seeker.

**Install:** download `spor-wild-release.apk`, check it against `spor-wild-release.apk.sha256`, then run `adb install -r spor-wild-release.apk`. It installs as **SPØR WILD** (`com.spor.wild`) next to any SPØR app and updates v1.0.0 in place (same signing key). The game plays on Solana **devnet**; nothing costs money.

| | |
| --- | --- |
| Package | `com.spor.wild`, version 1.0.1 (versionCode 2) |
| ABIs | arm64-v8a (Seeker, phones), x86_64 (emulators) |
| Size | 64,089,338 bytes (61.1 MiB) |
| SHA-256 | `0c7eadc0039fea04453964cfc2b0f77620fc6dc0474c1cbece8a9532d5f691b9` |
| Signing cert SHA-256 | `28:95:92:E1:A2:29:41:1A:98:BE:01:20:38:28:DA:E3:3D:EB:E7:2A:AD:78:F6:7D:6B:00:5B:26:AD:63:2D:24` (same as v1.0.0) |
| Server | https://spor-wild.vercel.app (production) |
| Source | branch `feat/wild-mobile`, commit `c861c66` |

## What changed since v1.0.0

- **Living creatures.** Native creatures now react to their pool, using the same rules as the WILD web: they swim faster when the pool's latest 24 h swap count is high and sway wider when its 24 h price move is large. On a species page the creature glows brighter or dimmer as pool volume rises or falls against an earlier reading (an archived survey, or the hourly bars of the day before), and its hue shifts with the price move. The page names the change ("More restless", "Brighter glow"…) and shows both reading times. Identity never changes: shape and colours come from the mint. With no fresh reading a creature moves at its natural pace.
- **Seal with any wallet app.** Sealing a world first no longer fails when you signed in with one wallet app (for example the Seeker Wallet) and seal with another that holds the same account (for example Solflare).
- **Wallets that add a priority fee** (Solflare) can seal: the server accepts a capped Compute Budget addition and a fresh devnet blockhash. The memo, signer and fee payer stay locked.
- **Art stays visible behind sheets.** The creature and habitat no longer go blank behind "Save your collection".

## What's in it

- Four live habitats built from CoinGecko on-chain data (new pools, long-running pools, today's movers, rarely traded), drawn as lit scenes at 120 FPS on the Seeker.
- Hold-to-catch encounters, a sticker reveal with world-first stamp, foil and confetti, and an album that grows.
- Scan to Discover: any Solana token QR (address or Solana Pay `spl-token`) becomes an encounter. WILD never opens links or signs anything from a scan.
- Show to a friend: a 10-minute signed creature code another phone scans to get its own encounter.
- Save your collection with Sign In With Solana (a message, no fee). Restore on any phone.
- Seeker perks: Verified Seeker (SGT) and your SPØR organism as a companion.
- World-first seal: a devnet Memo transaction your wallet signs, with an Explorer link. Use Solflare or the MWA Fake Wallet; the Seeker Wallet's scam protection blocks devnet transactions.

Testing steps for judges are in the repository README under "Install and test".

*SPØR WILD is a game. Catching a creature never buys, sells or holds a token. Market data: Data provided by CoinGecko.*
