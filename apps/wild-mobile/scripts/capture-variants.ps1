# Plays the real first minute on a device and captures the six design-variant screens.
# Usage: powershell -File scripts/capture-variants.ps1 [-Device emulator-5554] [-Suffix emulator]
# Coordinates assume a 1080x2400 screen (Pixel 8 emulator, Seeker). The app must point at a reachable WILD server.
param([string]$Device = '', [string]$Suffix = '')
$ErrorActionPreference = 'Stop'
$adb = if ($Device) { @('-s', $Device) } else { @() }
$shot = Join-Path $PSScriptRoot 'shot.ps1'
function Open($uri) { adb @adb shell am force-stop com.spor.wild.dev; adb @adb shell am start -a android.intent.action.VIEW -d $uri com.spor.wild.dev | Out-Null }
function Snap($name) { powershell -File $shot -Name $name -Device $Device -Suffix $Suffix | Out-Null; Write-Host "captured $name" }
function Tap($x, $y) { adb @adb shell input tap $x $y }
function Hold { adb @adb shell input swipe 540 2032 540 2032 2300 }

adb @adb reverse tcp:3100 tcp:3100 | Out-Null
adb @adb shell pm clear com.spor.wild.dev | Out-Null
adb @adb shell cmd statusbar collapse

# Variant A: first launch, first catch, album.
Open 'spor-wild://welcome?look=A'; Start-Sleep 16; Snap 'A/welcome'
Tap 540 2100; Start-Sleep 7; Hold; Start-Sleep 9; Snap 'A/reveal'
for ($i = 0; $i -lt 2; $i++) { Tap 540 2200; Start-Sleep 7; Hold; Start-Sleep 9 }
Open 'spor-wild://collect?look=A'; Start-Sleep 14; Snap 'A/collection'

# Variant B: same explorer, next catch.
Open 'spor-wild://welcome?look=B'; Start-Sleep 15; Snap 'B/welcome'
Tap 540 2100; Start-Sleep 7; Hold; Start-Sleep 9; Snap 'B/reveal'
Open 'spor-wild://collect?look=B'; Start-Sleep 14; Snap 'B/collection'
