# Taps (or long-presses) the on-screen element whose accessibility label or text contains -Label, via uiautomator.
# Usage: powershell -File scripts/tap.ps1 -Label "Catch another" [-Device SERIAL] [-HoldMs 1700] [-List]
param([string]$Label = '', [string]$Device = '', [int]$HoldMs = 0, [switch]$List)
$ErrorActionPreference = 'Stop'
$adb = if ($Device) { @('-s', $Device) } else { @() }
& adb @adb shell uiautomator dump /sdcard/wild-ui.xml | Out-Null
$xml = [xml](& adb @adb shell cat /sdcard/wild-ui.xml)
$nodes = $xml.SelectNodes('//node') | Where-Object { $_.'content-desc' -or $_.text }
if ($List) {
  $nodes | ForEach-Object { '{0} | {1} | {2}' -f $_.'content-desc', $_.text, $_.bounds }
  exit 0
}
$match = $nodes | Where-Object { $_.'content-desc' -like "*$Label*" -or $_.text -like "*$Label*" } | Select-Object -First 1
if (-not $match) { throw "No element labelled '$Label'" }
if ($match.bounds -notmatch '\[(\d+),(\d+)\]\[(\d+),(\d+)\]') { throw "Bad bounds $($match.bounds)" }
$x = [int](([int]$Matches[1] + [int]$Matches[3]) / 2)
$y = [int](([int]$Matches[2] + [int]$Matches[4]) / 2)
if ($HoldMs -gt 0) { & adb @adb shell input swipe $x $y $x $y $HoldMs } else { & adb @adb shell input tap $x $y }
'{0} {1} at {2},{3}' -f $(if ($HoldMs) { "held $HoldMs ms" } else { 'tapped' }), $Label, $x, $y
