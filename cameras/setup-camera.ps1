# Puts the camera app on the ONE tablet plugged in over USB. install.sh on the
# server prints the last three values.
#   .\cameras\setup-camera.ps1 -Name kitchen -Server https://... -Key ... -Fingerprint ... [-Cameras both|front|back]
param(
    [Parameter(Mandatory)][ValidatePattern('^[\w-]{1,40}$')][string]$Name,
    [ValidateSet('both', 'front', 'back')][string]$Cameras = 'both',
    [Parameter(Mandatory)][ValidatePattern('^https://[\w.:-]+$')][string]$Server,
    [Parameter(Mandatory)][ValidatePattern('^[\w-]+$')][string]$Key,
    [Parameter(Mandatory)][ValidatePattern('^[0-9A-Fa-f:]{64,95}$')][string]$Fingerprint,
    [string]$Apk = "$PSScriptRoot\android\app\build\outputs\apk\debug\app-debug.apk"
)
$ErrorActionPreference = 'Stop'
$app = 'com.hometablets.cameras'
function Invoke-Adb { & adb @args; if ($LASTEXITCODE) { throw "adb $($args[0]) failed" } }

$tablets = @(& adb devices | Select-String "\tdevice$")
if ($tablets.Count -ne 1) { throw "Plug in exactly one tablet (found $($tablets.Count))." }

Invoke-Adb install -r $Apk
Invoke-Adb shell pm grant $app android.permission.CAMERA
Invoke-Adb shell appops set $app SYSTEM_ALERT_WINDOW allow
Invoke-Adb shell dumpsys deviceidle whitelist "+$app"
Invoke-Adb shell am start -n "$app/.SetupActivity" --es name $Name --es server $Server --es key $Key --es fingerprint $Fingerprint --es which $Cameras
Write-Host "On the tablet, tap Turn the camera on. Video goes to $Server"
