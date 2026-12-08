param(
  [Parameter(Mandatory=$true)][string]$Path,
  [Parameter(Mandatory=$true)][int]$Angle,
  [Parameter(Mandatory=$true)][string]$Out
)

$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
Add-Type -AssemblyName System.Drawing

$angle = (($Angle % 360) + 360) % 360
$image = [System.Drawing.Image]::FromFile($Path)
try {
  switch ($angle) {
    90 { $image.RotateFlip([System.Drawing.RotateFlipType]::Rotate90FlipNone) }
    180 { $image.RotateFlip([System.Drawing.RotateFlipType]::Rotate180FlipNone) }
    270 { $image.RotateFlip([System.Drawing.RotateFlipType]::Rotate270FlipNone) }
    default { }
  }
  $image.Save($Out, [System.Drawing.Imaging.ImageFormat]::Png)
} finally {
  $image.Dispose()
}
