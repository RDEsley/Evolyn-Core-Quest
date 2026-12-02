param(
  [switch]$Stop,
  [ValidateRange(1024, 65535)][int]$ApiPort = 3001
)

$ErrorActionPreference = 'Continue'
$repositoryRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$qaRoot = Join-Path $env:LOCALAPPDATA 'Evolyn\QA\main-20260923'
$supabaseRoot = Join-Path $qaRoot 'supabase'
$migrationsRoot = Join-Path $supabaseRoot 'migrations'
$projectId = 'evolyn-main-qa-20260923'

function Invoke-Supabase([string[]]$Arguments) {
  $output = & npx.cmd --yes supabase@2.117.0 @Arguments 2>&1
  return @{ ExitCode = $LASTEXITCODE; Output = @($output | ForEach-Object { $_.ToString() }) }
}

function Show-SafeSupabaseErrors([string[]]$Lines) {
  $Lines |
    Where-Object { $_ -match '(?i)error|failed|exception|stopping|legacy' } |
    Select-Object -Last 25 |
    ForEach-Object {
      $_ -replace '(?i)(anon|service.?role|jwt|secret|token|password)([_ -]?key)?(\s*[:=]\s*)[^,\s"]+', '$1$2$3<redacted>' `
         -replace 'eyJ[A-Za-z0-9_.-]+', '<redacted>'
    }
}

if ($Stop) {
  if (-not (Test-Path -LiteralPath $supabaseRoot)) {
    throw "Local QA project not found at $supabaseRoot"
  }
  $stopResult = Invoke-Supabase @('stop', '--workdir', $qaRoot)
  if ($stopResult.ExitCode -ne 0) {
    Show-SafeSupabaseErrors $stopResult.Output
    throw 'Could not stop the isolated local QA project.'
  }
  Write-Host 'Stopped only the isolated Evolyn local QA Supabase project.'
  exit 0
}

if (-not (Test-Path -LiteralPath (Join-Path $supabaseRoot 'config.toml'))) {
  New-Item -ItemType Directory -Path $migrationsRoot -Force | Out-Null
  Copy-Item -LiteralPath (Join-Path $repositoryRoot 'supabase/config.toml') -Destination (Join-Path $supabaseRoot 'config.toml')

  $configPath = Join-Path $supabaseRoot 'config.toml'
  $config = [System.IO.File]::ReadAllText($configPath)
  $config = $config -replace '(?m)^project_id\s*=\s*"[^"]+"', "project_id = `"$projectId`""
  $config = $config -replace '(?m)^port\s*=\s*54321$', 'port = 56321'
  $config = $config -replace '(?m)^port\s*=\s*54322$', 'port = 56322'
  $config = $config -replace '(?m)^shadow_port\s*=\s*54320$', 'shadow_port = 56320'
  $config = $config -replace '(?m)^port\s*=\s*54323$', 'port = 56323'
  $config = $config -replace '(?m)^port\s*=\s*54324$', 'port = 56324'
  $config = $config -replace '(?m)^port\s*=\s*54327$', 'port = 56327'

  $seedHeader = $config.IndexOf('[db.seed]', [StringComparison]::Ordinal)
  if ($seedHeader -lt 0) { throw 'Could not find the local database seed configuration.' }
  $nextSection = $config.IndexOf("`n[", $seedHeader + 1, [StringComparison]::Ordinal)
  if ($nextSection -lt 0) { $nextSection = $config.Length }
  $seedSection = $config.Substring($seedHeader, $nextSection - $seedHeader)
  $seedSection = $seedSection -replace '(?m)^enabled\s*=\s*true$', 'enabled = false'
  $config = $config.Substring(0, $seedHeader) + $seedSection + $config.Substring($nextSection)
  [System.IO.File]::WriteAllText($configPath, $config, [System.Text.UTF8Encoding]::new($false))

  $sourceMigrations = Join-Path $repositoryRoot 'supabase/migrations'
  Copy-Item -LiteralPath (Join-Path $sourceMigrations '20260620211106_initial_schema.sql') -Destination $migrationsRoot
  Copy-Item -LiteralPath (Join-Path $sourceMigrations '20250627120000_exercise_equipment.sql') -Destination (Join-Path $migrationsRoot '20260620211107_qa_exercise_equipment.sql')
  Copy-Item -LiteralPath (Join-Path $sourceMigrations '20250627130000_remove_xp_bonus_pool.sql') -Destination (Join-Path $migrationsRoot '20260620211108_qa_remove_xp_bonus_pool.sql')
  Get-ChildItem -LiteralPath $sourceMigrations -Filter '*.sql' |
    Where-Object { $_.Name -ge '20260626021937' } |
    Copy-Item -Destination $migrationsRoot

  # QA-only: the remote environment has this helper outside the tracked migration set.
  # Keep the rest of the security migration and guard only the optional function grants.
  $helperPath = Join-Path $migrationsRoot '20260830181638_harden_database_helpers.sql'
  $helperSql = [System.IO.File]::ReadAllText($helperPath)
  $helperMarker = 'alter function public.update_updated_at()'
  $helperIndex = $helperSql.ToLowerInvariant().IndexOf($helperMarker)
  if ($helperIndex -lt 0) { throw 'The local QA hardening overlay could not locate update_updated_at().' }
  $helperTail = $helperSql.Substring($helperIndex)
  $helperPrefix = @'
-- QA-only compatibility for a helper that is provisioned outside tracked migrations remotely.
DO $qa$
BEGIN
  IF to_regprocedure('public.rls_auto_enable()') IS NOT NULL THEN
    EXECUTE 'REVOKE EXECUTE ON FUNCTION public.rls_auto_enable() FROM PUBLIC, anon, authenticated, service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.rls_auto_enable() TO postgres';
  END IF;
END
$qa$;

'@
  [System.IO.File]::WriteAllText($helperPath, $helperPrefix + $helperTail, [System.Text.UTF8Encoding]::new($false))

  # QA-only: repair a missing declaration in the immutable source migration copy.
  $boostPath = Join-Path $migrationsRoot '20260916100000_myplant_boost_economy_v6.sql'
  $boostSql = [System.IO.File]::ReadAllText($boostPath)
  $boostPattern = '(?m)(^  v_plant public\.user_plants%rowtype;\r?\n)(  v_duration integer;)'
  $boostMatches = [regex]::Matches($boostSql, $boostPattern)
  if ($boostMatches.Count -ne 1) { throw 'The local QA MyPlant overlay expected exactly one undeclared v_home variable site.' }
  $boostSql = [regex]::Replace($boostSql, $boostPattern, { param($match) $match.Groups[1].Value + '  v_home jsonb; -- QA-only declaration for source migration compatibility.' + "`n" + $match.Groups[2].Value }, 1)
  [System.IO.File]::WriteAllText($boostPath, $boostSql, [System.Text.UTF8Encoding]::new($false))
  Write-Host "Prepared local-only schema baseline and $((Get-ChildItem -LiteralPath $migrationsRoot -Filter '*.sql').Count) QA migrations. No remote project is linked."
}

if (-not (Test-Path -LiteralPath (Join-Path $qaRoot 'empty.env'))) {
  New-Item -ItemType Directory -Path $qaRoot -Force | Out-Null
  [System.IO.File]::WriteAllText((Join-Path $qaRoot 'empty.env'), '', [System.Text.UTF8Encoding]::new($false))
}

$startResult = Invoke-Supabase @('start', '--workdir', $qaRoot)
if ($startResult.ExitCode -ne 0) {
  Show-SafeSupabaseErrors $startResult.Output
  throw 'Local Supabase QA startup failed. No linked/remote project was used.'
}

# Migrations criadas depois da primeira preparação do QA: copia as novas e aplica só no banco local.
$knownMigrations = @(Get-ChildItem -LiteralPath $migrationsRoot -Filter '*.sql' | ForEach-Object Name)
$newMigrations = @(Get-ChildItem -LiteralPath (Join-Path $repositoryRoot 'supabase/migrations') -Filter '*.sql' |
  Where-Object { $_.Name -ge '20260626021937' -and $knownMigrations -notcontains $_.Name })
if ($newMigrations.Count -gt 0) {
  $newMigrations | Copy-Item -Destination $migrationsRoot
  $upResult = Invoke-Supabase @('migration', 'up', '--workdir', $qaRoot, '--local')
  if ($upResult.ExitCode -ne 0) {
    Show-SafeSupabaseErrors $upResult.Output
    throw 'Could not apply new migrations to the local QA database.'
  }
  Write-Host "Applied $($newMigrations.Count) new migration(s) to the local QA database."
}

$statusResult = Invoke-Supabase @('status', '--workdir', $qaRoot, '-o', 'env')
if ($statusResult.ExitCode -ne 0) {
  Show-SafeSupabaseErrors $statusResult.Output
  throw 'Could not read local QA Supabase status.'
}

$localValues = @{}
foreach ($line in $statusResult.Output) {
  if ($line -match '^([A-Z_]+)=(.*)$') { $localValues[$Matches[1]] = $Matches[2].Trim('"') }
}
if (-not $localValues.API_URL -or -not $localValues.SERVICE_ROLE_KEY) {
  throw 'Local QA API URL or service role key is missing.'
}

# Se outra API (por exemplo `npm run dev` com o .env de produção) já ocupa a porta, o app de QA
# falaria com ela e criaria contas de teste no banco errado. Pare antes disso.
if (Get-NetTCPConnection -LocalPort $ApiPort -State Listen -ErrorAction SilentlyContinue) {
  throw "Port $ApiPort is already in use by another process. Stop it or pass -ApiPort <free port>."
}

$randomBytes = New-Object byte[] 48
$random = [System.Security.Cryptography.RandomNumberGenerator]::Create()
$random.GetBytes($randomBytes)
$random.Dispose()
$env:DOTENV_CONFIG_PATH = Join-Path $qaRoot 'empty.env'
$env:SUPABASE_URL = $localValues.API_URL
$env:SUPABASE_SERVICE_ROLE_KEY = $localValues.SERVICE_ROLE_KEY
$env:JWT_SECRET = [Convert]::ToBase64String($randomBytes)
$env:PORT = $ApiPort.ToString()
$env:VITE_API_BASE_URL = "http://127.0.0.1:$ApiPort"
$origins = foreach ($port in 5173..5185) { "http://localhost:$port"; "http://127.0.0.1:$port" }
$env:CORS_ORIGINS = $origins -join ','
$env:NODE_ENV = 'production'
foreach ($name in @('DEV_ADMIN_EMAIL', 'DEV_ADMIN_PASSWORD', 'ABSTRACT_EMAIL_API_KEY', 'GOOGLE_OAUTH_CLIENT_ID', 'GOOGLE_OAUTH_CLIENT_SECRET', 'GOOGLE_TOKEN_ENCRYPTION_KEY', 'VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY', 'VAPID_SUBJECT')) {
  Remove-Item "Env:$name" -ErrorAction SilentlyContinue
}

$seedResult = & npm.cmd run seed --prefix server 2>&1
if ($LASTEXITCODE -ne 0) {
  $seedResult | Where-Object { $_ -match '(?i)error|failed|total|conectado' } | Select-Object -Last 20
  throw 'Local QA catalog seed failed.'
}
Write-Host 'Seeded local exercise and preset catalogs only; no QA or demo user was created.'

$env:NODE_ENV = 'development'
Write-Host "Opening local Evolyn at http://localhost:5173/ (Vite may select the next free port)."
Write-Host 'Register a synthetic account through /register and finish onboarding; no token is fabricated.'
Write-Host "Stop the app with Ctrl+C, then stop this local database with: powershell -ExecutionPolicy Bypass -File `"$($MyInvocation.MyCommand.Path)`" -Stop"
& npm.cmd run dev
