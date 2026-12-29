import React, { useEffect, useMemo, useState } from 'react';
import {
  Cpu,
  Download,
  ExternalLink,
  Globe,
  ListOrdered,
  Play,
  Plus,
  Radar,
  ShieldCheck,
  Shuffle,
  Square,
  Trash2,
  Wand2,
  Wifi
} from 'lucide-react';
import { AccountItem, IpPurityReport, ProxyNode, RadarMapping, SingBoxMapping, SingBoxStatus } from '../types';
import { BeanAvatar } from './BeanAvatar';
import { PurityAndVpnGatePanel } from './PurityAndVpnGatePanel';

interface Props {
  accounts: AccountItem[];
  proxies: ProxyNode[];
  testingAll: boolean;
  onAddProxies: (nodes: ProxyNode[]) => void;
  onDeleteProxy: (id: string) => void;
  onAssignProxyToAccount: (
    accountId: string,
    proxyUrl: string,
    proxyNodeId?: string,
    countryCode?: string,
    region?: string
  ) => void;
  onBatchAssign: (mode: 'random' | 'sequential' | 'missing') => void;
  onTestSingleAccount: (accountId: string) => void;
  onTestAllAccounts: () => void;
  onSmartRepairAll?: () => void;
  onApplySingBoxMappings?: (mappings: SingBoxMapping[], autoBindAccounts: boolean) => void;
  onApplyRadarMappings?: (mappings: RadarMapping[], targetPlatforms: string[]) => Promise<void> | void;
  onDetachWindow?: () => void;
  onNotify: (msg: string) => void;
}

