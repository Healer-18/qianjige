import React, { useMemo, useState } from 'react';
import {
  CopyPlus,
  Cookie,
  Globe,
  Pencil,
  Pin,
  Plus,
  Radar,
  Search,
  ShieldCheck,
  Trash2,
  Wifi
} from 'lucide-react';
import { AccountItem } from '../types';
import { PlatformIcon } from './PlatformIcon';

interface Props {
  selectedPlatform: string;
  pinnedPlatforms?: string[];
  accounts: AccountItem[];
  openAccountIds: string[];
  focusedAccountId: string | null;
  testingAll: boolean;
  onSelectAccount: (id: string) => void;
  onOpenNewAccount: () => void;
  onQuickAddInPlatform: (platformName: string) => void;
  onCloneAccount: (acc: AccountItem) => void;
  onEditAccount?: (acc: AccountItem) => void;
  onConfigureProxy?: (acc: AccountItem) => void;
  onPinPlatformToRail?: (platformName: string) => void;
  onReorderAccounts?: (draggedId: string, targetId: string, insertAfter: boolean) => void;
  onDeleteAccount: (id: string) => void;
  onOpenCookieFor: (id: string) => void;
  onTestSingleAccount: (id: string) => void;
  onTestAllAccounts: () => void;
  onSyncQuota?: () => void;
}

