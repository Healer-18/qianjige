import React from 'react';

/**
 * 千机阁 · 专属东方极客矢量 Logo（墨金飞檐机枢印）
 */
export const QianJiLogo: React.FC<{ size?: number }> = ({ size = 24 }) => {
  const uid = React.useId().replace(/:/g, '');
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      style={{ display: 'block', flexShrink: 0 }}
    >
      <defs>
        <linearGradient id={`qj-bg-${uid}`} x1="6" y1="4" x2="58" y2="60" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#1f1b24" />
          <stop offset="55%" stopColor="#121117" />
          <stop offset="100%" stopColor="#261317" />
        </linearGradient>
        <linearGradient id={`qj-seal-${uid}`} x1="12" y1="10" x2="52" y2="54" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#f59e0b" />
          <stop offset="48%" stopColor="#e11d48" />
          <stop offset="100%" stopColor="#be123c" />
        </linearGradient>
        <linearGradient id={`qj-gold-${uid}`} x1="16" y1="14" x2="48" y2="50" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#fef3c7" />
          <stop offset="55%" stopColor="#fbbf24" />
          <stop offset="100%" stopColor="#f59e0b" />
        </linearGradient>
      </defs>

      {/* 深墨圆角方印底 */}
      <rect x="2" y="2" width="60" height="60" rx="16" fill={`url(#qj-bg-${uid})`} />
      {/* 细鎏金外框 */}
      <rect x="4" y="4" width="56" height="56" rx="14" stroke={`url(#qj-gold-${uid})`} strokeOpacity="0.42" strokeWidth="1.5" />

      {/* 八角机枢外环（象征多号独立隔离阵列） */}
      <polygon
        points="32,9 48,16 55,32 48,48 32,55 16,48 9,32 16,16"
        stroke={`url(#qj-seal-${uid})`}
        strokeWidth="2.2"
        fill="rgba(225,29,72,0.12)"
      />

      {/* 阁楼飞檐 + 抽象“千”字中枢核心 */}
      <path
        d="M19 23.5L32 15.5L45 23.5"
        stroke={`url(#qj-gold-${uid})`}
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M18 32.5H46"
        stroke={`url(#qj-gold-${uid})`}
        strokeWidth="3.4"
        strokeLinecap="round"
      />
      <path
        d="M32 21V48"
        stroke={`url(#qj-gold-${uid})`}
        strokeWidth="3.6"
        strokeLinecap="round"
      />

      {/* 机枢四角能源节点 */}
      <circle cx="32" cy="15.5" r="2.6" fill="#fef3c7" />
      <circle cx="21.5" cy="42" r="2.3" fill="#fb7185" />
      <circle cx="42.5" cy="42" r="2.3" fill="#fb7185" />
      <circle cx="32" cy="32.5" r="3.4" fill="#e11d48" stroke="#fef3c7" strokeWidth="1.4" />
    </svg>
  );
};
