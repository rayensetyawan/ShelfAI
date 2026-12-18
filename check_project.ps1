<# Run the model integrity check, module tests, and integrated smoke test. #>
$ErrorActionPreference = "Stop"
$root = $PSScriptRoot
$script:failedChecks = @()
$backendPython = Join-Path $root "02_Ryan_Backend/.venv/Scripts/python.exe"
$modelPython = Join-Path $root "01_Keanu_AI_Dataset_Training/.venv/Scripts/python.exe"

function Invoke-Checked($label, $program, [string[]]$arguments) {
    Write-Host "`n== $label ==" -ForegroundColor Cyan
    & $program @arguments
    if ($LASTEXITCODE -ne 0) {
        Write-Warning "$label failed (exit $LASTEXITCODE)"
        $script:failedChecks += $label
    }
}

if (-not (Test-Path $backendPython)) { throw "Missing backend environment: $backendPython" }
if (-not (Test-Path $modelPython)) { throw "Missing model environment: $modelPython" }

Push-Location $root
try {
    Invoke-Checked "Model integrity" $modelPython @("01_Keanu_AI_Dataset_Training/training/check_rebuild.py")
    Invoke-Checked "Backend tests" $backendPython @("-m", "pytest", "-q", "02_Ryan_Backend/tests")
    Invoke-Checked "Analytics tests" $backendPython @("-m", "pytest", "-q", "03_Bryan_Analytics_Engine/tests")
    Invoke-Checked "Validation tests" $backendPython @("-m", "pytest", "-q", "-p", "no:cacheprovider", "04_Oliver_Testing_Validation/tests")
    Invoke-Checked "App logic tests" "node" @("--test", "--test-isolation=none", "05_Joshua_Mobile_Application/tests/logic.test.js")
    Invoke-Checked "Assemble final project" $backendPython @("06_Final_Integrated_Project/assemble.py")
    Invoke-Checked "Integrated smoke test" $backendPython @("06_Final_Integrated_Project/smoke_test.py")
    if ($script:failedChecks.Count -gt 0) {
        throw "Failed checks: $($script:failedChecks -join ', ')"
    }
    Write-Host "`nAll ShelfAI checks passed." -ForegroundColor Green
}
finally { Pop-Location }
