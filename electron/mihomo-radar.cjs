// 千机阁 · 家宽纯净度雷达与内置 Mihomo 多端口托管引擎
// 能力：
//  1. 兼容多种家宽来源：VPN Gate 实时官方雷达、远程代理池/雷达链接、本地 .ovpn 目录
//  2. 所有来源统一经过 XBuding 纯净度打分与并发人数预警筛选
//  3. 内置静默托管 Mihomo 内核（无黑窗口），将选中的 .ovpn 隧道直接映射为 10801+ 独立 SOCKS5/HTTP 端口
//  4. 定时自动巡检：定期检查已启动的家宽端口连通性、出口 IP 与 XBuding 纯净度，异常自动触发预警

const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { spawn } = require('node:child_process');
const {
  checkIpPurity,
  exportVpnGateMihomo,
  parseVpnGateCsv,
  parseOvpnConfig
} = require('./vpngate-purity.cjs');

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

    const recommended = Boolean(
      (!node.sessionsKnown || node.sessions <= maxSessions) &&
      purity &&
      purity.isResidential &&
      purity.riskScore <= maxRiskScore &&
      purity.businessFit?.tiktok?.status !== 'bad'
    );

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

    const recommended = Boolean(
      node.sessions <= limitSessions &&
      (!isIp || (purity && purity.isResidential && purity.riskScore <= maxRiskScore && purity.businessFit?.tiktok?.status !== 'bad'))
    );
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

  // 固定池排查 + 优胜劣汰更替：符合条件的原样留下（不断积累天数），掉线/拥挤/变脏的自动淘汰并从最新榜单补新家宽
  async refreshAndReplacePool({
    ses,
    puritySes,
    fetchViaSession,
    countries = [],
    maxSessions = 15,
    maxRiskScore = 45,
    onlyResidential = true,
    targetSize = 8,
    forceRefresh = true
  }) {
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

    // 第一步：逐条排查现有固定池（符合的留下，不符合的淘汰）
    const existingResults = await runPool(prevNodes, 3, async (old) => {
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

      // 实时刷新在线人数、速度和最新证书
      let purity = old.purity || null;
      try {
        purity = await checkIpPurity({ ip: live.ip, ses: puritySes || ses, fetchViaSession, forceRefresh });
      } catch {}

      const warnings = [];
      if (live.sessions > limitSessions) warnings.push(`并发超标(${live.sessions}人)`);
      else if (live.sessions > 5) warnings.push(`并发提醒(${live.sessions}人)`);
      if (purity?.warnings?.length) warnings.push(...purity.warnings);

      const passSessions = live.sessions <= limitSessions;
      const passRes = !onlyResidential || !purity || purity.isResidential;
      const passRisk = !purity || (purity.riskScore ?? 50) <= maxRiskScore;
      const passTk = !purity || purity.businessFit?.tiktok?.status !== 'bad';
      const qualified = passSessions && passRes && passRisk && passTk;

      // 只要合格，或者用户手动锁定了且未掉线，就稳稳留下！
      if (qualified || old.pinned) {
        return {
          keep: true,
          node: {
            ...live,
            id: old.id,
            pinned: Boolean(old.pinned),
            sessionLevel: live.sessions <= 5 ? 'low' : live.sessions <= 15 ? 'mid' : 'high',
            purity,
            warnings,
            recommended: qualified,
            poolStatus: 'kept'
          }
        };
      }

      const why = [];
      if (!passSessions) why.push(`并发${live.sessions}人`);
      if (!passRes) why.push('非家宽');
      if (!passRisk) why.push(`风险${purity?.riskScore}分`);
      if (!passTk) why.push('TK慎用');
      return { keep: false, reason: `${live.countryShort} ${live.ip}（${why.join('/')}）` };
    });

    for (const r of existingResults) {
      if (r.keep) kept.push(r.node);
      else removedReasons.push(r.reason);
    }

    // 第二步：若留用数量不足目标池大小，从最新低并发列表里自动挑选纯净家宽补位
    const matchedCountry = liveTcp.filter((n) => countrySet.has(n.countryShort));
    const crowdedCount = matchedCountry.filter((n) => n.sessions > limitSessions).length;
    const freshPool = matchedCountry
      .filter((n) => !handledIps.has(n.ip) && n.sessions <= limitSessions)
      .sort((a, b) => a.sessions - b.sessions || b.speedMbps - a.speedMbps || b.score - a.score);

    const added = [];
    const needCount = Math.max(0, desiredCount - kept.length);
    if (needCount > 0 && freshPool.length > 0) {
      // 最多抽查 14 条新候选，优先挑出完全合格的补位；若严格合格不够，再兜底补充低风险低并发节点
      const probeSlice = freshPool.slice(0, Math.min(14, Math.max(needCount * 2 + 2, 8)));
      const probed = await runPool(probeSlice, 3, async (node) => {
        let purity = null;
        try {
          purity = await checkIpPurity({ ip: node.ip, ses: puritySes || ses, fetchViaSession });
        } catch {}
        const warnings = [];
        if (node.sessions > 5) warnings.push(`并发提醒(${node.sessions}人)`);
        if (purity?.warnings?.length) warnings.push(...purity.warnings);

        const isRes = !purity || purity.isResidential;
        const passRisk = !purity || (purity.riskScore ?? 50) <= maxRiskScore;
        const passTk = !purity || purity.businessFit?.tiktok?.status !== 'bad';
        const recommended = Boolean(node.sessions <= limitSessions && isRes && passRisk && passTk);
        return {
          ...node,
          pinned: false,
          sessionLevel: node.sessions <= 5 ? 'low' : node.sessions <= 15 ? 'mid' : 'high',
          purity,
          warnings,
          recommended,
          poolStatus: 'added',
          _passSoft: Boolean(node.sessions <= limitSessions && (!onlyResidential || isRes) && (purity?.riskScore ?? 50) <= Math.max(maxRiskScore, 50))
        };
      });

      const strictGood = probed.filter((n) => n.recommended);
      const softGood = probed.filter((n) => !n.recommended && n._passSoft);
      for (const n of [...strictGood, ...softGood]) {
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

  async startWithNodes({ nodes = [], startPort = 10801, upstreamProxyUrl = 'http://127.0.0.1:7890' }) {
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

    const exp = exportVpnGateMihomo({
      nodes: ovpnNodes,
      startPort,
      upstreamProxyUrl,
      outputDir: this.workDir
    });
    if (!exp.ok) {
      this.lastError = exp.error || '生成 Mihomo 配置失败';
      return { ok: false, error: this.lastError, status: this.getStatus() };
    }

    const allMappings = [...exp.mappings, ...directMappings];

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
            fs.writeFileSync(this.activeFile, JSON.stringify({ mappings: allMappings, configPath: exp.configPath, savedAt: Date.now() }, null, 2), 'utf8');
          } catch {}
          resolve({ ok: true, mappings: allMappings, dir: exp.dir, status: this.getStatus() });
        }
      }, 1500);
    });
  }

  // 软件重启后自动静默拉起上次运行中的家宽端口，防止重启后 TikTok 等账号被重置回系统代理
  autoRestoreIfNeeded() {
    try {
      if (this.running || !this.isInstalled() || !fs.existsSync(this.activeFile)) return false;
      const saved = JSON.parse(fs.readFileSync(this.activeFile, 'utf8'));
      if (!saved?.configPath || !fs.existsSync(saved.configPath) || !Array.isArray(saved.mappings) || saved.mappings.length === 0) {
        return false;
      }
      const child = spawn(this.binPath, ['-d', this.workDir, '-f', saved.configPath], {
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
        const trace = await fetchViaSession(ses, 'https://www.cloudflare.com/cdn-cgi/trace', 8000);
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
      diagnosis = `全部 ${tested.length} 条家宽隧道真实握手均超时！原因：当前前置代理 ${upHint} 拦截了 OpenVPN 握手。请：① 在 Clash 中切到「日本/新加坡节点 + 全局模式」后点重试；② 或直接在下方「智能订阅/代理联动」粘贴机场订阅链接，用内置 sing-box 秒分独立端口（不走 OpenVPN，立刻可用）。`;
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
  MihomoRadarManager
};
