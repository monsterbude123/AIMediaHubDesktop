$files = @(
  'd:\workspace\ai-dev\AIGCMediaDesktop\docs\ARCHITECTURE.md',
  'd:\workspace\ai-dev\AIGCMediaDesktop\docs\scaffold-roadmap.md',
  'd:\workspace\ai-dev\AIGCMediaDesktop\docs\modules\00-plugin-system.md',
  'd:\workspace\ai-dev\AIGCMediaDesktop\docs\modules\01-asset-management.md',
  'd:\workspace\ai-dev\AIGCMediaDesktop\docs\modules\03-task-queue.md',
  'd:\workspace\ai-dev\AIGCMediaDesktop\docs\modules\05-shared-module.md',
  'd:\workspace\ai-dev\AIGCMediaDesktop\docs\modules\09-model-management.md',
  'd:\workspace\ai-dev\AIGCMediaDesktop\docs\modules\10-app-shell.md',
  'd:\workspace\ai-dev\AIGCMediaDesktop\docs\modules\02-ai-services.md',
  'd:\workspace\ai-dev\AIGCMediaDesktop\docs\modules\15-bottom-panel-problems.md'
)
foreach ($f in $files) {
  if (Test-Path $f) {
    $bytes = [System.IO.File]::ReadAllBytes($f)
    $headBytes = $bytes[0..15] | ForEach-Object { $_.ToString('X2') }
    $head = ($headBytes -join ' ')
    $hasUtf8 = $false
    $hasLatin1 = $false
    $hasBOM = $false
    if ($bytes[0] -eq 0xEF -and $bytes[1] -eq 0xBB -and $bytes[2] -eq 0xBF) { $hasBOM = $true }
    $scan = $bytes[0..1999]
    for ($i = 0; $i -lt $scan.Count - 1; $i++) {
      $b = $scan[$i]
      if ($b -ge 0xE4 -and $b -le 0xE9 -and ($scan[$i+1] -ge 0x80 -and $scan[$i+1] -le 0xBF)) { $hasUtf8 = $true; break }
      if ($b -ge 0xC0 -and $b -le 0xFF) { $hasLatin1 = $true }
    }
    $lines = (Get-Content $f -Encoding UTF8 | Measure-Object -Line).Lines
    $bomStr = if ($hasBOM) { 'BOM' } else { 'no-BOM' }
    $encStr = if ($hasUtf8) { 'UTF-8' } elseif ($hasLatin1) { 'LATIN-1/CJK' } else { 'ASCII' }
    Write-Host (Split-Path $f -Leaf).PadRight(40) + ' ' + ('{0,5} lines' -f $lines) + '  ' + $bomStr + '  ' + $encStr + '  head: ' + $head
  }
}
