param(
  [string]$Html = (Join-Path $PSScriptRoot '..\xiake-biezou-demo\下课别走.html')
)
# 下课别走.html 提交前语法自检：提取主 classic 脚本用 node --check 检查；
# 若仍存在 module 脚本（v1.5 起 3D 已移除，正常不会再有）也一并检查；并确认 3D 模块 / importmap 不再残留
$ErrorActionPreference = 'Stop'
$path = (Resolve-Path -LiteralPath $Html).Path
$html = [System.IO.File]::ReadAllText($path, [System.Text.Encoding]::UTF8)
$tmp = [System.IO.Path]::GetTempPath()
$ok = $true

$mi = $html.IndexOf('<script type="module"')
if ($mi -ge 0) {
  $ms = $html.IndexOf('>', $mi) + 1
  $me = $html.IndexOf('</script>', $ms)
  $mod = Join-Path $tmp 'xkbz_check_module.mjs'
  [System.IO.File]::WriteAllText($mod, $html.Substring($ms, $me - $ms), [System.Text.UTF8Encoding]::new($false))
  & node --check $mod
  if ($LASTEXITCODE -eq 0) { Write-Host '[OK] module script syntax' } else { Write-Host '[FAIL] module script syntax'; $ok = $false }
} elseif ($html.Contains('id="kk3d-player"')) {
  Write-Host '[FAIL] kk3d-player 残留（v1.5 起 3D 必须彻底移除）'; $ok = $false
} elseif ($html.Contains('type="importmap"')) {
  Write-Host '[FAIL] importmap 残留（v1.5 起 3D 必须彻底移除）'; $ok = $false
} else {
  Write-Host '[OK] no 3D module / importmap (v1.5 全员 2D 精灵)'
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