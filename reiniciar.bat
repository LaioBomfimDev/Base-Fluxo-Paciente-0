@echo off
chcp 65001 >nul
echo ========================================
echo   🏥 FluxoPaciente - Reinicio Remoto
echo ========================================
echo.

echo [1] Parando servidor anterior...
pm2 stop fluxo-paciente 2>nul
pm2 delete fluxo-paciente 2>nul
taskkill /F /IM node.exe 2>nul
timeout /t 2 /nobreak >nul

echo [2] Iniciando servidor com PM2...
cd /d C:\Users\m\Documents\FluxoPaciente
pm2 start ecosystem.config.js

echo [3] Verificando status...
timeout /t 3 /nobreak >nul
pm2 status

echo.
echo ========================================
echo   ✅ Servidor reiniciado com sucesso!
echo   📍 Acesse: http://localhost:3000
echo   📺 TV:     http://localhost:3000/tv
echo ========================================
echo.
pause
