# Redimensiona SOLO la ventana del proceso indicado (píxeles físicos).
param([int]$Id, [int]$Width, [int]$Height)
Add-Type @"
using System; using System.Runtime.InteropServices;
public static class S {
 [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
 [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr h, IntPtr after, int x, int y, int w, int hh, uint f);
}
"@
[void][S]::SetProcessDPIAware()
$h = (Get-Process -Id $Id).MainWindowHandle
# HWND_TOPMOST sin activar: la captura debe verse aunque se esté usando otra ventana.
[void][S]::SetWindowPos($h, [IntPtr](-1), 20, 20, $Width, $Height, 0x10)
