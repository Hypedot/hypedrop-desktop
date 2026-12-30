# Watches the screen during an update: every window, every process start, and how much of the backdrop shows.
param([string]$Out, [string]$StopFile)
Add-Type -ReferencedAssemblies System.Windows.Forms, System.Drawing -TypeDefinition @'
using System; using System.Collections.Generic; using System.Diagnostics; using System.Drawing; using System.Drawing.Imaging;
using System.IO; using System.Runtime.InteropServices; using System.Text; using System.Windows.Forms;
public static class Watch {
  [StructLayout(LayoutKind.Sequential)] struct RECT { public int L, T, R, B; }
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)] struct PE { public uint size, usage, pid; public IntPtr heap; public uint module, threads, parent; public int pri; public uint flags; [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 260)] public string exe; }
  delegate bool Each(IntPtr h, IntPtr p);
  [DllImport("user32")] static extern bool EnumWindows(Each e, IntPtr p);
  [DllImport("user32")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32")] static extern bool GetWindowRect(IntPtr h, out RECT r);
  [DllImport("user32")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32")] static extern bool SetProcessDPIAware();
  [DllImport("dwmapi")] static extern int DwmGetWindowAttribute(IntPtr h, int a, out int v, int s);
  [DllImport("kernel32")] static extern IntPtr CreateToolhelp32Snapshot(uint f, uint p);
  [DllImport("kernel32", CharSet = CharSet.Unicode)] static extern bool Process32FirstW(IntPtr s, ref PE e);
  [DllImport("kernel32", CharSet = CharSet.Unicode)] static extern bool Process32NextW(IntPtr s, ref PE e);
  [DllImport("kernel32")] static extern bool CloseHandle(IntPtr h);
  static Dictionary<uint, PE> Processes() {
    var all = new Dictionary<uint, PE>(); var s = CreateToolhelp32Snapshot(2, 0); var e = new PE(); e.size = (uint)Marshal.SizeOf(typeof(PE));
    if (Process32FirstW(s, ref e)) do { all[e.pid] = e; } while (Process32NextW(s, ref e));
    CloseHandle(s); return all;
  }
  public static void Run(string dir, string stop) {
    SetProcessDPIAware();
    var work = Screen.PrimaryScreen.WorkingArea; int W = 640, H = 400;
    var area = new Rectangle(work.X + (work.Width - W) / 2, work.Y + (work.Height - H) / 2, W, H);
    var back = new Form { FormBorderStyle = FormBorderStyle.None, WindowState = FormWindowState.Maximized, BackColor = Color.White, ShowInTaskbar = false, Text = "backdrop" };
    back.Show(); Application.DoEvents();
    var self = (uint)Process.GetCurrentProcess().Id; var log = new StreamWriter(Path.Combine(dir, "watch.tsv")) { AutoFlush = true };
    var clock = Stopwatch.StartNew(); var windows = new Dictionary<IntPtr, string>(); var known = Processes(); int shown = -1; long frame = -1000, scan = -1000; var procs = known;
    Action<string> say = text => log.WriteLine(clock.ElapsedMilliseconds + "\t" + text);
    say("area\t" + area);
    using (var shot = new Bitmap(W, H, PixelFormat.Format32bppRgb)) using (var g = Graphics.FromImage(shot))
    while (!File.Exists(stop)) {
      Application.DoEvents();
      if (clock.ElapsedMilliseconds - scan > 60) {
        scan = clock.ElapsedMilliseconds; procs = Processes();
        foreach (var p in procs) if (!known.ContainsKey(p.Key)) {
          PE parent; var from = procs.TryGetValue(p.Value.parent, out parent) ? parent.exe : "?";
          known[p.Key] = p.Value; say("process\t" + p.Value.exe + "\tfrom " + from);
        }
      }
      var now = new Dictionary<IntPtr, string>();
      EnumWindows((h, _) => {
        if (!IsWindowVisible(h)) return true; uint pid; GetWindowThreadProcessId(h, out pid); if (pid == self) return true;
        int cloaked; DwmGetWindowAttribute(h, 14, out cloaked, 4); if (cloaked != 0) return true;
        RECT r; GetWindowRect(h, out r); if (r.R - r.L < 2 || r.B - r.T < 2) return true;
        PE p; var name = procs.TryGetValue(pid, out p) ? p.exe : "pid" + pid; if (name == "explorer.exe") return true;
        var s = new StringBuilder(200); GetWindowText(h, s, 200);
        now[h] = name + "\t" + (r.R - r.L) + "x" + (r.B - r.T) + "+" + r.L + "+" + r.T + "\t" + s; return true;
      }, IntPtr.Zero);
      foreach (var w in now) { string old; if (!windows.TryGetValue(w.Key, out old)) say("open\t" + w.Value); else if (old != w.Value) say("change\t" + w.Value); }
      foreach (var w in windows) if (!now.ContainsKey(w.Key)) say("close\t" + w.Value);
      windows = now;
      try { g.CopyFromScreen(area.Location, Point.Empty, area.Size); } catch { continue; }
      int white = 0; for (int y = 10; y < H; y += 20) for (int x = 10; x < W; x += 20) { var c = shot.GetPixel(x, y); if (c.R > 230 && c.G > 230 && c.B > 230) white++; }
      white = white * 100 / 640;
      if (white != shown) { say("backdrop\t" + white); }
      if (white != shown && Math.Abs(white - shown) > 8 || clock.ElapsedMilliseconds - frame > 250) { frame = clock.ElapsedMilliseconds; shot.Save(Path.Combine(dir, frame.ToString("000000") + ".jpg"), ImageFormat.Jpeg); }
      shown = white;
    }
    say("end"); log.Close(); back.Close();
  }
}
'@
[Watch]::Run($Out, $StopFile)
