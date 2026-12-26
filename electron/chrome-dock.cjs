const path = require('node:path');
const fs = require('node:fs');
const { spawn } = require('node:child_process');
const { screen } = require('electron');

/**
 * 正版 Chrome / Edge 无边框一次到位融合引擎
 * - 每个账号独享物理隔离的 --user-data-dir（带 Google 官方签名，100% 通过安全校验、绝不串号）
 * - 严格单实例防重弹锁：同一账号无论自动触发还是手动点击，绝不重复拉起第二个窗口
 * - 启动后由 Win32 融合桥以 80ms 极速原子贴合：一次性绑定主窗层级、移除任务栏重复图标、裁剪 Chrome 顶栏与边框并精准落位，一步到位不闪不重弹
 */
class ChromeDockManager {
  constructor(userDataDir, parseProxyInput, projectRoot = '') {
    this.userDataDir = userDataDir;
    this.parseProxyInput = parseProxyInput;
    this.projectRoot = projectRoot || path.resolve(__dirname, '..');
    this.mainWindow = null;
    this.dockedMap = new Map(); // accountId -> { safeId, marker, profileDir, browserName, visible, bounds }
    this.launchingSet = new Set(); // 并发防重弹锁
    this.psBridge = null;
    this.bridgeReady = false;
  }

  setMainWindow(win) {
    this.mainWindow = win || null;
  }

  getOwnerHwndString() {
    try {
      if (!this.mainWindow || this.mainWindow.isDestroyed()) return '0';
      const buf = this.mainWindow.getNativeWindowHandle();
      if (!buf || buf.length < 4) return '0';
      if (buf.length >= 8 && typeof buf.readBigInt64LE === 'function') {
        return buf.readBigInt64LE(0).toString();
      }
      return String(buf.readInt32LE(0));
    } catch {
      return '0';
    }
  }

