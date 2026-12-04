# Lance Mealio (version installée par Mealio-Windows-Setup.exe) et ouvre le navigateur.
# Laisse cette fenêtre ouverte (réduite) pendant l'utilisation : la fermer arrête Mealio.
$dossier = Split-Path -Parent $MyInvocation.MyCommand.Path
$donnees = Join-Path $env:LOCALAPPDATA 'Mealio\data'
$adresse = 'http://localhost:3456'
$host.UI.RawUI.WindowTitle = 'Mealio - laisse cette fenetre ouverte pendant l''utilisation'

function Repond {
  try { (Invoke-WebRequest -UseBasicParsing -Uri $adresse -TimeoutSec 2) | Out-Null; return $true } catch { return $false }
}
if (Repond) { Start-Process $adresse; exit 0 }

New-Item -ItemType Directory -Force -Path $donnees | Out-Null
Set-Location $donnees
$env:MEALIO_DONNEES = $donnees
$env:PORT = '3456'
$env:HOST = '127.0.0.1'
$serveur = Start-Process -FilePath (Join-Path $dossier 'bun.exe') -ArgumentList "`"$(Join-Path $dossier 'site\server\index.mjs')`"" -WorkingDirectory $donnees -NoNewWindow -PassThru
for ($i = 0; $i -lt 60; $i++) { if (Repond) { break }; Start-Sleep -Milliseconds 500 }
Start-Process $adresse
Write-Host 'Mealio tourne sur' $adresse '- ferme cette fenetre pour l''arreter.'
Wait-Process -Id $serveur.Id
