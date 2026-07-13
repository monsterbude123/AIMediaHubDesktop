$f = 'd:\workspace\ai-dev\AIGCMediaDesktop\docs\ARCHITECTURE.md'
$bytes = [System.IO.File]::ReadAllBytes($f)
Write-Host "=== ARCHITECTURE.md V10.2 独立验证 ==="
Write-Host "File size: $($bytes.Length) bytes"
$head16 = $bytes[0..15] | ForEach-Object { $_.ToString('X2') }
Write-Host "First 16 bytes: $($head16 -join ' ')"
$hasBOM = $bytes[0] -eq 0xEF -and $bytes[1] -eq 0xBB -and $bytes[2] -eq 0xBF
Write-Host "Has BOM: $hasBOM (Requirement: False)"
$lines = (Get-Content $f -Encoding UTF8 | Measure-Object -Line).Lines
Write-Host "Line count (UTF-8): $lines (Requirement: <= 500)"

Write-Host ""
Write-Host "=== Cross-checks ==="
$content = Get-Content $f -Encoding UTF8 -Raw
$archCount = ([regex]::Matches($content, 'archive/done|archive/out')).Count
$modCount = ([regex]::Matches($content, 'modules/\d+-[a-z-]+\.md')).Count
$dashCount = ([regex]::Matches($content, '`u2014|`u2013|--')).Count
Write-Host "archive/done or archive/out refs: $archCount (Req: 0)"
Write-Host "modules/XX-name.md refs: $modCount (Req: > 0)"
Write-Host "Dash pattern matches: $dashCount"
Write-Host "Content length: $($content.Length) chars"

Write-Host ""
Write-Host "=== First 5 lines ==="
$head5 = Get-Content $f -Encoding UTF8 -TotalCount 5
$head5 | ForEach-Object { Write-Host "  $_" }

Write-Host ""
Write-Host "=== File diff ==="
$gitStatus = git status --short $f 2>&1
Write-Host "  git status: $gitStatus"

Write-Host ""
Write-Host "=== diff HEAD stat ==="
$diffStat = git diff --stat $f 2>&1
Write-Host "  $diffStat"
