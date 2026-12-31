const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { URL } = require('url');

/**
 * IPC 权限分级矩阵（P0-1）
 * - readonly：只读查询类接口（不修改本地文件、不读取凭据）
 * - account：账号会话与网络路由操作类接口（Cookie / 代理 / 备份恢复等）
 * - system：系统级高权限接口（打开本地路径、启动外部应用、拉取外部技能、控制 MCP 等）
 */
const IPC_PERMISSION_MATRIX = Object.freeze({
  'app:getMeta': 'readonly',
  'app:checkUpdate': 'readonly',
  'app:cancelUpdateDownload': 'system',
  'app:downloadAndInstallUpdate': 'system',
  'window:control': 'readonly',
  'window:openDetached': 'readonly',
  'fingerprint:inspectAll': 'readonly',
  'singbox:status': 'readonly',
  'singbox:start': 'system',
  'singbox:stop': 'system',
  'mcp:status': 'readonly',
  'mcp:start': 'system',
  'mcp:stop': 'system',
  'mcp:rotateToken': 'system',
  'mcp:revokeTokens': 'system',
  'mcp:setPolicy': 'system',
  'mcp:getAuditLogs': 'readonly',
  'storage:load': 'readonly',
  'storage:save': 'account',
  'storage:exportBackup': 'account',
  'storage:importBackup': 'account',
  'proxy:apply': 'account',
  'proxy:detectLocalPorts': 'readonly',
  'proxy:checkLocalProxyAlive': 'readonly',
  'proxy:testAccount': 'readonly',
  'proxy:clearStorage': 'account',
  'proxy:fetchSubscription': 'system',
  'purity:checkIp': 'readonly',
  'vpngate:scan': 'readonly',
  'vpngate:exportMihomo': 'system',
  'radar:getStatus': 'readonly',
  'radar:saveConfig': 'account',
  'radar:pickOvpnDir': 'system',
  'radar:importOvpnDir': 'system',
  'radar:syncRemote': 'system',
  'radar:startMihomo': 'system',
  'radar:verifyMappings': 'readonly',
  'radar:stopMihomo': 'system',
  'radar:patrolNow': 'readonly',
  'radar:refreshPool': 'system',
  'radar:togglePin': 'account',
  'radar:removePoolNode': 'account',
  'cookie:get': 'account',
  'cookie:setMany': 'account',
  'cookie:clear': 'account',
  'skills:scan': 'readonly',
  'skills:save': 'system',
  'skills:fetchGithub': 'system',
  'skills:previewGithub': 'system',
  'skills:confirmGithubImport': 'system',
  'skills:pickDir': 'system',
  'launcher:detectApps': 'readonly',
  'launcher:launch': 'system',
  'system:openPath': 'system',
  'system:openExternal': 'system',
  'system:copyText': 'readonly',
  'system:readClipboardText': 'account',
  'system:fetchSiteMeta': 'readonly',
  'system:getMemory': 'readonly',
  'system:createDesktopShortcut': 'system',
  'system:translate': 'readonly',
  'system:translateBatch': 'readonly',
  'system:setAutoTranslateEnabled': 'readonly',
  'system:getDiagnostics': 'readonly',
  'system:exportDiagnostics': 'system',
  'account:openInIsolatedChrome': 'account',
  'account:syncDockedChrome': 'account',
  'account:hideAllDockedChrome': 'account',
  'account:closeDockedChrome': 'account',
  'account:fetchAvatarDataUrl': 'account',
  'ai:protocolChat': 'account',
  'webview:captureToClipboard': 'account'
});

function getIpcLevel(channel) {
  return IPC_PERMISSION_MATRIX[channel] || 'system';
}

function isTrustedAppUrl(rawUrl) {
  const s = String(rawUrl || '').trim();
  if (!s) return false;
  if (s.startsWith('file://')) return true;
  try {
    const u = new URL(s);
    return (
      (u.protocol === 'http:' || u.protocol === 'https:') &&
      (u.hostname === '127.0.0.1' || u.hostname === 'localhost')
    );
  } catch {
    return false;
  }
}

/**
 * 校验 IPC 调用方是否来自本应用受信任主/副窗口（拒绝 <webview> 访客页或外部网站）
 */
function assertTrustedIpcSender(event, channel, auditLog = null) {
  const level = getIpcLevel(channel);
  const sender = event?.sender;
  if (!sender) {
    throw new Error(`IPC 调用拒绝：缺少调用方信息 (${channel})`);
  }
  const type = typeof sender.getType === 'function' ? sender.getType() : 'window';
  const senderUrl =
    event?.senderFrame?.url ||
    (typeof sender.getURL === 'function' ? sender.getURL() : '');

  if (type === 'webview' || !isTrustedAppUrl(senderUrl)) {
    auditLog?.record({
      category: 'ipc-denied',
      channel,
      level,
      ok: false,
      detail: `拒绝非受信任调用方 type=${type}`
    });
    throw new Error(`安全拦截：不允许非受信任页面调用 ${channel}（权限等级：${level}）`);
  }
  return { level, senderUrl };
}

/**
 * 严格脱敏：确保令牌、API 密钥、Cookie、密码绝不出现在日志与诊断信息中
 */
