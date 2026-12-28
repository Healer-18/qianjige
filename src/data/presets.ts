import {
  AccountCategory,
  AccountItem,
  CanvasEdge,
  CanvasNode,
  MetricBucket,
  NoteItem,
  PersistedAppState,
  ProxyNode,
  ThemeId
} from '../types';

export interface PlatformPreset {
  id: string;
  name: string;
  url: string;
  loginUrl: string;
  badge: string;
  color: string;
  category: AccountCategory;
  hint: string;
}

export const PLATFORM_PRESETS: PlatformPreset[] = [
  {
    id: 'muse',
    name: 'Muse',
    url: 'https://muse.ai/',
    loginUrl: 'https://muse.ai/',
    badge: 'M',
    color: '#2563eb',
    category: 'ai',
    hint: 'Meta 个人智能体 Muse 官方网页入口（muse.ai）'
  },
  {
    id: 'deepseek',
    name: 'DeepSeek',
    url: 'https://chat.deepseek.com/sign_in',
    loginUrl: 'https://chat.deepseek.com/sign_in',
    badge: 'DS',
    color: '#3b82f6',
    category: 'ai',
    hint: '深度推理与长文本创作（直达登录/对话）'
  },
  {
    id: 'kimi',
    name: 'Kimi',
    url: 'https://kimi.moonshot.cn/',
    loginUrl: 'https://kimi.moonshot.cn/',
    badge: 'KM',
    color: '#0891b2',
    category: 'ai',
    hint: '联网检索与长文档分析'
  },
  {
    id: 'qwen',
    name: '通义千问',
    url: 'https://tongyi.aliyun.com/qianwen/',
    loginUrl: 'https://tongyi.aliyun.com/qianwen/',
    badge: 'QW',
    color: '#7c3aed',
    category: 'ai',
    hint: '中文全能对话助手'
  },
  {
    id: 'doubao',
    name: '豆包',
    url: 'https://www.doubao.com/chat/',
    loginUrl: 'https://www.doubao.com/chat/',
    badge: 'DB',
    color: '#059669',
    category: 'ai',
    hint: '快速问答与配图生成'
  },
  {
    id: 'chatgpt',
    name: 'ChatGPT',
    url: 'https://chatgpt.com/',
    loginUrl: 'https://chatgpt.com/auth/login',
    badge: 'GP',
    color: '#10a37f',
    category: 'ai',
    hint: '海外主力模型（200 秒开）'
  },
  {
    id: 'gemini',
    name: 'Gemini',
    url: 'https://gemini.google.com/app',
    loginUrl: 'https://accounts.google.com/ServiceLogin?continue=https://gemini.google.com/app',
    badge: 'GM',
    color: '#4f46e5',
    category: 'ai',
    hint: '多模态与超长上下文（200 秒开）'
  },
  {
    id: 'claude',
    name: 'Claude',
    url: 'https://claude.ai/',
    loginUrl: 'https://claude.ai/login',
    badge: 'CL',
    color: '#d97757',
    category: 'ai',
    hint: '高质量长文写作与代码助手'
  },
  {
    id: 'grok',
    name: 'Grok',
    url: 'https://grok.com/',
    loginUrl: 'https://accounts.x.ai/sign-in',
    badge: 'GK',
    color: '#d97706',
    category: 'ai',
    hint: '实时热点检索（200 秒开）'
  },
  {
    id: 'gmail',
    name: '谷歌邮箱',
    url: 'https://accounts.google.com/ServiceLogin?service=mail&continue=https://mail.google.com/mail/',
    loginUrl: 'https://accounts.google.com/ServiceLogin?service=mail&continue=https://mail.google.com/mail/',
    badge: '邮',
    color: '#ea4335',
    category: 'social',
    hint: 'Gmail 谷歌邮箱（直达登录/收件箱，独立隔离收验证码与通知）'
  },
  {
    id: 'xhs',
    name: '小红书',
    url: 'https://www.xiaohongshu.com/explore',
    loginUrl: 'https://www.xiaohongshu.com/explore',
    badge: '红',
    color: '#e11d48',
    category: 'social',
    hint: '图文种草与流量矩阵（打开即弹扫码登录）'
  },
  {
    id: 'bilibili',
    name: 'B站',
    url: 'https://www.bilibili.com/',
    loginUrl: 'https://passport.bilibili.com/login',
    badge: 'B',
    color: '#ec4899',
    category: 'social',
    hint: '中长视频内容与热门榜单（本地直连）'
  },
  {
    id: 'douyin',
    name: '抖音',
    url: 'https://www.douyin.com/',
    loginUrl: 'https://www.douyin.com/',
    badge: '抖',
    color: '#18181b',
    category: 'social',
    hint: '短视频热点追踪（本地直连）'
  },
  {
    id: 'toutiao',
    name: '今日头条',
    url: 'https://www.toutiao.com/',
    loginUrl: 'https://www.toutiao.com/',
    badge: '头',
    color: '#dc2626',
    category: 'social',
    hint: '资讯分发与热点监控（本地直连）'
  },
  {
    id: 'x',
    name: 'X (推特)',
    url: 'https://x.com/',
    loginUrl: 'https://x.com/i/flow/login',
    badge: 'X',
    color: '#27272a',
    category: 'social',
    hint: '海外科技与行业动态（200 秒开）'
  },
  {
    id: 'youtube',
    name: 'YouTube',
    url: 'https://www.youtube.com/',
    loginUrl: 'https://accounts.google.com/ServiceLogin?service=youtube&continue=https://www.youtube.com/',
    badge: 'YT',
    color: '#ef4444',
    category: 'social',
    hint: '全球视频素材库（200 秒开）'
  },
  {
    id: 'tiktok',
    name: 'TikTok',
    url: 'https://www.tiktok.com/',
    loginUrl: 'https://www.tiktok.com/login',
    badge: 'TK',
    color: '#06b6d4',
    category: 'social',
    hint: '海外短视频矩阵（200 秒开）'
  }
];

