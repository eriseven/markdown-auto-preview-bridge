param([Parameter(Mandatory=$true)][int]$HostProcessId, [Parameter(Mandatory=$true)][string]$OutputPath)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
Add-Type @'
using System;
using System.Runtime.InteropServices;
public class BridgeCapture {
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int Left, Top, Right, Bottom; }
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] public static extern bool PrintWindow(IntPtr h, IntPtr dc, uint flags);
}
'@
$cursor = $HostProcessId
$handle = [IntPtr]::Zero
for ($depth = 0; $depth -lt 8; $depth++) {
  $proc = Get-Process -Id $cursor
  if ($proc.ProcessName -eq 'Code' -and $proc.MainWindowHandle -ne 0) { $handle = $proc.MainWindowHandle; break }
  $parent = Get-CimInstance Win32_Process -Filter "ProcessId=$cursor"
  if (!$parent -or $parent.ParentProcessId -eq 0) { break }
  $cursor = $parent.ParentProcessId
}
if ($handle -eq [IntPtr]::Zero) { throw 'Owned test-host window was not found' }
$rect = New-Object BridgeCapture+RECT
if (![BridgeCapture]::GetWindowRect($handle, [ref]$rect)) { throw 'Cannot inspect test window bounds' }
$bitmap = New-Object System.Drawing.Bitmap ($rect.Right - $rect.Left), ($rect.Bottom - $rect.Top)
$graphics = [System.Drawing.Graphics]::FromImage($bitmap)
$dc = $graphics.GetHdc()
try { if (![BridgeCapture]::PrintWindow($handle, $dc, 2)) { throw 'PrintWindow failed' } }
finally { $graphics.ReleaseHdc($dc) }
try { $bitmap.Save($OutputPath, [System.Drawing.Imaging.ImageFormat]::Png) }
finally { $graphics.Dispose(); $bitmap.Dispose() }
Write-Output "Captured only owned Code test window PID=$cursor : $OutputPath"
