# Runs in the player's own session and notes every change of the app's visible windows.
Add-Type @'
using System; using System.Text; using System.Runtime.InteropServices; using System.Collections.Generic;
public class W { delegate bool P(IntPtr h, IntPtr l);
[DllImport("user32.dll")] static extern bool EnumWindows(P p, IntPtr l);
[DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
[DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint p);
[DllImport("user32.dll",CharSet=CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
[StructLayout(LayoutKind.Sequential)] public struct R { public int l,t,r,b; }
[DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h, out R r);
public static List<string> All(){ var o=new List<string>(); EnumWindows((h,l)=>{ if(IsWindowVisible(h)){ uint p; GetWindowThreadProcessId(h,out p); var s=new StringBuilder(200); GetWindowText(h,s,200); R r; GetWindowRect(h,out r); o.Add(p+"|"+s+"|"+(r.r-r.l)+"x"+(r.b-r.t)); } return true; }, IntPtr.Zero); return o; } }
'@
$file = "C:\Users\Public\windows-$env:USERNAME.txt"; $last = ''
while ($true) {
  $names = @{}; Get-Process HypeDrop, Bragbolt, *-Setup* -ErrorAction SilentlyContinue | ForEach-Object { $names[[string]$_.Id] = $_.ProcessName }
  $now = ([W]::All() | ForEach-Object { $p = $_.Split('|'); if ($names[$p[0]] -and $p[2] -ne '0x0') { "$($names[$p[0]]) $($p[0]) '$($p[1])' $($p[2])" } }) -join '; '
  if ($now -ne $last) { Add-Content $file ("{0}`t{1}" -f [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds(), $(if ($now) { $now } else { '(nothing visible)' })); $last = $now }
  Start-Sleep -Milliseconds 200
}
