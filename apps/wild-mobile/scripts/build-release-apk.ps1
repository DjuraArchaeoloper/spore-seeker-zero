# Builds the signed release APK locally on Windows: package com.spor.wild ("SPOR WILD"), Solana devnet, production API.
# Output: apps/wild-mobile/spor-wild-release.apk (+ .sha256)
# Usage:  powershell -ExecutionPolicy Bypass -File scripts/build-release-apk.ps1 [-Keystore <path to keystore.properties>]
#
# The release keystore lives OUTSIDE the repo (default C:\Users\<you>\.spor-wild\release\). keystore.properties holds
# storeFile, storePassword, keyAlias, keyPassword. Never commit either file. Losing the keystore means the dApp Store
# listing can never be updated with the same signature: back it up (see docs/DAPP_STORE.md).
#
# Prebuild always runs clean (the package name differs from the dev build), so run the preview script with -Clean
# afterwards to get the dev build's native project back.
param(
  [string]$ApiUrl = 'https://spor-wild.vercel.app',
  [string]$Keystore = (Join-Path $env:USERPROFILE '.spor-wild\release\keystore.properties')
)
$ErrorActionPreference = 'Stop'
Set-Location (Split-Path $PSScriptRoot -Parent)

if (-not (Test-Path $Keystore)) { throw "Release keystore properties not found at $Keystore" }
$props = @{}
Get-Content $Keystore | Where-Object { $_ -match '^\s*([^#=]+)=(.*)$' } | ForEach-Object { $props[$Matches[1].Trim()] = $Matches[2].Trim() }
foreach ($key in 'storeFile', 'storePassword', 'keyAlias', 'keyPassword') { if (-not $props[$key]) { throw "keystore.properties is missing $key" } }

Get-ChildItem env: | Where-Object Name -like 'EXPO_PUBLIC_WILD_*' | ForEach-Object { Remove-Item "env:$($_.Name)" }
$env:EXPO_PUBLIC_WILD_ENV = 'release'
$env:EXPO_PUBLIC_WILD_SOLANA_CLUSTER = 'devnet'
$env:EXPO_PUBLIC_WILD_API_URL = $ApiUrl
$env:NODE_ENV = 'production'

npx expo prebuild --platform android --clean --no-install
if ($LASTEXITCODE) { throw 'prebuild failed' }
Push-Location android
try {
  # arm64-v8a for phones (Seeker), x86_64 for emulators. Signing is injected, so nothing secret lands in android/.
  .\gradlew.bat assembleRelease --no-daemon '-PreactNativeArchitectures=arm64-v8a,x86_64' `
    "-Pandroid.injected.signing.store.file=$($props.storeFile)" "-Pandroid.injected.signing.store.password=$($props.storePassword)" `
    "-Pandroid.injected.signing.key.alias=$($props.keyAlias)" "-Pandroid.injected.signing.key.password=$($props.keyPassword)"
  if ($LASTEXITCODE) { throw 'gradle failed' }
} finally { Pop-Location }
Copy-Item android/app/build/outputs/apk/release/app-release.apk ./spor-wild-release.apk -Force
$hash = (Get-FileHash ./spor-wild-release.apk -Algorithm SHA256).Hash.ToLower()
"$hash  spor-wild-release.apk" | Set-Content -Encoding ascii ./spor-wild-release.apk.sha256
Get-Item ./spor-wild-release.apk | Select-Object FullName, Length, LastWriteTime
"SHA-256 $hash"
