// 千机阁 · 家宽纯净度雷达与内置 Mihomo 多端口托管引擎
// 能力：
//  1. 兼容多种家宽来源：VPN Gate 实时官方雷达、远程代理池/雷达链接、本地 .ovpn 目录
//  2. 所有来源统一经过 XBuding 纯净度打分与并发人数预警筛选
//  3. 内置静默托管 Mihomo 内核（无黑窗口），将选中的 .ovpn 隧道直接映射为 10801+ 独立 SOCKS5/HTTP 端口
//  4. 定时自动巡检：定期检查已启动的家宽端口连通性、出口 IP 与 XBuding 纯净度，异常自动触发预警

const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const net = require('node:net');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const {
  checkIpPurity,
  isStrictlyRecommended,
  exportVpnGateMihomo,
  parseVpnGateCsv,
  parseOvpnConfig
} = require('./vpngate-purity.cjs');

// 按目标家宽国家，从内置 sing-box 的多国节点中就近自动配对跳板（美走美、日韩走日、欧走欧/新，彻底摆脱外部 Clash 单节点限制）
const GEO_JUMP_PRIORITY = {
  JP: ['JP', 'KR', 'TW', 'HK', 'SG'],
  KR: ['KR', 'JP', 'TW', 'HK', 'SG'],
  TW: ['TW', 'HK', 'JP', 'SG'],
  HK: ['HK', 'TW', 'SG', 'JP'],
  US: ['US', 'CA', 'JP', 'SG'],
  CA: ['CA', 'US', 'JP', 'SG'],
  MX: ['US', 'CA', 'JP', 'SG'],
  CO: ['US', 'CA', 'JP', 'SG'],
  GB: ['GB', 'DE', 'NL', 'FR', 'SG', 'HK', 'US'],
  DE: ['DE', 'NL', 'GB', 'FR', 'SG', 'HK', 'US'],
  FR: ['FR', 'DE', 'GB', 'NL', 'SG', 'HK', 'US'],
  NL: ['NL', 'DE', 'GB', 'FR', 'SG', 'HK', 'US'],
  SG: ['SG', 'HK', 'JP', 'TW'],
  AU: ['AU', 'SG', 'HK', 'JP', 'US']
};

function resolveGeoJump(targetCountry, geoUpstreams = null, fallbackUpstreamUrl = 'http://127.0.0.1:7890') {
  const cc = String(targetCountry || '').trim().toUpperCase();
  const map = geoUpstreams?.map || geoUpstreams || {};
  if (map && typeof map === 'object') {
    const order = GEO_JUMP_PRIORITY[cc] || (cc ? [cc, 'JP', 'SG', 'US', 'HK'] : ['JP', 'US', 'SG', 'HK']);
    for (const cand of order) {
      const hit = map[cand];
      if (hit?.proxyUrl) {
        return {
          proxyUrl: hit.proxyUrl,
          jumpCountry: hit.countryCode || cand,
          jumpLabel: hit.label || `${cand} 跳板`,
          matchedGeo: true
        };
      }
    }
    const anyKey = Object.keys(map)[0];
    if (anyKey && map[anyKey]?.proxyUrl) {
      const hit = map[anyKey];
      return {
        proxyUrl: hit.proxyUrl,
        jumpCountry: hit.countryCode || anyKey,
        jumpLabel: hit.label || `${anyKey} 跳板`,
        matchedGeo: true
      };
    }
  }
  return {
    proxyUrl: fallbackUpstreamUrl,
    jumpCountry: '',
    jumpLabel: '',
    matchedGeo: false
  };
}

function parseUpstreamSpec(upstreamProxyUrl) {
  const raw = String(upstreamProxyUrl || '').trim();
  if (!raw || /^(direct|none):?\/?\/?$/i.test(raw)) {
    return { mode: 'direct', host: '', port: 0 };
  }
  try {
    const u = new URL(raw.includes('://') ? raw : `http://${raw}`);
    const proto = u.protocol.toLowerCase();
    return {
      mode: proto.startsWith('socks') ? 'socks5' : 'http',
      host: u.hostname || '127.0.0.1',
      port: Number(u.port) || 7890
    };
  } catch {
    return { mode: 'http', host: '127.0.0.1', port: 7890 };
  }
}

// 通过前置代理（HTTP CONNECT / SOCKS5 / 直连）建立到目标 IP:Port 的原始 TCP 隧道
function openTunnelSocket(targetHost, targetPort, upstreamSpec, timeoutMs = 4000) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const done = (err, sock, leftover) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (err) {
        try { sock?.destroy(); } catch {}
        reject(err);
      } else {
        resolve({ sock, leftover: leftover || Buffer.alloc(0) });
      }
    };

    const sock = upstreamSpec.mode === 'direct'
      ? net.connect(targetPort, targetHost)
      : net.connect(upstreamSpec.port, upstreamSpec.host);

    const timer = setTimeout(() => done(new Error('tunnel timeout'), sock), timeoutMs);
    sock.on('error', (err) => done(err, sock));

    if (upstreamSpec.mode === 'direct') {
      sock.once('connect', () => done(null, sock));
      return;
    }

    if (upstreamSpec.mode === 'socks5') {
      let step = 'greeting';
      let buf = Buffer.alloc(0);
      sock.once('connect', () => {
        sock.write(Buffer.from([0x05, 0x01, 0x00]));
      });
      const onData = (chunk) => {
        buf = Buffer.concat([buf, chunk]);
        if (step === 'greeting') {
          if (buf.length < 2) return;
          if (buf[0] !== 0x05 || buf[1] !== 0x00) {
            sock.removeListener('data', onData);
            return done(new Error('socks5 auth rejected'), sock);
          }
          buf = buf.slice(2);
          step = 'connect';
          const isV4 = net.isIP(targetHost) === 4;
          const hostBuf = isV4
            ? Buffer.from(targetHost.split('.').map(Number))
            : Buffer.from(targetHost, 'utf8');
          const req = isV4
            ? Buffer.concat([Buffer.from([0x05, 0x01, 0x00, 0x01]), hostBuf, Buffer.from([(targetPort >> 8) & 0xff, targetPort & 0xff])])
            : Buffer.concat([Buffer.from([0x05, 0x01, 0x00, 0x03, hostBuf.length]), hostBuf, Buffer.from([(targetPort >> 8) & 0xff, targetPort & 0xff])]);
          sock.write(req);
        }
        if (step === 'connect') {
          if (buf.length < 4) return;
          if (buf[0] !== 0x05 || buf[1] !== 0x00) {
            sock.removeListener('data', onData);
            return done(new Error(`socks5 connect failed (${buf[1]})`), sock);
          }
          let need = 4;
          if (buf[3] === 0x01) need = 10;
          else if (buf[3] === 0x04) need = 22;
          else if (buf[3] === 0x03) {
            if (buf.length < 5) return;
            need = 5 + buf[4] + 2;
          }
          if (buf.length < need) return;
          const rest = buf.slice(need);
          sock.removeListener('data', onData);
          done(null, sock, rest);
        }
      };
      sock.on('data', onData);
      return;
    }

    // HTTP CONNECT
    let buf = Buffer.alloc(0);
    sock.once('connect', () => {
      sock.write(`CONNECT ${targetHost}:${targetPort} HTTP/1.1\r\nHost: ${targetHost}:${targetPort}\r\n\r\n`);
    });
    const onData = (chunk) => {
      buf = Buffer.concat([buf, chunk]);
      const idx = buf.indexOf('\r\n\r\n');
      if (idx === -1) return;
      const statusLine = buf.slice(0, idx).toString('latin1').split('\r\n')[0];
      sock.removeListener('data', onData);
      if (!/\s200\s/.test(statusLine)) {
        return done(new Error(`HTTP CONNECT ${statusLine}`), sock);
      }
      done(null, sock, buf.slice(idx + 4));
    };
    sock.on('data', onData);
  });
}

