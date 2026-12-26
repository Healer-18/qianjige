import React, { useState } from 'react';
import { ArrowRight, GitMerge, Layers, MessageSquare, MessageSquarePlus, Play, Send, Sparkles, Users } from 'lucide-react';
import { AccountItem, ChatGroupItem, DispatchLog } from '../types';
import { matchModelsForDemand } from './GroupChatHubView';
import { BeanAvatar } from './BeanAvatar';

type CollabMode = 'parallel' | 'review' | 'relay' | 'commander';

interface Props {
  accounts: AccountItem[];
  openAccountIds: string[];
  logs: DispatchLog[];
  onSendToAccount: (accountId: string, prompt: string, autoSubmit: boolean) => Promise<void>;
  onWakeAccount: (accountId: string) => void;
  onLaunchIndependentGroup?: (params: {
    demand: string;
    mode: ChatGroupItem['mode'];
    memberIds: string[];
    autoSubmit: boolean;
  }) => Promise<void>;
  onNotify: (msg: string) => void;
}

const MODES: { id: CollabMode; title: string; desc: string }[] = [
  { id: 'parallel', title: '并行讨论', desc: '同一议题同时发给多个 AI 账号，并排对比不同思路' },
  { id: 'review', title: '评审流', desc: '主笔号先出初稿，再将指令派发给审核号挑刺打磨' },
  { id: 'relay', title: '接力流水线', desc: '按 1→2→3 顺序依次派发，上游定方向、下游落细纲' },
  { id: 'commander', title: '指挥官派活', desc: '由主控拆解子任务，一键按行分配给选中的副号' }
];

