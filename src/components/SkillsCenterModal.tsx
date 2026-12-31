import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  FolderOpen,
  FolderPlus,
  Plus,
  RefreshCw,
  Search,
  Send,
  Sparkles,
  X
} from 'lucide-react';
import { AccountItem, SkillItem, SkillPreviewInfo } from '../types';
import { PlatformIcon } from './PlatformIcon';

interface Props {
  open: boolean;
  skills: SkillItem[];
  accounts: AccountItem[];
  userSkillsDir: string;
  onClose: () => void;
  onRescan: () => void;
  onAddLocalDir: () => void;
  onCreateSkill: (payload: { name: string; description: string; body: string }) => Promise<void>;
  onFetchGithub: (url: string) => Promise<void>;
  onBatchInstallToAccounts: (params: {
    skills: SkillItem[];
    accountIds: string[];
    autoSubmit: boolean;
  }) => void;
  onCopySkillBundle: (skills: SkillItem[]) => void;
}

export const SkillsCenterModal: React.FC<Props> = ({
  open,
  skills,
  accounts,
  userSkillsDir,
  onClose,
  onRescan,
  onAddLocalDir,
  onCreateSkill,
  onFetchGithub,
  onBatchInstallToAccounts,
  onCopySkillBundle
}) => {
  const [tab, setTab] = useState<'install' | 'create'>('install');
  const [keyword, setKeyword] = useState('');
  const [selectedSkillIds, setSelectedSkillIds] = useState<string[]>([]);
  const [selectedAccountIds, setSelectedAccountIds] = useState<string[]>(() =>
    accounts.filter((a) => a.category === 'ai').map((a) => a.id)
  );

  useEffect(() => {
    const valid = new Set(accounts.map((a) => a.id));
    setSelectedAccountIds((prev) => prev.filter((id) => valid.has(id)));
  }, [accounts]);
  const [previewSkill, setPreviewSkill] = useState<SkillItem | null>(null);
  const [githubUrls, setGithubUrls] = useState('');
  const [fetchingGh, setFetchingGh] = useState(false);
  const [ghPreview, setGhPreview] = useState<SkillPreviewInfo | null>(null);

  // 新建技能表单
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newBody, setNewBody] = useState('# 技能执行规范\n\n当收到用户指令时，请严格按以下步骤执行：\n1. ...\n2. ...');

  const filteredSkills = useMemo(() => {
    const q = keyword.trim().toLowerCase();
    if (!q) return skills;
    return skills.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.description.toLowerCase().includes(q) ||
        s.sourceLabel.toLowerCase().includes(q)
    );
  }, [skills, keyword]);

  if (!open) return null;

  const toggleSkill = (id: string) => {
    setSelectedSkillIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const toggleAccount = (id: string) => {
    setSelectedAccountIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const selectedSkills = skills.filter((s) => selectedSkillIds.includes(s.id));

  const handleFetchGithubUrls = async () => {
    const firstLine = githubUrls
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean)[0];
    if (!firstLine) return;
    setFetchingGh(true);
    try {
      if (window.aihub?.previewGithubSkill) {
        const res = await window.aihub.previewGithubSkill({ url: firstLine });
        if (res?.ok) {
          setGhPreview(res);
          return;
        }
        setGhPreview(res || { ok: false, error: '拉取失败' });
        return;
      }
      await onFetchGithub(firstLine);
      setGithubUrls('');
    } finally {
      setFetchingGh(false);
    }
  };

  const handleConfirmGhImport = async () => {
    if (!ghPreview?.ok || !ghPreview.sourceUrl || !ghPreview.content) return;
    setFetchingGh(true);
    try {
      if (window.aihub?.confirmGithubSkillImport) {
        const res = await window.aihub.confirmGithubSkillImport({
          sourceUrl: ghPreview.sourceUrl,
          content: ghPreview.content
        });
        if (res?.ok) {
          onRescan();
          setGhPreview(null);
          setGithubUrls('');
        }
      } else {
        await onFetchGithub(ghPreview.sourceUrl);
        setGhPreview(null);
        setGithubUrls('');
      }
    } finally {
      setFetchingGh(false);
    }
  };

  const handleCreate = async () => {
    if (!newName.trim() || !newBody.trim()) return;
    await onCreateSkill({ name: newName.trim(), description: newDesc.trim(), body: newBody });
    setNewName('');
    setNewDesc('');
    setTab('install');
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-box" style={{ width: 960, maxWidth: '94vw' }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Sparkles size={17} color="var(--accent)" />
            <span>技能中心（多号共享本地技能仓库 · SKILL.md）</span>
            <div style={{ display: 'flex', gap: 4, marginLeft: 8 }}>
              <button
                className={`btn btn-sm ${tab === 'install' ? 'btn-primary' : ''}`}
                onClick={() => setTab('install')}
              >
                批量装技能 ({skills.length})
              </button>
              <button
                className={`btn btn-sm ${tab === 'create' ? 'btn-primary' : ''}`}
                onClick={() => setTab('create')}
              >
                <Plus size={12} /> 新建本地技能
              </button>
            </div>
          </div>
          <button className="mini-icon-btn" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        {tab === 'install' ? (
          <>
            <div className="modal-body" style={{ display: 'grid', gridTemplateColumns: '1.15fr 1fr', gap: 14 }}>
              {/* 左栏：本地技能列表 */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10, minHeight: 0 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                  <span style={{ fontWeight: 700, fontSize: 12.5 }}>本地技能库 (SKILL.md)</span>
                  <div style={{ display: 'flex', gap: 5 }}>
                    <button
                      className="btn btn-sm"
                      onClick={() => window.aihub?.openPath(userSkillsDir)}
                      title="在资源管理器中打开个人技能文件夹"
                    >
                      <FolderOpen size={12} /> 打开目录
                    </button>
                    <button className="btn btn-sm" onClick={onAddLocalDir} title="添加电脑上已有的本地技能目录">
                      <FolderPlus size={12} /> 挂载目录
                    </button>
                    <button className="btn btn-sm" onClick={onRescan} title="重新扫描所有技能文件">
                      <RefreshCw size={12} />
                    </button>
                  </div>
                </div>

                <div className="search-box">
                  <Search size={13} color="var(--text-muted)" />
                  <input
                    value={keyword}
                    onChange={(e) => setKeyword(e.target.value)}
                    placeholder="搜索技能名称、说明或来源目录..."
                  />
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 330, overflowY: 'auto' }}>
                  {filteredSkills.map((sk) => {
                    const checked = selectedSkillIds.includes(sk.id);
                    return (
                      <div
                        key={sk.id}
                        style={{
                          padding: '8px 10px',
                          borderRadius: 9,
                          background: checked ? 'var(--bg-hover)' : 'var(--bg-panel-2)',
                          border: checked ? '1px solid var(--border-strong)' : '1px solid var(--border)',
                          cursor: 'pointer'
                        }}
                        onClick={() => {
                          toggleSkill(sk.id);
                          setPreviewSkill(sk);
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                            <span
                              style={{
                                width: 16,
                                height: 16,
                                borderRadius: 4,
                                background: checked ? 'var(--accent)' : 'transparent',
                                border: '1px solid var(--border-strong)',
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                color: '#fff'
                              }}
                            >
                              {checked && <Check size={11} />}
                            </span>
                            <span style={{ fontWeight: 700, fontSize: 12.5 }}>{sk.name}</span>
                          </div>
                          <span className="pill-tag" style={{ fontSize: 10 }}>
                            {sk.sourceLabel}
                          </span>
                        </div>
                        <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginTop: 4, paddingLeft: 23 }}>
                          {sk.description}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {previewSkill && (
                  <div
                    style={{
                      background: 'var(--bg-app)',
                      border: '1px solid var(--border)',
                      borderRadius: 8,
                      padding: 9,
                      maxHeight: 110,
                      overflowY: 'auto',
                      fontSize: 11,
                      color: 'var(--text-secondary)',
                      whiteSpace: 'pre-wrap'
                    }}
                  >
                    {previewSkill.content.slice(0, 600)}
                  </div>
                )}
              </div>

              {/* 右栏：GitHub 链接导入 + 目标账号选择 */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div className="card" style={{ padding: 10, display: 'flex', flexDirection: 'column', gap: 7 }}>
                  <div style={{ fontWeight: 700, fontSize: 12.5 }}>GitHub 技能链接审查导入（先预览内容与风险，确认后才启用）</div>
                  <textarea
                    className="textarea"
                    rows={2}
                    value={githubUrls}
                    onChange={(e) => setGithubUrls(e.target.value)}
                    placeholder="https://github.com/owner/repo/blob/main/SKILL.md"
                  />
                  <button
                    className="btn btn-sm"
                    onClick={handleFetchGithubUrls}
                    disabled={fetchingGh || !githubUrls.trim()}
                    style={{ alignSelf: 'flex-end' }}
                  >
                    <Download size={12} /> {fetchingGh ? '正在拉取预览...' : '拉取并安全审查预览'}
                  </button>
                  {ghPreview && (
                    <div
                      style={{
                        borderRadius: 8,
                        padding: 8,
                        fontSize: 11.5,
                        border: `1px solid ${!ghPreview.ok || ghPreview.risk?.level === 'high' ? 'var(--danger)' : 'var(--border-strong)'}`,
                        background: 'var(--bg-app)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 5
                      }}
                    >
                      {!ghPreview.ok ? (
                        <div style={{ color: 'var(--danger)' }}>审查拦截：{ghPreview.error || '无法读取'}</div>
                      ) : (
                        <>
                          <div style={{ fontWeight: 700 }}>
                            待确认：{ghPreview.name} · 风险等级：
                            <span style={{ color: ghPreview.risk?.level === 'high' ? 'var(--danger)' : ghPreview.risk?.level === 'medium' ? 'var(--warning)' : 'var(--success)' }}>
                              {ghPreview.risk?.level === 'high' ? '高风险' : ghPreview.risk?.level === 'medium' ? '中风险' : '低风险'}
                            </span>
                          </div>
                          <div style={{ fontSize: 10.5, color: 'var(--text-muted)', wordBreak: 'break-all' }}>
                            来源：{ghPreview.sourceUrl}
                          </div>
                          {ghPreview.risk && ghPreview.risk.flags.length > 0 && (
                            <ul style={{ margin: '2px 0 0 16px', padding: 0, color: 'var(--text-secondary)', fontSize: 11 }}>
                              {ghPreview.risk.flags.map((f, i) => <li key={i}>{f}</li>)}
                            </ul>
                          )}
                          <div style={{ maxHeight: 80, overflowY: 'auto', whiteSpace: 'pre-wrap', fontSize: 10.5, color: 'var(--text-secondary)', padding: 5, background: 'var(--bg-panel-2)', borderRadius: 6 }}>
                            {(ghPreview.content || '').slice(0, 500)}
                          </div>
                          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 6 }}>
                            <button className="btn btn-sm" onClick={() => setGhPreview(null)}>取消</button>
                            <button className="btn btn-primary btn-sm" disabled={fetchingGh} onClick={handleConfirmGhImport}>
                              我已审查，确认导入启用
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  )}
                </div>

                <div className="card" style={{ padding: 10, flex: 1, display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontWeight: 700, fontSize: 12.5 }}>
                      目标 AI 账号 ({selectedAccountIds.length}/{accounts.length})
                    </span>
                    <div style={{ display: 'flex', gap: 5 }}>
                      <button
                        className="btn btn-sm"
                        onClick={() => setSelectedAccountIds(accounts.filter((a) => a.category === 'ai').map((a) => a.id))}
                      >
                        全选 AI 号
                      </button>
                      <button className="btn btn-sm" onClick={() => setSelectedAccountIds([])}>
                        清空
                      </button>
                    </div>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, maxHeight: 240, overflowY: 'auto' }}>
                    {accounts.map((acc) => {
                      const checked = selectedAccountIds.includes(acc.id);
                      return (
                        <label
                          key={acc.id}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 6,
                            padding: '6px 8px',
                            borderRadius: 8,
                            background: 'var(--bg-panel-2)',
                            border: checked ? '1px solid var(--border-strong)' : '1px solid transparent',
                            cursor: 'pointer',
                            fontSize: 12
                          }}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleAccount(acc.id)}
                          />
                          <PlatformIcon platform={acc.platform} size={18} fallbackBadge={acc.badge} fallbackColor={acc.color} />
                          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {acc.name}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>

            <div className="modal-footer" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                已扫描 {skills.length} 个本地技能 · 已勾选 {selectedSkills.length} 个技能，目标 {selectedAccountIds.length} 个账号
              </span>
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  className="btn"
                  disabled={selectedSkills.length === 0}
                  onClick={() => onCopySkillBundle(selectedSkills)}
                >
                  <Copy size={13} /> 复制技能包内容
                </button>
                <button className="btn" onClick={onClose}>
                  关闭
                </button>
                <button
                  className="btn btn-primary"
                  disabled={selectedSkills.length === 0 || selectedAccountIds.length === 0}
                  onClick={() => {
                    onBatchInstallToAccounts({
                      skills: selectedSkills,
                      accountIds: selectedAccountIds,
                      autoSubmit: false
                    });
                    onClose();
                  }}
                >
                  <Send size={13} /> 对话式批量发送安装
                </button>
              </div>
            </div>
          </>
        ) : (
          <>
            <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div>
                <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 4 }}>技能名称</div>
                <input
                  className="input"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="例如：公众号深度长文写作专家"
                />
              </div>
              <div>
                <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 4 }}>简短用途说明</div>
                <input
                  className="input"
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  placeholder="一句话描述这个技能适合什么任务"
                />
              </div>
              <div>
                <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 4 }}>技能详细提示词正文（将自动保存为 SKILL.md）</div>
                <textarea
                  className="textarea"
                  rows={11}
                  value={newBody}
                  onChange={(e) => setNewBody(e.target.value)}
                />
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn" onClick={() => setTab('install')}>
                返回列表
              </button>
              <button className="btn btn-primary" onClick={handleCreate} disabled={!newName.trim()}>
                保存到本地技能库
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
