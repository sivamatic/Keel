$ErrorActionPreference = "Continue"
$env:HF_HUB_DISABLE_XET = "1"
$env:DI_SKIP_BENCHMARKS = "45"
$env:DI_ALLOW_PARTIAL = "1"
$env:GIT_CONFIG_COUNT = "1"; $env:GIT_CONFIG_KEY_0 = "core.autocrlf"; $env:GIT_CONFIG_VALUE_0 = "false"
$env:PYTHONIOENCODING = "utf-8"
$env:PYTHONUTF8 = "1"
# KEEL_WORK holds the DI kit, its venv and logs (outside the repo; the suite cannot be redistributed).
$KeelWork = if ($env:KEEL_WORK) { $env:KEEL_WORK } else { Join-Path (Get-Location) "work" }
New-Item -ItemType Directory -Force (Join-Path $KeelWork "logs") | Out-Null
Set-Location $KeelWork
& $KeelWork\decision-index\.venv\Scripts\python.exe -u -m decision_index suite rebuild --work $KeelWork\di-work *> $KeelWork\logs\di-rebuild.log
"EXIT $LASTEXITCODE" | Out-File -Append $KeelWork\logs\di-rebuild.log