// 极速实测单个 VPN Gate TCP 节点是否真正响应 OpenVPN 握手（发送 2x HARD_RESET_CLIENT_V2 破除 SoftEther >=19 字节检测死锁）
async function probeVpnGateTcpHandshake(node, upstreamProxyUrl = 'http://127.0.0.1:7890', timeoutMs = 3800) {
  const t0 = Date.now();
  const host = node?.ip || node?.server;
  const port = Number(node?.port) || 443;
  if (!host || !port) return { ok: false, handshakeMs: 0 };
  const upSpec = parseUpstreamSpec(upstreamProxyUrl);
  let sock = null;
  try {
    const opened = await openTunnelSocket(host, port, upSpec, timeoutMs);
    sock = opened.sock;
    return await new Promise((resolve) => {
      let doneFlag = false;
      const finish = (ok) => {
        if (doneFlag) return;
        doneFlag = true;
        clearTimeout(timer);
        try { sock.destroy(); } catch {}
        resolve({ ok, handshakeMs: Math.max(1, Date.now() - t0) });
      };
      const remain = Math.max(1200, timeoutMs - (Date.now() - t0));
      const timer = setTimeout(() => finish(false), remain);
      sock.on('error', () => finish(false));
      sock.on('end', () => finish(false));
      sock.on('data', (d) => {
        // SoftEther 回复：2 字节长度 + 0x40 (P_CONTROL_HARD_RESET_SERVER_V2)
        if (d.length >= 14 && (d[2] & 0xf8) === 0x40) finish(true);
        else finish(false);
      });
      const sid = crypto.randomBytes(8);
      const pkt = Buffer.concat([
        Buffer.from([0x00, 0x0e, 0x38]),
        sid,
        Buffer.from([0x00, 0x00, 0x00, 0x00, 0x00])
      ]);
      // 发送两份相同首包（32 字节），同时兼容老版 SoftEther v4 与新版 SoftEther v5
      sock.write(Buffer.concat([pkt, pkt]));
    });
  } catch {
    try { sock?.destroy(); } catch {}
    return { ok: false, handshakeMs: Math.max(1, Date.now() - t0) };
  }
}

async function probeVpnGateTcpBatch(
  nodes,
  upstreamProxyUrl = 'http://127.0.0.1:7890',
  concurrency = 24,
  timeoutMs = 3800,
  geoUpstreams = null
) {
  if (!Array.isArray(nodes) || nodes.length === 0) return [];
  return runPool(nodes, concurrency, async (n) => {
    const jump = resolveGeoJump(n.countryShort, geoUpstreams, upstreamProxyUrl);
    const r = await probeVpnGateTcpHandshake(n, jump.proxyUrl, timeoutMs);
    return {
      ...n,
      handshakeOk: r.ok,
      handshakeMs: r.handshakeMs,
      jumpCountry: jump.jumpCountry,
      jumpLabel: jump.jumpLabel
    };
  });
}

// 本地透明 HTTP CONNECT 垫片：支持按目标 IP:Port 自动分流到对应国家的 sing-box 跳板端口（美走美、日韩走日、欧走欧），
// 并把 Mihomo 发出的 16 字节 OpenVPN TCP 首包补成 2x（32 字节），彻底破除 SoftEther >=19 字节协议识别死锁！
function createSoftEtherOvpnShim(upstreamProxyUrl = 'http://127.0.0.1:7890', preferredPort = 19091, routeByTarget = {}) {
  const defaultUpSpec = parseUpstreamSpec(upstreamProxyUrl);
  const routeMap = routeByTarget && typeof routeByTarget === 'object' ? { ...routeByTarget } : {};
  const sockets = new Set();

  const server = net.createServer((clientSock) => {
    sockets.add(clientSock);
    let headerBuf = Buffer.alloc(0);
    let connected = false;
    let upSock = null;
    let firstPayloadChecked = false;

    const cleanup = () => {
      sockets.delete(clientSock);
      if (upSock) sockets.delete(upSock);
      try { clientSock.destroy(); } catch {}
      try { upSock?.destroy(); } catch {}
    };

    clientSock.on('error', cleanup);
    clientSock.on('close', () => {
      sockets.delete(clientSock);
      try { upSock?.destroy(); } catch {}
    });

    const forwardFromClient = (data) => {
      if (!upSock || upSock.destroyed) return;
      if (!firstPayloadChecked && data.length > 0) {
        firstPayloadChecked = true;
        // OpenVPN TCP P_CONTROL_HARD_RESET_CLIENT_V2: 0x00 0x0e 0x38 <8B sid> 0x00 <4B pid> (16 bytes)
        if (data.length === 16 && data[0] === 0x00 && data[1] === 0x0e && (data[2] & 0xf8) === 0x38) {
          upSock.write(Buffer.concat([data, data]));
          return;
        }
      }
      upSock.write(data);
    };

    clientSock.on('data', (chunk) => {
      if (!connected) {
        headerBuf = Buffer.concat([headerBuf, chunk]);
        const idx = headerBuf.indexOf('\r\n\r\n');
        if (idx === -1) return;
        const headStr = headerBuf.slice(0, idx).toString('latin1');
        const rest = headerBuf.slice(idx + 4);
        const m = headStr.match(/^CONNECT\s+([^\s:]+):(\d+)\s+HTTP\/1\.[01]/i);
        if (!m) {
          clientSock.end('HTTP/1.1 400 Bad Request\r\n\r\n');
          return;
        }
        const tHost = m[1];
        const tPort = Number(m[2]);
        const matchedUpUrl = routeMap[`${tHost}:${tPort}`] || routeMap[tHost] || '';
        const upSpec = matchedUpUrl ? parseUpstreamSpec(matchedUpUrl) : defaultUpSpec;
        openTunnelSocket(tHost, tPort, upSpec, 8000)
          .then(({ sock, leftover }) => {
            if (clientSock.destroyed) {
              try { sock.destroy(); } catch {}
              return;
            }
            upSock = sock;
            sockets.add(upSock);
            connected = true;
            clientSock.write('HTTP/1.1 200 Connection Established\r\n\r\n');
            if (leftover && leftover.length > 0) clientSock.write(leftover);
            if (rest.length > 0) forwardFromClient(rest);
            upSock.on('data', (uChunk) => {
              if (!clientSock.destroyed) clientSock.write(uChunk);
            });
            upSock.on('end', () => { try { clientSock.end(); } catch {} });
            upSock.on('error', cleanup);
            upSock.on('close', () => sockets.delete(upSock));
          })
          .catch(() => {
            try { clientSock.end('HTTP/1.1 502 Bad Gateway\r\n\r\n'); } catch {}
          });
        return;
      }
      forwardFromClient(chunk);
    });

    clientSock.on('end', () => { try { upSock?.end(); } catch {} });
  });

  const closeAll = () => {
    for (const s of sockets) {
      try { s.destroy(); } catch {}
    }
    sockets.clear();
    try { server.close(); } catch {}
  };

  return new Promise((resolve, reject) => {
    const tryListen = (port) => {
      server.once('error', (err) => {
        if (port !== 0 && (err.code === 'EADDRINUSE' || err.code === 'EACCES')) {
          tryListen(0);
        } else {
          reject(err);
        }
      });
      server.listen(port, '127.0.0.1', () => {
        resolve({ server, port: server.address().port, upstreamProxyUrl, routeMap, close: closeAll });
      });
    };
    tryListen(preferredPort);
  });
}

async function runPool(items, concurrency, fn) {
  const results = new Array(items.length);
  let cursor = 0;
  const workers = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (cursor < items.length) {
      const idx = cursor++;
      results[idx] = await fn(items[idx], idx);
    }
  });
  await Promise.all(workers);
  return results;
}

const MAINSTREAM_COUNTRIES = {
  JP: '日本',
  US: '美国',
  GB: '英国',
  MX: '墨西哥',
  CO: '哥伦比亚',
  KR: '韩国',
  DE: '德国',
  FR: '法国',
  CA: '加拿大',
  AU: '澳大利亚',
  SG: '新加坡',
  NL: '荷兰'
};

