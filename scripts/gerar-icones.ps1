# Gera o ícone e a tela de abertura do despensaPlus (Windows / System.Drawing).
# Uso: powershell -ExecutionPolicy Bypass -File scripts/gerar-icones.ps1

Add-Type -AssemblyName System.Drawing
$ErrorActionPreference = 'Stop'

$raiz = Split-Path -Parent $PSScriptRoot
$assets = Join-Path $raiz 'assets'
$img = Join-Path $raiz 'www\img'
New-Item -ItemType Directory -Force -Path $assets, $img | Out-Null

function Novo-CaminhoArredondado {
  param([double]$x, [double]$y, [double]$largura, [double]$altura, [double]$raio)
  $caminho = New-Object System.Drawing.Drawing2D.GraphicsPath
  $diametro = $raio * 2
  $caminho.AddArc($x, $y, $diametro, $diametro, 180, 90)
  $caminho.AddArc($x + $largura - $diametro, $y, $diametro, $diametro, 270, 90)
  $caminho.AddArc($x + $largura - $diametro, $y + $altura - $diametro, $diametro, $diametro, 0, 90)
  $caminho.AddArc($x, $y + $altura - $diametro, $diametro, $diametro, 90, 90)
  $caminho.CloseFigure()
  return $caminho
}

function Novo-Gradiente {
  param([double]$x, [double]$y, [double]$largura, [double]$altura)
  return New-Object System.Drawing.Drawing2D.LinearGradientBrush(
    (New-Object System.Drawing.RectangleF($x, $y, $largura, $altura)),
    [System.Drawing.ColorTranslator]::FromHtml('#36A96B'),
    [System.Drawing.ColorTranslator]::FromHtml('#0F4A2A'),
    135.0
  )
}

function Desenhar-Fundo {
  param([System.Drawing.Graphics]$g, [bool]$arredondado)
  if ($arredondado) {
    $fundo = Novo-CaminhoArredondado 0 0 1024 1024 224
    $gradiente = Novo-Gradiente 0 0 1024 1024
    $g.FillPath($gradiente, $fundo)
    $gradiente.Dispose()
    $fundo.Dispose()
  } else {
    $gradiente = Novo-Gradiente 0 0 1024 1024
    $g.FillRectangle($gradiente, 0, 0, 1024, 1024)
    $gradiente.Dispose()
  }

  $brilho = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(26, 255, 255, 255))
  $g.FillEllipse($brilho, 80, -300, 940, 760)
  $brilho.Dispose()
}

function Desenhar-Sacola {
  param([System.Drawing.Graphics]$g)

  $canetaAlca = New-Object System.Drawing.Pen([System.Drawing.Color]::White, 46)
  $canetaAlca.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
  $canetaAlca.EndCap = [System.Drawing.Drawing2D.LineCap]::Round
  $g.DrawArc($canetaAlca, 356, 286, 312, 330, 180, 180)
  $canetaAlca.Dispose()

  $sacola = Novo-CaminhoArredondado 288 406 448 402 62
  $gradienteSacola = New-Object System.Drawing.Drawing2D.LinearGradientBrush(
    (New-Object System.Drawing.RectangleF(288, 406, 448, 402)),
    [System.Drawing.Color]::White,
    [System.Drawing.ColorTranslator]::FromHtml('#E7F6ED'),
    90.0
  )
  $g.FillPath($gradienteSacola, $sacola)
  $gradienteSacola.Dispose()
  $sacola.Dispose()

  $folha = New-Object System.Drawing.Drawing2D.GraphicsPath
  $folha.StartFigure()
  $folha.AddBezier(512, 706, 384, 606, 412, 476, 512, 468)
  $folha.AddBezier(512, 468, 612, 476, 640, 606, 512, 706)
  $folha.CloseFigure()
  $verde = New-Object System.Drawing.SolidBrush([System.Drawing.ColorTranslator]::FromHtml('#1E7A46'))
  $g.FillPath($verde, $folha)
  $verde.Dispose()
  $folha.Dispose()

  $canetaNervura = New-Object System.Drawing.Pen([System.Drawing.ColorTranslator]::FromHtml('#8BD8AC'), 10)
  $canetaNervura.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
  $canetaNervura.EndCap = [System.Drawing.Drawing2D.LineCap]::Round
  $g.DrawLine($canetaNervura, 512, 690, 512, 486)
  $g.DrawLine($canetaNervura, 512, 610, 470, 580)
  $g.DrawLine($canetaNervura, 512, 560, 556, 532)
  $canetaNervura.Dispose()

  $canetaCabo = New-Object System.Drawing.Pen([System.Drawing.ColorTranslator]::FromHtml('#1E7A46'), 14)
  $canetaCabo.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
  $canetaCabo.EndCap = [System.Drawing.Drawing2D.LineCap]::Round
  $g.DrawLine($canetaCabo, 512, 700, 512, 756)
  $canetaCabo.Dispose()
}

