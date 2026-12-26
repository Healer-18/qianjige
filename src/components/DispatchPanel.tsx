import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ClipboardCopy,
  Play,
  RotateCcw,
  Send,
  ShieldAlert,
  Sparkles,
  Zap
} from 'lucide-react';
import { AccountItem, DispatchLog } from '../types';
import { PlatformIcon } from './PlatformIcon';

interface Props {
  accounts: AccountItem[];
  openAccountIds: string[];
  dispatchedAccountIds: string[];
  logs: DispatchLog[];
  onDispatchLines: (params: {
    lines: string[];
    targetAccountIds: string[];
    skipDispatched: boolean;
    autoSubmit: boolean;
  }) => void;
  onResetLedger: () => void;
  onWakeAccount: (id: string) => void;
  onQuickSendOne: (accountId: string, text: string, autoSubmit: boolean) => void;
}

export const DispatchPanel: React.FC<Props> = ({
  accounts,
  openAccountIds,
  dispatchedAccountIds,
  logs,
  onDispatchLines,
  onResetLedger,
  onWakeAccount,
  onQuickSendOne
}) => {
  const aiAccounts = useMemo(() => accounts.filter((a) => a.category === 'ai'), [accounts]);
  const [selectedIds, setSelectedIds] = useState<string[]>(() =>
    aiAccounts.filter((a) => !a.isMaster).map((a) => a.id)
  );

  // 自动清理已删除的账号 ID，防止账号变动后计数失准
  useEffect(() => {
    const validSet = new Set(aiAccounts.map((a) => a.id));
    setSelectedIds((prev) => prev.filter((id) => validSet.has(id)));
  }, [aiAccounts]);
  const [promptLines, setPromptLines] = useState(
    '分析今日 AI 工具类热点，输出 3 个爆款短视频选题\n针对“普通人用 AI 做副业”写一篇小红书高点击图文\n把最新 AI 编程效率案例改写成 60 秒 B 站口播脚本'
  );
  const [skipDispatched, setSkipDispatched] = useState(true);
  const [autoSubmit, setAutoSubmit] = useState(false);

  const toggleTarget = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const selectAllAi = () => setSelectedIds(aiAccounts.map((a) => a.id));
  const selectSubOnly = () => setSelectedIds(aiAccounts.filter((a) => !a.isMaster).map((a) => a.id));

  const parsedLines = promptLines
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const handleDispatch = () => {
    if (parsedLines.length === 0 || selectedIds.length === 0) return;
    onDispatchLines({
      lines: parsedLines,
      targetAccountIds: selectedIds,
      skipDispatched,
      autoSubmit
    });
  };

  return (
    <aside className="dispatch-panel">
      <div style={{ padding: '10px 12px', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <div style={{ fontWeight: 800, fontSize: 13, display: 'flex', alignItems: 'center', gap: 5 }}>
            <Zap size={14} color="var(--accent)" />
            多号控制台 · 主控拆单
          </div>
          <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>
            {openAccountIds.length}/{accounts.length} 在线 · 防撞车台账已记 {dispatchedAccountIds.length} 号
          </div>
        </div>
        <button className="btn btn-sm" onClick={onResetLedger} title="清空防撞车已发记录，重新开始一轮派发">
          <RotateCcw size={11} /> 清台账
        </button>
      </div>

      <div style={{ flex: 1, overflowY: 'auto', padding: 10, display: 'flex', flexDirection: 'column', gap: 10 }}>
        {/* 按行拆单输入区 */}
        <div className="card" style={{ padding: 10, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontWeight: 700, fontSize: 12 }}>每行 1 条独立指令（按行拆单）</span>
            <span className="pill-tag">{parsedLines.length} 行待发</span>
          </div>

          <textarea
            className="textarea"
            rows={5}
            value={promptLines}
            onChange={(e) => setPromptLines(e.target.value)}
            placeholder="每行写 1 条不同的任务指令，点击「按行拆单」自动按顺序分给不同副号，绝不撞车..."
          />

          <div style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: 11.5, color: 'var(--text-secondary)' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={skipDispatched}
                onChange={(e) => setSkipDispatched(e.target.checked)}
              />
              <span>启用防撞车台账（自动跳过本轮已派发账号）</span>
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={autoSubmit}
                onChange={(e) => setAutoSubmit(e.target.checked)}
              />
              <span>填充输入框后自动回车发送（关闭则仅填充供核对）</span>
            </label>
          </div>

          <button
            className="btn btn-primary"
            onClick={handleDispatch}
            disabled={parsedLines.length === 0 || selectedIds.length === 0}
          >
            <Send size={13} /> 按行拆单派发给 {selectedIds.length} 个账号
          </button>
        </div>

        {/* 目标副号选择区 */}
        <div className="card" style={{ padding: 10 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
            <span style={{ fontWeight: 700, fontSize: 12 }}>目标派发账号 ({selectedIds.length})</span>
            <div style={{ display: 'flex', gap: 4 }}>
              <button className="btn btn-sm" onClick={selectSubOnly}>
                选副号
              </button>
              <button className="btn btn-sm" onClick={selectAllAi}>
                全选AI
              </button>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
            {aiAccounts.map((acc) => {
              const checked = selectedIds.includes(acc.id);
              const isOpen = openAccountIds.includes(acc.id);
              const isDispatched = dispatchedAccountIds.includes(acc.id);
              return (
                <div
                  key={acc.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                    padding: '6px 7px',
                    borderRadius: 8,
                    background: 'var(--bg-panel-2)',
                    border: checked ? '1px solid var(--border-strong)' : '1px solid transparent'
                  }}
                >
                  <input type="checkbox" checked={checked} onChange={() => toggleTarget(acc.id)} />
                  <PlatformIcon platform={acc.platform} size={20} fallbackBadge={acc.badge} fallbackColor={acc.color} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 12, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {acc.name}
                    </div>
                    <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
                      {isOpen ? '已唤醒' : '休眠中'}
                      {isDispatched ? ' · 本轮已派发' : ''}
                    </div>
                  </div>
                  {!isOpen ? (
                    <button
                      className="btn btn-sm"
                      style={{ padding: '2px 6px', fontSize: 10.5 }}
                      onClick={() => onWakeAccount(acc.id)}
                      title="唤醒此休眠账号到工作台"
                    >
                      <Play size={10} /> 唤醒
                    </button>
                  ) : (
                    <button
                      className="btn btn-sm"
                      style={{ padding: '2px 6px', fontSize: 10.5 }}
                      onClick={() => {
                        if (parsedLines[0]) onQuickSendOne(acc.id, parsedLines[0], autoSubmit);
                      }}
                      title="把第 1 行指令直接发给该账号"
                    >
                      <Sparkles size={10} /> 单发
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* 派发台账日志 */}
        <div className="card" style={{ padding: 10 }}>
          <div style={{ fontWeight: 700, fontSize: 12, marginBottom: 6 }}>最近拆单台账日志</div>
          {logs.length === 0 ? (
            <div style={{ fontSize: 11.5, color: 'var(--text-muted)', lineHeight: 1.5 }}>
              还没有拆单记录。写好几行任务点「按行拆单」，会自动唤醒窗口并把每行指令精准填充进去。
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 190, overflowY: 'auto' }}>
              {logs.slice(0, 12).map((log) => (
                <div
                  key={log.id}
                  style={{
                    fontSize: 11,
                    padding: '6px 8px',
                    borderRadius: 7,
                    background: 'var(--bg-panel-2)',
                    borderLeft: `3px solid ${
                      log.status === 'sent'
                        ? 'var(--success)'
                        : log.status === 'copied'
                          ? 'var(--warning)'
                          : 'var(--danger)'
                    }`
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 600 }}>
                    <span>{log.accountName}</span>
                    <span style={{ color: 'var(--text-muted)' }}>{log.time}</span>
                  </div>
                  <div style={{ color: 'var(--text-secondary)', marginTop: 2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {log.prompt}
                  </div>
                  <div style={{ color: 'var(--text-muted)', marginTop: 2, display: 'flex', alignItems: 'center', gap: 4 }}>
                    {log.status === 'sent' ? (
                      <CheckCircle2 size={11} color="var(--success)" />
                    ) : log.status === 'copied' ? (
                      <ClipboardCopy size={11} color="var(--warning)" />
                    ) : (
                      <ShieldAlert size={11} color="var(--danger)" />
                    )}
                    <span>{log.detail}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </aside>
  );
};
