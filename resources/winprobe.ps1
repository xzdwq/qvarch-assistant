# Qvarch Assistant system probe.
# Emits one JSON line per interval: the foreground process and apps currently using the microphone.
# With -Titles 1 the titles of call apps' windows are read (who a call is with) — nothing else of any window.
# With -Keys 1 it also emits {"k":[...],"m":N} lines: the moments of key presses (typing combo) and how far
# the mouse moved since the last line (activity graph). WHICH key was pressed is never read out, stored or
# emitted — only that some key went down; for the mouse only the distance, not where it is.
# Runs without admin rights and without native Node modules.
param([int]$IntervalMs = 2000, [int]$Titles = 0, [int]$Keys = 0)

$ErrorActionPreference = 'SilentlyContinue'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

Add-Type -TypeDefinition @"
using System;
using System.Text;
using System.Runtime.InteropServices;
public static class QaWin {
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  public static string Title(IntPtr h) { var sb = new StringBuilder(512); GetWindowText(h, sb, 512); return sb.ToString(); }
  public delegate bool EnumProc(IntPtr h, IntPtr l);
  [DllImport("user32.dll")] public static extern bool EnumWindows(EnumProc f, IntPtr l);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);
  static readonly System.Text.RegularExpressions.Regex CallApps = new System.Text.RegularExpressions.Regex("teams|zoom|telegram|slack|skype", System.Text.RegularExpressions.RegexOptions.IgnoreCase);
  // visible windows of call apps as "process<TAB>title" — to tell who a call is with (only with -Titles 1)
  public static string[] CallWindows() {
    var list = new System.Collections.Generic.List<string>();
    var names = new System.Collections.Generic.Dictionary<uint, string>();
    EnumWindows((h, l) => {
      if (!IsWindowVisible(h)) return true;
      var t = Title(h);
      if (t.Length == 0) return true;
      uint pid; GetWindowThreadProcessId(h, out pid);
      string n;
      if (!names.TryGetValue(pid, out n)) { try { n = System.Diagnostics.Process.GetProcessById((int)pid).ProcessName; } catch { n = ""; } names[pid] = n; }
      if (CallApps.IsMatch(n)) list.Add(n + "\t" + t);
      return true;
    }, IntPtr.Zero);
    return list.ToArray();
  }
}
"@

