# Requires Docker Desktop. The test database has no network and is disposable.
$ErrorActionPreference = 'Stop'
$container = "dq-test-" + [guid]::NewGuid().ToString('N')
$database = Split-Path $PSScriptRoot
docker run --rm -d --network none --name $container -e POSTGRES_PASSWORD=local-test-only postgres:17-alpine -c wal_level=logical
if ($LASTEXITCODE) { throw "Could not start PostgreSQL" }
try {
  for ($i = 0; $i -lt 30; $i++) {
    docker exec $container pg_isready -h 127.0.0.1 -U postgres -q
    if ($LASTEXITCODE -eq 0) { break }
    Start-Sleep -Seconds 1
  }
  foreach ($file in 'tests/local_only','01_tables','02_queue','03_admin','04_demo','05_assignments','07_archive','tests/checks') {
    Get-Content "$database/$file.sql" | docker exec -i $container psql -X -q -v ON_ERROR_STOP=1 -U postgres
    if ($LASTEXITCODE) { throw "Failed $file" }
  }
  (Get-Content -Raw "$PSScriptRoot/concurrency.sh").Replace("`r","") | docker exec -i $container sh -s
  if ($LASTEXITCODE) { throw "Concurrency test failed" }
} finally {
  docker stop $container | Out-Null
}
