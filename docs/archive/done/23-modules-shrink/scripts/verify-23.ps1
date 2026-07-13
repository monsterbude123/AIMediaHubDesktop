$files = @(
  'd:\workspace\ai-dev\AIGCMediaDesktop\docs\modules\01-asset-management.md',
  'd:\workspace\ai-dev\AIGCMediaDesktop\docs\modules\05-shared-module.md'
)
foreach ($f in $files) {
  Write-Host "=== $f ==="
  $bytes = [System.IO.File]::ReadAllBytes($f)
  Write-Host "Size: $($bytes.Length) bytes"
  $head16 = $bytes[0..15] | ForEach-Object { $_.ToString('X2') }
  Write-Host "First 16 bytes: $($head16 -join ' ')"
  $hasBOM = $bytes[0] -eq 0xEF -and $bytes[1] -eq 0xBB -and $bytes[2] -eq 0xBF
  Write-Host "Has BOM: $hasBOM (Req: False)"
  $linesUtf8 = (Get-Content $f -Encoding UTF8 | Measure-Object -Line).Lines
  Write-Host "Lines (UTF-8): $linesUtf8 (Req: <= 300)"
  $content = Get-Content $f -Encoding UTF8 -Raw
  $archCount = ([regex]::Matches($content, 'archive/done|archive/out')).Count
  $v10Count = ([regex]::Matches($content, 'V10 治理|v10-catalog')).Count
  Write-Host "archive refs: $archCount (Req: 0)"
  Write-Host "V10 治理 refs: $v10Count (Req: 0)"
  Write-Host ""
}
Write-Host "=== scripts/ dir ==="
$scripts = Get-ChildItem 'd:\workspace\ai-dev\AIGCMediaDesktop\scripts' -File | Select-Object Name, Length
$scripts | Format-Table -AutoSize
