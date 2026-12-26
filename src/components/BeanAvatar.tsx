import React from 'react';

export type CharacterArchetype =
  | 'commander'
  | 'mecha'
  | 'fox'
  | 'astronaut'
  | 'owl'
  | 'hacker'
  | 'panda'
  | 'courier'
  | 'bunny'
  | 'tvbot'
  | 'djshiba'
  | 'scout';

export interface CharacterPersona {
  archetype: CharacterArchetype;
  title: string;
  bgStart: string;
  bgEnd: string;
  ring: string;
  suitColor: string;
  accentColor: string;
}

const ARCHETYPE_LIST: CharacterArchetype[] = [
  'commander',
  'mecha',
  'fox',
  'astronaut',
  'owl',
  'hacker',
  'panda',
  'courier',
  'bunny',
  'tvbot',
  'djshiba',
  'scout'
];

export const PERSONA_MAP: Record<CharacterArchetype, CharacterPersona> = {
  commander: {
    archetype: 'commander',
    title: '鎏金主控官',
    bgStart: '#2d1421',
    bgEnd: '#4c1d2c',
    ring: '#fbbf24',
    suitColor: '#e11d48',
    accentColor: '#fbbf24'
  },
  mecha: {
    archetype: 'mecha',
    title: '深蓝机甲师',
    bgStart: '#0f2344',
    bgEnd: '#1e3a8a',
    ring: '#38bdf8',
    suitColor: '#2563eb',
    accentColor: '#38bdf8'
  },
  fox: {
    archetype: 'fox',
    title: '翡翠灵狐',
    bgStart: '#0c2e28',
    bgEnd: '#115e59',
    ring: '#10b981',
    suitColor: '#059669',
    accentColor: '#34d399'
  },
  astronaut: {
    archetype: 'astronaut',
    title: '星际领航员',
    bgStart: '#1f1645',
    bgEnd: '#3b1d7a',
    ring: '#a78bfa',
    suitColor: '#7c3aed',
    accentColor: '#c4b5fd'
  },
  owl: {
    archetype: 'owl',
    title: '博学猫头鹰',
    bgStart: '#3a2010',
    bgEnd: '#78350f',
    ring: '#f59e0b',
    suitColor: '#d97706',
    accentColor: '#fde68a'
  },
  hacker: {
    archetype: 'hacker',
    title: '暗影极客',
    bgStart: '#111827',
    bgEnd: '#27272a',
    ring: '#e4e4e7',
    suitColor: '#18181b',
    accentColor: '#22d3ee'
  },
  panda: {
    archetype: 'panda',
    title: '国风熊猫侠',
    bgStart: '#122c2b',
    bgEnd: '#1e403d',
    ring: '#2dd4bf',
    suitColor: '#0f172a',
    accentColor: '#5eead4'
  },
  courier: {
    archetype: 'courier',
    title: '礼帽信使',
    bgStart: '#3d1515',
    bgEnd: '#7f1d1d',
    ring: '#f87171',
    suitColor: '#dc2626',
    accentColor: '#fde047'
  },
  bunny: {
    archetype: 'bunny',
    title: '种草兔兔',
    bgStart: '#451428',
    bgEnd: '#831843',
    ring: '#fb7185',
    suitColor: '#f43f5e',
    accentColor: '#fbcfe8'
  },
  tvbot: {
    archetype: 'tvbot',
    title: '弹幕小电视',
    bgStart: '#42172f',
    bgEnd: '#86195a',
    ring: '#f472b6',
    suitColor: '#ec4899',
    accentColor: '#67e8f9'
  },
  djshiba: {
    archetype: 'djshiba',
    title: '电音潮柴',
    bgStart: '#181433',
    bgEnd: '#312e81',
    ring: '#f43f5e',
    suitColor: '#111827',
    accentColor: '#22d3ee'
  },
  scout: {
    archetype: 'scout',
    title: '情报侦察兵',
    bgStart: '#14263a',
    bgEnd: '#1e3a5f',
    ring: '#60a5fa',
    suitColor: '#0284c7',
    accentColor: '#fbbf24'
  }
};

