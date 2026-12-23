param(
  [string]$Html = (Join-Path $PSScriptRoot '..\xiake-biezou-demo\下课别走.html')
)
# 下课别走.html 提交前语法自检：提取 KK3D module 脚本 + 主 classic 脚本，分别用 node --check 检查
$ErrorActionPreference = 'Stop'
$path = (Resolve-Path -LiteralPath $Html).Path
$html = [System.IO.File]::ReadAllText($path, [System.Text.Encoding]::UTF8)
$tmp = [System.IO.Path]::GetTempPath()
$ok = $true

$mi = $html.IndexOf('<script type="module" id="kk3d-player">')
if ($mi -ge 0) {
  $ms = $html.IndexOf('>', $mi) + 1
  $me = $html.IndexOf('</script>', $ms)
  $mod = Join-Path $tmp 'xkbz_check_module.mjs'
  [System.IO.File]::WriteAllText($mod, $html.Substring($ms, $me - $ms), [System.Text.UTF8Encoding]::new($false))
  & node --check $mod
  if ($LASTEXITCODE -eq 0) { Write-Host '[OK] KK3D module script syntax' } else { Write-Host '[FAIL] KK3D module script syntax'; $ok = $false }
} else {
  Write-Host '[WARN] module script (kk3d-player) not found'
}

$li = $html.LastIndexOf('<script>')
if ($li -ge 0) {
  $ls = $li + 8
  $le = $html.IndexOf('</script>', $ls)
  $cls = Join-Path $tmp 'xkbz_check_classic.js'
  [System.IO.File]::WriteAllText($cls, $html.Substring($ls, $le - $ls), [System.Text.UTF8Encoding]::new($false))
  & node --check $cls
  if ($LASTEXITCODE -eq 0) { Write-Host '[OK] main classic script syntax' } else { Write-Host '[FAIL] main classic script syntax'; $ok = $false }
} else {
  Write-Host '[FAIL] main classic script not found'; $ok = $false
}

if (-not $ok) { Write-Host 'Syntax check FAILED.'; exit 1 }
Write-Host 'All syntax checks passed.'