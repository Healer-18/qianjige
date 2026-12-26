import React from 'react';
import { FolderOpen, Plus, Settings } from 'lucide-react';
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
}

interface Props {
  accounts: AccountItem[];
  openAccountIds: string[];
  selectedPlatform: string; // 'ALL' | 'SOCIAL_MATRIX' | 具体平台名
  pinnedPlatforms?: string[];
  detectedApps: DetectedApp[];
  onSelectPlatform: (platform: string) => void;
  onOpenNewAccount: () => void;
  onLaunchApp: (app: DetectedApp) => void;
  onOpenDesktopAi: () => void;
  onOpenDataFolder: () => void;
}

// 左侧固定推荐顺序（所有 AI、自定义网站、高频或被拉出/多开的自媒体平台均独立展示）
const AI_ORDER = ['Muse', 'ChatGPT', 'Grok', 'Claude', 'DeepSeek', 'Gemini', '豆包', 'Kimi', '通义千问', '谷歌邮箱', '抖音', '小红书', 'B站', 'X (推特)', 'YouTube', 'TikTok', '今日头条'];

export const LeftLauncher: React.FC<Props> = ({
  accounts,
  openAccountIds,
  selectedPlatform,
  pinnedPlatforms = [],
  detectedApps,
  onSelectPlatform,
  onOpenNewAccount,
  onLaunchApp,
  onOpenDesktopAi,
  onOpenDataFolder
}) => {
  const platformCountMap = new Map<string, number>();
  for (const acc of accounts) {
    platformCountMap.set(acc.platform, (platformCountMap.get(acc.platform) || 0) + 1);
  }
  const pinnedSet = new Set(pinnedPlatforms);

  const aiMap = new Map<string, PlatformGroup>();
  let socialCount = 0;
  let socialOnline = 0;

  for (const acc of accounts) {
    const isOnline = openAccountIds.includes(acc.id);
    // 自媒体平台：若已被用户拉出固定到左栏、当前正在查看该平台、或者该平台账号数 >= 2（多开），则独立显示在最左侧竖栏！
    const shouldElevateSocial =
      acc.platform === '谷歌邮箱' ||
      pinnedSet.has(acc.platform) ||
      selectedPlatform === acc.platform ||
      (platformCountMap.get(acc.platform) || 0) >= 2;

    if (acc.category === 'social' && !shouldElevateSocial) {
      socialCount += 1;
      if (isOnline) socialOnline += 1;
      continue;
    }
    const existing = aiMap.get(acc.platform);
    if (existing) {
      existing.count += 1;
      if (isOnline) existing.onlineCount += 1;
      if (!existing.iconUrl && acc.iconUrl) existing.iconUrl = acc.iconUrl;
    } else {
      aiMap.set(acc.platform, {
        name: acc.platform,
        badge: acc.badge,
        color: acc.color,
        iconUrl: acc.iconUrl,
        category: acc.category,
        count: 1,
        onlineCount: isOnline ? 1 : 0
      });
    }
  }

  const aiGroups = Array.from(aiMap.values()).sort((a, b) => {
    const ia = AI_ORDER.indexOf(a.name);
    const ib = AI_ORDER.indexOf(b.name);
    return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
  });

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
      </button>

      <div className="rail-sep" />

      {/* 核心 AI 平台图标（清爽固定顺序） */}
      {aiGroups.map((g) => {
        const active = selectedPlatform === g.name;
        return (
          <button
            key={g.name}
            className={`rail-item ${active ? 'active' : ''}`}
            onClick={() => onSelectPlatform(g.name)}
            title={`${g.name}（共 ${g.count} 个隔离号，在线 ${g.onlineCount}）`}
          >
            <PlatformIcon platform={g.name} size={28} iconUrl={g.iconUrl} fallbackBadge={g.badge} fallbackColor={g.color} />
            <span className="rail-count">{g.count}</span>
          </button>
        );
      })}

      {/* 原帖同款：四色方格「自媒体矩阵」集合图标（把小红书/B站/抖音/X/YouTube/头条全部收纳，侧栏极度清爽！） */}
      <button
        className={`rail-item ${selectedPlatform === 'SOCIAL_MATRIX' ? 'active' : ''}`}
        onClick={() => onSelectPlatform('SOCIAL_MATRIX')}
        title={`自媒体社交矩阵（小红书 / B站 / 抖音 / X / YouTube / 头条，共 ${socialCount} 个，在线 ${socialOnline}）`}
      >
        <PlatformIcon platform="social_matrix" size={28} />
        <span className="rail-count">{socialCount}</span>
      </button>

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
              fontSize: 10.5,
              fontWeight: 900
            }}
          >
            {app.id === 'antigravity' ? 'A' : app.short}
          </span>
        </button>
      ))}

      <div style={{ flex: 1 }} />

      {/* 底部 + 新增与设置/数据目录 */}
      <button
        className="rail-item"
        style={{ width: 34, height: 34, borderRadius: 10, color: 'var(--accent)' }}
        onClick={onOpenNewAccount}
        title="新增独立隔离账号或自定义平台"
      >
        <Plus size={16} />
      </button>

      <button
        className="rail-item"
        style={{ width: 34, height: 34, borderRadius: 10 }}
        onClick={onOpenDesktopAi}
        title="桌面 AI 与本机软件管理"
      >
        <Settings size={15} color="var(--text-secondary)" />
      </button>

      <button
        className="rail-item"
        style={{ width: 32, height: 32, borderRadius: 9 }}
        onClick={onOpenDataFolder}
        title="打开本机数据存储目录"
      >
        <FolderOpen size={14} color="var(--text-muted)" />
      </button>
    </aside>
  );
};
