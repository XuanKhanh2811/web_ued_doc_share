param(
  [Parameter(Mandatory = $true)][ValidateSet('DOC', 'PPT', 'DOCX_TO_DOC', 'PPTX_TO_PPT')][string]$Mode,
  [Parameter(Mandatory = $true)][string]$InputPath,
  [Parameter(Mandatory = $true)][string]$OutputPath
)

$ErrorActionPreference = 'Stop'
$outDir = Split-Path -Parent $OutputPath
if ($outDir -and -not (Test-Path $outDir)) {
  New-Item -ItemType Directory -Force -Path $outDir | Out-Null
}

if ($Mode -eq 'DOC' -or $Mode -eq 'DOCX_TO_DOC') {
  $word = $null
  $doc = $null
  try {
    $word = New-Object -ComObject Word.Application
    $word.Visible = $false
    $word.DisplayAlerts = 0
    $doc = $word.Documents.Open($InputPath)
    if ($Mode -eq 'DOCX_TO_DOC') {
      $doc.SaveAs($OutputPath, 0)
    } else {
      $doc.ExportAsFixedFormat($OutputPath, 17)
    }
    Write-Output "OK"
  } finally {
    if ($doc) { try { $doc.Close([ref]$false) } catch {} }
    if ($word) {
      try { $word.Quit([ref]$false) } catch {}
      try { [System.Runtime.InteropServices.Marshal]::ReleaseComObject($word) | Out-Null } catch {}
    }
  }
} elseif ($Mode -eq 'PPT' -or $Mode -eq 'PPTX_TO_PPT') {
  $ppt = $null
  $pres = $null
  try {
    $ppt = New-Object -ComObject PowerPoint.Application
    $pres = $ppt.Presentations.Open($InputPath, -1, 0, 0)
    if ($Mode -eq 'PPTX_TO_PPT') {
      $pres.SaveAs($OutputPath, 1)
    } else {
      $pres.SaveAs($OutputPath, 32)
    }
    Write-Output "OK"
  } finally {
    if ($pres) { try { $pres.Close() } catch {} }
    if ($ppt) {
      try { $ppt.Quit() } catch {}
      try { [System.Runtime.InteropServices.Marshal]::ReleaseComObject($ppt) | Out-Null } catch {}
    }
  }
}
