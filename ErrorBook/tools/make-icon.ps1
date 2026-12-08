Add-Type -AssemblyName System.Drawing

$bmp = New-Object System.Drawing.Bitmap 512, 512
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
$g.Clear([System.Drawing.Color]::Transparent)

$bg = New-Object System.Drawing.Drawing2D.GraphicsPath
$bg.AddArc(16, 16, 150, 150, 180, 90)
$bg.AddArc(346, 16, 150, 150, 270, 90)
$bg.AddArc(346, 346, 150, 150, 0, 90)
$bg.AddArc(16, 346, 150, 150, 90, 90)
$bg.CloseFigure()
$grad = New-Object System.Drawing.Drawing2D.LinearGradientBrush(
  (New-Object System.Drawing.Rectangle 16, 16, 480, 480),
  [System.Drawing.Color]::FromArgb(64, 214, 184),
  [System.Drawing.Color]::FromArgb(18, 143, 120),
  45
)
$g.FillPath($grad, $bg)

$page = New-Object System.Drawing.Drawing2D.GraphicsPath
$page.AddArc(118, 122, 44, 44, 180, 90)
$page.AddArc(338, 122, 44, 44, 270, 90)
$page.AddArc(338, 352, 44, 44, 0, 90)
$page.AddArc(118, 352, 44, 44, 90, 90)
$page.CloseFigure()
$white = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(250, 253, 251))
$g.FillPath($white, $page)

$linePen = New-Object System.Drawing.Pen ([System.Drawing.Color]::FromArgb(206, 229, 221)), 9
$g.DrawLine($linePen, 158, 214, 352, 214)
$g.DrawLine($linePen, 158, 262, 326, 262)
$g.DrawLine($linePen, 158, 310, 298, 310)

$font = New-Object System.Drawing.Font('Cambria Math', 148, [System.Drawing.FontStyle]::Bold, [System.Drawing.GraphicsUnit]::Pixel)
$ink = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(24, 151, 128))
$sigma = [string][char]0x2211
$g.DrawString($sigma, $font, $ink, 150, 140)

$cx = 374
$cy = 120
$outer = 58
$inner = 25
$pts = [System.Drawing.PointF[]]::new(10)
for ($i = 0; $i -lt 10; $i++) {
  $ang = (-90 + $i * 36) * [Math]::PI / 180
  $rad = $inner
  if ($i % 2 -eq 0) { $rad = $outer }
  $x = $cx + $rad * [Math]::Cos($ang)
  $y = $cy + $rad * [Math]::Sin($ang)
  $pts[$i] = [System.Drawing.PointF]::new($x, $y)
}
$star = New-Object System.Drawing.Drawing2D.GraphicsPath
$star.AddPolygon($pts)
$red = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(214, 57, 66))
$g.FillPath($red, $star)
$starPen = New-Object System.Drawing.Pen ([System.Drawing.Color]::White), 7
$g.DrawPath($starPen, $star)

$bmp.Save('D:\MathErrorBook\assets\png\icon-512.png', [System.Drawing.Imaging.ImageFormat]::Png)
foreach ($s in 256, 128, 64, 48, 32, 16) {
  $nb = New-Object System.Drawing.Bitmap $s, $s
  $ng = [System.Drawing.Graphics]::FromImage($nb)
  $ng.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $ng.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $ng.DrawImage($bmp, 0, 0, $s, $s)
  $nb.Save("D:\MathErrorBook\assets\png\icon-$s.png", [System.Drawing.Imaging.ImageFormat]::Png)
  $ng.Dispose()
  $nb.Dispose()
}
$g.Dispose()
$bmp.Dispose()