export const USER_AGENT_POOL = [
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.0.0 Safari/537.36 Edg/129.0.0.0',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36'
];

export const THEME_OPTIONS: { id: ThemeId; name: string; desc: string; swatch: string; group?: 'classic' | 'liquid' }[] = [
  { id: 'system', name: '跟随系统（推荐）', desc: '自动同步系统深色 / 浅色外观', swatch: 'linear-gradient(135deg, #f4f1ea 50%, #14161b 50%)', group: 'classic' },
  { id: 'ivory-light', name: '暖玉浅色', desc: '温润暖白 + 绯红高端质感', swatch: '#f4f1ea', group: 'classic' },
  { id: 'nordic-mist', name: '雾霭蓝灰（高定）', desc: '北欧极简冷灰白 + 靛蓝点睛，清爽高级', swatch: 'linear-gradient(135deg, #eef2f7 55%, #1d4ed8 100%)', group: 'classic' },
  { id: 'celadon-tea', name: '青瓷茶韵（高定）', desc: '宋瓷淡青玉 + 松石墨青，温润护眼格调高', swatch: 'linear-gradient(135deg, #ebf3ef 55%, #0f766e 100%)', group: 'classic' },
  { id: 'midnight-slate', name: '星夜暮蓝（高定）', desc: '深空石板蓝 + 冰川微光，通透静谧不刺眼', swatch: 'linear-gradient(135deg, #101726 55%, #38bdf8 100%)', group: 'classic' },
  { id: 'obsidian-dark', name: '曜石深色', desc: '极简黑灰磨砂质感，夜间专注工作', swatch: '#12141a', group: 'classic' },
  { id: 'liquid-glass', name: '液态玻璃（经典深蓝）', desc: '经典冰蓝通透玻璃光影层次', swatch: '#142a44', group: 'classic' },
  { id: 'eye-green', name: '护眼墨绿', desc: '低蓝光长时间创作护眼主题', swatch: '#10211c', group: 'classic' },
  { id: 'liquid-glacier', name: '冰川琉璃（液态玻璃·浅）', desc: '苹果官网级冰白银蓝水镜玻璃，极致清爽大气', swatch: 'linear-gradient(135deg, #ffffff 15%, #d6e9fc 65%, #0071e3 100%)', group: 'liquid' },
  { id: 'liquid-aqua', name: '晴空水镜（液态玻璃·清）', desc: '澄澈水天一色高透玻璃，轻盈呼吸留白', swatch: 'linear-gradient(135deg, #e0f4ff 20%, #bae6fd 65%, #0284c7 100%)', group: 'liquid' },
  { id: 'liquid-porcelain', name: '云端素瓷（液态玻璃·暖）', desc: '东方暖玉留白 + 朱砂微点，温润高级耐看', swatch: 'linear-gradient(135deg, #faf7f2 25%, #e8dccb 70%, #b83b2d 100%)', group: 'liquid' },
  { id: 'liquid-obsidian', name: '静夜曜晶（液态玻璃·深蓝黑）', desc: '深空熏黑水镜玻璃 + 冰川微光折射边', swatch: 'linear-gradient(135deg, #0b111d 35%, #1e3a5f 75%, #38bdf8 100%)', group: 'liquid' },
  { id: 'liquid-carbon', name: '曜黑碳晶（液态玻璃·纯黑）', desc: '纯粹暗黑石墨液态玻璃 + 银白镜面高光边', swatch: 'linear-gradient(135deg, #050608 45%, #1b1e24 80%, #e5e7eb 100%)', group: 'liquid' },
  { id: 'liquid-solar', name: '日光流转（液态玻璃·自动）', desc: '随真实日出/正午/黄昏/入夜自动流转玻璃天色', swatch: 'linear-gradient(135deg, #eef5fc 0%, #bae6fd 35%, #f2e4d4 68%, #0b111d 100%)', group: 'liquid' }
];

