import React, { useState } from 'react';
import { Copy, Globe, Languages, MessageSquareText, Plus, Radar, Send, Shield, Sparkles, X } from 'lucide-react';
import { AccountCategory, AccountItem, IpPurityReport, ProxyNode } from '../types';
import { PLATFORM_PRESETS, PlatformPreset } from '../data/presets';
import { PlatformIcon } from './PlatformIcon';

/* ============ 1. 快捷翻译弹窗 ============ */
export const TranslateModal: React.FC<{
  open: boolean;
  onClose: () => void;
  onNotify: (msg: string) => void;
}> = ({ open, onClose, onNotify }) => {
  const [source, setSource] = useState('');
  const [result, setResult] = useState('');
  const [loading, setLoading] = useState(false);

  if (!open) return null;

  const handleTranslate = async () => {
    if (!source.trim() || !window.aihub) return;
    setLoading(true);
    try {
      const res = await window.aihub.translateText({ text: source, from: 'auto', to: 'auto' });
      if (res.ok) setResult(res.translated || '');
      else onNotify(res.error || '翻译失败');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-box" style={{ width: 620, maxWidth: '92vw' }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <span style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
            <Languages size={16} color="var(--accent)" />
            快捷双语翻译（自动识别中英互译）
          </span>
          <button className="mini-icon-btn" onClick={onClose}>
            <X size={16} />
          </button>
        </div>
        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <textarea
            className="textarea"
            rows={4}
            value={source}
            onChange={(e) => setSource(e.target.value)}
            placeholder="输入中文或英文内容，例如英文提示词、推文或界面文案..."
          />
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button className="btn btn-primary btn-sm" onClick={handleTranslate} disabled={loading}>
              {loading ? '正在翻译...' : '立即翻译'}
            </button>
          </div>
          <textarea
            className="textarea"
            rows={4}
            value={result}
            readOnly
            placeholder="翻译结果会显示在这里..."
          />
        </div>
        <div className="modal-footer">
          <button
            className="btn"
            disabled={!result}
            onClick={() => {
              window.aihub?.copyText(result);
              onNotify('译文已复制到剪贴板');
            }}
          >
            <Copy size={13} /> 复制译文
          </button>
          <button className="btn" onClick={onClose}>
            关闭
          </button>
        </div>
      </div>
    </div>
  );
};

/* ============ 2. 多号同步群聊弹窗 ============ */
export const GroupChatModal: React.FC<{
  open: boolean;
  accounts: AccountItem[];
  onClose: () => void;
  onBroadcast: (accountIds: string[], prompt: string, autoSubmit: boolean) => void;
}> = ({ open, accounts, onClose, onBroadcast }) => {
  const aiAccounts = accounts.filter((a) => a.category === 'ai');
  const [selectedIds, setSelectedIds] = useState<string[]>(() => aiAccounts.slice(0, 3).map((a) => a.id));
  const [prompt, setPrompt] = useState('');
  const [autoSubmit, setAutoSubmit] = useState(false);

  if (!open) return null;

  const toggle = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-box" style={{ width: 640, maxWidth: '92vw' }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <span style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
            <MessageSquareText size={16} color="var(--accent)" />
            多号群聊同步发（同一条问题同时问多个 AI 对比答案）
          </span>
          <button className="mini-icon-btn" onClick={onClose}>
            <X size={16} />
          </button>
        </div>
        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {aiAccounts.map((acc) => {
              const checked = selectedIds.includes(acc.id);
              return (
                <button
                  key={acc.id}
                  className={`btn btn-sm ${checked ? 'btn-primary' : ''}`}
                  onClick={() => toggle(acc.id)}
                >
                  {acc.name}
                </button>
              );
            })}
          </div>
          <textarea
            className="textarea"
            rows={5}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="输入你的问题或提示词，一键同时发送到上面选中的所有 AI 窗口..."
          />
          <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: 'var(--text-secondary)' }}>
            <input type="checkbox" checked={autoSubmit} onChange={(e) => setAutoSubmit(e.target.checked)} />
            <span>填充后自动模拟回车发送</span>
          </label>
        </div>
        <div className="modal-footer">
          <button className="btn" onClick={onClose}>
            取消
          </button>
          <button
            className="btn btn-primary"
            disabled={!prompt.trim() || selectedIds.length === 0}
            onClick={() => {
              onBroadcast(selectedIds, prompt.trim(), autoSubmit);
              setPrompt('');
              onClose();
            }}
          >
            <Send size={13} /> 同步发送到 {selectedIds.length} 个窗口
          </button>
        </div>
      </div>
    </div>
  );
};

