# Installateur de Mealio pour Windows.
# Ce que fait ce script :
#   1. installe Bun (le moteur qui fait tourner Mealio) s'il n'est pas déjà là ;
#   2. copie Mealio dans %LOCALAPPDATA%\Mealio (tes données sont gardées lors d'une mise à jour) ;
#   3. crée l'icône « Mealio » sur le bureau ;
#   4. lance Mealio.
$ErrorActionPreference = 'Stop'
$source = Split-Path -Parent $MyInvocation.MyCommand.Path
$dest = Join-Path $env:LOCALAPPDATA 'Mealio'

Write-Host ''
Write-Host '=== Installation de Mealio ===' -ForegroundColor Green
Write-Host ''

# 1. Bun
$bun = Join-Path $env:USERPROFILE '.bun\bin\bun.exe'
if (-not (Test-Path $bun)) {
  $commande = Get-Command bun -ErrorAction SilentlyContinue
  if ($commande) { $bun = $commande.Source }
}
if (-not (Test-Path $bun)) {
  Write-Host 'Installation de Bun (site officiel bun.sh)...'
  powershell -NoProfile -ExecutionPolicy Bypass -Command "irm bun.sh/install.ps1 | iex"
  $bun = Join-Path $env:USERPROFILE '.bun\bin\bun.exe'
  if (-not (Test-Path $bun)) {
    Write-Host 'Bun n''a pas pu être installé. Va sur https://bun.sh pour l''installer à la main, puis relance cet installateur.' -ForegroundColor Red
    Read-Host 'Appuie sur Entrée pour fermer'
    exit 1
  }
}
Write-Host "Bun : $bun"

# Mise à jour : si Mealio tourne, on l'arrête d'abord (Windows bloque les fichiers utilisés).
Get-CimInstance Win32_Process -Filter "Name = 'bun.exe'" -ErrorAction SilentlyContinue |
  Where-Object { $_.CommandLine -like '*app\server\index.mjs*' } |
  ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
Start-Sleep -Seconds 1

# 2. Copie de Mealio (le dossier « data », qui contient tes menus, n'est jamais effacé)
New-Item -ItemType Directory -Force -Path $dest | Out-Null
$app = Join-Path $dest 'app'
if (Test-Path $app) { Remove-Item -Recurse -Force $app }
Copy-Item -Recurse -Force (Join-Path $source 'app') $app
Copy-Item -Force (Join-Path $source 'lancer.ps1') (Join-Path $dest 'lancer.ps1')
Copy-Item -Force (Join-Path $source 'icone.ico') (Join-Path $dest 'icone.ico') -ErrorAction SilentlyContinue
Set-Content -Path (Join-Path $dest 'bun.txt') -Value $bun -Encoding UTF8
Write-Host "Mealio copié dans $dest"

# 3. Icône sur le bureau
$bureau = [Environment]::GetFolderPath('Desktop')
$raccourci = (New-Object -ComObject WScript.Shell).CreateShortcut((Join-Path $bureau 'Mealio.lnk'))
$raccourci.TargetPath = 'powershell.exe'
$raccourci.Arguments = "-NoProfile -ExecutionPolicy Bypass -WindowStyle Minimized -File `"$(Join-Path $dest 'lancer.ps1')`""
$raccourci.WorkingDirectory = $dest
if (Test-Path (Join-Path $dest 'icone.ico')) { $raccourci.IconLocation = Join-Path $dest 'icone.ico' }
$raccourci.Description = 'Mealio : menus de la semaine et liste de courses'
$raccourci.Save()
Write-Host 'Icône « Mealio » créée sur le bureau.'

# 4. Premier lancement
Write-Host ''
Write-Host 'Installation terminée. Mealio va s''ouvrir dans ton navigateur.' -ForegroundColor Green
Write-Host 'La toute première fois, il lit les recettes et les prix : compte quelques minutes.'
Start-Process powershell.exe -ArgumentList "-NoProfile -ExecutionPolicy Bypass -WindowStyle Minimized -File `"$(Join-Path $dest 'lancer.ps1')`"" -WorkingDirectory $dest
Start-Sleep -Seconds 3
