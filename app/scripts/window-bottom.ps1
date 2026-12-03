param([Parameter(Mandatory=$true)][string]$Hwnd)

Add-Type @"
using System;
using System.Text;
using System.Runtime.InteropServices;
public class PixelWin {
  [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr hWnd, IntPtr after, int x, int y, int cx, int cy, uint flags);
  [DllImport("user32.dll", EntryPoint="GetWindowLongPtr")] public static extern IntPtr GetWindowLongPtr(IntPtr hWnd, int index);
  [DllImport("user32.dll", EntryPoint="SetWindowLongPtr")] public static extern IntPtr SetWindowLongPtr(IntPtr hWnd, int index, IntPtr value);
  [DllImport("user32.dll")] public static extern IntPtr GetTopWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern IntPtr GetWindow(IntPtr h, uint cmd);
  [DllImport("user32.dll")] public static extern int GetClassName(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);
}
"@

$h = [IntPtr]([long]$Hwnd)
if ($h -eq [IntPtr]::Zero) { exit 1 }

$GWL_EXSTYLE = -20
$WS_EX_TOOLWINDOW = 0x80
$SWP_NOSIZE = 0x1
$SWP_NOMOVE = 0x2
$SWP_NOACTIVATE = 0x10
$GW_HWNDNEXT = 2
$skip = @('Progman', 'WorkerW', 'Shell_TrayWnd', 'Shell_SecondaryTrayWnd', 'Windows.UI.Core.CoreWindow')

try {
  $ex = [PixelWin]::GetWindowLongPtr($h, $GWL_EXSTYLE).ToInt64()
  if (($ex -band $WS_EX_TOOLWINDOW) -eq 0) {
    [void][PixelWin]::SetWindowLongPtr($h, $GWL_EXSTYLE, [IntPtr]($ex -bor $WS_EX_TOOLWINDOW))
  }

  # Cari jendela normal paling bawah (di atas wallpaper). Widget disisipkan
  # tepat di bawahnya, sehingga tetap di atas desktop tapi di bawah semua
  # jendela aplikasi. HWND_BOTTOM polos akan menaruhnya di bawah wallpaper.
  $after = [IntPtr]::Zero
  $cur = [PixelWin]::GetTopWindow([IntPtr]::Zero)
  $guard = 0
  while ($cur -ne [IntPtr]::Zero -and $guard -lt 500) {
    $guard++
    if ($cur -ne $h -and [PixelWin]::IsWindowVisible($cur)) {
      $cb = New-Object System.Text.StringBuilder 256
      [void][PixelWin]::GetClassName($cur, $cb, 256)
      if ($skip -notcontains $cb.ToString()) { $after = $cur }
    }
    $cur = [PixelWin]::GetWindow($cur, $GW_HWNDNEXT)
  }

  [void][PixelWin]::SetWindowPos($h, $after, 0, 0, 0, 0, ($SWP_NOSIZE -bor $SWP_NOMOVE -bor $SWP_NOACTIVATE))
} catch { exit 1 }