export const CollaborationView: React.FC<Props> = ({
  accounts,
  openAccountIds,
  logs,
  onSendToAccount,
  onWakeAccount,
  onLaunchIndependentGroup,
  onNotify
}) => {
  const aiAccounts = accounts.filter((a) => a.category === 'ai');
  const [mode, setMode] = useState<CollabMode>('parallel');
  const [selectedIds, setSelectedIds] = useState<string[]>(() => aiAccounts.slice(0, 3).map((a) => a.id));
  const [topic, setTopic] = useState('');
  const [reviewGuidance, setReviewGuidance] = useState('请以严苛主编视角挑出漏洞、补充案例并给出可直接发布的终稿。');
  const [autoSubmit, setAutoSubmit] = useState(false);

  const toggle = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleRun = async () => {
    const clean = topic.trim();
    if (!clean || selectedIds.length === 0) return;

    if (mode === 'parallel') {
      for (const id of selectedIds) {
        await onSendToAccount(id, clean, autoSubmit);
      }
      onNotify(`并行讨论已同步派发给 ${selectedIds.length} 个 AI 账号`);
    } else if (mode === 'review') {
      const [authorId, ...reviewerIds] = selectedIds;
      await onSendToAccount(authorId, `【主笔初稿任务】\n${clean}`, autoSubmit);
      for (const rid of reviewerIds) {
        await onSendToAccount(rid, `【评审优化任务】\n主题：${clean}\n评审要求：${reviewGuidance}`, autoSubmit);
      }
      onNotify(`评审流已启动：1 位主笔 + ${reviewerIds.length} 位评审员`);
    } else if (mode === 'relay') {
      const stages = ['第一棒·选题与框架拆解', '第二棒·正文深度扩写', '第三棒·标题金句与排版精修', '第四棒·多平台改写分发'];
      for (let i = 0; i < selectedIds.length; i++) {
        const label = stages[i] || `第 ${i + 1} 棒·接力深化`;
        await onSendToAccount(selectedIds[i], `【A2A 接力协作 · ${label}】\n总目标：${clean}`, autoSubmit);
      }
      onNotify(`接力协作已按顺序派发给 ${selectedIds.length} 个账号`);
    } else {
      const lines = clean.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      const count = Math.min(lines.length, selectedIds.length);
      for (let i = 0; i < count; i++) {
        await onSendToAccount(selectedIds[i], lines[i], autoSubmit);
      }
      onNotify(`指挥官模式已完成 ${count} 条独立子任务派发`);
    }
  };

  return (
    <div className="page-scroll">
      <div style={{ marginBottom: 14 }}>
        <h2 style={{ fontSize: 17, fontWeight: 800, display: 'flex', alignItems: 'center', gap: 7 }}>
          <Users size={18} color="var(--accent)" />
          千机阁 · 多 AI 协同群聊中心
        </h2>
        <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
          支持并行讨论、评审流、A2A 接力与指挥官派活 4 种协同模式，点 @账号即可快速切换目标
        </div>
      </div>

      {/* 4 种模式卡片 */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 10, marginBottom: 14 }}>
        {MODES.map((m) => (
          <button
            key={m.id}
            onClick={() => setMode(m.id)}
            className="card"
            style={{
              textAlign: 'left',
              cursor: 'pointer',
              borderColor: mode === m.id ? 'var(--accent)' : 'var(--border)',
              background: mode === m.id ? 'var(--accent-soft)' : 'var(--bg-card)',
              padding: 12
            }}
          >
            <div style={{ fontWeight: 800, fontSize: 13, color: mode === m.id ? 'var(--accent)' : 'var(--text-primary)' }}>
              {m.title}
            </div>
            <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginTop: 4, lineHeight: 1.45 }}>
              {m.desc}
            </div>
          </button>
        ))}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1.35fr 1fr', gap: 14, alignItems: 'start' }}>
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontWeight: 800, fontSize: 13.5, display: 'flex', alignItems: 'center', gap: 6 }}>
              <GitMerge size={15} color="var(--accent)" />
              参与协作的 AI 成员（已选 {selectedIds.length} 位）
            </span>
            <div style={{ display: 'flex', gap: 6 }}>
              <button
                className="btn btn-sm"
                onClick={() => {
                  const matched = matchModelsForDemand(topic, accounts);
                  setSelectedIds(matched.memberIds);
                  setMode(matched.mode);
                  onNotify(`已按需求自动匹配「${matched.name}」推荐模型组合`);
                }}
                title="根据你下面填写的需求，自动挑选最合适的 AI 模型组合"
              >
                <Sparkles size={12} color="var(--accent)" /> 按需求智能选模型
              </button>
              <button className="btn btn-sm" onClick={() => setSelectedIds(aiAccounts.map((a) => a.id))}>
                全选 AI
              </button>
            </div>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {aiAccounts.map((acc, idx) => {
              const checked = selectedIds.includes(acc.id);
              const order = selectedIds.indexOf(acc.id);
              const isOpen = openAccountIds.includes(acc.id);
              return (
                <button
                  key={acc.id}
                  onClick={() => toggle(acc.id)}
                  className="btn btn-sm"
                  style={{
                    padding: '5px 10px',
                    borderColor: checked ? 'var(--accent)' : 'var(--border)',
                    background: checked ? 'var(--accent-soft)' : 'var(--bg-card)'
                  }}
                >
                  <BeanAvatar variant={acc.avatarVariant ?? idx} size={20} online={isOpen} />
                  <span>@{acc.name}</span>
                  {checked && (mode === 'review' || mode === 'relay') && (
                    <span
                      style={{
                        fontSize: 10,
                        padding: '0 5px',
                        borderRadius: 99,
                        background: 'var(--accent)',
                        color: '#fff',
                        fontWeight: 800
                      }}
                    >
                      {mode === 'review' ? (order === 0 ? '主笔' : '评审') : `第${order + 1}棒`}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div>
            <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 5 }}>
              {mode === 'commander' ? '派发任务清单（每行 1 条独立任务）' : '协同讨论主题 / 需求描述'}
            </div>
            <textarea
              className="textarea"
              rows={5}
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder={
                mode === 'commander'
                  ? '每行写 1 条独立子任务，系统将依次分派给上方选中的账号...'
                  : '输入需要多个 AI 协同完成的问题或内容主题...'
              }
            />
          </div>

          {mode === 'review' && (
            <div>
              <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 5 }}>评审员附加审核标准</div>
              <input className="input" value={reviewGuidance} onChange={(e) => setReviewGuidance(e.target.value)} />
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: 'var(--text-secondary)' }}>
              <input type="checkbox" checked={autoSubmit} onChange={(e) => setAutoSubmit(e.target.checked)} />
              <span>填充后自动回车发送</span>
            </label>
            <div style={{ display: 'flex', gap: 8 }}>
              {onLaunchIndependentGroup && (
                <button
                  className="btn btn-primary"
                  onClick={() =>
                    onLaunchIndependentGroup({
                      demand: topic.trim(),
                      mode,
                      memberIds: selectedIds,
                      autoSubmit
                    })
                  }
                  disabled={!topic.trim() || selectedIds.length === 0}
                  title="以当前需求与匹配模型自动创建一个独立的对话群，并进入群聊界面持续协作"
                >
                  <MessageSquarePlus size={13} /> 生成独立对话群并开聊
                </button>
              )}
              <button
                className="btn"
                onClick={handleRun}
                disabled={!topic.trim() || selectedIds.length === 0}
              >
                <Send size={13} /> 仅直接派发
              </button>
            </div>
          </div>
        </div>

        {/* 右侧：协作链路预览与最近互动记录 */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="card">
            <div style={{ fontWeight: 800, fontSize: 13, marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}>
              <Layers size={14} color="var(--accent)" /> 当前协同顺序预览
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
              {selectedIds.map((id, i) => {
                const acc = accounts.find((a) => a.id === id);
                if (!acc) return null;
                return (
                  <React.Fragment key={id}>
                    <button className="btn btn-sm" onClick={() => onWakeAccount(id)} title="点击切到该账号窗口">
                      <Play size={10} color="var(--accent)" />
                      <span>{acc.name}</span>
                    </button>
                    {i < selectedIds.length - 1 && (mode === 'relay' || mode === 'review') && (
                      <ArrowRight size={13} color="var(--text-muted)" />
                    )}
                  </React.Fragment>
                );
              })}
              {selectedIds.length === 0 && (
                <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>请在左侧至少勾选 1 个 AI 账号</span>
              )}
            </div>
          </div>

          <div className="card">
            <div style={{ fontWeight: 800, fontSize: 13, marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}>
              <MessageSquare size={14} color="var(--accent)" /> 最近协同派发记录 ({logs.length})
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 280, overflowY: 'auto' }}>
              {logs.slice(0, 10).map((log) => (
                <div
                  key={log.id}
                  style={{
                    padding: '7px 9px',
                    borderRadius: 8,
                    background: 'var(--bg-panel-2)',
                    fontSize: 11.5
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700 }}>
                    <span>@{log.accountName}</span>
                    <span style={{ color: 'var(--text-muted)' }}>{log.time}</span>
                  </div>
                  <div style={{ color: 'var(--text-secondary)', marginTop: 3, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {log.prompt}
                  </div>
                </div>
              ))}
              {logs.length === 0 && (
                <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>发起一次协作后，这里会实时记录每个成员的分工流水。</div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