export function createInitialAccounts(): AccountItem[] {
  return [
    {
      id: 'muse-1',
      name: 'Muse (主控)',
      platform: 'Muse',
      category: 'ai',
      url: 'https://muse.ai/',
      badge: 'M',
      color: '#2563eb',
      isMaster: true,
      partition: 'persist:aihub-muse-1',
      status: 'online',
      region: '待绑代理',
      countryCode: 'US',
      avatarVariant: 0,
      zoomFactor: 1.0,
      userAgent: USER_AGENT_POOL[0],
      deskPos: { x: 0.16, y: 0.27 },
      sentCount: 16
    },
    {
      id: 'muse-2',
      name: 'Muse-2',
      platform: 'Muse',
      category: 'ai',
      url: 'https://muse.ai/',
      badge: 'M',
      color: '#2563eb',
      partition: 'persist:aihub-muse-2',
      status: 'online',
      region: '待绑代理',
      countryCode: 'US',
      avatarVariant: 1,
      zoomFactor: 1.0,
      userAgent: USER_AGENT_POOL[1],
      deskPos: { x: 0.41, y: 0.22 },
      sentCount: 8
    },
    {
      id: 'muse-3',
      name: 'Muse-3',
      platform: 'Muse',
      category: 'ai',
      url: 'https://muse.ai/',
      badge: 'M',
      color: '#2563eb',
      partition: 'persist:aihub-muse-3',
      status: 'idle',
      region: '待绑代理',
      countryCode: 'TW',
      avatarVariant: 2,
      zoomFactor: 1.0,
      userAgent: USER_AGENT_POOL[2],
      deskPos: { x: 0.55, y: 0.22 },
      sentCount: 5
    },
    {
      id: 'muse-4',
      name: 'Muse-4',
      platform: 'Muse',
      category: 'ai',
      url: 'https://muse.ai/',
      badge: 'M',
      color: '#2563eb',
      partition: 'persist:aihub-muse-4',
      status: 'idle',
      region: '待绑代理',
      countryCode: 'JP',
      avatarVariant: 3,
      zoomFactor: 1.0,
      userAgent: USER_AGENT_POOL[3],
      deskPos: { x: 0.69, y: 0.22 },
      sentCount: 3
    },
    {
      id: 'deepseek-1',
      name: 'DeepSeek-1',
      platform: 'DeepSeek',
      category: 'ai',
      url: 'https://chat.deepseek.com/sign_in',
      badge: 'DS',
      color: '#3b82f6',
      partition: 'persist:aihub-deepseek-1',
      status: 'idle',
      region: '直连',
      countryCode: 'CN',
      avatarVariant: 1,
      zoomFactor: 1.0,
      userAgent: USER_AGENT_POOL[0],
      deskPos: { x: 0.83, y: 0.22 },
      sentCount: 4
    },
    {
      id: 'gpt-1',
      name: 'GPT-1',
      platform: 'ChatGPT',
      category: 'ai',
      url: 'https://chatgpt.com/auth/login',
      badge: 'GP',
      color: '#10a37f',
      partition: 'persist:aihub-gpt-1',
      status: 'idle',
      region: '待绑代理',
      countryCode: 'US',
      avatarVariant: 2,
      zoomFactor: 1.0,
      userAgent: USER_AGENT_POOL[4],
      deskPos: { x: 0.41, y: 0.42 },
      sentCount: 0
    },
    {
      id: 'gemini-1',
      name: 'Gemini-1',
      platform: 'Gemini',
      category: 'ai',
      url: 'https://gemini.google.com/app',
      badge: 'GM',
      color: '#4f46e5',
      partition: 'persist:aihub-gemini-1',
      status: 'idle',
      region: '待绑代理',
      countryCode: 'JP',
      avatarVariant: 0,
      zoomFactor: 1.0,
      userAgent: USER_AGENT_POOL[1],
      deskPos: { x: 0.55, y: 0.42 },
      sentCount: 0
    },
    {
      id: 'claude-1',
      name: 'Claude-1',
      platform: 'Claude',
      category: 'ai',
      url: 'https://claude.ai/login',
      badge: 'CL',
      color: '#d97757',
      partition: 'persist:aihub-claude-1',
      status: 'idle',
      region: '自动系统代理',
      countryCode: 'US',
      avatarVariant: 1,
      zoomFactor: 1.0,
      userAgent: USER_AGENT_POOL[3],
      deskPos: { x: 0.41, y: 0.56 },
      sentCount: 0
    },
    {
      id: 'grok-1',
      name: 'Grok-1',
      platform: 'Grok',
      category: 'ai',
      url: 'https://accounts.x.ai/sign-in',
      badge: 'GK',
      color: '#d97706',
      partition: 'persist:aihub-grok-1',
      status: 'idle',
      region: '待绑代理',
      countryCode: 'US',
      avatarVariant: 3,
      zoomFactor: 1.0,
      userAgent: USER_AGENT_POOL[2],
      deskPos: { x: 0.21, y: 0.76 },
      sentCount: 0
    },
    {
      id: 'social-gmail-1',
      name: '谷歌邮箱-主号',
      platform: '谷歌邮箱',
      category: 'social',
      url: 'https://accounts.google.com/ServiceLogin?service=mail&continue=https://mail.google.com/mail/',
      badge: '邮',
      color: '#ea4335',
      partition: 'persist:aihub-social-gmail-1',
      status: 'idle',
      region: '自动系统代理',
      countryCode: 'US',
      avatarVariant: 0,
      zoomFactor: 1.0,
      userAgent: USER_AGENT_POOL[0],
      deskPos: { x: 0.27, y: 0.74 },
      sentCount: 0
    },
    {
      id: 'social-xhs-1',
      name: '小红书-主号',
      platform: '小红书',
      category: 'social',
      url: 'https://www.xiaohongshu.com/explore',
      badge: '红',
      color: '#e11d48',
      partition: 'persist:aihub-social-xhs-1',
      status: 'online',
      region: '直连',
      countryCode: 'CN',
      avatarVariant: 1,
      zoomFactor: 1.0,
      userAgent: USER_AGENT_POOL[1],
      deskPos: { x: 0.69, y: 0.42 },
      sentCount: 0
    },
    {
      id: 'social-bili-1',
      name: 'B站-主号',
      platform: 'B站',
      category: 'social',
      url: 'https://passport.bilibili.com/login',
      badge: 'B',
      color: '#ec4899',
      partition: 'persist:aihub-social-bili-1',
      status: 'idle',
      region: '直连',
      countryCode: 'CN',
      avatarVariant: 2,
      zoomFactor: 1.0,
      userAgent: USER_AGENT_POOL[2],
      deskPos: { x: 0.11, y: 0.76 },
      sentCount: 0
    },
    {
      id: 'social-dy-1',
      name: '抖音-热点号',
      platform: '抖音',
      category: 'social',
      url: 'https://www.douyin.com/',
      badge: '抖',
      color: '#18181b',
      partition: 'persist:aihub-social-dy-1',
      status: 'idle',
      region: '直连',
      countryCode: 'CN',
      avatarVariant: 3,
      zoomFactor: 1.0,
      userAgent: USER_AGENT_POOL[3],
      deskPos: { x: 0.16, y: 0.86 },
      sentCount: 0
    },
    {
      id: 'social-tt-1',
      name: '今日头条',
      platform: '今日头条',
      category: 'social',
      url: 'https://www.toutiao.com/',
      badge: '头',
      color: '#dc2626',
      partition: 'persist:aihub-social-tt-1',
      status: 'idle',
      region: '直连',
      countryCode: 'CN',
      avatarVariant: 0,
      zoomFactor: 1.0,
      userAgent: USER_AGENT_POOL[4],
      deskPos: { x: 0.83, y: 0.42 },
      sentCount: 0
    },
    {
      id: 'social-x-1',
      name: 'X-主号',
      platform: 'X (推特)',
      category: 'social',
      url: 'https://x.com/i/flow/login',
      badge: 'X',
      color: '#27272a',
      partition: 'persist:aihub-social-x-1',
      status: 'idle',
      region: '待绑代理',
      countryCode: 'TW',
      avatarVariant: 2,
      zoomFactor: 1.0,
      userAgent: USER_AGENT_POOL[0],
      deskPos: { x: 0.27, y: 0.86 },
      sentCount: 0
    },
    {
      id: 'social-yt-1',
      name: 'YouTube',
      platform: 'YouTube',
      category: 'social',
      url: 'https://accounts.google.com/ServiceLogin?service=youtube&continue=https://www.youtube.com/',
      badge: 'YT',
      color: '#ef4444',
      partition: 'persist:aihub-social-yt-1',
      status: 'idle',
      region: '待绑代理',
      countryCode: 'US',
      avatarVariant: 1,
      zoomFactor: 1.0,
      userAgent: USER_AGENT_POOL[1],
      deskPos: { x: 0.08, y: 0.86 },
      sentCount: 0
    }
  ];
}

