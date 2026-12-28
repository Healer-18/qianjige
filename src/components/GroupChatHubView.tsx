import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Download,
  ExternalLink,
  Layers,
  MessageSquarePlus,
  Pencil,
  Play,
  Plus,
  Search,
  Send,
  Sparkles,
  Trash2,
  UserPlus,
  Users,
  Wand2
} from 'lucide-react';
import { AccountItem, ChatGroupItem, GroupChatMessage } from '../types';
import { PLATFORM_PRESETS } from '../data/presets';
import { PlatformIcon } from './PlatformIcon';

export interface SmartGroupMatch {
  name: string;
  scenario: string;
  mode: ChatGroupItem['mode'];
  reason: string;
  memberIds: string[];
}

// 根据用户输入的业务需求，自动匹配最合适的 AI 模型组合并生成专属群组方案
export function matchModelsForDemand(demand: string, accounts: AccountItem[]): SmartGroupMatch {
  const aiAccounts = accounts.filter((a) => a.category === 'ai' || a.category === 'custom');
  const q = (demand || '').toLowerCase();

  const pickByPlatforms = (priorityPlatforms: string[], fallbackCount = 3): string[] => {
    const picked: string[] = [];
    for (const pf of priorityPlatforms) {
      const hit = aiAccounts.find(
        (a) => a.platform.toLowerCase().includes(pf.toLowerCase()) && !picked.includes(a.id)
      );
      if (hit) picked.push(hit.id);
    }
    for (const acc of aiAccounts) {
      if (picked.length >= fallbackCount) break;
      if (!picked.includes(acc.id)) picked.push(acc.id);
    }
    return picked;
  };

  if (/小红书|短视频|抖音|爆款|文案|带货|种草|运营|图文|标题|自媒体|公众号/i.test(q)) {
    return {
      name: '🎬 爆款内容增长群',
      scenario: '创意策划 · 接力生产',
      mode: 'relay',
      reason: '匹配了主控策划 Muse + 中文爆款逻辑 DeepSeek + 创意润色 豆包 / Claude，适合内容流水线生产。',
      memberIds: pickByPlatforms(['Muse', 'DeepSeek', '豆包', 'Claude', 'ChatGPT'], 3)
    };
  }

  if (/代码|编程|架构|开发|bug|接口|程序|软件|网站|app|python|react|前端|后端/i.test(q)) {
    return {
      name: '💻 全栈研发攻坚群',
      scenario: '编程架构 · 评审优化',
      mode: 'review',
      reason: '匹配了代码理解最强的 Claude + 深度推理 DeepSeek + 综合排错 ChatGPT，适合写代码与评审。',
      memberIds: pickByPlatforms(['Claude', 'DeepSeek', 'ChatGPT', 'Gemini'], 3)
    };
  }

  if (/热点|新闻|趋势|海外|推特|研报|投资|币|美股|调研|资料|情报|翻译|分析/i.test(q)) {
    return {
      name: '🌐 全球情报研报群',
      scenario: '实时检索 · 并行汇总',
      mode: 'parallel',
      reason: '匹配了实时海外热点 Grok + 超长资料分析 Gemini + 主控归纳 Muse，快速多维交叉印证。',
      memberIds: pickByPlatforms(['Grok', 'Gemini', 'Muse', 'Kimi', 'ChatGPT'], 3)
    };
  }

  if (/批量|拆单|多号|矩阵|派发|任务/i.test(q)) {
    return {
      name: '⚡ 矩阵指挥拆单群',
      scenario: '指挥官派活 · 防撞车',
      mode: 'commander',
      reason: '匹配了主控 Muse 及多个主力副号，支持在群内每行一条指令一键防撞车拆单。',
      memberIds: pickByPlatforms(['Muse', 'DeepSeek', 'ChatGPT', 'Gemini', 'Grok'], 4)
    };
  }

  return {
    name: demand.trim() ? `🧠 ${demand.trim().slice(0, 12)}智囊群` : '🧠 顶配模型智囊团',
    scenario: '多模型并行讨论',
    mode: 'parallel',
    reason: '已自动匹配当前主力异构模型（Muse / DeepSeek / ChatGPT / Gemini）同群并行出方案，方便直接横向对比。',
    memberIds: pickByPlatforms(['Muse', 'DeepSeek', 'ChatGPT', 'Gemini'], 4)
  };
}

