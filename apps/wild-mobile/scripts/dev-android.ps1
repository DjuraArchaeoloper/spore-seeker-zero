# Debug build + Metro with fast refresh, against a WILD server on this machine (adb reverse tcp:3100).
# Usage: powershell -ExecutionPolicy Bypass -File scripts/dev-android.ps1 [-Device emulator-5554] [-ApiUrl http://localhost:3100]
param([string]$Device = '', [string]$ApiUrl = 'http://localhost:3100')
Set-Location (Split-Path $PSScriptRoot -Parent)
$env:EXPO_PUBLIC_WILD_ENV = 'devnet'
$env:EXPO_PUBLIC_WILD_SOLANA_CLUSTER = 'devnet'
$env:EXPO_PUBLIC_WILD_API_URL = $ApiUrl
if ($Device) { adb -s $Device reverse tcp:3100 tcp:3100 } else { adb reverse tcp:3100 tcp:3100 }
$run = @('expo', 'run:android', '--port', '8081')
if ($Device) { $run += @('--device', $Device) }
& npx @run
