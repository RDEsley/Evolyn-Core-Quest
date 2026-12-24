param(
  [switch]$Stop,
  [ValidateRange(1024, 65535)][int]$ApiPort = 3001
)

# Postgres descartavel em Docker + API + app, sem tocar no banco de producao.
$ErrorActionPreference = 'Stop'
$repositoryRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$container = 'evolyn-qa-db'
$databasePort = 56322

if ($Stop) {
  docker rm --force $container | Out-Null
  Write-Host 'Banco de QA local removido.'
  exit 0
}

# Se outra API (por exemplo `npm run dev` com o .env de producao) ja ocupa a porta, o app de QA
# falaria com ela e criaria contas de teste no banco errado. Pare antes disso.
if (Get-NetTCPConnection -LocalPort $ApiPort -State Listen -ErrorAction SilentlyContinue) {
  throw "A porta $ApiPort ja esta em uso. Pare o outro processo ou passe -ApiPort <porta livre>."
}

if (docker ps --all --quiet --filter "name=^$container$") {
  docker start $container | Out-Null
} else {
  docker run --detach --name $container --env POSTGRES_PASSWORD=local --env POSTGRES_DB=evolyn --publish "127.0.0.1:${databasePort}:5432" postgres:18 | Out-Null
}
if ($LASTEXITCODE -ne 0) { throw 'Nao foi possivel iniciar o Postgres local. O Docker Desktop esta aberto?' }

$ready = $false
foreach ($attempt in 1..30) {
  docker exec $container pg_isready --host 127.0.0.1 --username postgres --quiet
  if ($LASTEXITCODE -eq 0) { $ready = $true; break }
  Start-Sleep -Seconds 1
}
if (-not $ready) { throw 'O Postgres local nao respondeu a tempo.' }

$randomBytes = New-Object byte[] 48
$random = [System.Security.Cryptography.RandomNumberGenerator]::Create()
$random.GetBytes($randomBytes)
$random.Dispose()

$env:DATABASE_URL = "postgresql://postgres:local@127.0.0.1:$databasePort/evolyn"
$env:JWT_SECRET = [Convert]::ToBase64String($randomBytes)
$env:PORT = $ApiPort.ToString()
$env:VITE_API_BASE_URL = "http://127.0.0.1:$ApiPort"
$env:PUBLIC_APP_URL = "http://127.0.0.1:$ApiPort"
$origins = foreach ($port in 5173..5185) { "http://localhost:$port"; "http://127.0.0.1:$port" }
$env:CORS_ORIGINS = $origins -join ','
foreach ($name in @('NEON_DATABASE_URL', 'DEV_ADMIN_EMAIL', 'DEV_ADMIN_PASSWORD', 'ABSTRACT_EMAIL_API_KEY', 'GOOGLE_OAUTH_CLIENT_ID', 'GOOGLE_OAUTH_CLIENT_SECRET', 'GOOGLE_TOKEN_ENCRYPTION_KEY', 'VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY', 'VAPID_SUBJECT')) {
  Remove-Item "Env:$name" -ErrorAction SilentlyContinue
}
$env:DOTENV_CONFIG_PATH = Join-Path $repositoryRoot '.qa-sem-env'

Set-Location $repositoryRoot
npm.cmd run db:migrate
if ($LASTEXITCODE -ne 0) { throw 'Falha ao aplicar as migrations no banco de QA.' }

Write-Host 'Abra http://localhost:5173/ (o Vite pode escolher a proxima porta livre) e crie uma conta de teste em /register.'
Write-Host 'Ctrl+C encerra o app; depois rode este script com -Stop para remover o banco.'
npm.cmd run dev