/* ============ 3. 新增 / 批量创建独立隔离账号弹窗 ============ */
export const NewAccountModal: React.FC<{
  open: boolean;
  onClose: () => void;
  onCreateAccounts: (payload: {
    name: string;
    platform: string;
    url: string;
    badge: string;
    color: string;
    iconUrl?: string;
    category: AccountCategory;
    count: number;
  }) => void;
}> = ({ open, onClose, onCreateAccounts }) => {
  const [name, setName] = useState('DeepSeek-新号');
  const [platform, setPlatform] = useState('DeepSeek');
  const [url, setUrl] = useState('https://chat.deepseek.com/sign_in');
  const [badge, setBadge] = useState('DS');
  const [color, setColor] = useState('#3b82f6');
  const [iconUrl, setIconUrl] = useState<string>('');
  const [category, setCategory] = useState<AccountCategory>('ai');
  const [count, setCount] = useState(1);
  const [fetchingMeta, setFetchingMeta] = useState(false);
  const [fetchHint, setFetchHint] = useState('');

  if (!open) return null;

  const applyPreset = (p: PlatformPreset) => {
    setName(`${p.name}-新号`);
    setPlatform(p.name);
    setUrl(p.url);
    setBadge(p.badge);
    setColor(p.color);
    setIconUrl('');
    setFetchHint('');
    setCategory(p.category);
  };

  const handleFetchSiteMeta = async () => {
    if (!url.trim() || !window.aihub || fetchingMeta) return;
    setFetchingMeta(true);
    setFetchHint('正在自动识别网站名称与高清图标...');
    try {
      const res = await window.aihub.fetchSiteMeta({ url: url.trim() });
      if (res.ok) {
        if (res.url) setUrl(res.url);
        if (res.name) {
          setPlatform(res.name);
          setName(`${res.name}-1号`);
        }
        if (res.badge) setBadge(res.badge);
        if (res.iconUrl) {
          setIconUrl(res.iconUrl);
          setFetchHint(`已成功拉取「${res.name}」官方图标！`);
        } else {
          setIconUrl('');
          setFetchHint(`已识别站点「${res.name}」，该站未提供公开图标，已生成简称图标`);
        }
      } else {
        setFetchHint(res.error || '拉取失败，请检查网址或网络连接');
      }
    } finally {
      setFetchingMeta(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-box" style={{ width: 660, maxWidth: '92vw' }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <span style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
            <Plus size={16} color="var(--accent)" />
            新建独立隔离账号（支持一键批量开多号）
          </span>
          <button className="mini-icon-btn" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div>
            <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 6 }}>快捷选择常用平台模板</div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {PLATFORM_PRESETS.map((p) => (
                <button
                  key={p.id}
                  className="btn btn-sm"
                  onClick={() => applyPreset(p)}
                  title={p.hint}
                  style={platform === p.name ? { borderColor: 'var(--accent)', background: 'var(--bg-hover)' } : undefined}
                >
                  <PlatformIcon platform={p.name} size={18} fallbackBadge={p.badge} fallbackColor={p.color} />
                  <span>{p.name}</span>
                </button>
              ))}
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <div>
              <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginBottom: 4 }}>账号显示名称</div>
              <input className="input" value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div>
              <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginBottom: 4 }}>批量创建数量（1~20 个）</div>
              <input
                className="input"
                type="number"
                min={1}
                max={20}
                value={count}
                onChange={(e) => setCount(Math.max(1, Math.min(20, Number(e.target.value) || 1)))}
              />
            </div>
          </div>

          <div>
            <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginBottom: 4 }}>
              目标网址（支持输入任意其他网站，点右侧自动拉取官网图标与名称）
            </div>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <PlatformIcon platform={platform} size={32} iconUrl={iconUrl || undefined} fallbackBadge={badge} fallbackColor={color} />
              <input
                className="input"
                style={{ flex: 1 }}
                value={url}
                onChange={(e) => {
                  const next = e.target.value;
                  setUrl(next);
                  setIconUrl('');
                  // 手动输入了非模板网址时，自动把平台名切为域名避免误归到 DeepSeek
                  try {
                    const u = new URL(/^https?:\/\//i.test(next) ? next : `https://${next}`);
                    const host = u.hostname.replace(/^www\./i, '').split('.')[0];
                    if (host && !PLATFORM_PRESETS.some((p) => p.url.includes(u.hostname))) {
                      const title = host.charAt(0).toUpperCase() + host.slice(1);
                      setPlatform(title);
                    }
                  } catch {}
                }}
                placeholder="输入任意网址，例如 https://www.perplexity.ai/ 或 https://github.com/"
              />
              <button
                className="btn btn-primary btn-sm"
                style={{ height: 34, padding: '0 12px' }}
                onClick={handleFetchSiteMeta}
                disabled={fetchingMeta || !url.trim()}
              >
                <Sparkles size={13} /> {fetchingMeta ? '拉取中...' : '拉取图标'}
              </button>
            </div>
            {fetchHint && (
              <div style={{ fontSize: 11.5, color: 'var(--accent)', marginTop: 4, fontWeight: 600 }}>
                {fetchHint}
              </div>
            )}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10 }}>
            <div>
              <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginBottom: 4 }}>分类</div>
              <select
                className="select"
                value={category}
                onChange={(e) => setCategory(e.target.value as AccountCategory)}
              >
                <option value="ai">AI 助手</option>
                <option value="social">自媒体平台</option>
                <option value="custom">自定义站点</option>
              </select>
            </div>
            <div>
              <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginBottom: 4 }}>图标简称（1~2字）</div>
              <input className="input" maxLength={2} value={badge} onChange={(e) => setBadge(e.target.value)} />
            </div>
            <div>
              <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginBottom: 4 }}>标识色</div>
              <input
                className="input"
                type="color"
                style={{ height: 34, padding: 2 }}
                value={color}
                onChange={(e) => setColor(e.target.value)}
              />
            </div>
          </div>
        </div>

        <div className="modal-footer">
          <button className="btn" onClick={onClose}>
            取消
          </button>
          <button
            className="btn btn-primary"
            disabled={!name.trim() || !url.trim()}
            onClick={() => {
              onCreateAccounts({
                name: name.trim(),
                platform: platform.trim() || '自定义',
                url: /^https?:\/\//i.test(url.trim()) ? url.trim() : `https://${url.trim()}`,
                badge: badge.trim() || '号',
                color,
                iconUrl: iconUrl || undefined,
                category,
                count
              });
              onClose();
            }}
          >
            <Plus size={13} /> 立即创建 {count > 1 ? `${count} 个独立账号` : '独立账号'}
          </button>
        </div>
      </div>
    </div>
  );
};

