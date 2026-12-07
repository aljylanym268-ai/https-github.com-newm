# Deploy misar-delete-user Edge Function
$ErrorActionPreference = 'Stop'
$ProjectRef = 'wwojtkxwmgkrudtevbcb'
$FunctionName = 'misar-delete-user'
$Root = $PSScriptRoot

Write-Host ">> Looking for Supabase CLI..." -ForegroundColor Cyan

$cli = $null
$candidates = @(
    (Join-Path $env:TEMP 'supabase-cli\supabase.exe'),
    (Get-Command supabase -ErrorAction SilentlyContinue | Select-Object -ExpandProperty Source -ErrorAction SilentlyContinue),
    (Join-Path $env:APPDATA 'npm\supabase.cmd'),
    (Join-Path $env:LOCALAPPDATA 'Programs\supabase\supabase.exe')
)
foreach ($c in $candidates) {
    if ($c -and (Test-Path $c)) { $cli = $c; break }
}
if (-not $cli) {
    Write-Host "!! Supabase CLI not found. Install from https://supabase.com/docs/guides/cli" -ForegroundColor Red
    exit 1
}
Write-Host "   OK  CLI: $cli" -ForegroundColor Green

Write-Host ">> Deploying $FunctionName..." -ForegroundColor Cyan
Push-Location $Root
try {
    & $cli functions deploy $FunctionName --project-ref $ProjectRef --no-verify-jwt
    if ($LASTEXITCODE -ne 0) {
        Write-Host "!! Deploy failed." -ForegroundColor Red
        exit 1
    }
    Write-Host "   OK  $FunctionName deployed successfully" -ForegroundColor Green
} finally {
    Pop-Location
}

Write-Host ""
Write-Host "DONE - now the delete button does a real hard delete." -ForegroundColor Green
