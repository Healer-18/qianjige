import React, { useEffect, useState } from 'react';
import { ArrowUpToLine, FolderOpen, Plus, RotateCcw, Settings, Sparkles } from 'lucide-react';
import { AccountItem, DetectedApp } from '../types';
import { PlatformIcon } from './PlatformIcon';
import { QianJiLogo } from './QianJiLogo';

interface PlatformGroup {
  name: string;
  badge: string;
  color: string;
  iconUrl?: string;
  category: 'ai' | 'social' | 'custom';
  count: number;
  onlineCount: number;
  unreadTotal: number;
  sentTotal: number;
}

interface Props {
  accounts: AccountItem[];
  openAccountIds: string[];
  selectedPlatform: string; // 'ALL' | 'SOCIAL_MATRIX' | 具体平台名
  pinnedPlatforms?: string[];
  platformOrder?: string[];
  detectedApps: DetectedApp[];
  onSelectPlatform: (platform: string) => void;
  onChangePlatformOrder?: (order: string[], reason?: string) => void;
  onOpenNewAccount: () => void;
  onLaunchApp: (app: DetectedApp) => void;
  onOpenDesktopAi: () => void;
  onOpenDataFolder: () => void;
}

// 左侧默认推荐顺序（所有 AI、自定义网站、高频或被拉出/多开的自媒体平台均独立展示）
const DEFAULT_AI_ORDER = [
  'Muse',
  'ChatGPT',
  'Grok',
  'Claude',
  'DeepSeek',
  'Gemini',
  '豆包',
  'Kimi',
  '通义千问',
  '谷歌邮箱',
  '抖音',
  '小红书',
  'B站',
  'X (推特)',
  'YouTube',
  'TikTok',
  '今日头条'
];

