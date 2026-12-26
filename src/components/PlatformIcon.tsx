import React, { useState } from 'react';

interface Props {
  platform: string;
  size?: number;
  iconUrl?: string;
  fallbackBadge?: string;
  fallbackColor?: string;
}

// 精准高辨识度品牌矢量图标（支持自定义网址自动拉取的真实高清图标，覆盖主流 AI 与自媒体矩阵平台）
export const PlatformIcon: React.FC<Props> = ({
  platform,
  size = 24,
  iconUrl,
  fallbackBadge = 'AI',
  fallbackColor = '#2563eb'
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const key = platform.toLowerCase();
  const radius = Math.round(size * 0.28);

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

  // 1. Meta Muse（官网同款蓝色手写体 m 徽标）
  if (key.includes('muse')) {
    return (
      <svg width={size} height={size} viewBox="0 0 32 32" style={{ borderRadius: radius, flexShrink: 0 }}>
        <rect width="32" height="32" rx="8" fill="#eef6ff" />
        <path
          d="M7.5 22.5 C8.8 14 11 10.5 12.6 10.5 C14.1 10.5 13.6 18 14.3 19.5 C15.2 14.2 17.5 10.2 19.1 10.2 C20.6 10.2 19.8 17.5 20.6 19.8 C21.5 15.8 23.2 12.2 24.5 12.2 C25.2 12.2 24.7 19 25.2 21.8"
          fill="none"
          stroke="#0066ff"
          strokeWidth="2.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  // 2. DeepSeek（标志性深邃蓝鲸鱼图标）
  if (key.includes('deepseek')) {
    return (
      <svg width={size} height={size} viewBox="0 0 32 32" style={{ borderRadius: radius, flexShrink: 0 }}>
        <rect width="32" height="32" rx="8" fill="#4d6bfe" />
        <path
          d="M24.2 12.2c-.8.4-1.7.8-2.4 1.5-.9-2.8-3.6-4.5-6.9-4.5-4.3 0-7.7 3.2-7.7 7.3 0 3.9 3.3 6.6 8 6.6 3.5 0 6.2-1.7 7.3-4.6 1.2-.5 2.4-1.3 3-2.4-.9.1-1.7-.1-2.2-.5.8-.7 1.3-2 .9-3.4z"
          fill="#ffffff"
        />
        <circle cx="13.2" cy="15.8" r="1.2" fill="#4d6bfe" />
      </svg>
    );
  }

  // 3. ChatGPT（经典绿底六瓣花结）
  if (key.includes('chatgpt') || key.includes('gpt')) {
    return (
      <svg width={size} height={size} viewBox="0 0 32 32" style={{ borderRadius: radius, flexShrink: 0 }}>
        <rect width="32" height="32" rx="8" fill="#10a37f" />
        <g stroke="#ffffff" strokeWidth="1.9" fill="none" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="16" cy="16" r="3.4" />
          <path d="M16 7.5c2.2 0 4 1.4 4.4 3.4l-4.4 2.5" />
          <path d="M23.4 11.7c1.1 1.9.7 4.2-.8 5.5l-4.4-2.5" />
          <path d="M23.4 20.3c-1.1 1.9-3.3 2.7-5.2 2l0-5" />
          <path d="M16 24.5c-2.2 0-4-1.4-4.4-3.4l4.4-2.5" />
          <path d="M8.6 20.3c-1.1-1.9-.7-4.2.8-5.5l4.4 2.5" />
          <path d="M8.6 11.7c1.1-1.9 3.3-2.7 5.2-2l0 5" />
        </g>
      </svg>
    );
  }

  // 4. Gemini（Google 标志性四芒星渐变）
  if (key.includes('gemini')) {
    return (
      <svg width={size} height={size} viewBox="0 0 32 32" style={{ borderRadius: radius, flexShrink: 0 }}>
        <defs>
          <linearGradient id="gemGrad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#1a73e8" />
            <stop offset="55%" stopColor="#7c4dff" />
            <stop offset="100%" stopColor="#d96570" />
          </linearGradient>
        </defs>
        <rect width="32" height="32" rx="8" fill="#0f172a" />
        <path
          d="M16 5.5C16.8 11.6 20.4 15.2 26.5 16 20.4 16.8 16.8 20.4 16 26.5 15.2 20.4 11.6 16.8 5.5 16 11.6 15.2 15.2 11.6 16 5.5Z"
          fill="url(#gemGrad)"
        />
      </svg>
    );
  }

  // 5b. Claude（暖橙色经典太阳放射星标）
  if (key.includes('claude')) {
    return (
      <svg width={size} height={size} viewBox="0 0 32 32" style={{ borderRadius: radius, flexShrink: 0 }}>
        <rect width="32" height="32" rx="8" fill="#d97757" />
        <g stroke="#ffffff" strokeWidth="2.1" strokeLinecap="round">
          <line x1="16" y1="6.5" x2="16" y2="25.5" />
          <line x1="6.5" y1="16" x2="25.5" y2="16" />
          <line x1="9.3" y1="9.3" x2="22.7" y2="22.7" />
          <line x1="22.7" y1="9.3" x2="9.3" y2="22.7" />
        </g>
        <circle cx="16" cy="16" r="2.8" fill="#d97757" />
      </svg>
    );
  }

  // 5c. 自媒体矩阵集合（原帖同款四色方格集合图标）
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

  // 5. Grok（经典黑底斜轨星环）
  if (key.includes('grok')) {
    return (
      <svg width={size} height={size} viewBox="0 0 32 32" style={{ borderRadius: radius, flexShrink: 0 }}>
        <rect width="32" height="32" rx="8" fill="#111114" />
        <circle cx="16" cy="16" r="7.5" fill="none" stroke="#ffffff" strokeWidth="2.2" />
        <path d="M9.5 23.5L23 8.5" stroke="#ffffff" strokeWidth="2.5" strokeLinecap="round" />
      </svg>
    );
  }

  // 6. Kimi（深空黑蓝星点 K 标）
  if (key.includes('kimi')) {
    return (
      <svg width={size} height={size} viewBox="0 0 32 32" style={{ borderRadius: radius, flexShrink: 0 }}>
        <rect width="32" height="32" rx="8" fill="#0b1220" />
        <path d="M11 9v14M20.5 9l-8 7 8.5 7" stroke="#ffffff" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" fill="none" />
        <circle cx="22.5" cy="9.5" r="2" fill="#38bdf8" />
      </svg>
    );
  }

  // 7. 通义千问
  if (key.includes('通义') || key.includes('qwen')) {
    return (
      <svg width={size} height={size} viewBox="0 0 32 32" style={{ borderRadius: radius, flexShrink: 0 }}>
        <defs>
          <linearGradient id="qwenGrad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#6366f1" />
            <stop offset="100%" stopColor="#8b5cf6" />
          </linearGradient>
        </defs>
        <rect width="32" height="32" rx="8" fill="url(#qwenGrad)" />
        <path
          d="M16 7.5l7.2 4.2v8.6L16 24.5l-7.2-4.2v-8.6L16 7.5z"
          fill="none"
          stroke="#ffffff"
          strokeWidth="2.1"
          strokeLinejoin="round"
        />
        <circle cx="16" cy="16" r="2.8" fill="#ffffff" />
      </svg>
    );
  }

  // 8. 豆包
  if (key.includes('豆包') || key.includes('doubao')) {
    return (
      <svg width={size} height={size} viewBox="0 0 32 32" style={{ borderRadius: radius, flexShrink: 0 }}>
        <rect width="32" height="32" rx="8" fill="#10b981" />
        <circle cx="16" cy="17" r="7.5" fill="#ffffff" />
        <circle cx="13.4" cy="16.5" r="1.3" fill="#065f46" />
        <circle cx="18.6" cy="16.5" r="1.3" fill="#065f46" />
        <path d="M13.8 19.6c1.2 1 3.2 1 4.4 0" stroke="#065f46" strokeWidth="1.4" strokeLinecap="round" fill="none" />
      </svg>
    );
  }

  // 9. X (Twitter 经典双线 X)
  if (key === 'x' || key.includes('推特') || key.includes('x (')) {
    return (
      <svg width={size} height={size} viewBox="0 0 32 32" style={{ borderRadius: radius, flexShrink: 0 }}>
        <rect width="32" height="32" rx="8" fill="#09090b" />
        <path
          d="M17.8 14.5L24.5 7h-1.8l-5.7 6.5L12.5 7H7.2l7 10-7 8h1.8l6-6.9 4.8 6.9h5.3l-7.3-10.5zm-2.4 2.8l-.8-1.1L9.7 8.4h2.5l4.5 6.3.8 1.1 5.8 8.1h-2.5l-5.4-6.6z"
          fill="#ffffff"
        />
      </svg>
    );
  }

  // 10. YouTube（红底白色播放三角）
  if (key.includes('youtube')) {
    return (
      <svg width={size} height={size} viewBox="0 0 32 32" style={{ borderRadius: radius, flexShrink: 0 }}>
        <rect width="32" height="32" rx="8" fill="#ff0000" />
        <path d="M13 11.2v9.6l8.5-4.8-8.5-4.8z" fill="#ffffff" />
      </svg>
    );
  }

  // 11. B站（粉色小电视）
  if (key.includes('b站') || key.includes('bilibili')) {
    return (
      <svg width={size} height={size} viewBox="0 0 32 32" style={{ borderRadius: radius, flexShrink: 0 }}>
        <rect width="32" height="32" rx="8" fill="#fb7299" />
        <path d="M11.5 8.5l2.5 2.5m6.5-2.5L18 11" stroke="#ffffff" strokeWidth="1.9" strokeLinecap="round" />
        <rect x="7.5" y="11" width="17" height="12.5" rx="3" fill="none" stroke="#ffffff" strokeWidth="2" />
        <line x1="12.5" y1="15.5" x2="12.5" y2="18.2" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" />
        <line x1="19.5" y1="15.5" x2="19.5" y2="18.2" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" />
      </svg>
    );
  }

  // 12. 小红书（标志性正红书签/小红书微标）
  if (key.includes('小红书')) {
    return (
      <svg width={size} height={size} viewBox="0 0 32 32" style={{ borderRadius: radius, flexShrink: 0 }}>
        <rect width="32" height="32" rx="8" fill="#ff2442" />
        <text
          x="16"
          y="19.8"
          textAnchor="middle"
          fill="#ffffff"
          fontSize="8.8"
          fontWeight="900"
          fontFamily="Microsoft YaHei UI, sans-serif"
        >
          小红书
        </text>
      </svg>
    );
  }

  // 13. 抖音 / TikTok（经典黑底红青故障风音符）
  if (key.includes('抖音') || key.includes('tiktok')) {
    return (
      <svg width={size} height={size} viewBox="0 0 32 32" style={{ borderRadius: radius, flexShrink: 0 }}>
        <rect width="32" height="32" rx="8" fill="#111116" />
        <path
          d="M19.4 9.2c1 1.4 2.4 2.2 4 2.3v2.7c-1.5-.1-2.8-.6-4-1.4v5.7a5.2 5.2 0 11-5.2-5.2c.4 0 .8 0 1.2.1v2.8a2.4 2.4 0 101.3 2.2V8.2h2.7v1z"
          fill="#25f4ee"
          transform="translate(-1,-0.8)"
        />
        <path
          d="M19.4 9.2c1 1.4 2.4 2.2 4 2.3v2.7c-1.5-.1-2.8-.6-4-1.4v5.7a5.2 5.2 0 11-5.2-5.2c.4 0 .8 0 1.2.1v2.8a2.4 2.4 0 101.3 2.2V8.2h2.7v1z"
          fill="#fe2c55"
          transform="translate(1,0.8)"
        />
        <path
          d="M19.4 9.2c1 1.4 2.4 2.2 4 2.3v2.7c-1.5-.1-2.8-.6-4-1.4v5.7a5.2 5.2 0 11-5.2-5.2c.4 0 .8 0 1.2.1v2.8a2.4 2.4 0 101.3 2.2V8.2h2.7v1z"
          fill="#ffffff"
        />
      </svg>
    );
  }

  // 14b. 谷歌邮箱 Gmail（经典四色信封 M 标志）
  if (key.includes('gmail') || key.includes('谷歌邮箱') || key.includes('邮箱')) {
    return (
      <svg width={size} height={size} viewBox="0 0 32 32" style={{ borderRadius: radius, flexShrink: 0 }}>
        <rect width="32" height="32" rx="8" fill="#ffffff" />
        <path d="M6.5 23V11.2l4.5 3.4V23H8a1.5 1.5 0 01-1.5-1.5z" fill="#4285f4" />
        <path d="M25.5 23V11.2L21 14.6V23h3a1.5 1.5 0 001.5-1.5z" fill="#34a853" />
        <path d="M21 14.6l4.5-3.4V9.8a1.8 1.8 0 00-2.9-1.4L21 9.6v5z" fill="#fbbc05" />
        <path d="M11 14.6V9.6l5 3.8 5-3.8v5l-5 3.8-5-3.8z" fill="#ea4335" />
        <path d="M6.5 11.2V9.8a1.8 1.8 0 012.9-1.4l1.6 1.2v5l-4.5-3.4z" fill="#c5221f" />
      </svg>
    );
  }

  // 14. 今日头条
  if (key.includes('头条')) {
    return (
      <svg width={size} height={size} viewBox="0 0 32 32" style={{ borderRadius: radius, flexShrink: 0 }}>
        <rect width="32" height="32" rx="8" fill="#f04142" />
        <rect x="8" y="9" width="16" height="4" rx="1.2" fill="#ffffff" />
        <rect x="8" y="15.5" width="7" height="7.5" rx="1.2" fill="#ffffff" />
        <rect x="17" y="15.5" width="7" height="2.8" rx="1" fill="#ffffff" opacity="0.9" />
        <rect x="17" y="20.2" width="7" height="2.8" rx="1" fill="#ffffff" opacity="0.9" />
      </svg>
    );
  }

  // 默认自定义站点图标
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
