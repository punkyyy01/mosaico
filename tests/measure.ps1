# Memoria y CPU del árbol de procesos de una instancia (núcleo + WebView2).
param([int]$Id, [int]$CpuSeconds = 20)
$all = Get-CimInstance Win32_Process -Property ProcessId, ParentProcessId, Name, CommandLine
$ids = New-Object System.Collections.Generic.List[int]; $ids.Add($Id)
for ($i = 0; $i -lt $ids.Count; $i++) { $all | Where-Object ParentProcessId -eq $ids[$i] | ForEach-Object { $ids.Add([int]$_.ProcessId) } }
$before = (Get-Process -Id $ids -ErrorAction SilentlyContinue | Measure-Object -Property CPU -Sum).Sum
Start-Sleep -Seconds $CpuSeconds
$after = (Get-Process -Id $ids -ErrorAction SilentlyContinue | Measure-Object -Property CPU -Sum).Sum
$perf = Get-CimInstance Win32_PerfRawData_PerfProc_Process | Where-Object { $ids.Contains([int]$_.IDProcess) }
$rows = foreach ($p in $perf) {
    $cmd = ($all | Where-Object ProcessId -eq $p.IDProcess).CommandLine
    $kind = if ($p.IDProcess -eq $Id) { 'core' } elseif ($cmd -match '--type=([a-z-]+)') { $Matches[1] } else { 'browser' }
    [pscustomobject]@{ kind = $kind; privateWs = [double]$p.WorkingSetPrivate; commit = [double]$p.PrivateBytes }
}
[pscustomobject]@{
    processes = @($rows).Count
    privateWsMB = [math]::Round(($rows | Measure-Object privateWs -Sum).Sum / 1MB)
    commitMB = [math]::Round(($rows | Measure-Object commit -Sum).Sum / 1MB)
    cpuPercentOneCore = [math]::Round(100 * ($after - $before) / $CpuSeconds, 2)
    byKind = ($rows | Group-Object kind | ForEach-Object { "$($_.Name)x$($_.Count)=$([math]::Round((($_.Group | Measure-Object privateWs -Sum).Sum) / 1MB))MB" }) -join ' '
} | ConvertTo-Json -Compress
