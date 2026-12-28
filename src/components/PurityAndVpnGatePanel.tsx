import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Cpu,
  ExternalLink,
  Globe,
  Link2,
  Pin,
  Play,
  Radar,
  RefreshCw,
  Search,
  Settings2,
  ShieldAlert,
  ShieldCheck,
  Square,
  Trash2,
  Users,
  Zap
} from 'lucide-react';
import {
  AccountItem,
  IpPurityReport,
  MihomoRadarStatus,
  ProxyNode,
  RadarMapping,
  VpnGateNodeItem,
  VpnGateScanResult
} from '../types';

interface Props {
  accounts: AccountItem[];
  defaultUpstreamProxy?: string;
  onAddProxies: (nodes: ProxyNode[]) => void;
  onApplyRadarMappings?: (mappings: RadarMapping[], targetPlatforms: string[]) => Promise<void> | void;
  onAfterAssignPlatforms?: (targetPlatforms: string[]) => void;
  onNotify: (msg: string) => void;
  externalInspectIp?: string;
  singboxSyncKey?: string;
}

// 吸收 Muse 雷达包的 12 个主流跨境国家（含拉美墨西哥 MX / 哥伦比亚 CO）
const COUNTRY_OPTIONS = [
  { code: 'ALL', label: '主流12国（美/日/韩/英/墨/哥等）' },
  { code: 'US', label: '美国 (US)' },
  { code: 'JP', label: '日本 (JP)' },
  { code: 'KR', label: '韩国 (KR)' },
  { code: 'GB', label: '英国 (GB)' },
  { code: 'MX', label: '墨西哥 (MX)' },
  { code: 'CO', label: '哥伦比亚 (CO)' },
  { code: 'SG', label: '新加坡 (SG)' },
  { code: 'DE', label: '德国 (DE)' },
  { code: 'FR', label: '法国 (FR)' },
  { code: 'CA', label: '加拿大 (CA)' },
  { code: 'AU', label: '澳大利亚 (AU)' },
  { code: 'NL', label: '荷兰 (NL)' }
];

type StabilityFilter = 'all' | 'stable' | 'observing' | 'crowded' | 'gone';

