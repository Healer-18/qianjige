import React, { useState } from 'react';
import {
  Bell,
  Bot,
  Cookie,
  Languages,
  Minimize2,
  Minus,
  Monitor,
  Moon,
  Palette,
  Sparkles,
  Square,
  Sun,
  Users,
  Wrench,
  X
} from 'lucide-react';
import { NavTab, ResolvedColorMode, ThemeId } from '../types';
import { THEME_OPTIONS } from '../data/presets';
import { QianJiLogo } from './QianJiLogo';

interface Props {
  activeTab: NavTab;
  onChangeTab: (tab: NavTab) => void;
  theme: ThemeId;
  resolvedMode: ResolvedColorMode;
  onChangeTheme: (theme: ThemeId) => void;
  onOpenTeamSkills: () => void;
  onOpenSkills: () => void;
  onOpenToolbox: () => void;
  onOpenAiButler: () => void;
  onOpenTranslate: () => void;
  onOpenCookie: () => void;
  onOpenDesktopAi: () => void;
  onMenuOpenChange?: (open: boolean) => void;
  isMaximized: boolean;
  skillCount: number;
  availableUpdateVersion?: string;
  onOpenUpdateModal?: () => void;
}

// 1:1 复刻原帖顶部红框 9 大核心模块
const NAV_ITEMS: { id: NavTab; label: string }[] = [
  { id: 'workspace', label: '工作台' },
  { id: 'overview', label: '运行总览' },
  { id: 'groupchat', label: '群聊' },
  { id: 'collaboration', label: '协作' },
  { id: 'batch', label: '批次任务' },
  { id: 'analytics', label: '数据' },
  { id: 'approval', label: '审批' },
  { id: 'proxy', label: '代理池' },
  { id: 'notebook', label: '笔记本' },
  { id: 'canvas', label: '创作工作台' }
];

