import React, { useState } from 'react';
import {
  BookOpen,
  Building2,
  Cpu,
  Download,
  Edit3,
  Eye,
  FolderOpen,
  Globe,
  Keyboard,
  Layers,
  MessageSquare,
  Plus,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  Wand2
} from 'lucide-react';
import { NoteItem } from '../types';
import { QianJiLogo } from './QianJiLogo';

interface Props {
  notes: NoteItem[];
  userDataDir: string;
  onChangeNotes: (notes: NoteItem[]) => void;
  onExportBackup: () => void;
  onImportBackup: () => void;
}

const MANUAL_SECTIONS = [
  {
    icon: ShieldCheck,
    color: '#e11d48',
    tag: '核心底座',
    title: '一号一隔离，几十个号零串号',
    points: [
      '每个账号独享独立的 Partition 缓存、Cookie 与浏览器环境，同一平台可同时登录 6~50 个独立账号互不干扰。',
      '支持任意自定义网站：点左侧「+」或「新增」，粘贴任意网址点「拉取图标」，自动抓回官方高清图标和网站标题。',
      '点击「克隆」即可秒建同平台独立小号，无需重复配置网址和分类。'
    ]
  },
  {
    icon: Globe,
    color: '#2563eb',
    tag: '独立分网',
    title: '单窗口快捷配网 & 内置 sing-box 多国分流',
    points: [
      '给单个窗口换网络有 3 个快捷入口：① 点左侧账号卡片上的地区文字或悬停「配网」按钮；② 点窗口顶栏左上角的「🛡️ US」盾牌；③ 点顶部状态栏「系统代理 / 独立代理」。',
      '支持 HTTP / SOCKS5 / HTTPS，直接粘贴「IP:端口:账号:密码」或本地端口，保存后自动只切换这 1 个窗口并实时测出口 IP。',
      '国内网站（小红书、B站、抖音、DeepSeek、Kimi、豆包等）默认走本地网络直连，海外站点默认跟随系统代理；在「代理池」粘贴订阅链接可一键启动内置 sing-box 内核，给全部窗口自动分出不同国家的独立端口。'
    ]
  },
  {
    icon: Cpu,
    color: '#16a34a',
    tag: '用量监控',
    title: 'Muse 官方真实额度 1 秒自动精准同步',
    points: [
      '已专门适配 Muse 官方「设置 → 通用 → 使用情况」面板，绝不误读聊天记录中的数字。',
      '在已登录的 Muse 窗口左下角点开「设置 → 通用」，软件 1~2 秒内就会自动抓取并同步真实的免费版可用百分比（如已用 3% → 显示可用 97%）、额外剩余词元（如剩余 273亿）和周限额重置日期。',
      '鼠标悬停在额度胶囊上可查看完整明细，也可点账号卡片上的铅笔图标随时手动校准备注。'
    ]
  },
  {
    icon: MessageSquare,
    color: '#7c3aed',
    tag: '智能群聊',
    title: '按需求自动匹配模型，建独立 AI 专属群',
    points: [
      '进入顶部「群聊」或从「协作」发起任务，只需输入你的需求（如“小红书爆款脚本”“编程排错”“海外研报”），系统自动匹配最擅长的模型组合生成独立对话群。',
      '双击群名或点铅笔图标可随时修改群名称；群内支持 @全体成员 或 @单个模型发言，支持并行讨论、评审流、接力流水线、主控按行拆单 4 种模式。',
      '点击「一键汇总群成员回复」即可把各窗口的最新回答自动拉回群里同屏对比，还支持「弹出副屏」拖到第二块显示器常驻。'
    ]
  },
  {
    icon: Layers,
    color: '#ea580c',
    tag: '多屏效率',
    title: '高清平铺、自由浮窗、自动中文与一键截图',
    points: [
      '原生 100% 高清锐利文字渲染，支持 1/2/3/4 屏智能平铺与自由拖拉浮窗，窗口少时自动撑满不留白。',
      '顶部「自动中文:开」开启后，所有英文海外网页自动极速译为简体中文；点击窗口顶栏相机按钮可一键高清截图到剪贴板（直接 Ctrl+V 发送）。',
      '在小红书、B站、X 等列表页点开详情时，会在浮窗内弹出「子页覆盖层」，关闭立刻返回原列表且完整保留滚动条位置。'
    ]
  },
  {
    icon: Building2,
    color: '#0891b2',
    tag: '可视化与创作',
    title: '2D 机能办公室、6 模式创作工作台 & 本地 MCP',
    points: [
      '「2D 办公室」实时展示所有账号的工作/休眠状态，鼠标悬停查看 IP 与延迟，拖拽自由排工位，单击小人秒跳对应窗口。',
      '「创作工作台」支持 6 大创作模式（思维导图、文章图文、短视频脚本、产品方案、调研研报、自由画布）以及节点一键派发执行。',
      '内置本地 MCP 服务（127.0.0.1:17890），支持外部开发工具远程查询账号状态、唤醒窗口与下发指令。'
    ]
  }
];

