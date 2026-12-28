// XBuding IP 纯净度检测 + VPN Gate 低并发家宽筛选 + Mihomo 多端口配置导出
// 原则：
//  1. 真实接入 https://ip.xbuding.com/api/ip 进行纯净度、家宽/机房、VPN/共享代理、TikTok 适用度检测
//  2. 拉取 VPN Gate 官方列表，按「同时在线人数」严格过滤与红/黄/绿预警，规避拥挤 IP
//  3. 仅作为低成本过渡/测试方案，对高风险或高并发节点一律明确标红预警

const fs = require('node:fs');
const path = require('node:path');

const PURITY_CACHE_TTL_MS = 10 * 60 * 1000;
const purityCache = new Map(); // ip -> { expiresAt, data }

function normalizePurityReport(raw) {
  const rep = raw?.report || raw;
  if (!rep || !rep.ip) return null;

  const riskScore = typeof rep.riskScore === 'number' ? rep.riskScore : 50;
  const purityScore = Math.max(0, Math.min(100, 100 - riskScore));
  const flags = rep.flags || {};
  const businessFit = Array.isArray(rep.businessFit) ? rep.businessFit : [];
  const riskFactors = Array.isArray(rep.riskFactors) ? rep.riskFactors : [];
  const tiktokFit = businessFit.find((b) => b.key === 'tiktok') || null;
  const aiFit = businessFit.find((b) => b.key === 'ai') || null;
  const streamingFit = businessFit.find((b) => b.key === 'streaming') || null;

  const ipType = String(rep.ipType || 'unknown').toLowerCase();
  const isResidential = ipType === 'residential' || ipType === 'mobile' || ipType === 'isp';
  const warnings = [];

  if (riskScore >= 60) warnings.push(`高风险(${riskScore}分)`);
  else if (riskScore >= 35) warnings.push(`中风险(${riskScore}分)`);

  if (flags.isDatacenter || ipType === 'datacenter') warnings.push('机房/数据中心IP');
  if (flags.isVpn) warnings.push(`被标VPN(${flags.proxycheckType || 'VPN'})`);
  if (flags.isProxy) warnings.push('被标代理');
  if (flags.isTor) warnings.push('Tor节点');
  if (flags.isAbuser) warnings.push('有滥用记录');
  if (rep.sharingProfile && /high_shared|shared/i.test(rep.sharingProfile)) {
    warnings.push('高共享出口');
  }
  if (tiktokFit && tiktokFit.status === 'bad') {
    warnings.push('TikTok不建议');
  }
  if ((rep.dnsbl?.listed || 0) > 0) {
    warnings.push(`命中${rep.dnsbl.listed}个黑名单`);
  }

  return {
    ok: true,
    source: 'ip.xbuding.com',
    ip: rep.ip,
    countryCode: rep.countryCode || '',
    countryName: rep.countryName || '',
    city: rep.city || rep.region || '',
    isp: rep.isp || rep.org || '',
    asn: rep.asn || '',
    ipType,
    isResidential,
    isNative: Boolean(rep.isNative),
    riskScore,
    purityScore,
    riskLevel: rep.riskLevel || (riskScore >= 60 ? 'high' : riskScore >= 35 ? 'medium' : 'low'),
    sharingProfile: rep.sharingProfile || '',
    dnsblListed: rep.dnsbl?.listed || 0,
    botPct: typeof rep.botRatio?.botPct === 'number' ? rep.botRatio.botPct : null,
    flags: {
      isDatacenter: Boolean(flags.isDatacenter),
      isVpn: Boolean(flags.isVpn),
      isProxy: Boolean(flags.isProxy),
      isTor: Boolean(flags.isTor),
      isAbuser: Boolean(flags.isAbuser),
      proxycheckRisk: flags.proxycheckRisk ?? null,
      proxycheckType: flags.proxycheckType || ''
    },
    businessFit: {
      tiktok: tiktokFit ? { status: tiktokFit.status, reason: tiktokFit.reasonZh || tiktokFit.reasonEn || '' } : null,
      ai: aiFit ? { status: aiFit.status, reason: aiFit.reasonZh || aiFit.reasonEn || '' } : null,
      streaming: streamingFit ? { status: streamingFit.status, reason: streamingFit.reasonZh || streamingFit.reasonEn || '' } : null
    },
    riskFactors: riskFactors.map((f) => ({
      code: f.code || '',
      label: f.labelZh || f.labelEn || '',
      impact: f.impact || 'neutral',
      delta: f.delta || 0
    })),
    warnings,
    detailUrl: `https://ip.xbuding.com/ip/${encodeURIComponent(rep.ip)}`
  };
}

