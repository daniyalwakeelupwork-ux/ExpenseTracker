<#
  Enables a single-node replica set on the local MongoDB Windows service.
  Prisma requires a replica set to write to MongoDB.

  Run ONCE from an *Administrator* PowerShell in the project folder:
      powershell -ExecutionPolicy Bypass -File scripts\enable-mongodb-replica-set.ps1

  What it does:
    1. Backs up mongod.cfg next to the original (mongod.cfg.bak-<timestamp>).
    2. Adds "replication: replSetName: rs0" if no replication section exists.
    3. Restarts the MongoDB service.
    4. Initialises the replica set (node scripts/init-replica-set.mjs).
  Existing databases and data are untouched.
#>
$ErrorActionPreference = "Stop"

$isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole(
  [Security.Principal.WindowsBuiltInRole]::Administrator)
if (-not $isAdmin) { throw "Please run this script from an Administrator PowerShell." }

$service = Get-CimInstance Win32_Service -Filter "Name='MongoDB'"
if (-not $service) { throw "The MongoDB Windows service was not found. Install MongoDB Community Server first." }

# Find the config file from the service command line (--config "...").
if ($service.PathName -match '--config\s+"?([^"]+?\.cfg)"?(\s|$)') { $cfg = $Matches[1] }
else { throw "Could not find the mongod.cfg path in the service command line: $($service.PathName)" }
Write-Host "Config file: $cfg"

$content = Get-Content -Raw -Path $cfg
if ($content -match '(?m)^\s*replication\s*:') {
  Write-Host "A replication section already exists; leaving mongod.cfg unchanged."
} else {
  $backup = "$cfg.bak-$(Get-Date -Format yyyyMMddHHmmss)"
  Copy-Item $cfg $backup
  Write-Host "Backup written to $backup"
  $content = $content -replace '(?m)^#replication:\s*$', ''
  $content = $content.TrimEnd() + "`r`n`r`nreplication:`r`n  replSetName: rs0`r`n"
  Set-Content -Path $cfg -Value $content -Encoding ascii
  Write-Host "Added replication.replSetName = rs0"
}

Write-Host "Restarting the MongoDB service..."
Restart-Service -Name MongoDB
Start-Sleep -Seconds 3

node "$PSScriptRoot\init-replica-set.mjs" "mongodb://127.0.0.1:27017"
Write-Host "Done. Use DATABASE_URL=mongodb://127.0.0.1:27017/expense-tracker?replicaSet=rs0&directConnection=true"
