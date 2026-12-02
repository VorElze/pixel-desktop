$ErrorActionPreference = 'Stop'
$assets = Join-Path (Split-Path -Parent $PSScriptRoot) 'assets'
$fonts = Join-Path $assets 'fonts'
New-Item -ItemType Directory -Force -Path $fonts | Out-Null

$ua = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0 Safari/537.36'
$queries = @(
  @{ name = 'Silkscreen'; q = 'family=Silkscreen:wght@400;700' },
  @{ name = 'Press Start 2P'; q = 'family=Press+Start+2P' },
  @{ name = 'Inter'; q = 'family=Inter:wght@400;500;600;700' },
  @{ name = 'VT323'; q = 'family=VT323' },
  @{ name = 'Fredoka'; q = 'family=Fredoka:wght@400;500;600;700' }
)

$outCss = New-Object System.Text.StringBuilder
[void]$outCss.AppendLine('/* font lokal, diunduh dari Google Fonts (OFL) */')

foreach ($item in $queries) {
  $url = "https://fonts.googleapis.com/css2?$($item.q)&display=swap"
  $css = (Invoke-WebRequest -Uri $url -Headers @{ 'User-Agent' = $ua } -UseBasicParsing).Content
  $blocks = [regex]::Matches($css, '/\* latin \*/\s*@font-face\s*\{([^}]*)\}')
  foreach ($b in $blocks) {
    $body = $b.Groups[1].Value
    $family = [regex]::Match($body, "font-family:\s*'([^']+)'").Groups[1].Value
    $weight = [regex]::Match($body, 'font-weight:\s*(\d+)').Groups[1].Value
    $style = [regex]::Match($body, 'font-style:\s*(\w+)').Groups[1].Value
    $src = [regex]::Match($body, 'url\((https://[^)]+\.woff2)\)').Groups[1].Value
    if (-not $src) { continue }
    $file = ($family -replace ' ', '') + '-' + $weight + '.woff2'
    Invoke-WebRequest -Uri $src -OutFile (Join-Path $fonts $file) -UseBasicParsing
    [void]$outCss.AppendLine("@font-face{font-family:'$family';font-style:$style;font-weight:$weight;font-display:swap;src:url('fonts/$file') format('woff2')}")
  }
}

Set-Content -Path (Join-Path $assets 'fonts.css') -Value $outCss.ToString() -Encoding UTF8
Get-ChildItem $fonts | Select-Object Name, Length