// 严格“推荐”门槛：低并发 + 真家宽 + 低风险分 + 无滥用/无代理/无VPN/无Tor/非机房 + TikTok 明确为推荐(good)
function isStrictlyRecommended({ sessions = 0, limitSessions = 15, purity = null, maxRiskScore = 45, sessionsKnown = true }) {
  if (!purity || !purity.ok || !purity.isResidential) return false;
  if (sessionsKnown && Number(sessions) > Number(limitSessions)) return false;
  if ((purity.riskScore ?? 99) > Number(maxRiskScore)) return false;
  const f = purity.flags || {};
  if (f.isAbuser || f.isVpn || f.isProxy || f.isTor || f.isDatacenter) return false;
  if (purity.businessFit?.tiktok?.status !== 'good') return false;
  return true;
}

async function checkIpPurity({ ip, ses, fetchViaSession, forceRefresh = false }) {
  const cleanIp = String(ip || '').trim();
  if (cleanIp && !forceRefresh) {
    const cached = purityCache.get(cleanIp);
    if (cached && cached.expiresAt > Date.now()) {
      return { ...cached.data, cached: true };
    }
  }

  const url = cleanIp
    ? `https://ip.xbuding.com/api/ip/${encodeURIComponent(cleanIp)}`
    : 'https://ip.xbuding.com/api/ip';

  const res = await fetchViaSession(ses, url, 10000);
  if (res.status < 200 || res.status >= 300) {
    throw new Error(`XBuding 接口返回 HTTP ${res.status}`);
  }
  const json = JSON.parse(res.body);
  const normalized = normalizePurityReport(json);
  if (!normalized) {
    throw new Error('XBuding 返回数据异常');
  }
  purityCache.set(normalized.ip, { data: normalized, expiresAt: Date.now() + PURITY_CACHE_TTL_MS });
  return normalized;
}

function parseOvpnConfig(b64) {
  try {
    const text = Buffer.from(String(b64 || '').trim(), 'base64').toString('utf8');
    const protoMatch = text.match(/^\s*proto\s+(\S+)/m);
    const remoteMatch = text.match(/^\s*remote\s+(\S+)\s+(\d+)/m);
    const cipherMatch = text.match(/^\s*cipher\s+(\S+)/m);
    const authMatch = text.match(/^\s*auth\s+(\S+)/m);
    const caMatch = text.match(/<ca>\s*([\s\S]*?)\s*<\/ca>/i);
    const certMatch = text.match(/<cert>\s*([\s\S]*?)\s*<\/cert>/i);
    const keyMatch = text.match(/<key>\s*([\s\S]*?)\s*<\/key>/i);
    if (!remoteMatch) return null;
    return {
      proto: (protoMatch?.[1] || 'tcp').toLowerCase().replace(/[46]$/, ''),
      server: remoteMatch[1],
      port: Number(remoteMatch[2]),
      cipher: cipherMatch?.[1] || 'AES-128-CBC',
      auth: authMatch?.[1] || 'SHA1',
      ca: (caMatch?.[1] || '').trim(),
      cert: (certMatch?.[1] || '').trim(),
      key: (keyMatch?.[1] || '').trim()
    };
  } catch {
    return null;
  }
}

