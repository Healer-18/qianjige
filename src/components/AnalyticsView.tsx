import React, { useState } from 'react';
import { Activity, BarChart3, Clock, ShieldCheck, Zap } from 'lucide-react';
import { AccountItem, DispatchLog, MetricBucket } from '../types';
import { PlatformIcon } from './PlatformIcon';

interface Props {
  accounts: AccountItem[];
  openAccountIds: string[];
  metrics: MetricBucket[];
  logs: DispatchLog[];
}

export const AnalyticsView: React.FC<Props> = ({ accounts, openAccountIds, metrics, logs }) => {
  const [chartMetric, setChartMetric] = useState<'dispatches' | 'checks' | 'avgLatency'>('dispatches');
  const [chartType, setChartType] = useState<'bar' | 'line'>('bar');

  const totalDispatches = metrics.reduce((s, m) => s + m.dispatches, 0) + logs.length;
  const testedAccounts = accounts.filter((a) => typeof a.latency === 'number');
  const avgLatency = testedAccounts.length
    ? Math.round(testedAccounts.reduce((s, a) => s + (a.latency || 0), 0) / testedAccounts.length)
    : 168;
  const healthyRate = accounts.length
    ? Math.round((accounts.filter((a) => a.status !== 'error').length / accounts.length) * 1000) / 10
    : 100;

  const values = metrics.map((m) => m[chartMetric]);
  const maxVal = Math.max(10, ...values);

  return (
    <div className="page-scroll">
      <div style={{ marginBottom: 14 }}>
        <h2 style={{ fontSize: 17, fontWeight: 800 }}>多维运行与用量趋势看板</h2>
        <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
          统计拆单派发频次、节点测速健康度与多账号并行负载趋势
        </div>
      </div>

      {/* 顶部 5 项核心指标卡片 */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, minmax(0, 1fr))', gap: 10, marginBottom: 14 }}>
        {[
          {
            label: '累计拆单派发',
            value: `${totalDispatches} 次`,
            sub: `本次会话新增 ${logs.length} 条`,
            icon: <Zap size={15} color="#38bdf8" />
          },
          {
            label: '隔离环境健康率',
            value: `${healthyRate}%`,
            sub: `共 ${accounts.length} 个独立分区`,
            icon: <ShieldCheck size={15} color="#22c55e" />
          },
          {
            label: '平均节点延迟',
            value: `${avgLatency} ms`,
            sub: `已实测 ${testedAccounts.length} 个账号`,
            icon: <Clock size={15} color="#a855f7" />
          },
          {
            label: '当前并行在线',
            value: `${openAccountIds.length} 窗`,
            sub: `休眠待命 ${Math.max(0, accounts.length - openAccountIds.length)} 窗`,
            icon: <Activity size={15} color="#f59e0b" />
          },
          {
            label: '独立代理覆盖',
            value: `${accounts.filter((a) => a.proxyUrl && a.proxyUrl !== 'direct://' && a.proxyUrl !== 'system://').length}/${accounts.length}`,
            sub: '其余自动跟随系统代理',
            icon: <BarChart3 size={15} color="#0d9488" />
          }
        ].map((card) => (
          <div key={card.label} className="card" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11.5, color: 'var(--text-secondary)' }}>
              <span>{card.label}</span>
              {card.icon}
            </div>
            <div style={{ fontSize: 22, fontWeight: 800, letterSpacing: 0.3 }}>{card.value}</div>
            <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{card.sub}</div>
          </div>
        ))}
      </div>

      {/* 中部多维趋势图表 */}
      <div className="card" style={{ marginBottom: 14 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16, flexWrap: 'wrap', gap: 8 }}>
          <div style={{ fontWeight: 700, fontSize: 14 }}>多维运行趋势</div>
          <div style={{ display: 'flex', gap: 6 }}>
            {[
              { id: 'dispatches', label: '派发指令数' },
              { id: 'checks', label: '健康巡检数' },
              { id: 'avgLatency', label: '平均延迟(ms)' }
            ].map((m) => (
              <button
                key={m.id}
                className={`btn btn-sm ${chartMetric === m.id ? 'btn-primary' : ''}`}
                onClick={() => setChartMetric(m.id as any)}
              >
                {m.label}
              </button>
            ))}
            <div style={{ width: 1, background: 'var(--border)', margin: '0 4px' }} />
            <button
              className={`btn btn-sm ${chartType === 'bar' ? 'btn-primary' : ''}`}
              onClick={() => setChartType('bar')}
            >
              柱状图
            </button>
            <button
              className={`btn btn-sm ${chartType === 'line' ? 'btn-primary' : ''}`}
              onClick={() => setChartType('line')}
            >
              折线图
            </button>
          </div>
        </div>

        <div style={{ height: 230, display: 'flex', alignItems: 'flex-end', gap: 16, padding: '12px 10px 6px', position: 'relative' }}>
          {chartType === 'bar' ? (
            metrics.map((m) => {
              const val = m[chartMetric];
              const pct = Math.max(8, Math.round((val / maxVal) * 100));
              return (
                <div key={m.hour} style={{ flex: 1, height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', alignItems: 'center', gap: 6 }}>
                  <span style={{ fontSize: 11, color: 'var(--accent)', fontWeight: 700 }}>{val}</span>
                  <div
                    style={{
                      width: '62%',
                      height: `${pct}%`,
                      borderRadius: '8px 8px 3px 3px',
                      background: 'linear-gradient(180deg, var(--accent), var(--accent-2))',
                      transition: 'height 0.25s ease'
                    }}
                  />
                  <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>{m.hour}</span>
                </div>
              );
            })
          ) : (
            <svg width="100%" height="210" viewBox="0 0 800 210" preserveAspectRatio="none">
              <defs>
                <linearGradient id="lineArea" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.32" />
                  <stop offset="100%" stopColor="var(--accent)" stopOpacity="0" />
                </linearGradient>
              </defs>
              {(() => {
                const pts = metrics.map((m, i) => {
                  const x = 40 + (i * 720) / Math.max(1, metrics.length - 1);
                  const y = 175 - (m[chartMetric] / maxVal) * 145;
                  return { x, y, label: m.hour, val: m[chartMetric] };
                });
                const linePath = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
                const areaPath = `${linePath} L ${pts[pts.length - 1].x} 180 L ${pts[0].x} 180 Z`;
                return (
                  <>
                    <path d={areaPath} fill="url(#lineArea)" />
                    <path d={linePath} fill="none" stroke="var(--accent)" strokeWidth="2.8" />
                    {pts.map((p) => (
                      <g key={p.label}>
                        <circle cx={p.x} cy={p.y} r="5" fill="var(--accent)" stroke="var(--bg-card)" strokeWidth="2" />
                        <text x={p.x} y={p.y - 10} textAnchor="middle" fill="var(--text-primary)" fontSize="11" fontWeight="700">
                          {p.val}
                        </text>
                        <text x={p.x} y="200" textAnchor="middle" fill="var(--text-muted)" fontSize="11">
                          {p.label}
                        </text>
                      </g>
                    ))}
                  </>
                );
              })()}
            </svg>
          )}
        </div>
      </div>

      {/* 底部：账号延迟与任务排行 */}
      <div className="card">
        <div style={{ fontWeight: 700, fontSize: 13.5, marginBottom: 10 }}>账号网络延迟与活跃清单</div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))', gap: 8 }}>
          {accounts.map((acc) => (
            <div
              key={acc.id}
              style={{
                padding: '8px 10px',
                borderRadius: 8,
                background: 'var(--bg-panel-2)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                <PlatformIcon platform={acc.platform} size={20} fallbackBadge={acc.badge} fallbackColor={acc.color} />
                <span style={{ fontSize: 12, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {acc.name}
                </span>
              </div>
              <span style={{ fontSize: 11.5, color: acc.latency ? 'var(--accent)' : 'var(--text-muted)' }}>
                {acc.latency ? `${acc.latency}ms` : '未测速'}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