if ($Keys -eq 1) {
  # Raw Input (not a keyboard hook): a hidden window is told "a key went down" for every keyboard.
  # Auto-repeat of a held key is not counted. The scan code is used only for that check, in memory.
  Add-Type -ReferencedAssemblies System.Windows.Forms -TypeDefinition @"
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Windows.Forms;
public class QaKeys : NativeWindow {
  [StructLayout(LayoutKind.Sequential)] struct RAWINPUTDEVICE { public ushort UsagePage; public ushort Usage; public uint Flags; public IntPtr Target; }
  [StructLayout(LayoutKind.Sequential)] struct RAWINPUTHEADER { public uint Type; public uint Size; public IntPtr Device; public IntPtr WParam; }
  [StructLayout(LayoutKind.Sequential)] struct RAWKEYBOARD { public ushort MakeCode; public ushort Flags; public ushort Reserved; public ushort VKey; public uint Message; public uint Extra; }
  [DllImport("user32.dll")] static extern bool RegisterRawInputDevices(RAWINPUTDEVICE[] devices, uint count, uint size);
  [DllImport("user32.dll")] static extern uint GetRawInputData(IntPtr hRawInput, uint command, IntPtr data, ref uint size, uint headerSize);
  static readonly object Gate = new object();
  static readonly List<long> Pending = new List<long>();
  // a strong reference: an unreferenced NativeWindow gets collected and its window (and the subscription) dies
  static QaKeys Instance;
  // keys currently held — only to skip auto-repeat; never leaves this process
  readonly HashSet<int> down = new HashSet<int>();

  QaKeys() {
    CreateHandle(new CreateParams());
    var dev = new RAWINPUTDEVICE[1];
    dev[0].UsagePage = 1; dev[0].Usage = 6; dev[0].Flags = 0x100; dev[0].Target = Handle; // keyboard, RIDEV_INPUTSINK
    RegisterRawInputDevices(dev, 1, (uint)Marshal.SizeOf(typeof(RAWINPUTDEVICE)));
  }

  protected override void WndProc(ref Message m) {
    if (m.Msg == 0x00FF) { // WM_INPUT
      uint hs = (uint)Marshal.SizeOf(typeof(RAWINPUTHEADER));
      uint size = 0;
      GetRawInputData(m.LParam, 0x10000003, IntPtr.Zero, ref size, hs);
      if (size > 0) {
        IntPtr buf = Marshal.AllocHGlobal((int)size);
        try {
          if (GetRawInputData(m.LParam, 0x10000003, buf, ref size, hs) == size) {
            var head = (RAWINPUTHEADER)Marshal.PtrToStructure(buf, typeof(RAWINPUTHEADER));
            if (head.Type == 1) {
              var kb = (RAWKEYBOARD)Marshal.PtrToStructure(IntPtr.Add(buf, (int)hs), typeof(RAWKEYBOARD));
              int code = kb.MakeCode | ((kb.Flags & 2) != 0 ? 0x100 : 0);
              if ((kb.Flags & 1) != 0) down.Remove(code);
              else if (down.Add(code)) lock (Gate) Pending.Add(DateTimeOffset.UtcNow.ToUnixTimeMilliseconds());
            }
          }
        } finally { Marshal.FreeHGlobal(buf); }
      }
    }
    base.WndProc(ref m);
  }

  public static long[] Take() { lock (Gate) { var a = Pending.ToArray(); Pending.Clear(); return a; } }

  public static void Start() {
    var t = new System.Threading.Thread(() => { Instance = new QaKeys(); Application.Run(); });
    t.IsBackground = true;
    t.SetApartmentState(System.Threading.ApartmentState.STA);
    t.Start();
  }
}
"@
  [QaKeys]::Start()
}