  findBrowser() {
    const execDir = path.dirname(process.execPath || '');
    const candidates =
      process.platform === 'darwin'
        ? [
            { name: 'Google Chrome', bin: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' },
            { name: '便携版 Chrome', bin: path.join(this.projectRoot, 'chrome-portable', 'Google Chrome.app', 'Contents', 'MacOS', 'Google Chrome') },
            { name: '便携版 Chrome', bin: path.join(this.userDataDir, 'chrome-portable', 'Google Chrome.app', 'Contents', 'MacOS', 'Google Chrome') },
            { name: 'Microsoft Edge', bin: '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge' }
          ]
        : [
            { name: 'Google Chrome', bin: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe' },
            { name: 'Google Chrome', bin: 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe' },
            { name: 'Google Chrome', bin: path.join(process.env.LOCALAPPDATA || '', 'Google\\Chrome\\Application\\chrome.exe') },
            { name: '便携版 Chrome', bin: path.join(execDir, 'chrome-portable', 'chrome.exe') },
            { name: '便携版 Chrome', bin: path.join(execDir, 'chrome', 'chrome.exe') },
            { name: '便携版 Chrome', bin: path.join(this.projectRoot, 'chrome-portable', 'chrome.exe') },
            { name: '便携版 Chrome', bin: path.join(this.projectRoot, 'chrome', 'chrome.exe') },
            { name: '便携版 Chrome', bin: path.join(this.userDataDir, 'chrome-portable', 'chrome.exe') },
            { name: 'Microsoft Edge', bin: 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe' },
            { name: 'Microsoft Edge', bin: 'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe' }
          ];
    return candidates.find((c) => c.bin && fs.existsSync(c.bin)) || null;
  }

  ensureWindowsBridge() {
    if (process.platform !== 'win32') return;
    if (this.psBridge && !this.psBridge.killed) return;

    const psScript = String.raw`
$ErrorActionPreference = 'SilentlyContinue'
Add-Type @"
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Text;

public static class QianJiDockWin32 {
  public delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int L, T, R, B; }

  [DllImport("user32.dll")] public static extern bool EnumWindows(EnumWindowsProc lpEnumFunc, IntPtr lParam);
  [DllImport("user32.dll")] public static extern bool EnumChildWindows(IntPtr hWndParent, EnumWindowsProc lpEnumFunc, IntPtr lParam);
  [DllImport("user32.dll")] public static extern bool IsWindow(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint lpdwProcessId);
  [DllImport("user32.dll")] public static extern int GetWindowTextLength(IntPtr hWnd);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetClassName(IntPtr hWnd, StringBuilder sb, int maxCount);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr hWnd, out RECT lpRect);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);
  [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr hWnd, IntPtr hWndInsertAfter, int X, int Y, int cx, int cy, uint uFlags);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern int SetWindowRgn(IntPtr hWnd, IntPtr hRgn, bool bRedraw);
  [DllImport("gdi32.dll")] public static extern IntPtr CreateRectRgn(int nLeftRect, int nTopRect, int nRightRect, int nBottomRect);
  [DllImport("dwmapi.dll")] public static extern int DwmSetWindowAttribute(IntPtr hwnd, int dwAttribute, ref int pvAttribute, int cbAttribute);

  [DllImport("user32.dll", EntryPoint = "GetWindowLongPtrW")] private static extern IntPtr GetWindowLongPtr64(IntPtr hWnd, int nIndex);
  [DllImport("user32.dll", EntryPoint = "GetWindowLongW")] private static extern IntPtr GetWindowLong32(IntPtr hWnd, int nIndex);
  [DllImport("user32.dll", EntryPoint = "SetWindowLongPtrW")] private static extern IntPtr SetWindowLongPtr64(IntPtr hWnd, int nIndex, IntPtr dwNewLong);
  [DllImport("user32.dll", EntryPoint = "SetWindowLongW")] private static extern IntPtr SetWindowLong32(IntPtr hWnd, int nIndex, IntPtr dwNewLong);

  private static IntPtr GetWinLong(IntPtr hWnd, int idx) {
    return IntPtr.Size == 8 ? GetWindowLongPtr64(hWnd, idx) : GetWindowLong32(hWnd, idx);
  }
  private static IntPtr SetWinLong(IntPtr hWnd, int idx, IntPtr val) {
    return IntPtr.Size == 8 ? SetWindowLongPtr64(hWnd, idx, val) : SetWindowLong32(hWnd, idx, val);
  }

  private static readonly Dictionary<IntPtr, string> _lastRgnSig = new Dictionary<IntPtr, string>();
  private static readonly HashSet<IntPtr> _attachedSet = new HashSet<IntPtr>();
  private static readonly Dictionary<IntPtr, int[]> _offsetCache = new Dictionary<IntPtr, int[]>();

  public static IntPtr FindRenderChild(IntPtr topHwnd) {
    IntPtr child = IntPtr.Zero;
    EnumChildWindows(topHwnd, (ch, l) => {
      var sb = new StringBuilder(128);
      GetClassName(ch, sb, 128);
      if (sb.ToString() == "Chrome_RenderWidgetHostHWND") {
        child = ch;
        return false;
      }
      return true;
    }, IntPtr.Zero);
    return child;
  }

  public static IntPtr FindMainWindowForPids(HashSet<uint> pids, bool requireRenderChild) {
    IntPtr exact = IntPtr.Zero;
    IntPtr fallback = IntPtr.Zero;
    int bestArea = 0;

    EnumWindows((hWnd, lParam) => {
      uint pid = 0;
      GetWindowThreadProcessId(hWnd, out pid);
      if (!pids.Contains(pid)) return true;

      var cls = new StringBuilder(128);
      GetClassName(hWnd, cls, 128);
      if (cls.ToString() != "Chrome_WidgetWin_1") return true;

      if (FindRenderChild(hWnd) != IntPtr.Zero) {
        exact = hWnd;
        return false;
      }

      if (!requireRenderChild && GetWindowTextLength(hWnd) > 0) {
        RECT r;
        if (GetWindowRect(hWnd, out r)) {
          int area = (r.R - r.L) * (r.B - r.T);
          if (area > bestArea && (r.R - r.L) >= 300 && (r.B - r.T) >= 200) {
            bestArea = area;
            fallback = hWnd;
          }
        }
      }
      return true;
    }, IntPtr.Zero);

    return exact != IntPtr.Zero ? exact : fallback;
  }

  private static int[] MeasureOffsets(IntPtr hWnd) {
    IntPtr renderChild = FindRenderChild(hWnd);
    if (renderChild != IntPtr.Zero) {
      RECT wr;
      RECT cr;
      if (GetWindowRect(hWnd, out wr) && GetWindowRect(renderChild, out cr)) {
        int offL = cr.L - wr.L;
        int offT = cr.T - wr.T;
        int offR = wr.R - cr.R;
        int offB = wr.B - cr.B;
        if (offL >= 0 && offL <= 24 && offT >= 20 && offT <= 110 && offR >= 0 && offR <= 24 && offB >= 0 && offB <= 24) {
          int[] measured = new int[] { offL, offT, offR, offB };
          _offsetCache[hWnd] = measured;
          return measured;
        }
      }
    }
    int[] cached;
    if (_offsetCache.TryGetValue(hWnd, out cached)) return cached;
    return new int[] { 8, 31, 8, 8 };
  }

  public static void DockWindow(IntPtr hWnd, IntPtr ownerHwnd, int x, int y, int w, int h, bool activate) {
    if (hWnd == IntPtr.Zero || !IsWindow(hWnd)) return;

    bool firstAttach = !_attachedSet.Contains(hWnd);
    if (firstAttach) {
      _attachedSet.Add(hWnd);
      if (ownerHwnd != IntPtr.Zero && IsWindow(ownerHwnd)) {
        SetWinLong(hWnd, -8, ownerHwnd); // GWLP_HWNDPARENT
      }
      long ex = GetWinLong(hWnd, -20).ToInt64(); // GWL_EXSTYLE
      long nextEx = (ex | 0x00000080L) & ~0x00040000L; // +WS_EX_TOOLWINDOW -WS_EX_APPWINDOW
      if (nextEx != ex) {
        ShowWindow(hWnd, 0);
        SetWinLong(hWnd, -20, new IntPtr(nextEx));
      }
      try {
        int noRound = 1; // DWMWCP_DONOTROUND
        DwmSetWindowAttribute(hWnd, 33, ref noRound, 4);
      } catch {}
    }

    int[] off = MeasureOffsets(hWnd);
    int offL = off[0], offT = off[1], offR = off[2], offB = off[3];

    int outerX = x - offL;
    int outerY = y - offT;
    int outerW = Math.Max(320, w + offL + offR);
    int outerH = Math.Max(220, h + offT + offB);

    // Apply clip region BEFORE showing so window appears borderless in a single frame
    string sig = string.Format("{0}:{1}:{2}:{3}", offL, offT, w, h);
    string prevSig;
    if (!_lastRgnSig.TryGetValue(hWnd, out prevSig) || prevSig != sig) {
      IntPtr rgn = CreateRectRgn(offL, offT, offL + w, offT + h);
      if (rgn != IntPtr.Zero) {
        SetWindowRgn(hWnd, rgn, true);
        _lastRgnSig[hWnd] = sig;
      }
    }

    // 0x0040 = SWP_SHOWWINDOW, 0x0010 = SWP_NOACTIVATE
    uint flags = activate ? 0x0040u : (0x0040u | 0x0010u);
    SetWindowPos(hWnd, IntPtr.Zero, outerX, outerY, outerW, outerH, flags);
    ShowWindow(hWnd, activate ? 5 : 4);

    if (activate) {
      SetForegroundWindow(hWnd);
    }
  }

  public static void HideWindow(IntPtr hWnd) {
    if (hWnd == IntPtr.Zero || !IsWindow(hWnd)) return;
    ShowWindow(hWnd, 0); // SW_HIDE
  }

  public static void Forget(IntPtr hWnd) {
    _attachedSet.Remove(hWnd);
    _lastRgnSig.Remove(hWnd);
    _offsetCache.Remove(hWnd);
  }
}
"@

$hwndCache = @{}

function Resolve-Hwnd([string]$key, [string]$profileMarker, [bool]$requireRender) {
  if ($hwndCache.ContainsKey($key)) {
    $cached = $hwndCache[$key]
    if ([QianJiDockWin32]::IsWindow($cached)) { return $cached }
    [QianJiDockWin32]::Forget($cached)
    $hwndCache.Remove($key)
  }
  $procs = Get-CimInstance Win32_Process -Filter "Name='chrome.exe' OR Name='msedge.exe'" | Where-Object {
    $_.CommandLine -and $_.CommandLine.IndexOf($profileMarker, [System.StringComparison]::OrdinalIgnoreCase) -ge 0
  }
  $pidSet = New-Object 'System.Collections.Generic.HashSet[uint32]'
  foreach ($p in $procs) { [void]$pidSet.Add([uint32]$p.ProcessId) }
  if ($pidSet.Count -eq 0) { return [IntPtr]::Zero }
  $h = [QianJiDockWin32]::FindMainWindowForPids($pidSet, $requireRender)
  if ($h -ne [IntPtr]::Zero) { $hwndCache[$key] = $h }
  return $h
}

while ($true) {
  $line = [Console]::In.ReadLine()
  if ($null -eq $line) { break }
  $line = $line.Trim()
  if (-not $line) { continue }
  try {
    $cmd = $line | ConvertFrom-Json
    if ($cmd.op -eq 'waitAttach') {
      $ownerPtr = [IntPtr]::Zero
      if ($cmd.owner -and "$($cmd.owner)" -ne '0') {
        try { $ownerPtr = New-Object System.IntPtr([Int64]$cmd.owner) } catch {}
      }
      $h = [IntPtr]::Zero
      for ($i = 0; $i -lt 55; $i++) {
        $h = Resolve-Hwnd $cmd.key $cmd.marker ($i -lt 30)
        if ($h -ne [IntPtr]::Zero) { break }
        Start-Sleep -Milliseconds 80
      }
      if ($h -ne [IntPtr]::Zero) {
        [QianJiDockWin32]::DockWindow($h, $ownerPtr, [int]$cmd.x, [int]$cmd.y, [int]$cmd.w, [int]$cmd.h, $true)
      }
    } elseif ($cmd.op -eq 'sync') {
      $h = Resolve-Hwnd $cmd.key $cmd.marker $false
      if ($h -ne [IntPtr]::Zero) {
        $ownerPtr = [IntPtr]::Zero
        if ($cmd.owner -and "$($cmd.owner)" -ne '0') {
          try { $ownerPtr = New-Object System.IntPtr([Int64]$cmd.owner) } catch {}
        }
        if ($cmd.visible) {
          [QianJiDockWin32]::DockWindow($h, $ownerPtr, [int]$cmd.x, [int]$cmd.y, [int]$cmd.w, [int]$cmd.h, [bool]$cmd.activate)
        } else {
          [QianJiDockWin32]::HideWindow($h)
        }
      }
    } elseif ($cmd.op -eq 'hideAll') {
      foreach ($k in @($hwndCache.Keys)) {
        [QianJiDockWin32]::HideWindow($hwndCache[$k])
      }
    } elseif ($cmd.op -eq 'close') {
      $marker = $cmd.marker
      $procs = Get-CimInstance Win32_Process -Filter "Name='chrome.exe' OR Name='msedge.exe'" | Where-Object {
        $_.CommandLine -and $_.CommandLine.IndexOf($marker, [System.StringComparison]::OrdinalIgnoreCase) -ge 0
      }
      foreach ($p in $procs) { Stop-Process -Id $p.ProcessId -Force -ErrorAction SilentlyContinue }
      if ($hwndCache.ContainsKey($cmd.key)) {
        [QianJiDockWin32]::Forget($hwndCache[$cmd.key])
        $hwndCache.Remove($cmd.key)
      }
    } elseif ($cmd.op -eq 'closeAll') {
      foreach ($k in @($hwndCache.Keys)) {
        [QianJiDockWin32]::Forget($hwndCache[$k])
        $hwndCache.Remove($k)
      }
    }
  } catch {}
}
`;

    const psPath = path.join(this.userDataDir, 'qianji-chrome-dock-bridge.ps1');
    fs.mkdirSync(this.userDataDir, { recursive: true });
    fs.writeFileSync(psPath, '\uFEFF' + psScript, 'utf8');

    this.psBridge = spawn(
      'powershell.exe',
      ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', psPath],
      { windowsHide: true, stdio: ['pipe', 'ignore', 'ignore'] }
    );
    this.psBridge.on('exit', () => {
      this.psBridge = null;
      this.bridgeReady = false;
    });
    this.bridgeReady = true;
  }

  sendBridge(obj) {
    if (process.platform !== 'win32') return;
    this.ensureWindowsBridge();
    if (this.psBridge && this.psBridge.stdin && !this.psBridge.stdin.destroyed) {
      try {
        this.psBridge.stdin.write(JSON.stringify(obj) + '\n');
      } catch {}
    }
  }

  resolvePhysicalBounds(bounds) {
    let dipRect = { x: 260, y: 120, width: 960, height: 680 };
    if (bounds) {
      if (typeof bounds.left === 'number' && typeof bounds.top === 'number' && this.mainWindow && !this.mainWindow.isDestroyed()) {
        const cb = this.mainWindow.getContentBounds();
        dipRect = {
          x: Math.round(cb.x + bounds.left),
          y: Math.round(cb.y + bounds.top),
          width: Math.max(320, Math.round(bounds.width || 960)),
          height: Math.max(220, Math.round(bounds.height || 680))
        };
      } else if (typeof bounds.x === 'number' && typeof bounds.y === 'number') {
        dipRect = {
          x: Math.round(bounds.x),
          y: Math.round(bounds.y),
          width: Math.max(320, Math.round(bounds.width || 960)),
          height: Math.max(220, Math.round(bounds.height || 680))
        };
      }
    }

    try {
      if (typeof screen.dipToScreenRect === 'function') {
        const phy = screen.dipToScreenRect(this.mainWindow && !this.mainWindow.isDestroyed() ? this.mainWindow : null, dipRect);
        return { x: phy.x, y: phy.y, w: phy.width, h: phy.height, dip: dipRect };
      }
      const scale = screen.getDisplayMatching(dipRect)?.scaleFactor || 1;
      return {
        x: Math.round(dipRect.x * scale),
        y: Math.round(dipRect.y * scale),
        w: Math.round(dipRect.width * scale),
        h: Math.round(dipRect.height * scale),
        dip: dipRect
      };
    } catch {
      return { x: dipRect.x, y: dipRect.y, w: dipRect.width, h: dipRect.height, dip: dipRect };
    }
  }

  openOrFocus({ accountId, url, proxyUrl, bounds }) {
    const safeId = String(accountId || 'default').replace(/[^a-zA-Z0-9_-]/g, '_');
    const targetUrl = url && /^https?:\/\//i.test(url) ? url : 'https://mail.google.com/';
    const profileDir = path.join(this.userDataDir, 'chrome-profiles', safeId);
    const marker = `chrome-profiles\\${safeId}`;
    fs.mkdirSync(profileDir, { recursive: true });

    const browser = this.findBrowser();
    if (!browser) {
      return { ok: false, error: '未检测到本机 Chrome/Edge，也可把便携版 chrome.exe 放入千机阁目录的 chrome-portable 文件夹中' };
    }

    if (process.platform === 'win32') this.ensureWindowsBridge();

    const existing = this.dockedMap.get(accountId);
    const phy = this.resolvePhysicalBounds(bounds);
    const owner = this.getOwnerHwndString();

    if (existing) {
      existing.visible = true;
      if (bounds) existing.bounds = bounds;
      this.sendBridge({
        op: 'sync',
        key: existing.safeId,
        marker: existing.marker,
        owner,
        visible: true,
        x: phy.x,
        y: phy.y,
        w: phy.w,
        h: phy.h,
        activate: true
      });
      return { ok: true, browserName: existing.browserName, profileDir, docked: true, reused: true };
    }

    // 严格防重弹锁：正在启动中直接忽略重复请求
    if (this.launchingSet.has(accountId)) {
      return { ok: true, browserName: browser.name, profileDir, docked: true, pending: true };
    }
    this.launchingSet.add(accountId);

    // 先同步清理上次可能残留的同账号孤立 Chrome 进程，杜绝出现两个重复登录窗口
    if (process.platform === 'win32') {
      this.sendBridge({ op: 'close', key: safeId, marker });
    }

    const args = [
      `--user-data-dir=${profileDir}`,
      `--app=${targetUrl}`,
      `--window-position=${phy.dip.x},${phy.dip.y}`,
      `--window-size=${phy.dip.width},${phy.dip.height}`,
      '--no-first-run',
      '--no-default-browser-check',
      '--lang=zh-CN'
    ];
    const parsed = this.parseProxyInput(proxyUrl);
    if (parsed.mode === 'fixed_servers' && parsed.proxyRules) {
      args.push(`--proxy-server=${parsed.proxyRules}`);
    } else if (parsed.mode === 'direct') {
      args.push('--no-proxy-server');
    }

    // 稍等 120ms 确保旧进程已退出，再只启动一次并由桥接线程原子一次到位无边框融合
    setTimeout(() => {
      try {
        const child = spawn(browser.bin, args, { detached: true, stdio: 'ignore' });
        child.unref();

        this.dockedMap.set(accountId, {
          safeId,
          marker,
          profileDir,
          browserName: browser.name,
          visible: true,
          bounds
        });

        this.sendBridge({
          op: 'waitAttach',
          key: safeId,
          marker,
          owner: this.getOwnerHwndString(),
          x: phy.x,
          y: phy.y,
          w: phy.w,
          h: phy.h
        });
      } finally {
        setTimeout(() => this.launchingSet.delete(accountId), 1500);
      }
    }, process.platform === 'win32' ? 120 : 0);

    return { ok: true, browserName: browser.name, profileDir, docked: true };
  }

  syncState({ accountId, visible, bounds, activate = false }) {
    const item = this.dockedMap.get(accountId);
    if (!item) return { ok: false };
    item.visible = Boolean(visible);
    if (bounds) item.bounds = bounds;
    const phy = this.resolvePhysicalBounds(item.bounds);
    this.sendBridge({
      op: 'sync',
      key: item.safeId,
      marker: item.marker,
      owner: this.getOwnerHwndString(),
      visible: item.visible,
      x: phy.x,
      y: phy.y,
      w: phy.w,
      h: phy.h,
      activate: Boolean(activate)
    });
    return { ok: true };
  }

  resyncVisible() {
    if (!this.mainWindow || this.mainWindow.isDestroyed() || this.mainWindow.isMinimized()) return;
    const owner = this.getOwnerHwndString();
    for (const item of this.dockedMap.values()) {
      if (!item.visible || !item.bounds) continue;
      const phy = this.resolvePhysicalBounds(item.bounds);
      this.sendBridge({
        op: 'sync',
        key: item.safeId,
        marker: item.marker,
        owner,
        visible: true,
        x: phy.x,
        y: phy.y,
        w: phy.w,
        h: phy.h,
        activate: false
      });
    }
  }

  hideAll() {
    for (const item of this.dockedMap.values()) {
      item.visible = false;
    }
    this.sendBridge({ op: 'hideAll' });
  }

  closeAccount(accountId) {
    this.launchingSet.delete(accountId);
    const item = this.dockedMap.get(accountId);
    if (!item) return { ok: true };
    this.sendBridge({ op: 'close', key: item.safeId, marker: item.marker });
    this.dockedMap.delete(accountId);
    return { ok: true };
  }

  dispose() {
    for (const [id] of this.dockedMap.entries()) {
      this.closeAccount(id);
    }
    try {
      this.psBridge?.stdin?.end();
      setTimeout(() => {
        try {
          this.psBridge?.kill();
        } catch {}
      }, 300);
    } catch {}
  }
}

module.exports = { ChromeDockManager };