export const AccountSidebar: React.FC<Props> = ({
  selectedPlatform,
  pinnedPlatforms = [],
  accounts,
  openAccountIds,
  focusedAccountId,
  testingAll,
  onSelectAccount,
  onOpenNewAccount,
  onQuickAddInPlatform,
  onCloneAccount,
  onEditAccount,
  onConfigureProxy,
  onPinPlatformToRail,
  onReorderAccounts,
  onDeleteAccount,
  onOpenCookieFor,
  onTestSingleAccount,
  onTestAllAccounts,
  onSyncQuota
}) => {
  const [keyword, setKeyword] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'online' | 'idle'>('all');
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [brokenAvatars, setBrokenAvatars] = useState<Record<string, boolean>>({});
  const [dragAccId, setDragAccId] = useState<string | null>(null);
  const [dropAccHint, setDropAccHint] = useState<{ id: string; pos: 'before' | 'after' } | null>(null);

  const platformAccounts = useMemo(() => {
    if (selectedPlatform === 'ALL') return accounts;
    if (selectedPlatform === 'SOCIAL_MATRIX') {
      const counts = new Map<string, number>();
      for (const a of accounts) counts.set(a.platform, (counts.get(a.platform) || 0) + 1);
      const pinnedSet = new Set(pinnedPlatforms);
      return accounts.filter(
        (a) =>
          a.category === 'social' &&
          a.platform !== '谷歌邮箱' &&
          !pinnedSet.has(a.platform) &&
          (counts.get(a.platform) || 0) < 2
      );
    }
    return accounts.filter((a) => a.platform === selectedPlatform);
  }, [accounts, selectedPlatform, pinnedPlatforms]);

  const filtered = useMemo(() => {
    const q = keyword.trim().toLowerCase();
    return platformAccounts.filter((a) => {
      const isOpen = openAccountIds.includes(a.id);
      if (statusFilter === 'online' && !isOpen) return false;
      if (statusFilter === 'idle' && isOpen) return false;
      if (q) {
        return (
          a.name.toLowerCase().includes(q) ||
          a.platform.toLowerCase().includes(q) ||
          (a.region || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [platformAccounts, statusFilter, keyword, openAccountIds]);

  const onlineInPlatform = platformAccounts.filter((a) => openAccountIds.includes(a.id)).length;

  const getLatencyClass = (ms?: number) => {
    if (!ms) return '';
    if (ms < 450) return 'fast';
    if (ms < 1000) return 'mid';
    return 'slow';
  };

  return (
    <aside className="account-sidebar">
      <div className="sidebar-header">
        <div className="sidebar-title-row">
          <div style={{ minWidth: 0 }}>
            <div style={{ fontWeight: 800, fontSize: 14, display: 'flex', alignItems: 'center', gap: 6 }}>
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {selectedPlatform === 'ALL'
                  ? '全部隔离账号'
                  : selectedPlatform === 'SOCIAL_MATRIX'
                    ? '自媒体社交矩阵'
                    : selectedPlatform}
              </span>
            </div>
            <div style={{ fontSize: 10.5, color: 'var(--text-muted)', marginTop: 1, whiteSpace: 'nowrap' }}>
              {platformAccounts.length} 个隔离环境 · 运行 {onlineInPlatform}
            </div>
          </div>

          <div style={{ display: 'flex', gap: 4, flexShrink: 0 }}>
            {onSyncQuota && (
              <button
                className="btn btn-sm"
                style={{ padding: '4px 6px' }}
                onClick={onSyncQuota}
                title="从已打开的 Muse / AI 窗口同步最新额度与用量"
              >
                <span>同步</span>
              </button>
            )}
            <button
              className="btn btn-sm"
              style={{ padding: '4px 6px' }}
              onClick={onTestAllAccounts}
              disabled={testingAll}
              title="一键检测所有账号出口 IP 与延迟"
            >
              <Wifi size={12} />
            </button>
            <button
              className="btn btn-primary btn-sm"
              onClick={() =>
                selectedPlatform === 'ALL' || selectedPlatform === 'SOCIAL_MATRIX'
                  ? onOpenNewAccount()
                  : onQuickAddInPlatform(selectedPlatform)
              }
              title={
                selectedPlatform === 'ALL' || selectedPlatform === 'SOCIAL_MATRIX'
                  ? '新建隔离账号'
                  : `一键新增一个独立隔离的 ${selectedPlatform} 账号`
              }
            >
              <Plus size={13} />
              <span>新增</span>
            </button>
          </div>
        </div>

        <div className="search-box">
          <Search size={13} color="var(--text-muted)" />
          <input
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            placeholder="搜索账号名或地区..."
          />
        </div>

        <div className="filter-pills">
          <button
            className={`filter-pill ${statusFilter === 'all' ? 'active' : ''}`}
            onClick={() => setStatusFilter('all')}
          >
            全部 ({platformAccounts.length})
          </button>
          <button
            className={`filter-pill ${statusFilter === 'online' ? 'active' : ''}`}
            onClick={() => setStatusFilter('online')}
          >
            运行中 ({onlineInPlatform})
          </button>
          <button
            className={`filter-pill ${statusFilter === 'idle' ? 'active' : ''}`}
            onClick={() => setStatusFilter('idle')}
          >
            休眠 ({platformAccounts.length - onlineInPlatform})
          </button>
        </div>
      </div>

      <div className="account-list">
        {filtered.map((acc, index) => {
          const isOpen = openAccountIds.includes(acc.id);
          const isFocused = focusedAccountId === acc.id;
          const isHovered = hoveredId === acc.id;
          const isDraggingCard = dragAccId === acc.id;
          const isDropBefore = dropAccHint?.id === acc.id && dropAccHint.pos === 'before' && dragAccId !== acc.id;
          const isDropAfter = dropAccHint?.id === acc.id && dropAccHint.pos === 'after' && dragAccId !== acc.id;

          return (
            <div
              key={acc.id}
              draggable={Boolean(onReorderAccounts)}
              className={`account-card ${isOpen ? 'open' : ''}`}
              style={{
                ...(isFocused ? { borderColor: 'var(--accent)' } : {}),
                ...(isDraggingCard ? { opacity: 0.4 } : {}),
                ...(isDropBefore ? { boxShadow: '0 -3px 0 0 var(--accent)' } : {}),
                ...(isDropAfter ? { boxShadow: '0 3px 0 0 var(--accent)' } : {})
              }}
              onDragStart={(e) => {
                if (!onReorderAccounts) return;
                setDragAccId(acc.id);
                e.dataTransfer.effectAllowed = 'move';
                e.dataTransfer.setData('text/plain', acc.id);
              }}
              onDragOver={(e) => {
                if (!dragAccId || dragAccId === acc.id || !onReorderAccounts) return;
                e.preventDefault();
                const r = e.currentTarget.getBoundingClientRect();
                const pos: 'before' | 'after' = e.clientY < r.top + r.height / 2 ? 'before' : 'after';
                if (dropAccHint?.id !== acc.id || dropAccHint.pos !== pos) {
                  setDropAccHint({ id: acc.id, pos });
                }
              }}
              onDrop={(e) => {
                e.preventDefault();
                const src = dragAccId || e.dataTransfer.getData('text/plain');
                if (src && src !== acc.id && onReorderAccounts) {
                  const r = e.currentTarget.getBoundingClientRect();
                  const after = e.clientY >= r.top + r.height / 2;
                  onReorderAccounts(src, acc.id, after);
                }
                setDragAccId(null);
                setDropAccHint(null);
              }}
              onDragEnd={() => {
                setDragAccId(null);
                setDropAccHint(null);
              }}
              onClick={() => onSelectAccount(acc.id)}
              onMouseEnter={() => setHoveredId(acc.id)}
              onMouseLeave={() => setHoveredId(null)}
            >
              {/* 左侧头像：登录抓到账户真实头像后优先显示（右下角带平台小标），未抓到则显示官方品牌 Logo */}
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 3, flexShrink: 0 }}>
                <div
                  style={{
                    position: 'relative',
                    width: 34,
                    height: 34,
                    borderRadius: acc.avatarUrl ? '50%' : 11,
                    border: `2px solid ${isOpen ? 'var(--success)' : 'var(--border)'}`,
                    background: 'var(--bg-card)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center'
                  }}
                >
                  {acc.avatarUrl && !brokenAvatars[acc.id] ? (
                    <>
                      <img
                        src={acc.avatarUrl}
                        alt={acc.name}
                        onError={() => setBrokenAvatars((prev) => ({ ...prev, [acc.id]: true }))}
                        style={{ width: '100%', height: '100%', borderRadius: '50%', objectFit: 'cover', display: 'block' }}
                      />
                      <span
                        style={{
                          position: 'absolute',
                          right: -4,
                          bottom: -3,
                          width: 15,
                          height: 15,
                          borderRadius: '50%',
                          background: 'var(--bg-card)',
                          border: '1px solid var(--border)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          overflow: 'hidden'
                        }}
                      >
                        <PlatformIcon
                          platform={acc.platform}
                          size={12}
                          iconUrl={acc.iconUrl}
                          fallbackBadge={acc.badge}
                          fallbackColor={acc.color}
                        />
                      </span>
                    </>
                  ) : (
                    <PlatformIcon
                      platform={acc.platform}
                      size={28}
                      iconUrl={acc.iconUrl}
                      fallbackBadge={acc.badge}
                      fallbackColor={acc.color}
                    />
                  )}
                  {(acc.unreadCount || 0) > 0 ? (
                    <span
                      title={`有 ${acc.unreadCount} 条未读聊天消息`}
                      style={{
                        position: 'absolute',
                        right: -6,
                        top: -6,
                        minWidth: 16,
                        height: 16,
                        padding: '0 4px',
                        borderRadius: 999,
                        background: '#ef4444',
                        color: '#ffffff',
                        fontSize: 9.5,
                        fontWeight: 800,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        border: '1.5px solid var(--bg-card)',
                        boxShadow: '0 1px 4px rgba(239,68,68,0.45)',
                        zIndex: 3
                      }}
                    >
                      {(acc.unreadCount || 0) > 99 ? '99+' : acc.unreadCount}
                    </span>
                  ) : isOpen ? (
                    <span
                      style={{
                        position: 'absolute',
                        right: -3,
                        top: -3,
                        width: 8,
                        height: 8,
                        borderRadius: '50%',
                        background: 'var(--success)',
                        border: '1.5px solid var(--bg-card)'
                      }}
                    />
                  ) : null}
                </div>
                {acc.latency ? (
                  <span className={`latency-tag ${getLatencyClass(acc.latency)}`}>{acc.latency}ms</span>
                ) : (
                  <span style={{ fontSize: 9.5, color: isOpen ? 'var(--success)' : 'var(--text-muted)', fontWeight: 700 }}>
                    {isOpen ? '在线' : '休眠'}
                  </span>
                )}
              </div>

              {/* 中间账号信息 */}
              <div className="acc-info">
                <div className="acc-name-row">
                  <span className="acc-index-badge">{index + 1}</span>
                  <span className="acc-name" title={acc.name}>
                    {acc.name}
                  </span>
                  {acc.category === 'ai' && acc.connMode === 'protocol' && (
                    <span
                      style={{
                        fontSize: 9.5,
                        fontWeight: 800,
                        padding: '1px 5px',
                        borderRadius: 5,
                        background: 'rgba(245, 158, 11, 0.16)',
                        color: '#b45309',
                        flexShrink: 0
                      }}
                      title="官方 API 协议直连模式（零内存占用）"
                    >
                      ⚡协议
                    </span>
                  )}
                  {(acc.unreadCount || 0) > 0 && (
                    <span
                      style={{
                        marginLeft: 'auto',
                        fontSize: 9.5,
                        fontWeight: 800,
                        padding: '1px 6px',
                        borderRadius: 999,
                        background: '#ef4444',
                        color: '#fff',
                        flexShrink: 0
                      }}
                      title={acc.unreadPreview || `有 ${acc.unreadCount} 条未读消息`}
                    >
                      {(acc.unreadCount || 0) > 99 ? '99+' : acc.unreadCount}条未读
                    </span>
                  )}
                </div>
                {acc.unreadPreview && (acc.unreadCount || 0) > 0 && (
                  <div
                    title={acc.unreadPreview}
                    style={{
                      marginTop: 2,
                      fontSize: 10.5,
                      color: '#dc2626',
                      fontWeight: 600,
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis'
                    }}
                  >
                    💬 {acc.unreadPreview}
                  </div>
                )}

                <div className="acc-meta">
                  <span style={{ color: acc.color, fontWeight: 700 }}>● {acc.platform}</span>
                  <span>·</span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onConfigureProxy?.(acc);
                    }}
                    title="点击单独设置该窗口的独立代理网络"
                    style={{
                      border: 'none',
                      background: 'transparent',
                      padding: 0,
                      margin: 0,
                      color:
                        acc.proxyUrl && acc.proxyUrl !== 'system://' && acc.proxyUrl !== 'direct://'
                          ? 'var(--accent)'
                          : 'var(--text-secondary)',
                      fontWeight: acc.proxyUrl && acc.proxyUrl !== 'system://' && acc.proxyUrl !== 'direct://' ? 700 : 500,
                      fontSize: 'inherit',
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 3,
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                      maxWidth: '100%'
                    }}
                  >
                    <Globe size={10} style={{ flexShrink: 0 }} />
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {acc.ip ? `${acc.countryCode || ''} ${acc.ip}` : acc.region || '跟随系统代理'}
                    </span>
                  </button>
                </div>

                {/* 简洁操作栏：仅悬停时优雅浮现，平时清爽不杂乱 */}
                {isHovered ? (
                  <div
                    style={{ display: 'flex', gap: 4, marginTop: 5, flexWrap: 'wrap' }}
                    onClick={(e) => e.stopPropagation()}
                  >
                    {onConfigureProxy && (
                      <button
                        className="btn btn-primary btn-sm"
                        style={{ padding: '2px 6px', fontSize: 10.5 }}
                        onClick={() => onConfigureProxy(acc)}
                        title="单独为此窗口设置独立代理网络"
                      >
                        <Globe size={11} /> 配网
                      </button>
                    )}
                    {onPinPlatformToRail && (selectedPlatform === 'SOCIAL_MATRIX' || selectedPlatform === 'ALL') && acc.category === 'social' && (
                      <button
                        className="btn btn-sm"
                        style={{ padding: '2px 6px', fontSize: 10.5, color: 'var(--accent)' }}
                        onClick={() => onPinPlatformToRail(acc.platform)}
                        title={`将「${acc.platform}」单独拉出固定到最左侧菜单栏`}
                      >
                        <Pin size={11} /> 拉到左栏
                      </button>
                    )}
                    <button
                      className="btn btn-sm"
                      style={{ padding: '2px 6px', fontSize: 10.5 }}
                      onClick={() => onCloneAccount(acc)}
                      title="克隆一个同平台隔离小号"
                    >
                      <CopyPlus size={11} /> 克隆
                    </button>
                    <button
                      className="btn btn-sm"
                      style={{ padding: '2px 6px', fontSize: 10.5 }}
                      onClick={() => onTestSingleAccount(acc.id)}
                      title="测此账号 IP 与延迟"
                    >
                      <Radar size={11} /> 测IP
                    </button>
                    {onEditAccount && (
                      <button
                        className="btn btn-sm"
                        style={{ padding: '2px 5px', fontSize: 10.5 }}
                        onClick={() => onEditAccount(acc)}
                        title="编辑名称、网址或备注"
                      >
                        <Pencil size={11} />
                      </button>
                    )}
                    <button
                      className="btn btn-sm"
                      style={{ padding: '2px 5px', fontSize: 10.5 }}
                      onClick={() => onOpenCookieFor(acc.id)}
                      title="Cookie 管理"
                    >
                      <Cookie size={11} />
                    </button>
                    {!acc.isMaster && (
                      <button
                        className="btn btn-sm"
                        style={{ padding: '2px 5px', fontSize: 10.5 }}
                        onClick={() => onDeleteAccount(acc.id)}
                        title="删除此号"
                      >
                        <Trash2 size={11} color="var(--danger)" />
                      </button>
                    )}
                  </div>
                ) : (
                  <div style={{ marginTop: 5, display: 'flex', alignItems: 'center', gap: 4, flexWrap: 'wrap' }}>
                    {acc.category === 'ai' ? (
                      <>
                        <span
                          style={{
                            fontSize: 10,
                            padding: '1px 6px',
                            borderRadius: 5,
                            background:
                              typeof acc.quotaPercent === 'number'
                                ? acc.quotaPercent > 25
                                  ? 'var(--success-soft)'
                                  : 'var(--warning-soft)'
                                : acc.category === 'ai' && acc.connMode === 'protocol'
                                  ? acc.apiConfig?.apiKey
                                    ? 'var(--success-soft)'
                                    : 'var(--warning-soft)'
                                  : acc.quotaRemaining === '已登录'
                                    ? 'var(--success-soft)'
                                    : 'var(--bg-panel-2)',
                            color:
                              typeof acc.quotaPercent === 'number'
                                ? acc.quotaPercent > 25
                                  ? 'var(--success)'
                                  : 'var(--warning)'
                                : acc.category === 'ai' && acc.connMode === 'protocol'
                                  ? acc.apiConfig?.apiKey
                                    ? 'var(--success)'
                                    : 'var(--warning)'
                                  : acc.quotaRemaining === '已登录'
                                    ? 'var(--success)'
                                    : 'var(--text-muted)',
                            fontWeight: 700
                          }}
                          title={
                            acc.category === 'ai' && acc.connMode === 'protocol'
                              ? acc.apiConfig?.apiKey
                                ? `官方 API 协议已就绪（模型：${acc.apiConfig.model || '默认'}），可在工作台或群聊中直接对话`
                                : '请点击该账号填入官方 API Key'
                              : acc.quotaSyncedAt
                                ? `上次同步：${acc.quotaSyncedAt}${acc.quotaResetAt ? ` · ${acc.quotaResetAt}` : ''}`
                                : '登录后自动同步，或点顶部「同步」手动刷新'
                          }
                        >
                          {acc.category === 'ai' && acc.connMode === 'protocol'
                            ? acc.apiConfig?.apiKey
                              ? `⚡ 协议已连接`
                              : '待填 API Key'
                            : typeof acc.quotaPercent === 'number'
                              ? `可用 ${acc.quotaPercent}%`
                              : acc.quotaRemaining === '已登录'
                                ? '已登录 · 正常'
                                : acc.quotaRemaining === '未登录'
                                  ? '尚未登录'
                                  : '登录后自动同步'}
                        </span>
                        {acc.quotaRemaining && acc.quotaRemaining !== '已登录' && acc.quotaRemaining !== '未登录' && (
                          <span
                            style={{
                              fontSize: 10,
                              padding: '1px 6px',
                              borderRadius: 5,
                              background: 'var(--accent-soft)',
                              color: 'var(--accent)',
                              fontWeight: 700
                            }}
                          >
                            剩余 {acc.quotaRemaining}
                          </span>
                        )}
                      </>
                    ) : (
                      <span
                        style={{
                          fontSize: 10,
                          padding: '1px 6px',
                          borderRadius: 5,
                          background: isOpen ? 'var(--success-soft)' : 'var(--bg-panel-2)',
                          color: isOpen ? 'var(--success)' : 'var(--text-muted)',
                          fontWeight: 600
                        }}
                      >
                        {isOpen ? '独立窗口已开启' : '点击立即唤醒'}
                      </span>
                    )}
                    {acc.isMaster && (
                      <span
                        style={{
                          fontSize: 10,
                          padding: '1px 5px',
                          borderRadius: 5,
                          background: 'var(--accent-soft)',
                          color: 'var(--accent)',
                          fontWeight: 700
                        }}
                      >
                        主控
                      </span>
                    )}
                  </div>
                )}
              </div>
            </div>
          );
        })}

        {filtered.length === 0 && (
          <div style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '32px 12px', fontSize: 12 }}>
            当前分类下暂无账号，点上方「+ 新增」即可一键添加
          </div>
        )}
      </div>

      <div className="sidebar-footer">
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontWeight: 700 }}>
          <ShieldCheck size={14} />
          独立 Partition 隔离 · 零指纹串号
        </span>
      </div>
    </aside>
  );
};
