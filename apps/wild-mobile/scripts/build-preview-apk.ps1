# Builds the devnet preview APK locally on Windows (EAS --local needs Linux/macOS).
# Output: apps/wild-mobile/spor-wild-devnet.apk  (package com.spor.wild.dev)
# Usage:  powershell -ExecutionPolicy Bypass -File scripts/build-preview-apk.ps1 [-ApiUrl https://...]
param([string]$ApiUrl = $env:EXPO_PUBLIC_WILD_API_URL, [switch]$Clean)
$ErrorActionPreference = 'Stop'
Set-Location (Split-Path $PSScriptRoot -Parent)

Get-ChildItem env: | Where-Object Name -like 'EXPO_PUBLIC_WILD_*' | ForEach-Object { Remove-Item "env:$($_.Name)" }
$env:EXPO_PUBLIC_WILD_ENV = 'devnet'
$env:EXPO_PUBLIC_WILD_SOLANA_CLUSTER = 'devnet'
if ($ApiUrl) { $env:EXPO_PUBLIC_WILD_API_URL = $ApiUrl }
$env:NODE_ENV = 'production'

# Native config (app.json, plugins, package name) only changes on -Clean; JS-only changes reuse the native build cache.
if ($Clean -or -not (Test-Path android)) {
  npx expo prebuild --platform android --clean --no-install
  if ($LASTEXITCODE) { throw 'prebuild failed' }
}
Push-Location android
try {
  .\gradlew.bat assembleRelease --no-daemon '-PreactNativeArchitectures=arm64-v8a,x86_64'
  if ($LASTEXITCODE) { throw 'gradle failed' }
} finally { Pop-Location }
Copy-Item android/app/build/outputs/apk/release/app-release.apk ./spor-wild-devnet.apk -Force
Get-Item ./spor-wild-devnet.apk | Select-Object FullName, Length, LastWriteTime
