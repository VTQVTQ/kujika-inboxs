@echo off
setlocal

cd /d "%~dp0"

if not exist "node_modules" (
    echo [build] node_modules not found. Extracting node_modules.tar.xz ...
    if not exist "node_modules.tar.xz" (
        echo [build] ERROR: node_modules.tar.xz not found. Cannot continue.
        exit /b 1
    )
    tar -xf "node_modules.tar.xz"
    if errorlevel 1 (
        echo [build] ERROR: Failed to extract node_modules.tar.xz
        exit /b 1
    )
    echo [build] Extraction complete.
) else (
    echo [build] node_modules already exists. Skipping extraction.
)

echo [build] Running build...
call npm run build
if errorlevel 1 (
    echo [build] ERROR: Build failed.
    exit /b 1
)

echo [build] Build completed successfully.
endlocal