export function resolveCharacterPersona(
  platform?: string,
  isMaster?: boolean,
  variant = 0
): CharacterPersona {
  if (isMaster) return PERSONA_MAP.commander;
  const p = (platform || '').toLowerCase();
  if (p.includes('muse')) return variant % 2 === 0 ? PERSONA_MAP.commander : PERSONA_MAP.astronaut;
  if (p.includes('deepseek')) return PERSONA_MAP.mecha;
  if (p.includes('chatgpt') || p.includes('gpt')) return PERSONA_MAP.fox;
  if (p.includes('gemini')) return PERSONA_MAP.astronaut;
  if (p.includes('claude')) return PERSONA_MAP.owl;
  if (p.includes('grok')) return PERSONA_MAP.hacker;
  if (p.includes('豆包') || p.includes('kimi') || p.includes('千问')) return PERSONA_MAP.panda;
  if (p.includes('邮箱') || p.includes('gmail')) return PERSONA_MAP.courier;
  if (p.includes('小红书')) return PERSONA_MAP.bunny;
  if (p.includes('b站') || p.includes('bilibili')) return PERSONA_MAP.tvbot;
  if (p.includes('抖音') || p.includes('tiktok')) return PERSONA_MAP.djshiba;
  if (p.includes('x') || p.includes('推特') || p.includes('youtube') || p.includes('头条')) return PERSONA_MAP.scout;
  return PERSONA_MAP[ARCHETYPE_LIST[Math.abs(variant) % ARCHETYPE_LIST.length]];
}

interface Props {
  variant?: number;
  size?: number;
  online?: boolean;
  accent?: string;
  platform?: string;
  isMaster?: boolean;
}

/**
 * 千机阁 · 一人千面定制角色头像（12 款高辨识度赛博萌系角色，按平台/身份自动区分造型）
 */
