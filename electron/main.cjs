const { app, BrowserWindow, ipcMain, session, dialog, shell, net, clipboard, nativeTheme, Menu, webContents, safeStorage } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const tcpNet = require('net');
const { spawn } = require('child_process');
const { pathToFileURL } = require('url');
const { SingBoxManager } = require('./singbox.cjs');
const { buildFingerprintForPartition, buildAcceptLanguageHeader, buildInjectionScript } = require('./fingerprint.cjs');
const { applyFingerprintWhenReady, buildUserAgent } = require('./fingerprint-apply.cjs');
const {
  assertTrustedIpcSender,
  getIpcLevel,
  sanitizeSecrets,
  SecurityAuditLog,
  encryptBackupPayload,
  decryptBackupPayload,
  inspectSkillRisk,
  buildDiagnosticInfo
} = require('./security.cjs');
const { TranslateCache } = require('./translate-cache.cjs');

// 统一安全审计日志实例（app 就绪前惰性初始化）
let securityAuditLog = null;
let translateCacheInstance = null;
function getAuditLog() {
  if (!securityAuditLog) {
    securityAuditLog = new SecurityAuditLog(app.getPath('userData'));
  }
  return securityAuditLog;
}
function secureHandle(channel, handler, options = {}) {
  const level = getIpcLevel(channel);
  ipcMain.handle(channel, async (event, ...args) => {
    assertTrustedIpcSender(event, channel, getAuditLog());
    const started = Date.now();
    try {
      const result = await handler(event, ...args);
      if (options.audit || level === 'system') {
        getAuditLog().record({
          category: 'ipc',
          channel,
          level,
          ok: !(result && result.ok === false),
          latencyMs: Date.now() - started,
          detail: options.detail ? options.detail(...args, result) : ''
        });
      }
      return result;
    } catch (err) {
      getAuditLog().record({
        category: 'ipc-error',
        channel,
        level,
        ok: false,
        latencyMs: Date.now() - started,
        detail: sanitizeSecrets(err?.message || 'error')
      });
      throw err;
    }
  });
}

// 同一窗口同样的指纹只应用一次（避免多余的重载）；指纹变化(如国家改了)才会重新应用
const appliedFpSig = new WeakMap();
function applyFpLive(contents, fp) {
  const sig = `${fp.timezone}|${fp.lang}|${fp.proxyMode}|${fp.uaFullVersion}`;
  if (appliedFpSig.get(contents) === sig) return Promise.resolve();
  appliedFpSig.set(contents, sig);
  return applyFingerprintWhenReady(contents, fp, (...a) => console.warn('[fp]', ...a)).catch(() => {});
}
const { LocalMcpServer } = require('./mcp-server.cjs');
const { ChromeDockManager } = require('./chrome-dock.cjs');
const { checkIpPurity, scanVpnGateNodes, exportVpnGateMihomo, parseVpnGateCsv } = require('./vpngate-purity.cjs');
const { MAINSTREAM_COUNTRIES, annotateNodesWithHistory, importLocalOvpnFolder, syncRemoteRadarSpace, MihomoRadarManager } = require('./mihomo-radar.cjs');

// 永久固定用户数据目录（在任何更新、免安装版与正式安装版切换时 100% 保留全部登录态、Cookie、代理与设置，绝不丢失！）
(function lockPersistentUserDataDir() {
  try {
    const appDataRoot = app.getPath('appData');
    const candidates = ['aihub-studio', 'qianjige-studio', '千机阁'].map((name) => path.join(appDataRoot, name));

    const scoreDir = (dir) => {
      if (!fs.existsSync(dir)) return -1;
      let score = 0;
      const stateFile = path.join(dir, 'aihub-studio-state.json');
      if (fs.existsSync(stateFile)) {
        score += 5;
        try {
          const stat = fs.statSync(stateFile);
          if (stat.size > 4000) score += 10;
        } catch {}
      }
      const partDir = path.join(dir, 'Partitions');
      if (fs.existsSync(partDir)) {
        try {
          const subs = fs.readdirSync(partDir);
          score += subs.length * 20;
        } catch {}
      }
      const chromeDir = path.join(dir, 'chrome-profiles');
      if (fs.existsSync(chromeDir)) {
        try {
          const subs = fs.readdirSync(chromeDir);
          score += subs.length * 25;
        } catch {}
      }
      return score;
    };

    let bestDir = '';
    let bestScore = 0;
    for (const dir of candidates) {
      const s = scoreDir(dir);
      if (s > bestScore) {
        bestScore = s;
        bestDir = dir;
      }
    }

    // 若已有历史数据目录（如原免安装版 aihub-studio），强制复用并永久锁定；全新安装统一锁定到 qianjige-studio
    const finalDir = bestDir || path.join(appDataRoot, 'qianjige-studio');
    fs.mkdirSync(finalDir, { recursive: true });
    app.setPath('userData', finalDir);
  } catch {}
})();

// 国内主流平台直连绕过清单：确保所有国内网站直接走本地网络，不绕海外代理出口
const CN_BYPASS_RULES = [
  'localhost',
  '127.0.0.1',
  '<local>',
  '*.cn',
  '*.deepseek.com',
  '*.moonshot.cn',
  '*.aliyun.com',
  '*.aliyuncs.com',
  '*.doubao.com',
  '*.xiaohongshu.com',
  '*.xhscdn.com',
  '*.bilibili.com',
  '*.hdslb.com',
  '*.bilivideo.com',
  '*.douyin.com',
  '*.douyinpic.com',
  '*.douyinvod.com',
  '*.toutiao.com',
  '*.toutiaoimg.com',
  '*.bytedance.com',
  '*.byteimg.com',
  '*.snssdk.com',
  '*.baidu.com',
  '*.qq.com',
  '*.weixin.qq.com',
  '*.weibo.com',
  '*.zhihu.com',
  '*.taobao.com',
  '*.jd.com'
].join(',');

function checkTcpPort(host, port, timeoutMs = 350) {
  return new Promise((resolve) => {
    const socket = new tcpNet.Socket();
    let done = false;
    const finish = (ok) => {
      if (!done) {
        done = true;
        try { socket.destroy(); } catch {}
        resolve(ok);
      }
    };
    socket.setTimeout(timeoutMs);
    socket.once('connect', () => finish(true));
    socket.once('timeout', () => finish(false));
    socket.once('error', () => finish(false));
    socket.connect(Number(port), host);
  });
}

// 真实校验本机 SOCKS5 协议握手（发送标准 3 字节 0x05 0x01 0x00，必须收到 0x05 应答），彻底杜绝 iKuuuVPN/Clash 将 HTTP 端口误当 SOCKS5 导致长期超时掉线！
function checkSocks5Handshake(host, port, timeoutMs = 450) {
  return new Promise((resolve) => {
    const socket = new tcpNet.Socket();
    let done = false;
    const finish = (ok) => {
      if (!done) {
        done = true;
        try { socket.destroy(); } catch {}
        resolve(ok);
      }
    };
    socket.setTimeout(timeoutMs);
    socket.once('connect', () => {
      try {
        socket.write(Buffer.from([0x05, 0x01, 0x00]));
      } catch {
        finish(false);
      }
    });
    socket.once('data', (buf) => {
      finish(Boolean(buf && buf.length >= 2 && buf[0] === 0x05 && buf[1] !== 0xff));
    });
    socket.once('timeout', () => finish(false));
    socket.once('error', () => finish(false));
    socket.once('close', () => finish(false));
    socket.connect(Number(port), host);
  });
}

const localPortHealthCache = new Map(); // "proto:host:port" -> { ok, expiresAt }
async function isLocalProxyHealthy(scheme, host, port) {
  const key = `${scheme}:${host}:${port}`;
  const cached = localPortHealthCache.get(key);
  if (cached && cached.expiresAt > Date.now()) return cached.ok;
  const ok =
    scheme === 'socks5' || scheme === 'socks'
      ? await checkSocks5Handshake(host, port, 450)
      : await checkTcpPort(host, port, 400);
  localPortHealthCache.set(key, { ok, expiresAt: Date.now() + 8000 });
  return ok;
}

// 识别是否为本机共享 VPN 客户端常规端口（如 Clash / iKuuuVPN / v2rayN 的 7890/7891/7897/10808 等），
// 这类本地共享路由器允许用户随时切换线路，绝不可因切换节点而触发 127.0.0.1:9 断网熔断！
function isLocalSharedVpnProxy(proxyRules) {
  const m = String(proxyRules || '').match(/^(?:https?|socks5?):\/\/(127\.0\.0\.1|localhost):(\d+)/i);
  if (!m) return false;
  const port = Number(m[2]);
  return [7890, 7891, 7892, 7897, 1080, 10808, 10809, 1081, 20170, 20171, 20172, 17890].includes(port);
}

// 启用简体中文优先、高分屏锐利字体渲染、关闭会拖慢 HTTP 代理的 QUIC/UDP 探测，并禁止后台网页休眠断连（保障 Muse/AI 长连接稳定在线）
app.commandLine.appendSwitch('lang', 'zh-CN');
app.commandLine.appendSwitch('high-dpi-support', '1');
app.commandLine.appendSwitch('enable-font-antialiasing');
app.commandLine.appendSwitch('disable-gpu-sandbox');
app.commandLine.appendSwitch('disable-quic');
app.commandLine.appendSwitch('disable-background-timer-throttling');
app.commandLine.appendSwitch('disable-renderer-backgrounding');
app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');

// 全局防闪退保护：捕获未处理异常并记录日志，避免进程莫名退出
const logCrash = (tag, err) => {
  try {
    const logPath = path.join(app.getPath('userData'), 'aihub-runtime.log');
    const msg = `[${new Date().toISOString()}] [${tag}] ${err?.stack || err}\n`;
    fs.appendFileSync(logPath, msg, 'utf8');
  } catch {}
};

process.on('uncaughtException', (err) => logCrash('uncaughtException', err));
process.on('unhandledRejection', (err) => logCrash('unhandledRejection', err));

// 单实例锁：重复双击启动器时直接唤醒已打开的窗口，而不是冲突闪退
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
    }
  });
}

let mainWindow = null;
const detachedWindows = new Map();
let singboxManager = null;
let mihomoRadarManager = null;
let mcpServer = null;
let chromeDockManager = null;
// 保存带认证信息的代理凭据，按 partition 存储
const proxyAuthMap = new Map();
// 记住每个 partition 的深度防关联指纹画像，供 webview-preload 同步查询
const partitionFingerprintMap = new Map();
const configuredSessions = new WeakSet();

const PROJECT_ROOT = path.resolve(__dirname, '..');
const BUILTIN_SKILLS_DIR =
  app.isPackaged && fs.existsSync(path.join(process.resourcesPath, 'skills'))
    ? path.join(process.resourcesPath, 'skills')
    : path.join(PROJECT_ROOT, 'skills');
const SINGBOX_BIN_NAME =
  process.platform === 'win32'
    ? 'sing-box.exe'
    : process.platform === 'darwin'
      ? `sing-box-darwin-${process.arch === 'arm64' ? 'arm64' : 'amd64'}`
      : 'sing-box';
const SINGBOX_BIN_PATH =
  app.isPackaged || fs.existsSync(path.join(process.resourcesPath || '', 'bin', SINGBOX_BIN_NAME))
    ? path.join(process.resourcesPath, 'bin', SINGBOX_BIN_NAME)
    : path.join(PROJECT_ROOT, 'bin', SINGBOX_BIN_NAME);
const MIHOMO_BIN_NAME =
  process.platform === 'win32'
    ? 'mihomo.exe'
    : process.platform === 'darwin'
      ? `mihomo-darwin-${process.arch === 'arm64' ? 'arm64' : 'amd64'}`
      : 'mihomo';
const MIHOMO_BIN_PATH =
  app.isPackaged || fs.existsSync(path.join(process.resourcesPath || '', 'bin', MIHOMO_BIN_NAME))
    ? path.join(process.resourcesPath, 'bin', MIHOMO_BIN_NAME)
    : path.join(PROJECT_ROOT, 'bin', MIHOMO_BIN_NAME);

function getStateFilePath() {
  return path.join(app.getPath('userData'), 'aihub-studio-state.json');
}

function getUserSkillsDir() {
  const dir = path.join(app.getPath('userData'), 'user-skills');
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return dir;
}

function createWindow() {
  const iconPath = path.join(PROJECT_ROOT, 'assets', 'qianji-logo.png');
  mainWindow = new BrowserWindow({
    width: 1560,
    height: 940,
    minWidth: 1120,
    minHeight: 700,
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#0c0d10' : '#f3efe6',
    frame: false,
    titleBarStyle: 'hidden',
    title: '千机阁 · 多 AI 独立隔离协作工作室',
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      webviewTag: true,
      spellcheck: false
    }
  });

  chromeDockManager?.setMainWindow(mainWindow);

  const devUrl = process.env.AIHUB_DEV_URL;
  if (devUrl) {
    mainWindow.loadURL(devUrl);
  } else {
    mainWindow.loadFile(path.join(PROJECT_ROOT, 'dist', 'index.html'));
  }

  mainWindow.on('maximize', () => {
    mainWindow?.webContents.send('window:maximized', true);
    mainWindow?.webContents.send('window:boundsChanged');
    setTimeout(() => chromeDockManager?.resyncVisible(), 60);
  });
  mainWindow.on('unmaximize', () => {
    mainWindow?.webContents.send('window:maximized', false);
    mainWindow?.webContents.send('window:boundsChanged');
    setTimeout(() => chromeDockManager?.resyncVisible(), 60);
  });
  mainWindow.on('move', () => {
    chromeDockManager?.resyncVisible();
    mainWindow?.webContents.send('window:boundsChanged');
  });
  mainWindow.on('resize', () => {
    chromeDockManager?.resyncVisible();
    mainWindow?.webContents.send('window:boundsChanged');
  });
  mainWindow.on('minimize', () => {
    chromeDockManager?.hideAll();
  });
  mainWindow.on('hide', () => {
    chromeDockManager?.hideAll();
  });
  mainWindow.on('restore', () => {
    setTimeout(() => mainWindow?.webContents.send('window:boundsChanged'), 120);
  });
  mainWindow.on('show', () => {
    setTimeout(() => mainWindow?.webContents.send('window:boundsChanged'), 120);
  });
  mainWindow.on('closed', () => {
    chromeDockManager?.dispose();
    mainWindow = null;
  });
}

// 防弹窗风暴状态（统一限制授权弹窗单源复用、全局上限与 Google 登录通知防抖）
const activeAuthPopups = new Map();
const lastPopupAtByWebContents = new Map();
const lastGoogleAuthSentAt = new Map();

