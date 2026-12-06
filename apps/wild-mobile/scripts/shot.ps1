# Saves a device screenshot: powershell -File scripts/shot.ps1 -Name A/welcome [-Device emulator-5554] [-Suffix emulator]
param([Parameter(Mandatory)][string]$Name, [string]$Device = '', [string]$Suffix = '')
$root = Split-Path $PSScriptRoot -Parent
$file = Join-Path $root ("docs/design/{0}{1}.png" -f $Name, ($(if ($Suffix) { "-$Suffix" } else { '' })))
New-Item -ItemType Directory -Force (Split-Path $file) | Out-Null
$target = if ($Device) { "-s $Device" } else { '' }
cmd /c "adb $target exec-out screencap -p > `"$file`""
Get-Item $file | Select-Object FullName, Length