export const DOMESTIC_PLATFORMS = new Set([
  'DeepSeek',
  'Kimi',
  '通义千问',
  '豆包',
  '小红书',
  'B站',
  '抖音',
  '今日头条'
]);

export function isDomesticAccount(platform: string, url?: string): boolean {
  if (DOMESTIC_PLATFORMS.has(platform)) return true;
  if (url && /\.(cn|deepseek\.com|doubao\.com|xiaohongshu\.com|bilibili\.com|douyin\.com|toutiao\.com|baidu\.com|qq\.com|weibo\.com|zhihu\.com)(\/|$)/i.test(url)) {
    return true;
  }
  return false;
}

export function createInitialProxies(): ProxyNode[] {
  return [
    {
      id: 'proxy-system',
      label: '跟随本机系统代理（海外站点推荐）',
      protocol: 'direct',
      proxyUrl: 'system://',
      region: '自动跟随系统代理',
      countryCode: 'SYS',
      status: 'good',
      source: 'manual'
    },
    {
      id: 'proxy-direct',
      label: '本地网络直连（国内站点专用，不走代理）',
      protocol: 'direct',
      proxyUrl: 'direct://',
      region: '本地网络直连',
      countryCode: 'CN',
      status: 'good',
      source: 'manual'
    }
  ];
}

