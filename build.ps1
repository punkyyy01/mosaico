# Compila o prueba Mosaico con el toolchain portatil (no requiere Rust ni MSVC instalados).
param(
    [ValidateSet('build','test','check')][string]$Accion = 'build',
    [string]$Toolchain = (Join-Path (Split-Path $PSScriptRoot -Parent) 'investigacion-gestor-ventanas\toolchain')
)
$ErrorActionPreference = 'Stop'
if (-not (Test-Path "$Toolchain\rust\bin\cargo.exe")) { throw "No se encontro el toolchain en $Toolchain (usa -Toolchain)" }
$env:PATH = "$Toolchain\rust\bin;$Toolchain\llvm-mingw\bin;$env:PATH"
$env:CARGO_HOME = "$PSScriptRoot\.cargo-home"
$env:CARGO_TARGET_DIR = "$PSScriptRoot\build"
$env:CARGO_TARGET_X86_64_PC_WINDOWS_GNULLVM_LINKER = 'x86_64-w64-mingw32-clang'
# Enlaza libunwind estaticamente: el .exe no depende de DLL del toolchain.
$env:RUSTFLAGS = '-C target-feature=+crt-static'

function Invoke-Step([scriptblock]$Command) {
    & $Command
    if ($LASTEXITCODE -ne 0) { throw "Fallo (codigo $LASTEXITCODE): $Command" }
}

Push-Location $PSScriptRoot
try {
    if (-not (Test-Path node_modules)) { Invoke-Step { npm ci } }
    Invoke-Step { npm run build }
    Set-Location src-tauri
    switch ($Accion) {
        'test'  { Invoke-Step { cargo test --release } }
        'check' { Invoke-Step { cargo check --release --features custom-protocol } }
        'build' {
            Invoke-Step { cargo build --release --features custom-protocol }
            $version = (Get-Content "$PSScriptRoot\package.json" -Raw | ConvertFrom-Json).version
            $out = "$PSScriptRoot\release\Mosaico-$version"
            New-Item -ItemType Directory -Force "$out\licencias" | Out-Null
            Copy-Item "$PSScriptRoot\docs\TERCEROS.md" $out -Force
            Copy-Item "$PSScriptRoot\docs\licencias\*" "$out\licencias" -Force
            New-Item -ItemType Directory -Force $out | Out-Null
            Copy-Item "$PSScriptRoot\build\release\mosaico.exe" $out -Force
            $loader = Get-ChildItem "$PSScriptRoot\build\release" -Filter WebView2Loader.dll -Recurse |
                Where-Object { $_.FullName -match 'x64|release\\WebView2Loader' } | Select-Object -First 1
            Copy-Item $loader.FullName $out -Force
            Get-ChildItem $out | Select-Object Name, Length
        }
    }
}
finally { Pop-Location }
