import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Command, CornerDownLeft, Search, Sparkles } from 'lucide-react';
import { AccountItem, NavTab } from '../types';
import { PlatformIcon } from './PlatformIcon';

export interface PaletteAction {
  id: string;
  title: string;
  subtitle: string;
  group: '常用动作' | '切换页面' | '隔离账号';
  platform?: string;
  badge?: string;
  color?: string;
  run: () => void;
}

interface Props {
  open: boolean;
  accounts: AccountItem[];
  onClose: () => void;
  onSelectAccount: (id: string) => void;
  onChangeTab: (tab: NavTab) => void;
  onTestAll: () => void;
  onSleepOthers: () => void;
  onOpenSkills: () => void;
  onOpenToolbox: () => void;
  onCreateDesktopShortcut: () => void;
}

export const CommandPalette: React.FC<Props> = ({
  open,
  accounts,
  onClose,
  onSelectAccount,
  onChangeTab,
  onTestAll,
  onSleepOthers,
  onOpenSkills,
  onOpenToolbox,
  onCreateDesktopShortcut
}) => {
  const [query, setQuery] = useState('');
  const [activeIdx, setActiveIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIdx(0);
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  const allItems: PaletteAction[] = useMemo(() => {
    const actions: PaletteAction[] = [
      { id: 'act-sleep-others', title: '仅保留当前窗口（其余全部休眠省内存）', subtitle: '一键释放多开内存', group: '常用动作', run: onSleepOthers },
      { id: 'act-test-all', title: '一键全员测 IP 与延迟', subtitle: '并发体检全部隔离账号出口', group: '常用动作', run: onTestAll },
      { id: 'act-skills', title: '打开本地技能中心 (SKILL.md)', subtitle: '批量给 AI 账号装配技能', group: '常用动作', run: onOpenSkills },
      { id: 'act-toolbox', title: '打开效率工具箱', subtitle: '提示词模板 / JSON 美化 / 备份恢复', group: '常用动作', run: onOpenToolbox },
      { id: 'act-shortcut', title: '在桌面创建「千机阁」快捷方式', subtitle: '以后双击桌面图标直接打开', group: '常用动作', run: onCreateDesktopShortcut }
    ];

    const tabs: PaletteAction[] = [
      { id: 'tab-workspace', title: '切到工作台', subtitle: '多窗口隔离浏览器主界面', group: '切换页面', run: () => onChangeTab('workspace') },
      { id: 'tab-groupchat', title: '切到 AI 专属群聊中心', subtitle: '按需求智能匹配模型生成独立对话群', group: '切换页面', run: () => onChangeTab('groupchat') },
      { id: 'tab-office', title: '切到 2D 机能办公室', subtitle: '60fps 实时小人看板', group: '切换页面', run: () => onChangeTab('office') },
      { id: 'tab-proxy', title: '切到全局代理池', subtitle: 'sing-box 内核与独立端口分配', group: '切换页面', run: () => onChangeTab('proxy') },
      { id: 'tab-canvas', title: '切到创作工作台', subtitle: '6 大创作模式与多号流水线', group: '切换页面', run: () => onChangeTab('canvas') },
      { id: 'tab-collab', title: '切到多 AI 协作中心', subtitle: '并行讨论 / 评审流 / 接力', group: '切换页面', run: () => onChangeTab('collaboration') },
      { id: 'tab-batch', title: '切到批次任务队列', subtitle: '多指令按间隔顺序派发', group: '切换页面', run: () => onChangeTab('batch') },
      { id: 'tab-approval', title: '切到审批风控与质检', subtitle: '撞 IP 排查与深度指纹详情', group: '切换页面', run: () => onChangeTab('approval') },
      { id: 'tab-notebook', title: '切到笔记本与使用说明书', subtitle: '工作流备忘与数据备份', group: '切换页面', run: () => onChangeTab('notebook') }
    ];

    const accItems: PaletteAction[] = accounts.map((a) => ({
      id: `acc-${a.id}`,
      title: a.name,
      subtitle: `${a.platform} · ${a.ip || a.region || '系统代理'}`,
      group: '隔离账号',
      platform: a.platform,
      badge: a.badge,
      color: a.color,
      run: () => onSelectAccount(a.id)
    }));

    return [...accItems, ...actions, ...tabs];
  }, [accounts, onSelectAccount, onChangeTab, onTestAll, onSleepOthers, onOpenSkills, onOpenToolbox, onCreateDesktopShortcut]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return allItems.slice(0, 14);
    return allItems.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        item.subtitle.toLowerCase().includes(q) ||
        item.group.includes(q)
    );
  }, [allItems, query]);

  if (!open) return null;

  const executeItem = (item?: PaletteAction) => {
    if (!item) return;
    onClose();
    item.run();
  };

  return (
    <div className="modal-backdrop" style={{ alignItems: 'flex-start', paddingTop: '11vh' }} onClick={onClose}>
      <div
        className="modal-box"
        style={{ width: 580, maxWidth: '92vw' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          style={{
            padding: '12px 16px',
            borderBottom: '1px solid var(--border)',
            display: 'flex',
            alignItems: 'center',
            gap: 10
          }}
        >
          <Search size={16} color="var(--accent)" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIdx(0);
            }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setActiveIdx((i) => Math.min(filtered.length - 1, i + 1));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setActiveIdx((i) => Math.max(0, i - 1));
              } else if (e.key === 'Enter') {
                e.preventDefault();
                executeItem(filtered[activeIdx]);
              } else if (e.key === 'Escape') {
                onClose();
              }
            }}
            placeholder="输入账号名、平台或指令（如：小红书、Muse、代理池、省内存）..."
            style={{
              flex: 1,
              border: 'none',
              outline: 'none',
              background: 'transparent',
              fontSize: 14,
              fontWeight: 600
            }}
          />
          <span className="pill-tag" style={{ fontSize: 10.5 }}>
            <Command size={10} /> Ctrl+K
          </span>
        </div>

        <div style={{ maxHeight: 380, overflowY: 'auto', padding: 8, display: 'flex', flexDirection: 'column', gap: 3 }}>
          {filtered.map((item, idx) => {
            const active = idx === activeIdx;
            return (
              <button
                key={item.id}
                onMouseEnter={() => setActiveIdx(idx)}
                onClick={() => executeItem(item)}
                style={{
                  width: '100%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 10,
                  padding: '8px 10px',
                  borderRadius: 9,
                  border: active ? '1px solid var(--border-strong)' : '1px solid transparent',
                  background: active ? 'var(--accent-soft)' : 'transparent',
                  cursor: 'pointer',
                  textAlign: 'left'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 9, minWidth: 0 }}>
                  {item.platform ? (
                    <PlatformIcon platform={item.platform} size={22} fallbackBadge={item.badge} fallbackColor={item.color} />
                  ) : (
                    <Sparkles size={15} color="var(--accent)" />
                  )}
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--text-primary)' }}>{item.title}</div>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{item.subtitle}</div>
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                  <span className="pill-tag" style={{ fontSize: 10 }}>{item.group}</span>
                  {active && <CornerDownLeft size={13} color="var(--accent)" />}
                </div>
              </button>
            );
          })}
          {filtered.length === 0 && (
            <div style={{ padding: 24, textAlign: 'center', color: 'var(--text-muted)', fontSize: 12 }}>
              没有匹配的账号或指令
            </div>
          )}
        </div>

        <div
          style={{
            padding: '7px 14px',
            borderTop: '1px solid var(--border)',
            background: 'var(--bg-panel-2)',
            fontSize: 11,
            color: 'var(--text-muted)',
            display: 'flex',
            justifyContent: 'space-between'
          }}
        >
          <span>↑↓ 选择 · Enter 立即执行 · Esc 关闭</span>
          <span>快捷排屏：Ctrl+1~4 / Ctrl+0 自由浮窗</span>
        </div>
      </div>
    </div>
  );
};