export function createInitialCanvas(): { nodes: CanvasNode[]; edges: CanvasEdge[] } {
  return {
    nodes: [
      {
        id: 'node-1',
        title: '① 热点选题拆解',
        role: '主控规划',
        accountId: 'muse-1',
        prompt: '请根据今日科技与 AI 领域最新热点，提炼 5 个最容易引发讨论的短视频选题，并按传播潜力排序。',
        x: 60,
        y: 120,
        color: '#c0392b',
        status: 'ready'
      },
      {
        id: 'node-2',
        title: '② 60秒口播分镜脚本',
        role: '脚本撰写',
        accountId: 'muse-2',
        prompt: '把选定的热点改写成 60 秒高完播率短视频口播稿，包含前 3 秒强痛点钩子和分段画面提示。',
        x: 370,
        y: 55,
        color: '#2563eb',
        status: 'ready'
      },
      {
        id: 'node-3',
        title: '③ 小红书图文爆款改写',
        role: '图文运营',
        accountId: 'muse-3',
        prompt: '把同一主题改写成小红书干货图文：5 个备选封面大字标题 + 简短正文 + 8 个精准流量标签。',
        x: 370,
        y: 240,
        color: '#7c3aed',
        status: 'ready'
      },
      {
        id: 'node-4',
        title: '④ 封面视觉提示词',
        role: '配图设计',
        accountId: 'muse-4',
        prompt: '为这篇内容设计 3 套高点击率封面画面构图方案，并给出可直接生图的详细画面描述。',
        x: 690,
        y: 145,
        color: '#15803d',
        status: 'ready'
      }
    ],
    edges: [
      { id: 'e-1', from: 'node-1', to: 'node-2' },
      { id: 'e-2', from: 'node-1', to: 'node-3' },
      { id: 'e-3', from: 'node-2', to: 'node-4' },
      { id: 'e-4', from: 'node-3', to: 'node-4' }
    ]
  };
}

