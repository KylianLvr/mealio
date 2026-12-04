# Lance Mealio et ouvre le navigateur. Laisse cette fenêtre ouverte (réduite)
# pendant que tu utilises Mealio : la fermer arrête le site.
$dossier = Split-Path -Parent $MyInvocation.MyCommand.Path
$adresse = 'http://localhost:3456'
$host.UI.RawUI.WindowTitle = 'Mealio - laisse cette fenetre ouverte pendant l''utilisation'

function Repond {
  try { (Invoke-WebRequest -UseBasicParsing -Uri $adresse -TimeoutSec 2) | Out-Null; return $true } catch { return $false }
}

# Déjà lancé : on ouvre seulement le navigateur.
if (Repond) { Start-Process $adresse; exit 0 }

$bun = (Get-Content (Join-Path $dossier 'bun.txt') -ErrorAction SilentlyContinue | Select-Object -First 1)
if (-not $bun -or -not (Test-Path $bun)) { $bun = Join-Path $env:USERPROFILE '.bun\bin\bun.exe' }

Set-Location $dossier
$env:PORT = '3456'
$env:HOST = '127.0.0.1'
$serveur = Start-Process -FilePath $bun -ArgumentList 'app\server\index.mjs' -WorkingDirectory $dossier -NoNewWindow -PassThru

for ($i = 0; $i -lt 60; $i++) {
  if (Repond) { break }
  Start-Sleep -Milliseconds 500
}
Start-Process $adresse
Write-Host 'Mealio tourne sur' $adresse '- ferme cette fenetre pour l''arreter.'
Wait-Process -Id $serveur.Id
