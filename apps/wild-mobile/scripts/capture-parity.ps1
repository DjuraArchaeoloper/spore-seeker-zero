# Web-vs-Seeker creature parity: for each species, renders the web dev page /parity in headless Edge and the app's
# spor-wild://parity screen on the device at the same pixel size, crops, writes side-by-side PNGs and a diff score.
# Needs: the WILD dev server on http://localhost:3100 and the app installed on the device.
# Usage: powershell -File scripts/capture-parity.ps1 -Device <serial> [-Size 300]
param([Parameter(Mandatory)][string]$Device, [int]$Size = 300)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
$root = Split-Path $PSScriptRoot -Parent
$out = Join-Path $root 'docs/parity'
New-Item -ItemType Directory -Force $out | Out-Null
$edge = 'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe'
$species = [ordered]@{
  'STONK' = '6GmAFSYs4gk3FDao5FzzySQpPZaWsa4rUJHacpMpUNgx'   # bell (Lanternveil)
  'SOL'   = 'So11111111111111111111111111111111111111112'    # angler (Grin)
  'PYUSD' = '2b1kV6DkPAnxd5ixfnxCpjxmKwqjjaYmCZfHsFu24GXo'   # walker (Kestrel)
  'WETH'  = '7vfCXTUXx5WJV5JADk17DUJ4ksgau7utNKj4b963voxs'   # chain (Glassback)
  'Pearl' = 'ARv3GX3PkKMkQXSxvTSwKnRMwrVNvQtm5YfTrkkppump'   # shell (Aureole)
  'ZEC'   = 'A7bdiYdS5GjqGFtxf17ppRHtDKPkkRqbKtR27dxvQXaS'   # bloom (Orison)
}
$density = [double]((adb -s $Device shell wm density | Select-String '(\d+)$' | Select-Object -Last 1).Matches[0].Groups[1].Value)
$scale = $density / 160
$px = [int][Math]::Round($Size * $scale)
$screen = (adb -s $Device shell wm size | Select-String '(\d+)x(\d+)' | Select-Object -Last 1).Matches[0]
$sw = [int]$screen.Groups[1].Value; $sh = [int]$screen.Groups[2].Value
"device density $density (x$scale), plate $Size dp = $px px, screen ${sw}x$sh"
$report = @()
foreach ($symbol in $species.Keys) {
  $mint = $species[$symbol]
  # Web: headless Edge at exactly px x px, device scale 1.
  $web = Join-Path $out "$symbol-web.png"
  if (Test-Path $web) { Remove-Item $web }
  Start-Process -FilePath $edge -Wait -WindowStyle Hidden -RedirectStandardError (Join-Path $env:TEMP 'edge-parity.log') -ArgumentList @(
    '--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1', "--window-size=$px,$px",
    '--virtual-time-budget=15000', "--screenshot=$web", "`"http://localhost:3100/parity?mint=$mint&size=$Size&px=$px`"")
  if (-not (Test-Path $web)) { throw "Edge did not write $web" }
  # Seeker: cold-open the parity screen, wait for the art, capture, crop the centred plate.
  adb -s $Device shell am force-stop com.spor.wild.dev
  adb -s $Device shell am start -a android.intent.action.VIEW -d "'spor-wild://parity?mint=$mint&size=$Size'" com.spor.wild.dev | Out-Null
  Start-Sleep -Seconds 9
  $full = Join-Path $env:TEMP "parity-$symbol-full.png"
  cmd /c "adb -s $Device exec-out screencap -p > `"$full`""
  $image = [System.Drawing.Bitmap]::FromFile($full)
  $x = [int][Math]::Round(($image.Width - $px) / 2); $y = [int][Math]::Round(($image.Height - $px) / 2)
  $crop = $image.Clone([System.Drawing.Rectangle]::new($x, $y, $px, $px), $image.PixelFormat)
  $image.Dispose()
  $seeker = Join-Path $out "$symbol-seeker.png"
  $crop.Save($seeker, [System.Drawing.Imaging.ImageFormat]::Png)
  # Side by side and a mean absolute RGB difference over the plate (0 = identical, 255 = opposite).
  $webImage = [System.Drawing.Bitmap]::FromFile($web)
  $pair = [System.Drawing.Bitmap]::new($px * 2 + 24, $px)
  $g = [System.Drawing.Graphics]::FromImage($pair); $g.Clear([System.Drawing.Color]::White)
  $g.DrawImage($webImage, 0, 0, $px, $px); $g.DrawImage($crop, $px + 24, 0, $px, $px); $g.Dispose()
  $pair.Save((Join-Path $out "$symbol-pair.png"), [System.Drawing.Imaging.ImageFormat]::Png); $pair.Dispose()
  $sum = 0.0; $n = 0; $differs = 0
  for ($py = 0; $py -lt $px; $py += 2) { for ($pxx = 0; $pxx -lt $px; $pxx += 2) {
    $a = $webImage.GetPixel($pxx, $py); $b = $crop.GetPixel($pxx, $py)
    $d = ([Math]::Abs($a.R - $b.R) + [Math]::Abs($a.G - $b.G) + [Math]::Abs($a.B - $b.B)) / 3
    $sum += $d; $n++; if ($d -gt 24) { $differs++ }
  } }
  $webImage.Dispose(); $crop.Dispose()
  $row = [pscustomobject]@{ species = $symbol; mint = $mint; meanAbsDiff = [Math]::Round($sum / $n, 2); pixelsOver24 = ('{0:p2}' -f ($differs / $n)) }
  $report += $row; $row
}
$report | ConvertTo-Json | Set-Content -Encoding ascii (Join-Path $out 'diff.json')
