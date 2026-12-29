# Runs a program at below-normal priority and waits for it, so it does not disturb a game running on this PC.
# usage: powershell -NoProfile -ExecutionPolicy Bypass -File bling-of-the-damned/tools/run.ps1 <exe> <args...>
$exe = $args[0]
$rest = @()
if ($args.Count -gt 1) { $rest = $args[1..($args.Count - 1)] | ForEach-Object { if ($_ -match '\s') { '"' + $_ + '"' } else { $_ } } }
$o = [IO.Path]::GetTempFileName(); $e = [IO.Path]::GetTempFileName()
$p = Start-Process -FilePath $exe -ArgumentList $rest -PassThru -NoNewWindow -RedirectStandardOutput $o -RedirectStandardError $e
$null = $p.Handle
try { $p.PriorityClass = 'BelowNormal' } catch {}
$p.WaitForExit()
Get-Content $o; Get-Content $e
Remove-Item $o, $e -ErrorAction SilentlyContinue
exit $p.ExitCode
