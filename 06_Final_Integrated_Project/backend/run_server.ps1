<#
.SYNOPSIS
  Starts the ShelfAI backend and prints the URL a phone should use.

.DESCRIPTION
  Works from ANY current folder. Uses this project's own .venv (activated only for this process).

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File .\run_server.ps1
  powershell -ExecutionPolicy Bypass -File .\run_server.ps1 -Port 8080
  powershell -ExecutionPolicy Bypass -File .\run_server.ps1 -HostName 127.0.0.1   # this computer only
#>
param(
    [string]$HostName = "0.0.0.0",   # 0.0.0.0 = reachable from other devices on the network
    [int]$Port = 8000
)

$ProjectRoot = $PSScriptRoot
$VenvDir = Join-Path $ProjectRoot ".venv"
$VenvPython = Join-Path $VenvDir "Scripts\python.exe"

if (-not (Test-Path $VenvPython)) {
    Write-Host "Cannot find $VenvPython" -ForegroundColor Red
    Write-Host "Create it first:  py -3.12 -m venv .venv ; .\.venv\Scripts\python.exe -m pip install -r requirements.txt"
    exit 1
}

# "Activate" the venv for THIS PowerShell process only (same effect as Activate.ps1,
# but it also works when scripts are blocked by the execution policy).
$env:VIRTUAL_ENV = $VenvDir
$env:PATH = (Join-Path $VenvDir "Scripts") + ";" + $env:PATH

# Find this computer's LAN IPv4 address(es)
function Get-LanAddresses {
    $found = @()
    try {
        $found = Get-NetIPAddress -AddressFamily IPv4 -ErrorAction Stop |
            Where-Object { $_.IPAddress -notlike "127.*" -and $_.IPAddress -notlike "169.254.*" } |
            ForEach-Object { [pscustomobject]@{ Name = $_.InterfaceAlias; IP = $_.IPAddress } }
    } catch {
        $found = [System.Net.Dns]::GetHostAddresses([System.Net.Dns]::GetHostName()) |
            Where-Object { $_.AddressFamily -eq "InterNetwork" -and $_.IPAddressToString -notlike "127.*" -and $_.IPAddressToString -notlike "169.254.*" } |
            ForEach-Object { [pscustomobject]@{ Name = "(unknown)"; IP = $_.IPAddressToString } }
    }
    return $found
}

Write-Host ""
Write-Host "ShelfAI backend" -ForegroundColor Cyan
Write-Host "  Project : $ProjectRoot"
Write-Host "  Listening on ${HostName}:$Port"
if ($HostName -eq "0.0.0.0") {
    $addresses = @(Get-LanAddresses)
    if ($addresses.Count -eq 0) {
        Write-Host "  No LAN IPv4 address found. Are you connected to Wi-Fi?" -ForegroundColor Yellow
    } else {
        Write-Host "  Use this URL on the phone (same Wi-Fi!):" -ForegroundColor Green
        foreach ($a in $addresses) {
            Write-Host ("    http://{0}:{1}      ({2})" -f $a.IP, $Port, $a.Name) -ForegroundColor Green
        }
        Write-Host "  API docs page: http://<ip>:$Port/docs"
    }
} else {
    Write-Host "  Only this computer can connect: http://${HostName}:$Port"
}
Write-Host "  Phone cannot connect? See README.md, section 'Phone cannot connect?'"
Write-Host "  Stop the server with Ctrl+C."
Write-Host ""

& $VenvPython -m uvicorn app.main:app --app-dir $ProjectRoot --host $HostName --port $Port