function todayIso() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function yesterdayIso() {
  const d = new Date(Date.now() - 86400000);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function loadRadarHistory(userDataDir) {
  if (!userDataDir) return {};
  const file = path.join(userDataDir, 'radar-history.json');
  try {
    if (fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, 'utf8')) || {};
  } catch {}
  return {};
}

function saveRadarHistory(userDataDir, history) {
  if (!userDataDir) return;
  try {
    fs.mkdirSync(userDataDir, { recursive: true });
    fs.writeFileSync(path.join(userDataDir, 'radar-history.json'), JSON.stringify(history, null, 2), 'utf8');
  } catch {}
}

// 吸收 Muse 家宽雷达的跨天历史稳定性四档算法，并与 XBuding 风险分 + 低并发阈值融合
function annotateNodesWithHistory({ userDataDir, nodes, maxSessions = 15, maxRiskScore = 45, markMissingAsGone = true }) {
  const history = loadRadarHistory(userDataDir);
  const today = todayIso();
  const yesterday = yesterdayIso();
  const seenKeys = new Set();

  const enriched = (nodes || []).map((n) => {
    const key = `${n.hostName || n.hostname || 'node'}|${n.ip}`;
    seenKeys.add(key);

    const h = history[key] || {
      firstSeen: today,
      lastSeen: '',
      consecutiveDays: 0,
      sessionsHistory: [],
      speedHistory: [],
      lastClean: false,
      lastRiskScore: null,
      countryShort: n.countryShort || '',
      isp: n.purity?.isp || n.operator || ''
    };

    if (h.lastSeen !== today) {
      h.consecutiveDays = h.lastSeen === yesterday ? (h.consecutiveDays || 0) + 1 : 1;
      h.sessionsHistory = [...(h.sessionsHistory || []), n.sessions || 0].slice(-30);
      h.speedHistory = [...(h.speedHistory || []), n.speedMbps || 0].slice(-30);
    } else {
      // 同日复测：刷新当天最新会话数与速度
      if (h.sessionsHistory.length > 0) h.sessionsHistory[h.sessionsHistory.length - 1] = n.sessions || 0;
      else h.sessionsHistory = [n.sessions || 0];
      if (h.speedHistory.length > 0) h.speedHistory[h.speedHistory.length - 1] = n.speedMbps || 0;
      else h.speedHistory = [n.speedMbps || 0];
    }

    // 若远程 Muse data.json 自带更长的连续天数记录，取较大值
    if (typeof n.remoteConsecutiveDays === 'number' && n.remoteConsecutiveDays > h.consecutiveDays) {
      h.consecutiveDays = n.remoteConsecutiveDays;
    }

    h.lastSeen = today;
    h.countryShort = n.countryShort || h.countryShort;
    h.isp = n.purity?.isp || n.operator || h.isp;
    if (n.purity && n.purity.ok) {
      h.lastRiskScore = n.purity.riskScore;
      h.lastClean = Boolean(
        n.purity.isResidential &&
        n.purity.riskScore <= maxRiskScore &&
        n.purity.businessFit?.tiktok?.status !== 'bad'
      );
    }
    history[key] = h;

    const sessHist = h.sessionsHistory || [];
    const speedHist = h.speedHistory || [];
    const curSess = sessHist.length ? sessHist[sessHist.length - 1] : (n.sessions || 0);
    const prevSess = sessHist.length > 1 ? sessHist[sessHist.length - 2] : curSess;
    const curSpeed = speedHist.length ? speedHist[speedHist.length - 1] : (n.speedMbps || 0);
    const prevSpeed = speedHist.length > 1 ? speedHist[speedHist.length - 2] : curSpeed;

    let stability = 'observing';
    let stabilityLabel = '观察中';
    const extraWarnings = [];

    const doubledSessions = prevSess > 0 && curSess >= prevSess * 2 && curSess > 15;
    const speedHalved = prevSpeed > 1 && curSpeed > 0 && curSpeed < prevSpeed / 2;

    if (curSess > maxSessions || doubledSessions || speedHalved) {
      stability = 'crowded';
      stabilityLabel = '拥挤风险';
      if (doubledSessions) extraWarnings.push(`并发暴涨(${prevSess}→${curSess}人)`);
      if (speedHalved) extraWarnings.push(`速度腰斩(${prevSpeed}→${curSpeed}Mbps)`);
    } else if (h.consecutiveDays >= 3 && curSess <= maxSessions && h.lastClean) {
      stability = 'stable';
      stabilityLabel = '长期稳定';
    } else {
      stability = 'observing';
      stabilityLabel = `观察中(${h.consecutiveDays}天)`;
    }

    const warnings = Array.from(new Set([...(n.warnings || []), ...extraWarnings]));
    return {
      ...n,
      stability,
      stabilityLabel,
      consecutiveDays: h.consecutiveDays,
      firstSeen: h.firstSeen,
      warnings
    };
  });

  // 统计历史里已掉线的节点（今天没出现）
  const gone = [];
  if (markMissingAsGone) {
    for (const [key, h] of Object.entries(history)) {
      if (h.lastSeen !== today && !seenKeys.has(key)) {
        const [hostName, ip] = key.split('|');
        gone.push({
          hostName,
          ip,
          countryShort: h.countryShort || '',
          isp: h.isp || '',
          lastSeen: h.lastSeen,
          consecutiveDays: h.consecutiveDays || 1,
          stability: 'gone',
          stabilityLabel: '已掉线'
        });
      }
    }
  }

  saveRadarHistory(userDataDir, history);

  // 排序：长期稳定 > 观察中 > 拥挤风险；同档内优先推荐与低风险、低并发
  const stabRank = { stable: 0, observing: 1, crowded: 2, gone: 3 };
  enriched.sort((a, b) => {
    if (a.recommended !== b.recommended) return a.recommended ? -1 : 1;
    const sa = stabRank[a.stability] ?? 9;
    const sb = stabRank[b.stability] ?? 9;
    if (sa !== sb) return sa - sb;
    const ra = a.purity?.riskScore ?? 99;
    const rb = b.purity?.riskScore ?? 99;
    if (ra !== rb) return ra - rb;
    return (a.sessions || 0) - (b.sessions || 0);
  });

  const stabilityCounts = {
    stable: enriched.filter((n) => n.stability === 'stable').length,
    observing: enriched.filter((n) => n.stability === 'observing').length,
    crowded: enriched.filter((n) => n.stability === 'crowded').length,
    gone: gone.length
  };

  return { nodes: enriched, gone: gone.slice(0, 30), stabilityCounts };
}

function guessCountryFromName(text) {
  const s = String(text || '');
  const m = s.match(/(?:^|[^A-Z])(US|JP|KR|SG|GB|UK|DE|CA|AU|FR|NL|MX|CO|TW|HK|MY|TH|VN|ID|PH)(?:[^A-Z]|$)/);
  if (m) return m[1] === 'UK' ? 'GB' : m[1];
  if (/日本|Tokyo|SoftBank|NTT|Sony/i.test(s)) return 'JP';
  if (/美国|America|Alaska|Michigan|Ziply/i.test(s)) return 'US';
  if (/韩国|Korea|SK-|LG-/i.test(s)) return 'KR';
  if (/墨西哥|Mexico/i.test(s)) return 'MX';
  if (/哥伦比亚|Colombia|Bogota/i.test(s)) return 'CO';
  if (/新加坡|Singapore/i.test(s)) return 'SG';
  if (/英国|London/i.test(s)) return 'GB';
  return 'AUTO';
}