function Desenhar-Logo {
  param(
    [System.Drawing.Graphics]$g,
    [double]$escala,
    [double]$x,
    [double]$y,
    [bool]$comFundo,
    [bool]$arredondado
  )

  $estado = $g.Save()
  $g.TranslateTransform($x, $y)
  $g.ScaleTransform($escala / 1024.0, $escala / 1024.0)

  if ($comFundo) { Desenhar-Fundo $g $arredondado }
  Desenhar-Sacola $g

  $g.Restore($estado)
}

function Salvar-Png {
  param([System.Drawing.Bitmap]$bitmap, [string]$caminho)
  $bitmap.Save($caminho, [System.Drawing.Imaging.ImageFormat]::Png)
  Write-Host "Gerado: $caminho"
}

function Novo-Bitmap {
  param([int]$tamanho)
  $bitmap = New-Object System.Drawing.Bitmap($tamanho, $tamanho, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $g = [System.Drawing.Graphics]::FromImage($bitmap)
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
  $g.CompositingQuality = [System.Drawing.Drawing2D.CompositingQuality]::HighQuality
  return @{ Bitmap = $bitmap; Graphics = $g }
}

# --- Ícone principal (1024, fundo verde) ---
$principal = Novo-Bitmap 1024
Desenhar-Logo $principal.Graphics 1024 0 0 $true $false
$principal.Graphics.Dispose()
Salvar-Png $principal.Bitmap (Join-Path $assets 'icon.png')
$principal.Bitmap.Dispose()

# --- Camada de fundo (adaptive icon) ---
$fundo = Novo-Bitmap 1024
Desenhar-Fundo $fundo.Graphics $false
$fundo.Graphics.Dispose()
Salvar-Png $fundo.Bitmap (Join-Path $assets 'icon-background.png')
$fundo.Bitmap.Dispose()

# --- Camada da frente (adaptive icon, transparente) ---
$frente = Novo-Bitmap 1024
Desenhar-Logo $frente.Graphics 1024 0 0 $false $false
$frente.Graphics.Dispose()
Salvar-Png $frente.Bitmap (Join-Path $assets 'icon-foreground.png')
$frente.Bitmap.Dispose()

# --- Ícone arredondado para o site ---
$site = Novo-Bitmap 1024
Desenhar-Logo $site.Graphics 1024 0 0 $true $true
$site.Graphics.Dispose()

foreach ($tamanho in @(512, 192, 64)) {
  $reduzido = New-Object System.Drawing.Bitmap($tamanho, $tamanho, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $g = [System.Drawing.Graphics]::FromImage($reduzido)
  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
  $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
  $g.CompositingQuality = [System.Drawing.Drawing2D.CompositingQuality]::HighQuality
  $g.DrawImage($site.Bitmap, 0, 0, $tamanho, $tamanho)
  $g.Dispose()
  Salvar-Png $reduzido (Join-Path $img ("icon-{0}.png" -f $tamanho))
  $reduzido.Dispose()
}
$site.Bitmap.Dispose()

# --- Splash 2732 x 2732 ---
$splash = New-Object System.Drawing.Bitmap(2732, 2732, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
$g = [System.Drawing.Graphics]::FromImage($splash)
$g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
$g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
$g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit

$gradienteSplash = Novo-Gradiente 0 0 2732 2732
$g.FillRectangle($gradienteSplash, 0, 0, 2732, 2732)
$gradienteSplash.Dispose()

$brilhoSplash = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(20, 255, 255, 255))
$g.FillEllipse($brilhoSplash, 400, 180, 2000, 1700)
$brilhoSplash.Dispose()

Desenhar-Logo $g 640 1046 610 $false $false

$fonteTitulo = New-Object System.Drawing.Font('Segoe UI', 118, [System.Drawing.FontStyle]::Bold, [System.Drawing.GraphicsUnit]::Pixel)
$fonteSubtitulo = New-Object System.Drawing.Font('Segoe UI', 52, [System.Drawing.FontStyle]::Regular, [System.Drawing.GraphicsUnit]::Pixel)
$branco = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::White)
$brancoSuave = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(215, 255, 255, 255))
$formato = New-Object System.Drawing.StringFormat
$formato.Alignment = [System.Drawing.StringAlignment]::Center

$g.DrawString('despensaPlus', $fonteTitulo, $branco, 1366, 1370, $formato)
$g.DrawString('Sua despensa em ordem', $fonteSubtitulo, $brancoSuave, 1366, 1550, $formato)

$fonteTitulo.Dispose()
$fonteSubtitulo.Dispose()
$branco.Dispose()
$brancoSuave.Dispose()
$formato.Dispose()
$g.Dispose()

Salvar-Png $splash (Join-Path $assets 'splash.png')
$splash.Dispose()

Write-Host 'Ícones e splash gerados com sucesso.'
