$f = 'd:\workspace\ai-dev\AIGCMediaDesktop\docs\ARCHITECTURE.md'
$bytes = [System.IO.File]::ReadAllBytes($f)
Write-Host "File size: $($bytes.Length) bytes"
Write-Host "First 80 bytes hex:"
$first80 = $bytes[0..79]
for ($i = 0; $i -lt $first80.Count; $i += 16) {
  $row = $first80[$i..[Math]::Min($i+15, $first80.Count-1)] | ForEach-Object { $_.ToString('X2') }
  $hex = ($row -join ' ')
  $txt = ($first80[$i..[Math]::Min($i+15, $first80.Count-1)] | ForEach-Object {
    $c = [char]$_
    if ([char]::IsControl($c) -or $_ -gt 0x7F) { '.' } else { $c }
  }) -join ''
  Write-Host ('{0,4}: {1,-48} {2}' -f $i, $hex, $txt)
}
Write-Host ""
Write-Host "First 200 bytes (Latin-1 string interpretation):"
$slice = $bytes[0..199]
$lat1 = [System.Text.Encoding]::GetEncoding('ISO-8859-1').GetString($slice)
$utf8 = [System.Text.Encoding]::UTF8.GetString($slice)
Write-Host "  Latin1: $lat1"
Write-Host "  UTF-8 : $utf8"
