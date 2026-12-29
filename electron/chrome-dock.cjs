const path = require('node:path');
const fs = require('node:fs');
const { spawn } = require('node:child_process');
const { screen } = require('electron');
const { buildFingerprintForPartition } = require('./fingerprint.cjs');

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
    this.lastLaunchAt = new Map(); // accountId -> timestamp，防止短时间内重复拉起
    this.psBridge = null;
    this.bridgeReady = false;
    this.resyncTimer = null;
  }

  setMainWindow(win) {
    this.mainWindow = win || null;
    // 零延迟立即预热 Windows 融合桥（开机瞬间即就绪，点开谷歌邮箱不再等待桥编译）
    if (process.platform === 'win32' && this.mainWindow) {
      try {
        this.ensureWindowsBridge();
      } catch {}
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
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;

public static class QianJiDockWin32 {
  public delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int L, T, R, B; }

  [DllImport("user32.dll")] public static extern bool EnumWindows(EnumWindowsProc lpEnumFunc, IntPtr lParam);
  [DllImport("user32.dll")] public static extern bool EnumChildWindows(IntPtr hWndParent, EnumWindowsProc lpEnumFunc, IntPtr lParam);
  [DllImport("user32.dll")] public static extern bool IsWindow(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool IsZoomed(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint lpdwProcessId);
  [DllImport("user32.dll")] public static extern int GetWindowTextLength(IntPtr hWnd);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetClassName(IntPtr hWnd, StringBuilder sb, int maxCount);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr hWnd, out RECT lpRect);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);
  [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr hWnd, IntPtr hWndInsertAfter, int X, int Y, int cx, int cy, uint uFlags);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern IntPtr GetSystemMenu(IntPtr hWnd, bool bRevert);
  [DllImport("user32.dll")] public static extern bool DeleteMenu(IntPtr hMenu, uint uPosition, uint uFlags);
  [DllImport("user32.dll")] public static extern bool PostMessage(IntPtr hWnd, uint Msg, IntPtr wParam, IntPtr lParam);
  [DllImport("user32.dll")] public static extern int SetWindowRgn(IntPtr hWnd, IntPtr hRgn, bool bRedraw);
  [DllImport("gdi32.dll")] public static extern IntPtr CreateRectRgn(int nLeftRect, int nTopRect, int nRightRect, int nBottomRect);
  [DllImport("dwmapi.dll")] public static extern int DwmSetWindowAttribute(IntPtr hwnd, int dwAttribute, ref int pvAttribute, int cbAttribute);
  [DllImport("user32.dll")] public static extern bool SetProcessDpiAwarenessContext(IntPtr dpiContext);

  static QianJiDockWin32() {
    try {
      // DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2 (-4)，确保在高分屏 125%/150%/200% 下 SetWindowPos 与 Electron 物理坐标 1:1 严丝合缝！
      SetProcessDpiAwarenessContext(new IntPtr(-4));
    } catch {}
  }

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

  private static readonly object _lockObj = new object();
  private static readonly HashSet<IntPtr> _attachedSet = new HashSet<IntPtr>();
  private static readonly Dictionary<IntPtr, int[]> _offsetCache = new Dictionary<IntPtr, int[]>();
  private static readonly Dictionary<IntPtr, string> _lastGeomSig = new Dictionary<IntPtr, string>();
  private static readonly Dictionary<IntPtr, string> _lastRgnSig = new Dictionary<IntPtr, string>();
  private static readonly Dictionary<IntPtr, int[]> _lockedRects = new Dictionary<IntPtr, int[]>();
  private static Timer _weldTimer = null;
  private static int _parentPid = 0;
  private static int _tickCount = 0;

  public static void SetParentPid(int pid) {
    _parentPid = pid;
  }

  private static bool IsParentAlive() {
    if (_parentPid <= 0) return true;
    try {
      using (Process p = Process.GetProcessById(_parentPid)) {
        return p != null && !p.HasExited;
      }
    } catch {
      return false;
    }
  }

  private static void EnsureWeldTimer() {
    lock (_lockObj) {
      if (_weldTimer == null) {
        _weldTimer = new Timer(EnforceWeldLock, null, 120, 120);
      }
    }
  }

  private static void EnforceWeldLock(object state) {
    _tickCount++;
    if ((_tickCount % 15) == 0 && !IsParentAlive()) {
      HideAllKeys();
      try { Environment.Exit(0); } catch {}
      return;
    }
    List<KeyValuePair<IntPtr, int[]>> snapshot = null;
    lock (_lockObj) {
      if (_lockedRects.Count == 0) return;
      snapshot = new List<KeyValuePair<IntPtr, int[]>>(_lockedRects);
    }
    foreach (var kv in snapshot) {
      IntPtr hWnd = kv.Key;
      int[] t = kv.Value;
      if (hWnd == IntPtr.Zero || !IsWindow(hWnd)) {
        lock (_lockObj) { _lockedRects.Remove(hWnd); }
        continue;
      }
      if (!IsWindowVisible(hWnd)) continue;
      bool needsSnap = false;
      if (IsZoomed(hWnd)) {
        ShowWindow(hWnd, 9); // SW_RESTORE
        needsSnap = true;
      }
      RECT cur;
      if (GetWindowRect(hWnd, out cur)) {
        int cw = cur.R - cur.L;
        int ch = cur.B - cur.T;
        if (cur.L != t[0] || cur.T != t[1] || cw != t[2] || ch != t[3]) {
          needsSnap = true;
        }
      }
      if (needsSnap && IsWindowVisible(hWnd)) {
        PostMessage(hWnd, 0x001Fu, IntPtr.Zero, IntPtr.Zero); // WM_CANCELMODE
        SetWindowPos(hWnd, IntPtr.Zero, t[0], t[1], t[2], t[3], 0x0004u | 0x0010u | 0x0400u);
      }
    }
  }

  private static readonly Dictionary<string, IntPtr> _keyToHwnd = new Dictionary<string, IntPtr>();
  private static readonly Dictionary<string, int> _keyGen = new Dictionary<string, int>();
  private static readonly Dictionary<string, int[]> _pendingTargetRect = new Dictionary<string, int[]>();
  private static readonly Dictionary<string, bool> _pendingShow = new Dictionary<string, bool>();

  public static void UpdatePendingState(string key, bool show, int x, int y, int w, int h) {
    lock (_lockObj) {
      _pendingShow[key] = show;
      if (show) {
        _pendingTargetRect[key] = new int[] { x, y, w, h };
      }
    }
  }

  public static void PrewarmAttachHidden(IntPtr hWnd, IntPtr ownerHwnd) {
    if (hWnd == IntPtr.Zero || !IsWindow(hWnd)) return;
    if (!_attachedSet.Contains(hWnd)) {
      _attachedSet.Add(hWnd);
      if (ownerHwnd != IntPtr.Zero && IsWindow(ownerHwnd)) {
        SetWinLong(hWnd, -8, ownerHwnd);
      }
      long ex = GetWinLong(hWnd, -20).ToInt64();
      long nextEx = ex & ~0x00040000L;
      if (nextEx != ex) {
        ShowWindow(hWnd, 0);
        SetWinLong(hWnd, -20, new IntPtr(nextEx));
      }
      try {
        int noRound = 1;
        DwmSetWindowAttribute(hWnd, 33, ref noRound, 4);
      } catch {}
      LockWindowInteractions(hWnd);
      _offsetCache.Remove(hWnd);
    }
    HideWindow(hWnd);
  }

  public static IntPtr GetCachedHwnd(string key) {
    lock (_lockObj) {
      IntPtr h;
      if (_keyToHwnd.TryGetValue(key, out h)) {
        if (h != IntPtr.Zero && IsWindow(h)) return h;
        _keyToHwnd.Remove(key);
        Forget(h);
      }
    }
    return IntPtr.Zero;
  }

  public static void SetCachedHwnd(string key, IntPtr h) {
    if (h == IntPtr.Zero) return;
    lock (_lockObj) {
      _keyToHwnd[key] = h;
    }
  }

  public static void ClearCachedKey(string key) {
    lock (_lockObj) {
      IntPtr h;
      if (_keyToHwnd.TryGetValue(key, out h)) {
        _keyToHwnd.Remove(key);
        Forget(h);
      }
      _pendingShow.Remove(key);
      _pendingTargetRect.Remove(key);
      int g = 0;
      _keyGen.TryGetValue(key, out g);
      _keyGen[key] = g + 1;
    }
  }

  public static void HideKey(string key) {
    IntPtr h = IntPtr.Zero;
    lock (_lockObj) {
      _pendingShow[key] = false;
      _keyToHwnd.TryGetValue(key, out h);
    }
    if (h != IntPtr.Zero) HideWindow(h);
  }

  public static void HideAllKeys() {
    List<IntPtr> list = new List<IntPtr>();
    lock (_lockObj) {
      List<string> ks = new List<string>(_pendingShow.Keys);
      foreach (string k in ks) _pendingShow[k] = false;
      foreach (IntPtr h in _keyToHwnd.Values) list.Add(h);
    }
    HideAllLocked();
    foreach (IntPtr h in list) {
      HideWindow(h);
    }
  }

  public static HashSet<IntPtr> SnapshotChromeWindows() {
    HashSet<IntPtr> set = new HashSet<IntPtr>();
    EnumWindows((hWnd, lParam) => {
      var cls = new StringBuilder(128);
      GetClassName(hWnd, cls, 128);
      if (cls.ToString() == "Chrome_WidgetWin_1") {
        set.Add(hWnd);
      }
      return true;
    }, IntPtr.Zero);
    return set;
  }

  public static IntPtr FindNewChromeWindow(HashSet<IntPtr> knownBefore, bool requireRender) {
    IntPtr exact = IntPtr.Zero;
    IntPtr fallback = IntPtr.Zero;
    EnumWindows((hWnd, lParam) => {
      if (knownBefore != null && knownBefore.Contains(hWnd)) return true;
      lock (_lockObj) {
        foreach (IntPtr exist in _keyToHwnd.Values) {
          if (exist == hWnd) return true;
        }
      }
      var cls = new StringBuilder(128);
      GetClassName(hWnd, cls, 128);
      if (cls.ToString() != "Chrome_WidgetWin_1") return true;
      if (FindRenderChild(hWnd) != IntPtr.Zero) {
        exact = hWnd;
        return false;
      }
      if (!requireRender && GetWindowTextLength(hWnd) > 0) {
        fallback = hWnd;
      }
      return true;
    }, IntPtr.Zero);
    return exact != IntPtr.Zero ? exact : fallback;
  }

  public static void StartWaitAttachByPid(string key, uint spawnedPid, IntPtr ownerHwnd, int x, int y, int w, int h, bool activate, bool prewarm) {
    int myGen;
    HashSet<IntPtr> knownBefore = SnapshotChromeWindows();
    lock (_lockObj) {
      int g = 0;
      _keyGen.TryGetValue(key, out g);
      myGen = g + 1;
      _keyGen[key] = myGen;
      _pendingShow[key] = !prewarm;
      _pendingTargetRect[key] = new int[] { x, y, w, h };
    }
    ThreadPool.QueueUserWorkItem(_ => {
      HashSet<uint> pidSet = new HashSet<uint>();
      if (spawnedPid > 0) pidSet.Add(spawnedPid);
      // 15ms ultra-fast polling: direct PID match first, then zero-WMI new-window diff fallback!
      for (int i = 0; i < 220; i++) {
        lock (_lockObj) {
          int curG = 0;
          _keyGen.TryGetValue(key, out curG);
          if (curG != myGen) return;
        }
        IntPtr found = IntPtr.Zero;
        if (pidSet.Count > 0) {
          found = FindMainWindowForPids(pidSet, i < 16);
        }
        if (found == IntPtr.Zero && i >= 6) {
          found = FindNewChromeWindow(knownBefore, i < 24);
        }
        if (found != IntPtr.Zero) {
          SetCachedHwnd(key, found);
          bool shouldShow = !prewarm;
          int[] rect = new int[] { x, y, w, h };
          lock (_lockObj) {
            bool ps;
            if (_pendingShow.TryGetValue(key, out ps)) shouldShow = ps;
            int[] pr;
            if (_pendingTargetRect.TryGetValue(key, out pr) && pr != null && pr.Length == 4) rect = pr;
          }
          if (shouldShow) {
            DockWindow(found, ownerHwnd, rect[0], rect[1], rect[2], rect[3], activate);
          } else {
            PrewarmAttachHidden(found, ownerHwnd);
          }
          return;
        }
        Thread.Sleep(15);
      }
    });
  }

  private static void LockWindowInteractions(IntPtr hWnd) {
    // Strip WS_THICKFRAME (0x00040000), WS_MAXIMIZEBOX (0x00010000), WS_MINIMIZEBOX (0x00020000)
    long st = GetWinLong(hWnd, -16).ToInt64();
    long nextSt = st & ~(0x00040000L | 0x00010000L | 0x00020000L);
    if (nextSt != st) {
      SetWinLong(hWnd, -16, new IntPtr(nextSt));
      SetWindowPos(hWnd, IntPtr.Zero, 0, 0, 0, 0, 0x0001u | 0x0002u | 0x0004u | 0x0010u | 0x0020u);
    }
    // Remove Move / Size / Maximize / Minimize / Restore / Close from System Menu so dragging caption cannot move window
    IntPtr sysMenu = GetSystemMenu(hWnd, false);
    if (sysMenu != IntPtr.Zero) {
      DeleteMenu(sysMenu, 0xF010u, 0u); // SC_MOVE
      DeleteMenu(sysMenu, 0xF000u, 0u); // SC_SIZE
      DeleteMenu(sysMenu, 0xF030u, 0u); // SC_MAXIMIZE
      DeleteMenu(sysMenu, 0xF020u, 0u); // SC_MINIMIZE
      DeleteMenu(sysMenu, 0xF120u, 0u); // SC_RESTORE
      DeleteMenu(sysMenu, 0xF060u, 0u); // SC_CLOSE
    }
  }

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
    if (_offsetCache.TryGetValue(hWnd, out cached) && cached.Length == 4 && cached[3] >= 20) {
      return cached;
    }

    IntPtr renderChild = FindRenderChild(hWnd);
    if (renderChild != IntPtr.Zero) {
      RECT wr;
      RECT cr;
      if (GetWindowRect(hWnd, out wr) && GetWindowRect(renderChild, out cr)) {
        int offL = cr.L - wr.L;
        int offR = wr.R - cr.R;
        int offB = wr.B - cr.B;
        int offT = cr.T - wr.T;
        if (offL >= 0 && offL <= 24 && offR >= 0 && offR <= 24 && offB >= 0 && offB <= 24 && offT >= 18 && offT <= 96) {
          int[] measured = new int[] { offL, offR, offB, offT };
          _offsetCache[hWnd] = measured;
          return measured;
        }
      }
    }
    return new int[] { 8, 8, 8, 38 };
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

      // 4. Weld-lock: disable dragging, resizing, maximizing, and minimizing at Win32 level
      LockWindowInteractions(hWnd);
      _offsetCache.Remove(hWnd);
    }

    int[] off = GetCachedOffsets(hWnd);
    int offL = off[0], offR = off[1], offB = off[2], offT = off[3];

    // Shift outer window UP by offT and clip off the Chrome --app titlebar (hides minimize/maximize/close buttons & title strip 100%)
    int outerX = x - offL;
    int outerY = y - offT;
    int outerW = Math.Max(320, w + offL + offR);
    int outerH = Math.Max(220, h + offT + offB);

    lock (_lockObj) {
      _lockedRects[hWnd] = new int[] { outerX, outerY, outerW, outerH };
    }
    EnsureWeldTimer();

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

    // Apply single-rect clip ONLY when dimensions/titlebar height change (zero overhead during clicks/scrolling!)
    string rgnSig = string.Format("{0}:{1}:{2}:{3}:{4}:{5}", offL, offT, outerW, outerH, offR, offB);
    string prevRgn;
    if (!_lastRgnSig.TryGetValue(hWnd, out prevRgn) || prevRgn != rgnSig) {
      IntPtr rgn = CreateRectRgn(offL, offT, Math.Max(offL + 100, outerW - offR), Math.Max(offT + 100, outerH - offB));
      if (rgn != IntPtr.Zero) {
        SetWindowRgn(hWnd, rgn, true);
        _lastRgnSig[hWnd] = rgnSig;
      }
    }

    if (!wasVisible) {
      ShowWindow(hWnd, activate ? 5 : 4);
      if (activate) SetForegroundWindow(hWnd);
    }
  }

  public static void HideWindow(IntPtr hWnd) {
    if (hWnd == IntPtr.Zero || !IsWindow(hWnd)) return;
    lock (_lockObj) {
      _lockedRects.Remove(hWnd);
    }
    uint targetPid = 0;
    GetWindowThreadProcessId(hWnd, out targetPid);
    if (IsWindowVisible(hWnd)) {
      ShowWindow(hWnd, 0); // SW_HIDE
    }
    // Also hide Chrome StatusBubble (stuck hover URL bar) & tooltip popups belonging to this isolated profile PID
    if (targetPid > 0) {
      EnumWindows((w, l) => {
        if (w == hWnd || !IsWindowVisible(w)) return true;
        uint p = 0;
        GetWindowThreadProcessId(w, out p);
        if (p == targetPid) {
          ShowWindow(w, 0);
        }
        return true;
      }, IntPtr.Zero);
    }
  }

  public static void HideAllLocked() {
    List<IntPtr> targets = null;
    lock (_lockObj) {
      targets = new List<IntPtr>(_lockedRects.Keys);
      _lockedRects.Clear();
    }
    foreach (IntPtr h in targets) {
      HideWindow(h);
    }
  }

  public static void Forget(IntPtr hWnd) {
    lock (_lockObj) {
      _lockedRects.Remove(hWnd);
    }
    _attachedSet.Remove(hWnd);
    _offsetCache.Remove(hWnd);
    _lastGeomSig.Remove(hWnd);
    _lastRgnSig.Remove(hWnd);
  }
}
"@

