$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
$files = @(Get-ChildItem 'artifacts/visual/*.png' | Where-Object { $_.Name -notlike 'sheet-*' } | Sort-Object Name)
for ($start = 0; $start -lt $files.Count; $start += 6) {
  $sheet = New-Object System.Drawing.Bitmap 1440, 1800
  $g = [System.Drawing.Graphics]::FromImage($sheet)
  $g.Clear([System.Drawing.Color]::White)
  $font = New-Object System.Drawing.Font 'Arial', 14
  for ($slot = 0; $slot -lt 6 -and ($start + $slot) -lt $files.Count; $slot++) {
    $file = $files[$start + $slot]
    $image = [System.Drawing.Image]::FromFile($file.FullName)
    $x = ($slot % 2) * 720
    $y = [math]::Floor($slot / 2) * 600
    $g.DrawString($file.Name, $font, [System.Drawing.Brushes]::Black, $x + 8, $y + 5)
    # Crop just the main preview region; full original window PNGs remain alongside the sheet.
    $source = New-Object System.Drawing.Rectangle 360, 90, 790, 650
    $dest = New-Object System.Drawing.Rectangle $x, ($y + 30), 700, 570
    $g.DrawImage($image, $dest, $source, [System.Drawing.GraphicsUnit]::Pixel)
    $image.Dispose()
  }
  $sheet.Save((Join-Path (Resolve-Path 'artifacts/visual') "sheet-$([int]($start / 6)).png"), [System.Drawing.Imaging.ImageFormat]::Png)
  $font.Dispose(); $g.Dispose(); $sheet.Dispose()
}