const QUICK_SCENARIOS = [
  { label: '🎬 短视频/小红书爆款', demand: '我要做小红书和60秒爆款短视频内容策划与脚本' },
  { label: '💻 编程开发与改Bug', demand: '我要做软件功能开发、架构设计和代码评审' },
  { label: '🌐 海外热点与深度研报', demand: '我要追踪海外最新科技热点并整理深度研报' },
  { label: '⚡ 多号矩阵拆单运营', demand: '我要批量拆单运营多个自媒体矩阵账号' }
];

interface Props {
  accounts: AccountItem[];
  groups: ChatGroupItem[];
  activeGroupId: string | null;
  openAccountIds: string[];
  onSelectGroup: (id: string) => void;
  onCreateGroup: (group: ChatGroupItem) => void;
  onUpdateGroup: (id: string, patch: Partial<ChatGroupItem>) => void;
  onDeleteGroup: (id: string) => void;
  onSendGroupMessage: (params: {
    group: ChatGroupItem;
    text: string;
    mentionAccountId?: string | null;
    autoSubmit: boolean;
  }) => Promise<void>;
  onPullRepliesToGroup: (group: ChatGroupItem) => Promise<void>;
  onWakeGroupMembers: (memberIds: string[]) => void;
  onWakeSingleAccount: (id: string) => void;
  onQuickAddAiToGroup?: (platformName: string, groupId: string) => void;
  onOpenNewAccount?: () => void;
  onDetachWindow?: () => void;
  typingAccountIds?: string[];
}