export const PurityAndVpnGatePanel: React.FC<Props> = ({
  accounts,
  defaultUpstreamProxy = 'http://127.0.0.1:7890',
  onAddProxies,
  onApplyRadarMappings,
  onAfterAssignPlatforms,
  onNotify,
  externalInspectIp,
  singboxSyncKey
}) => {
  // ===== 内置 Mihomo 雷达状态 & 持久化配置 =====
  const [radarStatus, setRadarStatus] = useState<MihomoRadarStatus | null>(null);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [remoteUrl, setRemoteUrl] = useState('');
  const [upstreamProxy, setUpstreamProxy] = useState(defaultUpstreamProxy);
  const [startPort, setStartPort] = useState(10801);

  // 筛选门槛
  const [country, setCountry] = useState('ALL');
  const [maxSessions, setMaxSessions] = useState(15);
  const [maxRiskScore, setMaxRiskScore] = useState(45);
  const [onlyResidential, setOnlyResidential] = useState(true);

  // 定时巡检
  const [patrolEnabled, setPatrolEnabled] = useState(false);
  const [patrolIntervalMin, setPatrolIntervalMin] = useState(30);
  const [patrolling, setPatrolling] = useState(false);

  // 扫描结果 & 四档过滤 & 勾选
  const [busyMode, setBusyMode] = useState<'idle' | 'oneclick' | 'scan' | 'start' | 'verify'>('idle');
  const [scanResult, setScanResult] = useState<VpnGateScanResult | null>(null);
  const [stabFilter, setStabFilter] = useState<StabilityFilter>('all');
  const [selectedIds, setSelectedIds] = useState<Record<string, boolean>>({});
  const [targetPlatforms, setTargetPlatforms] = useState<string[]>(['TikTok']);
  const [tunnelDiagnosis, setTunnelDiagnosis] = useState('');

  // ===== 内嵌 XBuding 工作台 =====
  const [showEmbeddedWeb, setShowEmbeddedWeb] = useState(false);
  const [xbudingUrl, setXbudingUrl] = useState('https://ip.xbuding.com/proxies');
  const [manualIp, setManualIp] = useState('');
  const [manualLoading, setManualLoading] = useState(false);
  const [manualReport, setManualReport] = useState<IpPurityReport | null>(null);

  useEffect(() => {
    if (!singboxSyncKey) return;
    window.aihub?.radarGetStatus?.().then((st) => {
      if (st) setRadarStatus(st);
    });
  }, [singboxSyncKey]);

  useEffect(() => {
    window.aihub?.radarGetStatus?.().then((st) => {
      if (!st) return;
      setRadarStatus(st);
      if (st.config) {
        if (st.config.remoteUrl) setRemoteUrl(st.config.remoteUrl);
        if (st.config.upstreamProxyUrl) setUpstreamProxy(st.config.upstreamProxyUrl);
        if (st.config.startPort) setStartPort(st.config.startPort);
        if (st.config.maxSessions) setMaxSessions(st.config.maxSessions);
        if (st.config.maxRiskScore) setMaxRiskScore(st.config.maxRiskScore);
        if (typeof st.config.onlyResidential === 'boolean') setOnlyResidential(st.config.onlyResidential);
        if (typeof st.config.patrolEnabled === 'boolean') setPatrolEnabled(st.config.patrolEnabled);
        if (st.config.patrolIntervalMin) setPatrolIntervalMin(st.config.patrolIntervalMin);
        if (Array.isArray(st.config.targetPlatforms) && st.config.targetPlatforms.length > 0) {
          setTargetPlatforms(st.config.targetPlatforms);
        }
      }
      // 自动恢复持久化的固定家宽池（切页面、重启软件都不丢，无需重新检索！）
      if (st.pool && Array.isArray(st.pool.nodes) && st.pool.nodes.length > 0) {
        setScanResult({ ...st.pool, ok: true });
        const initSel: Record<string, boolean> = {};
        st.pool.nodes.forEach((n) => {
          if (n.pinned || n.recommended) initSel[n.id] = true;
        });
        setSelectedIds(initSel);
      }
    });
  }, []);

  useEffect(() => {
    if (externalInspectIp) {
      setManualIp(externalInspectIp);
      setXbudingUrl(`https://ip.xbuding.com/?ip=${encodeURIComponent(externalInspectIp)}`);
      setShowAdvanced(true);
      setShowEmbeddedWeb(true);
      handleManualPurityCheck(externalInspectIp);
    }
  }, [externalInspectIp]);

  // 优先展示海外核心平台（TikTok / 谷歌邮箱 / YouTube / X / Muse），其它排后
  const availablePlatforms = useMemo(() => {
    const counts = new Map<string, number>();
    accounts.forEach((a) => counts.set(a.platform, (counts.get(a.platform) || 0) + 1));
    const priority = ['TikTok', '谷歌邮箱', 'YouTube', 'X (推特)', 'Muse', 'ChatGPT', 'Gemini', 'Claude'];
    return Array.from(counts.entries()).sort((a, b) => {
      const ia = priority.indexOf(a[0]);
      const ib = priority.indexOf(b[0]);
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return b[1] - a[1];
    });
  }, [accounts]);

  const toggleTargetPlatform = (pf: string) => {
    setTargetPlatforms((prev) => {
      const next = prev.includes(pf) ? prev.filter((x) => x !== pf) : [...prev, pf];
      window.aihub?.radarSaveConfig?.({ targetPlatforms: next });
      return next;
    });
  };

  // 执行固定池排查与优胜劣汰（符合的留下，不符合的淘汰并自动补新；若有远程链接且指定同步远程则拉远程）
  const runScan = async (source: 'auto' | 'vpngate' | 'remote') => {
    const useRemote = source === 'remote' || (source === 'auto' && Boolean(remoteUrl.trim()));
    if (useRemote) {
      return (await window.aihub?.radarSyncRemote?.({
        url: remoteUrl.trim(),
        upstreamProxyUrl: upstreamProxy.trim(),
        countries: country === 'ALL' ? [] : [country],
        maxSessions,
        maxRiskScore,
        onlyResidential,
        scanLimit: 15
      })) || null;
    }
    // 默认走「固定池排查 + 优胜劣汰更替」：符合条件的原样留用，不合格/掉线的自动换新
    if (window.aihub?.radarRefreshPool) {
      return (await window.aihub.radarRefreshPool({
        upstreamProxyUrl: upstreamProxy.trim(),
        countries: country === 'ALL' ? [] : [country],
        maxSessions,
        maxRiskScore,
        onlyResidential,
        targetSize: 8
      })) || null;
    }
    return (await window.aihub?.scanVpnGate?.({
      upstreamProxyUrl: upstreamProxy.trim(),
      countries: country === 'ALL' ? [] : [country],
      maxSessions,
      maxRiskScore,
      onlyResidential,
      tcpOnly: true,
      scanLimit: 12
    })) || null;
  };

  // ⚡ 极简核心：一键雷达抓纯净家宽 → 启动内置 Mihomo → 自动分配给所选平台（如 TikTok）
  const handleOneClickRadarAndAssign = async () => {
    if (busyMode !== 'idle') return;
    if (targetPlatforms.length === 0) {
      onNotify('请先点选至少 1 个目标软件（例如 TikTok）');
      return;
    }
    setBusyMode('oneclick');
    try {
      const res = await runScan('auto');
      if (!res || !res.ok) {
        onNotify(res?.error || '雷达扫描失败，请确认前置代理（如 7890）已开启');
        return;
      }
      setScanResult(res);
      setStabFilter('all');

      const nodes = res.nodes || [];
      // 自动挑选纯净低并发且可拉起端口的节点（严格优先 TK:推荐 + 无滥用记录 + 握手通）
      const launchable = nodes.filter((n) => n.ovpnBase64 || n.directProxyUrl);
      let picks = launchable.filter((n) => n.recommended);
      if (picks.length === 0) {
        picks = launchable.filter(
          (n) =>
            n.stability !== 'crowded' &&
            !n.purity?.flags?.isAbuser &&
            n.purity?.businessFit?.tiktok?.status !== 'bad' &&
            (n.purity?.riskScore ?? 99) <= maxRiskScore
        );
      }

      const nextSel: Record<string, boolean> = {};
      picks.forEach((n) => { nextSel[n.id] = true; });
      setSelectedIds(nextSel);

      if (picks.length === 0) {
        onNotify(
          `雷达已扫完（拦掉 ${res.filteredOutCrowded ?? 0} 条拥挤 IP），当前没有同时满足「风险≤${maxRiskScore} + 低并发」的节点，可在下方手动放宽门槛挑选`
        );
        return;
      }

      // 按目标平台账号数决定最多启动多少个端口（至少启动 picks 里的前 6 条，够用且省内存）
      const targetAccCount = accounts.filter((a) => targetPlatforms.includes(a.platform)).length;
      const chosen = picks.slice(0, Math.max(targetAccCount || 3, Math.min(picks.length, 6)));

      const startRes = await window.aihub?.radarStartMihomo?.({
        nodes: chosen,
        startPort,
        upstreamProxyUrl: upstreamProxy.trim()
      });
      if (startRes?.status) setRadarStatus(startRes.status);
      setTunnelDiagnosis(startRes?.diagnosis || '');
      if (!startRes?.ok) {
        onNotify(startRes?.error || '内置家宽引擎启动失败');
        return;
      }
      const goodMappings = startRes.verifiedMappings || [];
      if (goodMappings.length === 0) {
        onNotify(startRes.diagnosis || '家宽隧道均未通过真实连通实测，未修改你的账号代理（请查看红色诊断提示）');
        return;
      }
      if (onApplyRadarMappings) {
        await onApplyRadarMappings(goodMappings, targetPlatforms);
        onAfterAssignPlatforms?.(targetPlatforms);
      }
    } finally {
      setBusyMode('idle');
    }
  };

  // 仅扫描预览（不立即覆盖现有绑定）
  const handleScanOnly = async (source: 'auto' | 'vpngate' | 'remote') => {
    if (busyMode !== 'idle') return;
    setBusyMode('scan');
    try {
      const res = await runScan(source);
      if (!res || !res.ok) {
        onNotify(res?.error || '扫描失败');
        return;
      }
      setScanResult(res);
      setStabFilter('all');
      const nextSel: Record<string, boolean> = {};
      (res.nodes || []).forEach((n) => {
        if (n.pinned || n.recommended) nextSel[n.id] = true;
      });
      setSelectedIds(nextSel);
      const d = res.diff || res.lastDiff;
      if (d) {
        onNotify(
          `固定池排查完成：符合留用 ${d.keptCount} 条 · 新补入 ${d.addedCount} 条 · 淘汰更替 ${d.removedCount} 条`
        );
      } else {
        const st = res.stabilityCounts;
        onNotify(
          `雷达扫描完成：长期稳定 ${st?.stable ?? 0} · 观察中 ${st?.observing ?? 0} · 拥挤预警 ${st?.crowded ?? 0}`
        );
      }
    } finally {
      setBusyMode('idle');
    }
  };

  const handleTogglePin = async (id: string) => {
    const res = await window.aihub?.radarTogglePin?.({ id });
    if (res?.ok && res.pool) {
      setScanResult({ ...res.pool, ok: true });
    }
  };

  const handleRemovePoolNode = async (id: string, ip: string) => {
    const res = await window.aihub?.radarRemovePoolNode?.({ id });
    if (res?.ok && res.pool) {
      setScanResult({ ...res.pool, ok: true });
      setSelectedIds((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
      onNotify(`已从固定池移出 ${ip}`);
    }
  };

  const selectedNodes = useMemo(
    () => (scanResult?.nodes || []).filter((n) => selectedIds[n.id]),
    [scanResult, selectedIds]
  );

  const visibleNodes = useMemo(() => {
    const list = scanResult?.nodes || [];
    if (stabFilter === 'all') return list;
    if (stabFilter === 'gone') return [];
    return list.filter((n) => n.stability === stabFilter);
  }, [scanResult, stabFilter]);

  const handleStartSelected = async (assignToTargets: boolean) => {
    if (!window.aihub?.radarStartMihomo || selectedNodes.length === 0) return;
    setBusyMode('start');
    try {
      const res = await window.aihub.radarStartMihomo({
        nodes: selectedNodes,
        startPort,
        upstreamProxyUrl: upstreamProxy.trim()
      });
      if (res.status) setRadarStatus(res.status);
      setTunnelDiagnosis(res.diagnosis || '');
      if (!res.ok) {
        onNotify(res.error || '内置家宽引擎启动失败');
        return;
      }
      const goodMappings = res.verifiedMappings || [];
      if (goodMappings.length === 0) {
        onNotify(res.diagnosis || '所选节点均未通过真实连通实测，已跳过绑定以免账号断网（请看上方红色诊断）');
        return;
      }
      if (onApplyRadarMappings) {
        await onApplyRadarMappings(goodMappings, assignToTargets ? targetPlatforms : []);
        if (assignToTargets) onAfterAssignPlatforms?.(targetPlatforms);
      } else {
        onAddProxies(
          goodMappings.map((m) => ({
            id: m.id,
            label: m.label,
            protocol: m.protocol,
            proxyUrl: m.proxyUrl,
            region: m.region,
            countryCode: m.countryCode,
            status: 'untested',
            source: 'port-range'
          }))
        );
      }
    } finally {
      setBusyMode('idle');
    }
  };

  const handleVerifyActivePorts = async () => {
    if (!window.aihub?.radarVerifyMappings || busyMode !== 'idle') return;
    setBusyMode('verify');
    try {
      const res = await window.aihub.radarVerifyMappings();
      if (res.status) setRadarStatus(res.status);
      setTunnelDiagnosis(res.diagnosis || '');
      const okCnt = (res.verifiedMappings || []).length;
      const totCnt = (res.mappings || []).length;
      onNotify(
        okCnt > 0
          ? `实测完成：${okCnt}/${totCnt} 条家宽端口真实连通可用`
          : res.diagnosis || `实测完成：0/${totCnt} 条连通，请检查前置代理`
      );
    } finally {
      setBusyMode('idle');
    }
  };

  const handleStopRadarEngine = async () => {
    const res = await window.aihub?.radarStopMihomo?.();
    if (res?.status) setRadarStatus(res.status);
    onNotify('已停止内置 Mihomo 家宽引擎');
  };

  const handleTogglePatrol = async (enabled: boolean, intervalMin = patrolIntervalMin) => {
    setPatrolEnabled(enabled);
    setPatrolIntervalMin(intervalMin);
    const res = await window.aihub?.radarSaveConfig?.({
      patrolEnabled: enabled,
      patrolIntervalMin: intervalMin,
      maxSessions,
      maxRiskScore,
      onlyResidential,
      upstreamProxyUrl: upstreamProxy.trim()
    });
    if (res?.status) setRadarStatus(res.status);
    onNotify(enabled ? `已开启定时巡检（每 ${intervalMin} 分钟自动查掉线与纯净度）` : '已关闭定时巡检');
  };

  const handlePatrolNow = async () => {
    if (!window.aihub?.radarPatrolNow) return;
    setPatrolling(true);
    try {
      const res = await window.aihub.radarPatrolNow();
      if (res.status) setRadarStatus(res.status);
      onNotify(res.summary || res.error || '巡检完成');
    } finally {
      setPatrolling(false);
    }
  };

  const handleManualPurityCheck = async (targetIp?: string) => {
    if (!window.aihub?.checkIpPurity) return;
    const ipStr = (targetIp ?? manualIp).trim();
    setManualLoading(true);
    try {
      const rep = await window.aihub.checkIpPurity({ ip: ipStr || undefined, forceRefresh: true });
      setManualReport(rep);
      if (rep.ok && rep.ip) {
        setXbudingUrl(`https://ip.xbuding.com/ip/${encodeURIComponent(rep.ip)}`);
      } else {
        onNotify(rep.error || '纯净度检测失败');
      }
    } finally {
      setManualLoading(false);
    }
  };

  const renderStabilityBadge = (n: VpnGateNodeItem) => {
    const st = n.stability || 'observing';
    const cls = st === 'stable' ? 'fast' : st === 'crowded' || st === 'gone' ? 'slow' : 'mid';
    const text = n.stabilityLabel || (st === 'stable' ? '长期稳定' : st === 'crowded' ? '拥挤风险' : '观察中');
    return (
      <span className={`latency-tag ${cls}`} title={`首次发现：${n.firstSeen || '今天'}，已连续在线 ${n.consecutiveDays || 1} 天`}>
        {text}
      </span>
    );
  };

  const renderRiskBadge = (rep: IpPurityReport | null) => {
    if (!rep || !rep.ok) return <span className="latency-tag mid">未测</span>;
    const risk = rep.riskScore ?? 50;
    const cls = risk <= 30 ? 'fast' : risk < 60 ? 'mid' : 'slow';
    const typeLabel = rep.isResidential ? '家宽' : rep.ipType === 'datacenter' ? '机房' : rep.ipType || '未知';
    return (
      <span className={`latency-tag ${cls}`}>
        风险{risk}·{typeLabel}
        {rep.isNative ? '·原生' : ''}
      </span>
    );
  };

  const counts = scanResult?.stabilityCounts || { stable: 0, observing: 0, crowded: 0, gone: 0 };

  return (
    <div
      className="card"
      style={{
        marginBottom: 14,
        display: 'flex',
        flexDirection: 'column',
        gap: 11,
        borderColor: radarStatus?.running ? 'var(--success)' : 'var(--border)'
      }}
    >
      {/* 1. 极简顶栏：状态 + 定时巡检 + 高级面板开关 */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
          <div
            style={{
              width: 34,
              height: 34,
              borderRadius: 10,
              background: radarStatus?.running ? 'var(--success-soft)' : 'var(--accent-soft)',
              color: radarStatus?.running ? 'var(--success)' : 'var(--accent)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}
          >
            <Radar size={18} />
          </div>
          <div>
            <div style={{ fontWeight: 800, fontSize: 14, display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
              <span>纯净家宽雷达</span>
              <span className={`latency-tag ${radarStatus?.running ? 'fast' : radarStatus?.installed ? 'mid' : 'slow'}`}>
                <Cpu size={10} style={{ display: 'inline', marginRight: 3, verticalAlign: -1 }} />
                {radarStatus?.running
                  ? `运行中 · ${radarStatus.mappings.length} 条家宽端口`
                  : radarStatus?.installed
                    ? '内置引擎已就绪'
                    : '缺少内核'}
              </span>
              {remoteUrl.trim() && <span className="latency-tag fast">已绑定云端代理池</span>}
            </div>
            <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginTop: 1 }}>
              家宽池持久固定（切页/重启不丢）→ 排查时符合的稳稳留用、掉线或变脏自动更替 → 一键静默分配端口并同步指纹。
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          <label
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 5,
              fontSize: 11.5,
              padding: '4px 9px',
              borderRadius: 8,
              background: patrolEnabled ? 'var(--success-soft)' : 'var(--bg-panel-2)',
              border: '1px solid var(--border)',
              cursor: 'pointer'
            }}
            title="开启后后台定时检查家宽掉线、国家漂移与 XBuding 风险分"
          >
            <input
              type="checkbox"
              checked={patrolEnabled}
              onChange={(e) => handleTogglePatrol(e.target.checked, patrolIntervalMin)}
            />
            <Clock size={12} />
            <span>定时巡检 ({patrolIntervalMin}分)</span>
          </label>
          <button className="btn btn-sm" onClick={handlePatrolNow} disabled={patrolling}>
            <Activity size={12} /> {patrolling ? '巡检中...' : '立即巡检'}
          </button>
          {radarStatus?.running && (
            <button className="btn btn-danger btn-sm" onClick={handleStopRadarEngine}>
              <Square size={11} /> 停止引擎
            </button>
          )}
          <button className="btn btn-sm" onClick={() => setShowAdvanced((v) => !v)}>
            <Settings2 size={12} /> 高级 / XBuding {showAdvanced ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
          </button>
        </div>
      </div>

      {/* 2. 核心极简一行操作：选软件 + 选国家 + ⚡ 一键抓取并分配 */}
      <div
        style={{
          padding: '10px 12px',
          borderRadius: 10,
          background: 'var(--bg-panel-2)',
          border: '1px solid var(--border)',
          display: 'flex',
          flexDirection: 'column',
          gap: 9
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-secondary)' }}>分配给：</span>
          {availablePlatforms.slice(0, 8).map(([pf, cnt]) => {
            const active = targetPlatforms.includes(pf);
            return (
              <button
                key={pf}
                className={`filter-pill ${active ? 'active' : ''}`}
                style={{ flex: 'none', padding: '3px 9px', fontSize: 11.5 }}
                onClick={() => toggleTargetPlatform(pf)}
              >
                {pf} ({cnt})
              </button>
            );
          })}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <select
            className="select"
            value={country}
            onChange={(e) => setCountry(e.target.value)}
            style={{ width: 225, fontSize: 12 }}
          >
            {COUNTRY_OPTIONS.map((c) => (
              <option key={c.code} value={c.code}>
                {c.label}
              </option>
            ))}
          </select>

          <button
            className="btn btn-primary"
            style={{ fontWeight: 800, padding: '6px 14px', fontSize: 12.5 }}
            disabled={busyMode !== 'idle'}
            onClick={handleOneClickRadarAndAssign}
          >
            <Zap size={14} />
            {busyMode === 'oneclick' ? '正在排查更替并分配...' : '一键排查更替并分配'}
          </button>

          <button
            className="btn btn-sm"
            disabled={busyMode !== 'idle'}
            onClick={() => handleScanOnly('auto')}
            title="排查当前固定池：合格的留下，掉线/拥挤/高风险的自动淘汰并补新家宽"
          >
            <RefreshCw size={12} className={busyMode === 'scan' ? 'spin' : ''} />
            {busyMode === 'scan' ? '排查更替中...' : '排查固定池（优胜劣汰）'}
          </button>

          {radarStatus?.config?.lastPatrolSummary && (
            <span style={{ fontSize: 11, color: 'var(--text-muted)', marginLeft: 'auto' }}>
              最近巡检：{radarStatus.config.lastPatrolSummary}
            </span>
          )}
        </div>

        {/* 多国智能跳板联动状态条（内置 sing-box 启动后自动按国家就近配对跳板，彻底摆脱外部 Clash 单节点切换影响） */}
        {(radarStatus?.geoJumpCountries || []).length > 0 ? (
          <div
            style={{
              padding: '6px 10px',
              borderRadius: 8,
              background: 'var(--success-soft)',
              border: '1px solid var(--success)',
              fontSize: 11.5,
              color: 'var(--text-primary)',
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              flexWrap: 'wrap'
            }}
          >
            <Globe size={13} color="var(--success)" />
            <strong style={{ color: 'var(--success)' }}>多国智能跳板已生效</strong>
            <span>
              已自动就近配对 <strong>{(radarStatus?.geoJumpCountries || []).join(' / ')}</strong> 共 {radarStatus?.geoJumpCountries?.length} 国跳板（美走美、日韩走日、欧走欧/新 · 外部 Clash 随便切节点或关闭都不影响千机阁家宽）
            </span>
          </div>
        ) : (
          <div
            style={{
              padding: '5px 9px',
              borderRadius: 8,
              background: 'var(--bg-card)',
              border: '1px dashed var(--border)',
              fontSize: 11,
              color: 'var(--text-muted)'
            }}
          >
            💡 当前走单路前置代理（{upstreamProxy}）。在下方「智能订阅」粘贴你的 iKuuu 订阅并启动内置 sing-box 后，雷达将自动按国家就近配对多路跳板（美走美、日韩走日），美/日/韩多国家宽同时稳连、不受外部 Clash 切换影响。
          </div>
        )}

        {/* 红色真实诊断提示（当 OpenVPN 隧道实测超时时给出精准原因） */}
        {tunnelDiagnosis && (
          <div
            style={{
              padding: '9px 11px',
              borderRadius: 9,
              background: 'rgba(220, 38, 38, 0.09)',
              border: '1px solid rgba(220, 38, 38, 0.35)',
              color: 'var(--danger)',
              fontSize: 11.5,
              lineHeight: 1.55,
              display: 'flex',
              alignItems: 'flex-start',
              gap: 7
            }}
          >
            <AlertTriangle size={15} style={{ flexShrink: 0, marginTop: 2 }} />
            <div>{tunnelDiagnosis}</div>
          </div>
        )}

        {/* 当前已映射的家宽本地端口实测状态条（只标绿真正测通的端口，绝不虚报） */}
        {radarStatus?.running && (radarStatus.mappings || []).length > 0 && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', paddingTop: 4, borderTop: '1px dashed var(--border)' }}>
            <span style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--text-secondary)' }}>本地家宽端口实测：</span>
            {radarStatus.mappings.map((m) => {
              const isOk = m.verified === true;
              const isFail = m.verified === false;
              return (
                <button
                  key={m.id}
                  className="btn btn-sm"
                  style={{
                    fontSize: 11,
                    padding: '2px 8px',
                    background: isOk ? 'var(--success-soft)' : isFail ? 'rgba(220,38,38,0.1)' : 'var(--bg-card)',
                    borderColor: isOk ? 'var(--success)' : isFail ? 'var(--danger)' : 'var(--border)',
                    color: 'var(--text-primary)',
                    userSelect: 'text'
                  }}
                  title={isFail ? `实测失败：${m.verifyError || '握手超时'}` : `点击复制 ${m.proxyUrl}`}
                  onClick={async () => {
                    await window.aihub?.copyText(m.proxyUrl);
                    onNotify(`已复制：${m.proxyUrl}`);
                  }}
                >
                  <Copy size={10} />
                  <span style={{ fontFamily: 'monospace', fontWeight: 700 }}>{m.proxyUrl}</span>
                  <span style={{ color: isOk ? 'var(--success)' : isFail ? 'var(--danger)' : 'var(--text-muted)' }}>
                    {isOk
                      ? `✅ ${m.verifiedCountry || m.countryCode} ${m.verifiedIp || m.exitIp} (${m.latencyMs}ms)${m.jumpCountry ? ` · 跳板:${m.jumpCountry}` : ''}`
                      : isFail
                        ? `❌ ${m.verifyError || '握手超时'}`
                        : `→ ${m.countryCode} ${m.exitIp}`}
                  </span>
                </button>
              );
            })}
            <button
              className="btn btn-sm"
              style={{ fontSize: 11, padding: '2px 8px' }}
              disabled={busyMode !== 'idle'}
              onClick={handleVerifyActivePorts}
            >
              <Activity size={11} /> {busyMode === 'verify' ? '实测中...' : '一键实测连通'}
            </button>
          </div>
        )}
      </div>

      {/* 3. 固定家宽池四档看板与候选列表（切页面/重启均保留，支持锁定与优胜劣汰） */}
      {scanResult && scanResult.ok && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {(scanResult.diff || scanResult.lastDiff) && (() => {
            const d = (scanResult.diff || scanResult.lastDiff)!;
            return (
              <div
                style={{
                  fontSize: 11.5,
                  padding: '6px 10px',
                  borderRadius: 8,
                  background: 'var(--bg-panel-2)',
                  border: '1px solid var(--border)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: 6
                }}
              >
                <span>
                  固定池已持久化：
                  <strong style={{ color: 'var(--success)' }}> 留用 {d.keptCount} 条</strong> ·
                  <strong style={{ color: 'var(--accent)' }}> 新补入 {d.addedCount} 条</strong> ·
                  <strong style={{ color: d.removedCount > 0 ? 'var(--danger)' : 'var(--text-muted)' }}>
                    {' '}淘汰更替 {d.removedCount} 条
                  </strong>
                  {d.removedReasons?.length > 0 && (
                    <span style={{ color: 'var(--text-muted)', marginLeft: 6 }}>
                      （已淘汰：{d.removedReasons.slice(0, 3).join('；')}）
                    </span>
                  )}
                </span>
                {scanResult.updatedAt ? (
                  <span style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
                    更新于 {new Date(scanResult.updatedAt).toLocaleTimeString('zh-CN')}
                  </span>
                ) : null}
              </div>
            );
          })()}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
            <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', alignItems: 'center' }}>
              <button
                className={`filter-pill ${stabFilter === 'all' ? 'active' : ''}`}
                style={{ flex: 'none', padding: '3px 9px', fontSize: 11.5 }}
                onClick={() => setStabFilter('all')}
              >
                全部 ({(scanResult.nodes || []).length})
              </button>
              <button
                className={`filter-pill ${stabFilter === 'stable' ? 'active' : ''}`}
                style={{ flex: 'none', padding: '3px 9px', fontSize: 11.5 }}
                onClick={() => setStabFilter('stable')}
                title="连续在线 ≥3 天 + 低并发 + XBuding 纯净家宽"
              >
                🟢 长期稳定 ({counts.stable})
              </button>
              <button
                className={`filter-pill ${stabFilter === 'observing' ? 'active' : ''}`}
                style={{ flex: 'none', padding: '3px 9px', fontSize: 11.5 }}
                onClick={() => setStabFilter('observing')}
                title="新发现家宽，每天自动累积在线天数，满 3 天自动晋升长期稳定"
              >
                🔵 观察中 ({counts.observing})
              </button>
              <button
                className={`filter-pill ${stabFilter === 'crowded' ? 'active' : ''}`}
                style={{ flex: 'none', padding: '3px 9px', fontSize: 11.5 }}
                onClick={() => setStabFilter('crowded')}
                title="会话超标、单日翻倍或速度腰斩"
              >
                🟠 拥挤风险 ({counts.crowded})
              </button>
              <button
                className={`filter-pill ${stabFilter === 'gone' ? 'active' : ''}`}
                style={{ flex: 'none', padding: '3px 9px', fontSize: 11.5 }}
                onClick={() => setStabFilter('gone')}
                title="历史记录里今天已从官方列表消失的节点"
              >
                🔴 已掉线 ({counts.gone})
              </button>
              {(scanResult.filteredOutCrowded ?? 0) > 0 && (
                <span style={{ fontSize: 11, color: 'var(--danger)', marginLeft: 4 }}>
                  已自动拦截高并发 {scanResult.filteredOutCrowded} 条
                </span>
              )}
            </div>

            {stabFilter !== 'gone' && (
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  className="btn btn-primary btn-sm"
                  disabled={busyMode !== 'idle' || selectedNodes.length === 0}
                  onClick={() => handleStartSelected(true)}
                >
                  <Play size={12} /> 应用所选 ({selectedNodes.length}) 到目标软件
                </button>
                <button
                  className="btn btn-sm"
                  disabled={busyMode !== 'idle' || selectedNodes.length === 0}
                  onClick={() => handleStartSelected(false)}
                >
                  仅入池
                </button>
              </div>
            )}
          </div>

          {stabFilter === 'gone' ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 5, maxHeight: 220, overflowY: 'auto' }}>
              {(scanResult.gone || []).length === 0 ? (
                <div style={{ fontSize: 12, color: 'var(--text-muted)', padding: '8px 4px' }}>暂无掉线历史记录。</div>
              ) : (
                (scanResult.gone || []).map((g, idx) => (
                  <div
                    key={`${g.ip}-${idx}`}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      padding: '6px 10px',
                      borderRadius: 8,
                      background: 'var(--bg-panel-2)',
                      border: '1px solid rgba(220,38,38,0.3)',
                      fontSize: 11.5
                    }}
                  >
                    <span>
                      <strong>{g.countryShort || '--'}</strong>{' '}
                      <span style={{ fontFamily: 'monospace' }}>{g.ip}</span> · {g.isp || g.hostName}
                    </span>
                    <span style={{ color: 'var(--danger)' }}>
                      已掉线（最后在线：{g.lastSeen}，曾连 {g.consecutiveDays} 天）
                    </span>
                  </div>
                ))
              )}
            </div>
          ) : visibleNodes.length === 0 ? (
            <div style={{ fontSize: 12, color: 'var(--text-muted)', padding: '8px 4px' }}>
              当前档位暂无节点（新节点连续扫描满 3 天会自动进入「长期稳定」档）。
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 260, overflowY: 'auto' }}>
              {visibleNodes.map((n) => {
                const checked = Boolean(selectedIds[n.id]);
                const highRisk = (n.purity?.riskScore ?? 0) >= 60 || n.stability === 'crowded';
                return (
                  <div
                    key={n.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 8,
                      padding: '7px 10px',
                      borderRadius: 9,
                      background: 'var(--bg-panel-2)',
                      border: `1px solid ${highRisk ? 'rgba(220,38,38,0.35)' : n.recommended ? 'var(--success)' : 'var(--border)'}`
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0, flex: 1 }}>
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) => setSelectedIds((prev) => ({ ...prev, [n.id]: e.target.checked }))}
                      />
                      <div style={{ minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', fontSize: 12, fontWeight: 700 }}>
                          {n.pinned && (
                            <span style={{ fontSize: 10, padding: '1px 5px', borderRadius: 4, background: 'var(--accent-soft)', color: 'var(--accent)' }}>
                              已锁定
                            </span>
                          )}
                          {n.poolStatus === 'added' && (
                            <span style={{ fontSize: 10, padding: '1px 5px', borderRadius: 4, background: 'var(--success-soft)', color: 'var(--success)' }}>
                              新补入
                            </span>
                          )}
                          {n.poolStatus === 'kept' && !n.pinned && (
                            <span style={{ fontSize: 10, padding: '1px 5px', borderRadius: 4, background: 'var(--bg-card)', border: '1px solid var(--border)', color: 'var(--text-secondary)' }}>
                              留用
                            </span>
                          )}
                          <span style={{ color: 'var(--accent)' }}>{n.countryShort}</span>
                          <span style={{ fontFamily: 'monospace', userSelect: 'text', cursor: 'text' }}>{n.ip}</span>
                          {n.handshakeOk && (
                            <span
                              className="latency-tag fast"
                              title={n.jumpLabel ? `已通过 ${n.jumpLabel} 实测握手通` : '已通过真实 OpenVPN 握手探测，可直接拉起隧道'}
                            >
                              ⚡ 握手通{n.handshakeMs ? ` ${n.handshakeMs}ms` : ''}{n.jumpCountry ? `·跳板${n.jumpCountry}` : ''}
                            </span>
                          )}
                          {renderStabilityBadge(n)}
                          <span className={`latency-tag ${n.sessions <= 5 ? 'fast' : n.sessions <= 15 ? 'mid' : 'slow'}`}>
                            <Users size={10} style={{ display: 'inline', marginRight: 2, verticalAlign: -1 }} />
                            {n.sessions}人
                          </span>
                          {renderRiskBadge(n.purity)}
                          {n.purity?.businessFit?.tiktok && (
                            <span
                              className={`latency-tag ${n.purity.businessFit.tiktok.status === 'good' ? 'fast' : n.purity.businessFit.tiktok.status === 'bad' ? 'slow' : 'mid'}`}
                            >
                              TK:{n.purity.businessFit.tiktok.status === 'good' ? '推荐' : n.purity.businessFit.tiktok.status === 'bad' ? '慎用' : '一般'}
                            </span>
                          )}
                          {n.recommended && (
                            <span style={{ fontSize: 10.5, color: 'var(--success)', display: 'inline-flex', alignItems: 'center', gap: 2 }}>
                              <CheckCircle2 size={11} /> 推荐
                            </span>
                          )}
                        </div>
                        <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                          <span>{n.purity?.isp || n.operator || '未知运营商'}</span>
                          {n.speedMbps > 0 && <span>{n.speedMbps} Mbps</span>}
                          {n.warnings.length > 0 && (
                            <span style={{ color: highRisk ? 'var(--danger)' : '#d97706', display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                              <AlertTriangle size={11} /> {n.warnings.slice(0, 2).join(' · ')}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div style={{ display: 'flex', gap: 5, flexShrink: 0 }}>
                      <button
                        className={`btn btn-sm ${n.pinned ? 'btn-primary' : ''}`}
                        style={{ fontSize: 11 }}
                        title={n.pinned ? '已锁定：排查时只要未掉线就会保留' : '锁定此 IP，排查优胜劣汰时优先保留'}
                        onClick={() => handleTogglePin(n.id)}
                      >
                        <Pin size={11} /> {n.pinned ? '已锁' : '锁定'}
                      </button>
                      <button
                        className="btn btn-sm"
                        style={{ fontSize: 11 }}
                        title="复制此节点出口 IP"
                        onClick={async () => {
                          await window.aihub?.copyText(n.ip);
                          onNotify(`已复制 IP：${n.ip}（注意：OpenVPN 家宽需点「应用所选」或「仅入池」转成本机 10801+ 端口后才能给窗口使用）`);
                        }}
                      >
                        <Copy size={11} /> 复制
                      </button>
                      <button
                        className="btn btn-sm"
                        style={{ fontSize: 11 }}
                        onClick={() => {
                          setManualIp(n.ip);
                          setManualReport(n.purity);
                          setXbudingUrl(`https://ip.xbuding.com/ip/${encodeURIComponent(n.ip)}`);
                          setShowAdvanced(true);
                          setShowEmbeddedWeb(true);
                        }}
                      >
                        详查
                      </button>
                      <button
                        className="mini-icon-btn"
                        title="从固定池移出此 IP"
                        onClick={() => handleRemovePoolNode(n.id, n.ip)}
                      >
                        <Trash2 size={12} color="var(--danger)" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* 4. 折叠区：高级阈值 + 本地 .ovpn 导入 + Muse 空间链接 + 内嵌 XBuding 工作台 */}
      {showAdvanced && (
        <div
          style={{
            borderTop: '1px dashed var(--border)',
            paddingTop: 11,
            display: 'flex',
            flexDirection: 'column',
            gap: 11
          }}
        >
          {/* 门槛与巡检设置 */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1.45fr 0.9fr auto', gap: 8, alignItems: 'end' }}>
            <div>
              <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 3 }}>最大同时在线人数</div>
              <select
                className="select"
                value={maxSessions}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setMaxSessions(v);
                  window.aihub?.radarSaveConfig?.({ maxSessions: v });
                }}
                style={{ fontSize: 11.5 }}
              >
                <option value={5}>≤ 5 人（极低并发）</option>
                <option value={10}>≤ 10 人</option>
                <option value={15}>≤ 15 人（推荐）</option>
                <option value={30}>≤ 30 人</option>
                <option value={50}>≤ 50 人（宽松）</option>
              </select>
            </div>
            <div>
              <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 3 }}>XBuding 最高风险分</div>
              <select
                className="select"
                value={maxRiskScore}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setMaxRiskScore(v);
                  window.aihub?.radarSaveConfig?.({ maxRiskScore: v });
                }}
                style={{ fontSize: 11.5 }}
              >
                <option value={30}>≤ 30 分（极严）</option>
                <option value={45}>≤ 45 分（推荐）</option>
                <option value={65}>≤ 65 分（宽松）</option>
              </select>
            </div>
            <div>
              <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 3 }}>前置代理 / 起始端口</div>
              <div style={{ display: 'flex', gap: 5 }}>
                <input
                  className="input"
                  value={upstreamProxy}
                  onChange={(e) => setUpstreamProxy(e.target.value)}
                  placeholder="http://127.0.0.1:7890"
                  style={{ fontSize: 11.5, flex: 1, minWidth: 130 }}
                />
                <input
                  className="input"
                  type="number"
                  value={startPort}
                  onChange={(e) => setStartPort(Number(e.target.value))}
                  style={{ width: 84, fontSize: 11.5, flexShrink: 0 }}
                />
              </div>
            </div>
            <div>
              <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 3 }}>定时巡检周期</div>
              <select
                className="select"
                value={patrolIntervalMin}
                onChange={(e) => handleTogglePatrol(patrolEnabled, Number(e.target.value))}
                style={{ fontSize: 11.5 }}
              >
                <option value={10}>每 10 分钟</option>
                <option value={15}>每 15 分钟</option>
                <option value={30}>每 30 分钟</option>
                <option value={60}>每 60 分钟</option>
              </select>
            </div>
            <label style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11.5, paddingBottom: 7, cursor: 'pointer', whiteSpace: 'nowrap' }}>
              <input
                type="checkbox"
                checked={onlyResidential}
                onChange={(e) => {
                  setOnlyResidential(e.target.checked);
                  window.aihub?.radarSaveConfig?.({ onlyResidential: e.target.checked });
                }}
              />
              仅看家宽 / ISP IP
            </label>
          </div>

          {/* 团队 / 云端静态住宅 IP 池链接（可选：留空默认走内置雷达；后期公司统一采购住宅 IP 可填内部同步链接） */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
            <div style={{ fontSize: 11.5, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 5 }}>
              <Link2 size={12} color="var(--accent)" /> 团队 / 云端代理池同步链接（可选：留空默认走内置雷达；后期统一分发静态住宅 IP 可直接填此）
            </div>
            <div style={{ display: 'flex', gap: 6 }}>
              <input
                className="input"
                value={remoteUrl}
                onChange={(e) => setRemoteUrl(e.target.value)}
                placeholder="可选：粘贴团队内部住宅 IP 池或云端雷达链接 https://...（支持 JSON / CSV / 每行一条 socks5/http）"
                style={{ fontSize: 11.5, flex: 1 }}
              />
              <button className="btn btn-sm" disabled={busyMode !== 'idle' || !remoteUrl.trim()} onClick={() => handleScanOnly('remote')}>
                同步并体检
              </button>
            </div>
          </div>

          {/* 内嵌 XBuding 纯净度与代理评测工作台 */}
          <div
            style={{
              padding: 10,
              borderRadius: 10,
              background: 'var(--bg-panel-2)',
              border: '1px solid var(--border)',
              display: 'flex',
              flexDirection: 'column',
              gap: 8
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
              <span style={{ fontWeight: 800, fontSize: 12.5, display: 'flex', alignItems: 'center', gap: 6 }}>
                <Globe size={14} color="var(--accent)" />
                内嵌 XBuding 纯净度工作台（ip.xbuding.com/proxies）
              </span>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                <input
                  className="input"
                  value={manualIp}
                  onChange={(e) => setManualIp(e.target.value)}
                  placeholder="输入任意 IP 测纯净度"
                  style={{ width: 175, padding: '3px 8px', fontSize: 11.5 }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleManualPurityCheck();
                  }}
                />
                <button className="btn btn-primary btn-sm" onClick={() => handleManualPurityCheck()} disabled={manualLoading}>
                  <Search size={11} /> {manualLoading ? '检测中...' : '测 IP'}
                </button>
                <button
                  className="btn btn-sm"
                  onClick={() => {
                    setXbudingUrl('https://ip.xbuding.com/proxies');
                    setShowEmbeddedWeb(true);
                  }}
                >
                  住宅代理评测 (/proxies)
                </button>
                <button className="btn btn-sm" onClick={() => setShowEmbeddedWeb((v) => !v)}>
                  {showEmbeddedWeb ? '收起网页' : '展开网页'}
                </button>
                <button className="mini-icon-btn" title="外部浏览器打开" onClick={() => window.aihub?.openExternal(xbudingUrl)}>
                  <ExternalLink size={12} />
                </button>
              </div>
            </div>

            {manualReport && manualReport.ok && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', fontSize: 11.5 }}>
                {(manualReport.riskScore ?? 0) >= 60 ? (
                  <ShieldAlert size={14} color="var(--danger)" />
                ) : (
                  <ShieldCheck size={14} color="var(--success)" />
                )}
                <strong style={{ fontFamily: 'monospace' }}>{manualReport.ip}</strong>
                <span>{manualReport.countryCode} {manualReport.city} · {manualReport.isp}</span>
                {renderRiskBadge(manualReport)}
                {(manualReport.warnings || []).length > 0 && (
                  <span style={{ color: 'var(--danger)', fontWeight: 600 }}>预警：{manualReport.warnings?.join(' / ')}</span>
                )}
              </div>
            )}

            {showEmbeddedWeb && (
              <div style={{ border: '1px solid var(--border)', borderRadius: 9, overflow: 'hidden', background: '#fff', height: 430 }}>
                <webview
                  src={xbudingUrl}
                  partition="persist:xbuding-purity"
                  style={{ width: '100%', height: '100%', display: 'flex' }}
                  allowpopups={'true' as any}
                />
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