const SHORTCUTS = [
  { key: 'Ctrl + K', desc: '唤起全局命令面板（秒搜账号、切模块、执行快捷动作）' },
  { key: '双击群名', desc: '在群聊中心直接原地修改当前对话群名称' },
  { key: '点「🛡️ 地区」', desc: '在任意窗口顶栏或左侧账号卡片上快速单独配网' },
  { key: '相机图标', desc: '一键截取当前独立网页高清画面到系统剪贴板' },
  { key: '图钉图标', desc: '将当前浏览页面设为该隔离账号的默认打开主页' },
  { key: '红色钥匙', desc: '一键直达当前平台的官方登录入口页面' }
];

export const NotebookManual: React.FC<Props> = ({
  notes,
  userDataDir,
  onChangeNotes,
  onExportBackup,
  onImportBackup
}) => {
  const [activeId, setActiveId] = useState<string>(notes[0]?.id || '');
  const [editManualMode, setEditManualMode] = useState(false);
  const [appVer, setAppVer] = useState('');
  const activeNote = notes.find((n) => n.id === activeId) || notes[0] || null;

  React.useEffect(() => {
    window.aihub?.getMeta?.().then((m) => {
      if (m?.version) setAppVer(m.version);
    });
  }, []);

  const createNote = () => {
    const id = `note-${Date.now().toString(36)}`;
    const next: NoteItem = {
      id,
      title: `新笔记 ${notes.length + 1}`,
      updatedAt: new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' }),
      content: ''
    };
    onChangeNotes([next, ...notes]);
    setActiveId(id);
  };

  const updateNote = (patch: Partial<NoteItem>) => {
    if (!activeNote) return;
    onChangeNotes(
      notes.map((n) =>
        n.id === activeNote.id
          ? {
              ...n,
              ...patch,
              updatedAt: new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })
            }
          : n
      )
    );
  };

  const deleteNote = (id: string) => {
    const rest = notes.filter((n) => n.id !== id);
    onChangeNotes(rest);
    if (activeId === id) setActiveId(rest[0]?.id || '');
  };

  const isRichManual = activeNote?.id === 'note-manual' && !editManualMode;

  return (
    <div style={{ flex: 1, display: 'flex', minHeight: 0 }}>
      {/* 左侧笔记列表与备份卡片 */}
      <div
        style={{
          width: 276,
          background: 'var(--bg-panel)',
          borderRight: '1px solid var(--border)',
          display: 'flex',
          flexDirection: 'column',
          padding: 12,
          gap: 10
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{ fontWeight: 800, fontSize: 13.5, display: 'flex', alignItems: 'center', gap: 6 }}>
            <BookOpen size={15} color="var(--accent)" />
            笔记本与使用说明书
          </span>
          <button className="btn btn-primary btn-sm" onClick={createNote}>
            <Plus size={12} /> 新建
          </button>
        </div>

        <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 6 }}>
          {notes.map((note) => (
            <div
              key={note.id}
              onClick={() => setActiveId(note.id)}
              style={{
                padding: '9px 10px',
                borderRadius: 10,
                background: activeNote?.id === note.id ? 'var(--accent-soft)' : 'var(--bg-panel-2)',
                border: activeNote?.id === note.id ? '1.5px solid var(--accent)' : '1px solid transparent',
                cursor: 'pointer'
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                <span style={{ fontWeight: 700, fontSize: 12.5, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {note.title}
                </span>
                {note.id !== 'note-manual' && (
                  <button
                    className="mini-icon-btn"
                    onClick={(e) => {
                      e.stopPropagation();
                      deleteNote(note.id);
                    }}
                    title="删除这篇笔记"
                  >
                    <Trash2 size={12} color="#fb7185" />
                  </button>
                )}
              </div>
              <div style={{ fontSize: 10.5, color: 'var(--text-muted)', marginTop: 3 }}>{note.updatedAt}</div>
            </div>
          ))}
        </div>

        {/* 本地数据一键备份恢复区 */}
        <div className="card" style={{ padding: 10, display: 'flex', flexDirection: 'column', gap: 7 }}>
          <div style={{ fontWeight: 700, fontSize: 12 }}>本地数据一键备份与恢复</div>
          <div style={{ fontSize: 11, color: 'var(--text-muted)', lineHeight: 1.5 }}>
            自动保存全部隔离账号、代理池、群聊记录、工位坐标、创作画布与个人笔记。
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            <button className="btn btn-primary btn-sm" style={{ flex: 1 }} onClick={onExportBackup}>
              <Download size={12} /> 导出备份
            </button>
            <button className="btn btn-sm" style={{ flex: 1 }} onClick={onImportBackup}>
              <Upload size={12} /> 恢复备份
            </button>
          </div>
          <button
            className="btn btn-sm"
            onClick={() => window.aihub?.openPath(userDataDir)}
            title={userDataDir}
          >
            <FolderOpen size={12} /> 打开本机数据文件夹
          </button>
        </div>
      </div>

      {/* 右侧内容区：官方精美图文说明书 / 自由笔记编辑 */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0, overflowY: 'auto', padding: '18px 24px 76px' }}>
        {isRichManual ? (
          <div style={{ maxWidth: 980, margin: '0 auto', width: '100%', display: 'flex', flexDirection: 'column', gap: 16 }}>
            {/* 顶部高定品牌横幅 */}
            <div
              style={{
                borderRadius: 16,
                padding: '20px 24px',
                background: 'linear-gradient(135deg, #1b1721 0%, #2a151c 58%, #18141c 100%)',
                color: '#faf8f5',
                border: '1px solid rgba(251,191,36,0.28)',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 16,
                flexWrap: 'wrap',
                boxShadow: '0 10px 30px rgba(0,0,0,0.16)'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 15 }}>
                <QianJiLogo size={52} />
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span style={{ fontSize: 22, fontWeight: 900, letterSpacing: '0.08em' }}>千机阁</span>
                    <span
                      style={{
                        fontSize: 11,
                        padding: '2px 8px',
                        borderRadius: 999,
                        background: 'rgba(251,191,36,0.18)',
                        color: '#fde68a',
                        fontWeight: 700
                      }}
                    >
                      {appVer ? `v${appVer}` : '官方'} · 使用说明书
                    </span>
                  </div>
                  <div style={{ fontSize: 12.5, color: 'rgba(250,248,245,0.78)', marginTop: 4 }}>
                    一人坐镇中枢，统御千军万马 · 多 AI 独立隔离分网、智能群聊协作与自媒体矩阵桌面工作室
                  </div>
                </div>
              </div>

              <button
                className="btn btn-sm"
                style={{ background: 'rgba(255,255,255,0.12)', color: '#fff', borderColor: 'rgba(255,255,255,0.2)' }}
                onClick={() => setEditManualMode(true)}
              >
                <Edit3 size={12} /> 切到纯文本编辑
              </button>
            </div>

            {/* 3步极速上手指引条 */}
            <div className="card" style={{ padding: '14px 18px' }}>
              <div style={{ fontWeight: 800, fontSize: 13.5, marginBottom: 10, display: 'flex', alignItems: 'center', gap: 6 }}>
                <Wand2 size={15} color="var(--accent)" />
                新用户 3 步极速上手
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 10 }}>
                {[
                  {
                    step: '01',
                    title: '开独立账号与分网',
                    desc: '点左侧平台或「+ 新增」建隔离号；点卡片地区文字或窗口顶栏「🛡️」单独给每个号配不同国家代理。'
                  },
                  {
                    step: '02',
                    title: '同步 Muse 真实额度',
                    desc: '登录 Muse 后点开左下角「设置 → 通用」，软件 1 秒自动精准同步免费版可用百分比与剩余词元。'
                  },
                  {
                    step: '03',
                    title: '建专属 AI 群干活',
                    desc: '点顶部「群聊 → 智能建群」，输入任务需求自动匹配最佳模型组群，群发指令并一键汇总全部回复。'
                  }
                ].map((s) => (
                  <div
                    key={s.step}
                    style={{
                      padding: '11px 12px',
                      borderRadius: 11,
                      background: 'var(--bg-panel-2)',
                      border: '1px solid var(--border)'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 5 }}>
                      <span
                        style={{
                          fontSize: 11,
                          fontWeight: 900,
                          padding: '1px 6px',
                          borderRadius: 6,
                          background: 'var(--accent)',
                          color: '#fff'
                        }}
                      >
                        STEP {s.step}
                      </span>
                      <span style={{ fontWeight: 800, fontSize: 12.5 }}>{s.title}</span>
                    </div>
                    <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', lineHeight: 1.6 }}>{s.desc}</div>
                  </div>
                ))}
              </div>
            </div>

            {/* 6 大核心模块精讲卡片网格 */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 12 }}>
              {MANUAL_SECTIONS.map((sec) => {
                const Icon = sec.icon;
                return (
                  <div
                    key={sec.title}
                    className="card"
                    style={{ padding: '15px 16px', display: 'flex', flexDirection: 'column', gap: 9 }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span
                          style={{
                            width: 30,
                            height: 30,
                            borderRadius: 9,
                            background: `${sec.color}18`,
                            color: sec.color,
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            flexShrink: 0
                          }}
                        >
                          <Icon size={16} />
                        </span>
                        <span style={{ fontWeight: 800, fontSize: 13.5 }}>{sec.title}</span>
                      </div>
                      <span className="pill-tag" style={{ fontSize: 10, color: sec.color }}>
                        {sec.tag}
                      </span>
                    </div>
                    <ul style={{ margin: 0, paddingLeft: 17, display: 'flex', flexDirection: 'column', gap: 5, fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.65 }}>
                      {sec.points.map((pt) => (
                        <li key={pt}>{pt}</li>
                      ))}
                    </ul>
                  </div>
                );
              })}
            </div>

            {/* 常用快捷操作速查表 */}
            <div className="card" style={{ padding: '14px 18px' }}>
              <div style={{ fontWeight: 800, fontSize: 13.5, marginBottom: 10, display: 'flex', alignItems: 'center', gap: 6 }}>
                <Keyboard size={15} color="var(--accent)" />
                高频快捷操作速查表
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8 }}>
                {SHORTCUTS.map((sc) => (
                  <div
                    key={sc.key}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 10,
                      padding: '8px 10px',
                      borderRadius: 9,
                      background: 'var(--bg-panel-2)',
                      border: '1px solid var(--border)',
                      fontSize: 12
                    }}
                  >
                    <span
                      style={{
                        padding: '2px 8px',
                        borderRadius: 6,
                        background: 'var(--bg-card)',
                        border: '1px solid var(--border-strong)',
                        fontWeight: 800,
                        fontSize: 11,
                        whiteSpace: 'nowrap',
                        color: 'var(--accent)'
                      }}
                    >
                      {sc.key}
                    </span>
                    <span style={{ color: 'var(--text-secondary)' }}>{sc.desc}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* 本地控制服务推荐 + 隐私安全声明 */}
            <div
              style={{
                padding: '12px 16px',
                borderRadius: 12,
                background: 'var(--bg-card)',
                border: '1px solid var(--border-strong)',
                fontSize: 12,
                color: 'var(--text-secondary)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 10,
                flexWrap: 'wrap'
              }}
            >
              <span>
                <strong>🔌 本地控制服务扩展：</strong>如需使用本地控制服务，可前往下载开源配套项目 <code>https://github.com/Aenvo/MuseLink</code>
              </span>
              <button
                className="btn btn-sm"
                onClick={() => window.aihub?.openExternal('https://github.com/Aenvo/MuseLink')}
              >
                打开 MuseLink 下载页 →
              </button>
            </div>

            <div
              style={{
                padding: '12px 16px',
                borderRadius: 12,
                background: 'var(--success-soft)',
                border: '1px solid rgba(22,163,74,0.25)',
                fontSize: 12,
                color: 'var(--text-secondary)',
                display: 'flex',
                alignItems: 'center',
                gap: 8
              }}
            >
              <Sparkles size={15} color="var(--success)" />
              <span>
                <strong>本地隐私安全承诺：</strong>千机阁所有账号 Cookie、代理配置、群聊记录与笔记均 100% 存储在你的本机磁盘中，不上传任何云端服务器，可随时点击左侧「导出备份」一键迁移。
              </span>
            </div>
          </div>
        ) : activeNote ? (
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 10, minHeight: 0 }}>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <input
                className="input"
                style={{ flex: 1, fontSize: 17, fontWeight: 800, padding: '10px 14px' }}
                value={activeNote.title}
                onChange={(e) => updateNote({ title: e.target.value })}
                placeholder="输入笔记标题..."
              />
              {activeNote.id === 'note-manual' && (
                <button className="btn btn-primary btn-sm" onClick={() => setEditManualMode(false)}>
                  <Eye size={13} /> 返回精美图文手册
                </button>
              )}
            </div>
            <textarea
              className="textarea"
              style={{ flex: 1, fontSize: 13.5, lineHeight: 1.75, padding: 14, resize: 'none', minHeight: 420 }}
              value={activeNote.content}
              onChange={(e) => updateNote({ content: e.target.value })}
              placeholder="在这里记录你的多号运营 SOP、提示词模板或日常备忘，系统会自动实时保存..."
            />
          </div>
        ) : (
          <div style={{ color: 'var(--text-muted)', padding: 24 }}>点击左侧「新建」创建第一篇工作流笔记</div>
        )}
      </div>
    </div>
  );
};
