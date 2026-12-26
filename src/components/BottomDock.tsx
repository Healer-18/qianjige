import React, { useState } from 'react';
import { Building2, ChevronDown, ChevronUp, MessageSquareText } from 'lucide-react';
import { LayoutMode } from '../types';
import { PlatformIcon } from './PlatformIcon';

interface Props {
  layoutMode: LayoutMode;
  onChangeLayout: (mode: LayoutMode) => void;
  onOpenPlatform: (platformId: string) => void;
  onOpenOffice: () => void;
  onOpenGroupChat: () => void;
}

const DOCK_PLATFORMS = [
  { id: 'gmail', label: '谷歌邮箱', badge: '邮', color: '#ea4335' },
  { id: 'x', label: 'X', badge: 'X', color: '#475569' },
  { id: 'youtube', label: 'YouTube', badge: 'YT', color: '#dc2626' },
  { id: 'bilibili', label: 'B站', badge: 'B', color: '#ec4899' },
  { id: 'xhs', label: '小红书', badge: '红', color: '#f43f5e' },
  { id: 'douyin', label: '抖音', badge: '抖', color: '#a855f7' },
  { id: 'tiktok', label: 'TikTok', badge: 'TK', color: '#06b6d4' },
  { id: 'toutiao', label: '头条', badge: '头', color: '#ef4444' }
];

export const BottomDock: React.FC<Props> = ({
  onOpenPlatform,
  onOpenOffice,
  onOpenGroupChat
}) => {
  const [collapsed, setCollapsed] = useState(false);

  if (collapsed) {
    return (
      <div className="bottom-dock-wrap">
        <button className="bottom-dock" style={{ cursor: 'pointer', padding: '5px 14px' }} onClick={() => setCollapsed(false)}>
          <ChevronUp size={14} color="var(--accent)" />
          <span style={{ fontSize: 12, fontWeight: 600 }}>展开社交矩阵栏</span>
        </button>
      </div>
    );
  }

  return (
    <div className="bottom-dock-wrap">
      <div className="bottom-dock">
        <button className="dock-item" onClick={onOpenGroupChat} title="向多个 AI 账号一键同步群发消息">
          <MessageSquareText size={14} color="var(--accent)" />
          <span>群聊</span>
        </button>

        <button className="dock-item" onClick={onOpenOffice} title="切换到 2D 机能办公室实时看板">
          <Building2 size={14} color="#34d399" />
          <span>办公室</span>
        </button>

        <div style={{ width: 1, height: 18, background: 'var(--border)', margin: '0 2px' }} />

        {DOCK_PLATFORMS.map((p) => (
          <button
            key={p.id}
            className="dock-item"
            onClick={() => onOpenPlatform(p.id)}
            title={`一键拉出 ${p.label} 独立隔离窗口`}
          >
            <PlatformIcon platform={p.label} size={22} fallbackBadge={p.badge} fallbackColor={p.color} />
            <span>{p.label}</span>
          </button>
        ))}

        <div style={{ width: 1, height: 18, background: 'var(--border)', margin: '0 2px' }} />

        <button className="mini-icon-btn" onClick={() => setCollapsed(true)} title="收起底部快捷栏">
          <ChevronDown size={14} />
        </button>
      </div>
    </div>
  );
};
