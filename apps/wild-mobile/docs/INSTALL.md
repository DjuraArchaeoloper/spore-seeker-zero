# Install SPØR WILD (devnet preview) on a Seeker

The preview APK installs as `com.spor.wild.dev` ("SPØR WILD Dev"). It sits next to the published SPØR app (`com.spor.seekerzero`) and never replaces it. A release build would be `com.spor.wild`.

## Build

From `apps/wild-mobile` on Windows (EAS `--local` needs Linux or macOS):

```powershell
powershell -ExecutionPolicy Bypass -File scripts/build-preview-apk.ps1 -ApiUrl https://spor-wild.vercel.app
```

- Output: `apps/wild-mobile/spor-wild-devnet.apk` (arm64-v8a + x86_64).
- Leave out `-Clean` when only JavaScript changed. That reuses the native build cache.
- `-ApiUrl` is baked in as `EXPO_PUBLIC_WILD_API_URL`. It is public, and it is only the server address. No keys go in the APK.

## Install on the Seeker over USB

1. On the Seeker, open Settings → About → tap Build number 7 times. Then enable Settings → System → Developer options → USB debugging.
2. Connect the cable and accept the RSA prompt on the phone.
3. Run these commands from the repository root:

```powershell
adb devices -l
```

```powershell
adb install -r apps\wild-mobile\spor-wild-devnet.apk
```

```powershell
adb shell pm list packages spor
```

The last command should list both `package:com.spor.seekerzero` (the published app, if installed) and `package:com.spor.wild.dev`.

Launch each app to confirm they coexist:

```powershell
adb shell monkey -p com.spor.wild.dev -c android.intent.category.LAUNCHER 1
```

```powershell
adb shell monkey -p com.spor.seekerzero -c android.intent.category.LAUNCHER 1
```

## Builds that point at a WILD server on this computer

If the APK was built with `-ApiUrl http://localhost:3100`, forward the port before launching. Non-release builds allow cleartext HTTP for this; release builds are HTTPS only.

```powershell
adb reverse tcp:3100 tcp:3100
```

Start the server from the repository root: `npm run dev --workspace @spore/wild -- --port 3100`. It reads `apps/wild/.env.local`.

## Deep links

Variant A ("Sticker Album") is the only look since Run 2. Useful deep links on a dev or preview build:

```powershell
adb shell am start -a android.intent.action.VIEW -d "spor-wild://catch?fps=12" com.spor.wild.dev
```

```powershell
adb shell am start -a android.intent.action.VIEW -d "'spor-wild://parity?genome=53504f52450000005345454b45520000&size=300'" com.spor.wild.dev
```

## Screenshots

```powershell
adb exec-out screencap -p > apps\wild-mobile\docs\design\A\welcome.png
```

## Wallet testing without a Seeker

Install the Mobile Wallet Adapter Fake Wallet on an emulator or an ordinary Android phone:

```powershell
npx solana-mobile@latest device install fakewallet
```

The wallet screen (Compete → Wallet) connects and signs on devnet through Mobile Wallet Adapter.
