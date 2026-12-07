# SPØR WILD: dApp Store readiness

Status as of 2026-12-07. **Nothing has been submitted.** Submitting, registering a publisher and minting the App NFT all cost SOL and are permanent, so they wait for the owner.

Legend: ✅ done · ⏳ owner action · ⚠️ needs attention

## Build and signing

| | Item | Status |
| --- | --- | --- |
| ✅ | **APK, not AAB.** `scripts/build-release-apk.ps1` runs `assembleRelease`. | `apps/wild-mobile/spor-wild-release.apk` |
| ✅ | **Package** `com.spor.wild`, label "SPØR WILD". It never collides with `com.spor.seekerzero*` or the dev build `com.spor.wild.dev`. | Checked with `aapt2 dump badging` |
| ✅ | **Signed with a dedicated release key**, not the debug key. DN `CN=SPOR WILD, O=SPOR, C=RS`, RSA 4096, valid 10,000 days. | SHA-256 `28:95:92:E1:A2:29:41:1A:98:BE:01:20:38:28:DA:E3:3D:EB:E7:2A:AD:78:F6:7D:6B:00:5B:26:AD:63:2D:24` |
| ✅ | **Keystore outside the repo:** `%USERPROFILE%\.spor-wild\release\spor-wild-release.jks`, with its passwords in `keystore.properties` next to it. Never committed (checked by the secrets audit). | |
| ⏳ | **Back up the keystore now.** Copy `spor-wild-release.jks` and `keystore.properties` to two places you control, for example a password manager attachment and an encrypted USB stick. Every update must be signed with this key; lose it and the listing can never be updated. Use a different key if you also ship to Google Play. | |
| ✅ | **Version** `1.0.1` (versionCode 2), set in `app.json`. Bump both for every update. | |
| ✅ | **Size:** arm64-v8a + x86_64 with compressed native libraries (about 64 MB, down from 140 MB). | |
| ✅ | **Permissions:** CAMERA (Scan), INTERNET, ACCESS_NETWORK_STATE, VIBRATE, WAKE_LOCK. RECORD_AUDIO, storage, biometric, SYSTEM_ALERT_WINDOW and MODIFY_AUDIO_SETTINGS are blocked in `app.config.ts`, because SPØR v7 was rejected for excess permissions (PER-001). | |
| ✅ | **No secrets in the APK.** Only `EXPO_PUBLIC_WILD_API_URL` (the public server URL) is baked in. | |
| ✅ | **Asset links:** `https://spor-wild.vercel.app/.well-known/assetlinks.json` lists the release cert fingerprint for `com.spor.wild`. | Served as `application/json` |

## Listing content

| | Item | Status |
| --- | --- | --- |
| ✅ | App icon 512×512: `assets/images/icon.png` (1024, downscale for the portal). Adaptive fg/bg plus monochrome are in the APK. | |
| ⏳ | Banner 1200×600 and a feature graphic. Not made yet. A Storm Belt scene with the SPØR WILD wordmark would work. | |
| ✅ | Screenshots: at least 4, portrait, from the Seeker: `docs/design/after/seeker-*.jpg` (Welcome, all four habitats, encounter, reveal, world-first reveal, album, 1200×2670). | |
| ✅ | Short description: "Every Solana token is a creature. Catch them on your Seeker." | |
| ✅ | Long description: from the root README "SPØR WILD" intro and "How Solana Mobile is used". | |
| ✅ | Privacy policy and terms: `https://spor-wild.vercel.app/policies`. It covers CoinGecko data, guest data and wallet linking. | Check that the page is live before submitting |
| ✅ | Content: no gambling, no purchases, no ads, no financial advice. Every reveal and the share card state that catching never buys a token. | |
| ⏳ | Category (Games), contact email, website, copyright holder: fill in the portal. | |
| ⏳ | Testing instructions for reviewers: paste "Install and test" from the root README. | |

## Publisher (one time, owner only, costs SOL)

| | Item | Status |
| --- | --- | --- |
| ⏳ | Generate the publisher keypair yourself (`solana-keygen new --silent --outfile <safe path>`), back it up, and import it into a wallet you keep long term. | |
| ⏳ | Register at <https://publish.solanamobile.com> with that wallet. Fund it with the amount the portal quotes (about 0.2 SOL), create the listing **and mint the App NFT**. | |
| ⏳ | Create a portal API key (Dashboard → Settings → API keys) and keep it in a secrets manager. | |

## Publish (owner, after the above)

```powershell
npm install -g @solana-mobile/dapp-store-cli@latest
```

```powershell
dapp-store --apk-file apps\wild-mobile\spor-wild-release.apk --keypair <publisher keypair path> --whats-new "Initial release" --idempotency-key wild-1.0.0 --verbose
```

- Before uploading, confirm the signer: `apksigner verify --print-certs spor-wild-release.apk` must print the SHA-256 above, not `CN=Android Debug`.
- Reuse the same `--idempotency-key` on retries. Keep the printed release id in case you need `dapp-store resume --release-id …`.
- Review takes a few business days.

## Known gaps before a public listing

- Ask CoinGecko for written confirmation about derived game mechanics (`apps/wild/docs/COINGECKO_COMPLIANCE.md`, open questions).
- Keep the devnet seal fee payer funded (faucet.solana.com). Without it, sealing shows "resting".
- Make the repository public (owner decision) if the listing links to source.
