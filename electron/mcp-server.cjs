const http = require('http');
const crypto = require('crypto');
const os = require('os');
const path = require('path');
const fs = require('fs');

function maskToken(token) {
  if (!token || token.length < 10) return '';
  return `${token.slice(0, 7)}••••${token.slice(-4)}`;
}

function timingSafeEqualStr(a, b) {
  if (!a || !b) return false;
  const bufA = Buffer.from(String(a), 'utf8');
  const bufB = Buffer.from(String(b), 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * 内置本地 MCP / HTTP 自动化控制服务（仅监听 127.0.0.1）
 * 安全加固要点（P0-2/3 + P1-12 + P2-13）：
 * 1. 版本号统一从 package.json 注入，不再写死 1.0.0
 * 2. 令牌使用 Electron safeStorage 加密落盘（无桌面环境时使用本机派生密钥 AES-256-GCM 回退），文件权限 0o600，自动迁移清理旧明文 mcp-token.txt
 * 3. 两级令牌分离授权：readToken（qj_ro_）仅允许只读工具；adminToken（qj_rw_）允许只读 + 控制工具
 * 4. 状态接口永不返回令牌原文，仅返回脱敏掩码与是否已配置；支持轮换（rotateToken）与吊销（revokeTokens）
 * 5. send_prompt 默认禁止自动回车（allowAutoSubmit: false），支持账号白名单；全部调用记脱敏审计日志
 */
class LocalMcpServer {
  constructor(userDataDir, handlers = {}, options = {}) {
    this.userDataDir = userDataDir;
    this.legacyTokenFile = path.join(userDataDir, 'mcp-token.txt');
    this.credFile = path.join(userDataDir, 'mcp-credentials.json');
    this.handlers = handlers;
    this.appVersion = String(options.appVersion || '0.0.0').replace(/^v/i, '');
    this.safeStorage = options.safeStorage || null;
    this.auditLog = options.auditLog || null;
    this.port = 17890;
    this.server = null;
    this.running = false;
    this.revoked = false;
    this.policy = {
      allowAutoSubmit: false,
      sendPromptWhitelist: []
    };
    this.readToken = '';
    this.adminToken = '';
    this.loadOrInitCredentials();
  }

  deriveFallbackKey() {
    const seed = `${os.hostname()}|${os.userInfo().username}|${this.userDataDir}|qianjige-mcp-v1`;
    return crypto.createHash('sha256').update(seed).digest();
  }

  encryptSecret(plain) {
    if (!plain) return '';
    try {
      if (this.safeStorage && typeof this.safeStorage.isEncryptionAvailable === 'function' && this.safeStorage.isEncryptionAvailable()) {
        return `safe:${this.safeStorage.encryptString(plain).toString('base64')}`;
      }
    } catch {}
    const iv = crypto.randomBytes(12);
    const key = this.deriveFallbackKey();
    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
    const enc = Buffer.concat([cipher.update(Buffer.from(plain, 'utf8')), cipher.final()]);
    const tag = cipher.getAuthTag();
    return `aes:${iv.toString('base64')}.${tag.toString('base64')}.${enc.toString('base64')}`;
  }

  decryptSecret(blob) {
    if (!blob || typeof blob !== 'string') return '';
    try {
      if (blob.startsWith('safe:') && this.safeStorage && typeof this.safeStorage.decryptString === 'function') {
        return this.safeStorage.decryptString(Buffer.from(blob.slice(5), 'base64'));
      }
      if (blob.startsWith('aes:')) {
        const [ivB64, tagB64, encB64] = blob.slice(4).split('.');
        const key = this.deriveFallbackKey();
        const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(ivB64, 'base64'));
        decipher.setAuthTag(Buffer.from(tagB64, 'base64'));
        return Buffer.concat([decipher.update(Buffer.from(encB64, 'base64')), decipher.final()]).toString('utf8');
      }
    } catch {}
    return '';
  }

  generateToken(scope) {
    const prefix = scope === 'admin' ? 'qj_rw_' : 'qj_ro_';
    return `${prefix}${crypto.randomBytes(20).toString('hex')}`;
  }

  saveCredentials() {
    try {
      fs.mkdirSync(this.userDataDir, { recursive: true });
      const data = {
        version: 2,
        updatedAt: new Date().toISOString(),
        revoked: this.revoked,
        readTokenEnc: this.encryptSecret(this.readToken),
        adminTokenEnc: this.encryptSecret(this.adminToken),
        policy: this.policy
      };
      const tmp = `${this.credFile}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(data, null, 2), { encoding: 'utf8', mode: 0o600 });
      fs.renameSync(tmp, this.credFile);
      try {
        fs.chmodSync(this.credFile, 0o600);
      } catch {}
    } catch {}
  }

  loadOrInitCredentials() {
    try {
      if (fs.existsSync(this.credFile)) {
        const parsed = JSON.parse(fs.readFileSync(this.credFile, 'utf8'));
        this.revoked = Boolean(parsed.revoked);
        if (parsed.policy && typeof parsed.policy === 'object') {
          this.policy = {
            allowAutoSubmit: Boolean(parsed.policy.allowAutoSubmit),
            sendPromptWhitelist: Array.isArray(parsed.policy.sendPromptWhitelist)
              ? parsed.policy.sendPromptWhitelist.map((x) => String(x)).filter(Boolean)
              : []
          };
        }
        if (!this.revoked) {
          this.readToken = this.decryptSecret(parsed.readTokenEnc);
          this.adminToken = this.decryptSecret(parsed.adminTokenEnc);
        }
      }
    } catch {}

    // 自动迁移旧版明文 mcp-token.txt 并立即删除明文文件
    try {
      if (fs.existsSync(this.legacyTokenFile)) {
        fs.unlinkSync(this.legacyTokenFile);
        this.auditLog?.record({
          category: 'mcp-security',
          channel: 'migrate-legacy-token',
          level: 'system',
          ok: true,
          detail: '已移除旧版明文 mcp-token.txt 并切换至加密分级凭据'
        });
      }
    } catch {}

    if (!this.revoked && (!this.readToken || !this.adminToken)) {
      if (!this.readToken) this.readToken = this.generateToken('read');
      if (!this.adminToken) this.adminToken = this.generateToken('admin');
      this.saveCredentials();
    }
  }

  /**
   * 仅返回脱敏状态，永不返回令牌原文
   */
  getStatus() {
    return {
      running: this.running,
      port: this.port,
      endpoint: `http://127.0.0.1:${this.port}/mcp`,
      version: this.appVersion,
      revoked: this.revoked,
      readTokenConfigured: Boolean(this.readToken),
      adminTokenConfigured: Boolean(this.adminToken),
      readTokenMasked: maskToken(this.readToken),
      adminTokenMasked: maskToken(this.adminToken),
      allowAutoSubmit: this.policy.allowAutoSubmit,
      sendPromptWhitelist: this.policy.sendPromptWhitelist,
      recentAuditCount: this.auditLog ? this.auditLog.recent(200).length : 0
    };
  }

  rotateToken(scope = 'read') {
    const target = scope === 'admin' ? 'admin' : 'read';
    this.revoked = false;
    const fresh = this.generateToken(target);
    if (target === 'admin') {
      this.adminToken = fresh;
      if (!this.readToken) this.readToken = this.generateToken('read');
    } else {
      this.readToken = fresh;
      if (!this.adminToken) this.adminToken = this.generateToken('admin');
    }
    this.saveCredentials();
    this.auditLog?.record({
      category: 'mcp-security',
      channel: 'rotateToken',
      level: 'system',
      ok: true,
      detail: `已轮换 ${target} 令牌，旧令牌立即失效`
    });
    return { ok: true, scope: target, token: fresh, status: this.getStatus() };
  }

  revokeTokens() {
    this.readToken = '';
    this.adminToken = '';
    this.revoked = true;
    this.saveCredentials();
    this.auditLog?.record({
      category: 'mcp-security',
      channel: 'revokeTokens',
      level: 'system',
      ok: true,
      detail: '已吊销全部 MCP 令牌'
    });
    return { ok: true, status: this.getStatus() };
  }

  setPolicy(patch = {}) {
    if (typeof patch.allowAutoSubmit === 'boolean') {
      this.policy.allowAutoSubmit = patch.allowAutoSubmit;
    }
    if (Array.isArray(patch.sendPromptWhitelist)) {
      this.policy.sendPromptWhitelist = Array.from(
        new Set(patch.sendPromptWhitelist.map((x) => String(x || '').trim()).filter(Boolean))
      );
    }
    this.saveCredentials();
    this.auditLog?.record({
      category: 'mcp-security',
      channel: 'setPolicy',
      level: 'system',
      ok: true,
      detail: `allowAutoSubmit=${this.policy.allowAutoSubmit}, whitelistCount=${this.policy.sendPromptWhitelist.length}`
    });
    return { ok: true, status: this.getStatus() };
  }

  getToolsDefinition() {
    return [
      {
        name: 'list_accounts',
        scope: 'read',
        description: '【只读】列出千机阁中所有隔离账号的状态、平台、出口地区与延迟。参数示例：{}',
        inputSchema: { type: 'object', properties: {} }
      },
      {
        name: 'get_singbox_status',
        scope: 'read',
        description: '【只读】查询内置 sing-box 多端口代理内核的运行状态与端口映射表。参数示例：{}',
        inputSchema: { type: 'object', properties: {} }
      },
      {
        name: 'list_groups',
        scope: 'read',
        description: '【只读】列出 AI 群聊分组与成员 ID。参数示例：{}',
        inputSchema: { type: 'object', properties: {} }
      },
      {
        name: 'get_diagnostics',
        scope: 'read',
        description: '【只读】获取脱敏后的本地运行诊断摘要（不含任何令牌/密钥/Cookie）。参数示例：{}',
        inputSchema: { type: 'object', properties: {} }
      },
      {
        name: 'wake_account',
        scope: 'admin',
        description: '【控制】唤醒并聚焦指定隔离账号窗口。参数示例：{"accountId":"acc-1"}；失败返回 -32000',
        inputSchema: {
          type: 'object',
          properties: { accountId: { type: 'string', description: '账号 ID' } },
          required: ['accountId']
        }
      },
      {
        name: 'switch_proxy',
        scope: 'admin',
        description: '【控制】切换指定账号的代理地址。参数示例：{"accountId":"acc-1","proxyUrl":"system://"}；失败返回 -32000',
        inputSchema: {
          type: 'object',
          properties: {
            accountId: { type: 'string', description: '账号 ID' },
            proxyUrl: { type: 'string', description: '代理地址（如 system://、direct://、http://127.0.0.1:45001）' }
          },
          required: ['accountId', 'proxyUrl']
        }
      },
      {
        name: 'send_prompt',
        scope: 'admin',
        description: '【控制】向指定账号注入提示词（默认仅填充不自动发送，需在策略开启 allowAutoSubmit）。参数示例：{"accountId":"acc-1","prompt":"你好","autoSubmit":false}；权限不足返回 -32001',
        inputSchema: {
          type: 'object',
          properties: {
            accountId: { type: 'string', description: '目标账号 ID' },
            prompt: { type: 'string', description: '要发送的提示词文本' },
            autoSubmit: { type: 'boolean', description: '是否自动回车发送（受本地安全策略控制）' }
          },
          required: ['accountId', 'prompt']
        }
      }
    ];
  }

  resolveAuthScope(authHeader) {
    const raw = String(authHeader || '');
    if (!raw.startsWith('Bearer ')) return null;
    const token = raw.slice(7).trim();
    if (!token || this.revoked) return null;
    if (this.adminToken && timingSafeEqualStr(token, this.adminToken)) return 'admin';
    if (this.readToken && timingSafeEqualStr(token, this.readToken)) return 'read';
    return null;
  }

  async handleJsonRpc(msg, authScope = 'read') {
    const id = msg.id ?? null;
    const method = msg.method;

    if (method === 'initialize') {
      return {
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion: '2024-11-05',
          serverInfo: { name: 'qianjige-studio-mcp', version: this.appVersion },
          capabilities: { tools: {} }
        }
      };
    }

    if (method === 'tools/list') {
      const all = this.getToolsDefinition();
      const visible = authScope === 'admin' ? all : all.filter((t) => t.scope === 'read');
      return {
        jsonrpc: '2.0',
        id,
        result: { tools: visible }
      };
    }

    if (method === 'tools/call') {
      const toolName = msg.params?.name;
      const args = msg.params?.arguments || {};
      const def = this.getToolsDefinition().find((t) => t.name === toolName);
      const started = Date.now();

      if (!def) {
        return {
          jsonrpc: '2.0',
          id,
          error: { code: -32602, message: `未知工具：${toolName}` }
        };
      }

      if (def.scope === 'admin' && authScope !== 'admin') {
        this.auditLog?.record({
          category: 'mcp-denied',
          tool: toolName,
          level: authScope,
          ok: false,
          detail: '只读令牌尝试调用控制类工具，已拦截'
        });
        return {
          jsonrpc: '2.0',
          id,
          error: { code: -32001, message: `权限不足：工具 ${toolName} 需要控制令牌（qj_rw_）` }
        };
      }

      try {
        let output = null;
        if (toolName === 'list_accounts') {
          output = this.handlers.listAccounts ? await this.handlers.listAccounts() : [];
        } else if (toolName === 'get_singbox_status') {
          output = this.handlers.getSingboxStatus ? await this.handlers.getSingboxStatus() : {};
        } else if (toolName === 'list_groups') {
          output = this.handlers.listGroups ? await this.handlers.listGroups() : [];
        } else if (toolName === 'get_diagnostics') {
          output = this.handlers.getDiagnostics ? await this.handlers.getDiagnostics() : {};
        } else if (toolName === 'wake_account') {
          if (!args.accountId) throw new Error('缺少 accountId 参数');
          output = this.handlers.wakeAccount ? await this.handlers.wakeAccount(args.accountId) : { ok: false };
        } else if (toolName === 'switch_proxy') {
          if (!args.accountId || !args.proxyUrl) throw new Error('缺少 accountId 或 proxyUrl 参数');
          output = this.handlers.switchProxy
            ? await this.handlers.switchProxy(args.accountId, args.proxyUrl)
            : { ok: false };
        } else if (toolName === 'send_prompt') {
          if (!args.accountId || !args.prompt) throw new Error('缺少 accountId 或 prompt 参数');
          const wl = this.policy.sendPromptWhitelist;
          if (wl.length > 0 && !wl.includes(String(args.accountId))) {
            throw new Error(`目标账号 ${args.accountId} 不在 send_prompt 允许白名单中`);
          }
          const wantsAuto = Boolean(args.autoSubmit);
          if (wantsAuto && !this.policy.allowAutoSubmit) {
            throw new Error('安全策略默认禁止自动发送（autoSubmit），请先在千机阁 MCP 设置中显式开启');
          }
          output = this.handlers.sendPrompt
            ? await this.handlers.sendPrompt(args.accountId, args.prompt, wantsAuto && this.policy.allowAutoSubmit)
            : { ok: false };
        }

        this.auditLog?.record({
          category: 'mcp-call',
          tool: toolName,
          level: authScope,
          ok: true,
          latencyMs: Date.now() - started,
          detail: toolName === 'send_prompt' ? `accountId=${args.accountId}, autoSubmit=${Boolean(args.autoSubmit)}` : `ok`
        });

        return {
          jsonrpc: '2.0',
          id,
          result: {
            content: [{ type: 'text', text: JSON.stringify(output, null, 2) }]
          }
        };
      } catch (err) {
        this.auditLog?.record({
          category: 'mcp-call',
          tool: toolName,
          level: authScope,
          ok: false,
          latencyMs: Date.now() - started,
          detail: err?.message || '工具执行失败'
        });
        return {
          jsonrpc: '2.0',
          id,
          error: { code: -32000, message: err?.message || '工具执行失败' }
        };
      }
    }

    return {
      jsonrpc: '2.0',
      id,
      error: { code: -32601, message: `不支持的方法：${method}` }
    };
  }

  start(port = 17890) {
    if (this.running) return Promise.resolve({ ok: true, status: this.getStatus() });
    this.port = Number(port) || 17890;

    return new Promise((resolve) => {
      const server = http.createServer((req, res) => {
        res.setHeader('Content-Type', 'application/json; charset=utf-8');

        const authScope = this.resolveAuthScope(req.headers.authorization);
        if (!authScope) {
          res.statusCode = 401;
          res.end(JSON.stringify({ error: '未授权：缺少、已吊销或错误的 Bearer 令牌' }));
          return;
        }

        if (req.method === 'GET' && req.url === '/health') {
          res.end(JSON.stringify({ ok: true, service: 'qianjige-studio-mcp', version: this.appVersion, scope: authScope }));
          return;
        }

        if (req.method === 'POST' && (req.url === '/mcp' || req.url === '/')) {
          const chunks = [];
          let totalBytes = 0;
          req.on('data', (c) => {
            totalBytes += c.length;
            if (totalBytes <= 2 * 1024 * 1024) chunks.push(c);
          });
          req.on('end', async () => {
            try {
              const body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
              const reply = await this.handleJsonRpc(body, authScope);
              res.end(JSON.stringify(reply));
            } catch (err) {
              res.statusCode = 400;
              res.end(JSON.stringify({ error: err?.message || '无效 JSON 请求' }));
            }
          });
          return;
        }

        res.statusCode = 404;
        res.end(JSON.stringify({ error: '接口路径不存在，请使用 POST /mcp' }));
      });

      server.on('error', (err) => {
        this.running = false;
        this.server = null;
        resolve({ ok: false, error: err?.message || '端口被占用', status: this.getStatus() });
      });

      server.listen(this.port, '127.0.0.1', () => {
        this.server = server;
        this.running = true;
        resolve({ ok: true, status: this.getStatus() });
      });
    });
  }

  stop() {
    if (this.server) {
      try {
        this.server.close();
      } catch {}
      this.server = null;
    }
    this.running = false;
    return this.getStatus();
  }
}

module.exports = { LocalMcpServer };
