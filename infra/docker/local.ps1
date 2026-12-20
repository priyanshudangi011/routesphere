param([switch]$Create, [switch]$Start)

$routeRoot = Resolve-Path (Join-Path $PSScriptRoot '../..')
$routeConfig = Join-Path $routeRoot '.env'
function New-RouteSecret {
  [Convert]::ToHexString([Security.Cryptography.RandomNumberGenerator]::GetBytes(32)).ToLowerInvariant()
}
if ($Create -and !(Test-Path -LiteralPath $routeConfig)) {
  $routeDb = New-RouteSecret
  @(
    "ROUTESPHERE_DB_PASSWORD=$routeDb",
    "DATABASE_URL=postgresql://routesphere:${routeDb}@127.0.0.1:5440/routesphere?schema=public",
    "ROUTESPHERE_JWT_SECRET=$(New-RouteSecret)",
    "ROUTESPHERE_SEED_PASSWORD=$(New-RouteSecret)",
    "ROUTESPHERE_DEMO_ENABLED=1",
    "ROUTESPHERE_WEB_ORIGIN=http://localhost:3310",
    "ROUTESPHERE_OPTIMIZER_URL=http://127.0.0.1:8310"
  ) | Set-Content -LiteralPath $routeConfig
}
if (!(Test-Path -LiteralPath $routeConfig)) { throw 'Initialize the dedicated RouteSphere environment first.' }
foreach ($routeLine in (Get-Content -LiteralPath $routeConfig)) {
  if ($routeLine -match '^([A-Z_]+)=(.*)$') {
    [Environment]::SetEnvironmentVariable($Matches[1],$Matches[2],'Process')
  }
}
$routeDbUri = [Uri]$env:DATABASE_URL
if ($routeDbUri.AbsolutePath -ne '/routesphere' -or $routeDbUri.Port -ne 5440 -or $routeDbUri.Host -ne '127.0.0.1') {
  throw 'This launcher may target only the dedicated loopback RouteSphere database.'
}
if ($Start) {
  docker compose -f (Join-Path $PSScriptRoot 'compose.yml') up -d --wait --wait-timeout 60
  if ($LASTEXITCODE -ne 0) { throw 'RouteSphere database or Redis did not become healthy.' }
}
