import React from 'react';

interface Props {
  variant?: number;
  size?: number;
  online?: boolean;
  accent?: string;
}

// 原帖同款萌系 3D 质感圆润小豆人头像（带状态光环、紫披风/小耳麦/极简款）
export const BeanAvatar: React.FC<Props> = ({
  variant = 0,
  size = 34,
  online = false,
  accent = '#22c55e'
}) => {
  const capeColors = ['#8b5cf6', '#3b82f6', '#f59e0b', '#ec4899'];
  const hasCape = variant % 2 === 1;
  const cape = capeColors[variant % capeColors.length];

  return (
    <div
      style={{
        width: size,
        height: size,
        borderRadius: '50%',
        background: 'var(--bg-panel-2)',
        border: `2px solid ${online ? accent : 'var(--border)'}`,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
        position: 'relative',
        overflow: 'hidden'
      }}
    >
      <svg width={size * 0.86} height={size * 0.86} viewBox="0 0 40 40">
        <defs>
          <radialGradient id={`beanBody-${variant}`} cx="38%" cy="30%" r="70%">
            <stop offset="0%" stopColor="#fffaf0" />
            <stop offset="55%" stopColor="#ebd9bc" />
            <stop offset="100%" stopColor="#c9b18c" />
          </radialGradient>
        </defs>
        {/* 身体轮廓 */}
        <path
          d="M11 33 C10 21 12 9 20 9 C28 9 30 21 29 33 C29 36 25 37 20 37 C15 37 11 36 11 33 Z"
          fill={`url(#beanBody-${variant})`}
        />
        {/* 装饰小披风 */}
        {hasCape && (
          <path
            d="M11.5 23 Q20 26.5 28.5 23 L30 34 Q20 36.5 10 34 Z"
            fill={cape}
            opacity="0.88"
          />
        )}
        {/* 可爱小眼睛 */}
        <circle cx="16.5" cy="17.5" r="1.45" fill="#292524" />
        <circle cx="23.5" cy="17.5" r="1.45" fill="#292524" />
        {/* 柔和小腮红 */}
        <ellipse cx="14.3" cy="19.5" rx="1.6" ry="0.9" fill="#f43f5e" opacity="0.28" />
        <ellipse cx="25.7" cy="19.5" rx="1.6" ry="0.9" fill="#f43f5e" opacity="0.28" />
      </svg>
    </div>
  );
};
