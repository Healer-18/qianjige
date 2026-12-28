import React, { useState } from 'react';

import iconMuse from '../assets/platform-icons/muse.png';
import iconDeepSeek from '../assets/platform-icons/deepseek.png';
import iconKimi from '../assets/platform-icons/kimi.png';
import iconQwen from '../assets/platform-icons/qwen.png';
import iconDoubao from '../assets/platform-icons/doubao.png';
import iconChatGPT from '../assets/platform-icons/chatgpt.png';
import iconGemini from '../assets/platform-icons/gemini.png';
import iconClaude from '../assets/platform-icons/claude.png';
import iconGrok from '../assets/platform-icons/grok.png';
import iconGmail from '../assets/platform-icons/gmail.png';
import iconXhs from '../assets/platform-icons/xhs.png';
import iconBilibili from '../assets/platform-icons/bilibili.png';
import iconDouyin from '../assets/platform-icons/douyin.png';
import iconToutiao from '../assets/platform-icons/toutiao.png';
import iconX from '../assets/platform-icons/x.png';
import iconYoutube from '../assets/platform-icons/youtube.png';
import iconTiktok from '../assets/platform-icons/tiktok.png';

interface Props {
  platform: string;
  size?: number;
  iconUrl?: string;
  fallbackBadge?: string;
  fallbackColor?: string;
}

interface BuiltinIconMeta {
  src: string;
  bg?: string;
  pad?: number;
}

function matchBuiltinIcon(platform: string): BuiltinIconMeta | null {
  const key = (platform || '').toLowerCase();
  if (key.includes('muse')) return { src: iconMuse, bg: '#ffffff', pad: 1 };
  if (key.includes('deepseek')) return { src: iconDeepSeek, bg: '#ffffff', pad: 1 };
  if (key.includes('kimi')) return { src: iconKimi };
  if (key.includes('通义') || key.includes('qwen')) return { src: iconQwen, bg: '#ffffff', pad: 1 };
  if (key.includes('豆包') || key.includes('doubao')) return { src: iconDoubao, bg: '#ffffff', pad: 0 };
  if (key.includes('chatgpt') || key.includes('openai') || key.includes('gpt')) return { src: iconChatGPT, bg: '#ffffff', pad: 2 };
  if (key.includes('gemini')) return { src: iconGemini, bg: '#ffffff', pad: 2 };
  if (key.includes('claude')) return { src: iconClaude };
  if (key.includes('grok')) return { src: iconGrok };
  if (key.includes('gmail') || key.includes('谷歌邮箱') || key.includes('邮箱')) return { src: iconGmail, bg: '#ffffff', pad: 2 };
  if (key.includes('小红书')) return { src: iconXhs };
  if (key.includes('b站') || key.includes('bilibili')) return { src: iconBilibili };
  if (key.includes('抖音')) return { src: iconDouyin };
  if (key.includes('tiktok')) return { src: iconTiktok };
  if (key.includes('头条')) return { src: iconToutiao, bg: '#ffffff', pad: 0 };
  if (key === 'x' || key.includes('推特') || key.includes('x (')) return { src: iconX };
  if (key.includes('youtube')) return { src: iconYoutube, bg: '#ffffff', pad: 1 };
  return null;
}

// 全部内置平台使用官网原版高清图标（本地静态打包，0 网络依赖、绝不变形失真）
export const PlatformIcon: React.FC<Props> = ({
  platform,
  size = 24,
  iconUrl,
  fallbackBadge = 'AI',
  fallbackColor = '#2563eb'
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const key = (platform || '').toLowerCase();
  const radius = Math.round(size * 0.26);

  // 自媒体矩阵集合（四色方格图标）
  if (key === 'social_matrix' || key.includes('矩阵')) {
    return (
      <svg width={size} height={size} viewBox="0 0 32 32" style={{ borderRadius: radius, flexShrink: 0 }}>
        <rect width="32" height="32" rx="8" fill="#ffffff" />
        <rect x="6" y="6" width="8.5" height="8.5" rx="2.5" fill="#f59e0b" />
        <rect x="17.5" y="6" width="8.5" height="8.5" rx="2.5" fill="#ef4444" />
        <rect x="6" y="17.5" width="8.5" height="8.5" rx="2.5" fill="#3b82f6" />
        <rect x="17.5" y="17.5" width="8.5" height="8.5" rx="2.5" fill="#10b981" />
      </svg>
    );
  }

  // 自定义站点外部高清图标优先
  if (iconUrl && !imgFailed) {
    return (
      <img
        src={iconUrl}
        alt={platform}
        width={size}
        height={size}
        onError={() => setImgFailed(true)}
        style={{
          width: size,
          height: size,
          borderRadius: radius,
          objectFit: 'contain',
          background: '#ffffff',
          padding: 2,
          flexShrink: 0,
          display: 'block'
        }}
      />
    );
  }

  // 17 个主流 AI 与自媒体平台官方高清原版图标
  const builtin = matchBuiltinIcon(platform);
  if (builtin) {
    const pad = builtin.pad ? Math.max(1, Math.round((size * builtin.pad) / 22)) : 0;
    return (
      <img
        src={builtin.src}
        alt={platform}
        width={size}
        height={size}
        draggable={false}
        style={{
          width: size,
          height: size,
          borderRadius: radius,
          objectFit: builtin.bg ? 'contain' : 'cover',
          background: builtin.bg || 'transparent',
          padding: pad,
          boxSizing: 'border-box',
          flexShrink: 0,
          display: 'block'
        }}
      />
    );
  }

  // 默认自定义站点文字徽标
  return (
    <span
      style={{
        width: size,
        height: size,
        borderRadius: radius,
        background: fallbackColor,
        color: '#fff',
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontSize: Math.max(10, Math.round(size * 0.44)),
        fontWeight: 800,
        flexShrink: 0
      }}
    >
      {fallbackBadge}
    </span>
  );
};
