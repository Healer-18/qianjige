const http = require('http');
const crypto = require('crypto');
const path = require('path');
const fs = require('fs');

// 内置本地 MCP / HTTP 自动化控制服务（127.0.0.1 仅本机可访问 + Bearer 令牌鉴权）
class LocalMcpServer {
  constructor(userDataDir, handlers) {
    this.tokenFile = path.join(userDataDir, 'mcp-token.txt');
    this.handlers = handlers;
    this.port = 17890;
    this.server = null;
    this.running = false;
    this.token = this.loadOrCreateToken();
  }

  loadOrCreateToken() {
    try {
      if (fs.existsSync(this.tokenFile)) {
        const t = fs.readFileSync(this.tokenFile, 'utf8').trim();
        if (t.length >= 16) return t;
      }
    } catch {}
    const fresh = `aihub_${crypto.randomBytes(18).toString('hex')}`;
    try {
      fs.writeFileSync(this.tokenFile, fresh, 'utf8');
    } catch {}
    return fresh;
  }

  getStatus() {
    return {
      running: this.running,
      port: this.port,
      endpoint: `http://127.0.0.1:${this.port}/mcp`,
      token: this.token
    };
  }

  getToolsDefinition() {
    return [
      {
        name: 'list_accounts',
        description: '列出千机阁中所有独立隔离账号的状态、平台、出口 IP 与延迟',
        inputSchema: { type: 'object', properties: {} }
      },
      {
        name: 'wake_account',
        description: '在千机阁工作台中唤醒并聚焦指定隔离账号窗口',
        inputSchema: {
          type: 'object',
          properties: { accountId: { type: 'string', description: '账号 ID' } },
          required: ['accountId']
        }
      },
      {
        name: 'send_prompt',
        description: '向指定隔离账号窗口注入提示词指令（可选择是否自动触发回车发送）',
        inputSchema: {
          type: 'object',
          properties: {
            accountId: { type: 'string', description: '目标账号 ID' },
            prompt: { type: 'string', description: '要发送的提示词文本' },
            autoSubmit: { type: 'boolean', description: '是否自动回车发送' }
          },
          required: ['accountId', 'prompt']
        }
      },
      {
        name: 'get_singbox_status',
        description: '查询内置 sing-box 多端口代理内核的运行状态与端口映射表',
        inputSchema: { type: 'object', properties: {} }
      }
    ];
  }

  async handleJsonRpc(msg) {
    const id = msg.id ?? null;
    const method = msg.method;

    if (method === 'initialize') {
      return {
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion: '2024-11-05',
          serverInfo: { name: 'aihub-studio-mcp', version: '1.0.0' },
          capabilities: { tools: {} }
        }
      };
    }

    if (method === 'tools/list') {
      return {
        jsonrpc: '2.0',
        id,
        result: { tools: this.getToolsDefinition() }
      };
    }

    if (method === 'tools/call') {
      const toolName = msg.params?.name;
      const args = msg.params?.arguments || {};
      try {
        let output = null;
        if (toolName === 'list_accounts') output = await this.handlers.listAccounts();
        else if (toolName === 'wake_account') output = await this.handlers.wakeAccount(args.accountId);
        else if (toolName === 'send_prompt')
          output = await this.handlers.sendPrompt(args.accountId, args.prompt, Boolean(args.autoSubmit));
        else if (toolName === 'get_singbox_status') output = await this.handlers.getSingboxStatus();
        else throw new Error(`未知工具：${toolName}`);

        return {
          jsonrpc: '2.0',
          id,
          result: {
            content: [{ type: 'text', text: JSON.stringify(output, null, 2) }]
          }
        };
      } catch (err) {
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

        // 仅允许携带正确 Bearer 令牌的本机请求
        const auth = req.headers.authorization || '';
        if (auth !== `Bearer ${this.token}`) {
          res.statusCode = 401;
          res.end(JSON.stringify({ error: '未授权：缺少或错误的 Bearer 令牌' }));
          return;
        }

        if (req.method === 'GET' && req.url === '/health') {
          res.end(JSON.stringify({ ok: true, service: 'aihub-studio-mcp' }));
          return;
        }

        if (req.method === 'POST' && (req.url === '/mcp' || req.url === '/')) {
          const chunks = [];
          req.on('data', (c) => chunks.push(c));
          req.on('end', async () => {
            try {
              const body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
              const reply = await this.handleJsonRpc(body);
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