export const TopNavBar: React.FC<Props> = ({
  activeTab,
  onChangeTab,
  theme,
  resolvedMode,
  onChangeTheme,
  onOpenTeamSkills,
  onOpenSkills,
  onOpenToolbox,
  onOpenAiButler,
  onOpenTranslate,
  onOpenCookie,
  onOpenDesktopAi,
  onMenuOpenChange,
  isMaximized,
  skillCount,
  availableUpdateVersion,
  onOpenUpdateModal
}) => {
  const [themeOpen, setThemeOpen] = useState(false);
  const updateThemeOpen = (next: boolean) => {
    setThemeOpen(next);
    onMenuOpenChange?.(next);
  };
  const closeMenus = () => updateThemeOpen(false);

  return (
    <header className="top-nav">
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
        <div className="brand-chip" title="千机阁 · 多 AI 独立隔离协作工作室">
          <QianJiLogo size={24} />
          <span style={{ letterSpacing: '0.06em', fontSize: 14, fontWeight: 900 }}>千机阁</span>
        </div>

        <nav className="nav-tabs no-drag">
          {NAV_ITEMS.map((item) => (
            <button
              key={item.id}
              className={`nav-tab ${activeTab === item.id ? 'active' : ''}`}
              style={{ padding: '5px 8px', fontSize: 12 }}
              onClick={() => {
                closeMenus();
                onChangeTab(item.id);
              }}
            >
              {item.label}
            </button>
          ))}
        </nav>
      </div>

      {/* 原帖红框右侧 7 大功能胶囊 + 自动更新提醒 + 主题自适应 + 窗口控制 */}
      <div className="top-actions no-drag">
        {availableUpdateVersion && onOpenUpdateModal && (
          <button
            className="icon-pill"
            style={{
              background: 'linear-gradient(135deg, #059669, #10b981)',
              color: '#fff',
              border: 'none',
              fontWeight: 800,
              boxShadow: '0 2px 8px rgba(16,185,129,0.35)'
            }}
            onClick={() => { closeMenus(); onOpenUpdateModal(); }}
            title={`检测到新版本 v${availableUpdateVersion}，点击查看更新内容并一键升级`}
          >
            <Bell size={12} />
            <span>v{availableUpdateVersion}</span>
          </button>
        )}
        <button
          className="icon-pill"
          style={{ color: '#c2410c', borderColor: 'rgba(234,88,12,0.28)', background: 'rgba(234,88,12,0.08)' }}
          onClick={() => { closeMenus(); onOpenTeamSkills(); }}
          title="团队协同技能套装"
        >
          <Users size={12} />
          <span>团队技能</span>
        </button>

        <button
          className="icon-pill"
          style={{ color: '#15803d', borderColor: 'rgba(22,163,74,0.28)', background: 'rgba(22,163,74,0.08)' }}
          onClick={() => { closeMenus(); onOpenSkills(); }}
          title={`本地技能库（已扫描 ${skillCount} 个 SKILL.md）`}
        >
          <Sparkles size={12} />
          <span>技能</span>
        </button>

        <button
          className="icon-pill"
          onClick={() => { closeMenus(); onOpenToolbox(); }}
          title="打开效率工具箱（提示词模板、JSON 美化、体检与备份恢复）"
        >
          <Wrench size={12} color="#b45309" />
          <span>工具箱</span>
        </button>

        <button
          className="icon-pill"
          style={{ background: 'linear-gradient(135deg, #2563eb, #4f46e5)', color: '#fff', border: 'none' }}
          onClick={() => { closeMenus(); onOpenAiButler(); }}
          title="AI 管家全局巡检与一键调度"
        >
          <Bot size={12} />
          <span>AI管家</span>
        </button>

        <button className="icon-pill" onClick={() => { closeMenus(); onOpenTranslate(); }} title="快捷双语翻译">
          <Languages size={12} color="#2563eb" />
          <span>翻译</span>
        </button>

        <button className="icon-pill" onClick={() => { closeMenus(); onOpenCookie(); }} title="独立隔离环境 Cookie 管理">
          <Cookie size={12} color="#b45309" />
          <span>Cookie</span>
        </button>

        <button className="icon-pill" onClick={() => { closeMenus(); onOpenDesktopAi(); }} title="一键唤起本机 Antigravity / Cursor 等桌面端">
          <Monitor size={12} />
          <span>桌面AI</span>
        </button>

        {/* 系统深浅色切换图标 */}
        <div style={{ position: 'relative' }}>
          <button
            className={`icon-pill ${themeOpen ? 'active' : ''}`}
            style={{ padding: '4px 7px' }}
            onClick={() => updateThemeOpen(!themeOpen)}
            title="主题切换（默认跟随 Windows 系统深浅色）"
          >
            {theme === 'system' ? (
              <Palette size={13} />
            ) : resolvedMode === 'dark' ? (
              <Moon size={13} />
            ) : (
              <Sun size={13} />
            )}
          </button>

          {themeOpen && (
            <div
              style={{
                position: 'absolute',
                right: 0,
                top: 32,
                width: 266,
                maxHeight: '74vh',
                overflowY: 'auto',
                background: 'var(--bg-elevated)',
                backdropFilter: 'blur(26px) saturate(185%)',
                border: '1px solid var(--border)',
                borderRadius: 14,
                padding: 8,
                boxShadow: 'var(--shadow-lg)',
                zIndex: 140
              }}
            >
              <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted)', padding: '2px 6px 5px' }}>
                ✨ 液态玻璃系列（浅色 / 纯黑 / 自动流转）
              </div>
              {THEME_OPTIONS.filter((t) => t.group === 'liquid').map((t) => (
                <button
                  key={t.id}
                  onClick={() => { onChangeTheme(t.id); closeMenus(); }}
                  style={{
                    width: '100%',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    padding: '7px 8px',
                    borderRadius: 9,
                    border: theme === t.id ? '1px solid var(--accent)' : '1px solid transparent',
                    background: theme === t.id ? 'var(--accent-soft)' : 'transparent',
                    color: 'var(--text-primary)',
                    cursor: 'pointer',
                    textAlign: 'left',
                    marginBottom: 3
                  }}
                >
                  <span
                    style={{
                      width: 20,
                      height: 20,
                      borderRadius: 6,
                      background: t.swatch,
                      border: '1px solid var(--border)',
                      flexShrink: 0
                    }}
                  />
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 12, fontWeight: 700 }}>{t.name}</div>
                    <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>{t.desc}</div>
                  </div>
                </button>
              ))}

              <div style={{ height: 1, background: 'var(--border)', margin: '6px 4px' }} />

              <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted)', padding: '2px 6px 5px' }}>
                经典与高定外观（保留原版不变）
              </div>
              {THEME_OPTIONS.filter((t) => t.group !== 'liquid').map((t) => (
                <button
                  key={t.id}
                  onClick={() => { onChangeTheme(t.id); closeMenus(); }}
                  style={{
                    width: '100%',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    padding: '7px 8px',
                    borderRadius: 9,
                    border: theme === t.id ? '1px solid var(--accent)' : '1px solid transparent',
                    background: theme === t.id ? 'var(--accent-soft)' : 'transparent',
                    color: 'var(--text-primary)',
                    cursor: 'pointer',
                    textAlign: 'left',
                    marginBottom: 3
                  }}
                >
                  <span
                    style={{
                      width: 20,
                      height: 20,
                      borderRadius: 6,
                      background: t.swatch,
                      border: '1px solid var(--border)',
                      flexShrink: 0
                    }}
                  />
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 12, fontWeight: 700 }}>{t.name}</div>
                    <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>{t.desc}</div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="win-controls">
          <button className="win-btn" onClick={() => window.aihub?.windowControl('minimize')} title="最小化">
            <Minus size={14} />
          </button>
          <button className="win-btn" onClick={() => window.aihub?.windowControl('maximize')} title={isMaximized ? '还原' : '最大化'}>
            {isMaximized ? <Minimize2 size={13} /> : <Square size={12} />}
          </button>
          <button className="win-btn close" onClick={() => window.aihub?.windowControl('close')} title="关闭">
            <X size={14} />
          </button>
        </div>
      </div>
    </header>
  );
};