export const BeanAvatar: React.FC<Props> = ({
  variant = 0,
  size = 34,
  online = false,
  accent,
  platform,
  isMaster
}) => {
  const uid = React.useId().replace(/:/g, '');
  const persona = resolveCharacterPersona(platform, isMaster, variant);
  const borderColor = online ? accent || '#22c55e' : persona.ring;

  return (
    <div
      style={{
        width: size,
        height: size,
        borderRadius: '50%',
        background: `linear-gradient(145deg, ${persona.bgStart}, ${persona.bgEnd})`,
        border: `2px solid ${borderColor}`,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
        position: 'relative',
        overflow: 'hidden',
        boxShadow: online ? `0 0 0 2px ${borderColor}33` : 'none'
      }}
      title={persona.title}
    >
      <svg width={size * 0.92} height={size * 0.92} viewBox="0 0 44 44">
        <defs>
          <radialGradient id={`face-${uid}`} cx="38%" cy="32%" r="68%">
            <stop offset="0%" stopColor={persona.archetype === 'mecha' ? '#e0f2fe' : persona.archetype === 'panda' ? '#ffffff' : '#fffaf0'} />
            <stop offset="65%" stopColor={persona.archetype === 'mecha' ? '#93c5fd' : persona.archetype === 'panda' ? '#f1f5f9' : '#f1dfc2'} />
            <stop offset="100%" stopColor={persona.archetype === 'mecha' ? '#3b82f6' : persona.archetype === 'panda' ? '#cbd5e1' : '#d5bc96'} />
          </radialGradient>
        </defs>

        {/* 1. 头部后方耳朵 / 头饰 */}
        {persona.archetype === 'fox' && (
          <>
            <polygon points="10,18 13,6 20,14" fill="#10b981" />
            <polygon points="34,18 31,6 24,14" fill="#10b981" />
            <polygon points="12,16 14,9 18,14" fill="#d1fae5" />
            <polygon points="32,16 30,9 26,14" fill="#d1fae5" />
          </>
        )}
        {persona.archetype === 'bunny' && (
          <>
            <ellipse cx="15.5" cy="9.5" rx="3.4" ry="8" transform="rotate(-12 15.5 9.5)" fill="#ffe4e6" stroke="#fb7185" strokeWidth="1" />
            <ellipse cx="28.5" cy="9.5" rx="3.4" ry="8" transform="rotate(12 28.5 9.5)" fill="#ffe4e6" stroke="#fb7185" strokeWidth="1" />
            <ellipse cx="15.5" cy="10" rx="1.5" ry="5" transform="rotate(-12 15.5 10)" fill="#fda4af" />
            <ellipse cx="28.5" cy="10" rx="1.5" ry="5" transform="rotate(12 28.5 10)" fill="#fda4af" />
          </>
        )}
        {persona.archetype === 'panda' && (
          <>
            <circle cx="12" cy="13" r="4.6" fill="#0f172a" />
            <circle cx="32" cy="13" r="4.6" fill="#0f172a" />
          </>
        )}
        {persona.archetype === 'djshiba' && (
          <>
            <polygon points="11,18 14,9 19,15" fill="#f59e0b" />
            <polygon points="33,18 30,9 25,15" fill="#f59e0b" />
            {/* 发光头戴 DJ 耳机弧梁 */}
            <path d="M9 23 C9 9, 35 9, 35 23" stroke="#22d3ee" strokeWidth="2.8" fill="none" strokeLinecap="round" />
            <rect x="6.5" y="19" width="4.5" height="9" rx="2.2" fill="#f43f5e" />
            <rect x="33" y="19" width="4.5" height="9" rx="2.2" fill="#22d3ee" />
          </>
        )}
        {persona.archetype === 'mecha' && (
          <>
            <line x1="22" y1="6" x2="22" y2="12" stroke="#38bdf8" strokeWidth="2" />
            <circle cx="22" cy="5.5" r="2.4" fill="#38bdf8" />
          </>
        )}
        {persona.archetype === 'tvbot' && (
          <>
            <line x1="16" y1="7" x2="20" y2="13" stroke="#67e8f9" strokeWidth="2" strokeLinecap="round" />
            <line x1="28" y1="7" x2="24" y2="13" stroke="#67e8f9" strokeWidth="2" strokeLinecap="round" />
            <circle cx="15.5" cy="6.5" r="2" fill="#f472b6" />
            <circle cx="28.5" cy="6.5" r="2" fill="#f472b6" />
          </>
        )}

        {/* 2. 主体圆润头像 + 身体 */}
        <path
          d="M11 38 C10 28 13 24 22 24 C31 24 34 28 33 38 Z"
          fill={persona.suitColor}
        />
        <circle cx="22" cy="21" r="10.5" fill={`url(#face-${uid})`} />

        {/* 3. 前景帽子 / 王冠 / 宇航面罩 */}
        {persona.archetype === 'commander' && (
          <path d="M13 13 L15.5 6.5 L19.5 10.5 L22 5.5 L24.5 10.5 L28.5 6.5 L31 13 Z" fill="#fbbf24" stroke="#b45309" strokeWidth="0.9" strokeLinejoin="round" />
        )}
        {persona.archetype === 'owl' && (
          <path d="M11 14 Q22 6 33 14 Q22 16 11 14 Z" fill="#d97706" stroke="#fde68a" strokeWidth="0.8" />
        )}
        {persona.archetype === 'courier' && (
          <>
            <rect x="13" y="6.5" width="18" height="7" rx="2.5" fill="#1e293b" />
            <rect x="10" y="12.5" width="24" height="2.4" rx="1.2" fill="#ef4444" />
            <polygon points="18,30 22,32.5 18,35" fill="#fde047" />
            <polygon points="26,30 22,32.5 26,35" fill="#fde047" />
          </>
        )}
        {persona.archetype === 'astronaut' && (
          <>
            <circle cx="22" cy="21" r="12.2" fill="none" stroke="#c4b5fd" strokeWidth="1.8" opacity="0.85" />
            <path d="M14 15 Q22 11 30 15" stroke="#ffffff" strokeWidth="1.4" opacity="0.55" fill="none" strokeLinecap="round" />
          </>
        )}
        {persona.archetype === 'hacker' && (
          <path d="M10.5 22 C10.5 10 33.5 10 33.5 22 L32 15 Q22 10 12 15 Z" fill="#27272a" />
        )}

        {/* 4. 专属眼睛 / 眼镜 / 护目镜 */}
        {persona.archetype === 'mecha' ? (
          <>
            <rect x="14" y="17.5" width="16" height="6" rx="3" fill="#0f172a" />
            <circle cx="18.5" cy="20.5" r="1.7" fill="#38bdf8" />
            <circle cx="25.5" cy="20.5" r="1.7" fill="#38bdf8" />
          </>
        ) : persona.archetype === 'hacker' || persona.archetype === 'djshiba' ? (
          <>
            <rect x="13" y="18" width="7.8" height="5" rx="1.8" fill="#09090b" stroke={persona.accentColor} strokeWidth="1.2" />
            <rect x="23.2" y="18" width="7.8" height="5" rx="1.8" fill="#09090b" stroke={persona.accentColor} strokeWidth="1.2" />
            <line x1="20.8" y1="20" x2="23.2" y2="20" stroke={persona.accentColor} strokeWidth="1.2" />
          </>
        ) : persona.archetype === 'panda' ? (
          <>
            <ellipse cx="17.5" cy="20.5" rx="3.1" ry="2.4" transform="rotate(-15 17.5 20.5)" fill="#0f172a" />
            <ellipse cx="26.5" cy="20.5" rx="3.1" ry="2.4" transform="rotate(15 26.5 20.5)" fill="#0f172a" />
            <circle cx="17.8" cy="20.2" r="1" fill="#ffffff" />
            <circle cx="26.2" cy="20.2" r="1" fill="#ffffff" />
          </>
        ) : persona.archetype === 'fox' || persona.archetype === 'owl' ? (
          <>
            <circle cx="17.6" cy="20.5" r="3.2" fill="rgba(255,255,255,0.22)" stroke={persona.archetype === 'owl' ? '#fbbf24' : '#1e293b'} strokeWidth="1.3" />
            <circle cx="26.4" cy="20.5" r="3.2" fill="rgba(255,255,255,0.22)" stroke={persona.archetype === 'owl' ? '#fbbf24' : '#1e293b'} strokeWidth="1.3" />
            <line x1="20.8" y1="20.5" x2="23.2" y2="20.5" stroke={persona.archetype === 'owl' ? '#fbbf24' : '#1e293b'} strokeWidth="1.2" />
            <circle cx="17.6" cy="20.5" r="1.25" fill="#1e1b18" />
            <circle cx="26.4" cy="20.5" r="1.25" fill="#1e1b18" />
          </>
        ) : persona.archetype === 'scout' ? (
          <>
            <rect x="13.5" y="17.8" width="17" height="5.2" rx="2.6" fill="#0284c7" stroke="#fbbf24" strokeWidth="1.1" />
            <line x1="16" y1="20.2" x2="28" y2="20.2" stroke="#bae6fd" strokeWidth="1.3" strokeLinecap="round" />
          </>
        ) : (
          <>
            <circle cx="18" cy="20.4" r="1.6" fill="#1e1b18" />
            <circle cx="26" cy="20.4" r="1.6" fill="#1e1b18" />
            <circle cx="18.5" cy="19.9" r="0.5" fill="#ffffff" />
            <circle cx="26.5" cy="19.9" r="0.5" fill="#ffffff" />
          </>
        )}

        {/* 5. 俏皮小嘴与微腮红 */}
        <path d="M20 25 Q22 26.8 24 25" stroke="#57534e" strokeWidth="1.2" fill="none" strokeLinecap="round" />
        <ellipse cx="14.5" cy="23.6" rx="1.6" ry="0.85" fill="#f43f5e" opacity="0.32" />
        <ellipse cx="29.5" cy="23.6" rx="1.6" ry="0.85" fill="#f43f5e" opacity="0.32" />
      </svg>
    </div>
  );
};