# Who records right now, as the sound system itself knows (Core Audio): the processes with an active session on a
# recording device - only their names, the sound is never opened. Windows' own journal below may stop being written.
Add-Type -TypeDefinition @"
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
[ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")] class QaDevices {}
[ComImport, InterfaceType(1), Guid("A95664D2-9614-4F35-A746-DE8DB63617E6")] interface IQaDevices { void List(int flow, int mask, out IQaList l); }
[ComImport, InterfaceType(1), Guid("0BD7A1BE-7A1A-44DB-8397-CC5392387B5E")] interface IQaList { void Count(out int n); void Item(int i, out IQaDevice d); }
[ComImport, InterfaceType(1), Guid("D666063F-1587-4E43-81F1-B948E807363F")] interface IQaDevice { void Activate(ref Guid id, int ctx, IntPtr p, [MarshalAs(UnmanagedType.IUnknown)] out object o); }
[ComImport, InterfaceType(1), Guid("77AA99A0-1BD6-484F-8BC7-2C654C9A9B6F")] interface IQaManager { void X1(); void X2(); void Sessions(out IQaSessions s); }
[ComImport, InterfaceType(1), Guid("E2F5BB11-0570-40CA-ACDD-3AA01277DEE8")] interface IQaSessions { void Count(out int n); void Item(int i, [MarshalAs(UnmanagedType.IUnknown)] out object s); }
[ComImport, InterfaceType(1), Guid("BFB7FF88-7239-4FC9-8FA2-07C950BE9C6D")] interface IQaSession { void State(out int s); void X2(); void X3(); void X4(); void X5(); void X6(); void X7(); void X8(); void X9(); void X10(); void X11(); void Pid(out int p); }
public static class QaAudio {
  static void Free(object o) { if (o != null) Marshal.ReleaseComObject(o); }
  // flow: 1 - recording devices, 0 - playing ones
  public static string[] Active(int flow) {
    var names = new List<string>();
    object e = null; IQaList list = null;
    try {
      e = new QaDevices();
      ((IQaDevices)e).List(flow, 1, out list);
      int n; list.Count(out n);
      for (int i = 0; i < n; i++) {
        IQaDevice d = null; object m = null; IQaSessions all = null;
        // (a device pulled out meanwhile: the others are still read)
        try {
          list.Item(i, out d);
          var id = typeof(IQaManager).GUID;
          d.Activate(ref id, 23, IntPtr.Zero, out m);
          ((IQaManager)m).Sessions(out all);
          int c; all.Count(out c);
          for (int k = 0; k < c; k++) {
            object s = null;
            try {
              all.Item(k, out s);
              int state, pid;
              ((IQaSession)s).State(out state);
              if (state != 1) continue;
              ((IQaSession)s).Pid(out pid);
              using (var p = System.Diagnostics.Process.GetProcessById(pid)) if (pid != 0) names.Add(p.ProcessName + ".exe");
            } catch {} finally { Free(s); }
          }
        } catch {} finally { Free(all); Free(m); Free(d); }
      }
    } catch {} finally { Free(list); Free(e); }
    return names.ToArray();
  }
}
"@

$micRoot = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\CapabilityAccessManager\ConsentStore\microphone'

function Get-MicUsers {
  $users = New-Object System.Collections.Generic.List[string]
  $keys = @()
  $keys += Get-ChildItem $micRoot | Where-Object { $_.PSChildName -ne 'NonPackaged' }
  $keys += Get-ChildItem (Join-Path $micRoot 'NonPackaged')
  foreach ($k in $keys) {
    $stop = $k.GetValue('LastUsedTimeStop')
    $start = $k.GetValue('LastUsedTimeStart')
    if ($null -ne $start -and $start -ne 0 -and $stop -eq 0) {
      $name = $k.PSChildName
      if ($name -like '*#*') { $name = ($name -split '#')[-1] }
      $users.Add($name)
    }
  }
  foreach ($name in [QaAudio]::Active(1)) { if (-not $users.Contains($name)) { $users.Add($name) } }
  return ,$users.ToArray()
}

function Write-Sample {
  $h = [QaWin]::GetForegroundWindow()
  $procId = [uint32]0
  [void][QaWin]::GetWindowThreadProcessId($h, [ref]$procId)
  $proc = ''
  $path = ''
  if ($procId -ne 0) {
    $p = [System.Diagnostics.Process]::GetProcessById([int]$procId)
    if ($p) { $proc = $p.ProcessName; try { $path = $p.MainModule.FileName } catch {} }
  }
  $obj = [ordered]@{
    t     = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
    pid   = $procId
    proc  = $proc
    path  = $path
    mic   = Get-MicUsers
  }
  if ($Titles -eq 1) { $obj.cw = @([QaWin]::CallWindows()) }
  [Console]::Out.WriteLine(($obj | ConvertTo-Json -Compress -Depth 3))
  [Console]::Out.Flush()
}

# Key moments and mouse distance go out every ~150 ms (live combo / activity); the full sample every IntervalMs.
$tick = 150
$next = 0
$prevPos = $null
while ($true) {
  $now = [Environment]::TickCount
  if ($now - $next -ge 0) {
    Write-Sample
    $next = $now + $IntervalMs
  }
  if ($Keys -eq 1) {
    $k = [QaKeys]::Take()
    $pos = [System.Windows.Forms.Cursor]::Position
    $m = 0
    if ($null -ne $prevPos) { $m = [int][Math]::Sqrt([Math]::Pow($pos.X - $prevPos.X, 2) + [Math]::Pow($pos.Y - $prevPos.Y, 2)) }
    $prevPos = $pos
    if ($k.Length -gt 0 -or $m -gt 0) {
      [Console]::Out.WriteLine('{"k":[' + ($k -join ',') + '],"m":' + $m + '}')
      [Console]::Out.Flush()
    }
    Start-Sleep -Milliseconds $tick
  } else {
    Start-Sleep -Milliseconds $IntervalMs
    $next = 0
  }
}