export function createInitialNotes(): NoteItem[] {
  return [
    {
      id: 'note-manual',
      title: '📘 千机阁 · 官方详细使用说明书',
      updatedAt: 'v2.0.7 官方手册',
      content: `欢迎使用 千机阁 (QianJi Studio) v2.0.7 · 跨平台多 AI 独立隔离协作工作室！

【1. 谷歌全家桶（Gmail / Gemini / YouTube）登录与 AI 自动切内嵌】
• 谷歌邮箱（Gmail）等非 AI 谷歌系：点开即自动进入「零延迟正版 Chrome 融合窗」，带谷歌官方签名 100% 绿灯秒登、每号独立目录绝不串号、切号/开弹窗/最小化自动隐身。
• Gemini 等 AI 账号（两种用法任选）：
  ① 直接在融合窗输密码秒登即用；
  ② 想让 Gemini 彻底变回千机阁原生内嵌对话框（解锁群聊全自动派活 + 4 屏对比 + 自动中文）：在已登录 Gemini 的电脑浏览器按 F12 → 网络（Network）→ 刷新页面 → 右键任意请求「复制为 cURL」→ 回千机阁点顶栏「Cookie」选该 Gemini 账号粘贴导入。导入后千机阁会自动关闭它的 Chrome 融合窗并永久切回原生内嵌对话框！
• 融合窗翻译技巧：谷歌系可在 Google 账号设置语言为「简体中文」；其他英文网页在融合窗空白处右键 →「翻译成中文(简体)」即可用 Chrome 官方翻译且零乱码。

【2. 一号一隔离、全平台真实头像昵称直读与自定义网站】
• 每个账号独享独立 Partition 缓存、Cookie、指纹与代理通道，几十个号同时开零串号。
• 抖音（含创作者中心）、B站、小红书、ChatGPT、今日头条支持同源登录资料直读，登录后自动精准同步真实头像与昵称；未登录账号绝不误抓封面图。
• 底层已自动屏蔽抖音/小红书等网页的 bitbrowser:// 等私有协议探测，彻底告别 Windows 商店烦人弹窗。
• 点左侧「+」输入任意网址并点「拉取图标」，可自动抓官网高清图标加入左侧导航栏。

【3. 单窗口 1 秒配网 & 内置 sing-box 多国分流】
• 3 个单窗口独立配网快捷入口：点左侧账号卡片地区名（或悬停「配网」）、点窗口顶栏左上角「🛡️」盾牌、或点顶部状态栏代理胶囊。
• 支持 HTTP / SOCKS5 / HTTPS 及静态住宅 IP 四段式（IP:端口:账号:密码）；国内站点默认本地直连，海外站点默认跟随系统代理；在「代理池」粘贴订阅链接可一键启动内置 sing-box 映射多国独立端口。

【4. Muse 真实额度 1 秒自动同步 & 连接器弹窗放行】
• 在已登录 Muse 窗口左下角点开「设置 → 通用 → 使用情况」，1~2 秒内自动精准同步免费版可用百分比、额外剩余词元与重置日期。
• Muse 连接器（Stripe Link 等）与全平台 OAuth 授权弹窗已全面放行，同隔离分区弹出授权并自动回传对话。

【5. 智能建群、宽屏左右平移、2D 赛博办公室与创作工作台】
• 进入「群聊 → 智能建群」按需求自动匹配模型建群，双击群名原地改名，支持 4 种协作模式与「一键汇总回复」；
• 宽屏页面（如抖音创作者中心）支持：按住 Shift+滚轮左右平移、子页顶栏 ←/→ 按钮与独立缩放、以及点击工作台左上角图标一键「收起/展开左侧账号列」（+254px 宽屏视野）；
• 「2D 赛博办公室」实时展示全员摸鱼/打工剧场与延迟看板；「创作工作台」内置 6 模式可视化创作流；右上角提供 8 款高定明暗主题。

【6. 无感在线自动更新 & 本地隐私安全】
• 点顶栏「工具箱 → 检查软件更新」或重启自动弹窗即可带实时进度条一键覆盖升级，永久锁定统一数据目录，100% 保留所有登录态、账号与设置！
• 如需本地电脑远程控制服务，推荐搭配开源项目 MuseLink：https://github.com/Aenvo/MuseLink`
    },
    {
      id: 'note-workflow',
      title: '📝 今日矩阵运营工作流',
      updatedAt: '刚刚创建',
      content: `1. 主控号整理今日热点选题，每行输出 1 条独立创作指令\n2. 粘贴到右侧拆单台，按行派发给 Muse-2 / Muse-3 / Muse-4 同时生产\n3. 底部 Dock 拉出小红书 / B站 / 抖音浮窗同步浏览与发布`
    }
  ];
}