export const LeftLauncher: React.FC<Props> = ({
  accounts,
  openAccountIds,
  selectedPlatform,
  pinnedPlatforms = [],
  platformOrder = [],
  detectedApps,
  onSelectPlatform,
  onChangePlatformOrder,
  onOpenNewAccount,
  onLaunchApp,
  onOpenDesktopAi,
  onOpenDataFolder
}) => {
  const [dragName, setDragName] = useState<string | null>(null);
  const [dropHint, setDropHint] = useState<{ name: string; pos: 'before' | 'after' } | null>(null);
  const [ctxMenu, setCtxMenu] = useState<{ name: string; x: number; y: number } | null>(null);

  useEffect(() => {
    if (!ctxMenu) return;
    const close = () => setCtxMenu(null);
    window.addEventListener('click', close);
    window.addEventListener('contextmenu', close);
    return () => {
      window.removeEventListener('click', close);
      window.removeEventListener('contextmenu', close);
    };
  }, [ctxMenu]);

  const platformCountMap = new Map<string, number>();
  for (const acc of accounts) {
    platformCountMap.set(acc.platform, (platformCountMap.get(acc.platform) || 0) + 1);
  }
  const pinnedSet = new Set(pinnedPlatforms);

  const aiMap = new Map<string, PlatformGroup>();
  let socialCount = 0;
  let socialOnline = 0;
  let socialUnread = 0;
  let allUnread = 0;

  for (const acc of accounts) {
    const isOnline = openAccountIds.includes(acc.id);
    const accUnread = acc.unreadCount || 0;
    allUnread += accUnread;
    // 自媒体平台：若已被用户拉出固定到左栏、当前正在查看该平台、或者该平台账号数 >= 2（多开），则独立显示在最左侧竖栏！
    const shouldElevateSocial =
      acc.platform === '谷歌邮箱' ||
      pinnedSet.has(acc.platform) ||
      selectedPlatform === acc.platform ||
      (platformCountMap.get(acc.platform) || 0) >= 2;

    if (acc.category === 'social' && !shouldElevateSocial) {
      socialCount += 1;
      if (isOnline) socialOnline += 1;
      socialUnread += accUnread;
      continue;
    }
    const existing = aiMap.get(acc.platform);
    if (existing) {
      existing.count += 1;
      if (isOnline) existing.onlineCount += 1;
      existing.unreadTotal += accUnread;
      existing.sentTotal += acc.sentCount || 0;
      if (!existing.iconUrl && acc.iconUrl) existing.iconUrl = acc.iconUrl;
    } else {
      aiMap.set(acc.platform, {
        name: acc.platform,
        badge: acc.badge,
        color: acc.color,
        iconUrl: acc.iconUrl,
        category: acc.category,
        count: 1,
        onlineCount: isOnline ? 1 : 0,
        unreadTotal: accUnread,
        sentTotal: acc.sentCount || 0
      });
    }
  }

  // 按用户拖拽自定义顺序优先排列，未自定义的新平台按默认顺序追加在后
  const customIndexMap = new Map<string, number>();
  platformOrder.forEach((name, idx) => customIndexMap.set(name, idx));

  const aiGroups = Array.from(aiMap.values()).sort((a, b) => {
    const ca = customIndexMap.has(a.name) ? customIndexMap.get(a.name)! : 10000;
    const cb = customIndexMap.has(b.name) ? customIndexMap.get(b.name)! : 10000;
    if (ca !== cb) return ca - cb;
    const ia = DEFAULT_AI_ORDER.indexOf(a.name);
    const ib = DEFAULT_AI_ORDER.indexOf(b.name);
    return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
  });

  const applyMove = (sourceName: string, targetName: string, pos: 'before' | 'after') => {
    if (!sourceName || sourceName === targetName || !onChangePlatformOrder) return;
    const curNames = aiGroups.map((g) => g.name);
    const filtered = curNames.filter((n) => n !== sourceName);
    const targetIdx = filtered.indexOf(targetName);
    if (targetIdx === -1) return;
    const insertIdx = pos === 'before' ? targetIdx : targetIdx + 1;
    filtered.splice(insertIdx, 0, sourceName);
    onChangePlatformOrder(filtered);
  };

  const handlePinTop = (name: string) => {
    if (!onChangePlatformOrder) return;
    const curNames = aiGroups.map((g) => g.name);
    const next = [name, ...curNames.filter((n) => n !== name)];
    onChangePlatformOrder(next, `已将「${name}」置顶到左侧第一位`);
  };

  // 一键智能排序：有未读消息的平台优先 → 正在运行中的平台优先 → 账号多/使用高频的平台优先
  const handleSmartSort = () => {
    if (!onChangePlatformOrder) return;
    const sorted = [...aiGroups]
      .sort((a, b) => {
        if (b.unreadTotal !== a.unreadTotal) return b.unreadTotal - a.unreadTotal;
        if (b.onlineCount !== a.onlineCount) return b.onlineCount - a.onlineCount;
        if (b.sentTotal !== a.sentTotal) return b.sentTotal - a.sentTotal;
        if (b.count !== a.count) return b.count - a.count;
        const ia = DEFAULT_AI_ORDER.indexOf(a.name);
        const ib = DEFAULT_AI_ORDER.indexOf(b.name);
        return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
      })
      .map((g) => g.name);
    onChangePlatformOrder(sorted, '已按「未读消息 → 运行活跃 → 高频常用」完成智能排序');
  };

  const handleResetOrder = () => {
    onChangePlatformOrder?.([], '已恢复默认平台图标排序');
  };

  const installedApps = detectedApps.filter((a) => a.installed).slice(0, 4);

  return (
    <aside className="platform-rail">
      {/* 顶部软件总览圆标（点一下切到全部账号） */}
      <button
        className={`rail-item ${selectedPlatform === 'ALL' ? 'active' : ''}`}
        onClick={() => onSelectPlatform('ALL')}
        title={`千机阁 · 全部独立账号（共 ${accounts.length} 个）`}
        style={{
          borderRadius: 12,
          background: 'transparent',
          padding: 0
        }}
      >
        <QianJiLogo size={30} />
        <span className="rail-count">{accounts.length}</span>
        {allUnread > 0 && (
          <span
            title={`全部账号共有 ${allUnread} 条未读聊天消息`}
            style={{
              position: 'absolute',
              right: -5,
              bottom: -4,
              minWidth: 16,
              height: 15,
              padding: '0 4px',
              borderRadius: 999,
              background: '#ef4444',
              color: '#fff',
              fontSize: 9,
              fontWeight: 800,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              border: '1.5px solid var(--bg-panel)'
            }}
          >
            {allUnread > 99 ? '99+' : allUnread}
          </span>
        )}
      </button>

      <div className="rail-sep" />

      {/* 可自由上下拖动排序 + 右键智能排序的平台图标区 */}
      {aiGroups.map((g) => {
        const active = selectedPlatform === g.name;
        const isDragging = dragName === g.name;
        const isBefore = dropHint?.name === g.name && dropHint.pos === 'before' && dragName !== g.name;
        const isAfter = dropHint?.name === g.name && dropHint.pos === 'after' && dragName !== g.name;

        return (
          <div
            key={g.name}
            style={{
              position: 'relative',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: '100%'
            }}
          >
            {isBefore && (
              <div
                style={{
                  position: 'absolute',
                  top: -4,
                  left: 8,
                  right: 8,
                  height: 3,
                  borderRadius: 999,
                  background: 'var(--accent)',
                  boxShadow: '0 0 6px var(--accent)',
                  zIndex: 10,
                  pointerEvents: 'none'
                }}
              />
            )}
            <button
              draggable
              className={`rail-item ${active ? 'active' : ''}`}
              onClick={() => onSelectPlatform(g.name)}
              onContextMenu={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setCtxMenu({ name: g.name, x: Math.min(e.clientX, 160), y: Math.min(e.clientY, window.innerHeight - 130) });
              }}
              onDragStart={(e) => {
                setDragName(g.name);
                e.dataTransfer.effectAllowed = 'move';
                e.dataTransfer.setData('text/plain', g.name);
              }}
              onDragOver={(e) => {
                if (!dragName || dragName === g.name) return;
                e.preventDefault();
                e.dataTransfer.dropEffect = 'move';
                const rect = e.currentTarget.getBoundingClientRect();
                const pos: 'before' | 'after' = e.clientY < rect.top + rect.height / 2 ? 'before' : 'after';
                if (dropHint?.name !== g.name || dropHint.pos !== pos) {
                  setDropHint({ name: g.name, pos });
                }
              }}
              onDragLeave={() => {
                if (dropHint?.name === g.name) setDropHint(null);
              }}
              onDrop={(e) => {
                e.preventDefault();
                const src = dragName || e.dataTransfer.getData('text/plain');
                const rect = e.currentTarget.getBoundingClientRect();
                const pos: 'before' | 'after' = e.clientY < rect.top + rect.height / 2 ? 'before' : 'after';
                applyMove(src, g.name, pos);
                setDragName(null);
                setDropHint(null);
              }}
              onDragEnd={() => {
                setDragName(null);
                setDropHint(null);
              }}
              style={{
                cursor: isDragging ? 'grabbing' : 'grab',
                opacity: isDragging ? 0.38 : 1,
                transform: isDragging ? 'scale(0.92)' : undefined
              }}
              title={`${g.name}（共 ${g.count} 个隔离号，在线 ${g.onlineCount}${g.unreadTotal > 0 ? `，未读 ${g.unreadTotal} 条` : ''}）\n按住可上下拖动排序 · 右键可置顶或智能排序`}
            >
              <PlatformIcon platform={g.name} size={28} iconUrl={g.iconUrl} fallbackBadge={g.badge} fallbackColor={g.color} />
              <span className="rail-count">{g.count}</span>
              {g.unreadTotal > 0 && (
                <span
                  style={{
                    position: 'absolute',
                    right: -5,
                    bottom: -4,
                    minWidth: 16,
                    height: 15,
                    padding: '0 4px',
                    borderRadius: 999,
                    background: '#ef4444',
                    color: '#fff',
                    fontSize: 9,
                    fontWeight: 800,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    border: '1.5px solid var(--bg-panel)',
                    boxShadow: '0 1px 4px rgba(239,68,68,0.5)'
                  }}
                >
                  {g.unreadTotal > 99 ? '99+' : g.unreadTotal}
                </span>
              )}
            </button>
            {isAfter && (
              <div
                style={{
                  position: 'absolute',
                  bottom: -4,
                  left: 8,
                  right: 8,
                  height: 3,
                  borderRadius: 999,
                  background: 'var(--accent)',
                  boxShadow: '0 0 6px var(--accent)',
                  zIndex: 10,
                  pointerEvents: 'none'
                }}
              />
            )}
          </div>
        );
      })}

      {/* 四色方格「自媒体矩阵」集合图标（数量为 0 时不显示多余的 0 徽章） */}
      <button
        className={`rail-item ${selectedPlatform === 'SOCIAL_MATRIX' ? 'active' : ''}`}
        onClick={() => onSelectPlatform('SOCIAL_MATRIX')}
        title={`自媒体社交矩阵（小红书 / B站 / 抖音 / X / YouTube / 头条，共 ${socialCount} 个，在线 ${socialOnline}${socialUnread > 0 ? `，未读 ${socialUnread} 条` : ''}）`}
      >
        <PlatformIcon platform="social_matrix" size={28} />
        {socialCount > 0 && <span className="rail-count">{socialCount}</span>}
        {socialUnread > 0 && (
          <span
            style={{
              position: 'absolute',
              right: -5,
              bottom: -4,
              minWidth: 16,
              height: 15,
              padding: '0 4px',
              borderRadius: 999,
              background: '#ef4444',
              color: '#fff',
              fontSize: 9,
              fontWeight: 800,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              border: '1.5px solid var(--bg-panel)'
            }}
          >
            {socialUnread > 99 ? '99+' : socialUnread}
          </span>
        )}
      </button>

      {/* 一键智能排序快捷图标 */}
      {onChangePlatformOrder && (
        <button
          className="rail-item"
          style={{ width: 32, height: 28, borderRadius: 8, background: 'var(--accent-soft)', color: 'var(--accent)' }}
          onClick={handleSmartSort}
          title="一键智能排序左侧平台图标（未读消息优先 → 运行活跃优先 → 高频常用优先；也可直接按住任意图标上下拖动）"
        >
          <Sparkles size={14} />
        </button>
      )}

      <div className="rail-sep" />

      {/* 本机开发与桌面 AI 快捷唤起（Antigravity / Cursor / VS Code / Chrome） */}
      {installedApps.map((app) => (
        <button
          key={app.id}
          className="rail-item"
          style={{ width: 34, height: 34, borderRadius: 10 }}
          onClick={() => onLaunchApp(app)}
          title={`一键唤起本机 ${app.name}`}
        >
          <span
            style={{
              width: 24,
              height: 24,
              borderRadius: 6,
              background: app.id === 'antigravity' || app.id === 'cursor' ? '#18181b' : `${app.color}20`,
              color: app.id === 'antigravity' || app.id === 'cursor' ? '#ffffff' : app.color,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 10,
              fontWeight: 900
            }}
          >
            {app.short}
          </span>
        </button>
      ))}

      <div style={{ flex: 1 }} />

      <button className="rail-item" style={{ width: 34, height: 34 }} onClick={onOpenNewAccount} title="新增隔离账号">
        <Plus size={16} color="var(--accent)" />
      </button>
      <button className="rail-item" style={{ width: 34, height: 34 }} onClick={onOpenDesktopAi} title="管理本机桌面 AI 与 MCP">
        <Settings size={15} color="var(--text-secondary)" />
      </button>
      <button className="rail-item" style={{ width: 34, height: 34 }} onClick={onOpenDataFolder} title="打开本地数据隔离目录">
        <FolderOpen size={15} color="var(--text-secondary)" />
      </button>

      {/* 右键智能排序快捷菜单 */}
      {ctxMenu && (
        <div
          onClick={(e) => e.stopPropagation()}
          style={{
            position: 'fixed',
            left: ctxMenu.x,
            top: ctxMenu.y,
            zIndex: 9999,
            width: 190,
            background: 'var(--bg-card)',
            border: '1px solid var(--border-strong)',
            borderRadius: 10,
            padding: 5,
            boxShadow: 'var(--shadow-lg)',
            display: 'flex',
            flexDirection: 'column',
            gap: 2
          }}
        >
          <div style={{ fontSize: 10.5, fontWeight: 700, color: 'var(--text-muted)', padding: '3px 8px' }}>
            {ctxMenu.name} · 图标排序
          </div>
          <button
            className="btn btn-sm"
            style={{ justifyContent: 'flex-start', border: 'none', background: 'transparent' }}
            onClick={() => {
              handlePinTop(ctxMenu.name);
              setCtxMenu(null);
            }}
          >
            <ArrowUpToLine size={12} color="var(--accent)" /> 置顶到第一位
          </button>
          <button
            className="btn btn-sm"
            style={{ justifyContent: 'flex-start', border: 'none', background: 'transparent' }}
            onClick={() => {
              handleSmartSort();
              setCtxMenu(null);
            }}
          >
            <Sparkles size={12} color="#d97706" /> 智能排序（未读/活跃优先）
          </button>
          <button
            className="btn btn-sm"
            style={{ justifyContent: 'flex-start', border: 'none', background: 'transparent', color: 'var(--text-secondary)' }}
            onClick={() => {
              handleResetOrder();
              setCtxMenu(null);
            }}
          >
            <RotateCcw size={12} /> 恢复默认排序
          </button>
        </div>
      )}
    </aside>
  );
};
