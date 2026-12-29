# Compila o prueba Mosaico con el toolchain portatil (no requiere Rust ni MSVC instalados).
param(
    [ValidateSet('build','test','check')][string]$Accion = 'build',
    [string]$Toolchain = (Join-Path (Split-Path $PSScriptRoot -Parent) 'investigacion-gestor-ventanas\toolchain')
)
$ErrorActionPreference = 'Stop'
# Sin toolchain portatil se usa el Rust instalado en el sistema (PATH).
if (Test-Path "$Toolchain\rust\bin\cargo.exe") {
    $env:PATH = "$Toolchain\rust\bin;$Toolchain\llvm-mingw\bin;$env:PATH"
    $env:CARGO_HOME = "$PSScriptRoot\.cargo-home"
    $env:CARGO_TARGET_X86_64_PC_WINDOWS_GNULLVM_LINKER = 'x86_64-w64-mingw32-clang'
} elseif (-not (Get-Command cargo -ErrorAction SilentlyContinue)) {
    throw "No se encontro cargo: instala Rust o usa -Toolchain"
}
$env:CARGO_TARGET_DIR = "$PSScriptRoot\build"
# crt-static: el .exe no depende de DLL del toolchain.
# remap-path-prefix: el binario no lleva rutas del equipo que compila.
$env:CARGO_ENCODED_RUSTFLAGS = @('-C', 'target-feature=+crt-static', "--remap-path-prefix=$PSScriptRoot=mosaico") -join [char]0x1f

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
            # Instalador: va despues porque incluye WebView2Loader.dll ya compilado.
            Set-Location $PSScriptRoot
            Invoke-Step { npx tauri build --features custom-protocol --config src-tauri/tauri.installer.conf.json }
            $version = (Get-Content "$PSScriptRoot\package.json" -Raw | ConvertFrom-Json).version
            New-Item -ItemType Directory -Force "$PSScriptRoot\release" | Out-Null
            Copy-Item "$PSScriptRoot\build\release\bundle\nsis\Mosaico_${version}_x64-setup.exe" "$PSScriptRoot\release\Mosaico-Setup-$version.exe" -Force
            $out = "$PSScriptRoot\release\Mosaico-$version"
            New-Item -ItemType Directory -Force "$out\licencias" | Out-Null
            Copy-Item "$PSScriptRoot\docs\TERCEROS.md" $out -Force
            Copy-Item "$PSScriptRoot\docs\licencias\*" "$out\licencias" -Force
            New-Item -ItemType Directory -Force $out | Out-Null
            Copy-Item "$PSScriptRoot\build\release\mosaico.exe" $out -Force
            $loader = Get-ChildItem "$PSScriptRoot\build\release" -Filter WebView2Loader.dll -Recurse |
                Where-Object { $_.FullName -match 'x64|release\\WebView2Loader' } | Select-Object -First 1
            Copy-Item $loader.FullName $out -Force
            Copy-Item "$PSScriptRoot\LICENSE" $out -Force
            Get-ChildItem $out | Select-Object Name, Length
            Get-Item "$PSScriptRoot\release\Mosaico-Setup-$version.exe" | Select-Object Name, Length
        }
    }
}
finally { Pop-Location }