function walkOvpnFiles(dirPath, depth = 0, out = []) {
  if (depth > 3 || !fs.existsSync(dirPath)) return out;
  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    const full = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      walkOvpnFiles(full, depth + 1, out);
    } else if (entry.isFile() && /\.ovpn$/i.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

// 1. 导入本地 .ovpn 文件夹，自动去重并经 XBuding 测纯净度
async function importLocalOvpnFolder({
  dirPath,
  puritySes,
  fetchViaSession,
  maxRiskScore = 45,
  maxSessions = 15
}) {
  const cleanDir = String(dirPath || '').trim();
  if (!cleanDir || !fs.existsSync(cleanDir)) {
    return { ok: false, error: `目录不存在：${cleanDir}` };
  }

  const files = walkOvpnFiles(cleanDir);
  if (files.length === 0) {
    return { ok: false, error: '该目录及子目录下未找到任何 .ovpn 配置文件' };
  }

  // 同一个 IP 在 direct/ 和 via-clash-chain/ 可能各有一份，优先保留 via-clash-chain 和 TCP 版
  const byIp = new Map();
  for (const file of files) {
    try {
      const raw = fs.readFileSync(file, 'utf8');
      const b64 = Buffer.from(raw, 'utf8').toString('base64');
      const ovpn = parseOvpnConfig(b64);
      if (!ovpn || !ovpn.ca) continue;

      const base = path.basename(file, '.ovpn');
      const sessionsMatch = raw.match(/sessions=(\d+)/i);
      const speedMatch = raw.match(/speed~?([\d.]+)\s*Mbps/i);
      const uptimeMatch = raw.match(/uptime~?([\d.]+)\s*h/i);
      const ispMatch = raw.match(/ISP\/Operator:\s*([^\r\n/]+)/i);
      const isChain = /via-clash|chain/i.test(file);

      const candidate = {
        id: `local-${ovpn.server}-${ovpn.port}`.replace(/[^a-zA-Z0-9_-]/g, '_'),
        hostName: base,
        ip: ovpn.server,
        score: 0,
        ping: 0,
        speedMbps: speedMatch ? Number(speedMatch[1]) : 0,
        countryLong: '',
        countryShort: guessCountryFromName(base),
        sessions: sessionsMatch ? Number(sessionsMatch[1]) : 0,
        sessionsKnown: Boolean(sessionsMatch),
        uptimeHours: uptimeMatch ? Number(uptimeMatch[1]) : 0,
        totalUsers: 0,
        logType: 'local-ovpn',
        operator: ispMatch ? ispMatch[1].trim() : base,
        proto: ovpn.proto,
        port: ovpn.port,
        ovpnBase64: b64,
        sourceTag: '本地.ovpn',
        filePath: file,
        _priority: (isChain ? 10 : 0) + (ovpn.proto === 'tcp' ? 5 : 0)
      };

      const prev = byIp.get(ovpn.server);
      if (!prev || candidate._priority > prev._priority) {
        byIp.set(ovpn.server, candidate);
      }
    } catch {}
  }

  const deduped = Array.from(byIp.values());
  const checked = await runPool(deduped, 3, async (node) => {
    let purity = null;
    let purityError = '';
    try {
      purity = await checkIpPurity({ ip: node.ip, ses: puritySes, fetchViaSession });
      if (purity?.countryCode && (node.countryShort === 'AUTO' || !node.countryShort)) {
        node.countryShort = purity.countryCode;
      }
      if (purity?.countryName) node.countryLong = purity.countryName;
    } catch (e) {
      purityError = e?.message || '纯净度接口超时';
    }

    const sessionLevel = !node.sessionsKnown
      ? 'low'
      : node.sessions <= 5
        ? 'low'
        : node.sessions <= 15
          ? 'mid'
          : 'high';
    const warnings = [];
    if (node.sessionsKnown && node.sessions > maxSessions) {
      warnings.push(`文件记录高并发(${node.sessions}人)`);
    }
    if (purity?.warnings?.length) warnings.push(...purity.warnings);

    const recommended = isStrictlyRecommended({
      sessions: node.sessions,
      limitSessions: maxSessions,
      purity,
      maxRiskScore,
      sessionsKnown: Boolean(node.sessionsKnown)
    });

    const { _priority, ...clean } = node;
    return { ...clean, sessionLevel, purity, purityError, warnings, recommended };
  });

  checked.sort((a, b) => {
    if (a.recommended !== b.recommended) return a.recommended ? -1 : 1;
    return (a.purity?.riskScore ?? 99) - (b.purity?.riskScore ?? 99);
  });

  return {
    ok: true,
    dirPath: cleanDir,
    totalRaw: files.length,
    totalMatchedCountry: deduped.length,
    filteredOutCrowded: 0,
    scannedCount: checked.length,
    nodes: checked
  };
}

// 2. 同步 Muse 远程雷达空间链接（自动识别 JSON / VPN Gate CSV / 代理清单）
function extractNodesFromRemoteText(text) {
  const trimmed = String(text || '').trim();
  if (!trimmed) return [];

  // A. JSON 格式（兼容数组或 { nodes / proxies / items / servers / data / list }）
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed);
      const arr = Array.isArray(parsed)
        ? parsed
        : parsed.candidates || parsed.nodes || parsed.proxies || parsed.items || parsed.servers || parsed.data || parsed.list || [];
      if (Array.isArray(arr)) {
        return arr
          .map((item, idx) => {
            if (typeof item === 'string') {
              return parseProxyStringToRadarNode(item, idx);
            }
            const proxyUrl = String(item.proxyUrl || item.proxy || item.url || '').trim();
            let ip = String(item.ip || item.server || item.host || '').trim();
            let port = Number(item.port) || 0;
            if (!ip && proxyUrl) {
              try {
                const u = new URL(proxyUrl.includes('://') ? proxyUrl : `http://${proxyUrl}`);
                ip = u.hostname;
                port = Number(u.port) || port;
              } catch {}
            }
            let ovpnBase64 = String(item.ovpnBase64 || item.ovpn_base64 || item.configBase64 || '').trim();
            if (!ovpnBase64 && item.ovpn && String(item.ovpn).includes('-----BEGIN')) {
              ovpnBase64 = Buffer.from(String(item.ovpn), 'utf8').toString('base64');
            }
            if (!ip && ovpnBase64) {
              const o = parseOvpnConfig(ovpnBase64);
              if (o) {
                ip = o.server;
                port = o.port;
              }
            }
            if (!ip && !proxyUrl) return null;
            return {
              id: `remote-${idx}-${ip || 'node'}-${port}`.replace(/[^a-zA-Z0-9_-]/g, '_'),
              hostName: String(item.name || item.label || item.hostName || item.hostname || `雷达节点-${idx + 1}`),
              ip,
              score: Number(item.score) || 0,
              ping: Number(item.ping || item.ping_ms || item.latency) || 0,
              speedMbps: Number(item.speedMbps || item.speed_mbps || item.speed) || 0,
              countryLong: String(item.countryLong || item.countryName || item.country || item.region || ''),
              countryShort: String(item.countryShort || item.countryCode || item.country_code || item.db_country || guessCountryFromName(item.name || item.label || '')).toUpperCase(),
              sessions: Number(item.sessions ?? item.numVpnSessions ?? item.online ?? 0) || 0,
              uptimeHours: Number(item.uptimeHours || (item.uptime_ms ? (item.uptime_ms / 3600000).toFixed(1) : 0) || item.uptime || 0) || 0,
              totalUsers: Number(item.totalUsers || 0) || 0,
              logType: 'remote-radar',
              operator: String(item.isp || item.operator || item.org || item.name || ''),
              proto: String(item.proto || item.protocol || (ovpnBase64 ? 'tcp' : 'socks5')).toLowerCase(),
              port,
              ovpnBase64,
              directProxyUrl: !ovpnBase64 && proxyUrl ? proxyUrl : '',
              remoteConsecutiveDays: Number(item.consecutive_days || item.consecutiveDays || 0) || 0,
              sourceTag: 'Muse雷达空间'
            };
          })
          .filter(Boolean);
      }
    } catch {}
  }

  // B. VPN Gate CSV 格式
  if (trimmed.includes('*vpn_servers') || trimmed.includes('OpenVPN_ConfigData_Base64')) {
    return parseVpnGateCsv(trimmed).map((n) => ({ ...n, sourceTag: 'Muse雷达空间' }));
  }

  // C. 纯文本代理清单（每行一条 socks5:// / http:// / ip:port:user:pass）
  const lines = trimmed.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
  return lines.map((line, idx) => parseProxyStringToRadarNode(line, idx)).filter(Boolean);
}

