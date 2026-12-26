import React from 'react';
import { Building2, ExternalLink, Radar, Shield, Wifi } from 'lucide-react';
import { AccountItem } from '../types';
import { BeanAvatar } from './BeanAvatar';

interface Props {
  accounts: AccountItem[];
  openAccountIds: string[];
  testingAll: boolean;
  onOpenAccount: (id: string) => void;
  onTestSingle: (id: string) => void;
  onTestAll: () => void;
  onSwitchToOffice: () => void;
}

export const OverviewGrid: React.FC<Props> = ({
  accounts,
  openAccountIds,
  testingAll,
  onOpenAccount,
  onTestSingle,
  onTestAll,
  onSwitchToOffice
}) => {
  return (
    <div className="page-scroll">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
        <div>
          <h2 style={{ fontSize: 17, fontWeight: 800 }}>千机阁 · 运行总览工位卡片墙</h2>
          <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
            一眼掌握全部隔离账号的在线状态、实测出口地址与响应延迟
          </div>
        </div>

        <div style={{ display: 'flex', gap: 8 }}>
          <button className="btn btn-sm" onClick={onSwitchToOffice}>
            <Building2 size={14} /> 切 2D 办公室
          </button>
          <button className="btn btn-primary btn-sm" onClick={onTestAll} disabled={testingAll}>
            <Wifi size={14} /> {testingAll ? '测速中...' : '一键全员测 IP'}
          </button>
        </div>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(248px, 1fr))',
          gap: 12
        }}
      >
        {accounts.map((acc, idx) => {
          const isOpen = openAccountIds.includes(acc.id);
          return (
            <div
              key={acc.id}
              className="card"
              style={{
                borderColor: isOpen ? 'var(--border-strong)' : 'var(--border)',
                display: 'flex',
                flexDirection: 'column',
                gap: 10
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <BeanAvatar variant={acc.avatarVariant ?? idx} size={40} online={isOpen} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontWeight: 800, fontSize: 13.5, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {acc.name}
                  </div>
                  <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                    {acc.platform} · {isOpen ? '在线工作中' : '咖啡区休眠'}
                  </div>
                </div>
                {acc.latency && (
                  <span className={`latency-tag ${acc.latency < 450 ? 'fast' : acc.latency < 1000 ? 'mid' : 'slow'}`}>
                    {acc.latency}ms
                  </span>
                )}
              </div>

              <div
                style={{
                  background: 'var(--bg-panel-2)',
                  borderRadius: 9,
                  padding: '8px 10px',
                  fontSize: 11.5,
                  color: 'var(--text-secondary)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 4
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>隔离分区</span>
                  <span style={{ fontFamily: 'monospace', color: 'var(--accent)', fontWeight: 700 }}>
                    {acc.partition.replace('persist:', '')}
                  </span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>出口地址</span>
                  <span>{acc.ip || '尚未测速'}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>绑定代理</span>
                  <span style={{ maxWidth: 135, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {acc.proxyUrl && acc.proxyUrl !== 'direct://' ? acc.proxyUrl : '本机直连'}
                  </span>
                </div>
              </div>

              <div style={{ display: 'flex', gap: 6 }}>
                <button className="btn btn-primary btn-sm" style={{ flex: 1 }} onClick={() => onOpenAccount(acc.id)}>
                  <ExternalLink size={12} /> {isOpen ? '切到窗口' : '立即唤醒'}
                </button>
                <button className="btn btn-sm" onClick={() => onTestSingle(acc.id)}>
                  <Radar size={12} /> 测速
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <div style={{ marginTop: 18, fontSize: 11.5, color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 6 }}>
        <Shield size={13} color="var(--success)" />
        所有工位运行在独立隔离分区中，Cookie、本地存储与代理线路完全互不干扰。
      </div>
    </div>
  );
};