/* ============ 4. 编辑已有账号弹窗（改名 / 改默认网址 / 写备注） ============ */
export const EditAccountModal: React.FC<{
  account: AccountItem | null;
  onClose: () => void;
  onSave: (id: string, patch: Partial<AccountItem>) => void;
}> = ({ account, onClose, onSave }) => {
  const [name, setName] = useState(account?.name || '');
  const [url, setUrl] = useState(account?.url || '');
  const [note, setNote] = useState(account?.note || '');
  const [quotaPercent, setQuotaPercent] = useState<string>(
    typeof account?.quotaPercent === 'number' ? String(account.quotaPercent) : ''
  );
  const [quotaRemaining, setQuotaRemaining] = useState<string>(
    account?.quotaRemaining && account.quotaRemaining !== '已登录' && account.quotaRemaining !== '未登录'
      ? account.quotaRemaining
      : ''
  );

  React.useEffect(() => {
    if (account) {
      setName(account.name);
      setUrl(account.url);
      setNote(account.note || '');
      setQuotaPercent(typeof account.quotaPercent === 'number' ? String(account.quotaPercent) : '');
      setQuotaRemaining(
        account.quotaRemaining && account.quotaRemaining !== '已登录' && account.quotaRemaining !== '未登录'
          ? account.quotaRemaining
          : ''
      );
    }
  }, [account]);

  if (!account) return null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-box" style={{ width: 520, maxWidth: '92vw' }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <span>编辑隔离账号与额度校准 · {account.platform}</span>
          <button className="mini-icon-btn" onClick={onClose}>
            <X size={16} />
          </button>
        </div>
        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 11 }}>
          <div>
            <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginBottom: 4 }}>账号名称</div>
            <input className="input" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div>
            <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginBottom: 4 }}>默认打开网址</div>
            <input className="input" value={url} onChange={(e) => setUrl(e.target.value)} />
          </div>
          {account.category === 'ai' && (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <div>
                <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginBottom: 4 }}>可用百分比校准 (0~100，留空则清空)</div>
                <input
                  className="input"
                  type="number"
                  min={0}
                  max={100}
                  value={quotaPercent}
                  onChange={(e) => setQuotaPercent(e.target.value)}
                  placeholder="例如：95"
                />
              </div>
              <div>
                <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginBottom: 4 }}>实际剩余额度校准（留空则仅显示已登录）</div>
                <input
                  className="input"
                  value={quotaRemaining}
                  onChange={(e) => setQuotaRemaining(e.target.value)}
                  placeholder="例如：200亿 或 10亿"
                />
              </div>
            </div>
          )}
          <div>
            <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginBottom: 4 }}>备注说明（可选）</div>
            <input
              className="input"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="例如：主力发小红书图文 / 美国节点专用"
            />
          </div>
        </div>
        <div className="modal-footer" style={{ justifyContent: 'space-between' }}>
          <button
            className="btn btn-sm"
            onClick={() => {
              setQuotaPercent('');
              setQuotaRemaining('');
            }}
          >
            清空错误额度数字
          </button>
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn" onClick={onClose}>
              取消
            </button>
            <button
              className="btn btn-primary"
              disabled={!name.trim() || !url.trim()}
              onClick={() => {
                const parsedPct = quotaPercent.trim() === '' ? undefined : Math.max(0, Math.min(100, Number(quotaPercent)));
                onSave(account.id, {
                  name: name.trim(),
                  url: url.trim(),
                  note: note.trim(),
                  quotaPercent: Number.isFinite(parsedPct) ? parsedPct : undefined,
                  quotaRemaining: quotaRemaining.trim() || '已登录',
                  quotaSyncedAt: new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })
                });
                onClose();
              }}
            >
              保存校准
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

