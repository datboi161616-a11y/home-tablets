# Puts the camera app on the ONE tablet plugged in over USB. Start the server first.
#   .\cameras\setup-camera.ps1 -Name kitchen [-Cameras both|front|back]
param(
    [Parameter(Mandatory)][ValidatePattern('^[\w-]{1,40}$')][string]$Name,
    [ValidateSet('both', 'front', 'back')][string]$Cameras = 'both',
    [string]$Folder = 'D:\SecurityCameras',
    [int]$Port = 8090,
    [string]$Apk = "$PSScriptRoot\android\app\build\outputs\apk\debug\app-debug.apk"
)
$ErrorActionPreference = 'Stop'
$app = 'com.hometablets.cameras'
function Invoke-Adb { & adb @args; if ($LASTEXITCODE) { throw "adb $($args[0]) failed" } }

$tablets = @(& adb devices | Select-String "\tdevice$")
if ($tablets.Count -ne 1) { throw "Plug in exactly one tablet (found $($tablets.Count))." }
$key = (Get-Content "$Folder\config.json" -Raw | ConvertFrom-Json).uploadKey
$ip = (Get-NetIPConfiguration | Where-Object { $_.IPv4DefaultGateway } | Select-Object -First 1).IPv4Address.IPAddress

Invoke-Adb install -r $Apk
Invoke-Adb shell pm grant $app android.permission.CAMERA
Invoke-Adb shell appops set $app SYSTEM_ALERT_WINDOW allow
Invoke-Adb shell dumpsys deviceidle whitelist "+$app"
Invoke-Adb shell am start -n "$app/.SetupActivity" --es name $Name --es server "http://${ip}:$Port" --es key $key --es which $Cameras
Write-Host "On the tablet, tap Start recording. Video goes to http://${ip}:$Port"
