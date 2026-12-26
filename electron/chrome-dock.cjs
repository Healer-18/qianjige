const path = require('node:path');
const fs = require('node:fs');
const { spawn } = require('node:child_process');
const { screen } = require('electron');

/**
 * 正版 Chrome / Edge 零延迟 GPU 直通融合引擎
 * 针对点击/滚动/切换延迟做的 5 项底层性能优化：
 * 1. 移除会触发 DWM 软渲染回退的 GDI SetWindowRgn，完整保留 Chrome 原生 DirectComposition GPU 硬件直通（点击与滚动 0ms 零延迟）；
 * 2. 移除 WS_EX_TOOLWINDOW 避免焦点唤醒延迟，改用 GWLP_HWNDPARENT 绑定主窗 + 去除 WS_EX_APPWINDOW（同样不占任务栏多余图标，且拥有原生一级点击响应）；
 * 3. Node + C# 双层严格坐标签名去重与偏移缓存，鼠标点击/打字期间 0 次多余 Win32 调用，绝不抢焦点、不重排 Z 轴；
 * 4. 主窗拖动/缩放 24ms 尾帧节流，彻底杜绝管道积压滞后；
 * 5. 千机阁启动时后台静默预热融合桥，首次点开谷歌邮箱/Gemini 秒速融合。
 */
class ChromeDockManager {
  constructor(userDataDir, parseProxyInput, projectRoot = '') {
    this.userDataDir = userDataDir;
    this.parseProxyInput = parseProxyInput;
    this.projectRoot = projectRoot || path.resolve(__dirname, '..');
    this.mainWindow = null;
    this.dockedMap = new Map(); // accountId -> { safeId, marker, profileDir, browserName, visible, bounds, lastSyncSig }
    this.launchingSet = new Set();
    this.psBridge = null;
    this.bridgeReady = false;
    this.resyncTimer = null;
  }

