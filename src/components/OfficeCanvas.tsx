import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Activity, Cpu, Dice5, ExternalLink, LayoutGrid, RefreshCw, ShieldCheck, Sparkles, Wifi } from 'lucide-react';
import { AccountItem, ProxyNode, ResolvedColorMode } from '../types';
import { CharacterArchetype, resolveCharacterPersona } from './BeanAvatar';

interface Props {
  accounts: AccountItem[];
  openAccountIds: string[];
  proxies: ProxyNode[];
  resolvedMode: ResolvedColorMode;
  testingAll: boolean;
  onSelectAccountToWorkspace: (id: string) => void;
  onUpdateDeskPos: (id: string, pos: { x: number; y: number }) => void;
  onSwitchToCards: () => void;
  onBackToWorkspace: () => void;
  onDetachWindow?: () => void;
  onTestAll: () => void;
  onAutoArrangeDesks: () => void;
}

interface CharacterHit {
  account: AccountItem;
  cx: number;
  cy: number;
  isOnline: boolean;
  seatLabel: string;
  mood: MoodSpec;
}

interface MoodSpec {
  label: string;
  screenKind: 'code' | 'douyin' | 'fish' | 'game' | 'xhs' | 'coffee' | 'sleep' | 'music';
  color: string;
  bg: string;
}

const WORK_MOODS: MoodSpec[] = [
  { label: '🔥 疯狂赶稿中', screenKind: 'code', color: '#38bdf8', bg: 'rgba(14,165,233,0.22)' },
  { label: '⚡ 算力拉满', screenKind: 'code', color: '#34d399', bg: 'rgba(16,185,129,0.22)' },
  { label: '💻 狂敲代码中', screenKind: 'code', color: '#60a5fa', bg: 'rgba(59,130,246,0.22)' },
  { label: '🚀 爆款拆单中', screenKind: 'code', color: '#fbbf24', bg: 'rgba(245,158,11,0.22)' },
  { label: '🧠 深度思考ing', screenKind: 'code', color: '#c084fc', bg: 'rgba(168,85,247,0.22)' },
  { label: '📊 复盘流量中', screenKind: 'code', color: '#2dd4bf', bg: 'rgba(20,184,166,0.22)' }
];

const SLACK_MOODS: MoodSpec[] = [
  { label: '🐟 偷偷摸鱼中', screenKind: 'fish', color: '#38bdf8', bg: 'rgba(14,165,233,0.2)' },
  { label: '📱 偷偷刷抖音', screenKind: 'douyin', color: '#fb7185', bg: 'rgba(244,63,94,0.22)' },
  { label: '📕 刷小红书', screenKind: 'xhs', color: '#f87171', bg: 'rgba(239,68,68,0.2)' },
  { label: '🎮 切屏打游戏', screenKind: 'game', color: '#c084fc', bg: 'rgba(168,85,247,0.22)' },
  { label: '☕ 泡咖啡续命', screenKind: 'coffee', color: '#fbbf24', bg: 'rgba(245,158,11,0.2)' },
  { label: '🧋 拼单点奶茶', screenKind: 'coffee', color: '#fdba74', bg: 'rgba(249,115,22,0.2)' },
  { label: '😴 趴桌补觉中', screenKind: 'sleep', color: '#94a3b8', bg: 'rgba(100,116,139,0.22)' },
  { label: '🎧 戴耳机听歌', screenKind: 'music', color: '#22d3ee', bg: 'rgba(6,182,212,0.2)' },
  { label: '🐱 云吸猫中', screenKind: 'xhs', color: '#f472b6', bg: 'rgba(236,72,153,0.2)' },
  { label: '🛍️ 逛淘宝比价', screenKind: 'game', color: '#fb923c', bg: 'rgba(249,115,22,0.2)' }
];

function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

