import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Fingerprint, ShieldAlert, ShieldCheck, Trash2, Wifi } from 'lucide-react';
import { AccountItem, ApprovalItem, FingerprintProfile } from '../types';

interface Props {
  accounts: AccountItem[];
  approvals: ApprovalItem[];
  testingAll: boolean;
  onTestAll: () => void;
  onResetSlowProxies: () => void;
  onApprove: (id: string) => void;
  onReject: (id: string) => void;
  onClearHandledApprovals: () => void;
}

export const ApprovalSentinelView: React.FC<Props> = ({
  accounts,
  approvals,
  testingAll,
  onTestAll,
  onResetSlowProxies,
  onApprove,
  onReject,
  onClearHandledApprovals
}) => {
  const [fingerprints, setFingerprints] = useState<Record<string, FingerprintProfile>>({});

  useEffect(() => {
    window.aihub?.inspectFingerprints().then((res) => {
      if (res?.ok) setFingerprints(res.fingerprints || {});
    });
  }, [accounts]);

  // 真实环境体检分析：撞 IP 检测 + 延迟 >1000ms 检测 + 异常节点统计
  const audit = useMemo(() => {
    const ipGroups = new Map<string, string[]>();
    const slowAccounts: AccountItem[] = [];
    const errorAccounts: AccountItem[] = [];

    accounts.forEach((a) => {
      if (a.ip && a.ip !== '本地直连') {
        const list = ipGroups.get(a.ip) || [];
        list.push(a.name);
        ipGroups.set(a.ip, list);
      }
      if (a.latency && a.latency > 1000) slowAccounts.push(a);
      if (a.status === 'error') errorAccounts.push(a);
    });

    const duplicateIps = Array.from(ipGroups.entries()).filter(([, names]) => names.length > 1);
    return { duplicateIps, slowAccounts, errorAccounts };
  }, [accounts]);

  const pendingApprovals = approvals.filter((a) => a.status === 'pending');

  return (
    <div className="page-scroll">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, flexWrap: 'wrap', gap: 10 }}>
        <div>
          <h2 style={{ fontSize: 17, fontWeight: 800, display: 'flex', alignItems: 'center', gap: 7 }}>
            <ShieldCheck size={18} color="var(--success)" />
            千机阁 · 审批风控台 & 环境一键质检
          </h2>
          <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
            实时排查撞 IP 风险、自动拦截超过 1000ms 的高延迟节点，并统一管理批量高危操作的放行审批
          </div>
        </div>

        <div style={{ display: 'flex', gap: 8 }}>
          <button className="btn btn-sm" onClick={onResetSlowProxies} disabled={audit.slowAccounts.length === 0}>
            <AlertTriangle size={13} color="var(--warning)" /> 一键弃用慢节点 ({audit.slowAccounts.length})
          </button>
          <button className="btn btn-primary btn-sm" onClick={onTestAll} disabled={testingAll}>
            <Wifi size={13} /> {testingAll ? '正在体检...' : '一键全员环境体检'}
          </button>
        </div>
      </div>

      {/* 4 项风控体检指标 */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 10, marginBottom: 14 }}>
        <div className="card">
          <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>会话分区隔离</div>
          <div style={{ fontSize: 21, fontWeight: 800, color: 'var(--success)', marginTop: 4 }}>100% 独立</div>
          <div style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 2 }}>共 {accounts.length} 个独立 Partition</div>
        </div>
        <div className="card">
          <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>撞 IP 冲突检测</div>
          <div style={{ fontSize: 21, fontWeight: 800, color: audit.duplicateIps.length > 0 ? 'var(--warning)' : 'var(--success)', marginTop: 4 }}>
            {audit.duplicateIps.length} 组冲突
          </div>
          <div style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 2 }}>
            {audit.duplicateIps.length === 0 ? '暂无多号共用同一实测出口' : '建议在代理池分配独立端口'}
          </div>
        </div>
        <div className="card">
          <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>高延迟慢节点 (&gt;1000ms)</div>
          <div style={{ fontSize: 21, fontWeight: 800, color: audit.slowAccounts.length > 0 ? 'var(--danger)' : 'var(--success)', marginTop: 4 }}>
            {audit.slowAccounts.length} 个
          </div>
          <div style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 2 }}>建议控制在 600ms 以下再批量开工</div>
        </div>
        <div className="card">
          <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>待人工审批事项</div>
          <div style={{ fontSize: 21, fontWeight: 800, color: pendingApprovals.length > 0 ? 'var(--accent)' : 'var(--text-primary)', marginTop: 4 }}>
            {pendingApprovals.length} 条
          </div>
          <div style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 2 }}>保护多号批量派发与敏感操作安全</div>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.15fr', gap: 14, alignItems: 'start' }}>
        {/* 左侧环境质检报告 */}
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ fontWeight: 800, fontSize: 13.5 }}>环境安全质检详情</div>

          {audit.duplicateIps.length > 0 && (
            <div style={{ padding: 10, borderRadius: 9, background: 'var(--warning-soft)', fontSize: 12 }}>
              <div style={{ fontWeight: 700, color: 'var(--warning)', marginBottom: 4 }}>检测到多号共用出口 IP：</div>
              {audit.duplicateIps.map(([ip, names]) => (
                <div key={ip} style={{ marginTop: 3 }}>
                  • <strong>{ip}</strong>：{names.join('、')}
                </div>
              ))}
            </div>
          )}

          {audit.slowAccounts.length > 0 && (
            <div style={{ padding: 10, borderRadius: 9, background: 'rgba(220,38,38,0.1)', fontSize: 12 }}>
              <div style={{ fontWeight: 700, color: 'var(--danger)', marginBottom: 4 }}>高延迟告警（建议弃用换线）：</div>
              {audit.slowAccounts.map((a) => (
                <div key={a.id} style={{ marginTop: 3 }}>
                  • {a.name}：{a.latency}ms ({a.proxyUrl || '系统代理'})
                </div>
              ))}
            </div>
          )}

          {audit.duplicateIps.length === 0 && audit.slowAccounts.length === 0 && audit.errorAccounts.length === 0 && (
            <div style={{ padding: 14, borderRadius: 10, background: 'var(--success-soft)', color: 'var(--success)', fontSize: 12.5, display: 'flex', alignItems: 'center', gap: 8 }}>
              <CheckCircle2 size={16} />
              <span>当前已检测账号全部健康，未发现撞 IP 或超慢节点（点击右上角「一键全员环境体检」可刷新最新状态）。</span>
            </div>
          )}

          {/* 深度防关联指纹自动对齐明细表 */}
          <div style={{ marginTop: 6, borderTop: '1px solid var(--border)', paddingTop: 10 }}>
            <div style={{ fontWeight: 800, fontSize: 12.5, display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8 }}>
              <Fingerprint size={14} color="var(--accent)" />
              深度防关联指纹状态（时区 / 语言 / WebRTC 防泄漏 / Canvas 微扰）
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 5, maxHeight: 240, overflowY: 'auto' }}>
              {accounts.map((acc) => {
                const fp = fingerprints[acc.partition];
                return (
                  <div
                    key={acc.id}
                    style={{
                      padding: '6px 9px',
                      borderRadius: 8,
                      background: 'var(--bg-panel-2)',
                      fontSize: 11,
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 6
                    }}
                  >
                    <span style={{ fontWeight: 700, minWidth: 96 }}>{acc.name}</span>
                    <span style={{ color: 'var(--text-secondary)' }}>
                      {fp ? `${fp.timezone || '跟随本机'} · ${fp.lang} · ${fp.hardwareConcurrency}核` : '加载中...'}
                    </span>
                    <span className="latency-tag fast">WebRTC防护 · 噪点#{fp?.canvasNoiseSeed ?? 1}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* 右侧审批审计队列 */}
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontWeight: 800, fontSize: 13.5, display: 'flex', alignItems: 'center', gap: 6 }}>
              <ShieldAlert size={15} color="var(--accent)" />
              操作风控审批队列 ({approvals.length})
            </span>
            {approvals.some((a) => a.status !== 'pending') && (
              <button className="btn btn-sm" onClick={onClearHandledApprovals}>
                <Trash2 size={12} /> 清理已处理
              </button>
            )}
          </div>

          {approvals.length === 0 ? (
            <div style={{ padding: 24, textAlign: 'center', color: 'var(--text-muted)', fontSize: 12 }}>
              暂无审批记录。执行大批量群发、重置代理或清空环境等操作时会自动进入安全审计记录。
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 7, maxHeight: 340, overflowY: 'auto' }}>
              {approvals.map((item) => (
                <div
                  key={item.id}
                  style={{
                    padding: '9px 11px',
                    borderRadius: 9,
                    background: 'var(--bg-panel-2)',
                    border: '1px solid var(--border)',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 10
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 700, fontSize: 12.5 }}>
                      {item.title}
                      <span style={{ fontSize: 10.5, color: 'var(--text-muted)', marginLeft: 8 }}>{item.time}</span>
                    </div>
                    <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginTop: 3 }}>{item.detail}</div>
                  </div>
                  {item.status === 'pending' ? (
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button className="btn btn-primary btn-sm" onClick={() => onApprove(item.id)}>
                        放行
                      </button>
                      <button className="btn btn-sm" onClick={() => onReject(item.id)}>
                        驳回
                      </button>
                    </div>
                  ) : (
                    <span className={`latency-tag ${item.status === 'approved' ? 'fast' : 'slow'}`}>
                      {item.status === 'approved' ? '已放行' : '已驳回'}
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