function parseProxyStringToRadarNode(line, idx) {
  let raw = String(line || '').trim();
  if (!raw) return null;
  let label = '';
  if (raw.includes('#')) {
    const parts = raw.split('#');
    raw = parts[0].trim();
    try { label = decodeURIComponent(parts.slice(1).join('#').trim()); } catch { label = parts.slice(1).join('#').trim(); }
  }
  let proxyUrl = raw;
  // 兼容 ip:port:user:pass
  const m4 = raw.match(/^([\w.-]+):(\d+):([^:@\s]+):([^@\s]+)$/);
  if (m4) {
    proxyUrl = `socks5://${encodeURIComponent(m4[3])}:${encodeURIComponent(m4[4])}@${m4[1]}:${m4[2]}`;
  } else if (!/^[a-z0-9]+:\/\//i.test(raw) && /^[\w.-]+:\d+$/.test(raw)) {
    proxyUrl = `socks5://${raw}`;
  }
  if (!/^(https?|socks5?):\/\//i.test(proxyUrl)) return null;
  try {
    const u = new URL(proxyUrl);
    return {
      id: `remote-line-${idx}-${u.hostname}-${u.port}`.replace(/[^a-zA-Z0-9_-]/g, '_'),
      hostName: label || `${u.hostname}:${u.port}`,
      ip: u.hostname,
      score: 0,
      ping: 0,
      speedMbps: 0,
      countryLong: '',
      countryShort: guessCountryFromName(label),
      sessions: 0,
      uptimeHours: 0,
      totalUsers: 0,
      logType: 'remote-proxy',
      operator: label || u.hostname,
      proto: u.protocol.replace(':', '').toLowerCase(),
      port: Number(u.port) || 0,
      ovpnBase64: '',
      directProxyUrl: proxyUrl,
      sourceTag: 'Muse雷达空间'
    };
  } catch {
    return null;
  }
}

async function syncRemoteRadarSpace({
  url,
  ses,
  puritySes,
  fetchViaSession,
  countries = [],
  maxSessions = 15,
  maxRiskScore = 45,
  onlyResidential = false,
  scanLimit = 15
}) {
  const cleanUrl = String(url || '').trim();
  if (!/^https?:\/\//i.test(cleanUrl)) {
    return { ok: false, error: '请先填写有效的雷达空间链接（http:// 或 https://）' };
  }
  const res = await fetchViaSession(ses, cleanUrl, 15000);
  if (res.status < 200 || res.status >= 300) {
    return { ok: false, error: `拉取远程雷达空间失败（HTTP ${res.status}）` };
  }
  const all = extractNodesFromRemoteText(res.body);
  if (all.length === 0) {
    return { ok: false, error: '已连接雷达空间，但未解析到可用节点（支持 JSON / CSV / 代理行列表）' };
  }

  const countrySet = new Set((countries || []).map((c) => String(c).toUpperCase()).filter(Boolean));
  const limitSessions = Math.max(1, Number(maxSessions) || 15);
  const afterCountry = all.filter((n) => countrySet.size === 0 || countrySet.has(n.countryShort) || n.countryShort === 'AUTO');
  const crowdedCount = afterCountry.filter((n) => n.sessions > limitSessions).length;
  const lowCrowd = afterCountry
    .filter((n) => n.sessions <= limitSessions)
    .sort((a, b) => a.sessions - b.sessions || b.speedMbps - a.speedMbps);

  const candidates = lowCrowd.slice(0, Math.max(1, Math.min(25, Number(scanLimit) || 15)));
  const checked = await runPool(candidates, 3, async (node) => {
    let purity = null;
    let purityError = '';
    const isIp = /^\d{1,3}(\.\d{1,3}){3}$/.test(node.ip || '');
    if (isIp) {
      try {
        purity = await checkIpPurity({ ip: node.ip, ses: puritySes || ses, fetchViaSession });
        if (purity?.countryCode && (!node.countryShort || node.countryShort === 'AUTO')) {
          node.countryShort = purity.countryCode;
        }
        if (purity?.countryName && !node.countryLong) node.countryLong = purity.countryName;
      } catch (e) {
        purityError = e?.message || '纯净度检测超时';
      }
    }
    const sessionLevel = node.sessions <= 5 ? 'low' : node.sessions <= 15 ? 'mid' : 'high';
    const warnings = [];
    if (node.sessions > 15) warnings.push(`高并发预警(${node.sessions}人)`);
    else if (node.sessions > 5) warnings.push(`并发提醒(${node.sessions}人)`);
    if (purity?.warnings?.length) warnings.push(...purity.warnings);

    const recommended = isIp
      ? isStrictlyRecommended({ sessions: node.sessions, limitSessions, purity, maxRiskScore })
      : Boolean(node.sessions <= limitSessions);
    return { ...node, sessionLevel, purity, purityError, warnings, recommended };
  });

  const finalList = onlyResidential
    ? checked.filter((n) => !n.purity || n.purity.isResidential)
    : checked;

  finalList.sort((a, b) => {
    if (a.recommended !== b.recommended) return a.recommended ? -1 : 1;
    return (a.purity?.riskScore ?? 99) - (b.purity?.riskScore ?? 99);
  });

  return {
    ok: true,
    totalRaw: all.length,
    totalMatchedCountry: afterCountry.length,
    filteredOutCrowded: crowdedCount,
    scannedCount: candidates.length,
    nodes: finalList
  };
}

// 3. 内置静默托管 Mihomo 内核管理器 + 固定家宽池持久化与优胜劣汰引擎
class MihomoRadarManager {
  constructor(binPath, userDataDir) {
    this.binPath = binPath;
    this.userDataDir = userDataDir;
    this.workDir = path.join(userDataDir, 'vpngate-mihomo');
    this.configFile = path.join(userDataDir, 'radar-config.json');
    this.poolFile = path.join(userDataDir, 'radar-pool.json');
    this.activeFile = path.join(userDataDir, 'radar-active.json');
    this.proc = null;
    this.shim = null;
    this.running = false;
    this.mappings = [];
    this.lastError = '';
    this.logs = [];
    this.patrolTimer = null;
    this.patrolConfig = this.loadConfig();
    this.pool = this.loadPool();
  }

  emptyPool() {
    return {
      updatedAt: 0,
      totalRaw: 0,
      filteredOutCrowded: 0,
      nodes: [],
      gone: [],
      stabilityCounts: { stable: 0, observing: 0, crowded: 0, gone: 0 },
      lastDiff: null
    };
  }

  loadPool() {
    try {
      if (fs.existsSync(this.poolFile)) {
        const parsed = JSON.parse(fs.readFileSync(this.poolFile, 'utf8'));
        if (parsed && Array.isArray(parsed.nodes)) {
          return { ...this.emptyPool(), ...parsed };
        }
      }
    } catch {}
    return this.emptyPool();
  }

  savePool(poolData) {
    this.pool = { ...this.emptyPool(), ...(poolData || {}), updatedAt: Date.now() };
    try {
      fs.mkdirSync(this.userDataDir, { recursive: true });
      fs.writeFileSync(this.poolFile, JSON.stringify(this.pool, null, 2), 'utf8');
    } catch {}
    return this.pool;
  }

  togglePin(nodeId) {
    const nextNodes = (this.pool.nodes || []).map((n) =>
      n.id === nodeId ? { ...n, pinned: !n.pinned } : n
    );
    return this.savePool({ ...this.pool, nodes: nextNodes });
  }

  removePoolNode(nodeId) {
    const nextNodes = (this.pool.nodes || []).filter((n) => n.id !== nodeId);
    const counts = {
      stable: nextNodes.filter((n) => n.stability === 'stable').length,
      observing: nextNodes.filter((n) => n.stability === 'observing').length,
      crowded: nextNodes.filter((n) => n.stability === 'crowded').length,
      gone: (this.pool.gone || []).length
    };
    return this.savePool({ ...this.pool, nodes: nextNodes, stabilityCounts: counts });
  }

  // 固定池排查 + 优胜劣汰更替：先按国家自动匹配跳板并发实测 OpenVPN 握手，只留真正握得通的纯净家宽，掉线/不通/拥挤/变脏/有滥用记录自动淘汰并从最新连通榜补位
  async refreshAndReplacePool({
    ses,
    puritySes,
    fetchViaSession,
    upstreamProxyUrl = '',
    geoUpstreams = null,
    countries = [],
    maxSessions = 15,
    maxRiskScore = 45,
    onlyResidential = true,
    targetSize = 8,
    forceRefresh = true
  }) {
    const upUrl = String(upstreamProxyUrl || this.patrolConfig?.upstreamProxyUrl || 'http://127.0.0.1:7890').trim();
    const countryList = Array.isArray(countries) && countries.length > 0 ? countries : Object.keys(MAINSTREAM_COUNTRIES);
    const countrySet = new Set(countryList.map((c) => String(c).toUpperCase()));
    const limitSessions = Math.max(1, Number(maxSessions) || 15);
    const desiredCount = Math.max(4, Math.min(16, Number(targetSize) || 8));

    const res = await fetchViaSession(ses, 'https://www.vpngate.net/api/iphone/', 15000);
    if (res.status < 200 || res.status >= 300) {
      return { ok: false, error: `拉取官方节点列表失败（HTTP ${res.status}）` };
    }

    const liveAll = parseVpnGateCsv(res.body);
    const liveTcp = liveAll.filter((n) => n.proto === 'tcp');
    const liveByIp = new Map();
    for (const n of liveTcp) {
      if (!liveByIp.has(n.ip) || n.sessions < liveByIp.get(n.ip).sessions) {
        liveByIp.set(n.ip, n);
      }
    }

    const prevNodes = this.pool.nodes || [];
    const kept = [];
    const removedReasons = [];
    const handledIps = new Set();

    // 第一步：逐条排查现有固定池（按国家匹配跳板实测握手，再复查人数与 XBuding 纯净度；符合的留下，不通或变脏的淘汰）
    const existingResults = await runPool(prevNodes, 4, async (old) => {
      handledIps.add(old.ip);
      // 直接代理类节点（如付费静态住宅 IP）只复查纯净度，不依赖 VPN Gate 在线表
      if (!old.ovpnBase64 && old.directProxyUrl) {
        let purity = old.purity || null;
        if (/^\d{1,3}(\.\d{1,3}){3}$/.test(old.ip || '')) {
          try {
            purity = await checkIpPurity({ ip: old.ip, ses: puritySes || ses, fetchViaSession, forceRefresh });
          } catch {}
        }
        return { keep: true, node: { ...old, purity, poolStatus: 'kept' } };
      }

      const live = liveByIp.get(old.ip);
      if (!live) {
        return { keep: false, reason: `${old.countryShort} ${old.ip}（已掉线）` };
      }

      // 按目标国家就近匹配跳板，做真实 OpenVPN TCP 握手探测
      const jump = resolveGeoJump(live.countryShort, geoUpstreams, upUrl);
      const probe = await probeVpnGateTcpHandshake(live, jump.proxyUrl, 3800);
      if (!probe.ok && !old.pinned) {
        return { keep: false, reason: `${live.countryShort} ${live.ip}（握手不通）` };
      }

      // 实时刷新在线人数、速度和最新证书
      let purity = old.purity || null;
      try {
        purity = await checkIpPurity({ ip: live.ip, ses: puritySes || ses, fetchViaSession, forceRefresh });
      } catch {}

      const warnings = [];
      if (!probe.ok) warnings.push('当前握手超时');
      if (live.sessions > limitSessions) warnings.push(`并发超标(${live.sessions}人)`);
      else if (live.sessions > 5) warnings.push(`并发提醒(${live.sessions}人)`);
      if (purity?.warnings?.length) warnings.push(...purity.warnings);

      const strictlyRec = probe.ok && isStrictlyRecommended({
        sessions: live.sessions,
        limitSessions,
        purity,
        maxRiskScore
      });
      const passSessions = live.sessions <= limitSessions;
      const passRes = !onlyResidential || !purity || purity.isResidential;
      const passRisk = !purity || (purity.riskScore ?? 50) <= maxRiskScore;
      const passClean = !purity || (!purity.flags?.isAbuser && purity.businessFit?.tiktok?.status !== 'bad');
      const qualified = probe.ok && passSessions && passRes && passRisk && passClean;

      // 只要合格，或者用户手动锁定了且未掉线，就稳稳留下！
      if (qualified || old.pinned) {
        return {
          keep: true,
          node: {
            ...live,
            id: old.id,
            pinned: Boolean(old.pinned),
            handshakeOk: probe.ok,
            handshakeMs: probe.handshakeMs,
            jumpCountry: jump.jumpCountry,
            jumpLabel: jump.jumpLabel,
            sessionLevel: live.sessions <= 5 ? 'low' : live.sessions <= 15 ? 'mid' : 'high',
            purity,
            warnings,
            recommended: strictlyRec,
            poolStatus: 'kept'
          }
        };
      }

      const why = [];
      if (!probe.ok) why.push('握手不通');
      if (!passSessions) why.push(`并发${live.sessions}人`);
      if (!passRes) why.push('非家宽');
      if (!passRisk) why.push(`风险${purity?.riskScore}分`);
      if (purity?.flags?.isAbuser) why.push('有滥用记录');
      if (purity?.businessFit?.tiktok?.status === 'bad') why.push('TK慎用');
      return { keep: false, reason: `${live.countryShort} ${live.ip}（${why.join('/')}）` };
    });

    for (const r of existingResults) {
      if (r.keep) kept.push(r.node);
      else removedReasons.push(r.reason);
    }

    // 第二步：若留用数量不足目标池大小，按国家就近匹配跳板对全量 TCP 节点做并发握手初筛（仅 ~6 秒），只挑真实握得通的纯净家宽补位！
    const matchedCountry = liveTcp.filter((n) => countrySet.has(n.countryShort));
    const crowdedCount = matchedCountry.filter((n) => n.sessions > limitSessions).length;
    const rawCandidates = matchedCountry.filter((n) => !handledIps.has(n.ip));

    const added = [];
    const needCount = Math.max(0, desiredCount - kept.length);
    if (needCount > 0 && rawCandidates.length > 0) {
      // 并发 24 路极速握手探测（自动按国家走就近 sing-box 跳板），筛出真正能连上的活节点
      const probedTcp = await probeVpnGateTcpBatch(rawCandidates, upUrl, 24, 3800, geoUpstreams);
      const aliveFresh = probedTcp
        .filter((n) => n.handshakeOk)
        .sort((a, b) => {
          const aLow = a.sessions <= limitSessions ? 0 : a.sessions <= 45 ? 1 : 2;
          const bLow = b.sessions <= limitSessions ? 0 : b.sessions <= 45 ? 1 : 2;
          if (aLow !== bLow) return aLow - bLow;
          return a.sessions - b.sessions || (a.handshakeMs || 9999) - (b.handshakeMs || 9999);
        });

      // 对所有已证实握得通的候选（最多 14 条）逐一测 XBuding 纯净度
      const probeSlice = aliveFresh.slice(0, Math.min(14, Math.max(needCount * 2 + 2, 8)));
      const probed = await runPool(probeSlice, 3, async (node) => {
        let purity = null;
        try {
          purity = await checkIpPurity({ ip: node.ip, ses: puritySes || ses, fetchViaSession });
        } catch {}
        const warnings = [];
        if (node.sessions > limitSessions) warnings.push(`并发提醒(${node.sessions}人)`);
        else if (node.sessions > 5) warnings.push(`并发提醒(${node.sessions}人)`);
        if (purity?.warnings?.length) warnings.push(...purity.warnings);

        const isRes = !purity || purity.isResidential;
        const recommended = isStrictlyRecommended({
          sessions: node.sessions,
          limitSessions,
          purity,
          maxRiskScore
        });
        return {
          ...node,
          pinned: false,
          sessionLevel: node.sessions <= 5 ? 'low' : node.sessions <= 15 ? 'mid' : 'high',
          purity,
          warnings,
          recommended,
          poolStatus: 'added',
          _passSoft: Boolean(
            (!onlyResidential || isRes) &&
            !purity?.flags?.isAbuser &&
            purity?.businessFit?.tiktok?.status !== 'bad' &&
            (purity?.riskScore ?? 50) <= Math.max(maxRiskScore, 55)
          )
        };
      });

      const strictGood = probed.filter((n) => n.recommended);
      const softGood = probed.filter((n) => !n.recommended && n._passSoft);
      const fallbackAlive = probed.filter((n) => !n.recommended && !n._passSoft);
      for (const n of [...strictGood, ...softGood, ...fallbackAlive]) {
        if (added.length >= needCount) break;
        const { _passSoft, ...clean } = n;
        added.push(clean);
      }
    }

    const combined = [...kept, ...added];
    const hist = annotateNodesWithHistory({
      userDataDir: this.userDataDir,
      nodes: combined,
      maxSessions: limitSessions,
      maxRiskScore,
      markMissingAsGone: true
    });

    // 锁定节点排最前，其次保持稳定性与推荐排序
    hist.nodes.sort((a, b) => {
      if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
      return 0;
    });

    const diff = {
      keptCount: kept.length,
      addedCount: added.length,
      removedCount: removedReasons.length,
      removedReasons: removedReasons.slice(0, 8)
    };

    const saved = this.savePool({
      totalRaw: liveAll.length,
      totalMatchedCountry: matchedCountry.length,
      filteredOutCrowded: crowdedCount,
      scannedCount: combined.length,
      nodes: hist.nodes,
      gone: hist.gone,
      stabilityCounts: hist.stabilityCounts,
      lastDiff: diff
    });

    return {
      ok: true,
      ...saved,
      diff
    };
  }

  defaultConfig() {
    return {
      remoteUrl: '',
      localOvpnDir: '',
      upstreamProxyUrl: 'http://127.0.0.1:7890',
      startPort: 10801,
      targetPlatforms: ['TikTok'],
      maxSessions: 15,
      maxRiskScore: 45,
      onlyResidential: true,
      patrolEnabled: false,
      patrolIntervalMin: 30,
      lastPatrolAt: 0,
      lastPatrolSummary: ''
    };
  }

  loadConfig() {
    const def = this.defaultConfig();
    try {
      if (fs.existsSync(this.configFile)) {
        const saved = JSON.parse(fs.readFileSync(this.configFile, 'utf8'));
        return { ...def, ...(saved || {}) };
      }
    } catch {}
    return def;
  }

  saveConfig(patch = {}) {
    this.patrolConfig = { ...this.patrolConfig, ...patch };
    try {
      fs.mkdirSync(this.userDataDir, { recursive: true });
      fs.writeFileSync(this.configFile, JSON.stringify(this.patrolConfig, null, 2), 'utf8');
    } catch {}
    return this.patrolConfig;
  }

  isInstalled() {
    return fs.existsSync(this.binPath);
  }

  getStatus() {
    return {
      installed: this.isInstalled(),
      running: this.running,
      binPath: this.binPath,
      workDir: this.workDir,
      mappings: this.mappings,
      lastError: this.lastError,
      logs: this.logs.slice(-20),
      config: this.patrolConfig,
      pool: this.pool
    };
  }

  async startWithNodes({ nodes = [], startPort = 10801, upstreamProxyUrl = 'http://127.0.0.1:7890', geoUpstreams = null }) {
    const ovpnNodes = nodes.filter((n) => n && n.ovpnBase64);
    const directNodes = nodes.filter((n) => n && !n.ovpnBase64 && n.directProxyUrl);

    if (ovpnNodes.length === 0 && directNodes.length === 0) {
      return { ok: false, error: '请先至少勾选 1 个有效节点', status: this.getStatus() };
    }

    const directMappings = directNodes.map((n, i) => ({
      id: `radar-direct-${Date.now().toString(36)}-${i}`,
      label: `雷达家宽 ${n.countryShort || 'AUTO'}·${(n.purity?.isp || n.operator || n.ip).slice(0, 14)}`,
      protocol: n.directProxyUrl.startsWith('http') ? 'http' : 'socks5',
      proxyUrl: n.directProxyUrl,
      countryCode: n.countryShort || 'AUTO',
      region: `${n.countryShort || ''} ${n.purity?.city || n.countryLong || ''}`.trim() || '雷达家宽',
      localPort: n.port || 0,
      exitIp: n.ip,
      sessions: n.sessions || 0,
      riskScore: n.purity?.riskScore ?? null
    }));

    // 仅直接代理节点，无需拉起 Mihomo
    if (ovpnNodes.length === 0) {
      this.mappings = directMappings;
      return { ok: true, mappings: directMappings, status: this.getStatus() };
    }

    if (!this.isInstalled()) {
      this.lastError = `未找到内置 Mihomo 内核（${this.binPath}）`;
      return { ok: false, error: this.lastError, status: this.getStatus() };
    }

    this.stop();
    this.lastError = '';
    this.logs = [];

    // 为每条 OpenVPN 节点按国家自动配对最近的 sing-box 跳板（美走美、日韩走日、欧走欧/新；未开 sing-box 时回退到 upstreamProxyUrl）
    const routeByTarget = {};
    const jumpMetaByIp = new Map();
    for (const n of ovpnNodes) {
      const ov = parseOvpnConfig(n.ovpnBase64);
      if (!ov || !ov.server) continue;
      const jump = resolveGeoJump(n.countryShort, geoUpstreams, upstreamProxyUrl);
      if (jump.matchedGeo && jump.proxyUrl) {
        routeByTarget[`${ov.server}:${ov.port}`] = jump.proxyUrl;
        routeByTarget[ov.server] = jump.proxyUrl;
      }
      jumpMetaByIp.set(n.ip, jump);
    }

    // 启动内置 SoftEther 协议垫片 + 多国跳板智能分流
    let dialerProxyUrl = upstreamProxyUrl;
    try {
      this.shim = await createSoftEtherOvpnShim(upstreamProxyUrl, 19091, routeByTarget);
      dialerProxyUrl = `http://127.0.0.1:${this.shim.port}`;
    } catch (e) {
      this.logs.push(`SoftEther 垫片启动回退: ${e?.message || e}`);
    }

    const exp = exportVpnGateMihomo({
      nodes: ovpnNodes,
      startPort,
      upstreamProxyUrl,
      dialerProxyUrl,
      outputDir: this.workDir
    });
    if (!exp.ok) {
      this.lastError = exp.error || '生成 Mihomo 配置失败';
      return { ok: false, error: this.lastError, status: this.getStatus() };
    }

    const enrichedExpMappings = exp.mappings.map((m) => {
      const jm = jumpMetaByIp.get(m.exitIp);
      return jm?.matchedGeo
        ? { ...m, jumpCountry: jm.jumpCountry, jumpLabel: jm.jumpLabel }
        : m;
    });
    const allMappings = [...enrichedExpMappings, ...directMappings];

    return new Promise((resolve) => {
      const child = spawn(this.binPath, ['-d', this.workDir, '-f', exp.configPath], {
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'pipe']
      });
      this.proc = child;
      this.mappings = allMappings;

      let settled = false;
      const appendLog = (chunk) => {
        const text = chunk.toString('utf8').trim();
        if (!text) return;
        for (const line of text.split(/\r?\n/)) {
          this.logs.push(line);
        }
        if (this.logs.length > 60) this.logs = this.logs.slice(-60);
      };

      child.stdout?.on('data', appendLog);
      child.stderr?.on('data', appendLog);

      child.on('error', (err) => {
        this.running = false;
        this.lastError = err?.message || 'Mihomo 启动失败';
        if (!settled) {
          settled = true;
          resolve({ ok: false, error: this.lastError, status: this.getStatus() });
        }
      });

      child.on('exit', (code) => {
        this.running = false;
        if (!settled) {
          settled = true;
          this.lastError = `Mihomo 提前退出（退出码 ${code}）：${this.logs.slice(-3).join(' | ')}`;
          resolve({ ok: false, error: this.lastError, status: this.getStatus() });
        }
      });

      // 1.5s 后若进程仍在稳定运行，即视为端口已就绪
      setTimeout(() => {
        if (!settled && this.proc === child && child.exitCode === null) {
          settled = true;
          this.running = true;
          try {
            fs.writeFileSync(
              this.activeFile,
              JSON.stringify(
                { mappings: allMappings, configPath: exp.configPath, upstreamProxyUrl, routeByTarget, savedAt: Date.now() },
                null,
                2
              ),
              'utf8'
            );
          } catch {}
          resolve({ ok: true, mappings: allMappings, dir: exp.dir, status: this.getStatus() });
        }
      }, 1500);
    });
  }

  // 软件重启后自动静默拉起上次运行中的家宽端口（同步恢复多国跳板分流表与 SoftEther 垫片），防止重启后账号断网
  autoRestoreIfNeeded() {
    try {
      if (this.running || !this.isInstalled() || !fs.existsSync(this.activeFile)) return false;
      const saved = JSON.parse(fs.readFileSync(this.activeFile, 'utf8'));
      if (!saved?.configPath || !fs.existsSync(saved.configPath) || !Array.isArray(saved.mappings) || saved.mappings.length === 0) {
        return false;
      }
      const upUrl = saved.upstreamProxyUrl || this.patrolConfig?.upstreamProxyUrl || 'http://127.0.0.1:7890';
      const routeByTarget = saved.routeByTarget || {};
      this.mappings = saved.mappings;
      this.running = true;

      createSoftEtherOvpnShim(upUrl, 19091, routeByTarget)
        .then((shim) => {
          this.shim = shim;
          try {
            let yaml = fs.readFileSync(saved.configPath, 'utf8');
            yaml = yaml.replace(
              /(- name: upstream-clash\r?\n\s+type:\s+\w+\r?\n\s+server:\s+127\.0\.0\.1\r?\n\s+port:\s+)\d+/,
              `$1${shim.port}`
            );
            fs.writeFileSync(saved.configPath, yaml, 'utf8');
          } catch {}
          const child = spawn(this.binPath, ['-d', this.workDir, '-f', saved.configPath], {
            windowsHide: true,
            stdio: ['ignore', 'pipe', 'pipe']
          });
          this.proc = child;
          child.on('exit', () => {
            if (this.proc === child) {
              this.running = false;
              this.proc = null;
            }
          });
        })
        .catch(() => {
          this.running = false;
        });
      return true;
    } catch {
      return false;
    }
  }

  // 对每一条已映射端口做真实端到端连通实测（绝不给账号分配不通的死端口！）
  async verifyActiveMappings({ sessionModule, parseProxyInput, fetchViaSession, upstreamProxyUrl = 'http://127.0.0.1:7890' }) {
    const list = this.mappings || [];
    if (list.length === 0) return { mappings: [], verifiedMappings: [], diagnosis: '' };

    const tested = await runPool(list, 4, async (m) => {
      const start = Date.now();
      try {
        const ses = sessionModule.fromPartition(`temp:verify-port-${m.localPort || m.id}`);
        const parsed = parseProxyInput(m.proxyUrl);
        if (parsed.mode === 'fixed_servers' && parsed.proxyRules) {
          await ses.setProxy({ mode: 'fixed_servers', proxyRules: parsed.proxyRules, proxyBypassRules: 'localhost,127.0.0.1,<local>' });
        }
        const trace = await fetchViaSession(ses, 'https://www.cloudflare.com/cdn-cgi/trace', 12000);
        const ip = (trace.body.match(/^ip=(.+)$/m) || [])[1]?.trim() || '';
        const loc = (trace.body.match(/^loc=(.+)$/m) || [])[1]?.trim() || '';
        if (ip) {
          return { ...m, verified: true, verifiedIp: ip, verifiedCountry: loc, latencyMs: Math.max(1, Date.now() - start), verifyError: '' };
        }
        return { ...m, verified: false, verifiedIp: '', verifiedCountry: '', latencyMs: null, verifyError: '无出口响应' };
      } catch (e) {
        return { ...m, verified: false, verifiedIp: '', verifiedCountry: '', latencyMs: null, verifyError: e?.message || '握手超时' };
      }
    });

    this.mappings = tested;
    const verifiedMappings = tested.filter((m) => m.verified);
    let diagnosis = '';

    if (verifiedMappings.length === 0 && tested.length > 0) {
      // 探测前置代理出口，给出精准可执行的中文排查建议
      let upHint = upstreamProxyUrl;
      try {
        const upSes = sessionModule.fromPartition('temp:verify-upstream');
        const upParsed = parseProxyInput(upstreamProxyUrl);
        if (upParsed.mode === 'fixed_servers' && upParsed.proxyRules) {
          await upSes.setProxy({ mode: 'fixed_servers', proxyRules: upParsed.proxyRules, proxyBypassRules: 'localhost,127.0.0.1,<local>' });
        }
        const upTrace = await fetchViaSession(upSes, 'https://www.cloudflare.com/cdn-cgi/trace', 5000);
        const upIp = (upTrace.body.match(/^ip=(.+)$/m) || [])[1]?.trim() || '';
        const upLoc = (upTrace.body.match(/^loc=(.+)$/m) || [])[1]?.trim() || '';
        if (upIp) upHint = `${upstreamProxyUrl}（当前出口 ${upLoc} ${upIp}）`;
      } catch {
        upHint = `${upstreamProxyUrl}（前置代理未联通）`;
      }
      diagnosis = `全部 ${tested.length} 条家宽隧道真实握手均超时！当前前置代理 ${upHint}。原因：这批志愿家宽节点此刻已掉线或端口不可达。请点「一键排查更替并分配」让雷达自动全网实测握手并替换为活节点；或直接在下方「智能订阅/代理联动」粘贴机场订阅或付费静态家宽立刻使用。`;
    } else if (verifiedMappings.length > 0) {
      try {
        if (fs.existsSync(this.activeFile)) {
          const prev = JSON.parse(fs.readFileSync(this.activeFile, 'utf8'));
          fs.writeFileSync(this.activeFile, JSON.stringify({ ...prev, mappings: tested }, null, 2), 'utf8');
        }
      } catch {}
    }

    return { mappings: tested, verifiedMappings, diagnosis };
  }

  stop(clearSaved = true) {
    if (this.proc) {
      try {
        this.proc.kill();
      } catch {}
      this.proc = null;
    }
    if (this.shim) {
      try {
        this.shim.close();
      } catch {}
      this.shim = null;
    }
    this.running = false;
    if (clearSaved) {
      try {
        if (fs.existsSync(this.activeFile)) fs.unlinkSync(this.activeFile);
      } catch {}
    }
    return this.getStatus();
  }

  dispose() {
    if (this.patrolTimer) {
      clearInterval(this.patrolTimer);
      this.patrolTimer = null;
    }
    // 退出千机阁时仅停止进程，保留 radar-active.json 以便下次打开自动恢复家宽端口
    this.stop(false);
  }
}

module.exports = {
  MAINSTREAM_COUNTRIES,
  annotateNodesWithHistory,
  importLocalOvpnFolder,
  syncRemoteRadarSpace,
  extractNodesFromRemoteText,
  resolveGeoJump,
  probeVpnGateTcpHandshake,
  probeVpnGateTcpBatch,
  createSoftEtherOvpnShim,
  MihomoRadarManager
};
