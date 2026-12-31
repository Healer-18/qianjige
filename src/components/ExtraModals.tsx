import React, { useEffect, useState } from 'react';
import { Bot, CheckCircle2, Copy, Download, ExternalLink, FolderOpen, Monitor, Play, RefreshCw, Server, Sparkles, Square, Users, Wifi, X } from 'lucide-react';
import { AccountItem, DetectedApp, McpStatus } from '../types';
import { QianJiLogo } from './QianJiLogo';

/* ============ 1. AI 管家智能诊断抽屉 ============ */
export const AiButlerModal: React.FC<{
  open: boolean;
  accounts: AccountItem[];
  openAccountIds: string[];
  onClose: () => void;
  onTestAll: () => void;
  onAutoArrangeDesks: () => void;
  onOpenOffice: () => void;
  onOpenProxy: () => void;
  onWakeTopAi: () => void;
  onSleepOthers?: () => void;
}> = ({
  open,
  accounts,
  openAccountIds,
  onClose,
  onTestAll,
  onAutoArrangeDesks,
  onOpenOffice,
  onOpenProxy,
  onWakeTopAi,
  onSleepOthers
}) => {
  const [memInfo, setMemInfo] = useState<{ memoryMB: number; processCount: number } | null>(null);

  useEffect(() => {
    if (open) {
      window.aihub?.getSystemMemory().then((res) => {
        if (res?.ok) setMemInfo({ memoryMB: res.memoryMB, processCount: res.processCount });
      });
    }
  }, [open]);

  if (!open) return null;

  const slowCount = accounts.filter((a) => a.latency && a.latency > 1000).length;
  const testedCount = accounts.filter((a) => Boolean(a.ip)).length;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-box" style={{ width: 540, maxWidth: '92vw' }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <span style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
            <Bot size={17} color="var(--accent)" />
            AI 管家 · 全局巡检与一键调度
          </span>
          <button className="mini-icon-btn" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="card" style={{ background: 'var(--bg-panel-2)', display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div style={{ fontWeight: 800, fontSize: 13 }}>当前工作台健康摘要</div>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.7 }}>
              • 共托管 <strong>{accounts.length}</strong> 个独立隔离环境，当前在线运行 <strong>{openAccountIds.length}</strong> 窗。<br />
              • 已完成实测出口 IP 账号：<strong>{testedCount}/{accounts.length}</strong> 个。<br />
              • 超过 1000ms 的高延迟慢节点：<strong>{slowCount}</strong> 个。<br />
              • 当前实时内存占用：<strong>{memInfo ? `${memInfo.memoryMB} MB（${memInfo.processCount} 个隔离进程）` : '读取中...'}</strong>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            <button className="btn btn-primary" onClick={() => { onClose(); onTestAll(); }}>
              <Wifi size={13} /> 一键全员出口体检
            </button>
            <button className="btn" onClick={() => { onClose(); onWakeTopAi(); }}>
              <Play size={13} /> 一键唤醒主力 3 连屏
            </button>
            {onSleepOthers && (
              <button className="btn" onClick={() => { onClose(); onSleepOthers(); }}>
                <CheckCircle2 size={13} color="var(--success)" /> 仅留当前窗（释放内存）
              </button>
            )}
            <button className="btn" onClick={() => { onClose(); onAutoArrangeDesks(); onOpenOffice(); }}>
              <Sparkles size={13} /> 整理并进入 2D 办公室
            </button>
            <button className="btn" onClick={() => { onClose(); onOpenProxy(); }}>
              <CheckCircle2 size={13} /> 打开代理池排查节点
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

/* ============ 2. 团队技能套装弹窗 ============ */
const TEAM_PACKS = [
  {
    id: 'video-team',
    name: '爆款短视频全链路团队',
    roles: '主控定选题 + 副号1写60秒分镜 + 副号2出AI画面提示词',
    prompt: '你现在加入「短视频爆款制作团队」。请按高完播率结构输出：1.前3秒强痛点钩子 2.分镜口播脚本 3.画面生图提示词。收到回复“团队已就位”。'
  },
  {
    id: 'xhs-matrix',
    name: '小红书多号矩阵运营团队',
    roles: '爆款封面标题 + 真实口语种草正文 + 精准流量标签',
    prompt: '你现在加入「小红书矩阵团队」。所有输出必须包含：5个20字内高点击标题、短段落口语正文、首图构图建议和8个垂直标签。收到回复“团队已就位”。'
  },
  {
    id: 'global-intel',
    name: '海外热点情报与改写团队',
    roles: '抓取 X/YouTube 趋势 + 提炼深度观点 + 一鱼三吃改写',
    prompt: '你现在加入「海外科技情报团队」。收到热点素材后请依次输出：核心事实3句、商业洞察、X连载推文版与头条深度文章版。收到回复“团队已就位”。'
  }
];

export const TeamSkillsModal: React.FC<{
  open: boolean;
  accounts: AccountItem[];
  onClose: () => void;
  onDeployPack: (accountIds: string[], prompt: string, packName: string) => void;
}> = ({ open, accounts, onClose, onDeployPack }) => {
  if (!open) return null;
  const aiIds = accounts.filter((a) => a.category === 'ai').slice(0, 4).map((a) => a.id);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-box" style={{ width: 620, maxWidth: '92vw' }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <span style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
            <Users size={16} color="var(--accent)" />
            团队技能套装（一键为多个 AI 账号配置协同岗位）
          </span>
          <button className="mini-icon-btn" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {TEAM_PACKS.map((pack) => (
            <div key={pack.id} className="card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
              <div>
                <div style={{ fontWeight: 800, fontSize: 13.5 }}>{pack.name}</div>
                <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginTop: 3 }}>{pack.roles}</div>
              </div>
              <button
                className="btn btn-primary btn-sm"
                onClick={() => {
                  onDeployPack(aiIds, pack.prompt, pack.name);
                  onClose();
                }}
              >
                一键装配 ({aiIds.length}号)
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

/* ============ 3. 桌面 AI 与内置本地 MCP 服务弹窗 ============ */
export const DesktopAiModal: React.FC<{
  open: boolean;
  detectedApps: DetectedApp[];
  userDataDir: string;
  onClose: () => void;
  onLaunchApp: (app: DetectedApp) => void;
  onNotify?: (msg: string) => void;
}> = ({ open, detectedApps, userDataDir, onClose, onLaunchApp, onNotify }) => {
  const [mcp, setMcp] = useState<McpStatus | null>(null);
  const [mcpBusy, setMcpBusy] = useState(false);
  const [freshToken, setFreshToken] = useState<{ scope: string; token: string } | null>(null);

  useEffect(() => {
    if (open) {
      setFreshToken(null);
      window.aihub?.mcpStatus().then((st) => setMcp(st));
    }
  }, [open]);

  if (!open) return null;

  const toggleMcp = async () => {
    if (!window.aihub) return;
    setMcpBusy(true);
    try {
      if (mcp?.running) {
        const res = await window.aihub.mcpStop();
        setMcp(res.status);
        onNotify?.('已关闭本地 MCP 控制服务');
      } else {
        const res = await window.aihub.mcpStart({ port: 17890 });
        setMcp(res.status);
        if (res.ok) onNotify?.(`本地 MCP 服务已启动：${res.status.endpoint}`);
        else onNotify?.(res.error || '启动本地 MCP 服务失败');
      }
    } finally {
      setMcpBusy(false);
    }
  };

  const handleRotate = async (scope: 'read' | 'admin') => {
    if (!window.aihub?.mcpRotateToken) return;
    setMcpBusy(true);
    try {
      const res = await window.aihub.mcpRotateToken({ scope });
      if (res?.ok) {
        setMcp(res.status);
        setFreshToken({ scope, token: res.token });
        window.aihub?.copyText(res.token);
        onNotify?.(`已轮换 ${scope === 'admin' ? '控制' : '只读'} 令牌并复制到剪贴板，旧令牌已立即失效`);
      }
    } finally {
      setMcpBusy(false);
    }
  };

  const handleRevokeAll = async () => {
    if (!window.aihub?.mcpRevokeTokens) return;
    setMcpBusy(true);
    try {
      const res = await window.aihub.mcpRevokeTokens();
      if (res?.ok) {
        setMcp(res.status);
        setFreshToken(null);
        onNotify?.('已吊销全部 MCP 令牌，所有外部请求立即拒绝');
      }
    } finally {
      setMcpBusy(false);
    }
  };

  const toggleAutoSubmitPolicy = async () => {
    if (!window.aihub?.mcpSetPolicy || !mcp) return;
    const res = await window.aihub.mcpSetPolicy({ allowAutoSubmit: !mcp.allowAutoSubmit });
    if (res?.ok) {
      setMcp(res.status);
      onNotify?.(res.status.allowAutoSubmit ? '已允许 MCP 自动触发发送（请确认仅授信本机客户端）' : '已恢复默认安全策略：MCP 注入后仅填充不自动发送');
    }
  };

  const copyMcpConfig = () => {
    if (!mcp) return;
    const tokenPlaceholder = freshToken?.token || '<请先点击轮换令牌获取一次性原文>';
    const cfg = JSON.stringify(
      {
        mcpServers: {
          'qianjige-studio': {
            url: mcp.endpoint,
            headers: {
              Authorization: `Bearer ${tokenPlaceholder}`
            }
          }
        }
      },
      null,
      2
    );
    window.aihub?.copyText(cfg);
    onNotify?.(freshToken ? '已复制带新令牌的 MCP 配置 JSON（仅本次可见）' : '已复制配置模板，请先点「轮换令牌」填入一次性令牌');
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-box" style={{ width: 580, maxWidth: '92vw' }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <span style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
            <Monitor size={16} color="var(--accent)" />
            桌面 AI 唤起 & 内置本地 MCP 控制服务
          </span>
          <button className="mini-icon-btn" onClick={onClose}>
            <X size={16} />
          </button>
        </div>
        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {/* 本地 MCP 服务控制区 */}
          <div className="card" style={{ background: 'var(--bg-panel-2)', display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 7, fontWeight: 800, fontSize: 13 }}>
                <Server size={15} color="var(--accent)" />
                <span>内置本地 MCP 服务（支持外部 AI 远程调用多号）</span>
              </div>
              <button
                className={`btn btn-sm ${mcp?.running ? 'btn-danger' : 'btn-primary'}`}
                disabled={mcpBusy}
                onClick={toggleMcp}
              >
                {mcp?.running ? <><Square size={11} /> 停止服务</> : <><Play size={11} /> 启动 MCP 服务</>}
              </button>
            </div>
            <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', lineHeight: 1.55 }}>
              仅监听本机 <code>127.0.0.1:17890</code>，令牌已加密存储且状态接口永不返回原文。分为<strong>只读令牌</strong>（<code>qj_ro_</code>：查账号/群聊/代理/诊断）与<strong>控制令牌</strong>（<code>qj_rw_</code>：唤醒/切代理/注入提示词）。
            </div>
            {mcp && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                  <span className={`latency-tag ${mcp.running ? 'fast' : 'mid'}`}>
                    {mcp.running ? `运行中 · ${mcp.endpoint} · v${mcp.version || ''}` : `未启动 · v${mcp.version || ''}`}
                  </span>
                  <span className="pill-tag" style={{ fontSize: 10.5 }}>
                    只读：{mcp.readTokenConfigured ? mcp.readTokenMasked || '已配置' : '未配置/已吊销'}
                  </span>
                  <span className="pill-tag" style={{ fontSize: 10.5 }}>
                    控制：{mcp.adminTokenConfigured ? mcp.adminTokenMasked || '已配置' : '未配置/已吊销'}
                  </span>
                  <span className="pill-tag" style={{ fontSize: 10.5 }}>
                    审计记录：{mcp.recentAuditCount || 0} 条
                  </span>
                </div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                  <button className="btn btn-sm" disabled={mcpBusy} onClick={() => handleRotate('read')}>
                    <RefreshCw size={11} /> 轮换只读令牌
                  </button>
                  <button className="btn btn-sm" disabled={mcpBusy} onClick={() => handleRotate('admin')}>
                    <RefreshCw size={11} /> 轮换控制令牌
                  </button>
                  <button className="btn btn-sm btn-danger" disabled={mcpBusy} onClick={handleRevokeAll}>
                    吊销全部令牌
                  </button>
                  <button className="btn btn-sm" onClick={copyMcpConfig}>
                    <Copy size={11} /> 复制配置模板
                  </button>
                </div>
                <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11.5, color: 'var(--text-secondary)', cursor: 'pointer' }}>
                  <input type="checkbox" checked={Boolean(mcp.allowAutoSubmit)} onChange={toggleAutoSubmitPolicy} />
                  允许 MCP 调用 <code>send_prompt</code> 时自动回车发送（默认关闭，仅填充）
                </label>
                {freshToken && (
                  <div
                    style={{
                      fontSize: 11,
                      padding: '6px 9px',
                      borderRadius: 8,
                      background: 'var(--success-soft)',
                      color: 'var(--success)',
                      wordBreak: 'break-all',
                      userSelect: 'text'
                    }}
                  >
                    一次性新令牌（{freshToken.scope === 'admin' ? '控制' : '只读'}，关闭窗口后不再显示原文）：<code>{freshToken.token}</code>
                  </div>
                )}
              </div>
            )}
          </div>

          <div style={{ fontWeight: 700, fontSize: 12.5, marginTop: 2 }}>本机客户端一键唤起</div>
          {detectedApps.map((app) => (
            <div
              key={app.id}
              className="card"
              style={{ padding: '9px 12px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span
                  style={{
                    width: 30,
                    height: 30,
                    borderRadius: 8,
                    background: `${app.color}22`,
                    color: app.color,
                    fontWeight: 800,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center'
                  }}
                >
                  {app.short}
                </span>
                <div>
                  <div style={{ fontWeight: 700, fontSize: 13 }}>{app.name}</div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                    {app.installed ? app.execPath : '本机默认路径未检测到安装'}
                  </div>
                </div>
              </div>
              <button
                className={`btn btn-sm ${app.installed ? 'btn-primary' : ''}`}
                disabled={!app.installed}
                onClick={() => {
                  onLaunchApp(app);
                  onClose();
                }}
              >
                {app.installed ? '立即唤起' : '未安装'}
              </button>
            </div>
          ))}
          <button className="btn btn-sm" onClick={() => window.aihub?.openPath(userDataDir)} style={{ marginTop: 2 }}>
            <FolderOpen size={13} /> 打开本机千机阁数据目录
          </button>
        </div>
      </div>
    </div>
  );
};

/* ============ 4. 效率工具箱弹窗（永不被遮挡，内置实用小工具） ============ */
const PROMPT_TEMPLATES = [
  {
    title: '爆款标题生成器',
    content: '请围绕主题【填写主题】，生成 10 个高点击率中文标题（融合数字、反差、悬念和痛点，每条不超过 20 字）。'
  },
  {
    title: '长文转 60 秒短视频口播',
    content: '请把下面内容改写成 60 秒高完播率短视频口播稿，包含：前3秒强钩子、核心干货3点、结尾互动引导。'
  },
  {
    title: '多号防撞车拆单模板',
    content: '请帮我把目标【填写目标】拆成 6 条切入角度完全不同的子任务，每行只输出 1 条纯文本指令，方便我直接分发给 6 个副号。'
  },
  {
    title: '代码/产品需求精炼',
    content: '请用通俗直白的中文拆解这个需求：核心目标、实现步骤、潜在风险和最小可行版本建议。'
  }
];

export const ToolboxModal: React.FC<{
  open: boolean;
  userDataDir: string;
  onClose: () => void;
  onOpenGroupChat: () => void;
  onOpenOffice: () => void;
  onTestAll: () => void;
  onExportBackup: () => void;
  onImportBackup: () => void;
  onCreateDesktopShortcut?: () => void;
  onSleepOthers?: () => void;
  onCheckUpdate?: () => void;
  onNotify: (msg: string) => void;
}> = ({
  open,
  userDataDir,
  onClose,
  onOpenGroupChat,
  onOpenOffice,
  onTestAll,
  onExportBackup,
  onImportBackup,
  onCreateDesktopShortcut,
  onSleepOthers,
  onCheckUpdate,
  onNotify
}) => {
  const [jsonInput, setJsonInput] = useState('');
  const [jsonMsg, setJsonMsg] = useState('');

  if (!open) return null;

  const formatJson = () => {
    try {
      const parsed = JSON.parse(jsonInput);
      setJsonInput(JSON.stringify(parsed, null, 2));
      setJsonMsg('JSON 格式校验通过，已自动美化');
    } catch (e: any) {
      setJsonMsg(`JSON 格式错误：${e?.message || '请检查语法'}`);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-box" style={{ width: 760, maxWidth: '94vw' }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <span style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
            <Sparkles size={16} color="var(--accent)" />
            千机阁 · 效率工具箱
          </span>
          <button className="mini-icon-btn" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {/* 快捷系统动作 */}
          <div>
            <div style={{ fontWeight: 800, fontSize: 12.5, marginBottom: 8 }}>快捷系统操作</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8 }}>
              <button className="btn" onClick={() => { onClose(); onOpenGroupChat(); }}>
                <Users size={13} color="var(--accent)" /> 多号群聊同步发
              </button>
              <button className="btn" onClick={() => { onClose(); onOpenOffice(); }}>
                <Monitor size={13} color="#4f46e5" /> 打开 2D 办公室
              </button>
              <button className="btn" onClick={() => { onClose(); onTestAll(); }}>
                <Wifi size={13} color="var(--success)" /> 全员环境 IP 体检
              </button>
              <button className="btn" onClick={() => { onClose(); onExportBackup(); }}>
                导出完整数据备份
              </button>
              <button className="btn" onClick={() => { onClose(); onImportBackup(); }}>
                从备份文件恢复
              </button>
              <button className="btn" onClick={() => window.aihub?.openPath(userDataDir)}>
                <FolderOpen size={13} /> 打开本地数据目录
              </button>
              {onCreateDesktopShortcut && (
                <button className="btn btn-primary" onClick={() => { onCreateDesktopShortcut(); }}>
                  <Monitor size={13} /> 创建桌面快捷图标
                </button>
              )}
              {onSleepOthers && (
                <button className="btn" onClick={() => { onClose(); onSleepOthers(); }}>
                  <CheckCircle2 size={13} color="var(--success)" /> 一键省内存（休眠闲窗）
                </button>
              )}
              {onCheckUpdate && (
                <button className="btn" onClick={() => { onClose(); onCheckUpdate(); }}>
                  <RefreshCw size={13} color="var(--accent)" /> 检查软件更新
                </button>
              )}
              <button
                className="btn"
                onClick={async () => {
                  const res = await window.aihub?.getDiagnostics?.();
                  if (res?.ok && res.text) {
                    await window.aihub?.copyText(res.text);
                    onNotify('已复制脱敏诊断报告（不含令牌/密钥/Cookie）');
                  }
                }}
              >
                <Copy size={13} color="var(--accent)" /> 复制脱敏诊断
              </button>
              <button
                className="btn"
                onClick={async () => {
                  const res = await window.aihub?.exportDiagnostics?.();
                  if (res?.ok && res.filePath) onNotify(`已导出脱敏诊断日志：${res.filePath}`);
                }}
              >
                <Download size={13} color="var(--accent)" /> 导出诊断日志
              </button>
            </div>
          </div>

          {/* 高频提示词模板一键复制 */}
          <div>
            <div style={{ fontWeight: 800, fontSize: 12.5, marginBottom: 8 }}>高频提示词模板（点一下立即复制）</div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              {PROMPT_TEMPLATES.map((tpl) => (
                <div
                  key={tpl.title}
                  className="card"
                  style={{ padding: 10, display: 'flex', flexDirection: 'column', gap: 5, cursor: 'pointer' }}
                  onClick={() => {
                    window.aihub?.copyText(tpl.content);
                    onNotify(`已复制模板「${tpl.title}」到剪贴板`);
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontWeight: 700, fontSize: 12 }}>
                    <span>{tpl.title}</span>
                    <Copy size={12} color="var(--accent)" />
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--text-secondary)', lineHeight: 1.5 }}>{tpl.content}</div>
                </div>
              ))}
            </div>
          </div>

          {/* JSON 美化与校验小工具 */}
          <div className="card" style={{ padding: 11, display: 'flex', flexDirection: 'column', gap: 7 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontWeight: 800, fontSize: 12.5 }}>JSON 校验与美化工具（处理 Cookie / 配置文件常用）</span>
              <div style={{ display: 'flex', gap: 6 }}>
                <button className="btn btn-primary btn-sm" onClick={formatJson} disabled={!jsonInput.trim()}>
                  校验并美化
                </button>
                <button
                  className="btn btn-sm"
                  disabled={!jsonInput.trim()}
                  onClick={() => {
                    window.aihub?.copyText(jsonInput);
                    onNotify('已复制 JSON 内容');
                  }}
                >
                  <Copy size={11} /> 复制
                </button>
              </div>
            </div>
            <textarea
              className="textarea"
              rows={4}
              style={{ fontFamily: 'monospace', fontSize: 11.5 }}
              value={jsonInput}
              onChange={(e) => setJsonInput(e.target.value)}
              placeholder='粘贴任意 JSON 或 Cookie 数据，例如 [{"name":"token","value":"..."}]'
            />
            {jsonMsg && <div style={{ fontSize: 11.5, color: jsonMsg.includes('错误') ? 'var(--danger)' : 'var(--success)' }}>{jsonMsg}</div>}
          </div>
        </div>
      </div>
    </div>
  );
};