// 在 Canvas 中同步绘制「一人千面」12 款专属定制角色
function drawCanvasPersona(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  archetype: CharacterArchetype,
  suitColor: string,
  accentColor: string,
  bgStart: string,
  bgEnd: string,
  isOnline: boolean,
  isSleeping: boolean,
  now: number,
  idx: number
) {
  const r = 18;
  // 圆形赛博底盘
  const bg = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
  bg.addColorStop(0, bgStart);
  bg.addColorStop(1, bgEnd);
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = isOnline ? '#22c55e' : accentColor;
  ctx.lineWidth = isOnline ? 2.4 : 1.5;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();

  // 耳朵 / 头部后景配饰
  if (archetype === 'fox') {
    ctx.fillStyle = '#10b981';
    ctx.beginPath();
    ctx.moveTo(cx - 10, cy - 3);
    ctx.lineTo(cx - 8, cy - 15);
    ctx.lineTo(cx - 2, cy - 8);
    ctx.moveTo(cx + 10, cy - 3);
    ctx.lineTo(cx + 8, cy - 15);
    ctx.lineTo(cx + 2, cy - 8);
    ctx.fill();
  } else if (archetype === 'bunny') {
    ctx.fillStyle = '#ffe4e6';
    ctx.strokeStyle = '#fb7185';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(cx - 5.5, cy - 13, 2.8, 7, -0.2, 0, Math.PI * 2);
    ctx.ellipse(cx + 5.5, cy - 13, 2.8, 7, 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (archetype === 'panda') {
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(cx - 9, cy - 9, 4.2, 0, Math.PI * 2);
    ctx.arc(cx + 9, cy - 9, 4.2, 0, Math.PI * 2);
    ctx.fill();
  } else if (archetype === 'djshiba') {
    ctx.strokeStyle = '#22d3ee';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(cx, cy - 1, 13, Math.PI * 1.05, Math.PI * 1.95);
    ctx.stroke();
    ctx.fillStyle = '#f43f5e';
    ctx.fillRect(cx - 15, cy - 4, 4, 8);
    ctx.fillStyle = '#22d3ee';
    ctx.fillRect(cx + 11, cy - 4, 4, 8);
  } else if (archetype === 'mecha') {
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx, cy - 10);
    ctx.lineTo(cx, cy - 17);
    ctx.stroke();
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(cx, cy - 17.5, 2.4, 0, Math.PI * 2);
    ctx.fill();
  } else if (archetype === 'tvbot') {
    ctx.strokeStyle = '#67e8f9';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(cx - 5, cy - 15);
    ctx.lineTo(cx - 2, cy - 9);
    ctx.moveTo(cx + 5, cy - 15);
    ctx.lineTo(cx + 2, cy - 9);
    ctx.stroke();
    ctx.fillStyle = '#f472b6';
    ctx.beginPath();
    ctx.arc(cx - 5.5, cy - 15.5, 2, 0, Math.PI * 2);
    ctx.arc(cx + 5.5, cy - 15.5, 2, 0, Math.PI * 2);
    ctx.fill();
  }

  // 衣服肩膀
  ctx.fillStyle = suitColor;
  ctx.beginPath();
  ctx.roundRect(cx - 10, cy + 4, 20, 11, [6, 6, 8, 8]);
  ctx.fill();

  // 圆润头部
  const faceGrad = ctx.createRadialGradient(cx - 3, cy - 4, 1.5, cx, cy, 10.5);
  faceGrad.addColorStop(0, archetype === 'mecha' ? '#e0f2fe' : archetype === 'panda' ? '#ffffff' : '#fffaf0');
  faceGrad.addColorStop(1, archetype === 'mecha' ? '#60a5fa' : archetype === 'panda' ? '#e2e8f0' : '#dec49c');
  ctx.fillStyle = faceGrad;
  ctx.beginPath();
  ctx.arc(cx, cy - 1.5, 9.4, 0, Math.PI * 2);
  ctx.fill();

  // 帽子 / 王冠 / 面罩
  if (archetype === 'commander') {
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.moveTo(cx - 8, cy - 9);
    ctx.lineTo(cx - 6, cy - 15.5);
    ctx.lineTo(cx - 2, cy - 11.5);
    ctx.lineTo(cx, cy - 16.5);
    ctx.lineTo(cx + 2, cy - 11.5);
    ctx.lineTo(cx + 6, cy - 15.5);
    ctx.lineTo(cx + 8, cy - 9);
    ctx.closePath();
    ctx.fill();
  } else if (archetype === 'owl') {
    ctx.fillStyle = '#d97706';
    ctx.beginPath();
    ctx.ellipse(cx, cy - 10, 10, 3.6, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (archetype === 'courier') {
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(cx - 7, cy - 16, 14, 6);
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(cx - 10, cy - 10.5, 20, 2.2);
  } else if (archetype === 'astronaut') {
    ctx.strokeStyle = 'rgba(196,181,253,0.85)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(cx, cy - 1.5, 11.4, 0, Math.PI * 2);
    ctx.stroke();
  }

  // 眼睛 / 墨镜 / 眼镜
  if (isSleeping) {
    ctx.fillStyle = '#334155';
    ctx.fillRect(cx - 5.5, cy - 2, 3.4, 1.3);
    ctx.fillRect(cx + 2.1, cy - 2, 3.4, 1.3);
    const zFloat = ((now / 45 + idx * 9) % 14) * 0.55;
    ctx.fillStyle = '#fbbf24';
    ctx.font = '800 8.5px "Consolas", monospace';
    ctx.fillText('Zzz', cx + 12, cy - 11 - zFloat);
  } else if (archetype === 'mecha') {
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.roundRect(cx - 7, cy - 4.5, 14, 5, 2.5);
    ctx.fill();
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(cx - 3, cy - 2, 1.4, 0, Math.PI * 2);
    ctx.arc(cx + 3, cy - 2, 1.4, 0, Math.PI * 2);
    ctx.fill();
  } else if (archetype === 'hacker' || archetype === 'djshiba') {
    ctx.fillStyle = '#09090b';
    ctx.strokeStyle = accentColor;
    ctx.lineWidth = 1;
    ctx.fillRect(cx - 7.5, cy - 4, 6.2, 4.2);
    ctx.strokeRect(cx - 7.5, cy - 4, 6.2, 4.2);
    ctx.fillRect(cx + 1.3, cy - 4, 6.2, 4.2);
    ctx.strokeRect(cx + 1.3, cy - 4, 6.2, 4.2);
  } else if (archetype === 'panda') {
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.ellipse(cx - 3.6, cy - 2, 2.6, 2, -0.25, 0, Math.PI * 2);
    ctx.ellipse(cx + 3.6, cy - 2, 2.6, 2, 0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(cx - 3.4, cy - 2.3, 0.9, 0, Math.PI * 2);
    ctx.arc(cx + 3.4, cy - 2.3, 0.9, 0, Math.PI * 2);
    ctx.fill();
  } else if (archetype === 'fox' || archetype === 'owl') {
    ctx.strokeStyle = archetype === 'owl' ? '#fbbf24' : '#1e293b';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(cx - 3.5, cy - 2, 2.8, 0, Math.PI * 2);
    ctx.arc(cx + 3.5, cy - 2, 2.8, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#1e1b18';
    ctx.beginPath();
    ctx.arc(cx - 3.5, cy - 2, 1.1, 0, Math.PI * 2);
    ctx.arc(cx + 3.5, cy - 2, 1.1, 0, Math.PI * 2);
    ctx.fill();
  } else if (archetype === 'scout') {
    ctx.fillStyle = '#0284c7';
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(cx - 7.5, cy - 4.2, 15, 4.5, 2.2);
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.fillStyle = '#1e1b18';
    ctx.beginPath();
    ctx.arc(cx - 3.2, cy - 2, 1.4, 0, Math.PI * 2);
    ctx.arc(cx + 3.2, cy - 2, 1.4, 0, Math.PI * 2);
    ctx.fill();
  }

  // 在线右上角发光绿点
  if (isOnline) {
    ctx.fillStyle = '#22c55e';
    ctx.beginPath();
    ctx.arc(cx + 13, cy - 13, 3.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#070b14';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
}

export const OfficeCanvas: React.FC<Props> = ({
  accounts,
  openAccountIds,
  proxies,
  testingAll,
  onSelectAccountToWorkspace,
  onUpdateDeskPos,
  onSwitchToCards,
  onBackToWorkspace,
  onDetachWindow,
  onTestAll,
  onAutoArrangeDesks
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const hitsRef = useRef<CharacterHit[]>([]);
  const dragStateRef = useRef<{
    accountId: string;
    startX: number;
    startY: number;
    moved: boolean;
  } | null>(null);

  // 趣味状态自动轮换种子（每 14 秒自动全员随机换新摸鱼/打工状态，也可手动点「🎲 全员整活」）
  const [moodEpoch, setMoodEpoch] = useState(0);
  // 记录用户在本会话中手动拖拽过位置的员工（未手动拖过的默认全员整齐坐进赛博工位！）
  const [customMovedIds, setCustomMovedIds] = useState<Set<string>>(() => new Set());

  const [hovered, setHovered] = useState<{
    account: AccountItem;
    x: number;
    y: number;
    isOnline: boolean;
    seatLabel: string;
    mood: MoodSpec;
  } | null>(null);

  useEffect(() => {
    const timer = setInterval(() => {
      setMoodEpoch((e) => e + 1);
    }, 14000);
    return () => clearInterval(timer);
  }, []);

  const avgLatency = useMemo(() => {
    const valid = accounts.map((a) => a.latency).filter((v): v is number => typeof v === 'number' && v > 0);
    if (valid.length === 0) return null;
    return Math.round(valid.reduce((s, n) => s + n, 0) / valid.length);
  }, [accounts]);

  // 为每个账号计算出当前有趣的工作/摸鱼状态
  const moodMap = useMemo(() => {
    const m = new Map<string, MoodSpec>();
    accounts.forEach((acc, idx) => {
      const isOnline = openAccountIds.includes(acc.id);
      const seed = hashStr(`${acc.id}-${moodEpoch}-${idx}`);
      if (acc.isMaster) {
        m.set(
          acc.id,
          isOnline
            ? { label: '👑 坐镇中枢调度', screenKind: 'code', color: '#fbbf24', bg: 'rgba(251,191,36,0.2)' }
            : { label: '☕ 老板巡场喝茶', screenKind: 'coffee', color: '#fbbf24', bg: 'rgba(251,191,36,0.18)' }
        );
      } else if (isOnline) {
        m.set(acc.id, WORK_MOODS[seed % WORK_MOODS.length]);
      } else {
        // 按平台特点做趣味加权：抖音号爱刷抖音、小红书爱刷小红书，其他随机整活！
        if (moodEpoch % 2 === 0 && acc.platform.includes('抖音')) {
          m.set(acc.id, SLACK_MOODS[1]);
        } else if (moodEpoch % 2 === 0 && acc.platform.includes('小红书')) {
          m.set(acc.id, SLACK_MOODS[2]);
        } else {
          m.set(acc.id, SLACK_MOODS[seed % SLACK_MOODS.length]);
        }
      }
    });
    return m;
  }, [accounts, openAccountIds, moodEpoch]);

  useEffect(() => {
    let rafId = 0;

    const render = (now: number) => {
      if (document.visibilityState !== 'visible') {
        rafId = requestAnimationFrame(render);
        return;
      }
      const canvas = canvasRef.current;
      const container = containerRef.current;
      if (!canvas || !container) {
        rafId = requestAnimationFrame(render);
        return;
      }

      const dpr = window.devicePixelRatio || 1;
      const width = container.clientWidth;
      const height = container.clientHeight;
      if (width < 100 || height < 100) {
        rafId = requestAnimationFrame(render);
        return;
      }
      if (canvas.width !== Math.floor(width * dpr) || canvas.height !== Math.floor(height * dpr)) {
        canvas.width = Math.floor(width * dpr);
        canvas.height = Math.floor(height * dpr);
      }

      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.save();
      ctx.scale(dpr, dpr);

      // 1. 深蓝星舰指挥甲板底色 + 全息网格
      const bgGrad = ctx.createLinearGradient(0, 0, width, height);
      bgGrad.addColorStop(0, '#070b14');
      bgGrad.addColorStop(0.5, '#0b1221');
      bgGrad.addColorStop(1, '#080c17');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, width, height);

      ctx.strokeStyle = 'rgba(56, 189, 248, 0.05)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let gx = 0; gx < width; gx += 36) {
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, height);
      }
      for (let gy = 0; gy < height; gy += 36) {
        ctx.moveTo(0, gy);
        ctx.lineTo(width, gy);
      }
      ctx.stroke();

      const pad = 14;
      const dockSafe = 66;
      const topH = Math.max(300, (height - dockSafe) * 0.64);
      const bottomY = topH + pad;
      const bottomH = Math.max(145, height - bottomY - dockSafe);
      const cmdW = Math.min(310, width * 0.25);
      const workX = pad * 2 + cmdW;
      const workW = width - workX - pad;

      const drawHoloZone = (
        x: number,
        y: number,
        w: number,
        h: number,
        title: string,
        subTag: string,
        accentColor: string
      ) => {
        ctx.fillStyle = 'rgba(14, 21, 37, 0.84)';
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(x, y, w, h, 14);
        ctx.fill();
        ctx.stroke();

        // 四角 HUD 光学折角
        const cLen = 11;
        ctx.strokeStyle = accentColor;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x + 1, y + cLen + 6);
        ctx.lineTo(x + 1, y + 6);
        ctx.lineTo(x + cLen + 6, y + 6);
        ctx.moveTo(x + w - cLen - 6, y + 6);
        ctx.lineTo(x + w - 1, y + 6);
        ctx.lineTo(x + w - 1, y + cLen + 6);
        ctx.moveTo(x + 1, y + h - cLen - 6);
        ctx.lineTo(x + 1, y + h - 6);
        ctx.lineTo(x + cLen + 6, y + h - 6);
        ctx.moveTo(x + w - cLen - 6, y + h - 6);
        ctx.lineTo(x + w - 1, y + h - 6);
        ctx.lineTo(x + w - 1, y + h - cLen - 6);
        ctx.stroke();

        const pulse = 0.55 + 0.45 * Math.sin(now / 420);
        ctx.fillStyle = accentColor;
        ctx.globalAlpha = pulse;
        ctx.beginPath();
        ctx.arc(x + 18, y + 19, 3.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;

        ctx.fillStyle = '#e2e8f0';
        ctx.font = '800 11.5px "PingFang SC", "Microsoft YaHei UI", sans-serif';
        ctx.fillText(title, x + 28, y + 23);

        if (subTag) {
          ctx.fillStyle = 'rgba(148, 163, 184, 0.72)';
          ctx.font = '600 10px "Consolas", monospace';
          ctx.textAlign = 'right';
          ctx.fillText(subTag, x + w - 14, y + 22.5);
          ctx.textAlign = 'left';
        }
      };

      // ============ 舱室 1：左上 · 主控老板指挥席 ============
      drawHoloZone(pad, pad, cmdW, topH - pad, '主控指挥席', 'BOSS SEAT', '#f43f5e');

      const cmdCx = pad + cmdW / 2;
      const cmdCy = pad + (topH - pad) * 0.5;
      const ringR = Math.min(cmdW, topH - pad) * 0.31;

      const wavePhase = (now / 2200) % 1;
      ctx.strokeStyle = `rgba(244, 63, 94, ${(1 - wavePhase) * 0.35})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(cmdCx, cmdCy, ringR * (0.65 + wavePhase * 0.75), 0, Math.PI * 2);
      ctx.stroke();

      ctx.save();
      ctx.translate(cmdCx, cmdCy);
      ctx.rotate(now / 2600);
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.58)';
      ctx.lineWidth = 2;
      ctx.setLineDash([14, 8, 4, 8]);
      ctx.beginPath();
      ctx.arc(0, 0, ringR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      ctx.save();
      ctx.translate(cmdCx, cmdCy);
      ctx.rotate(-now / 1900);
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.5)';
      ctx.lineWidth = 1.3;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.arc(0, 0, ringR * 0.74, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      ctx.setLineDash([]);

      // 主控底部状态条
      ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
      ctx.strokeStyle = 'rgba(244, 63, 94, 0.35)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(pad + 16, topH - 38, cmdW - 32, 24, 8);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fda4af';
      ctx.font = '700 10.5px "PingFang SC", "Microsoft YaHei UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`在线卷王 ${openAccountIds.length} 人 · 工位摸鱼 ${Math.max(0, accounts.length - openAccountIds.length)} 人`, cmdCx, topH - 22.5);
      ctx.textAlign = 'left';

      // ============ 舱室 2：右上 · 赛博办公工位区（全员坐进专属工位！） ============
      const staffAccounts = accounts.filter((a) => !a.isMaster);
      const seatCols = staffAccounts.length > 12 ? 5 : 4;
      const seatRows = Math.max(3, Math.ceil(Math.max(12, staffAccounts.length) / seatCols));
      const totalSeats = seatCols * seatRows;

      drawHoloZone(
        workX,
        pad,
        workW,
        topH - pad,
        '赛博办公工位区（点击任意摸鱼员工立即抓包开工）',
        `${staffAccounts.length} / ${totalSeats} SEATS`,
        '#38bdf8'
      );

      const gridPadX = 16;
      const gridTop = pad + 38;
      const gridW = workW - gridPadX * 2;
      const gridH = topH - gridTop - 10;
      const cellW = gridW / seatCols;
      const cellH = gridH / seatRows;

      const seatCoords = new Map<string, { cx: number; cy: number; seatLabel: string }>();

      // 绘制每一张赛博办公工位（含：双屏电脑 + 屏幕彩蛋画面 + 咖啡杯 + 发光电竞椅）
      for (let slot = 0; slot < totalSeats; slot++) {
        const col = slot % seatCols;
        const row = Math.floor(slot / seatCols);
        const occupant = staffAccounts[slot] || null;
        const isOnline = occupant ? openAccountIds.includes(occupant.id) : false;
        const mood = occupant ? moodMap.get(occupant.id) : null;

        const cellX = workX + gridPadX + col * cellW;
        const cellY = gridTop + row * cellH;
        const slotCx = cellX + cellW / 2;
        const deskW = Math.min(138, cellW - 16);
        const deskX = slotCx - deskW / 2;
        const deskY = cellY + 4;

        // 活跃/摸鱼地面微光氛围
        if (occupant) {
          const glowColor = isOnline ? 'rgba(34, 197, 94, 0.16)' : `${mood?.color || '#38bdf8'}18`;
          ctx.fillStyle = glowColor;
          ctx.beginPath();
          ctx.roundRect(cellX + 4, cellY + 1, cellW - 8, cellH - 5, 10);
          ctx.fill();
        }

        // 办公桌台面
        ctx.fillStyle = isOnline ? 'rgba(21, 37, 63, 0.96)' : 'rgba(19, 27, 45, 0.88)';
        ctx.strokeStyle = isOnline
          ? 'rgba(52, 211, 153, 0.65)'
          : occupant
            ? 'rgba(56, 189, 248, 0.34)'
            : 'rgba(100, 116, 139, 0.2)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.roundRect(deskX, deskY, deskW, 25, 6);
        ctx.fill();
        ctx.stroke();

        // 双显示器（根据摸鱼/工作状态绘制专属彩蛋画面！）
        const monW = (deskW - 26) / 2;
        for (let m = 0; m < 2; m++) {
          const mx = deskX + 6 + m * (monW + 6);
          const my = deskY + 4;
          const mh = 15;
          ctx.fillStyle = '#070c18';
          ctx.strokeStyle = occupant ? (isOnline ? '#34d399' : mood?.color || '#38bdf8') : 'rgba(71,85,105,0.35)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.roundRect(mx, my, monW, mh, 2.5);
          ctx.fill();
          ctx.stroke();

          if (occupant && mood) {
            if (mood.screenKind === 'douyin') {
              // 抖音红蓝霓虹短视频竖屏画面
              ctx.fillStyle = m === 0 ? '#f43f5e' : '#22d3ee';
              const hBar = 4 + 6 * Math.abs(Math.sin(now / 240 + slot + m));
              ctx.fillRect(mx + monW * 0.34, my + mh - hBar - 2, monW * 0.32, hBar);
            } else if (mood.screenKind === 'fish') {
              // 摸鱼蓝色水族箱 + 游动小金鱼
              ctx.fillStyle = 'rgba(14,165,233,0.28)';
              ctx.fillRect(mx + 1, my + 1, monW - 2, mh - 2);
              const fx = mx + 4 + ((now / 70 + slot * 11 + m * 6) % Math.max(6, monW - 10));
              ctx.fillStyle = '#fbbf24';
              ctx.beginPath();
              ctx.arc(fx, my + mh / 2, 2.2, 0, Math.PI * 2);
              ctx.fill();
            } else if (mood.screenKind === 'game') {
              // 切屏打游戏紫金像素块
              ctx.fillStyle = '#c084fc';
              const gx = mx + 3 + ((now / 55 + slot * 7) % Math.max(6, monW - 9));
              ctx.fillRect(gx, my + 4, 4, 4);
              ctx.fillStyle = '#fbbf24';
              ctx.fillRect(mx + monW - 8, my + 8, 4, 4);
            } else if (mood.screenKind === 'xhs') {
              // 刷小红书红白双列卡片
              ctx.fillStyle = '#fb7185';
              ctx.fillRect(mx + 3, my + 3, (monW - 8) / 2, 9);
              ctx.fillStyle = '#fda4af';
              ctx.fillRect(mx + 5 + (monW - 8) / 2, my + 3, (monW - 8) / 2, 9);
            } else {
              // 认真工作代码流 / 普通呼吸屏
              for (let k = 0; k < 3; k++) {
                const ratio = isOnline
                  ? 0.35 + 0.55 * Math.abs(Math.sin(now / 220 + slot + m + k))
                  : 0.3 + 0.25 * Math.abs(Math.sin(now / 800 + k + slot));
                ctx.fillStyle = isOnline ? (m === 0 ? '#34d399' : '#38bdf8') : 'rgba(148,163,184,0.45)';
                ctx.fillRect(mx + 3, my + 3 + k * 3.8, Math.max(4, (monW - 6) * ratio), 2);
              }
            }
          }
        }

        // 桌面右侧小咖啡杯（泡咖啡状态还会冒热气！）
        const cupX = deskX + deskW - 9;
        const cupY = deskY + 11;
        ctx.fillStyle = mood?.screenKind === 'coffee' ? '#f59e0b' : '#475569';
        ctx.beginPath();
        ctx.roundRect(cupX, cupY, 5.5, 7, 1.5);
        ctx.fill();
        if (mood?.screenKind === 'coffee') {
          const steam = (now / 260 + slot) % 5;
          ctx.strokeStyle = 'rgba(253, 224, 71, 0.75)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(cupX + 2.7, cupY - 1);
          ctx.lineTo(cupX + 2.7, cupY - 4 - steam * 0.7);
          ctx.stroke();
        }

        // 人体工学发光赛博电竞椅（背靠 + 扶手，角色稳稳坐在里面！）
        const chairY = deskY + 34;
        ctx.fillStyle = occupant ? 'rgba(30, 41, 59, 0.96)' : 'rgba(22, 30, 46, 0.65)';
        ctx.strokeStyle = isOnline
          ? 'rgba(52, 211, 153, 0.5)'
          : occupant
            ? 'rgba(148, 163, 184, 0.32)'
            : 'rgba(71, 85, 105, 0.22)';
        ctx.lineWidth = 1.2;
        // 椅背与坐垫轮廓
        ctx.beginPath();
        ctx.roundRect(slotCx - 22, chairY - 6, 44, 24, [8, 8, 14, 14]);
        ctx.fill();
        ctx.stroke();
        // 左右扶手
        ctx.fillStyle = isOnline ? '#10b981' : '#334155';
        ctx.fillRect(slotCx - 25, chairY - 1, 3.5, 13);
        ctx.fillRect(slotCx + 21.5, chairY - 1, 3.5, 13);

        // 工位号角标
        const seatNo = `工位${String(slot + 1).padStart(2, '0')}`;
        ctx.fillStyle = occupant ? 'rgba(148, 163, 184, 0.58)' : 'rgba(100, 116, 139, 0.38)';
        ctx.font = '700 8.5px "PingFang SC", "Consolas", monospace';
        ctx.fillText(seatNo, cellX + 8, cellY + cellH - 8);

        if (occupant) {
          seatCoords.set(occupant.id, {
            cx: slotCx,
            cy: chairY + 4,
            seatLabel: seatNo
          });
        }
      }

      // ============ 舱室 3：左下 · 茶水间 & 摸鱼风云实时播报墙 ============
      const b1W = width * 0.38;
      drawHoloZone(pad, bottomY, b1W, bottomH, '茶水间 · 摸鱼 / 卷王实时播报', 'LIVE FEED', '#f59e0b');

      const feedAccounts = staffAccounts.slice(0, Math.min(5, Math.max(3, Math.floor((bottomH - 42) / 22))));
      feedAccounts.forEach((acc, i) => {
        const isOnline = openAccountIds.includes(acc.id);
        const mood = moodMap.get(acc.id) || SLACK_MOODS[0];
        const fy = bottomY + 34 + i * 21;
        if (fy + 16 > bottomY + bottomH - 6) return;

        ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
        ctx.strokeStyle = isOnline ? 'rgba(34,197,94,0.32)' : 'rgba(245,158,11,0.22)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(pad + 12, fy, b1W - 24, 18, 6);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = isOnline ? '#4ade80' : '#fcd34d';
        ctx.font = '700 10px "PingFang SC", "Microsoft YaHei UI", sans-serif';
        const line = `[工位${String(i + 1).padStart(2, '0')}] ${acc.name} · ${mood.label}`;
        ctx.fillText(line.slice(0, 34), pad + 19, fy + 12.5);
      });

      // ============ 舱室 4：中下 · 安全哨兵雷达 ============
      const b2X = pad * 2 + b1W;
      const b2W = width * 0.28;
      drawHoloZone(b2X, bottomY, b2W, bottomH, '安全哨兵雷达', 'ZERO-LEAK', '#10b981');

      const radarX = b2X + b2W / 2;
      const radarY = bottomY + bottomH / 2 + 5;
      const radarR = Math.min(b2W * 0.36, bottomH * 0.33);

      ctx.strokeStyle = 'rgba(16, 185, 129, 0.28)';
      ctx.lineWidth = 1;
      for (const f of [1, 0.65, 0.32]) {
        ctx.beginPath();
        ctx.arc(radarX, radarY, radarR * f, 0, Math.PI * 2);
        ctx.stroke();
      }
      const sweepAngle = (now / 1100) % (Math.PI * 2);
      ctx.save();
      ctx.translate(radarX, radarY);
      for (let s = 0; s < 12; s++) {
        const a1 = sweepAngle - s * 0.07;
        const a2 = sweepAngle - (s + 1) * 0.07;
        ctx.fillStyle = `rgba(16, 185, 129, ${(12 - s) / 12 * 0.22})`;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, radarR, a2, a1);
        ctx.closePath();
        ctx.fill();
      }
      ctx.rotate(sweepAngle);
      ctx.strokeStyle = '#34d399';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(radarR, 0);
      ctx.stroke();
      ctx.restore();

      ctx.fillStyle = '#6ee7b7';
      ctx.font = '700 9.5px "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('独立 Partition 隔离 · 零指纹串号', radarX, bottomY + bottomH - 9);
      ctx.textAlign = 'left';

      // ============ 舱室 5：右下 · 多国代理机房 ============
      const b3X = b2X + b2W + pad;
      const b3W = width - b3X - pad;
      drawHoloZone(b3X, bottomY, b3W, bottomH, '多国代理机房', `${proxies.length} NODES`, '#a855f7');

      const rackCount = 5;
      const rackGap = 9;
      const rackW = (b3W - 24 - rackGap * (rackCount - 1)) / rackCount;
      const rackH = Math.max(66, bottomH - 48);
      const regions = ['US', 'JP', 'SG', 'CN', 'HK'];

      for (let i = 0; i < rackCount; i++) {
        const rx = b3X + 12 + i * (rackW + rackGap);
        const ry = bottomY + 34;
        ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
        ctx.strokeStyle = 'rgba(168, 85, 247, 0.32)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(rx, ry, rackW, rackH, 7);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#c4b5fd';
        ctx.font = '800 8.5px "Consolas", monospace';
        ctx.textAlign = 'center';
        ctx.fillText(proxies[i]?.countryCode || regions[i], rx + rackW / 2, ry + 12);
        ctx.textAlign = 'left';

        const rows = Math.max(3, Math.floor((rackH - 22) / 13));
        for (let lr = 0; lr < rows; lr++) {
          const ly = ry + 21 + lr * 13;
          const wave = Math.sin(now / 260 + i * 1.7 + lr * 0.9);
          ctx.fillStyle = wave > 0.25 ? '#38bdf8' : wave > -0.45 ? '#22c55e' : '#334155';
          ctx.beginPath();
          ctx.roundRect(rx + 5, ly - 2, 5.5, 4, 2);
          ctx.fill();
          const barFill = 0.28 + 0.62 * Math.abs(Math.sin(now / 540 + i * 2 + lr));
          ctx.fillStyle = 'rgba(168, 85, 247, 0.65)';
          ctx.fillRect(rx + 13, ly - 1.5, Math.max(4, (rackW - 18) * barFill), 3);
        }
      }

      // ============ 实时神经光纤连线（主控 -> 在线员工工位） ============
      accounts.forEach((acc, idx) => {
        if (acc.isMaster) return;
        const isOnline = openAccountIds.includes(acc.id);
        if (!isOnline) return;
        const seat = seatCoords.get(acc.id);
        if (!seat) return;

        const midX = (cmdCx + seat.cx) / 2;
        const midY = Math.min(cmdCy, seat.cy) - 24;
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.28)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(cmdCx, cmdCy);
        ctx.quadraticCurveTo(midX, midY, seat.cx, seat.cy);
        ctx.stroke();

        const t = ((now / 1400) + idx * 0.23) % 1;
        const inv = 1 - t;
        const px = inv * inv * cmdCx + 2 * inv * t * midX + t * t * seat.cx;
        const py = inv * inv * cmdCy + 2 * inv * t * midY + t * t * seat.cy;
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath();
        ctx.arc(px, py, 3, 0, Math.PI * 2);
        ctx.fill();
      });

      // ============ 把全部「一人千面」角色画进各自工位 + 趣味状态弹幕气泡 ============
      const nextHits: CharacterHit[] = [];
      accounts.forEach((acc, idx) => {
        const isOnline = openAccountIds.includes(acc.id);
        const mood = moodMap.get(acc.id) || SLACK_MOODS[0];
        const persona = resolveCharacterPersona(acc.platform, acc.isMaster, acc.avatarVariant ?? idx);

        let cx = cmdCx;
        let cy = cmdCy;
        let seatLabel = '主控席';

        if (!acc.isMaster) {
          const seat = seatCoords.get(acc.id);
          if (customMovedIds.has(acc.id) && acc.deskPos) {
            cx = Math.max(42, Math.min(width - 42, acc.deskPos.x * width));
            cy = Math.max(54, Math.min(height - dockSafe - 34, acc.deskPos.y * height));
            seatLabel = '自定义工位';
          } else if (seat) {
            cx = seat.cx;
            cy = seat.cy;
            seatLabel = seat.seatLabel;
          } else {
            cx = pad + 40 + (idx % 4) * 70;
            cy = bottomY + 75;
            seatLabel = '茶水间';
          }
        } else if (customMovedIds.has(acc.id) && acc.deskPos) {
          cx = Math.max(42, Math.min(width - 42, acc.deskPos.x * width));
          cy = Math.max(54, Math.min(height - dockSafe - 34, acc.deskPos.y * height));
        }

        // 在线认真打字抖动 / 摸鱼悠闲轻晃
        const bob = isOnline
          ? Math.sin(now / 170 + idx) * 2.1
          : mood.screenKind === 'sleep'
            ? 0
            : Math.sin(now / 620 + idx * 1.7) * 1.2;

        nextHits.push({ account: acc, cx, cy, isOnline, seatLabel, mood });

        // 绘制专属角色
        drawCanvasPersona(
          ctx,
          cx,
          cy + bob,
          persona.archetype,
          persona.suitColor,
          persona.accentColor,
          persona.bgStart,
          persona.bgEnd,
          isOnline,
          !isOnline && mood.screenKind === 'sleep',
          now,
          idx
        );

        // 脚下清晰姓名牌
        ctx.font = '700 9.5px "PingFang SC", "Microsoft YaHei UI", sans-serif';
        const shortName = acc.name.length > 8 ? `${acc.name.slice(0, 8)}…` : acc.name;
        const nameW = ctx.measureText(shortName).width;
        const pillW = Math.max(48, nameW + 12);
        ctx.fillStyle = 'rgba(10, 16, 30, 0.94)';
        ctx.strokeStyle = isOnline ? 'rgba(52, 211, 153, 0.65)' : `${persona.ring}66`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(cx - pillW / 2, cy + 20, pillW, 15, 5);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = acc.isMaster ? '#fde68a' : '#f1f5f9';
        ctx.textAlign = 'center';
        ctx.fillText(shortName, cx, cy + 30.8);

        // 趣味动态状态小气泡（显示「🐟 偷偷摸鱼中」「📱 偷偷刷抖音」「🔥 疯狂赶稿中」等！）
        ctx.font = '700 9px "PingFang SC", "Microsoft YaHei UI", sans-serif';
        const mText = mood.label;
        const mw = ctx.measureText(mText).width + 12;
        const my = acc.isMaster ? cy - 39 : cy + 38;
        ctx.fillStyle = mood.bg;
        ctx.strokeStyle = `${mood.color}88`;
        ctx.lineWidth = 0.9;
        ctx.beginPath();
        ctx.roundRect(cx - mw / 2, my, mw, 15, 7);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#f8fafc';
        ctx.fillText(mText, cx, my + 10.5);
        ctx.textAlign = 'left';
      });

      hitsRef.current = nextHits;
      ctx.restore();
      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [accounts, openAccountIds, proxies, moodMap, customMovedIds]);

  const findHitAt = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    for (let i = hitsRef.current.length - 1; i >= 0; i--) {
      const h = hitsRef.current[i];
      if (Math.hypot(x - h.cx, y - h.cy) <= 28) {
        return { ...h, localX: x, localY: y };
      }
    }
    return null;
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    const drag = dragStateRef.current;
    const canvas = canvasRef.current;
    if (drag && canvas) {
      const rect = canvas.getBoundingClientRect();
      if (Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) > 5) drag.moved = true;
      if (drag.moved) {
        const nx = Math.max(0.04, Math.min(0.96, (e.clientX - rect.left) / rect.width));
        const ny = Math.max(0.08, Math.min(0.84, (e.clientY - rect.top) / rect.height));
        setCustomMovedIds((prev) => new Set(prev).add(drag.accountId));
        onUpdateDeskPos(drag.accountId, { x: nx, y: ny });
      }
      return;
    }

    const hit = findHitAt(e.clientX, e.clientY);
    if (hit) {
      setHovered({
        account: hit.account,
        x: hit.localX,
        y: hit.localY,
        isOnline: hit.isOnline,
        seatLabel: hit.seatLabel,
        mood: hit.mood
      });
    } else {
      setHovered(null);
    }
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    const hit = findHitAt(e.clientX, e.clientY);
    if (!hit) return;
    dragStateRef.current = { accountId: hit.account.id, startX: e.clientX, startY: e.clientY, moved: false };
  };

  const handleMouseUp = () => {
    const drag = dragStateRef.current;
    dragStateRef.current = null;
    if (drag && !drag.moved) {
      onSelectAccountToWorkspace(drag.accountId);
    }
  };

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0, position: 'relative', background: '#070b14' }}>
      {/* 科幻遥测顶栏 */}
      <div
        style={{
          height: 46,
          padding: '0 16px',
          background: 'linear-gradient(90deg, #0b1120 0%, #11192e 50%, #0b1120 100%)',
          borderBottom: '1px solid rgba(56, 189, 248, 0.2)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          color: '#f1f5f9',
          gap: 10
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
          <span style={{ fontWeight: 900, fontSize: 14, display: 'inline-flex', alignItems: 'center', gap: 7, letterSpacing: '0.04em' }}>
            <Cpu size={16} color="#38bdf8" />
            千机阁 · 赛博办公指挥中枢
          </span>

          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 5,
              padding: '2px 9px',
              borderRadius: 999,
              fontSize: 11,
              fontWeight: 700,
              background: 'rgba(16, 185, 129, 0.14)',
              border: '1px solid rgba(16, 185, 129, 0.35)',
              color: '#6ee7b7'
            }}
          >
            <Activity size={11} />
            在线打工 {openAccountIds.length} · 摸鱼 {Math.max(0, accounts.length - openAccountIds.length)}
          </span>

          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 5,
              padding: '2px 9px',
              borderRadius: 999,
              fontSize: 11,
              fontWeight: 700,
              background: 'rgba(56, 189, 248, 0.14)',
              border: '1px solid rgba(56, 189, 248, 0.32)',
              color: '#7dd3fc'
            }}
          >
            <ShieldCheck size={11} />
            {avgLatency ? `平均延迟 ${avgLatency}ms` : '沙箱零串号'}
          </span>
        </div>

        <div style={{ display: 'flex', gap: 7, flexShrink: 0 }}>
          <button
            className="btn btn-sm"
            style={{ background: 'rgba(245, 158, 11, 0.18)', color: '#fde68a', borderColor: 'rgba(245, 158, 11, 0.4)' }}
            onClick={() => setMoodEpoch((e) => e + 1)}
            title="立即随机刷新所有员工的摸鱼 / 卷王状态与屏幕彩蛋"
          >
            <Dice5 size={13} /> 全员整活
          </button>
          <button
            className="btn btn-sm"
            style={{ background: 'rgba(30, 41, 59, 0.85)', color: '#e2e8f0', borderColor: 'rgba(148,163,184,0.28)' }}
            onClick={() => {
              setCustomMovedIds(new Set());
              onAutoArrangeDesks();
            }}
            title="让所有员工一键整齐坐回各自的赛博办公工位"
          >
            <Sparkles size={12} color="#fbbf24" /> 一键归位
          </button>
          <button
            className="btn btn-sm"
            style={{ background: 'rgba(30, 41, 59, 0.85)', color: '#e2e8f0', borderColor: 'rgba(148,163,184,0.28)' }}
            onClick={onSwitchToCards}
          >
            <LayoutGrid size={12} color="#38bdf8" /> 卡片视图
          </button>
          {onDetachWindow && (
            <button
              className="btn btn-sm"
              style={{ background: 'rgba(30, 41, 59, 0.85)', color: '#e2e8f0', borderColor: 'rgba(148,163,184,0.28)' }}
              onClick={onDetachWindow}
              title="拆出独立窗口拖到第二块副屏常驻监控"
            >
              <ExternalLink size={12} color="#a78bfa" /> 弹出副屏
            </button>
          )}
          <button className="btn btn-primary btn-sm" onClick={onTestAll} disabled={testingAll}>
            {testingAll ? <RefreshCw size={12} /> : <Wifi size={12} />}
            <span>{testingAll ? '正在测速...' : '全员测 IP'}</span>
          </button>
        </div>
      </div>

      <div ref={containerRef} style={{ flex: 1, position: 'relative', minHeight: 0 }}>
        <canvas
          ref={canvasRef}
          style={{ width: '100%', height: '100%', display: 'block', cursor: hovered ? 'pointer' : 'default' }}
          onMouseMove={handleMouseMove}
          onMouseDown={handleMouseDown}
          onMouseUp={handleMouseUp}
          onMouseLeave={() => {
            dragStateRef.current = null;
            setHovered(null);
          }}
        />

        {/* 高定全息悬停信息浮卡（含角色头衔 + 实时摸鱼播报 + 抓包提示） */}
        {hovered && (
          <div
            style={{
              position: 'absolute',
              left: Math.min((containerRef.current?.clientWidth || 800) - 266, hovered.x + 22),
              top: Math.max(14, hovered.y - 54),
              width: 254,
              background: 'rgba(9, 14, 28, 0.96)',
              border: `1px solid ${hovered.isOnline ? 'rgba(52,211,153,0.6)' : 'rgba(56,189,248,0.55)'}`,
              borderRadius: 12,
              padding: '11px 14px',
              pointerEvents: 'none',
              boxShadow: '0 16px 36px rgba(0,0,0,0.55), 0 0 20px rgba(56,189,248,0.18)',
              zIndex: 30
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
              <span style={{ fontWeight: 800, fontSize: 13, color: '#ffffff' }}>
                {hovered.account.name}
              </span>
              <span
                style={{
                  fontSize: 10,
                  padding: '1px 6px',
                  borderRadius: 999,
                  background: 'rgba(148,163,184,0.16)',
                  color: '#cbd5e1',
                  fontWeight: 700
                }}
              >
                {hovered.seatLabel}
              </span>
            </div>

            <div style={{ fontSize: 11.5, color: hovered.mood.color, marginTop: 5, fontWeight: 800 }}>
              实时动态：{hovered.mood.label}
            </div>

            <div style={{ fontSize: 11, color: '#38bdf8', marginTop: 4, fontWeight: 600 }}>
              出口：{hovered.account.ip ? `${hovered.account.countryCode || ''} ${hovered.account.ip}` : hovered.account.region || '跟随系统代理'}
              {hovered.account.latency ? ` · ${hovered.account.latency}ms` : ''}
            </div>

            {typeof hovered.account.quotaPercent === 'number' && (
              <div style={{ fontSize: 11, color: '#6ee7b7', marginTop: 3, fontWeight: 700 }}>
                额度：可用 {hovered.account.quotaPercent}%
                {hovered.account.quotaRemaining ? ` · 剩余 ${hovered.account.quotaRemaining}` : ''}
              </div>
            )}

            <div style={{ marginTop: 6, fontSize: 10.5, color: '#94a3b8' }}>
              {hovered.isOnline ? '单击秒切工作窗口 · 拖拽可自由换座' : '👆 单击「老板抓包」立刻唤醒他开始干活！'}
            </div>
          </div>
        )}

        <button
          className="btn btn-primary btn-sm"
          style={{
            position: 'absolute',
            left: 16,
            bottom: 14,
            zIndex: 25,
            boxShadow: '0 6px 20px rgba(225, 29, 72, 0.35)'
          }}
          onClick={onBackToWorkspace}
        >
          返回多屏工作台
        </button>
      </div>
    </div>
  );
};
