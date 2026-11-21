# Gera as camadas do ícone adaptativo do Android (foreground/background).
# Uso: powershell -ExecutionPolicy Bypass -File scripts/gerar-icones-android.ps1

Add-Type -AssemblyName System.Drawing
$ErrorActionPreference = 'Stop'

$raiz = Split-Path -Parent $PSScriptRoot
$res = Join-Path $raiz 'android\app\src\main\res'
$assets = Join-Path $raiz 'assets'

if (-not (Test-Path $res)) {
  throw 'Pasta android/ não encontrada. Execute "npx cap add android" antes.'
}

$densidades = [ordered]@{
  'ldpi' = 0.75
  'mdpi' = 1.0
  'hdpi' = 1.5
  'xhdpi' = 2.0
  'xxhdpi' = 3.0
  'xxxhdpi' = 4.0
}

$fundoSrc = [System.Drawing.Image]::FromFile((Join-Path $assets 'icon-background.png'))
$frenteSrc = [System.Drawing.Image]::FromFile((Join-Path $assets 'icon-foreground.png'))

try {
  foreach ($nome in $densidades.Keys) {
    $escala = $densidades[$nome]
    $tamanho = [int][Math]::Round(108 * $escala)
    $pasta = Join-Path $res "mipmap-$nome"
    New-Item -ItemType Directory -Force -Path $pasta | Out-Null

    # Camada de fundo: verde de ponta a ponta.
    $fundo = New-Object System.Drawing.Bitmap($tamanho, $tamanho, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
    $g = [System.Drawing.Graphics]::FromImage($fundo)
    $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
    $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
    $g.DrawImage($fundoSrc, 0, 0, $tamanho, $tamanho)
    $g.Dispose()
    $fundo.Save((Join-Path $pasta 'ic_launcher_background.png'), [System.Drawing.Imaging.ImageFormat]::Png)
    $fundo.Dispose()

    # Camada da frente: sacola dentro da área segura (66dp de 108dp).
    $tamanhoFrente = [int][Math]::Round(100 * $escala)
    $frente = New-Object System.Drawing.Bitmap($tamanho, $tamanho, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
    $g = [System.Drawing.Graphics]::FromImage($frente)
    $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
    $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
    $offset = [int][Math]::Round(($tamanho - $tamanhoFrente) / 2.0)
    $g.DrawImage($frenteSrc, $offset, $offset, $tamanhoFrente, $tamanhoFrente)
    $g.Dispose()
    $frente.Save((Join-Path $pasta 'ic_launcher_foreground.png'), [System.Drawing.Imaging.ImageFormat]::Png)
    $frente.Dispose()

    Write-Host "Adaptive icon ${nome}: ${tamanho}x${tamanho}"
  }
} finally {
  $fundoSrc.Dispose()
  $frenteSrc.Dispose()
}

$xml = @'
<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@mipmap/ic_launcher_background" />
    <foreground android:drawable="@mipmap/ic_launcher_foreground" />
</adaptive-icon>
'@

$utf8SemBom = New-Object System.Text.UTF8Encoding($false)
foreach ($arquivo in @('ic_launcher.xml', 'ic_launcher_round.xml')) {
  $caminho = Join-Path $res "mipmap-anydpi-v26\$arquivo"
  [System.IO.File]::WriteAllText($caminho, $xml, $utf8SemBom)
  Write-Host "Atualizado: $caminho"
}

$cores = @'
<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="colorPrimary">#1E7A46</color>
    <color name="colorPrimaryDark">#14532D</color>
    <color name="colorAccent">#2B9358</color>
    <color name="colorSurface">#FFFFFF</color>
    <color name="splashBackground">#17663C</color>
</resources>
'@
[System.IO.File]::WriteAllText((Join-Path $res 'values\colors.xml'), $cores, $utf8SemBom)

$iconeFundo = @'
<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="ic_launcher_background">#1E7A46</color>
</resources>
'@
[System.IO.File]::WriteAllText((Join-Path $res 'values\ic_launcher_background.xml'), $iconeFundo, $utf8SemBom)

Write-Host 'Ícone adaptativo atualizado com sucesso.'
