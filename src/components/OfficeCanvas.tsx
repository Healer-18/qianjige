import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Activity, Cpu, ExternalLink, LayoutGrid, RefreshCw, ShieldCheck, Sparkles, Wifi } from 'lucide-react';
import { AccountItem, ProxyNode, ResolvedColorMode } from '../types';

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

  const [hovered, setHovered] = useState<{
    account: AccountItem;
    x: number;
    y: number;
    isOnline: boolean;
  } | null>(null);

  const avgLatency = useMemo(() => {
    const valid = accounts.map((a) => a.latency).filter((v): v is number => typeof v === 'number' && v > 0);
    if (valid.length === 0) return null;
    return Math.round(valid.reduce((s, n) => s + n, 0) / valid.length);
  }, [accounts]);

  // 优雅计算角色坐标：保留用户拖拽坐标，同时保证绝不越界或被底部停靠栏遮挡
  const computePositions = (width: number, height: number) => {
    const pad = 14;
    const dockSafe = 66;
    const topH = Math.max(240, (height - dockSafe) * 0.57);
    const bottomY = topH + pad;
    const bottomH = Math.max(170, height - bottomY - dockSafe);
    const cmdW = width * 0.27;
    const workX = pad * 2 + cmdW;
    const workW = width - workX - pad;
    const b1W = width * 0.34;

    const onlineNonMaster = accounts.filter((a) => !a.isMaster && openAccountIds.includes(a.id));
    const idleNonMaster = accounts.filter((a) => !a.isMaster && !openAccountIds.includes(a.id));

    const map = new Map<string, { cx: number; cy: number; isOnline: boolean }>();

    accounts.forEach((acc) => {
      const isOnline = openAccountIds.includes(acc.id);
      if (acc.deskPos) {
        const cx = Math.max(44, Math.min(width - 44, acc.deskPos.x * width));
        const cy = Math.max(58, Math.min(height - dockSafe - 36, acc.deskPos.y * height));
        map.set(acc.id, { cx, cy, isOnline });
        return;
      }

      if (acc.isMaster) {
        map.set(acc.id, {
          cx: pad + cmdW / 2,
          cy: pad + (topH - pad) * 0.52,
          isOnline
        });
        return;
      }

      if (isOnline) {
        const idx = onlineNonMaster.findIndex((x) => x.id === acc.id);
        const col = idx % 5;
        const row = Math.floor(idx / 5) % 2;
        const cellW = (workW - 44) / 5;
        const cellH = (topH - pad - 90) / 2;
        map.set(acc.id, {
          cx: workX + 22 + cellW * (col + 0.5),
          cy: pad + 78 + cellH * row + 26,
          isOnline: true
        });
      } else {
        const idx = idleNonMaster.findIndex((x) => x.id === acc.id);
        const cols = Math.min(4, Math.max(3, Math.ceil(idleNonMaster.length / 2)));
        const col = idx % cols;
        const row = Math.floor(idx / cols);
        const totalRows = Math.max(2, Math.ceil(idleNonMaster.length / cols));
        const usableW = b1W - 36;
        const usableH = Math.max(82, bottomH - 72);
        const cx = pad + 18 + (usableW / cols) * (col + 0.5);
        const cy = bottomY + 54 + (usableH / totalRows) * (row + 0.35);
        map.set(acc.id, {
          cx,
          cy: Math.min(bottomY + bottomH - 36, cy),
          isOnline: false
        });
      }
    });

    return { map, pad, dockSafe, topH, bottomY, bottomH, cmdW, workX, workW, b1W };
  };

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

      // 1. 深邃星舰全息指挥甲板背景
      const bgGrad = ctx.createLinearGradient(0, 0, width, height);
      bgGrad.addColorStop(0, '#070b14');
      bgGrad.addColorStop(0.5, '#0b1220');
      bgGrad.addColorStop(1, '#080c17');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, width, height);

      // 微光科技战术网格 + 十字交叉星点
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.055)';
      ctx.lineWidth = 1;
      const gridStep = 36;
      ctx.beginPath();
      for (let gx = 0; gx < width; gx += gridStep) {
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, height);
      }
      for (let gy = 0; gy < height; gy += gridStep) {
        ctx.moveTo(0, gy);
        ctx.lineTo(width, gy);
      }
      ctx.stroke();

      // 柔光环境氛围晕（左上赤金、右上电青）
      const glow1 = ctx.createRadialGradient(width * 0.16, height * 0.28, 10, width * 0.16, height * 0.28, width * 0.28);
      glow1.addColorStop(0, 'rgba(225, 29, 72, 0.14)');
      glow1.addColorStop(1, 'rgba(225, 29, 72, 0)');
      ctx.fillStyle = glow1;
      ctx.fillRect(0, 0, width, height);

      const glow2 = ctx.createRadialGradient(width * 0.68, height * 0.25, 10, width * 0.68, height * 0.25, width * 0.36);
      glow2.addColorStop(0, 'rgba(14, 165, 233, 0.12)');
      glow2.addColorStop(1, 'rgba(14, 165, 233, 0)');
      ctx.fillStyle = glow2;
      ctx.fillRect(0, 0, width, height);

      const layout = computePositions(width, height);
      const { pad, topH, bottomY, bottomH, cmdW, workX, workW, b1W } = layout;

      // 科幻舱室卡片绘制函数（磨砂玻璃底 + 四角 HUD 发光折线 + 呼吸指示灯）
      const drawHoloZone = (
        x: number,
        y: number,
        w: number,
        h: number,
        title: string,
        subTag: string,
        accentColor: string
      ) => {
        ctx.fillStyle = 'rgba(14, 21, 37, 0.82)';
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(x, y, w, h, 14);
        ctx.fill();
        ctx.stroke();

        // 四角科技光学取景折线
        const cLen = 12;
        ctx.strokeStyle = accentColor;
        ctx.lineWidth = 2;
        ctx.beginPath();
        // 左上
        ctx.moveTo(x + 1, y + cLen + 6);
        ctx.lineTo(x + 1, y + 6);
        ctx.lineTo(x + cLen + 6, y + 6);
        // 右上
        ctx.moveTo(x + w - cLen - 6, y + 6);
        ctx.lineTo(x + w - 1, y + 6);
        ctx.lineTo(x + w - 1, y + cLen + 6);
        // 左下
        ctx.moveTo(x + 1, y + h - cLen - 6);
        ctx.lineTo(x + 1, y + h - 6);
        ctx.lineTo(x + cLen + 6, y + h - 6);
        // 右下
        ctx.moveTo(x + w - cLen - 6, y + h - 6);
        ctx.lineTo(x + w - 1, y + h - 6);
        ctx.lineTo(x + w - 1, y + h - cLen - 6);
        ctx.stroke();

        // 顶部脉冲小灯 + 中文科技标题
        const pulse = 0.55 + 0.45 * Math.sin(now / 420);
        ctx.fillStyle = accentColor;
        ctx.globalAlpha = pulse;
        ctx.beginPath();
        ctx.arc(x + 18, y + 20, 3.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;

        ctx.fillStyle = '#e2e8f0';
        ctx.font = '800 11.5px "PingFang SC", "Microsoft YaHei UI", sans-serif';
        ctx.fillText(title, x + 28, y + 24);

        if (subTag) {
          ctx.fillStyle = 'rgba(148, 163, 184, 0.72)';
          ctx.font = '600 10px "Consolas", monospace';
          ctx.textAlign = 'right';
          ctx.fillText(subTag, x + w - 14, y + 23.5);
          ctx.textAlign = 'left';
        }
      };

      // ============ 舱室 1：左上 · 主控指挥台 ============
      drawHoloZone(pad, pad, cmdW, topH - pad, '主控指挥台', 'CORE HUB', '#f43f5e');

      const cmdCx = pad + cmdW / 2;
      const cmdCy = pad + (topH - pad) * 0.52;
      const ringR = Math.min(cmdW, topH - pad) * 0.29;

      // 扩散能量波
      const wavePhase = (now / 2200) % 1;
      ctx.strokeStyle = `rgba(244, 63, 94, ${(1 - wavePhase) * 0.35})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(cmdCx, cmdCy, ringR * (0.65 + wavePhase * 0.8), 0, Math.PI * 2);
      ctx.stroke();

      // 双层反向旋转全息星环
      ctx.save();
      ctx.translate(cmdCx, cmdCy);
      ctx.rotate(now / 2600);
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.55)';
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
      ctx.lineWidth = 1.4;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.arc(0, 0, ringR * 0.74, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      ctx.setLineDash([]);

      // 主控底部实时遥测条
      ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
      ctx.strokeStyle = 'rgba(244, 63, 94, 0.35)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(pad + 18, topH - 42, cmdW - 36, 26, 8);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fda4af';
      ctx.font = '700 10.5px "PingFang SC", "Microsoft YaHei UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`中枢调度就绪 · 在线 ${openAccountIds.length} / 总计 ${accounts.length}`, cmdCx, topH - 25.5);
      ctx.textAlign = 'left';

      // ============ 舱室 2：右上 · 智能体工作阵列 ============
      drawHoloZone(workX, pad, workW, topH - pad, '智能体工作阵列', 'AGENT MATRIX · 10 SLOTS', '#38bdf8');

      // 顶部实时动态算力波形示波器
      const oscX = workX + 145;
      const oscW = Math.max(120, workW - 310);
      const oscY = pad + 19;
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.75)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      for (let px = 0; px <= oscW; px += 5) {
        const t = px / 18 + now / 260;
        const amp = 4.2 * Math.sin(t) * Math.cos(t * 0.37);
        if (px === 0) ctx.moveTo(oscX + px, oscY + amp);
        else ctx.lineTo(oscX + px, oscY + amp);
      }
      ctx.stroke();

      // 10 座未来科技双屏发光工位
      const deskCols = 5;
      const deskRows = 2;
      const cellW = (workW - 44) / deskCols;
      const cellH = (topH - pad - 90) / deskRows;
      const onlineNonMasterCount = accounts.filter((a) => !a.isMaster && openAccountIds.includes(a.id)).length;

      for (let r = 0; r < deskRows; r++) {
        for (let c = 0; c < deskCols; c++) {
          const slotIdx = r * deskCols + c;
          const slotActive = slotIdx < onlineNonMasterCount;
          const slotCx = workX + 22 + cellW * (c + 0.5);
          const slotY = pad + 52 + r * cellH;
          const deskW = Math.min(112, cellW - 18);
          const dx = slotCx - deskW / 2;

          // 地面柔光投影
          if (slotActive) {
            const g = ctx.createRadialGradient(slotCx, slotY + 18, 4, slotCx, slotY + 18, deskW * 0.65);
            g.addColorStop(0, 'rgba(56, 189, 248, 0.24)');
            g.addColorStop(1, 'rgba(56, 189, 248, 0)');
            ctx.fillStyle = g;
            ctx.fillRect(dx - 16, slotY - 8, deskW + 32, 62);
          }

          // 工位桌台
          ctx.fillStyle = slotActive ? 'rgba(23, 37, 64, 0.96)' : 'rgba(20, 29, 48, 0.78)';
          ctx.strokeStyle = slotActive ? 'rgba(56, 189, 248, 0.6)' : 'rgba(100, 116, 139, 0.25)';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.roundRect(dx, slotY, deskW, 30, 7);
          ctx.fill();
          ctx.stroke();

          // 双全息显示器
          const monW = (deskW - 22) / 2;
          const monColors = slotActive ? ['#0ea5e9', '#10b981'] : ['#1e293b', '#1e293b'];
          for (let m = 0; m < 2; m++) {
            const mx = dx + 7 + m * (monW + 8);
            ctx.fillStyle = '#090f1d';
            ctx.strokeStyle = slotActive ? monColors[m] : 'rgba(71, 85, 105, 0.4)';
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.roundRect(mx, slotY + 5, monW, 16, 3);
            ctx.fill();
            ctx.stroke();

            // 屏幕内跳动数据代码行
            const codeCount = 3;
            for (let k = 0; k < codeCount; k++) {
              const barRatio = slotActive
                ? 0.35 + 0.5 * Math.abs(Math.sin(now / 380 + slotIdx * 1.3 + m + k * 0.9))
                : 0.28 + 0.15 * k;
              ctx.fillStyle = slotActive ? monColors[m] : 'rgba(100, 116, 139, 0.32)';
              ctx.fillRect(mx + 3, slotY + 8 + k * 4, Math.max(4, (monW - 6) * barRatio), 2);
            }
          }

          // 槽位编号微标
          ctx.fillStyle = slotActive ? '#38bdf8' : 'rgba(148, 163, 184, 0.45)';
          ctx.font = '700 9px "Consolas", monospace';
          ctx.textAlign = 'center';
          ctx.fillText(`NODE-0${slotIdx + 1}`.replace('NODE-010', 'NODE-10'), slotCx, slotY + 42);
          ctx.textAlign = 'left';
        }
      }

      // ============ 舱室 3：左下 · 休眠充能休息舱 ============
      drawHoloZone(pad, bottomY, b1W, bottomH, '休眠充能舱', 'STANDBY PODS', '#f59e0b');
      // 柔和琥珀能量条
      ctx.fillStyle = 'rgba(245, 158, 11, 0.14)';
      ctx.strokeStyle = 'rgba(245, 158, 11, 0.35)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(pad + 14, bottomY + 32, 118, 18, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fcd34d';
      ctx.font = '700 10px "PingFang SC", "Microsoft YaHei UI", sans-serif';
      ctx.fillText('⚡ 低功耗休眠 · 秒唤醒', pad + 21, bottomY + 44.5);

      // ============ 舱室 4：中下 · 安全哨兵雷达 ============
      const b2X = pad * 2 + b1W;
      const b2W = width * 0.3;
      drawHoloZone(b2X, bottomY, b2W, bottomH, '安全哨兵雷达', 'ZERO-LEAK SHIELD', '#10b981');

      const radarX = b2X + b2W / 2;
      const radarY = bottomY + bottomH / 2 + 4;
      const radarR = Math.min(b2W * 0.38, bottomH * 0.33);

      // 雷达同心圆与十字准星
      ctx.strokeStyle = 'rgba(16, 185, 129, 0.28)';
      ctx.lineWidth = 1.1;
      for (const f of [1, 0.68, 0.36]) {
        ctx.beginPath();
        ctx.arc(radarX, radarY, radarR * f, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(radarX - radarR, radarY);
      ctx.lineTo(radarX + radarR, radarY);
      ctx.moveTo(radarX, radarY - radarR);
      ctx.lineTo(radarX, radarY + radarR);
      ctx.stroke();

      // 360° 扇形渐隐荧光扫描波
      const sweepAngle = (now / 1100) % (Math.PI * 2);
      ctx.save();
      ctx.translate(radarX, radarY);
      for (let s = 0; s < 14; s++) {
        const a1 = sweepAngle - s * 0.065;
        const a2 = sweepAngle - (s + 1) * 0.065;
        ctx.fillStyle = `rgba(16, 185, 129, ${(14 - s) / 14 * 0.22})`;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, radarR, a2, a1);
        ctx.closePath();
        ctx.fill();
      }
      ctx.rotate(sweepAngle);
      ctx.strokeStyle = '#34d399';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(radarR, 0);
      ctx.stroke();
      ctx.restore();

      // 雷达扫描回波光点（对应在线/隔离账号）
      accounts.slice(0, 8).forEach((acc, i) => {
        const ptAngle = (i * 2.399) % (Math.PI * 2);
        const ptDist = radarR * (0.28 + ((i * 37) % 62) / 100);
        const px = radarX + Math.cos(ptAngle) * ptDist;
        const py = radarY + Math.sin(ptAngle) * ptDist;
        const isOnline = openAccountIds.includes(acc.id);
        const diff = Math.abs(((sweepAngle - ptAngle + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
        const bright = diff > 2.4 ? 1 : 0.45;
        ctx.fillStyle = isOnline ? `rgba(52, 211, 153, ${bright})` : `rgba(56, 189, 248, ${bright * 0.7})`;
        ctx.beginPath();
        ctx.arc(px, py, isOnline ? 3.2 : 2.2, 0, Math.PI * 2);
        ctx.fill();
      });

      ctx.fillStyle = '#6ee7b7';
      ctx.font = '700 10px "PingFang SC", "Microsoft YaHei UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('独立 Partition 隔离运行中 · 零指纹串号', radarX, bottomY + bottomH - 12);
      ctx.textAlign = 'left';

      // ============ 舱室 5：右下 · 多国代理机房 ============
      const b3X = b2X + b2W + pad;
      const b3W = width - b3X - pad;
      drawHoloZone(b3X, bottomY, b3W, bottomH, '多国代理机房', `${proxies.length} NODES`, '#a855f7');

      const rackCount = 5;
      const rackGap = 10;
      const rackW = (b3W - 28 - rackGap * (rackCount - 1)) / rackCount;
      const rackH = Math.max(76, bottomH - 54);
      const regions = ['US', 'JP', 'SG', 'CN', 'HK'];

      for (let i = 0; i < rackCount; i++) {
        const rx = b3X + 14 + i * (rackW + rackGap);
        const ry = bottomY + 36;
        ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
        ctx.strokeStyle = 'rgba(168, 85, 247, 0.32)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(rx, ry, rackW, rackH, 7);
        ctx.fill();
        ctx.stroke();

        // 机柜顶部国家标牌
        ctx.fillStyle = '#c4b5fd';
        ctx.font = '800 9px "Consolas", monospace';
        ctx.textAlign = 'center';
        ctx.fillText(proxies[i]?.countryCode || regions[i], rx + rackW / 2, ry + 13);
        ctx.textAlign = 'left';

        const rows = Math.max(4, Math.floor((rackH - 24) / 13));
        for (let lr = 0; lr < rows; lr++) {
          const ly = ry + 22 + lr * 13;
          const wave = Math.sin(now / 260 + i * 1.7 + lr * 0.9);
          const proxyNode = proxies[(i * rows + lr) % Math.max(1, proxies.length)];
          ctx.fillStyle =
            proxyNode?.status === 'error'
              ? '#ef4444'
              : wave > 0.3
                ? '#38bdf8'
                : wave > -0.45
                  ? '#22c55e'
                  : '#334155';
          ctx.beginPath();
          ctx.roundRect(rx + 6, ly - 2.5, 6, 4.5, 2);
          ctx.fill();

          const barFill = 0.25 + 0.65 * Math.abs(Math.sin(now / 540 + i * 2 + lr));
          ctx.fillStyle = 'rgba(51, 65, 85, 0.6)';
          ctx.fillRect(rx + 15, ly - 2, Math.max(8, rackW - 21), 3.5);
          ctx.fillStyle = 'rgba(168, 85, 247, 0.65)';
          ctx.fillRect(rx + 15, ly - 2, Math.max(4, (rackW - 21) * barFill), 3.5);
        }
      }

      // ============ 实时神经光纤链路（主控 <-> 在线智能体 <-> 代理机房） ============
      const masterAcc = accounts.find((a) => a.isMaster) || accounts[0];
      const masterPos = masterAcc ? layout.map.get(masterAcc.id) : null;
      if (masterPos) {
        accounts.forEach((acc, idx) => {
          if (acc.id === masterAcc?.id) return;
          const p = layout.map.get(acc.id);
          if (!p || !p.isOnline) return;

          // 主控到在线成员的弧形光纤束
          const midX = (masterPos.cx + p.cx) / 2;
          const midY = Math.min(masterPos.cy, p.cy) - 32;
          ctx.strokeStyle = 'rgba(56, 189, 248, 0.25)';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(masterPos.cx, masterPos.cy);
          ctx.quadraticCurveTo(midX, midY, p.cx, p.cy);
          ctx.stroke();

          // 光纤流光粒子
          const t = ((now / 1500) + idx * 0.27) % 1;
          const inv = 1 - t;
          const px = inv * inv * masterPos.cx + 2 * inv * t * midX + t * t * p.cx;
          const py = inv * inv * masterPos.cy + 2 * inv * t * midY + t * t * p.cy;
          ctx.fillStyle = '#38bdf8';
          ctx.beginPath();
          ctx.arc(px, py, 3, 0, Math.PI * 2);
          ctx.fill();
        });

        // 主控到右下代理机房的紫色光纤
        const rackTargetX = b3X + b3W * 0.25;
        const rackTargetY = bottomY + 30;
        ctx.strokeStyle = 'rgba(168, 85, 247, 0.22)';
        ctx.lineWidth = 1.4;
        ctx.setLineDash([5, 5]);
        ctx.beginPath();
        ctx.moveTo(masterPos.cx, masterPos.cy + 26);
        ctx.quadraticCurveTo(width * 0.45, topH + 8, rackTargetX, rackTargetY);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // ============ 绘制高质感科技光环小豆人 ============
      const nextHits: CharacterHit[] = [];
      accounts.forEach((acc, idx) => {
        const pos = layout.map.get(acc.id);
        if (!pos) return;
        const { cx, cy, isOnline } = pos;
        const bob = isOnline || acc.isMaster ? Math.sin(now / 320 + idx) * 2.2 : 0;

        nextHits.push({ account: acc, cx, cy, isOnline });

        // 底座外发光圈
        if (isOnline || acc.isMaster) {
          const halo = ctx.createRadialGradient(cx, cy + bob, 14, cx, cy + bob, 32);
          halo.addColorStop(0, acc.isMaster ? 'rgba(251, 191, 36, 0.38)' : 'rgba(56, 189, 248, 0.34)');
          halo.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = halo;
          ctx.beginPath();
          ctx.arc(cx, cy + bob, 32, 0, Math.PI * 2);
          ctx.fill();
        }

        // 深蓝玻璃底盘 + 霓虹边环
        ctx.fillStyle = isOnline || acc.isMaster ? '#111c33' : '#161e2e';
        ctx.beginPath();
        ctx.arc(cx, cy + bob, 20, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = acc.isMaster ? '#fbbf24' : isOnline ? '#38bdf8' : 'rgba(148, 163, 184, 0.35)';
        ctx.lineWidth = acc.isMaster ? 2.6 : isOnline ? 2.2 : 1.3;
        ctx.beginPath();
        ctx.arc(cx, cy + bob, 20, 0, Math.PI * 2);
        ctx.stroke();

        // 立体萌系小豆人身体
        const bodyGrad = ctx.createRadialGradient(cx - 4, cy - 7 + bob, 2, cx, cy + bob, 17);
        bodyGrad.addColorStop(0, '#fffaf0');
        bodyGrad.addColorStop(0.55, '#ead8ba');
        bodyGrad.addColorStop(1, '#c8af87');
        ctx.fillStyle = bodyGrad;
        ctx.beginPath();
        ctx.roundRect(cx - 9.5, cy - 12 + bob, 19, 24, [9.5, 9.5, 6.5, 6.5]);
        ctx.fill();

        // 科技能量小披风
        if ((acc.avatarVariant ?? idx) % 2 === 1) {
          ctx.fillStyle = ['#a855f7', '#0ea5e9', '#f59e0b', '#f43f5e'][idx % 4];
          ctx.globalAlpha = 0.88;
          ctx.beginPath();
          ctx.roundRect(cx - 9.5, cy + 1 + bob, 19, 11, [3, 3, 6.5, 6.5]);
          ctx.fill();
          ctx.globalAlpha = 1;
        }

        // 眼睛 / 休眠 Zzz
        ctx.fillStyle = '#1e1b18';
        if (isOnline || acc.isMaster) {
          ctx.beginPath();
          ctx.arc(cx - 3.4, cy - 3.8 + bob, 1.4, 0, Math.PI * 2);
          ctx.arc(cx + 3.4, cy - 3.8 + bob, 1.4, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillRect(cx - 4.8, cy - 3.8 + bob, 2.8, 1.2);
          ctx.fillRect(cx + 2, cy - 3.8 + bob, 2.8, 1.2);
          const zOffset = ((now / 52 + idx * 13) % 14) * 0.45;
          ctx.fillStyle = '#fbbf24';
          ctx.font = '700 8.5px "Consolas", monospace';
          ctx.fillText('Zzz', cx + 13, cy - 12 - zOffset);
        }

        // 在线发光指示点
        if (isOnline) {
          ctx.fillStyle = '#22c55e';
          ctx.beginPath();
          ctx.arc(cx + 14.5, cy - 14.5 + bob, 4, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#0b1220';
          ctx.lineWidth = 1.6;
          ctx.stroke();
        }

        // 清晰全息名牌（绝不裁切，带地区延迟微标）
        ctx.font = '700 10px "PingFang SC", "Microsoft YaHei UI", sans-serif';
        const shortName = acc.name.length > 8 ? `${acc.name.slice(0, 8)}…` : acc.name;
        const textW = ctx.measureText(shortName).width;
        const pillW = Math.max(52, textW + 14);
        ctx.fillStyle = 'rgba(10, 16, 30, 0.94)';
        ctx.strokeStyle = acc.isMaster
          ? 'rgba(251, 191, 36, 0.65)'
          : isOnline
            ? 'rgba(56, 189, 248, 0.55)'
            : 'rgba(148, 163, 184, 0.28)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(cx - pillW / 2, cy + 22, pillW, 17, 6);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = acc.isMaster ? '#fde68a' : '#f1f5f9';
        ctx.textAlign = 'center';
        ctx.fillText(shortName, cx, cy + 33.8);
        ctx.textAlign = 'left';
      });

      hitsRef.current = nextHits;
      ctx.restore();
      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [accounts, openAccountIds, proxies]);

  const findHitAt = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    for (let i = hitsRef.current.length - 1; i >= 0; i--) {
      const h = hitsRef.current[i];
      if (Math.hypot(x - h.cx, y - h.cy) <= 26) {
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
        onUpdateDeskPos(drag.accountId, { x: nx, y: ny });
      }
      return;
    }

    const hit = findHitAt(e.clientX, e.clientY);
    if (hit) setHovered({ account: hit.account, x: hit.localX, y: hit.localY, isOnline: hit.isOnline });
    else setHovered(null);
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
      {/* 科技遥测顶栏 */}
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
            千机阁 · 全息指挥中枢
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
            在线 {openAccountIds.length} / 总计 {accounts.length}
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
            style={{ background: 'rgba(30, 41, 59, 0.85)', color: '#e2e8f0', borderColor: 'rgba(148,163,184,0.28)' }}
            onClick={onAutoArrangeDesks}
          >
            <Sparkles size={12} color="#fbbf24" /> 智能排阵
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

        {/* 高定全息悬停信息浮卡 */}
        {hovered && (
          <div
            style={{
              position: 'absolute',
              left: Math.min((containerRef.current?.clientWidth || 800) - 256, hovered.x + 22),
              top: Math.max(14, hovered.y - 44),
              width: 244,
              background: 'rgba(9, 14, 28, 0.95)',
              border: '1px solid rgba(56, 189, 248, 0.55)',
              borderRadius: 12,
              padding: '11px 14px',
              pointerEvents: 'none',
              boxShadow: '0 16px 36px rgba(0,0,0,0.55), 0 0 20px rgba(56,189,248,0.18)',
              zIndex: 30
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
              <span style={{ fontWeight: 800, fontSize: 13, color: '#ffffff' }}>{hovered.account.name}</span>
              <span
                style={{
                  fontSize: 10,
                  padding: '1px 6px',
                  borderRadius: 999,
                  background: hovered.isOnline ? 'rgba(34,197,94,0.18)' : 'rgba(245,158,11,0.18)',
                  color: hovered.isOnline ? '#4ade80' : '#fbbf24',
                  fontWeight: 700
                }}
              >
                {hovered.isOnline ? '● 运行中' : '● 休眠待命'}
              </span>
            </div>
            <div style={{ fontSize: 11.5, color: '#38bdf8', marginTop: 5, fontWeight: 700 }}>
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
              单击立刻进入该窗口 · 按住拖拽可自由排阵
            </div>
          </div>
        )}

        {/* 左下角返回工作台按钮 */}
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
