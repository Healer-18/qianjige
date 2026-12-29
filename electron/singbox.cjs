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

function inferCountryCodeFromMapping(m) {
  const text = `${m?.label || ''} ${m?.region || ''}`;
  // 过滤机场订阅里常见的流量/到期/官网提示假节点（例如 "剩余流量：120GB" 绝不能误判成英国 GB！）
  if (/剩余流量|距离下次重置|过期时间|套餐到期|官方网址|官网|最新域名|公告|续费|重置流量/i.test(text)) {
    return '';
  }
  // 优先按真实节点名称识别国家（纠正旧版 URL 编码/Base64 误判成 DE 的历史数据）
  if (/日本|东京|大阪|埼玉|\bJP\b|Japan|Tokyo|Osaka/i.test(text)) return 'JP';
  if (/美国|洛杉矶|硅谷|西雅图|圣何塞|纽约|\bUS\b|\bUSA\b|United States|America/i.test(text)) return 'US';
  if (/香港|\bHK\b|Hong\s?Kong/i.test(text)) return 'HK';
  if (/新加坡|狮城|\bSG\b|Singapore/i.test(text)) return 'SG';
  if (/台湾|台北|\bTW\b|Taiwan/i.test(text)) return 'TW';
  if (/韩国|首尔|\bKR\b|Korea/i.test(text)) return 'KR';
  if (/英国|伦敦|\bGB\b|\bUK\b|Britain|London/i.test(text)) return 'GB';
  if (/德国|法兰克福|\bDE\b|Germany|Frankfurt/i.test(text)) return 'DE';
  if (/法国|巴黎|\bFR\b|France|Paris/i.test(text)) return 'FR';
  if (/荷兰|阿姆斯特丹|\bNL\b|Netherlands/i.test(text)) return 'NL';
  if (/加拿大|多伦多|温哥华|\bCA\b|Canada/i.test(text)) return 'CA';
  if (/澳洲|澳大利亚|悉尼|\bAU\b|Australia/i.test(text)) return 'AU';
  if (/墨西哥|\bMX\b|Mexico/i.test(text)) return 'MX';
  if (/哥伦比亚|\bCO\b|Colombia/i.test(text)) return 'CO';
  if (/阿根廷|\bAR\b|Argentina/i.test(text)) return 'AR';
  if (/俄罗斯|\bRU\b|Russia/i.test(text)) return 'RU';
  if (/土耳其|\bTR\b|Turkey/i.test(text)) return 'TR';
  if (/印度|\bIN\b|India/i.test(text)) return 'IN';
  if (/乌克兰|\bUA\b|Ukraine/i.test(text)) return 'UA';

  // 若节点名称是具体中文/英文地名但不在以上列表，避免误信旧版误判的 DE/JP
  if (/^节点-\d+/.test(String(m?.label || '').trim())) return '';
  const rawCc = String(m?.countryCode || '').trim().toUpperCase();
  if (rawCc && rawCc !== 'AUTO' && rawCc !== 'UN' && /^[A-Z]{2}$/.test(rawCc)) {
    return rawCc === 'UK' ? 'GB' : rawCc;
  }
  return '';
}

function scoreJumpNodeLabel(label) {
  const s = String(label || '');
  let score = 0;
  if (/IEPL|IPLC|专线|GIA|CN2|BGP/i.test(s)) score += 20;
  if (/下载专用|x0\.0?1|0\.1x|倍率\s*0|剩余流量|过期|官网|通知|套餐|续费|测试/i.test(s)) score -= 35;
  return score;
}

class SingBoxManager {
  constructor(binPath, userDataDir) {
    this.binPath = binPath;
    this.configPath = path.join(userDataDir, 'sing-box-runtime.json');
    this.activeFile = path.join(userDataDir, 'sing-box-active.json');
    this.proc = null;
    this.running = false;
    this.mappings = [];
    this.lastError = '';
    this.logs = [];
  }

  hasBinary() {
    return fs.existsSync(this.binPath);
  }

  getGeoUpstreams() {
    const map = {};
    const bestScore = {};
    if (!this.running || !Array.isArray(this.mappings)) {
      return { map, countries: [] };
    }
    for (const m of this.mappings) {
      if (!m?.localProxyUrl || !m?.localPort) continue;
      const cc = inferCountryCodeFromMapping(m);
      if (!cc) continue;
      const sc = scoreJumpNodeLabel(m.label);
      if (!map[cc] || sc > bestScore[cc]) {
        bestScore[cc] = sc;
        map[cc] = {
          countryCode: cc,
          label: m.label || `${cc} 跳板`,
          localPort: m.localPort,
          proxyUrl: m.localProxyUrl
        };
      }
    }
    return { map, countries: Object.keys(map) };
  }

  getStatus() {
    const geo = this.getGeoUpstreams();
    return {
      installed: this.hasBinary(),
      running: this.running,
      binPath: this.binPath,
      mappings: this.mappings,
      geoUpstreams: geo.map,
      geoCountries: geo.countries,
      lastError: this.lastError,
      logs: this.logs.slice(-25)
    };
  }

  stop(clearSaved = true) {
    if (this.proc) {
      try {
        this.proc.kill();
      } catch {}
      this.proc = null;
    }
    this.running = false;
    this.mappings = [];
    if (clearSaved) {
      try {
        if (fs.existsSync(this.activeFile)) fs.unlinkSync(this.activeFile);
      } catch {}
    }
    return this.getStatus();
  }

  dispose() {
    this.stop(false);
  }

  autoRestoreIfNeeded() {
    try {
      if (this.running || !this.hasBinary() || !fs.existsSync(this.activeFile) || !fs.existsSync(this.configPath)) {
        return false;
      }
      const saved = JSON.parse(fs.readFileSync(this.activeFile, 'utf8'));
      if (!Array.isArray(saved?.mappings) || saved.mappings.length === 0) return false;
      if (process.platform !== 'win32') {
        try { fs.chmodSync(this.binPath, 0o755); } catch {}
      }
      const child = spawn(this.binPath, ['run', '-c', this.configPath], {
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'pipe']
      });
      this.proc = child;
      this.mappings = saved.mappings;
      this.running = true;
      child.on('exit', () => {
        if (this.proc === child) {
          this.running = false;
          this.proc = null;
        }
      });
      return true;
    } catch {
      return false;
    }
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
          try {
            fs.writeFileSync(
              this.activeFile,
              JSON.stringify({ mappings, configPath: this.configPath, savedAt: Date.now() }, null, 2),
              'utf8'
            );
          } catch {}
          resolve({ ok: true, mappings, status: this.getStatus() });
        }
      }, 900);
    });
  }
}

module.exports = { SingBoxManager, uriToOutbound };
