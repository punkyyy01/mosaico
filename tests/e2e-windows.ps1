# Utilidad de la prueba de extremo a extremo: inspecciona y mueve SOLO la ventana del proceso indicado.
param([int]$Id, [ValidateSet('list','minimize','restore','visible','move','rect','f6','menu','size','away','foreground')][string]$Action = 'list', [int]$N = 2, [int]$W = 1400, [int]$Ht = 900)
Add-Type @"
using System; using System.Text; using System.Runtime.InteropServices; using System.Collections.Generic;
public static class C {
 delegate bool EnumProc(IntPtr h, IntPtr l);
 [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
 [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
 [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
 [DllImport("user32.dll")] static extern bool EnumWindows(EnumProc p, IntPtr l);
 [DllImport("user32.dll")] static extern int GetWindowThreadProcessId(IntPtr h, out int pid);
 [DllImport("user32.dll")] static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
 [DllImport("user32.dll")] static extern IntPtr GetWindow(IntPtr h, uint cmd);
 [DllImport("user32.dll")] static extern int GetClassName(IntPtr h, StringBuilder s, int n);
 [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out R r);
 [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);
 [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int cmd);
 [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr h, IntPtr after, int x, int y, int w, int hh, uint f);
 [DllImport("user32.dll")] public static extern bool PostMessage(IntPtr h, uint m, IntPtr w, IntPtr l);
 delegate bool ChildProc(IntPtr h, IntPtr l);
 [DllImport("user32.dll")] static extern bool EnumChildWindows(IntPtr h, ChildProc p, IntPtr l);
 // F6 a la ventana de la pagina situada en la primera anfitriona visible (no usa el teclado global).
 public static void PressF6(IntPtr top) {
   for (IntPtr h = GetWindow(top, 5); h != IntPtr.Zero; h = GetWindow(h, 2)) {
     var s = new StringBuilder(128); GetClassName(h, s, 128);
     if (s.ToString() != "Static" || !IsWindowVisible(h)) continue;
     // Una sola ventana: publicarlo en varias repetiria la pulsacion.
     bool sent = false;
     EnumChildWindows(h, (c, l) => { var n = new StringBuilder(128); GetClassName(c, n, 128);
       if (sent || n.ToString() != "Chrome_WidgetWin_1") return true; sent = true;
       PostMessage(c, 0x100, (IntPtr)0x75, (IntPtr)0x00400001); PostMessage(c, 0x101, (IntPtr)0x75, unchecked((IntPtr)(long)0xC0400001)); return false; }, IntPtr.Zero);
     return;
   }
 }
 [DllImport("user32.dll")] static extern IntPtr FindWindowEx(IntPtr parent, IntPtr after, string cls, string title);
 // Menu emergente abierto por ese proceso; las teclas van a el aunque la app no tenga el primer plano.
 public static IntPtr Menu(int pid) {
   for (IntPtr h = FindWindowEx(IntPtr.Zero, IntPtr.Zero, "#32768", null); h != IntPtr.Zero; h = FindWindowEx(IntPtr.Zero, h, "#32768", null)) {
     int p; GetWindowThreadProcessId(h, out p); if (p == pid && IsWindowVisible(h)) return h;
   }
   return IntPtr.Zero;
 }
 public struct R { public int L, T, Ri, B; }
 // MainWindowHandle no sirve con la ventana oculta: se busca por proceso y titulo.
 public static IntPtr Find(int pid) {
   IntPtr found = IntPtr.Zero;
   EnumWindows((h, l) => { int p; GetWindowThreadProcessId(h, out p); var t = new StringBuilder(64); GetWindowText(h, t, 64); var c = new StringBuilder(128); GetClassName(h, c, 128);
     if (p == pid && t.ToString() == "Mosaico" && c.ToString() == "Tauri Window") { found = h; return false; } return true; }, IntPtr.Zero);
   return found;
 }
 public static List<string> Children(IntPtr top) {
   var list = new List<string>();
   for (IntPtr h = GetWindow(top, 5); h != IntPtr.Zero; h = GetWindow(h, 2)) {
     var s = new StringBuilder(128); GetClassName(h, s, 128); list.Add(s + " visible=" + IsWindowVisible(h));
   }
   return list;
 }
}
"@
[void][C]::SetProcessDPIAware()
$h = [C]::Find($Id)
# Ventana propia de este script, para quitar y devolver la activacion como al alternar de aplicacion.
function Switch-Away {
  Add-Type -AssemblyName System.Windows.Forms
  $f = New-Object System.Windows.Forms.Form; $f.Text = 'otra'; $f.TopMost = $true; $f.Show(); $f.Activate()
  [void][C]::SetForegroundWindow($f.Handle)
  for ($i = 0; $i -lt 15; $i++) { [System.Windows.Forms.Application]::DoEvents(); Start-Sleep -Milliseconds 40 }
  [void][C]::SetForegroundWindow($h)
  Start-Sleep -Milliseconds 200; $f.Close()
}
switch ($Action) {
  'away'     { Switch-Away }
  'foreground' { [C]::GetForegroundWindow() -eq $h }
  'list'     { [C]::Children($h) }
  'minimize' { [void][C]::ShowWindow($h, 6) }
  'restore'  { [void][C]::ShowWindow($h, 9) }
  'visible'  { [C]::IsWindowVisible($h) }
  # N-ésima entrada habilitada o no del menú abierto (los separadores no cuentan).
  'menu'     { $m = [C]::Menu($Id); if ($m -eq [IntPtr]::Zero) { $m = $h }; foreach ($key in (@(0x28) * $N) + 0x0D) { [void][C]::PostMessage($m, 0x100, [IntPtr]$key, [IntPtr]::Zero); Start-Sleep -Milliseconds 120 } }
  'size'     { [void][C]::SetWindowPos($h, [IntPtr]::Zero, 60, 40, $W, $Ht, 0x14) }
  'f6'       { [C]::PressF6($h) }
  'move'     { [void][C]::SetWindowPos($h, [IntPtr]::Zero, 120, 90, 1400, 900, 0x14) }
  'rect'     { $r = New-Object C+R; [void][C]::GetWindowRect($h, [ref]$r); "$($r.L),$($r.T),$($r.Ri - $r.L),$($r.B - $r.T)" }
}