// 拦截所有 webview 内部的新窗口打开请求，转发给前端在当前浮窗内开子页（不丢滚动条）
app.on('web-contents-created', (_event, contents) => {
  if (contents.getType() === 'webview') {
    // 登记存活的账号窗口，并立即应用该账号的指纹（WebRTC / 时区 / 语言 / UA）
    liveWebviews.add(contents);
    contents.once('destroyed', () => {
      liveWebviews.delete(contents);
      lastPopupAtByWebContents.delete(contents.id);
      lastGoogleAuthSentAt.delete(contents.id);
      const oldPop = activeAuthPopups.get(contents.id);
      activeAuthPopups.delete(contents.id);
      if (oldPop && !oldPop.isDestroyed()) {
        try { oldPop.close(); } catch {}
      }
    });
    const fpNow = getFingerprintForSession(contents.session);
    applyFpLive(contents, fpNow);
    // 给每个隔离网页补充原生简体中文右键菜单（复制、粘贴、剪切、撤销、刷新、后退等）
    contents.on('context-menu', (_e, params) => {
      const menuItems = [];
      if (params.isEditable) {
        menuItems.push(
          { label: '撤销', role: 'undo' },
          { label: '重做', role: 'redo' },
          { type: 'separator' },
          { label: '剪切', role: 'cut' },
          { label: '复制', role: 'copy' },
          { label: '粘贴', role: 'paste' },
          { label: '全选', role: 'selectAll' }
        );
      } else {
        if (params.selectionText) {
          menuItems.push({ label: '复制选中文字', role: 'copy' });
        }
        if (params.linkURL) {
          menuItems.push(
            {
              label: '复制链接地址',
              click: () => clipboard.writeText(params.linkURL)
            },
            {
              label: '在系统默认浏览器打开链接',
              click: () => shell.openExternal(params.linkURL)
            }
          );
        }
        if (menuItems.length > 0) menuItems.push({ type: 'separator' });
        menuItems.push(
          { label: '返回上一页', enabled: contents.canGoBack(), click: () => contents.goBack() },
          { label: '前进下一页', enabled: contents.canGoForward(), click: () => contents.goForward() },
          { label: '刷新当前页面', click: () => contents.reload() }
        );
      }
      if (menuItems.length > 0) {
        Menu.buildFromTemplate(menuItems).popup();
      }
    });

    // UA 的大版本必须和内置 Chromium 内核一致，否则会被 Client Hints / 特性检测识破
    const CLEAN_CHROME_UA = buildUserAgent();
    const AUTH_POPUP_RE =
      /accounts\.google\.com|auth\.openai\.com|auth0\.com|appleid\.apple\.com|login\.microsoftonline\.com|github\.com\/login|accounts\.x\.ai|auth\.meta\.com|stripe\.com|link\.com|link\.co|paypal\.com|checkout\.|connect\.|connector|authorize|consent|billing|wallet|passport\.|oauth|servicelogin|\/login\b|\/signin\b|\/sign-in\b|\/auth\//i;
    const AI_OPENER_RE = /muse\.ai|claude\.ai|chatgpt\.com|openai\.com|grok\.com|x\.ai|deepseek\.com|kimi\.|doubao\.com|tongyi\.aliyun\.com/i;

    const SAFE_WEB_PROTO_RE = /^(https?:|about:|blob:|data:|javascript:)/i;
    const blockUnknownProtocol = (event, url) => {
      const u = String(url || '').trim();
      if (u && !SAFE_WEB_PROTO_RE.test(u)) {
        event.preventDefault();
      }
    };
    // 彻底拦截抖音/小红书/B站等网页触发的私有协议探测（如 bitbrowser://、douyin://、snssdk://、adspower://），杜绝弹出 Windows「需要使用新应用以打开此链接」烦人弹窗！
    contents.on('will-navigate', (event, url) => blockUnknownProtocol(event, url));
    contents.on('will-redirect', (event, url) => blockUnknownProtocol(event, url));
    contents.on('will-frame-navigate', (event) => blockUnknownProtocol(event, event?.url));

    contents.setWindowOpenHandler(({ url, frameName, features, disposition }) => {
      const openerUrl = (() => {
        try {
          return contents.getURL() || '';
        } catch {
          return '';
        }
      })();
      let targetUrl = (url || '').trim();
      // 规范化协议相对路径与相对路径（如抖音/小红书/B站常见的 //www.douyin.com/user/... 或 /user/...），避免误丢弃点击
      if (targetUrl && targetUrl !== 'about:blank' && !/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(targetUrl)) {
        try {
          if (openerUrl && /^https?:\/\//i.test(openerUrl)) {
            targetUrl = new URL(targetUrl, openerUrl).toString();
          } else if (targetUrl.startsWith('//')) {
            targetUrl = `https:${targetUrl}`;
          }
        } catch {}
      }
      if (targetUrl && !SAFE_WEB_PROTO_RE.test(targetUrl)) {
        return { action: 'deny' };
      }
      // 提前拦截任何平台发起的 Google 账号 OAuth 弹窗：5秒防抖后通知前端切换融合窗，杜绝背景重试反复弹窗
      if (/accounts\.google\.com/i.test(targetUrl)) {
        const nowTs = Date.now();
        const prevTs = lastGoogleAuthSentAt.get(contents.id) || 0;
        if (nowTs - prevTs >= 5000 && mainWindow && !mainWindow.isDestroyed()) {
          lastGoogleAuthSentAt.set(contents.id, nowTs);
          mainWindow.webContents.send('webview:google-auth-detected', {
            webContentsId: contents.id,
            url: targetUrl
          });
        }
        return { action: 'deny' };
      }

      const isBlankPopup = !targetUrl || targetUrl === 'about:blank';
      const isAuthUrl = AUTH_POPUP_RE.test(targetUrl);
      const hasPopupFeatures = Boolean(features && /width=|height=|popup/i.test(features));
      const isAiConnectorPopup = AI_OPENER_RE.test(openerUrl) && (isAuthUrl || hasPopupFeatures);

      // 仅对真正的登录/OAuth/带明确小弹窗尺寸参数的授权连接弹窗放行；普通外链一律走卡片内子页，绝不乱弹外部/浮动窗口！
      if (isBlankPopup || isAuthUrl || hasPopupFeatures || isAiConnectorPopup) {
        const nowTs = Date.now();
        const prevPopTs = lastPopupAtByWebContents.get(contents.id) || 0;
        if (nowTs - prevPopTs < 500) {
          return { action: 'deny' };
        }

        // 若当前源页面已有未关闭的授权弹窗，直接聚焦并复用该弹窗，绝不层叠弹出第二个窗口！
        const existingPop = activeAuthPopups.get(contents.id);
        if (existingPop && !existingPop.isDestroyed()) {
          try {
            if (/^https?:\/\//i.test(targetUrl) && existingPop.webContents.getURL() !== targetUrl) {
              existingPop.loadURL(targetUrl).catch(() => {});
            }
            if (existingPop.isMinimized()) existingPop.restore();
            existingPop.focus();
          } catch {}
          lastPopupAtByWebContents.set(contents.id, nowTs);
          return { action: 'deny' };
        }

        // 全局同时存活授权弹窗上限 2 个，超限直接聚焦最近弹窗
        let aliveCount = 0;
        let lastAlive = null;
        for (const [k, win] of activeAuthPopups.entries()) {
          if (!win || win.isDestroyed()) {
            activeAuthPopups.delete(k);
          } else {
            aliveCount++;
            lastAlive = win;
          }
        }
        if (aliveCount >= 2 && lastAlive) {
          try {
            if (lastAlive.isMinimized()) lastAlive.restore();
            lastAlive.focus();
          } catch {}
          return { action: 'deny' };
        }

        lastPopupAtByWebContents.set(contents.id, nowTs);
        return {
          action: 'allow',
          overrideBrowserWindowOptions: {
            width: 640,
            height: 780,
            autoHideMenuBar: true,
            title: '千机阁 · 安全授权与连接窗口',
            icon: fs.existsSync(path.join(PROJECT_ROOT, 'assets', 'qianji-logo.png'))
              ? path.join(PROJECT_ROOT, 'assets', 'qianji-logo.png')
              : undefined,
            webPreferences: {
              session: contents.session,
              contextIsolation: true,
              nodeIntegration: false
            }
          }
        };
      }

      // 普通信息流文章/视频/图片预览外链：在当前浮窗内开子页（支持 http/https/blob/data），关闭立刻返回原列表不丢滚动条
      if (/^(https?|blob|data):/i.test(targetUrl) && mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('webview:open-subpage', {
          webContentsId: contents.id,
          url: targetUrl
        });
      }
      return { action: 'deny' };
    });

    // 确保由登录弹窗新打开的窗口同样使用纯净 Chrome UA（绝不被 Google 风控拦截），登记以防重复堆叠弹窗，并处理弹窗内部再次点击链接
    contents.on('did-create-window', (childWin) => {
      try {
        childWin.webContents.setUserAgent(CLEAN_CHROME_UA);
      } catch {}
      try {
        childWin.webContents.setWindowOpenHandler(({ url: childUrl }) => {
          let nextUrl = String(childUrl || '').trim();
          if (!nextUrl || nextUrl === 'about:blank') return { action: 'deny' };
          if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(nextUrl)) {
            try {
              const base = childWin.webContents.getURL() || '';
              if (/^https?:\/\//i.test(base)) nextUrl = new URL(nextUrl, base).toString();
              else if (nextUrl.startsWith('//')) nextUrl = `https:${nextUrl}`;
            } catch {}
          }
          if (!SAFE_WEB_PROTO_RE.test(nextUrl)) return { action: 'deny' };
          if (AUTH_POPUP_RE.test(nextUrl)) {
            childWin.loadURL(nextUrl).catch(() => {});
            return { action: 'deny' };
          }
          if (/^https?:\/\//i.test(nextUrl) && mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.webContents.send('webview:open-subpage', {
              webContentsId: contents.id,
              url: nextUrl
            });
          }
          return { action: 'deny' };
        });
      } catch {}
      activeAuthPopups.set(contents.id, childWin);
      childWin.on('closed', () => {
        if (activeAuthPopups.get(contents.id) === childWin) {
          activeAuthPopups.delete(contents.id);
        }
        lastPopupAtByWebContents.delete(contents.id);
      });
    });

    const ses = contents.session;
    if (ses && !configuredSessions.has(ses)) {
      configuredSessions.add(ses);
      try {
        ses.setUserAgent(CLEAN_CHROME_UA);
      } catch {}

      // 仅针对文档框架移除 X-Frame-Options，图片/脚本/样式静态资源零拦截直通，大幅提速网页加载与刷新
      ses.webRequest.onHeadersReceived(
        { urls: ['*://*/*'], types: ['mainFrame', 'subFrame'] },
        (details, callback) => {
          try {
            const headers = { ...(details.responseHeaders || {}) };
            delete headers['x-frame-options'];
            delete headers['X-Frame-Options'];
            callback({ responseHeaders: headers });
          } catch {
            callback({ responseHeaders: details.responseHeaders });
          }
        }
      );

      // 强制所有网页优先返回简体中文，并彻底净化 UA 抹除 Electron 特征（确保 Google 账号/Gmail/Gemini 丝滑登录）
      ses.webRequest.onBeforeSendHeaders(
        { urls: ['*://*/*'], types: ['mainFrame', 'subFrame', 'xhr'] },
        (details, callback) => {
          const headers = { ...(details.requestHeaders || {}) };
          const fpHdr = getFingerprintForSession(ses);
          headers['Accept-Language'] = fpHdr ? buildAcceptLanguageHeader(fpHdr) : 'zh-CN,zh;q=0.9,en;q=0.5';
          if (headers['User-Agent'] && /Electron|aihub/i.test(headers['User-Agent'])) {
            headers['User-Agent'] = CLEAN_CHROME_UA;
          }
          callback({ requestHeaders: headers });
        }
      );
    }
  }
});

// 自动应答需要用户名密码的代理认证
app.on('login', (event, webContents, _details, authInfo, callback) => {
  if (!authInfo.isProxy) return;
  const partitionKey = webContents?.session?.storagePath || '';
  for (const [, cred] of proxyAuthMap.entries()) {
    if (cred.host === authInfo.host && (!cred.port || Number(cred.port) === Number(authInfo.port))) {
      event.preventDefault();
      callback(cred.username, cred.password);
      return;
    }
  }
  if (partitionKey && proxyAuthMap.has(partitionKey)) {
    const cred = proxyAuthMap.get(partitionKey);
    event.preventDefault();
    callback(cred.username, cred.password);
  }
});

// 解析代理 URL（默认空值或 system 走系统代理；自动过滤误填的机场订阅 .yaml/网页链接防止断网；direct:// 才强制直连）
function parseProxyInput(rawProxy) {
  const trimmed = (rawProxy || '').trim();
  if (!trimmed || trimmed === 'system' || trimmed === 'system://') {
    return { mode: 'system' };
  }
  if (trimmed === 'direct://' || trimmed === 'direct') {
    return { mode: 'direct' };
  }
  // 防止用户误把机场订阅链接（如 https://xxx/sub.yaml 或带路径的网页 URL）当成单个代理服务器，导致 ERR_TUNNEL_CONNECTION_FAILED！
  if (/^https?:\/\/[^/]+\/.+/i.test(trimmed) || /\.yaml(\?|$)|\.yml(\?|$)|\/sub\b/i.test(trimmed)) {
    return { mode: 'system' };
  }
  let normalized = trimmed;
  if (!/^[a-zA-Z0-9]+:\/\//.test(normalized)) {
    normalized = `http://${normalized}`;
  }
  try {
    const u = new URL(normalized);
    const scheme = u.protocol.replace(':', '').toLowerCase();
    if (!['http', 'https', 'socks', 'socks4', 'socks5'].includes(scheme)) {
      return { mode: 'system' };
    }
    const host = u.hostname;
    const port = u.port || (scheme === 'https' ? '443' : '80');
    const ruleScheme = scheme === 'socks' ? 'socks5' : scheme;
    const proxyRules = `${ruleScheme}://${host}:${port}`;
    const auth = u.username
      ? {
          host,
          port,
          username: decodeURIComponent(u.username),
          password: decodeURIComponent(u.password || '')
        }
      : null;
    return { mode: 'fixed_servers', proxyRules, auth, normalized };
  } catch {
    return { mode: 'system' };
  }
}

// 记录每个隔离分区当前已生效的代理签名：配置未变时不再重复调用 ses.setProxy，彻底杜绝测 IP / 重检时踢断 Muse 等网页的 WebSocket 长连接！
const appliedProxySigMap = new Map();

// ===== 指纹与网络监控（按账号 partition） =====
const sessionFpMap = new WeakMap(); // Session -> 指纹画像
const liveWebviews = new Set(); // 当前存活的 webview webContents
let fpRegistry = null; // partition -> { countryCode, proxyMode }，落盘，重启后首个页面也能拿到正确指纹

function fpRegistryFile() {
  return path.join(app.getPath('userData'), 'fingerprint-registry.json');
}
function loadFpRegistry() {
  if (fpRegistry) return fpRegistry;
  fpRegistry = new Map();
  try {
    const raw = JSON.parse(fs.readFileSync(fpRegistryFile(), 'utf8'));
    for (const [k, v] of Object.entries(raw || {})) fpRegistry.set(k, v);
  } catch {}
  return fpRegistry;
}
function saveFpRegistry() {
  try {
    fs.writeFileSync(fpRegistryFile(), JSON.stringify(Object.fromEntries(loadFpRegistry())), 'utf8');
  } catch {}
}

function getFingerprintForSession(ses) {
  if (!ses) return null;
  let fp = sessionFpMap.get(ses);
  if (fp) return fp;
  for (const [partition, meta] of loadFpRegistry()) {
    if (session.fromPartition(partition) === ses) {
      fp = buildFingerprintForPartition(partition, meta.countryCode, { proxyMode: meta.proxyMode });
      sessionFpMap.set(ses, fp);
      partitionFingerprintMap.set(partition, fp);
      return fp;
    }
  }
  // 尚未登记的会话：用其存储路径做稳定种子（中性画像，不伪装时区），并缓存，等 applyProxy 拿到国家后再覆盖
  fp = buildFingerprintForPartition(ses.storagePath || 'default', 'SYS');
  sessionFpMap.set(ses, fp);
  return fp;
}

function refreshLiveWebviews(ses) {
  const fp = sessionFpMap.get(ses);
  if (!fp) return;
  for (const c of liveWebviews) {
    if (!c.isDestroyed() && c.session === ses) {
      applyFpLive(c, fp);
    }
  }
}

// ----- 出口 IP 监控：按代理去重低负载巡检 + 仅对独立静态/远端专属代理启用二次确认熔断（绝不误杀本机 Clash/VPN 共享端口！） -----
const IP_MONITOR_INTERVAL_MS = 5 * 60 * 1000;
const monitoredPartitions = new Map(); // partition -> { sig, proxyRules, isLocalShared, baseline:{ip,loc}, fails, countryDriftCount, blocked }
let ipMonitorTimer = null;

function emitIpAlert(payload) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('network:ipAlert', { at: Date.now(), ...payload });
  }
}

async function probeExit(partition) {
  const ses = session.fromPartition(partition);
  // 1. 首选 Cloudflare trace（8.5 秒超时，避开代理瞬时抖动）
  try {
    const res = await fetchViaSession(ses, 'https://www.cloudflare.com/cdn-cgi/trace', 8500);
    const ip = (res.body.match(/^ip=(.+)$/m) || [])[1]?.trim();
    const loc = (res.body.match(/^loc=(.+)$/m) || [])[1]?.trim();
    if (ip) return { ip, loc: loc || '' };
  } catch {}
  // 2. 备用 ipwho.is（防止单一探针节点抽风导致误报掉线）
  const res2 = await fetchViaSession(ses, 'https://ipwho.is/', 7500);
  const j = JSON.parse(res2.body || '{}');
  if (j && j.success !== false && j.ip) {
    return { ip: String(j.ip).trim(), loc: String(j.country_code || '').trim() };
  }
  throw new Error('no ip');
}

async function applyExitResultToPartition(partition, st, cur, err) {
  if (!st || st.blocked) return;
  const declared = loadFpRegistry().get(partition)?.countryCode;
  if (err || !cur) {
    st.fails = (st.fails || 0) + 1;
    // 连续 4 次（20 分钟持续失联）才告警，杜绝代理瞬时切线误弹断网红警
    if (st.fails === 4) emitIpAlert({ partition, kind: 'unreachable' });
    return;
  }
  st.fails = 0;
  if (!st.baseline) {
    st.baseline = cur;
    st.countryDriftCount = 0;
    if (declared && declared !== 'SYS' && declared !== 'CN' && declared !== 'AUTO' && cur.loc && cur.loc !== declared && !(declared === 'UK' && cur.loc === 'GB')) {
      emitIpAlert({ partition, kind: 'country-mismatch', declared, actual: cur.loc, ip: cur.ip });
    }
    // 自动做一次 XBuding 纯净度体检（仅对独立专属静态代理执行，避免给本地共享 VPN 制造无效请求）
    if (!st.isLocalShared) {
      checkIpPurity({ ip: cur.ip, ses: session.defaultSession, fetchViaSession })
        .then((rep) => {
          if (rep && (rep.riskScore >= 60 || rep.flags?.isDatacenter || rep.businessFit?.tiktok?.status === 'bad')) {
            emitIpAlert({
              partition,
              kind: 'purity-warning',
              ip: cur.ip,
              riskScore: rep.riskScore,
              warnings: rep.warnings
            });
          }
        })
        .catch(() => {});
    }
    return;
  }
  if (cur.loc && st.baseline.loc && cur.loc !== st.baseline.loc) {
    // 本机共享 VPN 端口（如 7890/7897/10808）切换节点属于正常行为：平滑更新基线，绝不断网熔断！
    if (st.isLocalShared) {
      st.baseline = cur;
      st.countryDriftCount = 0;
      return;
    }
    // 独立静态/家宽代理：必须连续 2 次确认出口国家改变才触发断网熔断，杜绝单次 Anycast 抖动误杀！
    st.countryDriftCount = (st.countryDriftCount || 0) + 1;
    if (st.countryDriftCount < 2) {
      setTimeout(() => checkPartitionExit(partition), 8000);
      return;
    }
    st.blocked = true;
    appliedProxySigMap.delete(partition);
    try {
      await session.fromPartition(partition).setProxy({ mode: 'fixed_servers', proxyRules: 'http://127.0.0.1:9' });
    } catch {}
    emitIpAlert({ partition, kind: 'country-changed', blocked: true, from: st.baseline, to: cur });
  } else {
    st.countryDriftCount = 0;
    if (cur.ip !== st.baseline.ip) {
      if (!st.isLocalShared) {
        emitIpAlert({ partition, kind: 'ip-changed', from: st.baseline, to: cur });
      }
      st.baseline = cur;
    }
  }
}

