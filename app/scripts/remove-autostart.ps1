$startup = [Environment]::GetFolderPath('Startup')
$lnkPath = Join-Path $startup 'Pixel Desktop.lnk'
if (Test-Path $lnkPath) {
  Remove-Item $lnkPath -Force
  Write-Host "Autostart dihapus." -ForegroundColor Green
} else {
  Write-Host "Autostart memang belum terpasang."
}