function sanitizeSecrets(input) {
  if (input === null || input === undefined) return '';
  let text = typeof input === 'string' ? input : JSON.stringify(input);
  text = text.replace(/Bearer\s+[A-Za-z0-9._\-]{8,}/gi, 'Bearer [REDACTED]');
  text = text.replace(/\b(aihub|qj_ro|qj_rw|qj)_[A-Za-z0-9]{10,}/g, '$1_[REDACTED]');
  text = text.replace(/\b(AIza[0-9A-Za-z_\-]{12,})/g, 'AIza[REDACTED]');
  text = text.replace(/\b(sk-[A-Za-z0-9_\-]{12,})/g, 'sk-[REDACTED]');
  text = text.replace(/("(?:apiKey|token|readToken|adminToken|password|passphrase|cookie|cookies|authorization)"\s*:\s*)"[^"]*"/gi, '$1"[REDACTED]"');
  text = text.replace(/((?:apiKey|token|password|cookie|authorization)\s*[:=]\s*)[^\s,;]+/gi, '$1[REDACTED]');
  return text;
}

class SecurityAuditLog {
  constructor(userDataDir, options = {}) {
    this.filePath = path.join(userDataDir, 'security-audit.jsonl');
    this.maxEntries = Number(options.maxEntries) || 500;
    this.maxBytes = Number(options.maxBytes) || 512 * 1024;
    this.entries = [];
    this.load();
  }

  load() {
    try {
      if (!fs.existsSync(this.filePath)) return;
      const lines = fs
        .readFileSync(this.filePath, 'utf8')
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);
      const tail = lines.slice(-this.maxEntries);
      this.entries = tail
        .map((l) => {
          try {
            return JSON.parse(l);
          } catch {
            return null;
          }
        })
        .filter(Boolean);
    } catch {
      this.entries = [];
    }
  }

  record(entry = {}) {
    const clean = {
      ts: new Date().toISOString(),
      category: String(entry.category || 'audit'),
      channel: String(entry.channel || entry.tool || ''),
      level: String(entry.level || 'info'),
      ok: entry.ok !== false,
      latencyMs: typeof entry.latencyMs === 'number' ? Math.round(entry.latencyMs) : undefined,
      detail: sanitizeSecrets(entry.detail || '').slice(0, 260)
    };
    this.entries.push(clean);
    if (this.entries.length > this.maxEntries) {
      this.entries = this.entries.slice(-this.maxEntries);
    }
    this.persist();
    return clean;
  }

  persist() {
    try {
      fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
      let lines = this.entries.map((e) => JSON.stringify(e));
      let content = lines.join('\n') + (lines.length ? '\n' : '');
      while (Buffer.byteLength(content, 'utf8') > this.maxBytes && this.entries.length > 50) {
        this.entries.shift();
        lines = this.entries.map((e) => JSON.stringify(e));
        content = lines.join('\n') + '\n';
      }
      const tmp = `${this.filePath}.tmp`;
      fs.writeFileSync(tmp, content, { encoding: 'utf8', mode: 0o600 });
      fs.renameSync(tmp, this.filePath);
    } catch {}
  }

  recent(limit = 40) {
    return this.entries.slice(-Math.max(1, Math.min(200, Number(limit) || 40))).reverse();
  }

  exportToFile(destPath, headerText = '') {
    const body = [
      headerText ? headerText.trim() : '',
      '--- 安全与操作审计日志（已自动脱敏） ---',
      ...this.entries.map((e) => JSON.stringify(e))
    ]
      .filter(Boolean)
      .join('\n');
    fs.writeFileSync(destPath, sanitizeSecrets(body) + '\n', { encoding: 'utf8', mode: 0o600 });
    return { ok: true, filePath: destPath, count: this.entries.length };
  }
}

const BACKUP_FORMAT = 'qianjige-encrypted-backup-v1';

/**
 * 使用 scrypt + AES-256-GCM 加密备份文件（P0-7）
 */
function encryptBackupPayload(data, passphrase) {
  const pwd = String(passphrase || '');
  if (pwd.length < 4) {
    throw new Error('加密口令至少需要 4 个字符');
  }
  const salt = crypto.randomBytes(16);
  const iv = crypto.randomBytes(12);
  const key = crypto.scryptSync(pwd, salt, 32);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const plain = Buffer.from(JSON.stringify(data), 'utf8');
  const encrypted = Buffer.concat([cipher.update(plain), cipher.final()]);
  const tag = cipher.getAuthTag();
  return {
    format: BACKUP_FORMAT,
    kdf: 'scrypt',
    cipher: 'aes-256-gcm',
    createdAt: new Date().toISOString(),
    salt: salt.toString('base64'),
    iv: iv.toString('base64'),
    tag: tag.toString('base64'),
    ciphertext: encrypted.toString('base64')
  };
}

/**
 * 解密备份文件；若为老版本明文 JSON 则平滑兼容直接解析
 */
