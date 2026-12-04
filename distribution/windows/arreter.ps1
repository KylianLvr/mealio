# Arrête Mealio s'il tourne (utilisé par l'installateur et le désinstallateur).
$dossier = Split-Path -Parent $MyInvocation.MyCommand.Path
Get-CimInstance Win32_Process -Filter "Name = 'bun.exe'" -ErrorAction SilentlyContinue |
  Where-Object { $_.ExecutablePath -like "$dossier*" } |
  ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
