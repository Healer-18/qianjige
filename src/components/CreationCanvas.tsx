import React, { useRef, useState } from 'react';
import { Play, Plus, Send, Shuffle, Sparkles, Trash2, Workflow } from 'lucide-react';
import { AccountItem, CanvasEdge, CanvasNode } from '../types';

interface CreationPreset {
  id: string;
  label: string;
  desc: string;
  nodes: Omit<CanvasNode, 'accountId'>[];
  edges: CanvasEdge[];
}

const CREATION_PRESETS: CreationPreset[] = [
  {
    id: 'short-video',
    label: '🎬 60秒爆款短视频',
    desc: '选题拆解 → 口播分镜 + 视觉生图词 → 封面与互动钩子',
    nodes: [
      {
        id: 'sv-1',
        title: '① 爆款选题与痛点钩子',
        role: '主控策划',
        prompt: '围绕当前行业热点提炼 5 个高完播率短视频选题，并为每个选题写 3 个前 3 秒强反差开头。',
        x: 44,
        y: 135,
        color: '#c0392b',
        status: 'ready'
      },
      {
        id: 'sv-2',
        title: '② 60秒口播分镜脚本',
        role: '脚本编剧',
        prompt: '把选定选题写成 60 秒逐秒分镜脚本（0-3s、3-15s、15-45s、45-60s），含画面、台词、字幕关键词和节奏提示。',
        x: 340,
        y: 45,
        color: '#2563eb',
        status: 'ready'
      },
      {
        id: 'sv-3',
        title: '③ AI 生图/视频画面词',
        role: '视觉分镜',
        prompt: '为上面每个关键分镜输出可直接用于 AI 生图/生视频的高质量中英双语画面提示词，统一电影质感画风。',
        x: 340,
        y: 235,
        color: '#7c3aed',
        status: 'ready'
      },
      {
        id: 'sv-4',
        title: '④ 封面标题与评论引导',
        role: '流量运营',
        prompt: '输出 6 个高点击率封面大字标题、置顶评论互动问题和 8 个精准推荐标签。',
        x: 645,
        y: 135,
        color: '#15803d',
        status: 'ready'
      }
    ],
    edges: [
      { id: 'sve-1', from: 'sv-1', to: 'sv-2' },
      { id: 'sve-2', from: 'sv-1', to: 'sv-3' },
      { id: 'sve-3', from: 'sv-2', to: 'sv-4' },
      { id: 'sve-4', from: 'sv-3', to: 'sv-4' }
    ]
  },
  {
    id: 'xhs-matrix',
    label: '📕 小红书图文矩阵',
    desc: '人群痛点 → 封面首图 + 真实种草正文 → 多号防撞车改写',
    nodes: [
      {
        id: 'xhs-1',
        title: '① 爆款切入角度',
        role: '主控策划',
        prompt: '针对目标产品或干货主题，找出 5 个最戳小红书用户情绪与收藏欲的切入视角。',
        x: 44,
        y: 135,
        color: '#e11d48',
        status: 'ready'
      },
      {
        id: 'xhs-2',
        title: '② 封面大字与首图构图',
        role: '视觉策划',
        prompt: '设计 4 套高点击首图构图方案，给出醒目大字主标题、副标题和配色建议。',
        x: 340,
        y: 45,
        color: '#f59e0b',
        status: 'ready'
      },
      {
        id: 'xhs-3',
        title: '③ 口语化高收藏正文',
        role: '图文写手',
        prompt: '用真实分享口吻写一篇短段落小红书干货正文，带清晰要点总结、避坑提示和 8 个高热标签。',
        x: 340,
        y: 235,
        color: '#8b5cf6',
        status: 'ready'
      },
      {
        id: 'xhs-4',
        title: '④ 多号防撞车差异化改写',
        role: '矩阵分发',
        prompt: '把正文改写成 3 个完全不同人设口吻（职场人/学生党/极客）的版本，避免多号同质化限流。',
        x: 645,
        y: 135,
        color: '#10b981',
        status: 'ready'
      }
    ],
    edges: [
      { id: 'xhse-1', from: 'xhs-1', to: 'xhs-2' },
      { id: 'xhse-2', from: 'xhs-1', to: 'xhs-3' },
      { id: 'xhse-3', from: 'xhs-2', to: 'xhs-4' },
      { id: 'xhse-4', from: 'xhs-3', to: 'xhs-4' }
    ]
  },
  {
    id: 'deep-article',
    label: '📰 深度长文研报',
    desc: '事实资料拆解 → 深度逻辑大纲 → 成稿撰写与一鱼三吃',
    nodes: [
      {
        id: 'da-1',
        title: '① 核心事实与资料梳理',
        role: '情报研究',
        prompt: '梳理该话题的背景脉络、关键数据、各方核心观点，整理成清晰事实清单。',
        x: 44,
        y: 135,
        color: '#2563eb',
        status: 'ready'
      },
      {
        id: 'da-2',
        title: '② 深度观点与逻辑大纲',
        role: '总编架构',
        prompt: '基于事实清单，设计具有反常识洞察的文章大纲（含 4 个层层递进的小标题与论证案例）。',
        x: 345,
        y: 135,
        color: '#7c3aed',
        status: 'ready'
      },
      {
        id: 'da-3',
        title: '③ 深度长文撰写与多平台改写',
        role: '主笔成稿',
        prompt: '按大纲写出 2000 字流畅深度长文（适合公众号/头条），并额外提炼 1 份 5 条连载短帖版。',
        x: 650,
        y: 135,
        color: '#c0392b',
        status: 'ready'
      }
    ],
    edges: [
      { id: 'dae-1', from: 'da-1', to: 'da-2' },
      { id: 'dae-2', from: 'da-2', to: 'da-3' }
    ]
  },
  {
    id: 'ecommerce',
    label: '🛍️ 电商带货转化',
    desc: '卖点挖掘 → 测评脚本 + 详情页文案 → 直播答疑话术',
    nodes: [
      {
        id: 'ec-1',
        title: '① 痛点与核心卖点提炼',
        role: '选品分析',
        prompt: '分析产品目标人群的 5 大购买痛点，提炼出最有杀伤力的 3 个差异化核心卖点。',
        x: 44,
        y: 135,
        color: '#d97706',
        status: 'ready'
      },
      {
        id: 'ec-2',
        title: '② 对比实测带货脚本',
        role: '带货编剧',
        prompt: '写一段 45 秒真实对比测评带货短视频脚本，突出使用前后反差与限时福利促单。',
        x: 340,
        y: 45,
        color: '#e11d48',
        status: 'ready'
      },
      {
        id: 'ec-3',
        title: '③ 详情页五屏转化文案',
        role: '转化文案',
        prompt: '写出高转化商品详情页前 5 屏大标题、痛点共鸣文案与信任背书模块。',
        x: 340,
        y: 235,
        color: '#2563eb',
        status: 'ready'
      },
      {
        id: 'ec-4',
        title: '④ 直播间逼单与 FAQ 话术',
        role: '直播运营',
        prompt: '输出 10 条顾客最常问的疑虑高情商回复话术与 3 套直播间节奏促单脚本。',
        x: 645,
        y: 135,
        color: '#15803d',
        status: 'ready'
      }
    ],
    edges: [
      { id: 'ece-1', from: 'ec-1', to: 'ec-2' },
      { id: 'ece-2', from: 'ec-1', to: 'ec-3' },
      { id: 'ece-3', from: 'ec-2', to: 'ec-4' },
      { id: 'ece-4', from: 'ec-3', to: 'ec-4' }
    ]
  },
  {
    id: 'global-recreate',
    label: '🌐 海外热点二创',
    desc: '英文原素材精读 → 本土化解读 → X/B站/头条多端成稿',
    nodes: [
      {
        id: 'gr-1',
        title: '① 海外原素材翻译精炼',
        role: '情报翻译',
        prompt: '把海外英文推文、视频字幕或文章提炼成简洁易懂的中文核心要点与关键数据。',
        x: 44,
        y: 135,
        color: '#0891b2',
        status: 'ready'
      },
      {
        id: 'gr-2',
        title: '② 本土化深度解读',
        role: '观点主笔',
        prompt: '结合国内行业现状，分析这件事对普通人和从业者的直接影响与机会点。',
        x: 345,
        y: 135,
        color: '#4f46e5',
        status: 'ready'
      },
      {
        id: 'gr-3',
        title: '③ X / B站 / 头条三版成稿',
        role: '多端分发',
        prompt: '同时输出：1份 B站 90秒口播解说稿、1份 X 精华短串、1份今日头条快讯解读。',
        x: 650,
        y: 135,
        color: '#c0392b',
        status: 'ready'
      }
    ],
    edges: [
      { id: 'gre-1', from: 'gr-1', to: 'gr-2' },
      { id: 'gre-2', from: 'gr-2', to: 'gr-3' }
    ]
  },
  {
    id: 'product-build',
    label: '🧩 产品/工具策划',
    desc: '需求拆解 → 交互方案 + 技术架构 → 说明书与推广文案',
    nodes: [
      {
        id: 'pb-1',
        title: '① 痛点与核心需求清单',
        role: '产品经理',
        prompt: '梳理这个工具解决的核心痛点、目标用户画像，以及最小可行版本必备功能清单。',
        x: 44,
        y: 135,
        color: '#2563eb',
        status: 'ready'
      },
      {
        id: 'pb-2',
        title: '② 界面布局与交互原型',
        role: '界面设计',
        prompt: '规划清晰极简的界面分区、核心按钮布局与新手零门槛操作路径。',
        x: 340,
        y: 45,
        color: '#8b5cf6',
        status: 'ready'
      },
      {
        id: 'pb-3',
        title: '③ 技术选型与实现步骤',
        role: '全栈架构',
        prompt: '给出最稳健的技术选型、核心模块拆解、数据结构设计与避坑清单。',
        x: 340,
        y: 235,
        color: '#059669',
        status: 'ready'
      },
      {
        id: 'pb-4',
        title: '④ 宣发文案与小白说明书',
        role: '增长运营',
        prompt: '写一篇真实有感染力的上线分享帖（适配 X / 小红书）和一份小白一看就懂的快速上手指南。',
        x: 645,
        y: 135,
        color: '#c0392b',
        status: 'ready'
      }
    ],
    edges: [
      { id: 'pbe-1', from: 'pb-1', to: 'pb-2' },
      { id: 'pbe-2', from: 'pb-1', to: 'pb-3' },
      { id: 'pbe-3', from: 'pb-2', to: 'pb-4' },
      { id: 'pbe-4', from: 'pb-3', to: 'pb-4' }
    ]
  }
];

