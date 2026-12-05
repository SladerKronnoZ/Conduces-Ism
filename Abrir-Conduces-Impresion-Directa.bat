@echo off
title Generador Inteligente de Conduces ISM - Impresion Directa

set "URL=https://sladerkronnoz.github.io/Conduces-Ism/"
set "PROFILE=%LOCALAPPDATA%\ISM-Conduces-Kiosk"

if exist "%ProgramFiles%\Google\Chrome\Application\chrome.exe" (
    start "" "%ProgramFiles%\Google\Chrome\Application\chrome.exe" --kiosk-printing --user-data-dir="%PROFILE%" --app="%URL%"
    exit /b
)

if exist "%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe" (
    start "" "%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe" --kiosk-printing --user-data-dir="%PROFILE%" --app="%URL%"
    exit /b
)

if exist "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe" (
    start "" "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe" --kiosk-printing --user-data-dir="%PROFILE%" --app="%URL%"
    exit /b
)

if exist "%ProgramFiles%\Microsoft\Edge\Application\msedge.exe" (
    start "" "%ProgramFiles%\Microsoft\Edge\Application\msedge.exe" --kiosk-printing --user-data-dir="%PROFILE%" --app="%URL%"
    exit /b
)

echo No se encontro Google Chrome ni Microsoft Edge instalado en las rutas estandar.
pause
