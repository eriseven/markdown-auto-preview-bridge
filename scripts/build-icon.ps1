# Original icon, drawn from geometric primitives. No external assets or fonts.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
$root = Split-Path $PSScriptRoot -Parent
$output = Join-Path $root 'assets/icon.png'
New-Item -ItemType Directory -Force (Split-Path $output) | Out-Null
$image = New-Object System.Drawing.Bitmap 512, 512
$g = [System.Drawing.Graphics]::FromImage($image)
$g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
$g.ScaleTransform(2, 2)
function RoundedPath([single]$x, [single]$y, [single]$w, [single]$h, [single]$r) {
    $p = New-Object System.Drawing.Drawing2D.GraphicsPath
    $d = $r * 2
    $p.AddArc($x, $y, $d, $d, 180, 90)
    $p.AddArc(($x + $w - $d), $y, $d, $d, 270, 90)
    $p.AddArc(($x + $w - $d), ($y + $h - $d), $d, $d, 0, 90)
    $p.AddArc($x, ($y + $h - $d), $d, $d, 90, 90)
    $p.CloseFigure()
    return $p
}
$navy = New-Object System.Drawing.SolidBrush ([System.Drawing.ColorTranslator]::FromHtml('#101b32'))
$white = New-Object System.Drawing.SolidBrush ([System.Drawing.ColorTranslator]::FromHtml('#f4f7ff'))
$mint = New-Object System.Drawing.SolidBrush ([System.Drawing.ColorTranslator]::FromHtml('#55dfc5'))
$bluePen = New-Object System.Drawing.Pen ([System.Drawing.ColorTranslator]::FromHtml('#4279e8')), 9
$bluePen.StartCap = $bluePen.EndCap = [System.Drawing.Drawing2D.LineCap]::Round
$bluePen.LineJoin = [System.Drawing.Drawing2D.LineJoin]::Round
$background = RoundedPath 0 0 256 256 46
$page = RoundedPath 44 32 142 184 18
$g.FillPath($navy, $background)
$g.FillPath($white, $page)
$g.DrawLines($bluePen, [System.Drawing.PointF[]]@([System.Drawing.PointF]::new(67,110), [System.Drawing.PointF]::new(67,70), [System.Drawing.PointF]::new(88,91), [System.Drawing.PointF]::new(109,70), [System.Drawing.PointF]::new(109,110)))
$g.DrawLine($bluePen, 143, 70, 143, 109)
$g.DrawLines($bluePen, [System.Drawing.PointF[]]@([System.Drawing.PointF]::new(131,98), [System.Drawing.PointF]::new(143,110), [System.Drawing.PointF]::new(155,98)))
$linePen = New-Object System.Drawing.Pen ([System.Drawing.ColorTranslator]::FromHtml('#c5d3ef')), 7
$linePen.StartCap = $linePen.EndCap = [System.Drawing.Drawing2D.LineCap]::Round
$g.DrawLine($linePen, 68, 142, 138, 142)
$g.DrawLine($linePen, 68, 163, 111, 163)
$g.FillEllipse($navy, 121, 131, 116, 116)
$g.FillEllipse($mint, 128, 138, 102, 102)
$eye = New-Object System.Drawing.Drawing2D.GraphicsPath
$eye.AddBezier(145, 189, 164, 161, 194, 161, 213, 189)
$eye.AddBezier(213, 189, 194, 217, 164, 217, 145, 189)
$eye.CloseFigure()
$g.FillPath($navy, $eye)
$g.FillEllipse($white, 167, 177, 24, 24)
$g.FillEllipse($navy, 174, 184, 10, 10)
$g.Dispose()
$final = New-Object System.Drawing.Bitmap 256, 256
$resize = [System.Drawing.Graphics]::FromImage($final)
$resize.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$resize.DrawImage($image, 0, 0, 256, 256)
$resize.Dispose()
$final.Save($output, [System.Drawing.Imaging.ImageFormat]::Png)
@($background, $page, $eye, $navy, $white, $mint, $bluePen, $linePen, $image, $final) | ForEach-Object { $_.Dispose() }
Write-Output $output