/* ============ 5. 单窗口独立网络快捷配置弹窗 ============ */
function normalizeProxyInput(rawInput: string, fallbackProto: 'http' | 'https' | 'socks5'): string {
  const s = rawInput.trim();
  if (!s) return '';
  if (s === 'system://' || s === 'direct://') return s;
  if (/^(https?|socks5h?):\/\//i.test(s)) return s;
  // 兼容常见静态住宅 IP 四段式：ip:port:user:pass 或 host:port
  const parts = s.split(':');
  if (parts.length === 4 && /^\d+$/.test(parts[1])) {
    return `${fallbackProto}://${encodeURIComponent(parts[2])}:${encodeURIComponent(parts[3])}@${parts[0]}:${parts[1]}`;
  }
  if (parts.length === 2 && /^\d+$/.test(parts[1])) {
    return `${fallbackProto}://${parts[0]}:${parts[1]}`;
  }
  return `${fallbackProto}://${s}`;
}

export const AccountProxyModal: React.FC<{
  account: AccountItem | null;
  proxies: ProxyNode[];
  onClose: () => void;
  onApplyProxy: (params: {
    accountId: string;
    proxyUrl: string;
    proxyNodeId?: string;
    countryCode?: string;
    region?: string;
    saveToPool?: boolean;
    autoTestAndReload?: boolean;
  }) => Promise<void>;
  onGoGlobalProxyPool: () => void;
}> = ({ account, proxies, onClose, onApplyProxy, onGoGlobalProxyPool }) => {
  const [proto, setProto] = useState<'http' | 'https' | 'socks5'>('http');
  const [rawProxy, setRawProxy] = useState('');
  const [regionLabel, setRegionLabel] = useState('');
  const [countryCode, setCountryCode] = useState('US');
  const [autoTestAndReload, setAutoTestAndReload] = useState(true);
  const [applying, setApplying] = useState(false);
  const [purityLoading, setPurityLoading] = useState(false);
  const [purityReport, setPurityReport] = useState<IpPurityReport | null>(null);

  const handleCheckPurity = async () => {
    if (!account || !window.aihub?.checkIpPurity) return;
    setPurityLoading(true);
    try {
      const res = await window.aihub.checkIpPurity({
        ip: account.ip && account.ip !== '本地直连' ? account.ip : undefined,
        partition: account.partition,
        proxyUrl: account.proxyUrl,
        forceRefresh: true
      });
      setPurityReport(res);
    } finally {
      setPurityLoading(false);
    }
  };

  React.useEffect(() => {
    if (!account) return;
    const cur = account.proxyUrl || 'system://';
    if (cur !== 'system://' && cur !== 'direct://') {
      setRawProxy(cur);
      if (cur.startsWith('socks5')) setProto('socks5');
      else if (cur.startsWith('https://')) setProto('https');
      else setProto('http');
    } else {
      setRawProxy('');
    }
    setRegionLabel(account.region || '');
    setCountryCode(account.countryCode || 'US');
    setPurityReport(null);
  }, [account]);

  if (!account) return null;

  const selectableNodes = proxies.filter(
    (p) => p.proxyUrl === 'system://' || p.proxyUrl === 'direct://' || ['http', 'https', 'socks5'].includes(p.protocol)
  );

  const handleQuickPick = async (node: ProxyNode) => {
    setApplying(true);
    try {
      await onApplyProxy({
        accountId: account.id,
        proxyUrl: node.proxyUrl,
        proxyNodeId: node.id,
        countryCode: node.countryCode,
        region: node.region || node.label,
        autoTestAndReload
      });
      onClose();
    } finally {
      setApplying(false);
    }
  };

  const handleSaveCustom = async () => {
    const normalized = normalizeProxyInput(rawProxy, proto);
    if (!normalized) return;
    setApplying(true);
    try {
      await onApplyProxy({
        accountId: account.id,
        proxyUrl: normalized,
        countryCode: countryCode.trim().toUpperCase() || 'US',
        region: regionLabel.trim() || `独立线路 (${countryCode.trim().toUpperCase() || 'US'})`,
        saveToPool: true,
        autoTestAndReload
      });
      onClose();
    } finally {
      setApplying(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-box" style={{ width: 610, maxWidth: '94vw' }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <span style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
            <Globe size={16} color="var(--accent)" />
            单窗口独立网络设置 · {account.name}
          </span>
          <button className="mini-icon-btn" onClick={onClose}>
            <X size={15} />
          </button>
        </div>

        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 13 }}>
          {/* 当前出口状态概览 */}
          <div
            style={{
              padding: '9px 12px',
              borderRadius: 10,
              background: 'var(--bg-panel-2)',
              border: '1px solid var(--border)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 10,
              fontSize: 12
            }}
          >
            <div>
              <div style={{ fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6 }}>
                <Shield size={13} color="var(--accent)" />
                当前线路：
                <span style={{ color: 'var(--accent)' }}>
                  {account.proxyUrl === 'direct://'
                    ? '本地网络直连（不走代理）'
                    : !account.proxyUrl || account.proxyUrl === 'system://'
                      ? '跟随本机系统代理'
                      : account.proxyUrl}
                </span>
              </div>
              <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>
                此设置仅作用于「{account.name}」的独立隔离环境，完全不影响其他窗口。
                {account.ip ? ` 当前实测出口：${account.countryCode || ''} ${account.ip} (${account.latency || 0}ms)` : ''}
              </div>
              {purityReport && purityReport.ok && (
                <div style={{ marginTop: 6, display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', fontSize: 11 }}>
                  <span
                    className={`latency-tag ${(purityReport.riskScore ?? 50) <= 30 ? 'fast' : (purityReport.riskScore ?? 50) < 60 ? 'mid' : 'slow'}`}
                  >
                    XBuding 风险 {purityReport.riskScore}/100 · {purityReport.isResidential ? '真家宽' : purityReport.ipType || '未知'}
                    {purityReport.isNative ? ' · 原生' : ''}
                  </span>
                  {purityReport.businessFit?.tiktok && (
                    <span
                      className={`latency-tag ${purityReport.businessFit.tiktok.status === 'good' ? 'fast' : purityReport.businessFit.tiktok.status === 'bad' ? 'slow' : 'mid'}`}
                    >
                      TK：{purityReport.businessFit.tiktok.status === 'good' ? '推荐' : purityReport.businessFit.tiktok.status === 'bad' ? '不建议' : '一般'}
                    </span>
                  )}
                  {(purityReport.warnings || []).length > 0 && (
                    <span style={{ color: 'var(--danger)', fontWeight: 600 }}>
                      预警：{purityReport.warnings?.slice(0, 3).join(' · ')}
                    </span>
                  )}
                </div>
              )}
              {purityReport && !purityReport.ok && (
                <div style={{ marginTop: 4, fontSize: 11, color: 'var(--danger)' }}>
                  纯净度检测失败：{purityReport.error}
                </div>
              )}
            </div>
            <button
              className="btn btn-sm"
              style={{ flexShrink: 0 }}
              onClick={handleCheckPurity}
              disabled={purityLoading}
              title="通过 ip.xbuding.com 检测当前窗口出口 IP 纯净度"
            >
              <Shield size={12} /> {purityLoading ? '检测中...' : '测纯净度'}
            </button>
          </div>

          {/* 方式一：直接填写该窗口专属代理 */}
          <div
            style={{
              padding: 12,
              borderRadius: 11,
              background: 'var(--bg-card)',
              border: '1px solid var(--border)',
              display: 'flex',
              flexDirection: 'column',
              gap: 9
            }}
          >
            <div style={{ fontWeight: 800, fontSize: 12.5 }}>方式一：直接填写这个窗口的专属独立代理（住宅 IP / 本地端口）</div>
            <div style={{ display: 'flex', gap: 8 }}>
              <select
                className="select"
                style={{ width: 110, flexShrink: 0 }}
                value={proto}
                onChange={(e) => setProto(e.target.value as 'http' | 'https' | 'socks5')}
              >
                <option value="http">HTTP</option>
                <option value="socks5">SOCKS5</option>
                <option value="https">HTTPS</option>
              </select>
              <input
                className="input"
                value={rawProxy}
                onChange={(e) => setRawProxy(e.target.value)}
                placeholder="支持：127.0.0.1:45002 或 IP:端口:账号:密码 或 socks5://账号:密码@IP:端口"
              />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 120px', gap: 8 }}>
              <input
                className="input"
                value={regionLabel}
                onChange={(e) => setRegionLabel(e.target.value)}
                placeholder="备注地区（例如：日本东京 / 新加坡1号 / 美国静态IP）"
              />
              <select className="select" value={countryCode} onChange={(e) => setCountryCode(e.target.value)}>
                <option value="US">🇺🇸 美国 (US)</option>
                <option value="JP">🇯🇵 日本 (JP)</option>
                <option value="SG">🇸🇬 新加坡 (SG)</option>
                <option value="TW">🇹🇼 台湾 (TW)</option>
                <option value="HK">🇭🇰 香港 (HK)</option>
                <option value="KR">🇰🇷 韩国 (KR)</option>
                <option value="GB">🇬🇧 英国 (GB)</option>
                <option value="DE">🇩🇪 德国 (DE)</option>
                <option value="CA">🇨🇦 加拿大 (CA)</option>
                <option value="CN">🇨🇳 直连 (CN)</option>
              </select>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 11.5, color: 'var(--text-secondary)', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={autoTestAndReload}
                  onChange={(e) => setAutoTestAndReload(e.target.checked)}
                />
                绑定后自动测速出口 IP 并刷新本窗口
              </label>
              <button
                className="btn btn-primary btn-sm"
                disabled={applying || !rawProxy.trim()}
                onClick={handleSaveCustom}
              >
                <Radar size={12} /> {applying ? '正在生效...' : '保存并立即应用到此窗口'}
              </button>
            </div>
          </div>

          {/* 方式二：从已有代理池 / sing-box 独立端口一键点选 */}
          <div>
            <div style={{ fontWeight: 800, fontSize: 12.5, marginBottom: 6 }}>
              方式二：一键切换已有线路 / 内置代理端口（点击即生效）
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 5, maxHeight: 195, overflowY: 'auto' }}>
              {selectableNodes.map((node) => {
                const isCurrent = (account.proxyUrl || 'system://') === node.proxyUrl;
                return (
                  <button
                    key={node.id}
                    disabled={applying}
                    onClick={() => handleQuickPick(node)}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 10,
                      padding: '7px 10px',
                      borderRadius: 9,
                      border: isCurrent ? '1.5px solid var(--accent)' : '1px solid var(--border)',
                      background: isCurrent ? 'var(--accent-soft)' : 'var(--bg-card)',
                      cursor: 'pointer',
                      textAlign: 'left'
                    }}
                  >
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontWeight: 700, fontSize: 12, color: 'var(--text-primary)' }}>
                        {node.label}
                        {isCurrent && (
                          <span style={{ marginLeft: 6, fontSize: 10, color: 'var(--accent)' }}>● 当前使用中</span>
                        )}
                      </div>
                      <div style={{ fontSize: 10.5, color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {node.proxyUrl}
                      </div>
                    </div>
                    <span className="pill-tag" style={{ flexShrink: 0 }}>
                      {node.countryCode || 'AUTO'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 底部提示：订阅链接一键给所有窗口分配不同国家 */}
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 10,
              paddingTop: 8,
              borderTop: '1px solid var(--border)',
              fontSize: 11.5,
              color: 'var(--text-secondary)'
            }}
          >
            <span>如果你手里是机场订阅链接，想一键给这 6 个窗口自动分 6 个不同国家的端口：</span>
            <button
              className="btn btn-sm"
              style={{ flexShrink: 0 }}
              onClick={() => {
                onClose();
                onGoGlobalProxyPool();
              }}
            >
              打开代理池 · 一键多国分配 →
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