function parseVpnGateCsv(csvText) {
  const lines = String(csvText || '').split(/\r?\n/);
  const nodes = [];
  for (const line of lines) {
    if (!line || line.startsWith('*') || line.startsWith('#')) continue;
    const cols = line.split(',');
    if (cols.length < 15) continue;
    const hostName = cols[0].trim();
    const ip = cols[1].trim();
    const score = Number(cols[2]) || 0;
    const ping = Number(cols[3]) || 999;
    const speedBps = Number(cols[4]) || 0;
    const countryLong = cols[5].trim();
    const countryShort = cols[6].trim().toUpperCase();
    const sessions = Number(cols[7]) || 0;
    const uptimeMs = Number(cols[8]) || 0;
    const totalUsers = Number(cols[9]) || 0;
    const logType = cols[11].trim();
    const operator = cols[12].trim();
    const ovpnBase64 = cols[14].trim();
    if (!ip || !ovpnBase64) continue;
    const ovpn = parseOvpnConfig(ovpnBase64);
    if (!ovpn || !ovpn.ca) continue;

    nodes.push({
      id: `vg-${hostName}-${ip}`.replace(/[^a-zA-Z0-9_-]/g, '_'),
      hostName,
      ip,
      score,
      ping,
      speedMbps: Number((speedBps / 1e6).toFixed(1)),
      countryLong,
      countryShort,
      sessions,
      uptimeHours: Number((uptimeMs / 3600000).toFixed(1)),
      totalUsers,
      logType,
      operator,
      proto: ovpn.proto,
      port: ovpn.port,
      ovpnBase64
    });
  }
  return nodes;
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

async function scanVpnGateNodes({
  ses,
  puritySes,
  fetchViaSession,
  countries = [],
  maxSessions = 15,
  maxRiskScore = 45,
  onlyResidential = false,
  tcpOnly = true,
  scanLimit = 12
}) {
  const res = await fetchViaSession(ses, 'https://www.vpngate.net/api/iphone/', 15000);
  if (res.status < 200 || res.status >= 300) {
    throw new Error(`拉取 VPN Gate 失败（HTTP ${res.status}）`);
  }
  const all = parseVpnGateCsv(res.body);
  const countrySet = new Set((countries || []).map((c) => String(c).toUpperCase()).filter(Boolean));
  const limitSessions = Math.max(1, Number(maxSessions) || 15);

  let afterCountry = all.filter((n) => {
    if (countrySet.size > 0 && !countrySet.has(n.countryShort)) return false;
    if (tcpOnly && n.proto !== 'tcp') return false;
    return true;
  });

  const crowdedCount = afterCountry.filter((n) => n.sessions > limitSessions).length;
  const lowCrowd = afterCountry
    .filter((n) => n.sessions <= limitSessions)
    // 同时在线人数越少越优先，其次看带宽与评分
    .sort((a, b) => a.sessions - b.sessions || b.speedMbps - a.speedMbps || b.score - a.score);

  const candidates = lowCrowd.slice(0, Math.max(1, Math.min(20, Number(scanLimit) || 12)));

  // 逐个通过 XBuding API 测纯净度（温和并发 = 3）
  const checked = await runPool(candidates, 3, async (node) => {
    let purity = null;
    let purityError = '';
    try {
      purity = await checkIpPurity({ ip: node.ip, ses: puritySes || ses, fetchViaSession });
    } catch (e) {
      purityError = e?.message || '纯净度接口超时';
    }

    const sessionLevel = node.sessions <= 5 ? 'low' : node.sessions <= 15 ? 'mid' : 'high';
    const warnings = [];
    if (node.sessions > 15) warnings.push(`高并发预警(${node.sessions}人同时在线)`);
    else if (node.sessions > 5) warnings.push(`并发提醒(${node.sessions}人在线)`);
    if (purity?.warnings?.length) warnings.push(...purity.warnings);

    const recommended = isStrictlyRecommended({
      sessions: node.sessions,
      limitSessions,
      purity,
      maxRiskScore
    });

    return {
      ...node,
      sessionLevel,
      purity,
      purityError,
      warnings,
      recommended
    };
  });

  const finalList = onlyResidential
    ? checked.filter((n) => !n.purity || n.purity.isResidential)
    : checked;

  // 推荐/风险分低/在线人数少的排在最前面
  finalList.sort((a, b) => {
    const ra = a.purity ? a.purity.riskScore : 99;
    const rb = b.purity ? b.purity.riskScore : 99;
    if (a.recommended !== b.recommended) return a.recommended ? -1 : 1;
    if (ra !== rb) return ra - rb;
    return a.sessions - b.sessions;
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

function indentPem(pem, spaces = 8) {
  const pad = ' '.repeat(spaces);
  return String(pem || '')
    .split(/\r?\n/)
    .map((l) => pad + l.trim())
    .join('\n');
}

function exportVpnGateMihomo({ nodes, startPort = 10801, upstreamProxyUrl = 'http://127.0.0.1:7890', dialerProxyUrl = '', outputDir }) {
  if (!Array.isArray(nodes) || nodes.length === 0) {
    return { ok: false, error: '请先至少勾选 1 个节点' };
  }

  let upHost = '127.0.0.1';
  let upPort = 7890;
  let upType = 'http';
  const effectiveUp = String(dialerProxyUrl || upstreamProxyUrl || 'http://127.0.0.1:7890').trim();
  const isDirectUp = /^(direct|none):?\/?\/?$/i.test(effectiveUp);
  if (!isDirectUp) {
    try {
      const u = new URL(effectiveUp.includes('://') ? effectiveUp : `http://${effectiveUp}`);
      upHost = u.hostname || '127.0.0.1';
      upPort = Number(u.port) || 7890;
      upType = u.protocol.startsWith('socks') ? 'socks5' : 'http';
    } catch {}
  }

  const listeners = [];
  const proxies = [];
  const mappings = [];
  const usedNames = new Set();

  if (!isDirectUp) {
    proxies.push(
      `  - name: upstream-clash\n    type: ${upType}\n    server: ${upHost}\n    port: ${upPort}`
    );
  }

  let portCursor = Math.max(1024, Math.min(60000, Number(startPort) || 10801));

  for (const node of nodes) {
    const ovpn = parseOvpnConfig(node.ovpnBase64);
    if (!ovpn || !ovpn.ca) continue;

    let baseName = `${node.countryShort || 'UN'}-${String(node.ip || '').replace(/\./g, '-')}`;
    let name = baseName;
    let suffix = 2;
    while (usedNames.has(name)) name = `${baseName}-${suffix++}`;
    usedNames.add(name);

    const localPort = portCursor++;
    listeners.push(
      `  - name: in-${name}\n    type: mixed\n    port: ${localPort}\n    listen: 127.0.0.1\n    proxy: ${name}`
    );

    const block = [
      `  - name: ${name}`,
      `    type: openvpn`,
      `    server: ${ovpn.server}`,
      `    port: ${ovpn.port}`,
      `    proto: ${ovpn.proto}`,
      `    cipher: ${ovpn.cipher}`,
      `    auth: ${ovpn.auth}`,
      `    username: vpn`,
      `    password: vpn`,
      `    remote-dns-resolve: true`,
      `    dns:`,
      `      - 1.1.1.1`,
      `      - 8.8.8.8`,
      !isDirectUp ? `    dialer-proxy: upstream-clash` : null,
      `    ca: |`,
      indentPem(ovpn.ca, 8)
    ].filter(Boolean);
    if (ovpn.cert) {
      block.push(`    cert: |`, indentPem(ovpn.cert, 8));
    }
    if (ovpn.key) {
      block.push(`    key: |`, indentPem(ovpn.key, 8));
    }
    proxies.push(block.join('\n'));

    mappings.push({
      id: `vg-port-${localPort}-${Date.now().toString(36)}`,
      label: `家宽 ${node.countryShort}·${(node.purity?.isp || node.operator || node.ip).slice(0, 14)} (${node.sessions}人)`,
      protocol: 'socks5',
      proxyUrl: `socks5://127.0.0.1:${localPort}`,
      countryCode: node.countryShort || 'AUTO',
      region: `${node.countryShort} ${node.purity?.city || node.countryLong || ''}`.trim(),
      localPort,
      exitIp: node.ip,
      sessions: node.sessions,
      riskScore: node.purity?.riskScore ?? null
    });
  }

  if (mappings.length === 0) {
    return { ok: false, error: '所选节点缺少有效的 OpenVPN 证书配置' };
  }

  const firstProxyName = usedNames.values().next().value;
  const yaml = [
    `# 千机阁自动生成 · VPN Gate 低并发家宽多端口配置 (${new Date().toLocaleString('zh-CN')})`,
    `# 前置代理: ${upstreamProxyUrl || 'direct'}`,
    'mixed-port: 0',
    'allow-lan: false',
    'mode: global',
    'log-level: info',
    'ipv6: false',
    'external-controller: 127.0.0.1:19090',
    'listeners:',
    listeners.join('\n'),
    'proxies:',
    proxies.join('\n'),
    'rules:',
    `  - MATCH,${firstProxyName}`,
    ''
  ].join('\n');

  fs.mkdirSync(outputDir, { recursive: true });
  const configPath = path.join(outputDir, 'config.yaml');
  fs.writeFileSync(configPath, yaml, 'utf8');

  // 生成配套启动脚本（支持通过前置代理自动下载官方 Mihomo 内核，解决关系统代理后下载失败的问题）
  const batPath = path.join(outputDir, '启动家宽多端口.bat');
  const bat = [
    '@echo off',
    'chcp 65001 >nul',
    'cd /d "%~dp0"',
    'if not exist mihomo.exe (',
    `  echo 正在通过前置代理 ${upType}://${upHost}:${upPort} 下载官方 Mihomo 内核...`,
    `  curl.exe -L --retry 5 -x ${upType}://${upHost}:${upPort} -o mihomo.zip https://github.com/MetaCubeX/mihomo/releases/download/v1.19.36/mihomo-windows-amd64-compatible-v1.19.36.zip`,
    '  if not exist mihomo.zip (',
    '    echo 代理下载失败，尝试直连下载...',
    '    curl.exe -L --retry 3 -o mihomo.zip https://github.com/MetaCubeX/mihomo/releases/download/v1.19.36/mihomo-windows-amd64-compatible-v1.19.36.zip',
    '  )',
    '  powershell -NoProfile -ExecutionPolicy Bypass -Command "Expand-Archive -Force \'mihomo.zip\' \'.\'; $exe=Get-ChildItem -Filter \'mihomo*.exe\' | Select-Object -First 1; if($exe -and $exe.Name -ne \'mihomo.exe\'){Rename-Item $exe.FullName \'mihomo.exe\'}"',
    ')',
    'if not exist mihomo.exe (',
    '  echo Mihomo 内核下载失败，请检查前置代理是否运行。',
    '  pause',
    '  exit /b 1',
    ')',
    `echo 已启动 ${mappings.length} 个独立家宽端口 (${startPort}-${startPort + mappings.length - 1})，使用期间请勿关闭此窗口...`,
    'mihomo.exe -d . -f config.yaml',
    'pause',
    ''
  ].join('\r\n');
  fs.writeFileSync(batPath, bat, 'utf8');

  return {
    ok: true,
    dir: outputDir,
    configPath,
    batPath,
    mappings
  };
}

module.exports = {
  checkIpPurity,
  isStrictlyRecommended,
  scanVpnGateNodes,
  exportVpnGateMihomo,
  parseVpnGateCsv,
  parseOvpnConfig
};