export const GroupChatHubView: React.FC<Props> = ({
  accounts,
  groups,
  activeGroupId,
  openAccountIds,
  onSelectGroup,
  onCreateGroup,
  onUpdateGroup,
  onDeleteGroup,
  onSendGroupMessage,
  onPullRepliesToGroup,
  onWakeGroupMembers,
  onWakeSingleAccount,
  onQuickAddAiToGroup,
  onOpenNewAccount,
  onDetachWindow,
  typingAccountIds = []
}) => {
  // 自动实时同步全部 AI 模型以及用户自定义添加的网站账号（加入豆包/Kimi/通义千问或任意自定义 AI 均会立刻出现在这里）
  const aiAccounts = useMemo(
    () => accounts.filter((a) => a.category === 'ai' || a.category === 'custom'),
    [accounts]
  );
  const missingPresetAis = useMemo(
    () =>
      PLATFORM_PRESETS.filter(
        (p) => p.category === 'ai' && !accounts.some((a) => a.platform === p.name)
      ),
    [accounts]
  );
  const activeGroup = groups.find((g) => g.id === activeGroupId) || groups[0] || null;

  const [showBuilder, setShowBuilder] = useState(groups.length === 0);
  const [demandInput, setDemandInput] = useState('');
  const [customName, setCustomName] = useState('');
  const [draftMode, setDraftMode] = useState<ChatGroupItem['mode']>('parallel');
  const [draftMembers, setDraftMembers] = useState<string[]>(() => aiAccounts.slice(0, 3).map((a) => a.id));
  const [matchReason, setMatchReason] = useState('输入你的任务需求并点「智能匹配模型」，系统会自动为你挑出最合适的模型组群。');

  const [msgInput, setMsgInput] = useState('');
  const [mentionId, setMentionId] = useState<string | null>(null);
  const [autoSubmit, setAutoSubmit] = useState(true);
  const [pulling, setPulling] = useState(false);
  const [renamingGroup, setRenamingGroup] = useState(false);
  const [renameText, setRenameText] = useState('');
  const [memberPickerOpen, setMemberPickerOpen] = useState(false);
  const [memberSearch, setMemberSearch] = useState('');
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setRenamingGroup(false);
    setMemberPickerOpen(false);
  }, [activeGroup?.id]);

  const startRename = () => {
    if (!activeGroup) return;
    setRenameText(activeGroup.name);
    setRenamingGroup(true);
  };

  const commitRename = () => {
    if (!activeGroup) return;
    const clean = renameText.trim();
    if (clean && clean !== activeGroup.name) {
      onUpdateGroup(activeGroup.id, { name: clean });
    }
    setRenamingGroup(false);
  };

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeGroup?.messages.length, activeGroup?.id, typingAccountIds.length]);

  const handleSmartMatch = (seedDemand?: string) => {
    const text = (seedDemand ?? demandInput).trim();
    if (seedDemand) setDemandInput(seedDemand);
    const matched = matchModelsForDemand(text, accounts);
    setCustomName(matched.name);
    setDraftMode(matched.mode);
    setDraftMembers(matched.memberIds);
    setMatchReason(matched.reason);
  };

  const handleCreateNow = () => {
    if (draftMembers.length === 0) return;
    const now = new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
    const matched = matchModelsForDemand(demandInput, accounts);
    const memberNames = draftMembers
      .map((id) => accounts.find((a) => a.id === id)?.name)
      .filter(Boolean)
      .join('、');

    const group: ChatGroupItem = {
      id: `grp-${Date.now().toString(36)}`,
      name: customName.trim() || matched.name,
      scenario: matched.scenario,
      demand: demandInput.trim() || '多模型协同讨论',
      mode: draftMode,
      memberIds: draftMembers,
      createdAt: now,
      messages: [
        {
          id: `sys-${Date.now()}`,
          senderType: 'system',
          senderName: '群组调度中心',
          time: now,
          text: `专属对话群已创建！根据需求自动匹配成员：${memberNames}。你在下方发消息会同步派发给群成员，等各窗口回答完后点「抓取群成员回复」即可同屏汇总对比。`
        }
      ]
    };
    onCreateGroup(group);
    setShowBuilder(false);
    setDemandInput('');
    setCustomName('');
  };

  const handleSend = async () => {
    if (!activeGroup || !msgInput.trim()) return;
    const text = msgInput.trim();
    setMsgInput('');
    await onSendGroupMessage({
      group: activeGroup,
      text,
      mentionAccountId: mentionId,
      autoSubmit
    });
  };

  const handlePullReplies = async () => {
    if (!activeGroup || pulling) return;
    setPulling(true);
    try {
      await onPullRepliesToGroup(activeGroup);
    } finally {
      setPulling(false);
    }
  };

  const toggleDraftMember = (id: string) => {
    setDraftMembers((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const toggleActiveGroupMember = (id: string) => {
    if (!activeGroup) return;
    const exists = activeGroup.memberIds.includes(id);
    const next = exists ? activeGroup.memberIds.filter((x) => x !== id) : [...activeGroup.memberIds, id];
    if (next.length === 0) return;
    onUpdateGroup(activeGroup.id, { memberIds: next });
  };

  const modeLabels: Record<ChatGroupItem['mode'], string> = {
    parallel: '并行讨论',
    review: '评审流',
    relay: '接力流水线',
    commander: '主控按行拆单'
  };

  return (
    <div style={{ flex: 1, display: 'flex', minHeight: 0, paddingBottom: 68 }}>
      {/* 左栏：已创建的独立对话群列表 */}
      <div
        style={{
          width: 268,
          background: 'var(--bg-panel)',
          borderRight: '1px solid var(--border)',
          display: 'flex',
          flexDirection: 'column',
          padding: 10,
          gap: 9,
          flexShrink: 0
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ fontWeight: 800, fontSize: 13.5, display: 'flex', alignItems: 'center', gap: 6 }}>
            <Users size={15} color="var(--accent)" />
            AI 专属对话群 ({groups.length})
          </div>
          <button
            className="btn btn-primary btn-sm"
            onClick={() => setShowBuilder(true)}
            title="按新需求智能匹配模型，新建一个独立对话群"
          >
            <MessageSquarePlus size={12} /> 智能建群
          </button>
        </div>

        <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 6 }}>
          {groups.map((grp) => {
            const isSelected = !showBuilder && activeGroup?.id === grp.id;
            const lastMsg = grp.messages[grp.messages.length - 1];
            return (
              <div
                key={grp.id}
                onClick={() => {
                  setShowBuilder(false);
                  onSelectGroup(grp.id);
                }}
                style={{
                  padding: '9px 10px',
                  borderRadius: 11,
                  background: isSelected ? 'var(--accent-soft)' : 'var(--bg-card)',
                  border: isSelected ? '1.5px solid var(--accent)' : '1px solid var(--border)',
                  cursor: 'pointer',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 5
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                  <span style={{ fontWeight: 800, fontSize: 12.5, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {grp.name}
                  </span>
                  <button
                    className="mini-icon-btn"
                    title="解散此群"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteGroup(grp.id);
                    }}
                  >
                    <Trash2 size={12} color="var(--danger)" />
                  </button>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexWrap: 'wrap' }}>
                  <span className="pill-tag" style={{ fontSize: 10 }}>{modeLabels[grp.mode]}</span>
                  <span className="pill-tag" style={{ fontSize: 10 }}>{grp.memberIds.length} 位模型</span>
                </div>

                <div style={{ fontSize: 11, color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {lastMsg ? lastMsg.text : grp.demand}
                </div>
              </div>
            );
          })}

          {groups.length === 0 && (
            <div style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '26px 10px', fontSize: 12 }}>
              还没有对话群，点右上角「智能建群」按需求自动匹配模型！
            </div>
          )}
        </div>
      </div>

      {/* 右侧主区域：智能建群向导 OR 独立对话群聊区 */}
      {showBuilder || !activeGroup ? (
        <div className="page-scroll" style={{ paddingBottom: 30 }}>
          <div className="card" style={{ maxWidth: 760, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <h2 style={{ fontSize: 16, fontWeight: 800, display: 'flex', alignItems: 'center', gap: 7 }}>
                  <Wand2 size={17} color="var(--accent)" />
                  按需求智能匹配模型 · 创建独立对话群
                </h2>
                <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
                  说出你想做什么，系统会自动挑选最擅长的模型组成专属群聊，并独立保留整个群的上下文记录
                </div>
              </div>
              {activeGroup && (
                <button className="btn btn-sm" onClick={() => setShowBuilder(false)}>
                  返回当前群
                </button>
              )}
            </div>

            <div>
              <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 6 }}>快捷场景一键匹配</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {QUICK_SCENARIOS.map((sc) => (
                  <button key={sc.label} className="btn btn-sm" onClick={() => handleSmartMatch(sc.demand)}>
                    {sc.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 5 }}>描述你的具体需求</div>
              <div style={{ display: 'flex', gap: 8 }}>
                <input
                  className="input"
                  value={demandInput}
                  onChange={(e) => setDemandInput(e.target.value)}
                  placeholder="例如：帮我做一套小红书爆款图文 / 写一个 Python 自动化脚本 / 分析今日海外科技热点..."
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleSmartMatch();
                  }}
                />
                <button className="btn btn-primary" onClick={() => handleSmartMatch()}>
                  <Sparkles size={13} /> 智能匹配模型
                </button>
              </div>
              <div style={{ fontSize: 11.5, color: 'var(--accent)', marginTop: 6, fontWeight: 600 }}>
                {matchReason}
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 180px', gap: 10 }}>
              <div>
                <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginBottom: 4 }}>群组名称</div>
                <input
                  className="input"
                  value={customName}
                  onChange={(e) => setCustomName(e.target.value)}
                  placeholder="留空则按需求自动命名"
                />
              </div>
              <div>
                <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginBottom: 4 }}>群内默认协作方式</div>
                <select
                  className="select"
                  value={draftMode}
                  onChange={(e) => setDraftMode(e.target.value as ChatGroupItem['mode'])}
                >
                  <option value="parallel">并行讨论（同时问多模型）</option>
                  <option value="review">评审流（主笔+审核）</option>
                  <option value="relay">接力流水线（分棒协作）</option>
                  <option value="commander">指挥官按行拆单</option>
                </select>
              </div>
            </div>

            <div>
              <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 6 }}>
                已匹配的群成员模型（可手动微调，已选 {draftMembers.length} 位）
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7 }}>
                {aiAccounts.map((acc) => {
                  const checked = draftMembers.includes(acc.id);
                  return (
                    <button
                      key={acc.id}
                      className="btn btn-sm"
                      onClick={() => toggleDraftMember(acc.id)}
                      style={{
                        borderColor: checked ? 'var(--accent)' : 'var(--border)',
                        background: checked ? 'var(--accent-soft)' : 'var(--bg-card)'
                      }}
                    >
                      <PlatformIcon
                        platform={acc.platform}
                        size={18}
                        iconUrl={acc.iconUrl}
                        fallbackBadge={acc.badge}
                        fallbackColor={acc.color}
                      />
                      <span>{acc.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button
                className="btn btn-primary"
                disabled={draftMembers.length === 0}
                onClick={handleCreateNow}
              >
                <MessageSquarePlus size={14} /> 立即生成该对话群并进入聊天
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0, background: 'var(--bg-canvas)' }}>
          {/* 群聊顶部信息栏 */}
          <div
            style={{
              padding: '9px 14px',
              background: 'var(--bg-panel)',
              borderBottom: '1px solid var(--border)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 10,
              flexWrap: 'wrap'
            }}
          >
            <div>
              <div style={{ fontWeight: 800, fontSize: 14, display: 'flex', alignItems: 'center', gap: 6 }}>
                {renamingGroup ? (
                  <input
                    className="input"
                    autoFocus
                    style={{ width: 210, padding: '2px 8px', fontSize: 13.5, fontWeight: 700 }}
                    value={renameText}
                    onChange={(e) => setRenameText(e.target.value)}
                    onBlur={commitRename}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') commitRename();
                      else if (e.key === 'Escape') setRenamingGroup(false);
                    }}
                  />
                ) : (
                  <>
                    <span
                      onDoubleClick={startRename}
                      title="双击或点右侧铅笔图标修改群名"
                      style={{ cursor: 'text' }}
                    >
                      {activeGroup.name}
                    </span>
                    <button
                      className="mini-icon-btn"
                      onClick={startRename}
                      title="修改群名称"
                    >
                      <Pencil size={12} color="var(--text-secondary)" />
                    </button>
                  </>
                )}
                <span className="pill-tag">{activeGroup.scenario}</span>
                <select
                  className="select"
                  style={{ width: 'auto', padding: '2px 7px', fontSize: 11 }}
                  value={activeGroup.mode}
                  onChange={(e) => onUpdateGroup(activeGroup.id, { mode: e.target.value as ChatGroupItem['mode'] })}
                >
                  <option value="parallel">并行讨论</option>
                  <option value="review">评审流</option>
                  <option value="relay">接力流水线</option>
                  <option value="commander">按行拆单</option>
                </select>
              </div>
              <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>
                目标需求：{activeGroup.demand}
              </div>
            </div>

            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <button
                className="btn btn-sm"
                onClick={() => onWakeGroupMembers(activeGroup.memberIds)}
                title="把本群所有成员的独立窗口一键平铺打开到工作台"
              >
                <Layers size={12} color="var(--accent)" /> 唤醒全群窗口
              </button>
              <button
                className="btn btn-primary btn-sm"
                onClick={handlePullReplies}
                disabled={pulling}
                title="自动读取本群各 AI 窗口最新一条回复，汇总展示到本群聊记录中"
              >
                <Download size={12} /> {pulling ? '正在抓取回复...' : '一键汇总群成员回复'}
              </button>
              {onDetachWindow && (
                <button className="btn btn-sm" onClick={onDetachWindow} title="把群聊端口拆成独立窗口拖到副屏">
                  <ExternalLink size={12} /> 弹出副屏
                </button>
              )}
            </div>
          </div>

          {/* 群成员头像快捷栏（可点 @单独对话 或打开高颜值拉人面板） */}
          <div
            style={{
              padding: '7px 14px',
              background: 'var(--bg-panel-2)',
              borderBottom: '1px solid var(--border)',
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              position: 'relative',
              zIndex: 40
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, overflowX: 'auto', flex: 1, minWidth: 0 }}>
              <button
                className={`btn btn-sm ${mentionId === null ? 'btn-primary' : ''}`}
                style={{ padding: '3px 8px', fontSize: 11, flexShrink: 0 }}
                onClick={() => setMentionId(null)}
              >
                @全体成员 ({activeGroup.memberIds.length})
              </button>

              {activeGroup.memberIds.map((id, idx) => {
                const acc = accounts.find((a) => a.id === id);
                if (!acc) return null;
                const isOpen = openAccountIds.includes(id);
                const isMentioned = mentionId === id;
                return (
                  <div
                    key={id}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4,
                      padding: '2px 7px 2px 4px',
                      borderRadius: 999,
                      background: isMentioned ? 'var(--accent-soft)' : 'var(--bg-card)',
                      border: isMentioned ? '1px solid var(--accent)' : '1px solid var(--border)',
                      fontSize: 11,
                      flexShrink: 0
                    }}
                  >
                    <button
                      style={{ border: 'none', background: 'transparent', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 5, fontWeight: 700, color: 'var(--text-primary)' }}
                      onClick={() => setMentionId(isMentioned ? null : id)}
                      title="点击 @单独向这位模型发言"
                    >
                      <span style={{ position: 'relative', display: 'inline-flex' }}>
                        {acc.avatarUrl ? (
                          <img
                            src={acc.avatarUrl}
                            alt={acc.name}
                            style={{ width: 17, height: 17, borderRadius: '50%', objectFit: 'cover' }}
                          />
                        ) : (
                          <PlatformIcon
                            platform={acc.platform}
                            size={17}
                            iconUrl={acc.iconUrl}
                            fallbackBadge={acc.badge}
                            fallbackColor={acc.color}
                          />
                        )}
                        {isOpen && (
                          <span
                            style={{
                              position: 'absolute',
                              right: -2,
                              bottom: -2,
                              width: 6,
                              height: 6,
                              borderRadius: '50%',
                              background: 'var(--success)',
                              border: '1px solid var(--bg-card)'
                            }}
                          />
                        )}
                      </span>
                      <span>@{acc.name}</span>
                    </button>
                    <button
                      className="mini-icon-btn"
                      style={{ width: 16, height: 16 }}
                      onClick={() => onWakeSingleAccount(id)}
                      title="跳到该成员的真实浏览器窗口"
                    >
                      <Play size={9} color="var(--accent)" />
                    </button>
                  </div>
                );
              })}
            </div>

            {/* 升级版高颜值「管理/拉入模型」弹出面板（自动同步左侧全部新加的 AI，并支持一键新增豆包/Kimi/自定义 AI 直接进群） */}
            <div style={{ position: 'relative', flexShrink: 0 }}>
              <button
                className={`btn btn-sm ${memberPickerOpen ? 'btn-primary' : ''}`}
                style={{ fontSize: 11.5 }}
                onClick={() => setMemberPickerOpen((v) => !v)}
              >
                <UserPlus size={12} /> 管理/拉入模型 ({aiAccounts.length})
              </button>

              {memberPickerOpen && (
                <div
                  style={{
                    position: 'absolute',
                    right: 0,
                    top: 'calc(100% + 6px)',
                    width: 310,
                    background: 'var(--bg-card)',
                    border: '1px solid var(--border-strong)',
                    borderRadius: 13,
                    boxShadow: 'var(--shadow-lg)',
                    padding: 11,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 9,
                    zIndex: 90
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontWeight: 800, fontSize: 12.5 }}>拉入或移除本群 AI 成员</span>
                    <span style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>自动同步所有已添加 AI</span>
                  </div>

                  <div className="search-box" style={{ padding: '4px 8px' }}>
                    <Search size={12} color="var(--text-muted)" />
                    <input
                      value={memberSearch}
                      onChange={(e) => setMemberSearch(e.target.value)}
                      placeholder="搜索豆包、Kimi、Muse 或自定义 AI..."
                    />
                  </div>

                  {/* 已存在的全部 AI 与自定义账号 */}
                  <div style={{ maxHeight: 200, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 4 }}>
                    {aiAccounts
                      .filter((a) => {
                        const q = memberSearch.trim().toLowerCase();
                        if (!q) return true;
                        return a.name.toLowerCase().includes(q) || a.platform.toLowerCase().includes(q);
                      })
                      .map((a) => {
                        const inGroup = activeGroup.memberIds.includes(a.id);
                        const isOpen = openAccountIds.includes(a.id);
                        return (
                          <button
                            key={a.id}
                            onClick={() => toggleActiveGroupMember(a.id)}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              gap: 8,
                              padding: '6px 8px',
                              borderRadius: 8,
                              border: inGroup ? '1px solid var(--accent)' : '1px solid var(--border)',
                              background: inGroup ? 'var(--accent-soft)' : 'var(--bg-panel-2)',
                              cursor: 'pointer',
                              textAlign: 'left'
                            }}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', gap: 7, minWidth: 0 }}>
                              <PlatformIcon
                                platform={a.platform}
                                size={18}
                                iconUrl={a.iconUrl}
                                fallbackBadge={a.badge}
                                fallbackColor={a.color}
                              />
                              <div style={{ minWidth: 0 }}>
                                <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                  {a.name}
                                </div>
                                <div style={{ fontSize: 10, color: isOpen ? 'var(--success)' : 'var(--text-muted)' }}>
                                  {a.platform} · {isOpen ? '在线' : '休眠'}
                                </div>
                              </div>
                            </div>
                            <span
                              style={{
                                fontSize: 10.5,
                                fontWeight: 700,
                                color: inGroup ? 'var(--accent)' : 'var(--text-secondary)',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 3,
                                flexShrink: 0
                              }}
                            >
                              {inGroup ? (
                                <>
                                  <Check size={12} /> 已在群
                                </>
                              ) : (
                                '+ 拉入'
                              )}
                            </span>
                          </button>
                        );
                      })}
                  </div>

                  {/* 快捷新增尚未加入工作台的常用 AI（如豆包、Kimi、通义千问），一键新建并拉进本群 */}
                  {missingPresetAis.length > 0 && onQuickAddAiToGroup && (
                    <div style={{ borderTop: '1px solid var(--border)', paddingTop: 8 }}>
                      <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 6 }}>
                        一键新增常用 AI 并直接拉入本群：
                      </div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                        {missingPresetAis.map((p) => (
                          <button
                            key={p.name}
                            className="btn btn-sm"
                            style={{ padding: '3px 7px', fontSize: 11 }}
                            onClick={() => onQuickAddAiToGroup(p.name, activeGroup.id)}
                          >
                            <PlatformIcon platform={p.name} size={14} fallbackBadge={p.badge} fallbackColor={p.color} />
                            <span>+ {p.name}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {onOpenNewAccount && (
                    <button
                      className="btn btn-primary btn-sm"
                      style={{ width: '100%' }}
                      onClick={() => {
                        setMemberPickerOpen(false);
                        onOpenNewAccount();
                      }}
                    >
                      <Plus size={12} /> 添加任意其他 AI 网址（加完自动同步到这里）
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* 群聊消息流（纯净直回气泡：左侧头像+名称+正文，绝不塞进度废话） */}
          <div style={{ flex: 1, overflowY: 'auto', padding: '16px 20px', display: 'flex', flexDirection: 'column', gap: 14 }}>
            {activeGroup.messages.map((m: GroupChatMessage) => {
              if (m.senderType === 'system') {
                return (
                  <div
                    key={m.id}
                    style={{
                      alignSelf: 'center',
                      maxWidth: '82%',
                      padding: '6px 14px',
                      borderRadius: 999,
                      background: 'var(--bg-panel)',
                      border: '1px solid var(--border)',
                      fontSize: 11.5,
                      color: 'var(--text-secondary)',
                      textAlign: 'center'
                    }}
                  >
                    {m.text}
                  </div>
                );
              }
              const isUser = m.senderType === 'user';
              if (isUser) {
                return (
                  <div
                    key={m.id}
                    style={{
                      alignSelf: 'flex-end',
                      maxWidth: '76%',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'flex-end',
                      gap: 4
                    }}
                  >
                    <div style={{ fontSize: 11, color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 6 }}>
                      <span style={{ fontWeight: 700, color: 'var(--text-secondary)' }}>{m.senderName}</span>
                      {m.modeTag && <span className="pill-tag" style={{ fontSize: 9.5, padding: '0 5px' }}>{m.modeTag}</span>}
                      <span>{m.time}</span>
                    </div>
                    <div
                      style={{
                        padding: '10px 14px',
                        borderRadius: '14px 4px 14px 14px',
                        background: 'var(--accent)',
                        color: '#ffffff',
                        boxShadow: 'var(--shadow-sm)',
                        fontSize: 13.5,
                        lineHeight: 1.65,
                        whiteSpace: 'pre-wrap',
                        userSelect: 'text'
                      }}
                    >
                      {m.text}
                    </div>
                  </div>
                );
              }
              const senderAcc = m.accountId ? accounts.find((a) => a.id === m.accountId) : undefined;
              const isOnline = senderAcc
                ? Boolean(
                    openAccountIds.includes(senderAcc.id) ||
                      (senderAcc.connMode === 'protocol' && senderAcc.apiConfig?.apiKey)
                  )
                : false;
              return (
                <div
                  key={m.id}
                  style={{
                    alignSelf: 'flex-start',
                    maxWidth: '80%',
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: 10
                  }}
                >
                  <div style={{ position: 'relative', flexShrink: 0, marginTop: 2 }}>
                    {senderAcc?.avatarUrl ? (
                      <img
                        src={senderAcc.avatarUrl}
                        alt={m.senderName}
                        style={{
                          width: 34,
                          height: 34,
                          borderRadius: 10,
                          objectFit: 'cover',
                          border: '1px solid var(--border)'
                        }}
                      />
                    ) : (
                      <div
                        style={{
                          width: 34,
                          height: 34,
                          borderRadius: 10,
                          background: 'var(--bg-card)',
                          border: '1px solid var(--border)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center'
                        }}
                      >
                        <PlatformIcon
                          platform={senderAcc?.platform || m.platform || m.senderName}
                          size={22}
                          iconUrl={senderAcc?.iconUrl}
                          fallbackBadge={senderAcc?.badge || m.senderName.slice(0, 1)}
                          fallbackColor={senderAcc?.color || 'var(--accent)'}
                        />
                      </div>
                    )}
                    {isOnline && (
                      <span
                        style={{
                          position: 'absolute',
                          right: -2,
                          bottom: -2,
                          width: 9,
                          height: 9,
                          borderRadius: '50%',
                          background: 'var(--success)',
                          border: '1.5px solid var(--bg-canvas)'
                        }}
                      />
                    )}
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 4, minWidth: 0 }}>
                    <div style={{ fontSize: 11.5, color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <span style={{ fontWeight: 800, color: 'var(--text-primary)' }}>{m.senderName}</span>
                      {m.modeTag && <span className="pill-tag" style={{ fontSize: 9.5, padding: '0 5px' }}>{m.modeTag}</span>}
                      <span>{m.time}</span>
                    </div>
                    <div
                      style={{
                        padding: '10px 14px',
                        borderRadius: '4px 14px 14px 14px',
                        background: 'var(--bg-card)',
                        color: 'var(--text-primary)',
                        border: '1px solid var(--border)',
                        boxShadow: 'var(--shadow-sm)',
                        fontSize: 13.5,
                        lineHeight: 1.68,
                        whiteSpace: 'pre-wrap',
                        userSelect: 'text',
                        wordBreak: 'break-word'
                      }}
                    >
                      {m.text}
                    </div>
                  </div>
                </div>
              );
            })}

            {/* 轻量即时输入状态条（不写入聊天记录、回复到达自动消失） */}
            {typingAccountIds.length > 0 && (
              <div
                style={{
                  alignSelf: 'flex-start',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '5px 12px',
                  borderRadius: 999,
                  background: 'var(--bg-panel)',
                  border: '1px solid var(--border)',
                  fontSize: 11.5,
                  color: 'var(--text-secondary)'
                }}
              >
                <span
                  style={{
                    width: 7,
                    height: 7,
                    borderRadius: '50%',
                    background: 'var(--accent)',
                    display: 'inline-block'
                  }}
                />
                <span>
                  {typingAccountIds
                    .map((id) => accounts.find((a) => a.id === id)?.name)
                    .filter(Boolean)
                    .join('、')}{' '}
                  正在回复...
                </span>
              </div>
            )}

            <div ref={bottomRef} />
          </div>

          {/* 群聊输入发消息区 */}
          <div
            style={{
              padding: '10px 14px',
              background: 'var(--bg-panel)',
              borderTop: '1px solid var(--border)',
              display: 'flex',
              flexDirection: 'column',
              gap: 7
            }}
          >
            <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end' }}>
              <textarea
                className="textarea"
                rows={2}
                style={{ flex: 1, resize: 'none' }}
                value={msgInput}
                onChange={(e) => setMsgInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleSend();
                  }
                }}
                placeholder={
                  mentionId
                    ? `单独向 @${accounts.find((a) => a.id === mentionId)?.name || ''} 发送指令（Enter 发送，Shift+Enter 换行）...`
                    : `向群里全部 ${activeGroup.memberIds.length} 位模型发消息（Enter 发送，成员将直接回复到本群）...`
                }
              />
              <button className="btn btn-primary" style={{ height: 52, padding: '0 18px' }} onClick={handleSend} disabled={!msgInput.trim()}>
                <Send size={14} /> 发送
              </button>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11.5, color: 'var(--text-muted)' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
                <input type="checkbox" checked={autoSubmit} onChange={(e) => setAutoSubmit(e.target.checked)} />
                <span>自动触发各模型窗口发送并直接回传本群</span>
              </label>
              <span>支持 ⚡ 协议直连与在线网页 AI 直接同群回复</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
