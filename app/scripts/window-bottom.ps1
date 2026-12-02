param([Parameter(Mandatory=$true)][string]$Hwnd)

Add-Type @"
using System;
using System.Runtime.InteropServices;
public class PixelWin {
  [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr hWnd, IntPtr after, int x, int y, int cx, int cy, uint flags);
  [DllImport("user32.dll", EntryPoint="GetWindowLongPtr")] public static extern IntPtr GetWindowLongPtr(IntPtr hWnd, int index);
  [DllImport("user32.dll", EntryPoint="SetWindowLongPtr")] public static extern IntPtr SetWindowLongPtr(IntPtr hWnd, int index, IntPtr value);
}
"@

$h = [IntPtr]([long]$Hwnd)
if ($h -eq [IntPtr]::Zero) { exit 1 }

$GWL_EXSTYLE = -20
$WS_EX_TOOLWINDOW = 0x80
$HWND_BOTTOM = [IntPtr]1
$SWP_NOSIZE = 0x1
$SWP_NOMOVE = 0x2
$SWP_NOACTIVATE = 0x10

try {
  $ex = [PixelWin]::GetWindowLongPtr($h, $GWL_EXSTYLE).ToInt64()
  if (($ex -band $WS_EX_TOOLWINDOW) -eq 0) {
    [void][PixelWin]::SetWindowLongPtr($h, $GWL_EXSTYLE, [IntPtr]($ex -bor $WS_EX_TOOLWINDOW))
  }
  [void][PixelWin]::SetWindowPos($h, $HWND_BOTTOM, 0, 0, 0, 0, ($SWP_NOSIZE -bor $SWP_NOMOVE -bor $SWP_NOACTIVATE))
} catch { exit 1 }