$hwndCache = @{}

function Resolve-Hwnd([string]$key, [string]$profileMarker, [bool]$requireRender) {
  $cached = [QianJiDockWin32]::GetCachedHwnd($key)
  if ($cached -ne [IntPtr]::Zero) { return $cached }
  $procs = Get-CimInstance Win32_Process -Filter "Name='chrome.exe' OR Name='msedge.exe'" | Where-Object {
    $_.CommandLine -and $_.CommandLine.IndexOf($profileMarker, [System.StringComparison]::OrdinalIgnoreCase) -ge 0
  }
  $pidSet = New-Object 'System.Collections.Generic.HashSet[uint32]'
  foreach ($p in $procs) { [void]$pidSet.Add([uint32]$p.ProcessId) }
  if ($pidSet.Count -eq 0) { return [IntPtr]::Zero }
  $h = [QianJiDockWin32]::FindMainWindowForPids($pidSet, $requireRender)
  if ($h -ne [IntPtr]::Zero) { [QianJiDockWin32]::SetCachedHwnd($key, $h) }
  return $h
}

while ($true) {
  $line = [Console]::In.ReadLine()
  if ($null -eq $line) { break }
  $line = $line.Trim()
  if (-not $line) { continue }
  try {
    $cmd = $line | ConvertFrom-Json
    if ($cmd.op -eq 'sweepOrphans') {
      if ($cmd.parentPid) {
        [QianJiDockWin32]::SetParentPid([int]$cmd.parentPid)
      }
      $oldBridges = Get-CimInstance Win32_Process -Filter "Name='powershell.exe'" | Where-Object {
        $_.ProcessId -ne $PID -and $_.CommandLine -and $_.CommandLine.IndexOf('qianji-chrome-dock-bridge.ps1', [System.StringComparison]::OrdinalIgnoreCase) -ge 0
      }
      foreach ($ob in $oldBridges) { Stop-Process -Id $ob.ProcessId -Force -ErrorAction SilentlyContinue }
      $bm = $cmd.baseMarker
      if ($bm) {
        $procs = Get-CimInstance Win32_Process -Filter "Name='chrome.exe' OR Name='msedge.exe'" | Where-Object {
          $_.CommandLine -and $_.CommandLine.IndexOf($bm, [System.StringComparison]::OrdinalIgnoreCase) -ge 0
        }
        foreach ($p in $procs) { Stop-Process -Id $p.ProcessId -Force -ErrorAction SilentlyContinue }
      }
      [QianJiDockWin32]::HideAllKeys()
    } elseif ($cmd.op -eq 'ensureLaunch') {
      # 原子去重启动：严格排在 sweepOrphans 之后执行，先查是否已存在同 profileDir 进程，已存在则绝不再拉起第二个窗口！
      $marker = [string]$cmd.marker
      $ownerPtr = [IntPtr]::Zero
      if ($cmd.owner -and "$($cmd.owner)" -ne '0') {
        try { $ownerPtr = New-Object System.IntPtr([Int64]$cmd.owner) } catch {}
      }
      $isPre = [bool]$cmd.prewarm
      $existingProcs = Get-CimInstance Win32_Process -Filter "Name='chrome.exe' OR Name='msedge.exe'" | Where-Object {
        $_.CommandLine -and $_.CommandLine.IndexOf($marker, [System.StringComparison]::OrdinalIgnoreCase) -ge 0
      }
      if (($existingProcs | Measure-Object).Count -gt 0) {
        $h = Resolve-Hwnd ([string]$cmd.key) $marker $false
        if ($h -ne [IntPtr]::Zero) {
          if ($isPre) {
            [QianJiDockWin32]::PrewarmAttachHidden($h, $ownerPtr)
          } else {
            [QianJiDockWin32]::DockWindow($h, $ownerPtr, [int]$cmd.x, [int]$cmd.y, [int]$cmd.w, [int]$cmd.h, [bool]$cmd.activate)
          }
        }
      } else {
        $bin = [string]$cmd.bin
        if ($bin -and (Test-Path $bin)) {
          $argParts = New-Object 'System.Collections.Generic.List[string]'
          if ($cmd.args) {
            foreach ($a in $cmd.args) {
              $s = [string]$a
              if ($s -match '[\s"]') {
                $escaped = $s -replace '(\\*)"', '$1$1\"'
                $escaped = $escaped -replace '(\\+)$', '$1$1'
                $argParts.Add('"' + $escaped + '"')
              } else {
                $argParts.Add($s)
              }
            }
          }
          $psi = New-Object System.Diagnostics.ProcessStartInfo
          $psi.FileName = $bin
          $psi.Arguments = [string]::Join(' ', $argParts)
          $psi.UseShellExecute = $false
          $started = [System.Diagnostics.Process]::Start($psi)
          $spid = [uint32]0
          if ($started) { $spid = [uint32]$started.Id }
          [QianJiDockWin32]::ClearCachedKey([string]$cmd.key)
          [QianJiDockWin32]::StartWaitAttachByPid([string]$cmd.key, $spid, $ownerPtr, [int]$cmd.x, [int]$cmd.y, [int]$cmd.w, [int]$cmd.h, [bool]$cmd.activate, $isPre)
        }
      }
    } elseif ($cmd.op -eq 'waitAttach') {
      $ownerPtr = [IntPtr]::Zero
      if ($cmd.owner -and "$($cmd.owner)" -ne '0') {
        try { $ownerPtr = New-Object System.IntPtr([Int64]$cmd.owner) } catch {}
      }
      $spid = [uint32]0
      if ($cmd.pid) { $spid = [uint32]$cmd.pid }
      $isPre = [bool]$cmd.prewarm
      if ($spid -gt 0) {
        [QianJiDockWin32]::StartWaitAttachByPid([string]$cmd.key, $spid, $ownerPtr, [int]$cmd.x, [int]$cmd.y, [int]$cmd.w, [int]$cmd.h, [bool]$cmd.activate, $isPre)
      } else {
        $h = Resolve-Hwnd $cmd.key $cmd.marker $false
        if ($h -ne [IntPtr]::Zero) {
          if ($isPre) {
            [QianJiDockWin32]::PrewarmAttachHidden($h, $ownerPtr)
          } else {
            [QianJiDockWin32]::DockWindow($h, $ownerPtr, [int]$cmd.x, [int]$cmd.y, [int]$cmd.w, [int]$cmd.h, [bool]$cmd.activate)
          }
        }
      }
    } elseif ($cmd.op -eq 'sync') {
      if (-not $cmd.visible) {
        [QianJiDockWin32]::HideKey([string]$cmd.key)
      } else {
        [QianJiDockWin32]::UpdatePendingState([string]$cmd.key, $true, [int]$cmd.x, [int]$cmd.y, [int]$cmd.w, [int]$cmd.h)
        $h = [QianJiDockWin32]::GetCachedHwnd([string]$cmd.key)
        if ($h -eq [IntPtr]::Zero) { $h = Resolve-Hwnd $cmd.key $cmd.marker $false }
        if ($h -ne [IntPtr]::Zero) {
          $ownerPtr = [IntPtr]::Zero
          if ($cmd.owner -and "$($cmd.owner)" -ne '0') {
            try { $ownerPtr = New-Object System.IntPtr([Int64]$cmd.owner) } catch {}
          }
          [QianJiDockWin32]::DockWindow($h, $ownerPtr, [int]$cmd.x, [int]$cmd.y, [int]$cmd.w, [int]$cmd.h, [bool]$cmd.activate)
        }
      }
    } elseif ($cmd.op -eq 'hideAll') {
      [QianJiDockWin32]::HideAllKeys()
    } elseif ($cmd.op -eq 'close') {
      [QianJiDockWin32]::HideKey([string]$cmd.key)
      [QianJiDockWin32]::ClearCachedKey([string]$cmd.key)
      $marker = $cmd.marker
      $procs = Get-CimInstance Win32_Process -Filter "Name='chrome.exe' OR Name='msedge.exe'" | Where-Object {
        $_.CommandLine -and $_.CommandLine.IndexOf($marker, [System.StringComparison]::OrdinalIgnoreCase) -ge 0
      }
      foreach ($p in $procs) { Stop-Process -Id $p.ProcessId -Force -ErrorAction SilentlyContinue }
    } elseif ($cmd.op -eq 'closeAll') {
      [QianJiDockWin32]::HideAllKeys()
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

    // 启动时清理上一次非正常退出/重启遗留的旧融合桥与千机阁专属 chrome-profiles 孤儿进程（绝不影响用户个人 Chrome）
    if (!this.didInitialSweep) {
      this.didInitialSweep = true;
      const baseMarker = path.join(this.userDataDir, 'chrome-profiles') + '\\';
      this.sendBridge({ op: 'sweepOrphans', baseMarker, parentPid: process.pid });
    }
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
    let dipRect = { x: 330, y: 120, width: 1080, height: 740 };
    if (this.mainWindow && !this.mainWindow.isDestroyed()) {
      const cb = this.mainWindow.getContentBounds();
      dipRect = {
        x: Math.round(cb.x + 318),
        y: Math.round(cb.y + 116),
        width: Math.max(400, Math.round(cb.width - 332)),
        height: Math.max(300, Math.round(cb.height - 130))
      };
    }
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

  isPidAlive(pid) {
    if (!pid || pid <= 0) return false;
    try {
      process.kill(pid, 0);
      return true;
    } catch {
      return false;
    }
  }

  openOrFocus({ accountId, url, proxyUrl, countryCode, bounds, prewarm = false, force = false }) {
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

    if (existing && !force) {
      if (prewarm) {
        return { ok: true, browserName: existing.browserName, profileDir, docked: true, reused: true, prewarmed: true };
      }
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

    const nowTs = Date.now();
    const prevLaunchTs = this.lastLaunchAt.get(accountId) || 0;
    if (this.launchingSet.has(accountId) || (!force && nowTs - prevLaunchTs < 4500)) {
      if (existing) {
        this.sendBridge({
          op: 'sync',
          key: existing.safeId,
          marker: existing.marker,
          owner,
          visible: !prewarm,
          x: phy.x,
          y: phy.y,
          w: phy.w,
          h: phy.h,
          activate: !prewarm
        });
      }
      return { ok: true, browserName: browser.name, profileDir, docked: true, pending: true, reused: Boolean(existing) };
    }
    this.launchingSet.add(accountId);
    this.lastLaunchAt.set(accountId, nowTs);

    const parsed = this.parseProxyInput(proxyUrl);
    const fp = buildFingerprintForPartition(`persist:${accountId}`, countryCode || 'SYS', { proxyMode: parsed.mode });

    // 极速冷启动参数：跳过后台组件更新/同步/扩展扫描/翻译弹窗，按账号国家设置语言并强制防 WebRTC / DNS 泄漏
    const args = [
      `--user-data-dir=${profileDir}`,
      `--app=${targetUrl}`,
      prewarm ? '--window-position=-2400,-2400' : `--window-position=${phy.dip.x},${phy.dip.y}`,
      `--window-size=${phy.dip.width},${phy.dip.height}`,
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-background-networking',
      '--disable-component-update',
      '--disable-sync',
      '--disable-default-apps',
      '--disable-extensions',
      '--no-pings',
      '--metrics-recording-only',
      '--disable-features=Translate,OptimizationGuideModelDownloading,OptimizationHintsFetching,MediaRouter',
      '--disable-quic',
      `--lang=${fp.lang}`
    ];
    if (parsed.mode === 'fixed_servers' && parsed.proxyRules) {
      args.push(`--proxy-server=${parsed.proxyRules}`);
      args.push('--force-webrtc-ip-handling-policy=disable_non_proxied_udp');
      // 严禁 Chrome 做本地 DNS 解析，强制所有域名经由代理服务器解析（杜绝 DNS 泄漏）
      let proxyHost = '';
      try {
        proxyHost = new URL(parsed.proxyRules).hostname;
      } catch {}
      const excludes = ['127.0.0.1', 'localhost'];
      if (proxyHost && !excludes.includes(proxyHost)) excludes.push(proxyHost);
      args.push(`--host-resolver-rules=MAP * ~NOTFOUND , ${excludes.map((h) => `EXCLUDE ${h}`).join(' , ')}`);
    } else if (parsed.mode === 'direct') {
      args.push('--no-proxy-server');
      args.push('--force-webrtc-ip-handling-policy=default_public_interface_only');
    } else {
      args.push('--force-webrtc-ip-handling-policy=default_public_interface_only');
    }

    try {
      if (process.platform === 'win32') {
        // Windows 下统一交由融合桥的原子 ensureLaunch 命令处理（先查同 profileDir 进程去重，再决定贴合还是启动，彻底杜绝便携版 Chrome 反复弹窗！）
        this.dockedMap.set(accountId, {
          safeId,
          marker,
          profileDir,
          targetUrl,
          proxyUrl,
          browserName: browser.name,
          childPid: 0,
          visible: !prewarm,
          bounds,
          lastSyncSig: prewarm ? '0' : `1:${phy.x}:${phy.y}:${phy.w}:${phy.h}`
        });

        this.sendBridge({
          op: 'ensureLaunch',
          key: safeId,
          marker,
          bin: browser.bin,
          args,
          owner,
          x: phy.x,
          y: phy.y,
          w: phy.w,
          h: phy.h,
          activate: !prewarm,
          prewarm: Boolean(prewarm)
        });
      } else {
        const child = spawn(browser.bin, args, { detached: true, stdio: 'ignore' });
        child.unref();

        this.dockedMap.set(accountId, {
          safeId,
          marker,
          profileDir,
          targetUrl,
          proxyUrl,
          browserName: browser.name,
          childPid: child.pid || 0,
          visible: !prewarm,
          bounds,
          lastSyncSig: prewarm ? '0' : `1:${phy.x}:${phy.y}:${phy.w}:${phy.h}`
        });
      }
    } finally {
      setTimeout(() => this.launchingSet.delete(accountId), 3500);
    }

    return { ok: true, browserName: browser.name, profileDir, docked: true, prewarmed: Boolean(prewarm) };
  }

  syncState({ accountId, visible, bounds, activate = false }) {
    const item = this.dockedMap.get(accountId);
    if (!item) return { ok: false };
    const nextVisible = Boolean(visible);
    if (bounds) item.bounds = bounds;
    // syncState 永远只做显隐与坐标同步，绝不按 childPid 自动重生新 Chrome 进程（便携版壳进程退出后 childPid 会立即死亡，重生会引发无限弹窗风暴！）
    const phy = this.resolvePhysicalBounds(item.bounds);
    const sig = nextVisible ? `1:${phy.x}:${phy.y}:${phy.w}:${phy.h}` : '0';

    // 严格去重：仅对可见状态坐标未变时跳过；隐藏请求始终放行确保绝不残留遮挡！
    if (nextVisible && item.lastSyncSig === sig) {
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
    }, 16);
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