async function checkPartitionExit(partition) {
  const st = monitoredPartitions.get(partition);
  if (!st || st.blocked) return;
  try {
    const cur = await probeExit(partition);
    await applyExitResultToPartition(partition, st, cur, null);
  } catch (err) {
    await applyExitResultToPartition(partition, st, null, err);
  }
}

function startIpMonitor() {
  if (ipMonitorTimer) return;
  ipMonitorTimer = setInterval(async () => {
    // 按相同代理规则分组去重：10 个共享 http://127.0.0.1:7890 的账号每轮只发 1 次探针，降低 90% 后台并发负载！
    const byProxy = new Map();
    for (const [partition, st] of monitoredPartitions.entries()) {
      if (st.blocked) continue;
      const key = st.proxyRules || partition;
      if (!byProxy.has(key)) byProxy.set(key, []);
      byProxy.get(key).push({ partition, st });
    }
    for (const group of byProxy.values()) {
      const lead = group[0];
      try {
        const cur = await probeExit(lead.partition);
        for (const item of group) {
          await applyExitResultToPartition(item.partition, item.st, cur, null);
        }
      } catch (err) {
        for (const item of group) {
          await applyExitResultToPartition(item.partition, item.st, null, err);
        }
      }
    }
  }, IP_MONITOR_INTERVAL_MS);
  if (ipMonitorTimer.unref) ipMonitorTimer.unref();
}

async function applyProxyToPartition(partition, proxyUrl, userAgent, countryCode, force = false) {
  const ses = session.fromPartition(partition);
  let parsed = parseProxyInput(proxyUrl);

  // 自动自愈：若账号绑了本机回环代理（如失效的 socks5://127.0.0.1:7891 或已关停的本机端口），
  // 实测握手不通时自动无缝降级走系统代理（mode: 'system'），彻底根治 5 个号长期超时掉线！
  if (parsed.mode === 'fixed_servers' && parsed.proxyRules) {
    const lm = parsed.proxyRules.match(/^(https?|socks5?):\/\/(127\.0\.0\.1|localhost):(\d+)/i);
    if (lm) {
      const scheme = lm[1].toLowerCase();
      const host = lm[2];
      const port = Number(lm[3]);
      // 跳过内置 sing-box/Mihomo 尚未启动完成的 45001-49999 端口自愈，仅对常规本机客户端端口做秒级协议校验
      if (port < 45000 || port > 49999) {
        const healthy = await isLocalProxyHealthy(scheme, host, port);
        if (!healthy) {
          parsed = { mode: 'system', healedFrom: parsed.proxyRules };
        }
      }
    }
  }

  // 没传国家时沿用上一次已知的国家，避免被意外重置
  const prev = loadFpRegistry().get(partition);
  const cc = countryCode || prev?.countryCode || 'SYS';
  // 独立海外代理严格仅绕过本机回环，绝不走国内直连清单（防止 TikTok/海外站点的关联域名或追踪脚本走本地真实 IP 泄漏）
  const bypassRules = cc === 'CN' ? CN_BYPASS_RULES : 'localhost,127.0.0.1,<local>';
  const nextSig = `${parsed.mode}|${parsed.proxyRules || ''}|${parsed.auth ? parsed.auth.username : ''}|${bypassRules}`;

  if (force || appliedProxySigMap.get(partition) !== nextSig) {
    if (parsed.mode === 'system') {
      await ses.setProxy({ mode: 'system' });
      proxyAuthMap.delete(partition);
    } else if (parsed.mode === 'direct') {
      await ses.setProxy({ mode: 'direct' });
      proxyAuthMap.delete(partition);
    } else {
      await ses.setProxy({
        mode: 'fixed_servers',
        proxyRules: parsed.proxyRules,
        proxyBypassRules: bypassRules
      });
      if (parsed.auth) {
        proxyAuthMap.set(partition, parsed.auth);
      } else {
        proxyAuthMap.delete(partition);
      }
    }
    appliedProxySigMap.set(partition, nextSig);
  }

  if (userAgent) {
    ses.setUserAgent(userAgent);
  }
  const fp = buildFingerprintForPartition(partition, cc, { proxyMode: parsed.mode });
  partitionFingerprintMap.set(partition, fp);
  sessionFpMap.set(ses, fp);
  if (!prev || prev.countryCode !== cc || prev.proxyMode !== parsed.mode) {
    loadFpRegistry().set(partition, { countryCode: cc, proxyMode: parsed.mode });
    saveFpRegistry();
  }
  refreshLiveWebviews(ses);

  // 只监控固定代理账号；对本机共享 VPN 端口标记 isLocalShared=true（不误熔断、不刷告警），且同代理启动去重错峰巡检
  if (parsed.mode === 'fixed_servers') {
    const isLocalShared = isLocalSharedVpnProxy(parsed.proxyRules);
    const old = monitoredPartitions.get(partition);
    if (force || !old || old.blocked || old.sig !== nextSig) {
      monitoredPartitions.set(partition, {
        sig: nextSig,
        proxyRules: parsed.proxyRules,
        isLocalShared,
        baseline: null,
        fails: 0,
        countryDriftCount: 0,
        blocked: false
      });
      if (!isLocalShared) {
        setTimeout(() => checkPartitionExit(partition), 4500);
      }
    }
    startIpMonitor();
  } else {
    monitoredPartitions.delete(partition);
  }
  return { ok: true, mode: parsed.mode, proxyRules: parsed.proxyRules || parsed.mode, healedFrom: parsed.healedFrom, fingerprint: fp };
}

function fetchViaSession(ses, url, timeoutMs = 8000) {
  return new Promise((resolve, reject) => {
    const start = Date.now();
    let settled = false;
    const req = net.request({
      method: 'GET',
      url,
      session: ses
    });
    req.setHeader('User-Agent', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36');

    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        try {
          req.abort();
        } catch {}
        reject(new Error('请求超时'));
      }
    }, timeoutMs);

    req.on('response', (res) => {
      const chunks = [];
      res.on('data', (chunk) => chunks.push(chunk));
      res.on('end', () => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          resolve({
            status: res.statusCode,
            statusCode: res.statusCode,
            latency: Date.now() - start,
            body: Buffer.concat(chunks).toString('utf8')
          });
        }
      });
    });

    req.on('error', (err) => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        reject(err);
      }
    });

    req.end();
  });
}