function parseProxyLines(rawLines: string[], source: ProxyNode['source']): ProxyNode[] {
  const created: ProxyNode[] = [];
  rawLines.forEach((raw, idx) => {
    const line = raw.trim();
    if (!line) return;
    const lower = line.toLowerCase();
    let protocol: ProxyNode['protocol'] = 'http';
    let proxyUrl = line;
    let label = `节点-${idx + 1}`;
    let region = '自定义节点';
    let countryCode = 'AUTO';

    if (lower.startsWith('socks5://') || lower.startsWith('socks://')) protocol = 'socks5';
    else if (lower.startsWith('https://')) protocol = 'https';
    else if (lower.startsWith('http://')) protocol = 'http';
    else if (lower.startsWith('vless://')) protocol = 'vless';
    else if (lower.startsWith('vmess://')) protocol = 'vmess';
    else if (lower.startsWith('trojan://')) protocol = 'trojan';
    else if (lower.startsWith('ss://')) protocol = 'ss';
    else if (/^[\w.-]+:\d+/.test(line)) {
      proxyUrl = `http://${line}`;
      label = `代理 ${line}`;
    }

    const hashPart = line.split('#')[1];
    if (hashPart) {
      try {
        label = decodeURIComponent(hashPart.trim());
        region = label.slice(0, 14);
      } catch {
        label = hashPart.trim();
      }
    } else if (lower.startsWith('vmess://')) {
      try {
        const b64 = line.slice(8).split('#')[0].trim().replace(/-/g, '+').replace(/_/g, '/');
        const bin = atob(b64);
        const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
        const obj = JSON.parse(new TextDecoder('utf-8').decode(bytes));
        if (obj?.ps) {
          label = String(obj.ps).trim();
          region = label.slice(0, 14);
        }
      } catch {}
    }

    // 严格按解码后的节点名称识别国家（绝不能对未解码的 Base64/URL 正文正则匹配，否则会把所有节点误判成 DE/JP！）
    const nameText = `${label} ${region}`;
    if (!/剩余流量|距离下次重置|过期时间|套餐到期|官方网址|官网|最新域名|公告|续费|重置流量/i.test(nameText)) {
      if (/日本|东京|大阪|\bJP\b|Japan|Tokyo|Osaka/i.test(nameText)) countryCode = 'JP';
      else if (/台湾|台北|\bTW\b|Taiwan|Taipei/i.test(nameText)) countryCode = 'TW';
      else if (/香港|\bHK\b|Hong\s?Kong/i.test(nameText)) countryCode = 'HK';
      else if (/美国|洛杉矶|硅谷|西雅图|圣何塞|纽约|\bUS\b|\bUSA\b|America/i.test(nameText)) countryCode = 'US';
      else if (/新加坡|狮城|\bSG\b|Singapore/i.test(nameText)) countryCode = 'SG';
      else if (/英国|伦敦|\bUK\b|\bGB\b|Britain|London/i.test(nameText)) countryCode = 'GB';
      else if (/韩国|首尔|\bKR\b|Korea|Seoul/i.test(nameText)) countryCode = 'KR';
      else if (/德国|法兰克福|\bDE\b|Germany|Frankfurt/i.test(nameText)) countryCode = 'DE';
      else if (/法国|巴黎|\bFR\b|France|Paris/i.test(nameText)) countryCode = 'FR';
      else if (/荷兰|阿姆斯特丹|\bNL\b|Netherlands/i.test(nameText)) countryCode = 'NL';
      else if (/加拿大|多伦多|温哥华|\bCA\b|Canada/i.test(nameText)) countryCode = 'CA';
      else if (/澳洲|澳大利亚|悉尼|\bAU\b|Australia/i.test(nameText)) countryCode = 'AU';
      else if (/墨西哥|\bMX\b|Mexico/i.test(nameText)) countryCode = 'MX';
      else if (/哥伦比亚|\bCO\b|Colombia/i.test(nameText)) countryCode = 'CO';
    }

    created.push({
      id: `px-${Date.now().toString(36)}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
      label,
      protocol,
      proxyUrl,
      region,
      countryCode,
      status: 'untested',
      source
    });
  });
  return created;
}

export const ProxyPoolView: React.FC<Props> = ({
  accounts,
  proxies,
  testingAll,
  onAddProxies,
  onDeleteProxy,
  onAssignProxyToAccount,
  onBatchAssign,
  onTestSingleAccount,
  onTestAllAccounts,
  onSmartRepairAll,
  onApplySingBoxMappings,
  onApplyRadarMappings,
  onDetachWindow,
  onNotify
}) => {
  const [subUrl, setSubUrl] = useState('');
  const [fetchingSub, setFetchingSub] = useState(false);
  const [bulkInput, setBulkInput] = useState('');
  const [startPort, setStartPort] = useState(45001);
  const [portCount, setPortCount] = useState(8);
  const [portProtocol, setPortProtocol] = useState<'http' | 'socks5'>('http');
  const [regionFilter, setRegionFilter] = useState('ALL');
  const [platformGroupFilter, setPlatformGroupFilter] = useState('ALL');
  const [showManualTools, setShowManualTools] = useState(false);
  const [sbStatus, setSbStatus] = useState<SingBoxStatus | null>(null);
  const [sbLoading, setSbLoading] = useState(false);
  const [purityMap, setPurityMap] = useState<Record<string, IpPurityReport>>({});
  const [checkingPurityAll, setCheckingPurityAll] = useState(false);
  const [inspectIp, setInspectIp] = useState('');

  const handleCheckSinglePurity = async (acc: AccountItem) => {
    if (!window.aihub?.checkIpPurity) return;
    const res = await window.aihub.checkIpPurity({
      ip: acc.ip && acc.ip !== '本地直连' ? acc.ip : undefined,
      partition: acc.partition,
      proxyUrl: acc.proxyUrl
    });
    setPurityMap((prev) => ({ ...prev, [acc.id]: res }));
    if (res.ok) {
      if ((res.riskScore ?? 0) >= 60) {
        onNotify(`【纯净度预警】${acc.name} (${res.ip}) 风险分 ${res.riskScore}/100：${(res.warnings || []).slice(0, 2).join('、')}`);
      } else {
        onNotify(`${acc.name} (${res.ip}) XBuding 风险分 ${res.riskScore}/100 · ${res.isResidential ? '真家宽' : res.ipType}`);
      }
    } else {
      onNotify(res.error || '纯净度体检失败');
    }
  };

  const handleCheckAllPurity = async () => {
    if (!window.aihub?.checkIpPurity || checkingPurityAll) return;
    setCheckingPurityAll(true);
    try {
      const uniqueIps = Array.from(
        new Set(accounts.map((a) => a.ip).filter((ip): ip is string => Boolean(ip && ip !== '本地直连')))
      );
      const ipResults = new Map<string, IpPurityReport>();
      for (const ip of uniqueIps) {
        const rep = await window.aihub.checkIpPurity({ ip });
        ipResults.set(ip, rep);
      }
      const nextMap: Record<string, IpPurityReport> = { ...purityMap };
      let warnCount = 0;
      for (const acc of accounts) {
        if (acc.ip && ipResults.has(acc.ip)) {
          const r = ipResults.get(acc.ip)!;
          nextMap[acc.id] = r;
          if (r.ok && (r.riskScore ?? 0) >= 60) warnCount++;
        }
      }
      setPurityMap(nextMap);
      onNotify(
        uniqueIps.length === 0
          ? '请先点「一键测 IP」获取出口 IP，再做纯净度体检'
          : `XBuding 纯净度体检完成：共测 ${uniqueIps.length} 个独立出口，其中 ${warnCount} 个账号触发高风险预警`
      );
    } finally {
      setCheckingPurityAll(false);
    }
  };

  useEffect(() => {
    window.aihub?.singboxStatus().then((st) => setSbStatus(st));
  }, []);

  const handleStartSingBox = async (autoBindAccounts: boolean) => {
    if (!window.aihub) return;
    setSbLoading(true);
    try {
      const res = await window.aihub.singboxStart({ nodes: proxies, startPort });
      setSbStatus(res.status);
      if (!res.ok) {
        onNotify(res.error || 'sing-box 启动失败');
      } else {
        const mappings = res.mappings || [];
        onApplySingBoxMappings?.(mappings, autoBindAccounts);
        onNotify(
          `sing-box 内核已启动：自动映射 ${mappings.length} 个独立本地端口（${startPort} 起）${autoBindAccounts ? '并已分配给全部账号' : ''}`
        );
      }
    } finally {
      setSbLoading(false);
    }
  };

  const handleStopSingBox = async () => {
    if (!window.aihub) return;
    const res = await window.aihub.singboxStop();
    setSbStatus(res.status);
    onNotify('已停止内置 sing-box 代理内核');
  };

  const usableProxies = useMemo(
    () => proxies.filter((p) => ['http', 'https', 'socks5', 'direct'].includes(p.protocol)),
    [proxies]
  );

  const regions = useMemo(() => {
    const map = new Map<string, number>();
    proxies.forEach((p) => {
      const code = p.countryCode || 'AUTO';
      map.set(code, (map.get(code) || 0) + 1);
    });
    return Array.from(map.entries());
  }, [proxies]);

  const platforms = useMemo(() => {
    const set = new Set<string>(['ALL']);
    accounts.forEach((a) => set.add(a.platform));
    return Array.from(set);
  }, [accounts]);

  const filteredAccounts = useMemo(
    () => (platformGroupFilter === 'ALL' ? accounts : accounts.filter((a) => a.platform === platformGroupFilter)),
    [accounts, platformGroupFilter]
  );

  const filteredProxies = useMemo(
    () => (regionFilter === 'ALL' ? proxies : proxies.filter((p) => (p.countryCode || 'AUTO') === regionFilter)),
    [proxies, regionFilter]
  );

  // 一键智能联动：粘贴机场订阅链接 -> 自动拉取节点 + 自动启动 sing-box 拆本地端口(45001+) 并入池；
  // 若用户贴的是单个代理（socks5:// / http:// / ip:port:user:pass），直接智能识别入池并可立即测纯净度，绝不报错！
  const handleFetchSubscription = async (autoStartSingBox = true) => {
    const raw = subUrl.trim();
    if (!raw || !window.aihub) return;

    // 1) 智能识别：用户贴的是直接代理地址（而不是订阅链接）
    const isDirectProxy =
      /^socks5?:\/\//i.test(raw) ||
      /^https?:\/\/[^/\s]+@[^/\s]+:\d+\/?$/i.test(raw) ||
      /^https?:\/\/(\d{1,3}\.){3}\d{1,3}:\d+\/?$/i.test(raw) ||
      /^[\w.-]+:\d+(:[^:\s]+:[^:\s]+)?$/i.test(raw);
    if (isDirectProxy) {
      let normalized = raw;
      const m4 = raw.match(/^([\w.-]+):(\d+):([^:@\s]+):([^@\s]+)$/);
      if (m4) {
        normalized = `socks5://${encodeURIComponent(m4[3])}:${encodeURIComponent(m4[4])}@${m4[1]}:${m4[2]}`;
      }
      const parsed = parseProxyLines([normalized], 'manual');
      if (parsed.length > 0) {
        onAddProxies(parsed);
        setSubUrl('');
        onNotify(`已智能识别为独立代理并加入代理池：${parsed[0].proxyUrl}（可在左侧下拉框直接绑定给任意账号）`);
      }
      return;
    }

    // 2) 机场订阅链接：拉取解析 + 自动联动 sing-box 一键生成本地端口
    setFetchingSub(true);
    try {
      const res = await window.aihub.fetchSubscription({ url: raw });
      if (!res.ok) {
        onNotify(res.error || '订阅拉取失败');
        return;
      }
      const parsed = parseProxyLines(res.lines || [], 'subscription');
      if (parsed.length === 0) {
        onNotify('已拉取订阅，但未解析到可识别的节点行');
        return;
      }
      onAddProxies(parsed);
      setSubUrl('');

      if (autoStartSingBox && sbStatus?.installed) {
        setSbLoading(true);
        try {
          const allNodes = [...proxies, ...parsed];
          const sbRes = await window.aihub.singboxStart({ nodes: allNodes, startPort });
          setSbStatus(sbRes.status);
          if (sbRes.ok && sbRes.mappings?.length) {
            onApplySingBoxMappings?.(sbRes.mappings, false);
            onNotify(
              `一键联动完成：从订阅解析 ${parsed.length} 个节点，已自动启动内置 sing-box 开出 ${sbRes.mappings.length} 个本地端口（${startPort} 起）并入池，可直接分配！`
            );
            return;
          }
        } finally {
          setSbLoading(false);
        }
      }
      onNotify(`成功从订阅链接解析出 ${parsed.length} 个节点`);
    } finally {
      setFetchingSub(false);
    }
  };

  const handleBulkImport = () => {
    const nodes = parseProxyLines(bulkInput.split(/\r?\n/), 'manual');
    if (nodes.length === 0) return;
    onAddProxies(nodes);
    setBulkInput('');
  };

  const handleGeneratePortRange = () => {
    const count = Math.max(1, Math.min(60, Number(portCount) || 1));
    const base = Math.max(1024, Math.min(65000, Number(startPort) || 45001));
    const nodes: ProxyNode[] = [];
    for (let i = 0; i < count; i++) {
      const port = base + i;
      nodes.push({
        id: `px-port-${port}-${Date.now().toString(36)}`,
        label: `本地隔离端口 ${port}`,
        protocol: portProtocol,
        proxyUrl: `${portProtocol}://127.0.0.1:${port}`,
        region: `端口 ${port}`,
        countryCode: 'AUTO',
        status: 'untested',
        source: 'port-range'
      });
    }
    onAddProxies(nodes);
  };

  const boundCount = accounts.filter((a) => a.proxyUrl && a.proxyUrl !== 'direct://').length;

  return (
    <div className="page-scroll">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, flexWrap: 'wrap', gap: 10 }}>
        <div>
          <h2 style={{ fontSize: 17, fontWeight: 800, display: 'flex', alignItems: 'center', gap: 7 }}>
            <Globe size={18} color="var(--accent)" />
            千机阁 · 全局代理池与独立出口管理
          </h2>
          <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
            共 {proxies.length} 个节点 · 已绑代理 {boundCount}/{accounts.length} 个账号 · 支持订阅拉取与多端口独立隔离
          </div>
        </div>

        <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap' }}>
          {onSmartRepairAll && (
            <button
              className="btn btn-sm"
              style={{ borderColor: 'var(--success)', color: 'var(--success)', background: 'var(--success-soft)' }}
              onClick={onSmartRepairAll}
              title="一键把所有国内平台设为本地网络直连，海外平台切为跟随系统代理"
            >
              <Wand2 size={13} /> 一键智能分流（国内直连/海外代理）
            </button>
          )}
          <button className="btn btn-primary btn-sm" onClick={() => onBatchAssign('random')}>
            <Shuffle size={13} /> 随机分配海外号
          </button>
          <button className="btn btn-sm" onClick={() => onBatchAssign('sequential')}>
            <ListOrdered size={13} /> 顺序分配
          </button>
          <button className="btn btn-sm" onClick={() => onBatchAssign('missing')}>
            <Wand2 size={13} /> 补全未分配 ({accounts.length - boundCount})
          </button>
          <button className="btn btn-sm" onClick={onTestAllAccounts} disabled={testingAll}>
            <Wifi size={13} /> {testingAll ? '全员测速中...' : '一键测 IP'}
          </button>
          <button
            className="btn btn-sm"
            style={{ borderColor: 'var(--accent)', color: 'var(--accent)' }}
            onClick={handleCheckAllPurity}
            disabled={checkingPurityAll}
            title="调用 ip.xbuding.com 批量检测所有账号当前出口 IP 的纯净度与风控等级"
          >
            <ShieldCheck size={13} /> {checkingPurityAll ? '纯净度体检中...' : '一键测纯净度'}
          </button>
          {onDetachWindow && (
            <button className="btn btn-sm" onClick={onDetachWindow} title="把代理池拆成独立窗口拖到副屏">
              <ExternalLink size={13} /> 弹出副屏
            </button>
          )}
        </div>
      </div>

      {/* 内置 sing-box 代理内核控制卡片 */}
      <div
        className="card"
        style={{
          marginBottom: 14,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 10,
          borderColor: sbStatus?.running ? 'var(--success)' : 'var(--border)'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div
            style={{
              width: 34,
              height: 34,
              borderRadius: 10,
              background: sbStatus?.running ? 'var(--success-soft)' : 'var(--accent-soft)',
              color: sbStatus?.running ? 'var(--success)' : 'var(--accent)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}
          >
            <Cpu size={17} />
          </div>
          <div>
            <div style={{ fontWeight: 800, fontSize: 13, display: 'flex', alignItems: 'center', gap: 7 }}>
              <span>内置 sing-box 多端口代理内核</span>
              <span className={`latency-tag ${sbStatus?.running ? 'fast' : 'mid'}`}>
                {sbStatus?.running
                  ? `运行中 · 已映射 ${sbStatus.mappings.length} 独立端口`
                  : sbStatus?.installed
                    ? '内核已就绪（待启动）'
                    : '未检测到内核'}
              </span>
            </div>
            <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginTop: 2 }}>
              粘贴订阅链接拉取 VLESS / VMess / Trojan / SS 节点后，点右侧按钮直接在本机开出 {startPort} 起的独立端口，一键实现“一号一国一 IP”。
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap' }}>
          <button
            className="btn btn-primary btn-sm"
            disabled={sbLoading || !sbStatus?.installed}
            onClick={() => handleStartSingBox(true)}
          >
            <Play size={12} /> {sbLoading ? '启动中...' : '启动内核并一键分配全部账号'}
          </button>
          <button
            className="btn btn-sm"
            disabled={sbLoading || !sbStatus?.installed}
            onClick={() => handleStartSingBox(false)}
          >
            仅映射端口
          </button>
          {sbStatus?.running && (
            <button className="btn btn-danger btn-sm" onClick={handleStopSingBox}>
              <Square size={11} /> 停止内核
            </button>
          )}
        </div>
      </div>

      {/* 纯净家宽雷达中心 + 内嵌 XBuding 纯净度工作台 */}
      <PurityAndVpnGatePanel
        accounts={accounts}
        defaultUpstreamProxy={
          proxies.find((p) => /127\.0\.0\.1:(7890|7897)/.test(p.proxyUrl))?.proxyUrl || 'http://127.0.0.1:7890'
        }
        onAddProxies={onAddProxies}
        onApplyRadarMappings={onApplyRadarMappings}
        onAfterAssignPlatforms={(pfs) => {
          // 分配后自动把下方账号列表切到目标平台（如 TikTok），一眼就能看到已经同步绑定成功
          if (pfs && pfs.length === 1) {
            setPlatformGroupFilter(pfs[0]);
          } else if (pfs && pfs.length > 1) {
            setPlatformGroupFilter(pfs[0]);
          }
        }}
        onNotify={onNotify}
        externalInspectIp={inspectIp}
        singboxSyncKey={`${sbStatus?.running ? 'on' : 'off'}-${sbStatus?.mappings?.length || 0}`}
      />

      <div style={{ display: 'grid', gridTemplateColumns: '1.05fr 1.15fr', gap: 14, alignItems: 'start' }}>
        {/* 左栏：按软件分组的账号代理绑定表 */}
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
            <div style={{ fontWeight: 800, fontSize: 13.5 }}>按软件分组账号 ({filteredAccounts.length})</div>
            <select
              className="select"
              style={{ width: 'auto', padding: '3px 8px', fontSize: 11.5 }}
              value={platformGroupFilter}
              onChange={(e) => setPlatformGroupFilter(e.target.value)}
            >
              {platforms.map((pf) => (
                <option key={pf} value={pf}>
                  {pf === 'ALL' ? '全部平台' : pf}
                </option>
              ))}
            </select>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 7, maxHeight: 560, overflowY: 'auto' }}>
            {filteredAccounts.map((acc, idx) => (
              <div
                key={acc.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '8px 10px',
                  borderRadius: 10,
                  background: 'var(--bg-panel-2)',
                  border: '1px solid var(--border)'
                }}
              >
                <BeanAvatar variant={acc.avatarVariant ?? idx} size={28} online={acc.status === 'online'} />
                <div style={{ minWidth: 112, maxWidth: 138 }}>
                  <div style={{ fontWeight: 700, fontSize: 12, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {acc.name}
                  </div>
                  <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
                    {acc.ip ? `${acc.ip} · ${acc.countryCode || ''}` : '未测速'}
                  </div>
                  {purityMap[acc.id]?.ok && (
                    <div style={{ marginTop: 2, display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                      <span
                        className={`latency-tag ${(purityMap[acc.id].riskScore ?? 50) <= 30 ? 'fast' : (purityMap[acc.id].riskScore ?? 50) < 60 ? 'mid' : 'slow'}`}
                        style={{ cursor: 'pointer', fontSize: 10 }}
                        title={(purityMap[acc.id].warnings || []).join(' · ') || '点击在 XBuding 查看详情'}
                        onClick={() => purityMap[acc.id].ip && setInspectIp(purityMap[acc.id].ip!)}
                      >
                        风险{purityMap[acc.id].riskScore}·{purityMap[acc.id].isResidential ? '家宽' : '机房'}
                      </span>
                    </div>
                  )}
                </div>

                <select
                  className="select"
                  style={{ flex: 1, padding: '5px 8px', fontSize: 11.5 }}
                  value={acc.proxyUrl || 'system://'}
                  onChange={(e) => {
                    const val = e.target.value;
                    const found = usableProxies.find((p) => p.proxyUrl === val);
                    onAssignProxyToAccount(acc.id, val, found?.id, found?.countryCode, found?.region);
                  }}
                >
                  {usableProxies.map((p) => (
                    <option key={p.id} value={p.proxyUrl}>
                      {p.label} ({p.proxyUrl})
                    </option>
                  ))}
                </select>

                {acc.latency && (
                  <span className={`latency-tag ${acc.latency < 450 ? 'fast' : acc.latency < 1000 ? 'mid' : 'slow'}`}>
                    {acc.latency}ms
                  </span>
                )}

                <button className="mini-icon-btn" title="检测此账号真实出口 IP" onClick={() => onTestSingleAccount(acc.id)}>
                  <Radar size={13} color="var(--accent)" />
                </button>
                <button
                  className="mini-icon-btn"
                  title="用 XBuding 检测此账号出口 IP 纯净度"
                  onClick={() => handleCheckSinglePurity(acc)}
                >
                  <ShieldCheck size={13} color="var(--success)" />
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* 右栏：一键智能订阅/代理联动 + 节点列表（手动工具默认收起，避免误操作） */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <div style={{ fontWeight: 800, fontSize: 13 }}>⚡ 智能订阅 / 住宅 IP 一键联动（自动解析 + 自动开端口）</div>
              <button className="btn btn-sm" style={{ fontSize: 11 }} onClick={() => setShowManualTools((v) => !v)}>
                {showManualTools ? '收起手动工具' : '手动端口/批量导入'}
              </button>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <input
                className="input"
                value={subUrl}
                onChange={(e) => setSubUrl(e.target.value)}
                placeholder="粘贴机场订阅链接 https://... 或住宅代理 socks5://user:pass@ip:port"
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleFetchSubscription(true);
                }}
              />
              <button
                className="btn btn-primary"
                onClick={() => handleFetchSubscription(true)}
                disabled={fetchingSub || sbLoading || !subUrl.trim()}
              >
                <Download size={13} /> {fetchingSub || sbLoading ? '联动解析中...' : '一键导入并建端口'}
              </button>
            </div>
            <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
              • 贴 <strong>机场订阅链接（如 iKuuu 订阅）</strong>：自动解析全部国家节点 + 自动启动内置 sing-box 开出 {startPort}+ 独立本地端口并入池（不走 OpenVPN，最稳最快）；<br />
              • 贴 <strong>付费住宅 IP（socks5/http/ip:端口:账号:密码）</strong>：自动识别并加入代理池，左侧账号直接选就能用。
            </div>
          </div>

          {showManualTools && (
            <>
              <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
                <div style={{ fontWeight: 800, fontSize: 13 }}>本地代理端口段一键生成（如 45001 起）</div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr auto', gap: 8, alignItems: 'end' }}>
                  <div>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 4 }}>起始端口</div>
                    <input className="input" type="number" value={startPort} onChange={(e) => setStartPort(Number(e.target.value))} />
                  </div>
                  <div>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 4 }}>生成数量</div>
                    <input className="input" type="number" value={portCount} onChange={(e) => setPortCount(Number(e.target.value))} />
                  </div>
                  <div>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 4 }}>本地协议</div>
                    <select className="select" value={portProtocol} onChange={(e) => setPortProtocol(e.target.value as 'http' | 'socks5')}>
                      <option value="http">HTTP</option>
                      <option value="socks5">SOCKS5</option>
                    </select>
                  </div>
                  <button className="btn btn-primary" onClick={handleGeneratePortRange}>
                    <Plus size={13} /> 生成
                  </button>
                </div>
              </div>

              <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div style={{ fontWeight: 800, fontSize: 13 }}>手动批量导入代理（每行 1 条）</div>
                <textarea
                  className="textarea"
                  rows={3}
                  value={bulkInput}
                  onChange={(e) => setBulkInput(e.target.value)}
                  placeholder="http://127.0.0.1:7890 或 socks5://127.0.0.1:10808 或 http://user:pass@ip:port"
                />
                <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                  <button className="btn btn-sm" onClick={handleBulkImport} disabled={!bulkInput.trim()}>
                    <Plus size={12} /> 加入代理池
                  </button>
                </div>
              </div>
            </>
          )}

          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
              <span style={{ fontWeight: 800, fontSize: 13 }}>节点列表 ({filteredProxies.length})</span>
              <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                <button
                  className={`filter-pill ${regionFilter === 'ALL' ? 'active' : ''}`}
                  style={{ flex: 'none', padding: '2px 8px' }}
                  onClick={() => setRegionFilter('ALL')}
                >
                  全部 ({proxies.length})
                </button>
                {regions.map(([code, cnt]) => (
                  <button
                    key={code}
                    className={`filter-pill ${regionFilter === code ? 'active' : ''}`}
                    style={{ flex: 'none', padding: '2px 8px' }}
                    onClick={() => setRegionFilter(code)}
                  >
                    {code} ({cnt})
                  </button>
                ))}
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 220, overflowY: 'auto' }}>
              {filteredProxies.map((p) => (
                <div
                  key={p.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 8,
                    padding: '7px 10px',
                    borderRadius: 9,
                    background: 'var(--bg-panel-2)',
                    border: '1px solid var(--border)'
                  }}
                >
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 12, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6 }}>
                      <span
                        style={{
                          fontSize: 10,
                          padding: '1px 5px',
                          borderRadius: 5,
                          background: 'var(--accent-soft)',
                          color: 'var(--accent)',
                          fontWeight: 800
                        }}
                      >
                        {p.protocol.toUpperCase()}
                      </span>
                      <span>{p.label}</span>
                    </div>
                    <div
                      style={{
                        fontSize: 10.5,
                        color: 'var(--text-muted)',
                        fontFamily: 'monospace',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                        maxWidth: 340,
                        userSelect: 'text',
                        cursor: 'text'
                      }}
                    >
                      {p.proxyUrl}
                    </div>
                  </div>
                  {p.id !== 'proxy-direct' && p.id !== 'proxy-system' && (
                    <button className="mini-icon-btn" onClick={() => onDeleteProxy(p.id)} title="删除节点">
                      <Trash2 size={13} color="var(--danger)" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