interface Props {
  accounts: AccountItem[];
  nodes: CanvasNode[];
  edges: CanvasEdge[];
  onChangeCanvas: (nodes: CanvasNode[], edges: CanvasEdge[]) => void;
  onRunNodeToAccount: (node: CanvasNode) => void;
  onRunAllNodes: (nodes: CanvasNode[]) => void;
}

export const CreationCanvas: React.FC<Props> = ({
  accounts,
  nodes,
  edges,
  onChangeCanvas,
  onRunNodeToAccount,
  onRunAllNodes
}) => {
  const [selectedId, setSelectedId] = useState<string | null>(nodes[0]?.id || null);
  const [linkingFrom, setLinkingFrom] = useState<string | null>(null);
  const [activePresetId, setActivePresetId] = useState<string>('short-video');
  const [topicBanner, setTopicBanner] = useState('');
  const boardRef = useRef<HTMLDivElement | null>(null);

  const aiAccounts = accounts.filter((a) => a.category === 'ai');
  const selectedNode = nodes.find((n) => n.id === selectedId) || null;

  const applyCreationPreset = (preset: CreationPreset) => {
    const pool = aiAccounts.length > 0 ? aiAccounts : accounts;
    const mappedNodes: CanvasNode[] = preset.nodes.map((n, idx) => ({
      ...n,
      accountId: pool[idx % Math.max(1, pool.length)]?.id || ''
    }));
    setActivePresetId(preset.id);
    onChangeCanvas(mappedNodes, preset.edges);
    setSelectedId(mappedNodes[0]?.id || null);
  };

  // 一键给所有节点自动轮询分配不同的 AI 账号
  const autoAssignAccounts = () => {
    const pool = aiAccounts.length > 0 ? aiAccounts : accounts;
    if (pool.length === 0) return;
    onChangeCanvas(
      nodes.map((n, i) => ({ ...n, accountId: pool[i % pool.length].id })),
      edges
    );
  };

  // 派发时自动把顶部填写的「本次创作总主题」拼进每个节点指令里，用起来超省事！
  const buildFinalNodePrompt = (node: CanvasNode) => {
    const cleanTopic = topicBanner.trim();
    if (!cleanTopic) return node.prompt;
    return `【本次创作总主题】：${cleanTopic}\n\n【你的分工任务（${node.role}）】：\n${node.prompt}`;
  };

  const handleDragNode = (node: CanvasNode, e: React.MouseEvent) => {
    if ((e.target as HTMLElement).closest('button, select, input')) return;
    setSelectedId(node.id);
    const startX = e.clientX;
    const startY = e.clientY;
    const origX = node.x;
    const origY = node.y;

    const onMove = (ev: MouseEvent) => {
      const nx = Math.max(16, origX + (ev.clientX - startX));
      const ny = Math.max(16, origY + (ev.clientY - startY));
      onChangeCanvas(
        nodes.map((item) => (item.id === node.id ? { ...item, x: nx, y: ny } : item)),
        edges
      );
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const addNode = () => {
    const id = `node-${Date.now().toString(36)}`;
    const pool = aiAccounts.length > 0 ? aiAccounts : accounts;
    const next: CanvasNode = {
      id,
      title: `自定义步骤 #${nodes.length + 1}`,
      role: '协作分工',
      accountId: pool[nodes.length % Math.max(1, pool.length)]?.id || '',
      prompt: '在这里填写派发给该分工账号的具体创作指令...',
      x: 110 + (nodes.length % 4) * 70,
      y: 85 + (nodes.length % 3) * 65,
      color: ['#c0392b', '#2563eb', '#7c3aed', '#15803d', '#d97706'][nodes.length % 5],
      status: 'ready'
    };
    onChangeCanvas([...nodes, next], edges);
    setSelectedId(id);
  };

  const deleteNode = (id: string) => {
    onChangeCanvas(
      nodes.filter((n) => n.id !== id),
      edges.filter((e) => e.from !== id && e.to !== id)
    );
    if (selectedId === id) setSelectedId(null);
  };

  const updateSelected = (patch: Partial<CanvasNode>) => {
    if (!selectedNode) return;
    onChangeCanvas(
      nodes.map((n) => (n.id === selectedNode.id ? { ...n, ...patch } : n)),
      edges
    );
  };

  const handleLinkClick = (nodeId: string) => {
    if (!linkingFrom) {
      setLinkingFrom(nodeId);
      return;
    }
    if (linkingFrom === nodeId) {
      setLinkingFrom(null);
      return;
    }
    const exists = edges.some((e) => e.from === linkingFrom && e.to === nodeId);
    if (!exists) {
      onChangeCanvas(nodes, [...edges, { id: `e-${Date.now()}`, from: linkingFrom, to: nodeId }]);
    }
    setLinkingFrom(null);
  };

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0 }}>
      {/* 第一排：标题 + 全局创作主题输入 + 一键操作 */}
      <div
        style={{
          padding: '8px 16px',
          background: 'var(--bg-panel)',
          borderBottom: '1px solid var(--border)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
          flexWrap: 'wrap'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flex: 1, minWidth: 260 }}>
          <Workflow size={16} color="var(--accent)" />
          <span style={{ fontWeight: 800, fontSize: 13.5, whiteSpace: 'nowrap' }}>创作工作台</span>
          <input
            className="input"
            style={{ maxWidth: 380, padding: '5px 10px', fontSize: 12 }}
            value={topicBanner}
            onChange={(e) => setTopicBanner(e.target.value)}
            placeholder="输入本次创作总主题（如：普通人用 AI 提效 10 倍），派发时自动带入所有节点..."
          />
        </div>

        <div style={{ display: 'flex', gap: 6 }}>
          <button className="btn btn-sm" onClick={autoAssignAccounts} title="自动给每个步骤轮流分配不同的 AI 账号">
            <Shuffle size={12} /> 自动分号
          </button>
          <button className="btn btn-sm" onClick={addNode}>
            <Plus size={12} /> 加节点
          </button>
          <button
            className="btn btn-primary btn-sm"
            onClick={() => onRunAllNodes(nodes.map((n) => ({ ...n, prompt: buildFinalNodePrompt(n) })))}
          >
            <Play size={12} /> 一键派发整条流水线
          </button>
        </div>
      </div>

      {/* 第二排：6 大可选创作方式一键切换条 */}
      <div
        style={{
          padding: '7px 16px',
          background: 'var(--bg-panel-2)',
          borderBottom: '1px solid var(--border)',
          display: 'flex',
          alignItems: 'center',
          gap: 6,
          overflowX: 'auto',
          flexShrink: 0
        }}
      >
        <span style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--text-muted)', display: 'inline-flex', alignItems: 'center', gap: 4, whiteSpace: 'nowrap', marginRight: 4 }}>
          <Sparkles size={12} color="var(--accent)" /> 可选创作方式：
        </span>
        {CREATION_PRESETS.map((preset) => (
          <button
            key={preset.id}
            className={`btn btn-sm ${activePresetId === preset.id ? 'btn-primary' : ''}`}
            style={{ padding: '4px 10px', fontSize: 11.5 }}
            onClick={() => applyCreationPreset(preset)}
            title={preset.desc}
          >
            {preset.label}
          </button>
        ))}
      </div>

      <div style={{ flex: 1, display: 'flex', minHeight: 0 }}>
        {/* 画布主区 */}
        <div
          ref={boardRef}
          style={{
            flex: 1,
            position: 'relative',
            overflow: 'auto',
            backgroundImage: 'radial-gradient(var(--border) 1.2px, transparent 1.2px)',
            backgroundSize: '22px 22px'
          }}
        >
          <svg
            style={{
              position: 'absolute',
              inset: 0,
              width: '100%',
              height: '100%',
              pointerEvents: 'none',
              minWidth: 980,
              minHeight: 540
            }}
          >
            {edges.map((edge) => {
              const from = nodes.find((n) => n.id === edge.from);
              const to = nodes.find((n) => n.id === edge.to);
              if (!from || !to) return null;
              const x1 = from.x + 236;
              const y1 = from.y + 58;
              const x2 = to.x;
              const y2 = to.y + 58;
              const cx = (x1 + x2) / 2;
              return (
                <path
                  key={edge.id}
                  d={`M ${x1} ${y1} C ${cx} ${y1}, ${cx} ${y2}, ${x2} ${y2}`}
                  fill="none"
                  stroke="var(--accent)"
                  strokeOpacity={0.55}
                  strokeWidth={2.2}
                />
              );
            })}
          </svg>

          {nodes.map((node) => {
            const acc = accounts.find((a) => a.id === node.accountId);
            const isSelected = selectedId === node.id;
            return (
              <div
                key={node.id}
                onMouseDown={(e) => handleDragNode(node, e)}
                style={{
                  position: 'absolute',
                  left: node.x,
                  top: node.y,
                  width: 236,
                  background: 'var(--bg-card)',
                  border: isSelected ? `1.5px solid ${node.color}` : '1px solid var(--border)',
                  borderRadius: 12,
                  padding: 11,
                  boxShadow: 'var(--shadow-md)',
                  cursor: 'grab'
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                  <span style={{ fontWeight: 700, fontSize: 12.5 }}>{node.title}</span>
                  <span className="pill-tag" style={{ fontSize: 10, color: node.color }}>
                    {node.role}
                  </span>
                </div>

                <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginBottom: 8, lineHeight: 1.45, maxHeight: 52, overflow: 'hidden' }}>
                  {node.prompt}
                </div>

                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    paddingTop: 7,
                    borderTop: '1px solid var(--border)',
                    gap: 4
                  }}
                >
                  <span style={{ fontSize: 11, color: 'var(--accent)', fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    指派：{acc?.name || '未绑定'}
                  </span>
                  <div style={{ display: 'flex', gap: 4 }}>
                    <button
                      className="btn btn-sm"
                      style={{
                        padding: '2px 6px',
                        fontSize: 10.5,
                        borderColor: linkingFrom === node.id ? 'var(--accent)' : undefined
                      }}
                      onClick={() => handleLinkClick(node.id)}
                      title="先点上游节点，再点下游节点建立连线"
                    >
                      {linkingFrom === node.id ? '选下游' : '连线'}
                    </button>
                    <button
                      className="btn btn-primary btn-sm"
                      style={{ padding: '2px 7px', fontSize: 10.5 }}
                      onClick={() => onRunNodeToAccount({ ...node, prompt: buildFinalNodePrompt(node) })}
                      title="把此节点指令发送到对应账号窗口"
                    >
                      <Send size={10} /> 执行
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* 右侧节点属性编辑栏 */}
        <div
          style={{
            width: 288,
            background: 'var(--bg-panel)',
            borderLeft: '1px solid var(--border)',
            padding: 14,
            display: 'flex',
            flexDirection: 'column',
            gap: 10,
            overflowY: 'auto'
          }}
        >
          <div style={{ fontWeight: 800, fontSize: 13.5 }}>节点分工配置</div>
          {selectedNode ? (
            <>
              <div>
                <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginBottom: 4 }}>节点标题</div>
                <input className="input" value={selectedNode.title} onChange={(e) => updateSelected({ title: e.target.value })} />
              </div>
              <div>
                <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginBottom: 4 }}>分工角色标签</div>
                <input className="input" value={selectedNode.role} onChange={(e) => updateSelected({ role: e.target.value })} />
              </div>
              <div>
                <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginBottom: 4 }}>指派给哪个隔离账号</div>
                <select className="select" value={selectedNode.accountId} onChange={(e) => updateSelected({ accountId: e.target.value })}>
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} ({a.platform})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginBottom: 4 }}>派发给该账号的提示词指令</div>
                <textarea className="textarea" rows={7} value={selectedNode.prompt} onChange={(e) => updateSelected({ prompt: e.target.value })} />
              </div>
              <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
                <button
                  className="btn btn-primary"
                  style={{ flex: 1 }}
                  onClick={() => onRunNodeToAccount({ ...selectedNode, prompt: buildFinalNodePrompt(selectedNode) })}
                >
                  <Send size={13} /> 发送到该账号
                </button>
                <button className="btn btn-danger" onClick={() => deleteNode(selectedNode.id)} title="删除节点">
                  <Trash2 size={13} />
                </button>
              </div>
            </>
          ) : (
            <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>点击左侧画布中的任意节点进行编辑</div>
          )}
        </div>
      </div>
    </div>
  );
};