// 解析 SKILL.md 的 frontmatter
function parseSkillMarkdown(content, filePath, sourceLabel) {
  const dirName = path.basename(path.dirname(filePath));
  let name = dirName;
  let description = '本地技能说明文档';

  const fmMatch = content.match(/^---\s*\r?\n([\s\S]*?)\r?\n---/);
  if (fmMatch) {
    const fm = fmMatch[1];
    const nameMatch = fm.match(/^name:\s*(.+)$/m);
    const descMatch = fm.match(/^description:\s*(.+)$/m);
    if (nameMatch) name = nameMatch[1].trim().replace(/^["']|["']$/g, '');
    if (descMatch) description = descMatch[1].trim().replace(/^["']|["']$/g, '');
  } else {
    const h1 = content.match(/^#\s+(.+)$/m);
    if (h1) name = h1[1].trim();
  }

  return {
    id: `${sourceLabel}:${filePath}`,
    name,
    description,
    filePath,
    sourceLabel,
    content,
    updatedAt: fs.statSync(filePath).mtimeMs
  };
}

function collectSkillFiles(rootDir, sourceLabel, results, depth = 0) {
  if (!rootDir || depth > 4 || !fs.existsSync(rootDir)) return;
  let entries = [];
  try {
    entries = fs.readdirSync(rootDir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    if (entry.name.startsWith('.') || entry.name === 'node_modules') continue;
    const full = path.join(rootDir, entry.name);
    if (entry.isDirectory()) {
      collectSkillFiles(full, sourceLabel, results, depth + 1);
    } else if (entry.isFile() && /^skill\.md$/i.test(entry.name)) {
      try {
        const content = fs.readFileSync(full, 'utf8');
        results.push(parseSkillMarkdown(content, full, sourceLabel));
      } catch {}
    }
  }
}

// 注册所有 IPC 通道
function registerIpcHandlers() {
  // 窗口控制
  ipcMain.handle('window:control', (e, action) => {
    const win = BrowserWindow.fromWebContents(e.sender) || mainWindow;
    if (!win) return;
    if (action === 'minimize') win.minimize();
    else if (action === 'maximize') {
      if (win.isMaximized()) win.unmaximize();
      else win.maximize();
    } else if (action === 'close') win.close();
  });

  // 独立模块拆窗拖副屏（如把 2D 办公室 / 代理池 / 运行总览弹出成独立 Windows 原生窗口）
  ipcMain.handle('window:openDetached', (_e, { tab, title }) => {
    const existing = detachedWindows.get(tab);
    if (existing && !existing.isDestroyed()) {
      existing.show();
      existing.focus();
      return { ok: true };
    }
    const childIcon = path.join(PROJECT_ROOT, 'assets', 'qianji-logo.png');
    const child = new BrowserWindow({
      width: 1180,
      height: 760,
      minWidth: 820,
      minHeight: 540,
      backgroundColor: nativeTheme.shouldUseDarkColors ? '#0c0d10' : '#f3efe6',
      title: `千机阁 · ${title || tab}`,
      icon: fs.existsSync(childIcon) ? childIcon : undefined,
      autoHideMenuBar: true,
      webPreferences: {
        preload: path.join(__dirname, 'preload.cjs'),
        contextIsolation: true,
        nodeIntegration: false,
        webviewTag: true,
        spellcheck: false
      }
    });

    const devUrl = process.env.AIHUB_DEV_URL;
    if (devUrl) {
      child.loadURL(`${devUrl}?detached=${encodeURIComponent(tab)}`);
    } else {
      child.loadFile(path.join(PROJECT_ROOT, 'dist', 'index.html'), {
        query: { detached: tab }
      });
    }

    detachedWindows.set(tab, child);
    child.on('closed', () => detachedWindows.delete(tab));
    return { ok: true };
  });

  // 同步提供给 webview-preload.cjs 的深度防关联指纹查询
  ipcMain.on('fingerprint:get-self', (event) => {
    try {
      const ses = event.sender?.session;
      const fp = getFingerprintForSession(ses) || buildFingerprintForPartition('default', 'SYS');
      event.returnValue = { fp, script: buildInjectionScript(fp) };
    } catch {
      event.returnValue = null;
    }
  });

  ipcMain.handle('fingerprint:inspectAll', () => {
    const map = {};
    for (const [k, v] of partitionFingerprintMap.entries()) {
      map[k] = v;
    }
    return { ok: true, fingerprints: map };
  });

  // sing-box 内置代理内核控制
  ipcMain.handle('singbox:status', () => singboxManager.getStatus());
  ipcMain.handle('singbox:start', async (_e, { nodes, startPort }) => {
    return singboxManager.startWithNodes(nodes || [], startPort || 45001);
  });
  ipcMain.handle('singbox:stop', () => ({ ok: true, status: singboxManager.stop() }));

  // 本地 MCP 自动化控制服务（状态接口绝不返回令牌原文；支持两级令牌轮换、吊销、策略与脱敏审计）
  secureHandle('mcp:status', () => mcpServer.getStatus());
  secureHandle('mcp:start', async (_e, { port } = {}) => mcpServer.start(port || 17890), { audit: true });
  secureHandle('mcp:stop', () => ({ ok: true, status: mcpServer.stop() }), { audit: true });
  secureHandle('mcp:rotateToken', (_e, { scope = 'read' } = {}) => mcpServer.rotateToken(scope), {
    audit: true,
    detail: (p) => `scope=${p?.scope || 'read'}`
  });
  secureHandle('mcp:revokeTokens', () => mcpServer.revokeTokens(), { audit: true });
  secureHandle('mcp:setPolicy', (_e, patch = {}) => mcpServer.setPolicy(patch), { audit: true });
  secureHandle('mcp:getAuditLogs', (_e, { limit = 40 } = {}) => ({ ok: true, logs: getAuditLog().recent(limit) }));

  ipcMain.handle('app:getMeta', () => ({
    userDataDir: app.getPath('userData'),
    builtinSkillsDir: BUILTIN_SKILLS_DIR,
    userSkillsDir: getUserSkillsDir(),
    webviewPreloadUrl: pathToFileURL(path.join(__dirname, 'webview-preload.cjs')).toString(),
    version: app.getVersion()
  }));

  // 持久化状态读写
  secureHandle('storage:load', () => {
    const file = getStateFilePath();
    if (!fs.existsSync(file)) return null;
    try {
      return JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch {
      return null;
    }
  });

  secureHandle('storage:save', (e, payload) => {
    const file = getStateFilePath();
    const tmp = `${file}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(payload, null, 2), 'utf8');
    fs.renameSync(tmp, file);
    // 主副屏实时状态同步：把最新保存状态广播给其他已打开的窗口
    for (const win of BrowserWindow.getAllWindows()) {
      if (!win.isDestroyed() && win.webContents.id !== e.sender.id) {
        win.webContents.send('state:synced', payload);
      }
    }
    return { ok: true, savedAt: Date.now() };
  });

  secureHandle(
    'storage:exportBackup',
    async (_e, rawArgs) => {
      // 兼容直接传入 state 或 { payload, passphrase }
      const isWrapped = rawArgs && typeof rawArgs === 'object' && 'payload' in rawArgs && 'passphrase' in rawArgs;
      const dataToSave = isWrapped ? rawArgs.payload : rawArgs;
      const passphrase = isWrapped ? String(rawArgs.passphrase || '').trim() : '';
      const { canceled, filePath } = await dialog.showSaveDialog(mainWindow, {
        title: passphrase ? '导出千机阁加密数据备份' : '导出千机阁完整数据备份',
        defaultPath: `qianjige-backup-${new Date().toISOString().slice(0, 10)}.json`,
        filters: [{ name: '千机阁备份文件', extensions: ['json'] }]
      });
      if (canceled || !filePath) return { canceled: true };
      if (passphrase) {
        const encrypted = encryptBackupPayload(dataToSave, passphrase);
        fs.writeFileSync(filePath, JSON.stringify(encrypted, null, 2), { encoding: 'utf8', mode: 0o600 });
        return { ok: true, filePath, encrypted: true };
      }
      fs.writeFileSync(filePath, JSON.stringify(dataToSave, null, 2), { encoding: 'utf8', mode: 0o600 });
      return { ok: true, filePath, encrypted: false };
    },
    { audit: true }
  );

  secureHandle(
    'storage:importBackup',
    async (_e, opts = {}) => {
      let targetFile = opts?.filePath || '';
      if (!targetFile) {
        const { canceled, filePaths } = await dialog.showOpenDialog(mainWindow, {
          title: '选择千机阁备份文件',
          properties: ['openFile'],
          filters: [{ name: '千机阁备份文件', extensions: ['json'] }]
        });
        if (canceled || !filePaths?.[0]) return { canceled: true };
        targetFile = filePaths[0];
      }
      const raw = fs.readFileSync(targetFile, 'utf8');
      try {
        const decoded = decryptBackupPayload(raw, opts?.passphrase || '');
        return { ok: true, data: decoded.data, encrypted: decoded.encrypted, filePath: targetFile };
      } catch (err) {
        return {
          ok: false,
          code: err?.code || 'INVALID_BACKUP',
          error: err?.message || '读取备份失败',
          filePath: targetFile
        };
      }
    },
    { audit: true }
  );

  // 脱敏诊断报告导出与一键复制（P2-18）
  secureHandle('system:getDiagnostics', () => {
    const file = getStateFilePath();
    let accountCount = 0;
    try {
      if (fs.existsSync(file)) {
        const data = JSON.parse(fs.readFileSync(file, 'utf8'));
        accountCount = Array.isArray(data.accounts) ? data.accounts.length : 0;
      }
    } catch {}
    const text = buildDiagnosticInfo({
      appVersion: app.getVersion(),
      userDataDir: app.getPath('userData'),
      proxySummary: {
        accountCount,
        monitoredCount: monitoredPartitions.size,
        singboxRunning: Boolean(singboxManager?.getStatus?.()?.running)
      },
      mcpStatus: mcpServer?.getStatus?.() || {},
      translateStats: translateCacheInstance?.getStats?.() || {},
      recentAudit: getAuditLog().recent(15)
    });
    return { ok: true, text };
  });

  secureHandle(
    'system:exportDiagnostics',
    async () => {
      const { canceled, filePath } = await dialog.showSaveDialog(mainWindow, {
        title: '导出千机阁脱敏诊断日志',
        defaultPath: `qianjige-diagnostics-${new Date().toISOString().slice(0, 10)}.log`,
        filters: [{ name: '诊断日志', extensions: ['log', 'txt'] }]
      });
      if (canceled || !filePath) return { canceled: true };
      const file = getStateFilePath();
      let accountCount = 0;
      try {
        if (fs.existsSync(file)) {
          const data = JSON.parse(fs.readFileSync(file, 'utf8'));
          accountCount = Array.isArray(data.accounts) ? data.accounts.length : 0;
        }
      } catch {}
      const header = buildDiagnosticInfo({
        appVersion: app.getVersion(),
        userDataDir: app.getPath('userData'),
        proxySummary: {
          accountCount,
          monitoredCount: monitoredPartitions.size,
          singboxRunning: Boolean(singboxManager?.getStatus?.()?.running)
        },
        mcpStatus: mcpServer?.getStatus?.() || {},
        translateStats: translateCacheInstance?.getStats?.() || {},
        recentAudit: getAuditLog().recent(20)
      });
      return getAuditLog().exportToFile(filePath, header);
    },
    { audit: true }
  );

  // 真实探测本机已开启监听且协议真实可用的常见代理端口（对 SOCKS5 实测 3 字节握手，绝不把非 SOCKS5 的 7891 等端口误加进代理池！）
  ipcMain.handle('proxy:detectLocalPorts', async () => {
    const candidates = [
      { port: 7890, protocol: 'http', label: '本机已开代理 7890 (Clash/混合)' },
      { port: 7897, protocol: 'http', label: '本机已开代理 7897 (Clash Verge)' },
      { port: 7891, protocol: 'socks5', label: '本机已开代理 7891 (SOCKS5)' },
      { port: 10808, protocol: 'socks5', label: '本机已开代理 10808 (v2rayN)' },
      { port: 10809, protocol: 'http', label: '本机已开代理 10809 (v2rayN HTTP)' },
      { port: 1080, protocol: 'socks5', label: '本机已开代理 1080 (SOCKS5)' },
      { port: 20171, protocol: 'http', label: '本机已开代理 20171 (v2rayA)' }
    ];
    const results = await Promise.all(
      candidates.map(async (c) => ({ ...c, alive: await isLocalProxyHealthy(c.protocol, '127.0.0.1', c.port) }))
    );
    return {
      ok: true,
      ports: results.filter((r) => r.alive).map((r) => ({
        port: r.port,
        protocol: r.protocol,
        label: r.label,
        proxyUrl: `${r.protocol}://127.0.0.1:${r.port}`
      }))
    };
  });

  ipcMain.handle('proxy:checkLocalProxyAlive', async (_e, { proxyUrl }) => {
    const clean = (proxyUrl || '').trim();
    if (!clean || clean === 'direct://' || clean === 'system://') return { alive: true };
    try {
      const u = new URL(/^[a-zA-Z0-9]+:\/\//.test(clean) ? clean : `http://${clean}`);
      if (u.hostname === '127.0.0.1' || u.hostname === 'localhost') {
        const scheme = u.protocol.replace(':', '').toLowerCase();
        const alive = await isLocalProxyHealthy(scheme, '127.0.0.1', Number(u.port) || 80);
        return { alive };
      }
    } catch {}
    return { alive: true };
  });

  // 代理应用与测速
  ipcMain.handle('proxy:apply', async (_e, { partition, proxyUrl, userAgent, countryCode }) => {
    return applyProxyToPartition(partition, proxyUrl, userAgent, countryCode);
  });

  // XBuding IP 纯净度检测（可查指定 IP，也可直接走某个账号窗口的隔离代理查其实时出口）
  ipcMain.handle('purity:checkIp', async (_e, { ip, partition, proxyUrl, forceRefresh } = {}) => {
    try {
      const cleanIp = String(ip || '').trim();
      let ses = session.defaultSession;
      if (!cleanIp && partition) {
        if (proxyUrl) await applyProxyToPartition(partition, proxyUrl);
        ses = session.fromPartition(partition);
      }
      return await checkIpPurity({ ip: cleanIp, ses, fetchViaSession, forceRefresh: Boolean(forceRefresh) });
    } catch (err) {
      return { ok: false, error: err?.message || '纯净度检测失败' };
    }
  });

  // VPN Gate 低并发家宽实时筛选 + XBuding 纯净度打分 + 跨天稳定性四档历史累积
  ipcMain.handle('vpngate:scan', async (_e, params = {}) => {
    try {
      const { upstreamProxyUrl, countries, maxSessions, maxRiskScore, onlyResidential, tcpOnly, scanLimit } = params;
      let fetchSes = session.defaultSession;
      if (upstreamProxyUrl && String(upstreamProxyUrl).trim() && !/^(system|direct)/i.test(String(upstreamProxyUrl).trim())) {
        fetchSes = session.fromPartition('temp:vpngate-fetch');
        const parsed = parseProxyInput(upstreamProxyUrl);
        if (parsed.mode === 'fixed_servers' && parsed.proxyRules) {
          await fetchSes.setProxy({ mode: 'fixed_servers', proxyRules: parsed.proxyRules, proxyBypassRules: 'localhost,127.0.0.1,<local>' });
        }
      }
      const countryList = Array.isArray(countries) && countries.length > 0 ? countries : Object.keys(MAINSTREAM_COUNTRIES);
      const raw = await scanVpnGateNodes({
        ses: fetchSes,
        puritySes: session.defaultSession,
        fetchViaSession,
        countries: countryList,
        maxSessions,
        maxRiskScore,
        onlyResidential,
        tcpOnly,
        scanLimit
      });
      if (!raw.ok) return raw;
      const hist = annotateNodesWithHistory({
        userDataDir: app.getPath('userData'),
        nodes: raw.nodes || [],
        maxSessions: maxSessions ?? 15,
        maxRiskScore: maxRiskScore ?? 45,
        markMissingAsGone: true
      });
      const result = { ...raw, ...hist };
      mihomoRadarManager?.savePool(result);
      return result;
    } catch (err) {
      return { ok: false, error: err?.message || 'VPN Gate 扫描失败' };
    }
  });

  // 把选中的低并发 VPN Gate 家宽节点生成 Mihomo 多端口配置并写入本地目录
  ipcMain.handle('vpngate:exportMihomo', async (_e, { nodes, startPort, upstreamProxyUrl } = {}) => {
    try {
      const outputDir = path.join(app.getPath('userData'), 'vpngate-mihomo');
      return exportVpnGateMihomo({ nodes, startPort, upstreamProxyUrl, outputDir });
    } catch (err) {
      return { ok: false, error: err?.message || '导出 Mihomo 配置失败' };
    }
  });

  // ===== 家宽纯净度雷达（本地 .ovpn 导入 / Muse 远程空间同步 / 内置 Mihomo 托管 / 定时巡检） =====
  const runRadarPatrol = async () => {
    if (!mihomoRadarManager) return { ok: false, error: '雷达尚未就绪' };
    const cfg = mihomoRadarManager.patrolConfig || {};
    const activeMappings = mihomoRadarManager.mappings || [];
    const maxRisk = Number(cfg.maxRiskScore) || 45;

    // 若内置 Mihomo 未在跑，也检查已绑了独立代理的账号出口
    const targets = [];
    if (activeMappings.length > 0) {
      for (const m of activeMappings) {
        targets.push({ label: m.label, proxyUrl: m.proxyUrl, expectedCc: m.countryCode, localPort: m.localPort });
      }
    }

    const items = [];
    let warnCount = 0;
    for (const t of targets) {
      const entry = { label: t.label, proxyUrl: t.proxyUrl, alive: false, ip: '', countryCode: '', riskScore: null, warnings: [] };
      try {
        if (t.localPort) {
          const okTcp = await checkTcpPort('127.0.0.1', t.localPort, 600);
          if (!okTcp) {
            entry.warnings.push(`端口 ${t.localPort} 未监听`);
            warnCount++;
            items.push(entry);
            continue;
          }
        }
        const ses = session.fromPartition(`temp:patrol-${t.localPort || 'ext'}`);
        const parsed = parseProxyInput(t.proxyUrl);
        if (parsed.mode === 'fixed_servers' && parsed.proxyRules) {
          await ses.setProxy({ mode: 'fixed_servers', proxyRules: parsed.proxyRules, proxyBypassRules: 'localhost,127.0.0.1,<local>' });
        }
        const trace = await fetchViaSession(ses, 'https://www.cloudflare.com/cdn-cgi/trace', 8000);
        const ip = (trace.body.match(/^ip=(.+)$/m) || [])[1]?.trim() || '';
        const loc = (trace.body.match(/^loc=(.+)$/m) || [])[1]?.trim() || '';
        if (!ip) {
          entry.warnings.push('出口探测无响应');
          warnCount++;
        } else {
          entry.alive = true;
          entry.ip = ip;
          entry.countryCode = loc;
          if (t.expectedCc && t.expectedCc !== 'AUTO' && loc && loc !== t.expectedCc && !(t.expectedCc === 'UK' && loc === 'GB')) {
            entry.warnings.push(`国家漂移(${t.expectedCc}→${loc})`);
          }
          try {
            const purity = await checkIpPurity({ ip, ses: session.defaultSession, fetchViaSession, forceRefresh: true });
            entry.riskScore = purity.riskScore ?? null;
            if ((purity.riskScore ?? 0) > maxRisk) {
              entry.warnings.push(`风险超标(${purity.riskScore}>${maxRisk})`);
            }
            if (purity.businessFit?.tiktok?.status === 'bad') {
              entry.warnings.push('TikTok不建议');
            }
          } catch {}
          if (entry.warnings.length > 0) warnCount++;
        }
      } catch {
        entry.warnings.push('隧道超时/掉线');
        warnCount++;
      }
      items.push(entry);
    }

    const summary =
      targets.length === 0
        ? '暂无正在运行的雷达家宽端口（请先导入/扫描并点「启动家宽引擎」）'
        : `巡检 ${targets.length} 条家宽端口：正常 ${targets.length - warnCount}，异常预警 ${warnCount}`;
    mihomoRadarManager.saveConfig({ lastPatrolAt: Date.now(), lastPatrolSummary: summary });

    if (warnCount > 0) {
      const badText = items
        .filter((x) => x.warnings.length > 0)
        .slice(0, 3)
        .map((x) => `${x.label}(${x.warnings.join('/')})`)
        .join('；');
      emitIpAlert({
        partition: 'radar',
        kind: 'radar-patrol',
        warnings: [badText || summary]
      });
    }
    return { ok: true, summary, warnCount, items, status: mihomoRadarManager.getStatus() };
  };

  const applyPatrolSchedule = () => {
    if (!mihomoRadarManager) return;
    if (mihomoRadarManager.patrolTimer) {
      clearInterval(mihomoRadarManager.patrolTimer);
      mihomoRadarManager.patrolTimer = null;
    }
    const cfg = mihomoRadarManager.patrolConfig || {};
    if (cfg.patrolEnabled) {
      const mins = Math.max(5, Math.min(240, Number(cfg.patrolIntervalMin) || 30));
      mihomoRadarManager.patrolTimer = setInterval(() => {
        runRadarPatrol().catch(() => {});
      }, mins * 60 * 1000);
      if (mihomoRadarManager.patrolTimer.unref) mihomoRadarManager.patrolTimer.unref();
    }
  };

  const getRadarGeoUpstreams = () => singboxManager?.getGeoUpstreams?.() || { map: {}, countries: [] };

  const getRadarStatusWithGeo = () => {
    const base = mihomoRadarManager?.getStatus?.();
    if (!base) return null;
    const geo = getRadarGeoUpstreams();
    return { ...base, geoJumps: geo.map, geoJumpCountries: geo.countries };
  };

  // 获取用于拉取 VPN Gate 榜单的会话：若内置 sing-box 有活跳板且外部前置端口未开，自动无缝切到内置 sing-box 跳板
  const getRadarFetchSession = async (upstreamProxyUrl, partitionName) => {
    const geo = getRadarGeoUpstreams();
    let chosenProxy = String(upstreamProxyUrl || '').trim();
    if (chosenProxy && !/^(system|direct)/i.test(chosenProxy)) {
      try {
        const u = new URL(/^[a-zA-Z0-9]+:\/\//.test(chosenProxy) ? chosenProxy : `http://${chosenProxy}`);
        if (u.hostname === '127.0.0.1' || u.hostname === 'localhost') {
          const alive = await checkTcpPort('127.0.0.1', Number(u.port) || 7890, 350);
          if (!alive && geo.countries.length > 0) {
            const pick = geo.map.JP || geo.map.SG || geo.map.US || geo.map[geo.countries[0]];
            if (pick?.proxyUrl) chosenProxy = pick.proxyUrl;
          }
        }
      } catch {}
    } else if (geo.countries.length > 0) {
      const pick = geo.map.JP || geo.map.SG || geo.map.US || geo.map[geo.countries[0]];
      if (pick?.proxyUrl) chosenProxy = pick.proxyUrl;
    }

    if (!chosenProxy || /^(system|direct)/i.test(chosenProxy)) {
      return { fetchSes: session.defaultSession, effectiveUpstream: chosenProxy || 'http://127.0.0.1:7890', geo };
    }
    const fetchSes = session.fromPartition(partitionName);
    const parsed = parseProxyInput(chosenProxy);
    if (parsed.mode === 'fixed_servers' && parsed.proxyRules) {
      await fetchSes.setProxy({ mode: 'fixed_servers', proxyRules: parsed.proxyRules, proxyBypassRules: 'localhost,127.0.0.1,<local>' });
    }
    return { fetchSes, effectiveUpstream: chosenProxy, geo };
  };

  ipcMain.handle('radar:getStatus', () => getRadarStatusWithGeo());

  ipcMain.handle('radar:saveConfig', (_e, patch = {}) => {
    const cfg = mihomoRadarManager.saveConfig(patch);
    applyPatrolSchedule();
    return { ok: true, config: cfg, status: getRadarStatusWithGeo() };
  });

  ipcMain.handle('radar:pickOvpnDir', async () => {
    const res = await dialog.showOpenDialog(mainWindow, {
      title: '选择包含 .ovpn 家宽配置的文件夹',
      properties: ['openDirectory']
    });
    if (res.canceled || !res.filePaths?.[0]) return { ok: false, canceled: true };
    mihomoRadarManager.saveConfig({ localOvpnDir: res.filePaths[0] });
    return { ok: true, dir: res.filePaths[0] };
  });

  ipcMain.handle('radar:importOvpnDir', async (_e, { dirPath, maxRiskScore, maxSessions } = {}) => {
    try {
      const target = dirPath || mihomoRadarManager.patrolConfig?.localOvpnDir || '';
      if (target) mihomoRadarManager.saveConfig({ localOvpnDir: target });
      const raw = await importLocalOvpnFolder({
        dirPath: target,
        puritySes: session.defaultSession,
        fetchViaSession,
        maxRiskScore: maxRiskScore ?? 45,
        maxSessions: maxSessions ?? 15
      });
      if (!raw.ok) return raw;
      const hist = annotateNodesWithHistory({
        userDataDir: app.getPath('userData'),
        nodes: raw.nodes || [],
        maxSessions: maxSessions ?? 15,
        maxRiskScore: maxRiskScore ?? 45,
        markMissingAsGone: false
      });
      return { ...raw, ...hist };
    } catch (err) {
      return { ok: false, error: err?.message || '导入 .ovpn 目录失败' };
    }
  });

  ipcMain.handle('radar:syncRemote', async (_e, params = {}) => {
    try {
      const { url, upstreamProxyUrl, countries, maxSessions, maxRiskScore, onlyResidential, scanLimit } = params;
      if (url) mihomoRadarManager.saveConfig({ remoteUrl: url });
      let fetchSes = session.defaultSession;
      if (upstreamProxyUrl && String(upstreamProxyUrl).trim() && !/^(system|direct)/i.test(String(upstreamProxyUrl).trim())) {
        fetchSes = session.fromPartition('temp:radar-remote');
        const parsed = parseProxyInput(upstreamProxyUrl);
        if (parsed.mode === 'fixed_servers' && parsed.proxyRules) {
          await fetchSes.setProxy({ mode: 'fixed_servers', proxyRules: parsed.proxyRules, proxyBypassRules: 'localhost,127.0.0.1,<local>' });
        }
      }
      const raw = await syncRemoteRadarSpace({
        url,
        ses: fetchSes,
        puritySes: session.defaultSession,
        fetchViaSession,
        countries,
        maxSessions,
        maxRiskScore,
        onlyResidential,
        scanLimit
      });
      if (!raw.ok) return raw;

      // 若远程是 Muse 的 data.json（为隐私剥离了 ovpn_b64），自动从官方 VPN Gate 按 IP 补齐证书，让节点仍可一键内置启动！
      let nodes = raw.nodes || [];
      if (nodes.some((n) => !n.ovpnBase64 && !n.directProxyUrl)) {
        try {
          const vgRes = await fetchViaSession(fetchSes, 'https://www.vpngate.net/api/iphone/', 12000);
          if (vgRes.status >= 200 && vgRes.status < 300) {
            const byIp = new Map();
            for (const v of parseVpnGateCsv(vgRes.body)) {
              if (!byIp.has(v.ip) || v.proto === 'tcp') byIp.set(v.ip, v);
            }
            nodes = nodes.map((n) => {
              if (!n.ovpnBase64 && !n.directProxyUrl && byIp.has(n.ip)) {
                const match = byIp.get(n.ip);
                return { ...n, ovpnBase64: match.ovpnBase64, port: match.port || n.port, proto: match.proto || n.proto };
              }
              return n;
            });
          }
        } catch {}
      }

      const hist = annotateNodesWithHistory({
        userDataDir: app.getPath('userData'),
        nodes,
        maxSessions: maxSessions ?? 15,
        maxRiskScore: maxRiskScore ?? 45,
        markMissingAsGone: true
      });
      const result = { ...raw, ...hist };
      mihomoRadarManager?.savePool(result);
      return result;
    } catch (err) {
      return { ok: false, error: err?.message || '同步远程雷达空间失败' };
    }
  });

  ipcMain.handle('radar:startMihomo', async (_e, { nodes, startPort, upstreamProxyUrl } = {}) => {
    const geo = getRadarGeoUpstreams();
    const up = upstreamProxyUrl || 'http://127.0.0.1:7890';
    mihomoRadarManager.saveConfig({
      startPort: startPort || 10801,
      upstreamProxyUrl: up
    });
    const res = await mihomoRadarManager.startWithNodes({
      nodes,
      startPort,
      upstreamProxyUrl: up,
      geoUpstreams: geo
    });
    if (!res.ok) return { ...res, status: getRadarStatusWithGeo() };
    applyPatrolSchedule();
    // 立即对每个本地端口做真实端到端出口连通实测，绝不分配死端口
    const check = await mihomoRadarManager.verifyActiveMappings({
      sessionModule: session,
      parseProxyInput,
      fetchViaSession,
      upstreamProxyUrl: up
    });
    return {
      ...res,
      mappings: check.mappings,
      verifiedMappings: check.verifiedMappings,
      diagnosis: check.diagnosis,
      status: getRadarStatusWithGeo()
    };
  });

  ipcMain.handle('radar:verifyMappings', async () => {
    const up = mihomoRadarManager.patrolConfig?.upstreamProxyUrl || 'http://127.0.0.1:7890';
    const check = await mihomoRadarManager.verifyActiveMappings({
      sessionModule: session,
      parseProxyInput,
      fetchViaSession,
      upstreamProxyUrl: up
    });
    return { ok: true, ...check, status: getRadarStatusWithGeo() };
  });

  ipcMain.handle('radar:stopMihomo', () => {
    mihomoRadarManager.stop();
    return { ok: true, status: getRadarStatusWithGeo() };
  });

  ipcMain.handle('radar:patrolNow', async () => {
    const r = await runRadarPatrol();
    return { ...r, status: getRadarStatusWithGeo() };
  });

  // 固定家宽池：按国家就近自动匹配多路跳板实测握手 + 优胜劣汰更替，持久化到 radar-pool.json 切页/重启都不丢
  ipcMain.handle('radar:refreshPool', async (_e, params = {}) => {
    try {
      const { upstreamProxyUrl, countries, maxSessions, maxRiskScore, onlyResidential, targetSize } = params;
      const upRaw = upstreamProxyUrl || mihomoRadarManager.patrolConfig?.upstreamProxyUrl || 'http://127.0.0.1:7890';
      const { fetchSes, effectiveUpstream, geo } = await getRadarFetchSession(upRaw, 'temp:radar-refresh');
      return await mihomoRadarManager.refreshAndReplacePool({
        ses: fetchSes,
        puritySes: session.defaultSession,
        fetchViaSession,
        upstreamProxyUrl: effectiveUpstream,
        geoUpstreams: geo,
        countries,
        maxSessions,
        maxRiskScore,
        onlyResidential,
        targetSize: targetSize || 8
      });
    } catch (err) {
      return { ok: false, error: err?.message || '固定池排查更替失败' };
    }
  });

  ipcMain.handle('radar:togglePin', (_e, { id } = {}) => {
    const pool = mihomoRadarManager.togglePin(id);
    return { ok: true, pool };
  });

  ipcMain.handle('radar:removePoolNode', (_e, { id } = {}) => {
    const pool = mihomoRadarManager.removePoolNode(id);
    return { ok: true, pool };
  });

  applyPatrolSchedule();

  // 缓存出口 IP -> 地区（5 分钟），避免多账号共享同一系统代理时并发请求 ip-api 触发限流与假性 1300ms+ 高延迟
  const ipGeoCache = new Map();

  ipcMain.handle('proxy:testAccount', async (_e, { partition, proxyUrl }) => {
    try {
      await applyProxyToPartition(partition, proxyUrl);
      const ses = session.fromPartition(partition);

      // 1. 优先用全球节点极速、无限流的 Cloudflare trace 测真实延迟与出口 IP（彻底避免 ip-api 429 限流与千毫秒假延迟！）
      try {
        const cfRes = await fetchViaSession(ses, 'https://www.cloudflare.com/cdn-cgi/trace', 5500);
        const ip = (cfRes.body.match(/^ip=(.+)$/m) || [])[1]?.trim();
        const loc = (cfRes.body.match(/^loc=(.+)$/m) || [])[1]?.trim();
        if (ip) {
          let region = loc || '在线';
          let countryCode = loc || 'UN';
          const cached = ipGeoCache.get(ip);
          if (cached && cached.expiresAt > Date.now()) {
            region = cached.region;
            countryCode = cached.countryCode;
          } else {
            // 顺带查一次地区并缓存 5 分钟，走 HTTPS（不走明文 HTTP）
            try {
              const geo = await fetchViaSession(ses, `https://ipwho.is/${encodeURIComponent(ip)}`, 2500);
              const j = JSON.parse(geo.body);
              if (j.success !== false) {
                countryCode = j.country_code || countryCode;
                region = `${j.country || ''} ${j.city || ''}`.trim() || region;
                ipGeoCache.set(ip, { countryCode, region, expiresAt: Date.now() + 5 * 60 * 1000 });
              }
            } catch {}
          }
          return {
            ok: true,
            ip,
            countryCode,
            region,
            latency: Math.max(1, cfRes.latency)
          };
        }
      } catch {}

      // 2. 备用公共出口 IP 查询接口
      const endpoints = [
        {
          url: 'https://ipwho.is/',
          parse: (text) => {
            const j = JSON.parse(text);
            if (j.success === false) return null;
            return {
              ip: j.ip,
              countryCode: j.country_code || 'UN',
              region: `${j.country || ''} ${j.city || ''}`.trim()
            };
          }
        },
        {
          url: 'http://ip-api.com/json/?lang=zh-CN',
          parse: (text) => {
            const j = JSON.parse(text);
            if (j.status !== 'success') return null;
            return {
              ip: j.query,
              countryCode: j.countryCode || 'UN',
              region: `${j.country || ''} ${j.city || ''}`.trim()
            };
          }
        }
      ];

      let lastErr = '';
      for (const ep of endpoints) {
        try {
          const res = await fetchViaSession(ses, ep.url, 5500);
          const info = ep.parse(res.body);
          if (info) {
            return {
              ok: true,
              ip: info.ip,
              countryCode: info.countryCode,
              region: info.region,
              latency: Math.max(1, res.latency)
            };
          }
        } catch (err) {
          lastErr = err?.message || '连接失败';
        }
      }

      // 3. 兜底：测试国内直连网络连通性
      try {
        const fallback = await fetchViaSession(ses, 'https://www.baidu.com', 4500);
        return {
          ok: true,
          ip: '本地直连',
          countryCode: 'CN',
          region: '中国大陆直连',
          latency: fallback.latency
        };
      } catch (err) {
        return { ok: false, error: lastErr || err?.message || '代理不可达或超时' };
      }
    } catch (err) {
      return { ok: false, error: err?.message || '测试异常' };
    }
  });

  ipcMain.handle('proxy:clearStorage', async (_e, { partition }) => {
    const ses = session.fromPartition(partition);
    await ses.clearStorageData();
    await ses.clearCache();
    return { ok: true };
  });

  // 拉取并解析代理订阅链接（支持纯文本或 Base64 编码的节点列表）
  ipcMain.handle('proxy:fetchSubscription', async (_e, { url }) => {
    const clean = (url || '').trim();
    if (!clean || !/^https?:\/\//i.test(clean)) {
      return { ok: false, error: '请输入以 http:// 或 https:// 开头的订阅链接' };
    }
    try {
      const res = await fetchViaSession(session.defaultSession, clean, 12000);
      if (res.status < 200 || res.status >= 300) {
        return { ok: false, error: `订阅请求失败，状态码 ${res.status}` };
      }
      let text = (res.body || '').trim();
      // 如果不含协议头，尝试 Base64 解码
      if (!/(vless|vmess|ss|ssr|trojan|http|socks5):\/\//i.test(text)) {
        try {
          const decoded = Buffer.from(text.replace(/\s+/g, ''), 'base64').toString('utf8');
          if (/(vless|vmess|ss|ssr|trojan|http|socks5):\/\//i.test(decoded)) {
            text = decoded;
          }
        } catch {}
      }
      const lines = text
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter((l) => /^(vless|vmess|ss|ssr|trojan|http|https|socks5):\/\//i.test(l));
      return { ok: true, lines };
    } catch (err) {
      return { ok: false, error: err?.message || '拉取订阅超时或被拦截' };
    }
  });

  // 真实 Cookie 管理（增加调用方校验与脱敏审计，绝不向访客页暴露 Cookie）
  secureHandle('cookie:get', async (_e, { partition, url }) => {
    const ses = session.fromPartition(partition);
    const filter = url ? { url } : {};
    const cookies = await ses.cookies.get(filter);
    return { ok: true, cookies };
  }, { audit: true, detail: (p) => `partition=${p?.partition || ''}` });

  secureHandle('cookie:setMany', async (_e, { partition, cookies }) => {
    const ses = session.fromPartition(partition);
    let success = 0;
    let failed = 0;
    for (const c of cookies) {
      try {
        const name = String(c.name || '').trim();
        if (!name) {
          failed++;
          continue;
        }
        const isHostPrefix = name.startsWith('__Host-');
        const isSecurePrefix = name.startsWith('__Secure-') || isHostPrefix;
        const secure = isSecurePrefix ? true : Boolean(c.secure);
        const cleanDomain = (c.domain || '').replace(/^\./, '');
        const protocol = secure ? 'https://' : 'http://';
        const url = c.url || (cleanDomain ? `${protocol}${cleanDomain}${c.path || '/'}` : '');
        if (!url) {
          failed++;
          continue;
        }
        const cookieObj = {
          url,
          name,
          value: String(c.value ?? ''),
          path: isHostPrefix ? '/' : c.path || '/',
          secure,
          httpOnly: Boolean(c.httpOnly)
        };
        // __Host- 前缀 Cookie 按浏览器规范禁止携带 domain 字段
        if (!isHostPrefix && c.domain) {
          cookieObj.domain = c.domain;
        }
        if (typeof c.expirationDate === 'number' && Number.isFinite(c.expirationDate)) {
          cookieObj.expirationDate = c.expirationDate;
        }
        await ses.cookies.set(cookieObj);
        success++;
      } catch {
        failed++;
      }
    }
    return { ok: true, success, failed };
  });

  secureHandle('cookie:clear', async (_e, { partition }) => {
    const ses = session.fromPartition(partition);
    await ses.clearStorageData({ storages: ['cookies'] });
    return { ok: true };
  }, { audit: true, detail: (p) => `partition=${p?.partition || ''}` });

  // 技能中心（外部 GitHub 技能强制来源域名校验 + 先预览风险与权限声明再确认落盘）
  const normalizeGithubSkillUrl = (url) => {
    let rawUrl = String(url || '').trim();
    if (!rawUrl) return '';
    if (rawUrl.includes('github.com/') && rawUrl.includes('/blob/')) {
      rawUrl = rawUrl.replace('https://github.com/', 'https://raw.githubusercontent.com/').replace('/blob/', '/');
    }
    return rawUrl;
  };
  const isAllowedSkillUrl = (rawUrl) => {
    try {
      const u = new URL(rawUrl);
      return u.protocol === 'https:' && (u.hostname === 'raw.githubusercontent.com' || u.hostname === 'github.com');
    } catch {
      return false;
    }
  };

  secureHandle('skills:scan', (_e, { extraDirs = [] } = {}) => {
    const results = [];
    collectSkillFiles(BUILTIN_SKILLS_DIR, '内置技能库', results);
    collectSkillFiles(getUserSkillsDir(), '个人技能库', results);
    for (const d of extraDirs) {
      if (d && fs.existsSync(d)) {
        collectSkillFiles(d, path.basename(d) || '外部目录', results);
      }
    }
    return { ok: true, skills: results };
  });

  secureHandle('skills:save', (_e, { slug, name, description, body }) => {
    const safeSlug = (slug || name || 'custom-skill')
      .toLowerCase()
      .replace(/[^a-z0-9\u4e00-\u9fa5_-]+/g, '-')
      .replace(/^-+|-+$/g, '') || `skill-${Date.now()}`;
    const dir = path.join(getUserSkillsDir(), safeSlug);
    fs.mkdirSync(dir, { recursive: true });
    const filePath = path.join(dir, 'SKILL.md');
    const fullContent = `---\nname: ${name}\ndescription: ${description || '自定义本地技能'}\n---\n\n${body}\n`;
    fs.writeFileSync(filePath, fullContent, 'utf8');
    return { ok: true, filePath };
  }, { audit: true });

  secureHandle('skills:previewGithub', async (_e, { url }) => {
    const rawUrl = normalizeGithubSkillUrl(url);
    if (!rawUrl || !isAllowedSkillUrl(rawUrl)) {
      return { ok: false, error: '安全限制：仅允许从 https://github.com 或 https://raw.githubusercontent.com 拉取技能' };
    }
    try {
      const res = await fetchViaSession(session.defaultSession, rawUrl, 10000);
      if (res.status < 200 || res.status >= 300) {
        return { ok: false, error: `下载失败，状态码 ${res.status}` };
      }
      if (Buffer.byteLength(res.body || '', 'utf8') > 256 * 1024) {
        return { ok: false, error: '安全限制：单个外部技能文件不能超过 256 KB' };
      }
      const risk = inspectSkillRisk(res.body, rawUrl);
      const parsed = parseSkillMarkdown(res.body, path.join(getUserSkillsDir(), 'preview', 'SKILL.md'), '待审查预览');
      return { ok: true, sourceUrl: rawUrl, name: parsed.name, description: parsed.description, content: res.body, risk };
    } catch (err) {
      return { ok: false, error: err?.message || '网络拉取失败' };
    }
  }, { audit: true });

  secureHandle('skills:confirmGithubImport', (_e, { sourceUrl, content }) => {
    const rawUrl = normalizeGithubSkillUrl(sourceUrl);
    if (!rawUrl || !isAllowedSkillUrl(rawUrl)) {
      return { ok: false, error: '无效的技能来源地址' };
    }
    if (!content || Buffer.byteLength(content, 'utf8') > 256 * 1024) {
      return { ok: false, error: '技能内容为空或超出 256 KB 上限' };
    }
    const slug = `gh-${Date.now().toString(36)}`;
    const dir = path.join(getUserSkillsDir(), slug);
    fs.mkdirSync(dir, { recursive: true });
    const filePath = path.join(dir, 'SKILL.md');
    fs.writeFileSync(filePath, content, 'utf8');
    fs.writeFileSync(
      path.join(dir, 'source.json'),
      JSON.stringify({ sourceUrl: rawUrl, importedAt: new Date().toISOString(), risk: inspectSkillRisk(content, rawUrl) }, null, 2),
      'utf8'
    );
    return { ok: true, filePath, skill: parseSkillMarkdown(content, filePath, '个人技能库') };
  }, { audit: true });

  // 保留兼容入口：若直接调用 fetchGithub 也执行域名与体积校验
  secureHandle('skills:fetchGithub', async (_e, { url }) => {
    const rawUrl = normalizeGithubSkillUrl(url);
    if (!rawUrl || !isAllowedSkillUrl(rawUrl)) {
      return { ok: false, error: '安全限制：仅允许从 GitHub 拉取技能文件' };
    }
    try {
      const res = await fetchViaSession(session.defaultSession, rawUrl, 10000);
      if (res.status < 200 || res.status >= 300) {
        return { ok: false, error: `下载失败，状态码 ${res.status}` };
      }
      if (Buffer.byteLength(res.body || '', 'utf8') > 256 * 1024) {
        return { ok: false, error: '安全限制：单个技能文件不能超过 256 KB' };
      }
      const slug = `gh-${Date.now().toString(36)}`;
      const dir = path.join(getUserSkillsDir(), slug);
      fs.mkdirSync(dir, { recursive: true });
      const filePath = path.join(dir, 'SKILL.md');
      fs.writeFileSync(filePath, res.body, 'utf8');
      fs.writeFileSync(
        path.join(dir, 'source.json'),
        JSON.stringify({ sourceUrl: rawUrl, importedAt: new Date().toISOString(), risk: inspectSkillRisk(res.body, rawUrl) }, null, 2),
        'utf8'
      );
      return { ok: true, filePath, skill: parseSkillMarkdown(res.body, filePath, '个人技能库') };
    } catch (err) {
      return { ok: false, error: err?.message || '网络拉取失败' };
    }
  }, { audit: true });

  secureHandle('skills:pickDir', async () => {
    const { canceled, filePaths } = await dialog.showOpenDialog(mainWindow, {
      title: '选择包含 SKILL.md 的本地技能目录',
      properties: ['openDirectory']
    });
    if (canceled || !filePaths?.[0]) return { canceled: true };
    return { ok: true, dir: filePaths[0] };
  });

  // 探测本机可一键唤起的常用工具
  ipcMain.handle('launcher:detectApps', () => {
    const localAppData = process.env.LOCALAPPDATA || '';
    const programFiles = process.env.ProgramFiles || 'C:\\Program Files';
    const userProfile = process.env.USERPROFILE || '';

    const candidates = [
      {
        id: 'antigravity',
        name: 'Antigravity',
        short: 'AG',
        color: '#38bdf8',
        paths: [
          path.join(localAppData, 'Programs', 'antigravity', 'Antigravity.exe'),
          path.join(localAppData, 'Programs', 'Antigravity', 'Antigravity.exe')
        ]
      },
      {
        id: 'cursor',
        name: 'Cursor',
        short: 'CU',
        color: '#a855f7',
        paths: [path.join(localAppData, 'Programs', 'cursor', 'Cursor.exe')]
      },
      {
        id: 'vscode',
        name: 'VS Code',
        short: 'VS',
        color: '#3b82f6',
        paths: [
          path.join(localAppData, 'Programs', 'Microsoft VS Code', 'Code.exe'),
          path.join(programFiles, 'Microsoft VS Code', 'Code.exe')
        ]
      },
      {
        id: 'chrome',
        name: 'Chrome',
        short: 'CH',
        color: '#22c55e',
        paths: [
          path.join(programFiles, 'Google', 'Chrome', 'Application', 'chrome.exe'),
          path.join(localAppData, 'Google', 'Chrome', 'Application', 'chrome.exe')
        ]
      },
      {
        id: 'edge',
        name: 'Edge',
        short: 'ED',
        color: '#06b6d4',
        paths: [
          'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
          path.join(programFiles, 'Microsoft', 'Edge', 'Application', 'msedge.exe')
        ]
      }
    ];

    const antigravityBuiltinSkills = path.join(userProfile, '.gemini', 'antigravity', 'builtin', 'skills');

    return {
      apps: candidates.map((item) => {
        const found = item.paths.find((p) => fs.existsSync(p));
        return {
          id: item.id,
          name: item.name,
          short: item.short,
          color: item.color,
          execPath: found || '',
          installed: Boolean(found)
        };
      }),
      detectedSkillDirs: fs.existsSync(antigravityBuiltinSkills) ? [antigravityBuiltinSkills] : []
    };
  });

  secureHandle('launcher:launch', async (_e, { execPath }) => {
    if (!execPath || !fs.existsSync(execPath)) {
      return { ok: false, error: '未找到该程序路径，可在设置中手动指定' };
    }
    try {
      const child = spawn(execPath, [], { detached: true, stdio: 'ignore' });
      child.unref();
      return { ok: true };
    } catch (err) {
      const openErr = await shell.openPath(execPath);
      return openErr ? { ok: false, error: openErr } : { ok: true };
    }
  }, { audit: true });

  secureHandle('system:openPath', async (_e, targetPath) => {
    if (!targetPath) return { ok: false };
    await shell.openPath(targetPath);
    return { ok: true };
  }, { audit: true });

  secureHandle('system:openExternal', async (_e, url) => {
    if (url && /^https?:\/\//i.test(url)) {
      await shell.openExternal(url);
    }
    return { ok: true };
  }, { audit: true });

  // 为单个隔离账号一键唤起本机正版 Chrome / Edge 的专属独立资料目录应用窗，并自动停靠融合进千机阁右侧工作区
  ipcMain.handle('account:openInIsolatedChrome', async (_e, { accountId, partition, url, proxyUrl, countryCode, bounds, prewarm, force }) => {
    if (!chromeDockManager) {
      return { ok: false, error: '融合引擎尚未就绪' };
    }
    const regKey = partition || `persist:${accountId}`;
    const resolvedCc = countryCode || loadFpRegistry().get(regKey)?.countryCode || 'SYS';
    const res = chromeDockManager.openOrFocus({ accountId, url, proxyUrl, countryCode: resolvedCc, bounds, prewarm: Boolean(prewarm), force: Boolean(force) });
    if (!res.ok && url && /^https?:\/\//i.test(url)) {
      await shell.openExternal(url);
      return { ok: true, browserName: '系统默认浏览器', fallback: true };
    }
    return res;
  });

  ipcMain.handle('account:syncDockedChrome', (_e, params) => {
    return chromeDockManager ? chromeDockManager.syncState(params) : { ok: false };
  });

  ipcMain.handle('account:hideAllDockedChrome', () => {
    chromeDockManager?.hideAll();
    return { ok: true };
  });

  ipcMain.handle('account:closeDockedChrome', (_e, { accountId }) => {
    return chromeDockManager ? chromeDockManager.closeAccount(accountId) : { ok: true };
  });

  // 记录近期拥堵/超时的 Gemini 模型冷却期（3 分钟内自动直连现役极速模型，避免每次重等）
  const geminiModelCooldown = new Map();

  // AI 专属「⚡ 协议」官方 API 直连通道（支持 Gemini / OpenAI / DeepSeek / Claude / Grok / Kimi / 豆包 / 通义千问，自动复用该账号独立代理）
  ipcMain.handle('ai:protocolChat', async (_e, { partition, proxyUrl, provider, baseUrl, apiKey, model, systemPrompt, messages = [] }) => {
    const start = Date.now();
    const key = String(apiKey || '').trim();
    const mdl = String(model || '').trim();
    const cleanBase = String(baseUrl || '').trim().replace(/\/+$/, '');
    if (!key) return { ok: false, error: '请先填写官方 API Key' };
    if (!mdl) return { ok: false, error: '请先选择或填写模型 ID' };
    if (!cleanBase) return { ok: false, error: '请先填写 API 接口地址' };

    // 关键修复：若账号走「跟随系统代理」(system:// 或未配独立代理)，直接使用 session.defaultSession 确保 100% 走通系统代理不挂起；
    // 若配置了独立代理/直连，先实时给该隔离分区应用代理规则后再发起请求！
    const parsedProxy = parseProxyInput(proxyUrl);
    let ses = session.defaultSession;
    if (partition && parsedProxy.mode !== 'system') {
      try {
        await applyProxyToPartition(partition, proxyUrl);
        ses = session.fromPartition(partition);
      } catch {
        ses = session.defaultSession;
      }
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 55000);

    try {
      let endpoint = '';
      let headers = { 'Content-Type': 'application/json' };
      let payload = {};

      if (provider === 'gemini') {
        endpoint = `${cleanBase}/models/${encodeURIComponent(mdl)}:generateContent`;
        headers['x-goog-api-key'] = key;
        // 合并连续相同角色消息（Gemini 官方接口要求 user / model 交替，避免多次发消息后报错或异常）
        const normalizedContents = [];
        for (const m of messages) {
          const role = m.role === 'assistant' ? 'model' : 'user';
          const text = String(m.content || '').trim();
          if (!text) continue;
          const last = normalizedContents[normalizedContents.length - 1];
          if (last && last.role === role) {
            last.parts[0].text += `\n${text}`;
          } else {
            normalizedContents.push({ role, parts: [{ text }] });
          }
        }
        payload = {
          contents: normalizedContents,
          ...(systemPrompt && systemPrompt.trim()
            ? { systemInstruction: { parts: [{ text: systemPrompt.trim() }] } }
            : {})
        };
      } else if (provider === 'anthropic') {
        endpoint = cleanBase.endsWith('/messages') ? cleanBase : `${cleanBase}/messages`;
        headers['x-api-key'] = key;
        headers['anthropic-version'] = '2023-06-01';
        payload = {
          model: mdl,
          max_tokens: 4096,
          ...(systemPrompt && systemPrompt.trim() ? { system: systemPrompt.trim() } : {}),
          messages: messages.map((m) => ({
            role: m.role === 'assistant' ? 'assistant' : 'user',
            content: String(m.content || '')
          }))
        };
      } else {
        // OpenAI 兼容协议（ChatGPT / DeepSeek / Grok / Kimi / 豆包 / 通义千问 / 任意兼容接口）
        endpoint = /\/chat\/completions$/i.test(cleanBase) ? cleanBase : `${cleanBase}/chat/completions`;
        headers['Authorization'] = `Bearer ${key}`;
        const fullMsgs = [];
        if (systemPrompt && systemPrompt.trim()) {
          fullMsgs.push({ role: 'system', content: systemPrompt.trim() });
        }
        for (const m of messages) {
          fullMsgs.push({
            role: m.role === 'assistant' ? 'assistant' : 'user',
            content: String(m.content || '')
          });
        }
        payload = { model: mdl, messages: fullMsgs };
      }

      const callOnce = async (targetModel, attemptTimeoutMs = 18000) => {
        let ep = endpoint;
        let bodyObj = payload;
        if (provider === 'gemini') {
          ep = `${cleanBase}/models/${encodeURIComponent(targetModel)}:generateContent`;
        } else if (provider !== 'anthropic') {
          bodyObj = { ...payload, model: targetModel };
        }
        const ac = new AbortController();
        const t = setTimeout(() => ac.abort(), attemptTimeoutMs);
        try {
          const r = await ses.fetch(ep, {
            method: 'POST',
            headers,
            body: JSON.stringify(bodyObj),
            signal: ac.signal
          });
          const txt = await r.text();
          let js = null;
          try {
            js = JSON.parse(txt);
          } catch {}
          return { resp: r, rawText: txt, data: js, usedModel: targetModel, timedOut: false };
        } catch (e) {
          if (e?.name === 'AbortError') {
            return { resp: { ok: false, status: 504 }, rawText: 'TIMEOUT', data: null, usedModel: targetModel, timedOut: true };
          }
          throw e;
        } finally {
          clearTimeout(t);
        }
      };

      // Gemini 现役高速模型清单（2.5/2.0 已对新密钥下线 404；3.5-flash-lite / 3.1-flash-lite 实测 1.2~2.3 秒稳回！）
      const GEMINI_FAST_FALLBACKS = ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-flash-lite-latest', 'gemini-3.8-flash'];
      const cooldownUntil = provider === 'gemini' ? (geminiModelCooldown.get(mdl) || 0) : 0;
      const skipCongestedPrimary = provider === 'gemini' && cooldownUntil > Date.now() && !GEMINI_FAST_FALLBACKS.includes(mdl);

      let result;
      let switchedFrom = '';
      if (skipCongestedPrimary) {
        // 该预览/高负载模型 3 分钟内刚触发过拥堵/超时，直接走现役极速通道 1~2 秒秒回！
        result = await callOnce(GEMINI_FAST_FALLBACKS[0], 12000);
        if (result.resp.ok) {
          switchedFrom = mdl;
        }
      } else {
        // 预览/高负载模型 6.5 秒内未返回或报 503/429/404 立即切现役极速通道，彻底告别 504 TIMEOUT！
        const primaryTimeout = provider === 'gemini' && /gemini-4|preview|thinking|pro/i.test(mdl) ? 6500 : 28000;
        result = await callOnce(mdl, primaryTimeout);
      }

      if (
        provider === 'gemini' &&
        (!result.resp.ok || result.timedOut) &&
        (result.timedOut || result.resp.status === 503 || result.resp.status === 429 || result.resp.status === 404)
      ) {
        if (!skipCongestedPrimary) {
          geminiModelCooldown.set(mdl, Date.now() + 3 * 60 * 1000);
        }
        const fallbacks = GEMINI_FAST_FALLBACKS.filter((m) => m !== result.usedModel && m !== mdl);
        for (const fb of fallbacks) {
          const retryRes = await callOnce(fb, 12000);
          if (retryRes.resp.ok) {
            switchedFrom = mdl;
            result = retryRes;
            break;
          }
        }
      }

      const { resp, rawText, data, usedModel } = result;

      if (!resp.ok) {
        const apiErr = data?.error?.message || data?.message || rawText.slice(0, 180) || `HTTP ${resp.status}`;
        if (resp.status === 401 || resp.status === 403) {
          return { ok: false, error: `API Key 认证失败（${resp.status}）：${apiErr}` };
        }
        if (resp.status === 404) {
          return { ok: false, error: `模型或接口地址不存在（404）：请检查模型 ID「${mdl}」或 Base URL` };
        }
        if (resp.status === 429) {
          return { ok: false, error: `请求频率超限或额度不足（429）：${apiErr}` };
        }
        if (resp.status === 503) {
          return { ok: false, error: `官方模型高峰拥堵（503）：${apiErr}（建议在协议配置中切为 gemini-2.5-flash）` };
        }
        return { ok: false, error: `接口返回错误（HTTP ${resp.status}）：${apiErr}` };
      }

      let reply = '';
      if (provider === 'gemini') {
        const parts = data?.candidates?.[0]?.content?.parts || [];
        // 优先过滤思考模型的内部 thought 段落，仅返回正式回答正文
        const visibleParts = parts.filter((p) => !p?.thought && typeof p?.text === 'string');
        const chosen = visibleParts.length > 0 ? visibleParts : parts;
        reply = chosen.map((p) => p?.text || '').join('').trim();
      } else if (provider === 'anthropic') {
        const blocks = data?.content || [];
        reply = blocks.filter((b) => b?.type === 'text').map((b) => b.text || '').join('').trim();
      } else {
        const msgObj = data?.choices?.[0]?.message || {};
        reply = String(msgObj.content || '').trim();
      }

      if (!reply) {
        return { ok: false, error: '模型返回了空内容，请检查模型名称或稍后重试' };
      }

      return {
        ok: true,
        reply,
        latencyMs: Date.now() - start,
        usedModel: switchedFrom ? `${usedModel} (原模型拥堵自动切流)` : usedModel
      };
    } catch (err) {
      if (err?.name === 'AbortError') {
        return { ok: false, error: '请求超时（55秒），请检查代理网络或切换更快的模型（如 gemini-2.5-flash）' };
      }
      return { ok: false, error: `网络连接失败：${err?.message || '请检查该账号代理设置'}` };
    } finally {
      clearTimeout(timer);
    }
  });

  ipcMain.handle('system:copyText', (_e, text) => {
    clipboard.writeText(String(text || ''));
    return { ok: true };
  });

  ipcMain.handle('system:readClipboardText', () => {
    try {
      return { ok: true, text: clipboard.readText() || '' };
    } catch {
      return { ok: false, text: '' };
    }
  });

  // 自动拉取任意目标网站的标题与高清官方图标（转为 data URI 持久化保存，永不裂图）
  ipcMain.handle('system:fetchSiteMeta', async (_e, { url }) => {
    let raw = (url || '').trim();
    if (!raw) return { ok: false, error: '请先输入网址' };
    if (!/^https?:\/\//i.test(raw)) raw = `https://${raw}`;
    let parsedUrl;
    try {
      parsedUrl = new URL(raw);
    } catch {
      return { ok: false, error: '网址格式不正确' };
    }

    const origin = parsedUrl.origin;
    const hostname = parsedUrl.hostname;
    let siteTitle = '';
    const iconCandidates = [];

    const fetchBinaryAsDataUrl = (targetUrl, timeoutMs = 5500) =>
      new Promise((resolve) => {
        let settled = false;
        const req = net.request({ method: 'GET', url: targetUrl, session: session.defaultSession });
        req.setHeader('User-Agent', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0.0.0 Safari/537.36');
        const timer = setTimeout(() => {
          if (!settled) {
            settled = true;
            try { req.abort(); } catch {}
            resolve(null);
          }
        }, timeoutMs);
        req.on('response', (res) => {
          if (res.statusCode < 200 || res.statusCode >= 300) {
            if (!settled) {
              settled = true;
              clearTimeout(timer);
              resolve(null);
            }
            return;
          }
          const ctHeader = res.headers['content-type'];
          const ct = (Array.isArray(ctHeader) ? ctHeader[0] : ctHeader || 'image/png').split(';')[0].trim();
          const chunks = [];
          res.on('data', (c) => chunks.push(c));
          res.on('end', () => {
            if (!settled) {
              settled = true;
              clearTimeout(timer);
              const buf = Buffer.concat(chunks);
              if (buf.length < 40 || buf.length > 512 * 1024 || ct.includes('text/html')) {
                resolve(null);
                return;
              }
              const mime = ct.startsWith('image/') ? ct : targetUrl.endsWith('.svg') ? 'image/svg+xml' : 'image/png';
              resolve(`data:${mime};base64,${buf.toString('base64')}`);
            }
          });
        });
        req.on('error', () => {
          if (!settled) {
            settled = true;
            clearTimeout(timer);
            resolve(null);
          }
        });
        req.end();
      });

    // 1. 尝试抓首页 HTML 的 <title> 和 <link rel="icon">
    try {
      const res = await fetchViaSession(session.defaultSession, raw, 5500);
      if (res.status >= 200 && res.status < 400 && res.body) {
        const html = res.body.slice(0, 60000);
        const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
        if (titleMatch) {
          const decodedTitle = titleMatch[1]
            .replace(/&reg;/gi, '®')
            .replace(/&trade;/gi, '™')
            .replace(/&copy;/gi, '©')
            .replace(/&amp;/gi, '&')
            .replace(/&nbsp;/gi, ' ')
            .replace(/&lt;/gi, '<')
            .replace(/&gt;/gi, '>')
            .replace(/&quot;/gi, '"')
            .replace(/&#(\d+);/g, (_m, n) => String.fromCharCode(parseInt(n, 10) || 32));
          siteTitle = decodedTitle.replace(/\s+/g, ' ').trim().split(/\s[-|—·–_]\s|\s*[|｜—–]\s*/)[0].trim().slice(0, 16);
        }
        const linkRegex = /<link\b[^>]*rel=["'][^"']*icon[^"']*["'][^>]*>/gi;
        let m;
        while ((m = linkRegex.exec(html)) !== null) {
          const hrefMatch = m[0].match(/href=["']([^"']+)["']/i);
          if (hrefMatch && hrefMatch[1]) {
            try {
              const abs = new URL(hrefMatch[1], origin).toString();
              iconCandidates.push(abs);
            } catch {}
          }
        }
      }
    } catch {}

    // 2. 依次兜底 /favicon.ico 与 Google 高清图标接口
    iconCandidates.push(`${origin}/favicon.ico`);
    iconCandidates.push(`https://www.google.com/s2/favicons?sz=64&domain=${encodeURIComponent(hostname)}`);

    let iconUrl = '';
    for (const cand of iconCandidates) {
      const dataUrl = await fetchBinaryAsDataUrl(cand, 5000);
      if (dataUrl) {
        iconUrl = dataUrl;
        break;
      }
    }

    const fallbackName = hostname.replace(/^www\./i, '').split('.')[0];
    const cleanName = siteTitle || (fallbackName ? fallbackName.charAt(0).toUpperCase() + fallbackName.slice(1) : '自定义站点');
    return {
      ok: true,
      url: raw,
      name: cleanName,
      iconUrl,
      badge: cleanName.slice(0, 2).toUpperCase()
    };
  });

  // 真实原生截取指定隔离 webview 画面并直接写入系统剪贴板（可直接 Ctrl+V 发图）
  ipcMain.handle('webview:captureToClipboard', async (_e, { webContentsId }) => {
    try {
      const wc = webContents.fromId(Number(webContentsId));
      if (!wc || wc.isDestroyed()) return { ok: false, error: '当前窗口未就绪' };
      const img = await wc.capturePage();
      clipboard.writeImage(img);
      const size = img.getSize();
      return { ok: true, width: size.width, height: size.height };
    } catch (err) {
      return { ok: false, error: err?.message || '截图失败' };
    }
  });

  // 精确汇总当前全部隔离进程真实内存占用（MB）
  ipcMain.handle('system:getMemory', () => {
    try {
      const metrics = app.getAppMetrics();
      const totalKB = metrics.reduce((sum, m) => sum + (m.memory?.workingSetSize || 0), 0);
      return {
        ok: true,
        memoryMB: Math.round(totalKB / 1024),
        processCount: metrics.length
      };
    } catch {
      return { ok: false, memoryMB: 0, processCount: 0 };
    }
  });

  // 响应用户主动点击：在 Windows 桌面创建「千机阁」一键快捷方式（同时兼容独立 exe 免安装版与源码版）
  ipcMain.handle('system:createDesktopShortcut', () => {
    return new Promise((resolve) => {
      try {
        const desktopDir = app.getPath('desktop');
        const lnkPath = path.join(desktopDir, '千机阁.lnk');
        const isStandaloneExe = path.basename(process.execPath).toLowerCase() !== 'electron.exe';
        const customIco = path.join(PROJECT_ROOT, 'assets', 'qianji-logo.ico');
        const iconPath = fs.existsSync(customIco) ? customIco : process.execPath;
        const targetPath = isStandaloneExe
          ? process.execPath
          : 'wscript.exe';
        const targetArgs = isStandaloneExe
          ? ''
          : `"${(fs.existsSync(path.join(PROJECT_ROOT, '无黑窗启动-千机阁.vbs')) ? path.join(PROJECT_ROOT, '无黑窗启动-千机阁.vbs') : path.join(PROJECT_ROOT, '无黑窗启动-AIHUB.vbs')).replace(/"/g, '""')}"`;
        const workDir = isStandaloneExe ? path.dirname(process.execPath) : PROJECT_ROOT;
        const psScript = `
$ws = New-Object -ComObject WScript.Shell;
$s = $ws.CreateShortcut('${lnkPath.replace(/'/g, "''")}');
$s.TargetPath = '${targetPath.replace(/'/g, "''")}';
$s.Arguments = '${targetArgs.replace(/'/g, "''")}';
$s.WorkingDirectory = '${workDir.replace(/'/g, "''")}';
$s.IconLocation = '${iconPath.replace(/'/g, "''")},0';
$s.Description = '千机阁 · 多 AI 独立隔离协作工作室';
$s.Save();
`;
        const child = spawn('powershell.exe', ['-NoProfile', '-Command', psScript], { windowsHide: true });
        child.on('exit', (code) => {
          if (code === 0) resolve({ ok: true, lnkPath });
          else resolve({ ok: false, error: '创建桌面快捷方式失败' });
        });
      } catch (err) {
        resolve({ ok: false, error: err?.message || '创建失败' });
      }
    });
  });

  // =========================================================================
  // 千机阁 v3 · 全语言（英/日/韩/俄/泰/阿/欧等 100+ 语种）极速零延迟翻译引擎
  // 1. 磁盘持久化缓存（50,000 词条，重启秒载，二次访问 <3ms 近似 0 延迟）
  // 2. 启动自动预热 translate.googleapis.com & clients5.google.com 长连接（免去首屏 TLS 握手）
  // 3. 双域名 4 路并发 + 跨域名故障秒切 + 同词条并发合并（多窗口同开只发 1 次请求）
  // 4. 支持显式源语言 sl=ja/ko/auto，彻底解决日文纯汉字/韩文单字不翻问题
  // =========================================================================
  let globalAutoTranslateEnabled = true;
  const TRANSLATE_CACHE_MAX = 50000;
  const TRANSLATE_CACHE_FILE = path.join(app.getPath('userData'), 'translate-cache-v3.json');
  const TRANSLATE_CACHE = new TranslateCache(TRANSLATE_CACHE_FILE, {
    maxEntries: TRANSLATE_CACHE_MAX,
    maxBytes: 12 * 1024 * 1024
  });
  translateCacheInstance = TRANSLATE_CACHE;
  const INFLIGHT_TRANSLATE = new Map(); // cacheKey -> Promise<string>

  // 挂到模块级退出钩子，确保关闭软件前落盘
  global.__qjFlushTranslateCache = () => TRANSLATE_CACHE.flush();

  function cacheSetTranslation(key, val) {
    TRANSLATE_CACHE.set(key, val);
  }

  // 同步查询/切换全局自动翻译开关（供 <webview> preload 0ms 同步读取）
  ipcMain.on('system:getAutoTranslateEnabled', (event) => {
    event.returnValue = globalAutoTranslateEnabled;
  });
  ipcMain.handle('system:setAutoTranslateEnabled', (_e, { enabled }) => {
    globalAutoTranslateEnabled = Boolean(enabled);
    return { ok: true, enabled: globalAutoTranslateEnabled };
  });

  // 防污染熔断器：绝对禁止任何接口报错/配额警告/HTML 页面写入网页或缓存！
  function isValidTranslation(dst, src) {
    if (!dst || typeof dst !== 'string') return false;
    const clean = dst.trim();
    if (!clean) return false;
    if (/MYMEMORY\s+WARNING|USAGELIMITS\.PHP|QUERY\s+LENGTH\s+LIMIT|PLEASE\s+SELECT\s+TWO\s+DISTINCT|TOO\s+MANY\s+REQUESTS|<!doctype|<html|<head>|<title>Sorry/i.test(clean)) {
      return false;
    }
    if (src && clean.length > Math.max(90, src.length * 6 + 48)) {
      return false;
    }
    return true;
  }

  async function postFormViaSession(url, formBody, timeoutMs = 5200) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const resp = await session.defaultSession.fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
        },
        body: formBody,
        signal: controller.signal
      });
      const text = await resp.text();
      return { status: resp.status, body: text };
    } finally {
      clearTimeout(timer);
    }
  }

  // 双主机轮询负载均衡 + 自动故障秒切（支持 100+ 语种 auto 与显式 ja/ko）
  const GOOGLE_TRANS_HOSTS = ['https://translate.googleapis.com', 'https://clients5.google.com'];
  let googleHostCursor = 0;

  async function translateChunkViaHost(hostBase, chunk, sourceLang, targetLang) {
    if (!chunk.length) return null;
    const cleaned = chunk.map((t) => String(t || '').replace(/\r?\n+/g, ' ').trim());
    const formBody = cleaned.map((s) => `q=${encodeURIComponent(s)}`).join('&');
    const sl = sourceLang || 'auto';
    const url = `${hostBase}/translate_a/t?client=dict-chrome-ex&sl=${encodeURIComponent(sl)}&tl=${encodeURIComponent(targetLang)}`;
    try {
      const res = await postFormViaSession(url, formBody, 5200);
      if (res.status !== 200 || !res.body) return null;
      const data = JSON.parse(res.body);
      if (!Array.isArray(data)) return null;

      if (chunk.length === 1) {
        const one =
          typeof data[0] === 'string'
            ? data[0]
            : Array.isArray(data[0]) && typeof data[0][0] === 'string'
              ? data[0][0]
              : '';
        return isValidTranslation(one, cleaned[0]) ? [one.trim()] : null;
      }

      if (data.length === chunk.length) {
        return data.map((entry, idx) => {
          const val =
            typeof entry === 'string'
              ? entry
              : Array.isArray(entry) && typeof entry[0] === 'string'
                ? entry[0]
                : '';
          return isValidTranslation(val, cleaned[idx]) ? val.trim() : cleaned[idx];
        });
      }
    } catch {}
    return null;
  }

  async function translateChunkViaChromeBatch(chunk, targetLang, sourceLang = 'auto') {
    const primaryIdx = googleHostCursor++ % GOOGLE_TRANS_HOSTS.length;
    const first = await translateChunkViaHost(GOOGLE_TRANS_HOSTS[primaryIdx], chunk, sourceLang, targetLang);
    if (first) return first;
    const altIdx = (primaryIdx + 1) % GOOGLE_TRANS_HOSTS.length;
    return translateChunkViaHost(GOOGLE_TRANS_HOSTS[altIdx], chunk, sourceLang, targetLang);
  }

  async function translateChunkViaGtxFallback(chunk, targetLang, sourceLang = 'auto') {
    if (!chunk.length) return null;
    const cleaned = chunk.map((t) => String(t || '').replace(/\r?\n+/g, ' ').trim());
    const joined = cleaned.join('\n');
    const sl = sourceLang || 'auto';
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${encodeURIComponent(sl)}&tl=${encodeURIComponent(targetLang)}&dt=t&q=${encodeURIComponent(joined)}`;
    try {
      const res = await fetchViaSession(session.defaultSession, url, 4800);
      if ((res.status ?? res.statusCode) === 200 && res.body && res.body.trim().startsWith('[')) {
        const data = JSON.parse(res.body);
        if (Array.isArray(data?.[0])) {
          const full = data[0].map((seg) => seg[0] || '').join('');
          const lines = full.split(/\r?\n/).map((s) => s.trim());
          if (lines.length === chunk.length) {
            return lines.map((val, idx) => (isValidTranslation(val, cleaned[idx]) ? val : cleaned[idx]));
          }
        }
      }
    } catch {}
    return null;
  }

  // 启动后台静默预热双域名 TLS + HTTP/2 长连接（让用户点开第一个外文网页跳过 600ms 握手延迟！）
  setTimeout(() => {
    for (const host of GOOGLE_TRANS_HOSTS) {
      translateChunkViaHost(host, ['ok'], 'en', 'zh-CN').catch(() => {});
    }
  }, 1200);

  async function fastTranslateBatch(texts, targetLang = 'zh-CN', sourceLang = 'auto') {
    if (!Array.isArray(texts) || texts.length === 0) return [];
    const sl = String(sourceLang || 'auto').trim() || 'auto';
    const results = new Array(texts.length);
    const uncachedList = [];
    const uncachedIdxMap = new Map();
    const waitInflight = [];

    for (let i = 0; i < texts.length; i++) {
      const orig = String(texts[i] || '');
      const norm = orig.replace(/\s+/g, ' ').trim();
      if (!norm) {
        results[i] = orig;
        continue;
      }
      const cacheKey = `${targetLang}\x00${sl}\x00${norm}`;
      const hit =
        TRANSLATE_CACHE.get(cacheKey) ||
        (sl !== 'ja' ? TRANSLATE_CACHE.get(`${targetLang}\x00auto\x00${norm}`) : undefined);
      if (hit !== undefined && isValidTranslation(hit, norm)) {
        results[i] = hit;
      } else if (INFLIGHT_TRANSLATE.has(cacheKey)) {
        waitInflight.push({ idx: i, orig, promise: INFLIGHT_TRANSLATE.get(cacheKey) });
      } else {
        const list = uncachedIdxMap.get(norm);
        if (list) {
          list.push(i);
        } else {
          uncachedIdxMap.set(norm, [i]);
          uncachedList.push(norm);
        }
      }
    }

    if (uncachedList.length > 0) {
      // 为所有待翻词条登记 in-flight Promise，防止多窗口同毫秒并发请求重复打向 Google
      const resolvers = new Map();
      for (const norm of uncachedList) {
        const ck = `${targetLang}\x00${sl}\x00${norm}`;
        let resFn;
        const p = new Promise((r) => {
          resFn = r;
        });
        INFLIGHT_TRANSLATE.set(ck, p);
        resolvers.set(norm, { ck, resolve: resFn });
      }

      // 按 POST 安全块（每块最多 44 条且编码体 <= 3800 字符）分批
      const chunks = [];
      let cur = [];
      let curEncodedLen = 0;
      for (const item of uncachedList) {
        const encLen = encodeURIComponent(item).length + 4;
        if (cur.length > 0 && (cur.length >= 44 || curEncodedLen + encLen > 3800)) {
          chunks.push(cur);
          cur = [];
          curEncodedLen = 0;
        }
        cur.push(item);
        curEncodedLen += encLen;
      }
      if (cur.length > 0) chunks.push(cur);

      // 双域名 3 路温和并发：兼顾极速首屏与保护单通道 VPN 隧道不拥塞
      const CONCURRENCY = 3;
      let cursor = 0;
      const workers = Array.from({ length: Math.min(CONCURRENCY, chunks.length) }, async () => {
        while (cursor < chunks.length) {
          const idx = cursor++;
          const chunk = chunks[idx];
          let translatedChunk = await translateChunkViaChromeBatch(chunk, targetLang, sl);
          if (!translatedChunk) {
            translatedChunk = await translateChunkViaGtxFallback(chunk, targetLang, sl);
          }
          if (Array.isArray(translatedChunk) && translatedChunk.length === chunk.length) {
            for (let j = 0; j < chunk.length; j++) {
              const src = chunk[j];
              const dst = (translatedChunk[j] || '').trim();
              const ok = isValidTranslation(dst, src);
              const finalVal = ok ? dst : src;
              const entry = resolvers.get(src);
              if (ok && dst !== src && entry) {
                cacheSetTranslation(entry.ck, dst);
              }
              const targets = uncachedIdxMap.get(src) || [];
              for (const ti of targets) results[ti] = ok ? dst : texts[ti];
              if (entry) {
                INFLIGHT_TRANSLATE.delete(entry.ck);
                entry.resolve(finalVal);
              }
            }
          } else {
            for (let j = 0; j < chunk.length; j++) {
              const src = chunk[j];
              const targets = uncachedIdxMap.get(src) || [];
              for (const ti of targets) results[ti] = texts[ti];
              const entry = resolvers.get(src);
              if (entry) {
                INFLIGHT_TRANSLATE.delete(entry.ck);
                entry.resolve(src);
              }
            }
          }
        }
      });
      await Promise.all(workers);
    }

    if (waitInflight.length > 0) {
      await Promise.all(
        waitInflight.map(async (w) => {
          try {
            const val = await w.promise;
            results[w.idx] = val || w.orig;
          } catch {
            results[w.idx] = w.orig;
          }
        })
      );
    }

    for (let i = 0; i < results.length; i++) {
      if (results[i] === undefined) results[i] = texts[i];
    }
    return results;
  }

  ipcMain.handle('system:translateBatch', async (_e, { texts = [], to = 'zh-CN', sl = 'auto' }) => {
    try {
      const translated = await fastTranslateBatch(texts, to, sl);
      return { ok: true, translated };
    } catch (err) {
      return { ok: false, translated: texts, error: err?.message || '批量翻译失败' };
    }
  });

  ipcMain.handle('system:translate', async (_e, { text, from = 'auto', to = 'zh-CN' }) => {
    const clean = (text || '').trim();
    if (!clean) return { ok: true, translated: '' };
    // 精准区分日文（含假名）、韩文（含谚文）与其他外语，绝不再把含汉字的日语句子误判成中文！
    const hasForeignScript = /[\u3040-\u30FF\uAC00-\uD7AF\u0400-\u04FF\u0600-\u06FF\u0E00-\u0E7F]/.test(clean);
    const isMostlyChinese = !hasForeignScript && /[\u4e00-\u9fa5]/.test(clean);
    const sourceLang = from === 'auto' ? 'auto' : from;
    const targetLang = to === 'auto' ? (isMostlyChinese ? 'en' : 'zh-CN') : to;
    // 1. 优先 Chrome 官方双主机批量接口（支持 100+ 语种、极速、质量最高）
    const batchRes = await translateChunkViaChromeBatch([clean.slice(0, 1800)], targetLang, sourceLang);
    if (batchRes && batchRes[0] && isValidTranslation(batchRes[0], clean)) {
      return { ok: true, translated: batchRes[0], sourceLang, targetLang };
    }
    // 2. 备用 Google gtx 接口
    try {
      const gUrl = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${encodeURIComponent(sourceLang)}&tl=${encodeURIComponent(targetLang)}&dt=t&q=${encodeURIComponent(clean.slice(0, 1200))}`;
      const gRes = await fetchViaSession(session.defaultSession, gUrl, 5500);
      if ((gRes.status ?? gRes.statusCode) === 200 && gRes.body && gRes.body.trim().startsWith('[')) {
        const gData = JSON.parse(gRes.body);
        if (Array.isArray(gData?.[0])) {
          const translated = gData[0].map((seg) => seg[0] || '').join('').trim();
          if (isValidTranslation(translated, clean)) {
            return { ok: true, translated, sourceLang, targetLang };
          }
        }
      }
    } catch {}
    return { ok: false, error: '翻译服务暂时繁忙或需要开启代理，请稍后重试' };
  });

  // 自动抓取隔离账号的真实个人头像（支持走独立分区 Cookie/代理拉原图，也支持对 WebGL/视频/防盗链头像做像素级精准裁剪）
  ipcMain.handle('account:fetchAvatarDataUrl', async (_e, { partition, url, webContentsId, rect }) => {
    // 方式 1：优先用该账号隔离分区直接拉取原始头像图片（自带登录 Cookie 与独立代理）
    if (url && /^https?:\/\//i.test(url)) {
      try {
        const ses = partition ? session.fromPartition(partition) : session.defaultSession;
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 7000);
        const resp = await ses.fetch(url, {
          signal: controller.signal,
          headers: { Accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8' }
        });
        clearTimeout(timer);
        if (resp.ok) {
          const ct = (resp.headers.get('content-type') || 'image/png').split(';')[0].trim();
          const buf = Buffer.from(await resp.arrayBuffer());
          if (buf.length > 150 && buf.length < 1500000 && ct.startsWith('image/')) {
            return { ok: true, dataUrl: `data:${ct};base64,${buf.toString('base64')}` };
          }
        }
      } catch {}
    }

    // 方式 2：终极兜底 — 按头像在 webview 里的精确坐标像素级高清裁剪（通吃 WebGL/Canvas/Video/严格防盗链）
    if (webContentsId && rect && rect.width >= 20 && rect.height >= 20) {
      try {
        const wc = webContents.fromId(webContentsId);
        if (wc && !wc.isDestroyed()) {
          const zf = wc.getZoomFactor?.() || 1;
          const safeRect = {
            x: Math.max(0, Math.round(rect.x * zf)),
            y: Math.max(0, Math.round(rect.y * zf)),
            width: Math.max(20, Math.min(320, Math.round(rect.width * zf))),
            height: Math.max(20, Math.min(320, Math.round(rect.height * zf)))
          };
          const img = await wc.capturePage(safeRect);
          if (!img.isEmpty()) {
            const resized = img.resize({ width: 96, height: 96, quality: 'better' });
            const dataUrl = resized.toDataURL();
            if (dataUrl && dataUrl.length > 200) {
              return { ok: true, dataUrl };
            }
          }
        }
      } catch {}
    }

    return { ok: false };
  });

  // 自动检测新版本（对比 GitHub Releases / version.json，发现新版本后前端自动拉起更新弹窗）
  ipcMain.handle('app:checkUpdate', async () => {
    const currentVersion = String(require(path.join(PROJECT_ROOT, 'package.json')).version || '1.0.0').replace(/^v/i, '');
    const compareSemver = (a, b) => {
      const pa = String(a || '0').replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
      const pb = String(b || '0').replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
      for (let i = 0; i < 3; i++) {
        if ((pa[i] || 0) > (pb[i] || 0)) return 1;
        if ((pa[i] || 0) < (pb[i] || 0)) return -1;
      }
      return 0;
    };

    const pickAssetUrl = (assets = []) => {
      if (!Array.isArray(assets) || assets.length === 0) return '';
      const isMac = process.platform === 'darwin';
      const isArm = process.arch === 'arm64';
      const matchers = isMac
        ? isArm
          ? [/arm64.*\.dmg$/i, /apple.*silicon.*\.dmg$/i, /arm64.*\.zip$/i, /mac.*\.dmg$/i, /mac.*\.zip$/i]
          : [/x64.*\.dmg$/i, /intel.*\.dmg$/i, /x64.*\.zip$/i, /mac.*\.dmg$/i, /mac.*\.zip$/i]
        : [/setup.*\.exe$/i, /win.*\.exe$/i, /windows.*\.zip$/i, /win.*\.zip$/i];
      for (const re of matchers) {
        const hit = assets.find((a) => re.test(a.name || ''));
        if (hit?.browser_download_url) return hit.browser_download_url;
      }
      return '';
    };

    const parseVersionJson = (info, source) => {
      const latestVersion = String(info?.version || '').replace(/^v/i, '').trim();
      if (!latestVersion) return null;
      const hasUpdate = compareSemver(latestVersion, currentVersion) > 0;
      const dls = info.downloads || {};
      const dl =
        process.platform === 'darwin'
          ? process.arch === 'arm64'
            ? dls.macArm64 || dls.mac || info.releaseUrl
            : dls.macX64 || dls.mac || info.releaseUrl
          : dls.win || dls.winZip || info.releaseUrl;
      return {
        ok: true,
        currentVersion,
        latestVersion,
        hasUpdate,
        title: info.title || `千机阁 v${latestVersion}`,
        notes: info.notes || '本次更新包含安全加固、性能与体验改进。',
        publishedAt: info.publishedAt || '',
        releaseUrl: info.releaseUrl || 'https://github.com/Healer-18/qianjige-release/releases',
        downloadUrl: dl || 'https://github.com/Healer-18/qianjige-release/releases',
        platform: process.platform,
        arch: process.arch,
        source,
        checkedAt: new Date().toISOString()
      };
    };

    // 1. 优先检查 raw.githubusercontent.com/version.json（不受 GitHub API 匿名限流影响，推送后秒级生效）
    try {
      const res = await fetchViaSession(
        session.defaultSession,
        `https://raw.githubusercontent.com/Healer-18/qianjige-release/main/version.json?t=${Date.now()}`,
        8000
      );
      if ((res.status ?? res.statusCode) === 200) {
        const parsed = parseVersionJson(JSON.parse(res.body), 'raw-github');
        if (parsed) return parsed;
      }
    } catch {}

    // 2. 备用检查官方公开下载仓 GitHub Releases API
    try {
      const res = await fetchViaSession(
        session.defaultSession,
        'https://api.github.com/repos/Healer-18/qianjige-release/releases/latest',
        9000
      );
      if ((res.status ?? res.statusCode) === 200) {
        const rel = JSON.parse(res.body);
        const latestVersion = String(rel.tag_name || rel.name || '').replace(/^v/i, '').trim();
        if (latestVersion) {
          const hasUpdate = compareSemver(latestVersion, currentVersion) > 0;
          const releaseUrl = rel.html_url || 'https://github.com/Healer-18/qianjige-release/releases';
          const downloadUrl = pickAssetUrl(rel.assets) || releaseUrl;
          return {
            ok: true,
            currentVersion,
            latestVersion,
            hasUpdate,
            title: rel.name || `千机阁 v${latestVersion}`,
            notes: rel.body || '本次更新包含安全加固、性能与体验改进。',
            publishedAt: (rel.published_at || '').slice(0, 10),
            releaseUrl,
            downloadUrl,
            platform: process.platform,
            arch: process.arch,
            source: 'github-api',
            checkedAt: new Date().toISOString()
          };
        }
      }
    } catch {}

    // 3. 第三兜底：jsDelivr CDN 镜像（无代理环境也可稳定收到最新版本自动更新弹窗！）
    try {
      const res = await fetchViaSession(
        session.defaultSession,
        `https://cdn.jsdelivr.net/gh/Healer-18/qianjige-release@main/version.json?t=${Date.now()}`,
        9000
      );
      if ((res.status ?? res.statusCode) === 200) {
        const parsed = parseVersionJson(JSON.parse(res.body), 'jsdelivr-cdn');
        if (parsed) return parsed;
      }
    } catch {}

    return {
      ok: true,
      currentVersion,
      latestVersion: currentVersion,
      hasUpdate: false,
      releaseUrl: 'https://github.com/Healer-18/qianjige-release/releases',
      downloadUrl: 'https://github.com/Healer-18/qianjige-release/releases',
      platform: process.platform,
      arch: process.arch,
      offlineOrPrivate: true
    };
  });

  // 软件内流式下载更新安装包（实时回传进度条）并在下载完成后自动拉起安装完成升级
  let activeUpdateAbort = null;
  ipcMain.handle('app:cancelUpdateDownload', () => {
    try {
      activeUpdateAbort?.abort();
      activeUpdateAbort = null;
    } catch {}
    return { ok: true };
  });

  ipcMain.handle('app:downloadAndInstallUpdate', async (_e, { url, version }) => {
    if (!url || !/^https?:\/\//i.test(url)) {
      return { ok: false, error: '无效的更新包下载地址' };
    }
    // 如果只是网页发布页链接而非安装包直链，直接用系统浏览器打开
    if (!/\.(exe|dmg|zip|msi|pkg)(\?.*)?$/i.test(url)) {
      shell.openExternal(url);
      return { ok: true, openedBrowser: true };
    }

    const emitProgress = (payload) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('app:updateProgress', payload);
      }
    };

    try {
      activeUpdateAbort?.abort();
      const controller = new AbortController();
      activeUpdateAbort = controller;

      emitProgress({ stage: 'connecting', percent: 0, downloadedMB: 0, totalMB: 0 });
      const resp = await session.defaultSession.fetch(url, { signal: controller.signal });
      if (!resp.ok || !resp.body) {
        return { ok: false, error: `下载请求失败（HTTP ${resp.status}），可点击「浏览器下载」手动获取` };
      }

      const totalBytes = Number(resp.headers.get('content-length') || 0);
      const rawName = decodeURIComponent(path.basename(new URL(resp.url || url).pathname) || `qianjige-v${version || 'latest'}.exe`);
      const safeName = rawName.replace(/[<>:"/\\|?*]/g, '_');
      const updateDir = path.join(os.tmpdir(), 'qianjige-updates');
      fs.mkdirSync(updateDir, { recursive: true });
      const destPath = path.join(updateDir, safeName);
      const ws = fs.createWriteStream(destPath);

      let downloaded = 0;
      let lastEmit = 0;
      const reader = resp.body.getReader();

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          ws.write(Buffer.from(value));
          downloaded += value.byteLength;
          const now = Date.now();
          if (now - lastEmit > 120) {
            lastEmit = now;
            const percent = totalBytes > 0 ? Math.min(99, Math.round((downloaded / totalBytes) * 100)) : 50;
            emitProgress({
              stage: 'downloading',
              percent,
              downloadedMB: Number((downloaded / 1048576).toFixed(1)),
              totalMB: totalBytes > 0 ? Number((totalBytes / 1048576).toFixed(1)) : 0
            });
          }
        }
      }

      await new Promise((resolve, reject) => {
        ws.on('finish', resolve);
        ws.on('error', reject);
        ws.end();
      });
      activeUpdateAbort = null;

      emitProgress({
        stage: 'installing',
        percent: 100,
        downloadedMB: Number((downloaded / 1048576).toFixed(1)),
        totalMB: totalBytes > 0 ? Number((totalBytes / 1048576).toFixed(1)) : Number((downloaded / 1048576).toFixed(1)),
        filePath: destPath
      });

      // 下载完成：自动拉起安装程序完成更新
      if (process.platform === 'win32' && /\.exe$/i.test(destPath)) {
        const child = spawn(destPath, [], { detached: true, stdio: 'ignore' });
        child.unref();
        setTimeout(() => app.quit(), 900);
      } else if (/\.dmg$|\.pkg$|\.msi$/i.test(destPath)) {
        await shell.openPath(destPath);
      } else {
        shell.showItemInFolder(destPath);
      }

      return { ok: true, filePath: destPath };
    } catch (err) {
      activeUpdateAbort = null;
      if (err?.name === 'AbortError') {
        emitProgress({ stage: 'cancelled', percent: 0, downloadedMB: 0, totalMB: 0 });
        return { ok: false, cancelled: true };
      }
      return { ok: false, error: `下载中断：${err?.message || '网络波动'}，可重试或改用浏览器下载` };
    }
  });
}

app.whenReady().then(() => {
  singboxManager = new SingBoxManager(SINGBOX_BIN_PATH, app.getPath('userData'));
  const sbRestored = singboxManager.autoRestoreIfNeeded();
  mihomoRadarManager = new MihomoRadarManager(MIHOMO_BIN_PATH, app.getPath('userData'));
  if (sbRestored) {
    // 先等内置 sing-box 多国跳板端口（45001+）就绪，再静默恢复家宽多端口隧道
    setTimeout(() => {
      try { mihomoRadarManager?.autoRestoreIfNeeded(); } catch {}
    }, 1100);
  } else {
    mihomoRadarManager.autoRestoreIfNeeded();
  }
  chromeDockManager = new ChromeDockManager(app.getPath('userData'), parseProxyInput, PROJECT_ROOT);
  const readStateSafe = () => {
    const file = getStateFilePath();
    if (!fs.existsSync(file)) return {};
    try {
      return JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch {
      return {};
    }
  };
  mcpServer = new LocalMcpServer(
    app.getPath('userData'),
    {
      listAccounts: async () => {
        const data = readStateSafe();
        return (data.accounts || []).map((a) => ({
          id: a.id,
          name: a.name,
          platform: a.platform,
          status: a.status,
          countryCode: a.countryCode || null,
          latency: a.latency || null
        }));
      },
      listGroups: async () => {
        const data = readStateSafe();
        return (data.chatGroups || []).map((g) => ({
          id: g.id,
          name: g.name,
          mode: g.mode,
          memberIds: g.memberIds || []
        }));
      },
      getDiagnostics: async () => {
        const data = readStateSafe();
        return {
          version: app.getVersion(),
          accountCount: (data.accounts || []).length,
          singboxRunning: Boolean(singboxManager?.getStatus?.()?.running),
          translateCache: translateCacheInstance?.getStats?.() || {}
        };
      },
      wakeAccount: async (accountId) => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('mcp:command', { action: 'wake_account', accountId });
        }
        return { ok: true, accountId };
      },
      switchProxy: async (accountId, proxyUrl) => {
        const data = readStateSafe();
        const acc = (data.accounts || []).find((a) => a.id === accountId);
        if (!acc) throw new Error(`找不到账号：${accountId}`);
        const res = await applyProxyToPartition(acc.partition, proxyUrl, acc.userAgent, acc.countryCode);
        return { ok: res.ok, accountId, mode: res.mode, proxyRules: res.proxyRules };
      },
      sendPrompt: async (accountId, prompt, autoSubmit) => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('mcp:command', { action: 'send_prompt', accountId, prompt, autoSubmit });
        }
        return { ok: true, accountId, dispatched: true, autoSubmit: Boolean(autoSubmit) };
      },
      getSingboxStatus: async () => singboxManager.getStatus()
    },
    {
      appVersion: app.getVersion(),
      safeStorage,
      auditLog: getAuditLog()
    }
  );

  registerIpcHandlers();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('before-quit', () => {
  try {
    global.__qjFlushTranslateCache?.();
  } catch {}
  try {
    chromeDockManager?.dispose();
  } catch {}
  try {
    singboxManager?.dispose();
  } catch {}
  try {
    mihomoRadarManager?.dispose();
  } catch {}
  try {
    mcpServer?.stop();
  } catch {}
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