/* ============ 5. 自动检测与推送软件更新弹窗 ============ */
export interface UpdateModalData {
  currentVersion: string;
  latestVersion: string;
  hasUpdate: boolean;
  title?: string;
  notes?: string;
  publishedAt?: string;
  releaseUrl: string;
  downloadUrl: string;
  platform?: string;
  arch?: string;
  offlineOrPrivate?: boolean;
}

export const UpdateModal: React.FC<{
  data: UpdateModalData | null;
  checking?: boolean;
  onClose: () => void;
  onIgnoreVersion: (ver: string) => void;
  onRecheck: () => void;
}> = ({ data, checking, onClose, onIgnoreVersion, onRecheck }) => {
  const [downloading, setDownloading] = useState(false);
  const [progress, setProgress] = useState<{
    stage: 'connecting' | 'downloading' | 'installing' | 'cancelled';
    percent: number;
    downloadedMB: number;
    totalMB: number;
  } | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!data || !window.aihub?.onUpdateProgress) return;
    const unsub = window.aihub.onUpdateProgress((p) => {
      setProgress(p);
      if (p.stage === 'cancelled') {
        setDownloading(false);
      }
    });
    return () => unsub?.();
  }, [data]);

  if (!data) return null;

  const platformLabel =
    data.platform === 'darwin'
      ? data.arch === 'arm64'
        ? 'macOS (Apple Silicon M 芯片)'
        : 'macOS (Intel 芯片)'
      : 'Windows 64位';

  const handleOneClickUpdate = async () => {
    if (!window.aihub?.downloadAndInstallUpdate) {
      window.aihub?.openExternal(data.downloadUrl || data.releaseUrl);
      return;
    }
    setErrorMsg('');
    setDownloading(true);
    setProgress({ stage: 'connecting', percent: 0, downloadedMB: 0, totalMB: 0 });
    const res = await window.aihub.downloadAndInstallUpdate({
      url: data.downloadUrl || data.releaseUrl,
      version: data.latestVersion
    });
    if (!res?.ok) {
      setDownloading(false);
      if (!res?.cancelled) setErrorMsg(res?.error || '更新下载失败，请点击下方「浏览器下载」手动安装');
    } else if (res.openedBrowser) {
      setDownloading(false);
      setProgress(null);
    }
  };

  const handleCancelDownload = async () => {
    await window.aihub?.cancelUpdateDownload();
    setDownloading(false);
    setProgress(null);
  };

  return (
    <div className="modal-backdrop" onClick={() => { if (!downloading) onClose(); }}>
      <div className="modal-box" style={{ width: 550, maxWidth: '94vw' }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <QianJiLogo size={22} />
            {data.hasUpdate ? '千机阁 · 发现新版本可升级' : '千机阁 · 软件版本检测'}
          </span>
          {!downloading && (
            <button className="mini-icon-btn" onClick={onClose}>
              <X size={16} />
            </button>
          )}
        </div>

        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 13 }}>
          {/* 顶部版本对比横幅 */}
          <div
            style={{
              padding: '14px 16px',
              borderRadius: 12,
              background: data.hasUpdate
                ? 'linear-gradient(135deg, #161b2a 0%, #1c2f2c 100%)'
                : 'var(--bg-panel-2)',
              border: data.hasUpdate ? '1px solid rgba(52, 211, 153, 0.42)' : '1px solid var(--border)',
              color: data.hasUpdate ? '#f8fafc' : 'var(--text-primary)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <QianJiLogo size={42} />
              <div>
                <div style={{ fontWeight: 900, fontSize: 15 }}>
                  {data.hasUpdate ? data.title || `千机阁 v${data.latestVersion}` : `当前已是最新版本 v${data.currentVersion}`}
                </div>
                <div style={{ fontSize: 11.5, opacity: 0.8, marginTop: 3 }}>
                  {data.hasUpdate
                    ? `当前版本 v${data.currentVersion} → 最新版本 v${data.latestVersion}${data.publishedAt ? ` · 发布于 ${data.publishedAt}` : ''}`
                    : `当前系统：${platformLabel}${data.offlineOrPrivate ? ' · 已配置自动更新检测通道' : ''}`}
                </div>
              </div>
            </div>
            <span
              style={{
                padding: '3px 9px',
                borderRadius: 999,
                fontSize: 11,
                fontWeight: 800,
                background: data.hasUpdate ? 'rgba(52, 211, 153, 0.2)' : 'var(--success-soft)',
                color: data.hasUpdate ? '#6ee7b7' : 'var(--success)',
                flexShrink: 0
              }}
            >
              {data.hasUpdate ? '可升级' : '最新版'}
            </span>
          </div>

          {data.hasUpdate ? (
            <>
              <div
                style={{
                  padding: '12px 14px',
                  borderRadius: 11,
                  background: 'var(--bg-panel-2)',
                  border: '1px solid var(--border)',
                  maxHeight: 200,
                  overflowY: 'auto',
                  fontSize: 12.5,
                  lineHeight: 1.7,
                  whiteSpace: 'pre-wrap',
                  color: 'var(--text-secondary)',
                  userSelect: 'text'
                }}
              >
                {data.notes || '本次更新带来多项功能升级与稳定性优化，建议立即升级体验。'}
              </div>

              {/* 实时下载与自动安装进度条 */}
              {downloading && progress && (
                <div
                  style={{
                    padding: '11px 13px',
                    borderRadius: 10,
                    background: 'var(--bg-card)',
                    border: '1px solid var(--border-strong)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 7
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12, fontWeight: 700 }}>
                    <span style={{ color: 'var(--accent)' }}>
                      {progress.stage === 'connecting'
                        ? '正在连接高速下载节点...'
                        : progress.stage === 'installing'
                          ? '下载完成！正在自动拉起安装程序完成升级...'
                          : `正在下载新版安装包 (${progress.percent}%)`}
                    </span>
                    <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                      {progress.totalMB > 0
                        ? `${progress.downloadedMB} MB / ${progress.totalMB} MB`
                        : progress.downloadedMB > 0
                          ? `已下载 ${progress.downloadedMB} MB`
                          : ''}
                    </span>
                  </div>
                  <div style={{ height: 8, borderRadius: 999, background: 'var(--bg-panel-2)', overflow: 'hidden' }}>
                    <div
                      style={{
                        height: '100%',
                        width: `${Math.max(6, progress.percent)}%`,
                        borderRadius: 999,
                        background:
                          progress.stage === 'installing'
                            ? 'linear-gradient(90deg, #10b981, #34d399)'
                            : 'linear-gradient(90deg, var(--accent), #38bdf8)',
                        transition: 'width 0.18s ease'
                      }}
                    />
                  </div>
                </div>
              )}

              {errorMsg && (
                <div style={{ fontSize: 12, color: 'var(--danger)', fontWeight: 600 }}>
                  {errorMsg}
                </div>
              )}

              <div style={{ fontSize: 11.5, color: 'var(--text-muted)', lineHeight: 1.55 }}>
                已为你自动匹配 <strong>{platformLabel}</strong> 更新包。覆盖安装会保留现有本地数据目录中的账号配置、登录状态与设置；当前社区安装包暂未接入商业代码签名，若系统弹出安全提示，请核对下载来源为 <code>Healer-18/qianjige-release</code> 官方发布页。
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginTop: 2 }}>
                {downloading ? (
                  <button className="btn btn-sm" onClick={handleCancelDownload}>
                    取消下载
                  </button>
                ) : (
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button className="btn btn-sm" onClick={onClose}>
                      稍后提醒
                    </button>
                    <button
                      className="btn btn-sm"
                      onClick={() => {
                        onIgnoreVersion(data.latestVersion);
                        onClose();
                      }}
                    >
                      跳过此版本
                    </button>
                  </div>
                )}
                <div style={{ display: 'flex', gap: 8 }}>
                  <button
                    className="btn"
                    onClick={() => window.aihub?.openExternal(data.releaseUrl)}
                  >
                    <ExternalLink size={13} /> 浏览器下载
                  </button>
                  <button
                    className="btn btn-primary"
                    disabled={downloading}
                    onClick={handleOneClickUpdate}
                  >
                    <Download size={14} /> {downloading ? `更新中 ${progress?.percent || 0}%` : `一键自动更新 v${data.latestVersion}`}
                  </button>
                </div>
              </div>
            </>
          ) : (
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <button className="btn btn-sm" onClick={() => window.aihub?.openExternal(data.releaseUrl)}>
                <ExternalLink size={12} /> 打开千机阁发布页
              </button>
              <div style={{ display: 'flex', gap: 8 }}>
                <button className="btn" disabled={checking} onClick={onRecheck}>
                  <RefreshCw size={13} /> {checking ? '正在检查...' : '重新检测'}
                </button>
                <button className="btn btn-primary" onClick={onClose}>
                  知道了
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