export function createInitialMetrics(): MetricBucket[] {
  const hours = ['08:00', '10:00', '12:00', '14:00', '16:00', '18:00', '20:00', '22:00'];
  return hours.map((hour, idx) => ({
    hour,
    dispatches: [6, 12, 9, 18, 24, 15, 29, 14][idx],
    checks: [14, 22, 16, 28, 34, 20, 38, 19][idx],
    avgLatency: [142, 128, 165, 118, 112, 148, 124, 115][idx],
    activeAccounts: [3, 6, 5, 8, 10, 7, 11, 6][idx]
  }));
}

export function createDefaultState(): PersistedAppState {
  const canvas = createInitialCanvas();
  return {
    version: 7,
    theme: 'system',
    layoutMode: 'tile-1',
    globalZoom: 1.0,
    accounts: createInitialAccounts(),
    proxies: createInitialProxies(),
    openAccountIds: ['muse-1', 'deepseek-1', 'social-xhs-1'],
    dispatchedAccountIds: [],
    dispatchLogs: [],
    batchTasks: [
      {
        id: 'bt-demo-1',
        title: '早间热点选题梳理',
        accountId: 'muse-1',
        prompt: '帮我提炼今天 AI 与科技领域的 5 个高讨论度选题，按爆款潜力排序。',
        delaySec: 3,
        status: 'pending'
      },
      {
        id: 'bt-demo-2',
        title: '小红书图文爆款改写',
        accountId: 'deepseek-1',
        prompt: '把最新 AI 提效工具案例改写成一篇小红书爆款图文（含 5 个封面大字标题与 8 个标签）。',
        delaySec: 3,
        status: 'pending'
      }
    ],
    approvals: [],
    extraSkillDirs: [],
    canvasNodes: canvas.nodes,
    canvasEdges: canvas.edges,
    notes: createInitialNotes(),
    metrics: createInitialMetrics()
  };
}
