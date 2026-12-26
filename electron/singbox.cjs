const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');

function safeDecode(str) {
  try {
    return decodeURIComponent(str || '');
  } catch {
    return str || '';
  }
}

// 把常见订阅节点 URI 转换为 sing-box 1.11+ 标准 outbound 对象
function uriToOutbound(uri, tag) {
  const line = (uri || '').trim();
  const lower = line.toLowerCase();

  try {
    if (lower.startsWith('vless://')) {
      const u = new URL(line);
      const q = u.searchParams;
      const security = (q.get('security') || '').toLowerCase();
      const network = (q.get('type') || 'tcp').toLowerCase();
      const outbound = {
        type: 'vless',
        tag,
        server: u.hostname,
        server_port: Number(u.port) || 443,
        uuid: safeDecode(u.username)
      };
      const flow = q.get('flow');
      if (flow) outbound.flow = flow;

      if (security === 'tls' || security === 'reality') {
        outbound.tls = {
          enabled: true,
          server_name: q.get('sni') || q.get('host') || u.hostname,
          insecure: q.get('allowInsecure') === '1'
        };
        const fp = q.get('fp');
        if (fp) outbound.tls.utls = { enabled: true, fingerprint: fp };
        if (security === 'reality') {
          outbound.tls.reality = {
            enabled: true,
            public_key: q.get('pbk') || '',
            short_id: q.get('sid') || ''
          };
        }
      }

      if (network === 'ws') {
        outbound.transport = {
          type: 'ws',
          path: q.get('path') || '/',
          headers: q.get('host') ? { Host: q.get('host') } : {}
        };
      } else if (network === 'grpc') {
        outbound.transport = {
          type: 'grpc',
          service_name: q.get('serviceName') || q.get('path') || ''
        };
      }
      return outbound;
    }

    if (lower.startsWith('vmess://')) {
      const b64 = line.slice(8).split('#')[0].trim();
      const raw = JSON.parse(Buffer.from(b64, 'base64').toString('utf8'));
      const outbound = {
        type: 'vmess',
        tag,
        server: raw.add,
        server_port: Number(raw.port) || 443,
        uuid: raw.id,
        security: raw.scy || 'auto',
        alter_id: Number(raw.aid) || 0
      };
      if (raw.tls === 'tls') {
        outbound.tls = {
          enabled: true,
          server_name: raw.sni || raw.host || raw.add,
          insecure: true
        };
      }
      if (raw.net === 'ws') {
        outbound.transport = {
          type: 'ws',
          path: raw.path || '/',
          headers: raw.host ? { Host: raw.host } : {}
        };
      } else if (raw.net === 'grpc') {
        outbound.transport = {
          type: 'grpc',
          service_name: raw.path || ''
        };
      }
      return outbound;
    }

    if (lower.startsWith('trojan://')) {
      const u = new URL(line);
      const q = u.searchParams;
      const outbound = {
        type: 'trojan',
        tag,
        server: u.hostname,
        server_port: Number(u.port) || 443,
        password: safeDecode(u.username),
        tls: {
          enabled: true,
          server_name: q.get('sni') || q.get('peer') || u.hostname,
          insecure: q.get('allowInsecure') === '1'
        }
      };
      if ((q.get('type') || '').toLowerCase() === 'ws') {
        outbound.transport = {
          type: 'ws',
          path: q.get('path') || '/',
          headers: q.get('host') ? { Host: q.get('host') } : {}
        };
      }
      return outbound;
    }

    if (lower.startsWith('ss://')) {
      let body = line.slice(5).split('#')[0];
      let method = '';
      let password = '';
      let host = '';
      let port = 443;

      if (body.includes('@')) {
        const [userinfo, hostpart] = body.split('@');
        const decoded = userinfo.includes(':')
          ? safeDecode(userinfo)
          : Buffer.from(userinfo, 'base64').toString('utf8');
        const colonIdx = decoded.indexOf(':');
        method = decoded.slice(0, colonIdx);
        password = decoded.slice(colonIdx + 1);
        const cleanHost = hostpart.split('?')[0];
        const lastColon = cleanHost.lastIndexOf(':');
        host = cleanHost.slice(0, lastColon).replace(/^\[|\]$/g, '');
        port = Number(cleanHost.slice(lastColon + 1)) || 443;
      } else {
        const decoded = Buffer.from(body, 'base64').toString('utf8');
        const atIdx = decoded.lastIndexOf('@');
        const userinfo = decoded.slice(0, atIdx);
        const hostpart = decoded.slice(atIdx + 1);
        const colonIdx = userinfo.indexOf(':');
        method = userinfo.slice(0, colonIdx);
        password = userinfo.slice(colonIdx + 1);
        const lastColon = hostpart.lastIndexOf(':');
        host = hostpart.slice(0, lastColon);
        port = Number(hostpart.slice(lastColon + 1)) || 443;
      }
      if (!method || !host) return null;
      return {
        type: 'shadowsocks',
        tag,
        server: host,
        server_port: port,
        method,
        password
      };
    }

    if (lower.startsWith('socks5://') || lower.startsWith('socks://')) {
      const u = new URL(line.replace(/^socks:\/\//i, 'socks5://'));
      const outbound = {
        type: 'socks',
        tag,
        server: u.hostname,
        server_port: Number(u.port) || 1080
      };
      if (u.username) {
        outbound.username = safeDecode(u.username);
        outbound.password = safeDecode(u.password);
      }
      return outbound;
    }

    if (lower.startsWith('http://') || lower.startsWith('https://')) {
      const u = new URL(line);
      const outbound = {
        type: 'http',
        tag,
        server: u.hostname,
        server_port: Number(u.port) || (lower.startsWith('https://') ? 443 : 80)
      };
      if (u.username) {
        outbound.username = safeDecode(u.username);
        outbound.password = safeDecode(u.password);
      }
      if (lower.startsWith('https://')) {
        outbound.tls = { enabled: true, server_name: u.hostname };
      }
      return outbound;
    }
  } catch {
    return null;
  }
  return null;
}

class SingBoxManager {
  constructor(binPath, userDataDir) {
    this.binPath = binPath;
    this.configPath = path.join(userDataDir, 'sing-box-runtime.json');
    this.proc = null;
    this.running = false;
    this.mappings = [];
    this.lastError = '';
    this.logs = [];
  }

  hasBinary() {
    return fs.existsSync(this.binPath);
  }

  getStatus() {
    return {
      installed: this.hasBinary(),
      running: this.running,
      binPath: this.binPath,
      mappings: this.mappings,
      lastError: this.lastError,
      logs: this.logs.slice(-25)
    };
  }

  stop() {
    if (this.proc) {
      try {
        this.proc.kill();
      } catch {}
      this.proc = null;
    }
    this.running = false;
    this.mappings = [];
    return this.getStatus();
  }

  // 把代理节点列表映射成独立本地端口（startPort 递增）并启动 sing-box 内核
  async startWithNodes(nodes, startPort = 45001) {
    if (!this.hasBinary()) {
      this.lastError = `未找到内置 sing-box 内核文件（${path.basename(this.binPath)}）`;
      return { ok: false, error: this.lastError, status: this.getStatus() };
    }

    // macOS/Linux 上确保内核二进制具备可执行权限
    if (process.platform !== 'win32') {
      try {
        fs.chmodSync(this.binPath, 0o755);
      } catch {}
    }

    this.stop();
    this.lastError = '';
    this.logs = [];

    const inbounds = [];
    const outbounds = [];
    const rules = [];
    const mappings = [];

    let portCursor = Math.max(1024, Math.min(60000, Number(startPort) || 45001));

    for (const node of nodes) {
      if (!node?.proxyUrl) continue;
      if (node.proxyUrl === 'direct://' || node.proxyUrl === 'system://') continue;
      // 跳过已经指向本机的端口避免回环
      if (/127\.0\.0\.1|localhost/i.test(node.proxyUrl)) continue;

      const outTag = `out-${mappings.length + 1}`;
      const outbound = uriToOutbound(node.proxyUrl, outTag);
      if (!outbound) continue;

      const listenPort = portCursor++;
      const inTag = `in-${listenPort}`;

      inbounds.push({
        type: 'mixed',
        tag: inTag,
        listen: '127.0.0.1',
        listen_port: listenPort
      });
      outbounds.push(outbound);
      rules.push({
        inbound: [inTag],
        outbound: outTag
      });
      mappings.push({
        nodeId: node.id,
        label: node.label,
        countryCode: node.countryCode || 'AUTO',
        region: node.region || node.label,
        localPort: listenPort,
        localProxyUrl: `http://127.0.0.1:${listenPort}`
      });

      // 单次最多映射 60 个独立端口，兼顾速度与系统资源
      if (mappings.length >= 60) break;
    }

    if (mappings.length === 0) {
      this.lastError = '没有可由 sing-box 托管的远程节点（请先粘贴订阅链接拉取或导入 VLESS/VMess/Trojan/SS/远程代理）';
      return { ok: false, error: this.lastError, status: this.getStatus() };
    }

    outbounds.push({ type: 'direct', tag: 'direct' });

    const config = {
      log: { level: 'warn', timestamp: true },
      inbounds,
      outbounds,
      route: {
        rules,
        final: 'direct'
      }
    };

    fs.writeFileSync(this.configPath, JSON.stringify(config, null, 2), 'utf8');

    return new Promise((resolve) => {
      const child = spawn(this.binPath, ['run', '-c', this.configPath], {
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'pipe']
      });
      this.proc = child;
      this.mappings = mappings;

      let settled = false;
      const appendLog = (chunk) => {
        const text = chunk.toString('utf8').trim();
        if (!text) return;
        text.split(/\r?\n/).forEach((l) => {
          this.logs.push(l);
          if (this.logs.length > 60) this.logs.shift();
        });
      };

      child.stdout.on('data', appendLog);
      child.stderr.on('data', (chunk) => {
        appendLog(chunk);
        const s = chunk.toString('utf8');
        if (/FATAL|ERROR/i.test(s)) {
          this.lastError = s.trim().slice(0, 260);
        }
      });

      child.on('exit', (code) => {
        this.running = false;
        this.proc = null;
        if (!settled) {
          settled = true;
          resolve({
            ok: false,
            error: this.lastError || `sing-box 启动后退出（状态码 ${code}）`,
            status: this.getStatus()
          });
        }
      });

      // 存活 900ms 视为稳定启动成功
      setTimeout(() => {
        if (!settled) {
          settled = true;
          this.running = true;
          resolve({ ok: true, mappings, status: this.getStatus() });
        }
      }, 900);
    });
  }
}

module.exports = { SingBoxManager, uriToOutbound };
