$ErrorActionPreference = 'SilentlyContinue'

# Pemakaian 3D per adapter (LUID). Counter GPU Engine tersedia untuk semua vendor
# di Windows 10 1709+ tanpa hak admin.
$use = @{}
foreach ($s in (Get-Counter '\GPU Engine(*)\Utilization Percentage').CounterSamples) {
  if ($s.InstanceName -notmatch 'engtype_3d') { continue }
  if ($s.InstanceName -notmatch 'luid_(0x[0-9a-f]+_0x[0-9a-f]+)') { continue }
  $luid = $Matches[1]
  if (-not $use.ContainsKey($luid)) { $use[$luid] = 0.0 }
  $use[$luid] += [double]$s.CookedValue
}

# Memori dedicated per adapter, dipakai untuk memilih GPU utama.
$mem = @{}
foreach ($s in (Get-Counter '\GPU Adapter Memory(*)\Dedicated Usage').CounterSamples) {
  if ($s.InstanceName -match 'luid_(0x[0-9a-f]+_0x[0-9a-f]+)') {
    $mem[$Matches[1]] = [math]::Round([double]$s.CookedValue / 1MB)
  }
}

$best = $null
$bestScore = -1.0
foreach ($k in $use.Keys) {
  $m = 0
  if ($mem.ContainsKey($k)) { $m = $mem[$k] }
  $score = $m * 0.05 + $use[$k]
  if ($score -gt $bestScore) { $bestScore = $score; $best = $k }
}

if ($null -eq $best) {
  Write-Output '0,0'
  exit 0
}

$usage = [math]::Min(100, [math]::Round($use[$best]))
$used = 0
if ($mem.ContainsKey($best)) { $used = $mem[$best] }
Write-Output ("{0},{1}" -f $usage, $used)
