$paths = @(
  'd:\workspace\ai-dev\AIGCMediaDesktop\docs\ARCHITECTURE.md',
  'd:\workspace\ai-dev\AIGCMediaDesktop\docs\scaffold-roadmap.md',
  'd:\workspace\ai-dev\AIGCMediaDesktop\docs\specs\.state-card.md',
  'd:\workspace\ai-dev\AIGCMediaDesktop\docs\INDEX.md',
  'd:\workspace\ai-dev\AIGCMediaDesktop\docs\specs\changes\.history.md'
)
Write-Host "=== Top-level docs ==="
foreach ($p in $paths) {
  if (Test-Path $p) {
    $lines = (Get-Content $p | Measure-Object -Line).Lines
    $kb    = [math]::Round((Get-Item $p).Length / 1KB, 1)
    Write-Host ("{0,-60} {1,5} lines  {2,6} KB" -f (Split-Path $p -Leaf), $lines, $kb)
  }
}
Write-Host ""
Write-Host "=== docs/modules/ ==="
Get-ChildItem 'd:\workspace\ai-dev\AIGCMediaDesktop\docs\modules' -File -Filter *.md | ForEach-Object {
  $lines = (Get-Content $_.FullName | Measure-Object -Line).Lines
  $kb    = [math]::Round($_.Length / 1KB, 1)
  Write-Host ("{0,-40} {1,5} lines  {2,6} KB" -f $_.Name, $lines, $kb)
} | Sort-Object -Descending
