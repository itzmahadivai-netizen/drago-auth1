$ErrorActionPreference = "Stop"

$ProjectRoot = (Get-Location).Path
$PackageJson = Join-Path $ProjectRoot "package.json"
$ServerRoot = Join-Path $ProjectRoot "server"
$ServerEntry = Join-Path $ProjectRoot "server.ts"

if (!(Test-Path $PackageJson) -or !(Test-Path $ServerRoot)) {
    throw "DRAGO AUTH project root not detected. Open the folder containing package.json and server/ in VS Code, then run this script again."
}

$Files = @(Get-ChildItem $ServerRoot -Recurse -File -Filter "*.ts")
if (Test-Path $ServerEntry) {
    $Files += Get-Item $ServerEntry
}

$BackupRoot = Join-Path $env:TEMP ("drago-auth-before-vercel-fix-" + (Get-Date -Format "yyyyMMdd-HHmmss"))
New-Item -ItemType Directory -Path $BackupRoot -Force | Out-Null

$Changed = @()
$ImportPattern = '(?m)(?<lead>\bfrom\s*|\bimport\s*(?:\(\s*)?)(?<quote>["''])(?<path>\.{1,2}/[^"''\r\n]+)(?<quote2>["''])'

foreach ($File in $Files) {
    $Original = Get-Content -LiteralPath $File.FullName -Raw -Encoding UTF8
    $Updated = $Original

    # Replace frontend TypeScript aliases used by server-side type imports.
    if ($File.FullName -match '[\\/]server[\\/]') {
        $Updated = $Updated.Replace("'@/src/types'", "'../../src/types/index.js'")
        $Updated = $Updated.Replace('"@/src/types"', '"../../src/types/index.js"')
        $Updated = $Updated.Replace("'@/src/lib/validation'", "'../../src/lib/validation.js'")
        $Updated = $Updated.Replace('"@/src/lib/validation"', '"../../src/lib/validation.js"')
    }

    # Node ESM requires explicit file extensions for relative imports.
    $Updated = [regex]::Replace($Updated, $ImportPattern, {
        param($Match)
        $ImportPath = $Match.Groups["path"].Value

        if ($ImportPath -notmatch '\.(?:js|mjs|cjs|json|node|ts|tsx|jsx)$') {
            $ImportPath = $ImportPath + ".js"
        }

        return $Match.Groups["lead"].Value +
            $Match.Groups["quote"].Value +
            $ImportPath +
            $Match.Groups["quote2"].Value
    })

    if ($Updated -ne $Original) {
       $Relative = $File.FullName.Substring($ProjectRoot.TrimEnd('\').Length).TrimStart('\')
        $BackupPath = Join-Path $BackupRoot $Relative
        $BackupDir = Split-Path -Parent $BackupPath
        New-Item -ItemType Directory -Path $BackupDir -Force | Out-Null
        Copy-Item -LiteralPath $File.FullName -Destination $BackupPath -Force

        Set-Content -LiteralPath $File.FullName -Value $Updated -Encoding UTF8 -NoNewline
        $Changed += $Relative
    }
}

if ($Changed.Count -eq 0) {
    Write-Host "No changes were needed. Relative server imports may already be fixed." -ForegroundColor Yellow
} else {
    Write-Host "`nUpdated files:" -ForegroundColor Green
    $Changed | ForEach-Object { Write-Host "  $_" }
}

Write-Host "`nBackup saved at: $BackupRoot" -ForegroundColor Cyan

Write-Host "`nChecking for remaining extensionless relative imports..." -ForegroundColor Cyan
$Remaining = @()
foreach ($File in $Files) {
    $Text = Get-Content -LiteralPath $File.FullName -Raw -Encoding UTF8
    $Matches = [regex]::Matches($Text, $ImportPattern)
    foreach ($Match in $Matches) {
        $ImportPath = $Match.Groups["path"].Value
        if ($ImportPath -notmatch '\.(?:js|mjs|cjs|json|node|ts|tsx|jsx)$') {
            $Remaining += "$($File.FullName): $ImportPath"
        }
    }
}

if ($Remaining.Count -gt 0) {
    Write-Host "Review these imports manually:" -ForegroundColor Yellow
    $Remaining | ForEach-Object { Write-Host "  $_" }
} else {
    Write-Host "All relative server imports have explicit extensions." -ForegroundColor Green
}

Write-Host "`nNext run these commands:" -ForegroundColor Cyan
Write-Host "  npm run typecheck"
Write-Host "  npm run build"
Write-Host "`nDo not push if either command fails. Send me the complete error output first." -ForegroundColor Yellow
