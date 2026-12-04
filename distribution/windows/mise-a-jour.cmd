@echo off
rem Mise a jour hebdomadaire de Mealio (tache planifiee du dimanche soir).
set "MEALIO_DONNEES=%LOCALAPPDATA%\Mealio\data"
if not exist "%MEALIO_DONNEES%" mkdir "%MEALIO_DONNEES%"
"%~dp0bun.exe" "%~dp0actualiser.js" >> "%LOCALAPPDATA%\Mealio\actualisation.log" 2>&1
