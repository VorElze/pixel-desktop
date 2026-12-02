param([Parameter(Mandatory=$true)][ValidateSet('0','1')][string]$Hide)

Add-Type @"
using System;
using System.Runtime.InteropServices;
public class PixelShell {
  [DllImport("user32.dll", CharSet=CharSet.Auto)] public static extern IntPtr FindWindow(string cls, string win);
  [DllImport("user32.dll", CharSet=CharSet.Auto)] public static extern IntPtr FindWindowEx(IntPtr parent, IntPtr child, string cls, string win);
  [DllImport("user32.dll")] public static extern IntPtr SendMessage(IntPtr hWnd, uint msg, IntPtr wParam, IntPtr lParam);
}
"@

$adv = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced'
$want = [int]$Hide
$current = 0
try {
  $v = (Get-ItemProperty -Path $adv -Name HideIcons -ErrorAction Stop).HideIcons
  if ($null -ne $v) { $current = [int]$v }
} catch { $current = 0 }

if ($current -eq $want) { exit 0 }

New-ItemProperty -Path $adv -Name HideIcons -Value $want -PropertyType DWord -Force | Out-Null

$progman = [PixelShell]::FindWindow('Progman', $null)
$view = [PixelShell]::FindWindowEx($progman, [IntPtr]::Zero, 'SHELLDLL_DefView', $null)

if ($view -eq [IntPtr]::Zero) {
  $worker = [IntPtr]::Zero
  do {
    $worker = [PixelShell]::FindWindowEx([IntPtr]::Zero, $worker, 'WorkerW', $null)
    if ($worker -ne [IntPtr]::Zero) {
      $view = [PixelShell]::FindWindowEx($worker, [IntPtr]::Zero, 'SHELLDLL_DefView', $null)
    }
  } while ($worker -ne [IntPtr]::Zero -and $view -eq [IntPtr]::Zero)
}

if ($view -ne [IntPtr]::Zero) {
  # 0x7402 = toggle "Show desktop icons"
  [void][PixelShell]::SendMessage($view, 0x0111, [IntPtr]0x7402, [IntPtr]::Zero)
}