function decryptBackupPayload(rawText, passphrase = '') {
  const parsed = typeof rawText === 'string' ? JSON.parse(rawText) : rawText;
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('备份文件格式无效');
  }
  if (parsed.format !== BACKUP_FORMAT) {
    return { encrypted: false, data: parsed };
  }
  const pwd = String(passphrase || '');
  if (!pwd) {
    const err = new Error('这是一个加密备份文件，请输入解密口令');
    err.code = 'PASSPHRASE_REQUIRED';
    throw err;
  }
  try {
    const salt = Buffer.from(parsed.salt, 'base64');
    const iv = Buffer.from(parsed.iv, 'base64');
    const tag = Buffer.from(parsed.tag, 'base64');
    const ciphertext = Buffer.from(parsed.ciphertext, 'base64');
    const key = crypto.scryptSync(pwd, salt, 32);
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    const plain = Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
    return { encrypted: true, data: JSON.parse(plain) };
  } catch {
    const err = new Error('备份解密失败：口令错误或文件已损坏');
    err.code = 'INVALID_PASSPHRASE';
    throw err;
  }
}

/**
 * 扫描外部 GitHub 技能内容中的风险特征，供用户确认前审查（P0-6）
 */
function inspectSkillRisk(content, sourceUrl = '') {
  const text = String(content || '');
  const flags = [];
  if (/curl\s+.*\|\s*(sh|bash)|Invoke-Expression|iex\s+|powershell\s+-e/i.test(text)) {
    flags.push('包含远程命令执行语句，请务必逐行审查后再启用');
  }
  if (/rm\s+-rf|del\s+\/f|Remove-Item\s+-Recurse|fs\.rmSync|unlinkSync/i.test(text)) {
    flags.push('包含文件删除相关指令或脚本引用');
  }
  if (/cookie|token|apiKey|password|secret|credential/i.test(text)) {
    flags.push('内容提及凭据、令牌或 Cookie，请确认不会向外部泄漏信息');
  }
  const urls = Array.from(new Set((text.match(/https?:\/\/[^\s)"'>]+/gi) || []).slice(0, 12)));
  if (urls.length > 0) {
    flags.push(`引用了 ${urls.length} 个外部链接`);
  }
  const level = flags.some((f) => f.includes('远程命令') || f.includes('删除'))
    ? 'high'
    : flags.length > 0
      ? 'medium'
      : 'low';
  return {
    level,
    flags,
    externalUrls: urls,
    sourceUrl: String(sourceUrl || ''),
    byteLength: Buffer.byteLength(text, 'utf8')
  };
}

/**
 * 生成一键复制脱敏诊断文本（P2-18）
 */
function buildDiagnosticInfo({
  appVersion,
  platform = process.platform,
  arch = process.arch,
  electronVersion = process.versions?.electron || '',
  nodeVersion = process.versions?.node || '',
  userDataDir = '',
  proxySummary = {},
  mcpStatus = {},
  translateStats = {},
  recentAudit = []
}) {
  const lines = [
    `千机阁诊断报告（已自动脱敏，不含令牌/密钥/Cookie）`,
    `应用版本: v${appVersion}`,
    `运行环境: ${platform} ${arch} · Electron ${electronVersion || 'N/A'} · Node ${nodeVersion}`,
    `数据目录: ${userDataDir || 'N/A'}`,
    `代理状态: 账号数=${proxySummary.accountCount ?? 0}，已监测分区=${proxySummary.monitoredCount ?? 0}，sing-box=${proxySummary.singboxRunning ? '运行中' : '未启动'}`,
    `MCP 服务: ${mcpStatus.running ? `运行中 (127.0.0.1:${mcpStatus.port})` : '未启动'} · 版本=${mcpStatus.version || appVersion} · 只读令牌=${mcpStatus.readTokenConfigured ? '已配置' : '未配置'} · 控制令牌=${mcpStatus.adminTokenConfigured ? '已配置' : '未配置'}`,
    `翻译缓存: ${translateStats.entries ?? 0}/${translateStats.maxEntries ?? 50000} 条 · ${Math.round(((translateStats.bytes ?? 0) / 1024 / 1024) * 100) / 100} MB/${Math.round(((translateStats.maxBytes ?? 12 * 1024 * 1024) / 1024 / 1024) * 10) / 10} MB`,
    `生成时间: ${new Date().toISOString()}`,
    '',
    '最近操作与异常审计（最多 12 条）：'
  ];
  const recent = Array.isArray(recentAudit) ? recentAudit.slice(0, 12) : [];
  if (recent.length === 0) {
    lines.push('  （暂无记录）');
  } else {
    for (const item of recent) {
      lines.push(
        `  [${item.ts}] ${item.category} ${item.channel} (${item.ok ? 'OK' : 'DENIED/ERR'}) ${sanitizeSecrets(item.detail || '')}`
      );
    }
  }
  return sanitizeSecrets(lines.join('\n'));
}

module.exports = {
  IPC_PERMISSION_MATRIX,
  BACKUP_FORMAT,
  getIpcLevel,
  isTrustedAppUrl,
  assertTrustedIpcSender,
  sanitizeSecrets,
  SecurityAuditLog,
  encryptBackupPayload,
  decryptBackupPayload,
  inspectSkillRisk,
  buildDiagnosticInfo
};
