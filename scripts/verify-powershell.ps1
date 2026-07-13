# PowerShell 独立验证 head 字节
# 这是 V10.1 教训的强制验证步骤
$files = @(
    'd:\workspace\ai-dev\AIGCMediaDesktop\docs\modules\01-asset-management.md',
    'd:\workspace\ai-dev\AIGCMediaDesktop\docs\modules\05-shared-module.md'
)

Write-Host '=== PowerShell 独立 BOM 验证 ===' -ForegroundColor Cyan
foreach ($f in $files) {
    $bytes = [System.IO.File]::ReadAllBytes($f)
    $head3 = $bytes[0..2] | ForEach-Object { $_.ToString('X2') }
    $head3str = $head3 -join ' '
    $hasBom = ($bytes[0] -eq 0xEF -and $bytes[1] -eq 0xBB -and $bytes[2] -eq 0xBF)
    $status = if ($hasBom) { 'FAIL (BOM DETECTED)' } else { 'PASS (no BOM)' }
    $lineCount = (Get-Content $f -Encoding UTF8).Count
    Write-Host "$($f | Split-Path -Leaf): $status | lines=$lineCount | head=$head3str"
}

Write-Host ''
Write-Host '=== UTF-8 中文解码测试 ===' -ForegroundColor Cyan
$content = Get-Content 'd:\workspace\ai-dev\AIGCMediaDesktop\docs\modules\01-asset-management.md' -Encoding UTF8 -TotalCount 3
$content | ForEach-Object { Write-Host "  $_" }
