$ErrorActionPreference = 'Stop'
$appDir = Split-Path -Parent $PSScriptRoot
$rootDir = Split-Path -Parent $appDir

$exe = Join-Path $rootDir 'node_modules\electron\dist\electron.exe'
if (-not (Test-Path $exe)) {
  $exe = Join-Path $appDir 'node_modules\electron\dist\electron.exe'
}

if (-not (Test-Path $exe)) {
  Write-Host "electron.exe tidak ditemukan. Jalankan: npm install" -ForegroundColor Red
  exit 1
}

$startup = [Environment]::GetFolderPath('Startup')
$lnkPath = Join-Path $startup 'Pixel Desktop.lnk'

$ws = New-Object -ComObject WScript.Shell
$lnk = $ws.CreateShortcut($lnkPath)
$lnk.TargetPath = $exe
$lnk.Arguments = '"' + $rootDir + '"'
$lnk.WorkingDirectory = $rootDir
$lnk.WindowStyle = 7
$lnk.Description = 'Pixel Desktop'
$lnk.Save()

Write-Host "Autostart terpasang:" $lnkPath -ForegroundColor Green
