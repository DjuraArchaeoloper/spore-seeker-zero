# Fresh install, then the first minute on a device, timed from launch to the reveal, with screenshots.
# uiautomator cannot read screens that animate continuously (encounter, reveal), so those states are detected from
# screen pixels: the encounter's HOLD button colour, and the white tab bar that first appears on the reveal.
# Usage: powershell -ExecutionPolicy Bypass -File scripts/first-minute.ps1 -Device SERIAL [-Apk spor-wild-devnet.apk] [-Suffix seeker]
param([Parameter(Mandatory)][string]$Device, [string]$Apk = 'spor-wild-devnet.apk', [string]$Suffix = 'seeker', [switch]$NoInstall)
$ErrorActionPreference = 'Continue'
Add-Type -AssemblyName System.Drawing
Set-Location (Split-Path $PSScriptRoot -Parent)
$package = 'com.spor.wild.dev'
$shots = 'docs/screens'
$tmp = Join-Path $env:TEMP 'wild-frame.png'
New-Item -ItemType Directory -Force $shots | Out-Null

function Shot([string]$name) { cmd /c "adb -s $Device exec-out screencap -p > `"$shots/$name-$Suffix.png`"" }
function Frame { cmd /c "adb -s $Device exec-out screencap -p > `"$tmp`""; [System.Drawing.Bitmap]::FromFile($tmp) }
function Near($c, [int]$r, [int]$g, [int]$b) { [math]::Abs($c.R - $r) + [math]::Abs($c.G - $g) + [math]::Abs($c.B - $b) -lt 40 }
function WaitPixel([string]$what, [double]$fx, [double]$fy, [int[]]$rgb, [int]$seconds) {
  $deadline = (Get-Date).AddSeconds($seconds)
  while ((Get-Date) -lt $deadline) {
    $bmp = Frame
    try { $hit = Near ($bmp.GetPixel([int]($bmp.Width * $fx), [int]($bmp.Height * $fy))) $rgb[0] $rgb[1] $rgb[2] } finally { $bmp.Dispose() }
    if ($hit) { return }
    Start-Sleep -Milliseconds 150
  }
  throw "Timed out waiting for $what"
}
function WaitLabel([string]$label, [int]$seconds) {
  $deadline = (Get-Date).AddSeconds($seconds)
  while ((Get-Date) -lt $deadline) {
    & adb -s $Device shell uiautomator dump /sdcard/wild-ui.xml 2>$null | Out-Null
    $xml = [xml](& adb -s $Device shell cat /sdcard/wild-ui.xml)
    $node = $xml.SelectNodes('//node') | Where-Object { $_.'content-desc' -like "*$label*" -or $_.text -like "*$label*" } | Select-Object -First 1
    if ($node) { $null = $node.bounds -match '\[(\d+),(\d+)\]\[(\d+),(\d+)\]'; return @([int](([int]$Matches[1] + [int]$Matches[3]) / 2), [int](([int]$Matches[2] + [int]$Matches[4]) / 2)) }
    Start-Sleep -Milliseconds 250
  }
  throw "Timed out waiting for '$label'"
}

$size = (& adb -s $Device shell wm size) -replace '.*: ', '' -split 'x'
$W = [int]$size[0]; $H = [int]$size[1]
if (-not $NoInstall) {
  & adb -s $Device uninstall $package 2>$null | Out-Null
  & adb -s $Device install -r $Apk | Out-Null
}
$start = Get-Date
& adb -s $Device shell am start -n "$package/.MainActivity" | Out-Null
$button = WaitLabel 'Catch your first creature' 45
$welcome = (Get-Date) - $start
Start-Sleep -Milliseconds 900
Shot 'welcome'
& adb -s $Device shell input tap $button[0] $button[1]
# The HOLD button (#FF5A36) is drawn at full strength once the server's grant has arrived.
WaitPixel 'the encounter grant' 0.5 0.8 @(255, 90, 54) 30
$ready = (Get-Date) - $start
Start-Sleep -Milliseconds 1300
Shot 'encounter-hint'
& adb -s $Device shell input swipe ([int]($W / 2)) ([int]($H * 0.8)) ([int]($W / 2)) ([int]($H * 0.8)) 1700
# The reveal is the first screen with the white tab bar along the bottom.
WaitPixel 'the reveal' 0.08 0.975 @(255, 255, 255) 30
$reveal = (Get-Date) - $start
Start-Sleep -Milliseconds 1600
Shot 'reveal'
'{0:N1} s to Welcome ready, {1:N1} s to the encounter ready, {2:N1} s to the reveal (launch to sticker)' -f $welcome.TotalSeconds, $ready.TotalSeconds, $reveal.TotalSeconds
