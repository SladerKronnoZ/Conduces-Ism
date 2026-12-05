const KIOSK_BAT_LINES = [
  '@echo off',
  'chcp 65001 >nul',
  'title Generador Inteligente de Conduces ISM - Impresion Directa',
  '',
  'set "URL=https://sladerkronnoz.github.io/Conduces-Ism/"',
  'set "PROFILE=%LOCALAPPDATA%\\ISM-Conduces-Kiosk"',
  '',
  'powershell -NoProfile -ExecutionPolicy Bypass -Command ^',
  '  "$profile = \'%PROFILE%\'; " ^',
  '  "$defDir = Join-Path $profile \'Default\'; " ^',
  '  "New-Item -ItemType Directory -Force -Path $defDir | Out-Null; " ^',
  '  "$dev = (Get-ItemProperty \'HKCU:\\Software\\Microsoft\\Windows NT\\CurrentVersion\\Windows\' -Name Device -ErrorAction SilentlyContinue).Device; " ^',
  '  "$printer = if ($dev) { ($dev -split \',\')[0].Trim() } else { \'\' }; " ^',
  '  "if (-not $printer) { Write-Host \'[AVISO] No se detecto una impresora predeterminada en Windows.\' -ForegroundColor Yellow; Start-Sleep -Seconds 3 } " ^',
  '  "elseif ($printer -match \'PDF|OneNote|XPS|Fax\') { Write-Host (\'[AVISO] Tu impresora predeterminada en Windows es: \' + $printer + \'. Cambiala a tu impresora fisica en Windows para impresion directa.\') -ForegroundColor Yellow; Start-Sleep -Seconds 4 } " ^',
  '  "else { " ^',
  '  "  Write-Host (\'Impresora directa configurada: \' + $printer) -ForegroundColor Green; " ^',
  '  "  $prefPath = Join-Path $defDir \'Preferences\'; " ^',
  '  "  $prefs = New-Object PSObject; " ^',
  '  "  if (Test-Path $prefPath) { try { $loaded = Get-Content $prefPath -Raw | ConvertFrom-Json; if ($loaded) { $prefs = $loaded } } catch {} }; " ^',
  '  "  $appState = (@{ version = 2; recentDestinations = @(@{ id = $printer; origin = \'local\'; account = \'\' }); isHeaderFooterEnabled = $false; isCssBackgroundEnabled = $true; isColorEnabled = $false } | ConvertTo-Json -Compress -Depth 6); " ^',
  '  "  if (-not ($prefs.PSObject.Properties.Name -contains \'printing\')) { $prefs | Add-Member -NotePropertyName \'printing\' -NotePropertyValue (New-Object PSObject) -Force }; " ^',
  '  "  $sticky = New-Object PSObject; $sticky | Add-Member -NotePropertyName \'appState\' -NotePropertyValue $appState -Force; " ^',
  '  "  $prefs.printing | Add-Member -NotePropertyName \'print_preview_sticky_settings\' -NotePropertyValue $sticky -Force; " ^',
  '  "  $prefs | ConvertTo-Json -Depth 15 -Compress | Set-Content -Path $prefPath -Encoding UTF8; " ^',
  '  "}"',
  '',
  'if exist "%ProgramFiles%\\Google\\Chrome\\Application\\chrome.exe" (',
  '    start "" "%ProgramFiles%\\Google\\Chrome\\Application\\chrome.exe" --kiosk-printing --no-first-run --no-default-browser-check --user-data-dir="%PROFILE%" --app="%URL%"',
  '    exit /b',
  ')',
  '',
  'if exist "%ProgramFiles(x86)%\\Google\\Chrome\\Application\\chrome.exe" (',
  '    start "" "%ProgramFiles(x86)%\\Google\\Chrome\\Application\\chrome.exe" --kiosk-printing --no-first-run --no-default-browser-check --user-data-dir="%PROFILE%" --app="%URL%"',
  '    exit /b',
  ')',
  '',
  'if exist "%ProgramFiles(x86)%\\Microsoft\\Edge\\Application\\msedge.exe" (',
  '    start "" "%ProgramFiles(x86)%\\Microsoft\\Edge\\Application\\msedge.exe" --kiosk-printing --no-first-run --no-default-browser-check --user-data-dir="%PROFILE%" --app="%URL%"',
  '    exit /b',
  ')',
  '',
  'if exist "%ProgramFiles%\\Microsoft\\Edge\\Application\\msedge.exe" (',
  '    start "" "%ProgramFiles%\\Microsoft\\Edge\\Application\\msedge.exe" --kiosk-printing --no-first-run --no-default-browser-check --user-data-dir="%PROFILE%" --app="%URL%"',
  '    exit /b',
  ')',
  '',
  'echo No se encontro Google Chrome ni Microsoft Edge instalado en las rutas estandar.',
  'pause',
];

export function downloadDirectPrintLauncher(): void {
  const content = KIOSK_BAT_LINES.join('\r\n') + '\r\n';
  const blob = new Blob([content], { type: 'application/octet-stream' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'Abrir-Conduces-Impresion-Directa.bat';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
