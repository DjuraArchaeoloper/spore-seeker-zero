# Emulator only: drives the Mobile Wallet Adapter Fake Wallet through whatever it asks next (app chooser -> "Just once",
# sign-in -> "SIGN IN", authorize/sign messages -> "AUTHORIZE") until focus returns to WILD.
# Usage: powershell -File scripts/fake-wallet-approve.ps1 [-Device emulator-5554] [-Rounds 8]
param([string]$Device = 'emulator-5554', [int]$Rounds = 8)
$ErrorActionPreference = 'Continue'
function Focus { (& adb -s $Device shell dumpsys window | Select-String 'mCurrentFocus') -join '' }
function TapLabel([string[]]$labels) {
  & adb -s $Device shell uiautomator dump /sdcard/fw.xml 2>$null | Out-Null
  $xml = [xml](& adb -s $Device shell cat /sdcard/fw.xml)
  foreach ($label in $labels) {
    $node = $xml.SelectNodes('//node') | Where-Object { $_.text -eq $label } | Select-Object -First 1
    if ($node -and $node.bounds -match '\[(\d+),(\d+)\]\[(\d+),(\d+)\]') {
      & adb -s $Device shell input tap ([int](([int]$Matches[1] + [int]$Matches[3]) / 2)) ([int](([int]$Matches[2] + [int]$Matches[4]) / 2))
      return $label
    }
  }
  return $null
}
for ($i = 0; $i -lt $Rounds; $i++) {
  Start-Sleep -Seconds 3
  $focus = Focus
  if ($focus -match 'com.spor.wild') { 'back in WILD'; break }
  if ($focus -match 'ResolverActivity') { "chooser: $(TapLabel @('Fake Wallet app')) / $(Start-Sleep 1; TapLabel @('Just once'))"; continue }
  if ($focus -match 'fakewallet') { "wallet: $(TapLabel @('SIGN IN', 'AUTHORIZE', 'SIGN', 'APPROVE', 'SIGN TRANSACTION'))"; continue }
  "waiting ($focus)"
}