  setMainWindow(win) {
    this.mainWindow = win || null;
    // 启动时后台静默预热 Windows 融合桥，避免首次打开谷歌邮箱时等待 C# 编译
    if (process.platform === 'win32' && this.mainWindow) {
      setTimeout(() => {
        try {
          this.ensureWindowsBridge();
        } catch {}
      }, 600);
    }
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
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint lpdwProcessId);
  [DllImport("user32.dll")] public static extern int GetWindowTextLength(IntPtr hWnd);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetClassName(IntPtr hWnd, StringBuilder sb, int maxCount);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr hWnd, out RECT lpRect);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);
  [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr hWnd, IntPtr hWndInsertAfter, int X, int Y, int cx, int cy, uint uFlags);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hWnd);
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

  private static readonly HashSet<IntPtr> _attachedSet = new HashSet<IntPtr>();
  private static readonly Dictionary<IntPtr, int[]> _offsetCache = new Dictionary<IntPtr, int[]>();
  private static readonly Dictionary<IntPtr, string> _lastGeomSig = new Dictionary<IntPtr, string>();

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

  private static int[] GetCachedOffsets(IntPtr hWnd) {
    int[] cached;
    if (_offsetCache.TryGetValue(hWnd, out cached)) return cached;

    IntPtr renderChild = FindRenderChild(hWnd);
    if (renderChild != IntPtr.Zero) {
      RECT wr;
      RECT cr;
      if (GetWindowRect(hWnd, out wr) && GetWindowRect(renderChild, out cr)) {
        int offL = cr.L - wr.L;
        int offR = wr.R - cr.R;
        int offB = wr.B - cr.B;
        if (offL >= 0 && offL <= 24 && offR >= 0 && offR <= 24 && offB >= 0 && offB <= 24) {
          int[] measured = new int[] { offL, offR, offB };
          _offsetCache[hWnd] = measured;
          return measured;
        }
      }
    }
    return new int[] { 8, 8, 8 };
  }

  public static void DockWindow(IntPtr hWnd, IntPtr ownerHwnd, int x, int y, int w, int h, bool activate) {
    if (hWnd == IntPtr.Zero || !IsWindow(hWnd)) return;

    bool firstAttach = !_attachedSet.Contains(hWnd);
    if (firstAttach) {
      _attachedSet.Add(hWnd);

      // 1. Bind as Owned window of QianJi main window (hides duplicate taskbar button WITHOUT WS_EX_TOOLWINDOW!)
      if (ownerHwnd != IntPtr.Zero && IsWindow(ownerHwnd)) {
        SetWinLong(hWnd, -8, ownerHwnd); // GWLP_HWNDPARENT
      }

      // 2. Remove WS_EX_APPWINDOW only (keep native first-class focus/click speed!)
      long ex = GetWinLong(hWnd, -20).ToInt64();
      long nextEx = ex & ~0x00040000L;
      if (nextEx != ex) {
        ShowWindow(hWnd, 0);
        SetWinLong(hWnd, -20, new IntPtr(nextEx));
      }

      // 3. Disable Win11 rounded corners so edges align flush with workspace panel (zero SetWindowRgn -> 100% GPU DirectComposition!)
      try {
        int noRound = 1; // DWMWCP_DONOTROUND
        DwmSetWindowAttribute(hWnd, 33, ref noRound, 4);
      } catch {}
    }

    int[] off = GetCachedOffsets(hWnd);
    int offL = off[0], offR = off[1], offB = off[2];

    // Compensate invisible side/bottom resize borders so visible window aligns flush inside workspace card
    int outerX = x - offL;
    int outerY = y;
    int outerW = Math.Max(320, w + offL + offR);
    int outerH = Math.Max(220, h + offB);

    bool wasVisible = IsWindowVisible(hWnd);
    string geomSig = string.Format("{0}:{1}:{2}:{3}", outerX, outerY, outerW, outerH);
    string prevGeom;
    bool geomChanged = !_lastGeomSig.TryGetValue(hWnd, out prevGeom) || prevGeom != geomSig;

    if (geomChanged || !wasVisible) {
      // SWP_NOZORDER(0x0004) | SWP_NOACTIVATE(0x0010) | SWP_SHOWWINDOW(0x0040)
      uint flags = 0x0004u | 0x0040u | (activate && !wasVisible ? 0u : 0x0010u);
      SetWindowPos(hWnd, IntPtr.Zero, outerX, outerY, outerW, outerH, flags);
      _lastGeomSig[hWnd] = geomSig;
    }

    if (!wasVisible) {
      ShowWindow(hWnd, activate ? 5 : 4);
      if (activate) SetForegroundWindow(hWnd);
    }
  }

  public static void HideWindow(IntPtr hWnd) {
    if (hWnd == IntPtr.Zero || !IsWindow(hWnd)) return;
    if (IsWindowVisible(hWnd)) {
      ShowWindow(hWnd, 0); // SW_HIDE
    }
  }

  public static void Forget(IntPtr hWnd) {
    _attachedSet.Remove(hWnd);
    _offsetCache.Remove(hWnd);
    _lastGeomSig.Remove(hWnd);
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
        Start-Sleep -Milliseconds 60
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
      existing.lastSyncSig = `1:${phy.x}:${phy.y}:${phy.w}:${phy.h}`;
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

    if (this.launchingSet.has(accountId)) {
      return { ok: true, browserName: browser.name, profileDir, docked: true, pending: true };
    }
    this.launchingSet.add(accountId);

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

    this.dockedMap.set(accountId, {
      safeId,
      marker,
      profileDir,
      browserName: browser.name,
      visible: true,
      bounds,
      lastSyncSig: `1:${phy.x}:${phy.y}:${phy.w}:${phy.h}`
    });

    try {
      const child = spawn(browser.bin, args, { detached: true, stdio: 'ignore' });
      child.unref();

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

    return { ok: true, browserName: browser.name, profileDir, docked: true };
  }

  syncState({ accountId, visible, bounds, activate = false }) {
    const item = this.dockedMap.get(accountId);
    if (!item) return { ok: false };
    const nextVisible = Boolean(visible);
    if (bounds) item.bounds = bounds;
    const phy = this.resolvePhysicalBounds(item.bounds);
    const sig = nextVisible ? `1:${phy.x}:${phy.y}:${phy.w}:${phy.h}` : '0';

    // 严格去重：坐标与可见性未变时不发任何 Win32 指令，确保网页内点击与打字 0 干扰、0 延迟！
    if (item.lastSyncSig === sig) {
      return { ok: true, skipped: true };
    }
    item.visible = nextVisible;
    item.lastSyncSig = sig;

    this.sendBridge({
      op: 'sync',
      key: item.safeId,
      marker: item.marker,
      owner: this.getOwnerHwndString(),
      visible: nextVisible,
      x: phy.x,
      y: phy.y,
      w: phy.w,
      h: phy.h,
      activate: Boolean(activate)
    });
    return { ok: true };
  }

  // 24ms 尾帧节流：主窗拖动/缩放丝滑跟手且绝不积压管道队列
  resyncVisible() {
    if (!this.mainWindow || this.mainWindow.isDestroyed() || this.mainWindow.isMinimized()) return;
    if (this.resyncTimer) clearTimeout(this.resyncTimer);
    this.resyncTimer = setTimeout(() => {
      this.resyncTimer = null;
      if (!this.mainWindow || this.mainWindow.isDestroyed() || this.mainWindow.isMinimized()) return;
      const owner = this.getOwnerHwndString();
      for (const item of this.dockedMap.values()) {
        if (!item.visible || !item.bounds) continue;
        const phy = this.resolvePhysicalBounds(item.bounds);
        const sig = `1:${phy.x}:${phy.y}:${phy.w}:${phy.h}`;
        if (item.lastSyncSig === sig) continue;
        item.lastSyncSig = sig;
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
    }, 24);
  }

  hideAll() {
    for (const item of this.dockedMap.values()) {
      item.visible = false;
      item.lastSyncSig = '0';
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
    if (this.resyncTimer) clearTimeout(this.resyncTimer);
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
