import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Send,
  Settings2,
  Sparkles,
  Trash2,
  Zap
} from 'lucide-react';
import { AccountApiConfig, AccountItem, AiApiProvider, ProtocolMessage } from '../types';
import { PlatformIcon } from './PlatformIcon';
import { WebviewHandle } from './WorkspaceArea';

export interface PlatformApiPreset {
  provider: AiApiProvider;
  baseUrl: string;
  defaultModel: string;
  models: string[];
  keyUrl: string;
  keyHint: string;
  label: string;
}

export function getPlatformApiPreset(platform: string): PlatformApiPreset {
  const p = (platform || '').toLowerCase();
  if (p.includes('gemini')) {
    return {
      provider: 'gemini',
      baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
      defaultModel: 'gemini-3.5-flash-lite',
      models: ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-3.8-flash', 'gemini-4-hydrogen', 'gemini-4-carbon', 'gemini-4-neon'],
      keyUrl: 'https://aistudio.google.com/apikey',
      keyHint: '以 AIza 开头的 Google AI Studio 官方密钥（可免费申请）',
      label: 'Google Gemini 官方直连'
    };
  }
  if (p.includes('deepseek')) {
    return {
      provider: 'openai',
      baseUrl: 'https://api.deepseek.com/v1',
      defaultModel: 'deepseek-chat',
      models: ['deepseek-chat', 'deepseek-reasoner'],
      keyUrl: 'https://platform.deepseek.com/api_keys',
      keyHint: '以 sk- 开头的 DeepSeek 官方 API Key',
      label: 'DeepSeek 官方直连'
    };
  }
  if (p.includes('chatgpt') || p.includes('openai')) {
    return {
      provider: 'openai',
      baseUrl: 'https://api.openai.com/v1',
      defaultModel: 'gpt-4o-mini',
      models: ['gpt-4o-mini', 'gpt-4o', 'o3-mini'],
      keyUrl: 'https://platform.openai.com/api-keys',
      keyHint: '以 sk- 开头的 OpenAI 官方密钥（也支持任意兼容中转地址）',
      label: 'OpenAI 官方直连'
    };
  }
  if (p.includes('claude')) {
    return {
      provider: 'anthropic',
      baseUrl: 'https://api.anthropic.com/v1',
      defaultModel: 'claude-3-7-sonnet-latest',
      models: ['claude-3-7-sonnet-latest', 'claude-3-5-haiku-latest'],
      keyUrl: 'https://console.anthropic.com/settings/keys',
      keyHint: '以 sk-ant- 开头的 Anthropic 官方 API Key',
      label: 'Anthropic Claude 官方直连'
    };
  }
  if (p.includes('grok')) {
    return {
      provider: 'openai',
      baseUrl: 'https://api.x.ai/v1',
      defaultModel: 'grok-3-mini',
      models: ['grok-3-mini', 'grok-2-latest'],
      keyUrl: 'https://console.x.ai/',
      keyHint: '以 xai- 开头的 xAI 官方 API Key',
      label: 'xAI Grok 官方直连'
    };
  }
  if (p.includes('kimi')) {
    return {
      provider: 'openai',
      baseUrl: 'https://api.moonshot.cn/v1',
      defaultModel: 'moonshot-v1-8k',
      models: ['moonshot-v1-8k', 'moonshot-v1-32k', 'moonshot-v1-128k'],
      keyUrl: 'https://platform.moonshot.cn/console/api-keys',
      keyHint: '以 sk- 开头的月之暗面 Moonshot 官方 API Key',
      label: 'Kimi 官方直连'
    };
  }
  if (p.includes('豆包')) {
    return {
      provider: 'openai',
      baseUrl: 'https://ark.cn-beijing.volces.com/api/v3',
      defaultModel: 'doubao-1-5-pro-32k-250115',
      models: ['doubao-1-5-pro-32k-250115', 'doubao-1-5-lite-32k-250115'],
      keyUrl: 'https://console.volcengine.com/ark/region:ark+cn-beijing/apiKey',
      keyHint: '火山方舟官方 API Key（模型栏可填官方模型名或接入点 ID）',
      label: '火山方舟 · 豆包官方直连'
    };
  }
  if (p.includes('通义')) {
    return {
      provider: 'openai',
      baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
      defaultModel: 'qwen-plus',
      models: ['qwen-plus', 'qwen-max', 'qwen-turbo'],
      keyUrl: 'https://bailian.console.aliyun.com/',
      keyHint: '以 sk- 开头的阿里云百炼官方 API Key',
      label: '阿里云百炼 · 通义千问直连'
    };
  }
  return {
    provider: 'openai',
    baseUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-4o-mini',
    models: ['gpt-4o-mini', 'deepseek-chat', 'gemini-4-hydrogen'],
    keyUrl: 'https://aistudio.google.com/apikey',
    keyHint: '兼容任意 OpenAI / Gemini / Anthropic 格式官方接口或本地 Ollama',
    label: '通用官方协议直连'
  };
}

function detectApiKeyFromClipboard(text: string): { key: string; hintProvider?: AiApiProvider } | null {
  const s = (text || '').trim();
  if (!s || s.length < 18 || s.length > 180 || /\s/.test(s)) return null;
  if (/^AIza[0-9A-Za-z_-]{20,}$/.test(s)) return { key: s, hintProvider: 'gemini' };
  if (/^sk-ant-[0-9A-Za-z_-]{20,}$/.test(s)) return { key: s, hintProvider: 'anthropic' };
  if (/^(sk-|xai-)[0-9A-Za-z_-]{18,}$/.test(s)) return { key: s, hintProvider: 'openai' };
  return null;
}

interface Props {
  account: AccountItem;
  onUpdateApiConfig: (config: AccountApiConfig) => void;
  onUpdateMessages: (messages: ProtocolMessage[]) => void;
  onSwitchToWeb: () => void;
  onNotify?: (msg: string) => void;
  onRegisterHandle: (accountId: string, handle: WebviewHandle | null) => void;
}

export const ProtocolChatPane: React.FC<Props> = ({
  account,
  onUpdateApiConfig,
  onUpdateMessages,
  onSwitchToWeb,
  onNotify,
  onRegisterHandle
}) => {
  const preset = useMemo(() => getPlatformApiPreset(account.platform), [account.platform]);

  const effectiveConfig: AccountApiConfig = useMemo(
    () => ({
      provider: account.apiConfig?.provider || preset.provider,
      baseUrl: account.apiConfig?.baseUrl || preset.baseUrl,
      apiKey: account.apiConfig?.apiKey || '',
      model: account.apiConfig?.model || preset.defaultModel,
      systemPrompt: account.apiConfig?.systemPrompt || ''
    }),
    [account.apiConfig, preset]
  );

  const [draft, setDraft] = useState<AccountApiConfig>(effectiveConfig);
  const [showConfig, setShowConfig] = useState<boolean>(!effectiveConfig.apiKey);
  const [showKey, setShowKey] = useState(false);
  const [inputText, setInputText] = useState('');
  const [sending, setSending] = useState(false);
  const [testing, setTesting] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [clipKeyCandidate, setClipKeyCandidate] = useState<{ key: string; hintProvider?: AiApiProvider } | null>(null);

  const messages = account.protocolMessages || [];
  const messagesRef = useRef<ProtocolMessage[]>(messages);
  messagesRef.current = messages;
  const configRef = useRef<AccountApiConfig>(effectiveConfig);
  configRef.current = effectiveConfig;
  const listEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setDraft(effectiveConfig);
    if (!effectiveConfig.apiKey) setShowConfig(true);
  }, [account.id, effectiveConfig.apiKey, effectiveConfig.baseUrl, effectiveConfig.model, effectiveConfig.provider]);

  useEffect(() => {
    listEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, sending]);

  // 打开配置面板时自动检测剪贴板里的官方 API Key（无需手动粘贴，点一下确认即可直接填入）
  useEffect(() => {
    if (!showConfig || !window.aihub?.readClipboardText) return;
    let active = true;
    window.aihub.readClipboardText().then((res) => {
      if (!active || !res?.ok || !res.text) return;
      const found = detectApiKeyFromClipboard(res.text);
      if (found && found.key !== draft.apiKey) {
        setClipKeyCandidate(found);
      } else {
        setClipKeyCandidate(null);
      }
    });
    return () => {
      active = false;
    };
  }, [showConfig, draft.apiKey]);

  const sendMessageCore = useCallback(
    async (rawText: string, overrideCfg?: AccountApiConfig): Promise<boolean> => {
      const text = rawText.trim();
      if (!text || !window.aihub?.protocolChat) return false;
      const cfg = overrideCfg || configRef.current;
      if (!cfg.apiKey.trim()) {
        setShowConfig(true);
        onNotify?.(`请先为「${account.name}」填写官方 API Key 即可开启 ⚡ 协议直连`);
        return false;
      }

      const nowStr = new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      const userMsg: ProtocolMessage = {
        id: `pm-u-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        role: 'user',
        text,
        time: nowStr
      };

      const historyBefore = messagesRef.current
        .filter((m) => m.role === 'user' || m.role === 'assistant')
        .slice(-16)
        .map((m) => ({ role: m.role as 'user' | 'assistant', content: m.text }));

      const nextList = [...messagesRef.current, userMsg];
      messagesRef.current = nextList;
      onUpdateMessages(nextList);
      setSending(true);

      try {
        const res = await window.aihub.protocolChat({
          partition: account.partition,
          proxyUrl: account.proxyUrl,
          provider: cfg.provider,
          baseUrl: cfg.baseUrl,
          apiKey: cfg.apiKey,
          model: cfg.model,
          systemPrompt: cfg.systemPrompt,
          messages: [...historyBefore, { role: 'user', content: text }]
        });

        const replyTime = new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
        if (res?.ok && res.reply) {
          const aiMsg: ProtocolMessage = {
            id: `pm-a-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
            role: 'assistant',
            text: res.reply,
            time: replyTime,
            latencyMs: res.latencyMs,
            model: cfg.model
          };
          const updated = [...messagesRef.current, aiMsg].slice(-60);
          messagesRef.current = updated;
          onUpdateMessages(updated);
          return true;
        } else {
          const errMsg: ProtocolMessage = {
            id: `pm-e-${Date.now()}`,
            role: 'error',
            text: res?.error || '协议直连调用失败，请检查 API Key、模型 ID 与当前账号代理设置',
            time: replyTime
          };
          const updated = [...messagesRef.current, errMsg].slice(-60);
          messagesRef.current = updated;
          onUpdateMessages(updated);
          return false;
        }
      } finally {
        setSending(false);
      }
    },
    [account.name, account.partition, onUpdateMessages, onNotify]
  );

  // 注册与内嵌浏览器完全一致的句柄：让群聊中心、拆单台、协作流、批次任务、创作工作台 100% 自动派活并拉取最新回复！
  useEffect(() => {
    const handle: WebviewHandle = {
      injectPrompt: async (text) => {
        // 协议模式直接发官方 API，不受网页版 autoSubmit 限制，确保群聊/协作/拆单 100% 必回
        return sendMessageCore(text);
      },
      readQuotaInfo: async () => ({
        loggedIn: Boolean(configRef.current.apiKey),
        remaining: configRef.current.apiKey ? `⚡ ${configRef.current.model}` : '待配 Key'
      }),
      readLatestReply: async () => {
        const list = messagesRef.current;
        for (let i = list.length - 1; i >= 0; i--) {
          if (list[i].role === 'assistant' && list[i].text.trim()) {
            return list[i].text.slice(0, 2000);
          }
        }
        return '';
      },
      reload: () => {
        onNotify?.(`「${account.name}」当前为 ⚡ 官方协议直连模式（零内存占用，无需刷新网页）`);
      },
      openSubpage: (url) => {
        window.aihub?.openExternal(url);
      },
      getWebContentsId: () => null
    };
    onRegisterHandle(account.id, handle);
    return () => onRegisterHandle(account.id, null);
  }, [account.id, account.name, onRegisterHandle, sendMessageCore, onNotify]);

  const handleSaveAndTest = async (customDraft?: AccountApiConfig) => {
    const target = customDraft || draft;
    if (!target.apiKey.trim()) {
      onNotify?.('请先粘贴官方 API Key');
      return;
    }
    onUpdateApiConfig(target);
    configRef.current = target;
    setTesting(true);
    try {
      const res = await window.aihub?.protocolChat?.({
        partition: account.partition,
        provider: target.provider,
        baseUrl: target.baseUrl,
        apiKey: target.apiKey,
        model: target.model,
        messages: [{ role: 'user', content: '你好，请用一句话回复“千机阁协议直连成功”。' }]
      });
      if (res?.ok) {
        onNotify?.(`「${account.name}」官方协议直连测试成功（耗时 ${res.latencyMs || 0}ms），已进入原生对话！`);
        setShowConfig(false);
        setClipKeyCandidate(null);
      } else {
        onNotify?.(res?.error || '连通性测试失败，请检查 Key 与当前窗口代理');
      }
    } finally {
      setTesting(false);
    }
  };

  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        display: 'flex',
        flexDirection: 'column',
        background: 'var(--bg-canvas)',
        minHeight: 0
      }}
    >
      {/* 协议模式顶部操控条 */}
      <div
        style={{
          padding: '7px 12px',
          background: 'var(--bg-panel)',
          borderBottom: '1px solid var(--border)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
          flexShrink: 0,
          flexWrap: 'wrap'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 7, minWidth: 0 }}>
          <span
            className="pill-tag"
            style={{
              background: 'rgba(245, 158, 11, 0.14)',
              color: '#b45309',
              fontWeight: 800,
              fontSize: 11
            }}
          >
            <Zap size={11} /> 官方协议直连 · 零浏览器内存
          </span>
          <span style={{ fontSize: 11.5, color: 'var(--text-secondary)', fontWeight: 600 }}>
            模型：<strong>{effectiveConfig.model}</strong>
          </span>
          {!effectiveConfig.apiKey && (
            <span style={{ fontSize: 11, color: 'var(--warning)', fontWeight: 700 }}>· 尚未配置 API Key</span>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
          <button
            className={`btn btn-sm ${showConfig ? 'btn-primary' : ''}`}
            onClick={() => setShowConfig((v) => !v)}
          >
            <Settings2 size={12} /> {showConfig ? '收起配置' : '配置 Key / 模型'}
          </button>
          {messages.length > 0 && (
            <button
              className="btn btn-sm"
              onClick={() => {
                onUpdateMessages([]);
                onNotify?.(`已清空「${account.name}」协议对话记录`);
              }}
              title="清空当前多轮上下文"
            >
              <Trash2 size={12} /> 清屏
            </button>
          )}
          <button className="btn btn-sm" onClick={onSwitchToWeb} title="切回网页浏览模式">
            切回网页
          </button>
        </div>
      </div>

      {/* 官方 API 配置卡片 */}
      {showConfig && (
        <div
          style={{
            padding: '14px 16px',
            background: 'var(--bg-card)',
            borderBottom: '1px solid var(--border-strong)',
            display: 'flex',
            flexDirection: 'column',
            gap: 10,
            flexShrink: 0
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <PlatformIcon platform={account.platform} size={22} iconUrl={account.iconUrl} fallbackBadge={account.badge} fallbackColor={account.color} />
              <div>
                <div style={{ fontSize: 13, fontWeight: 800 }}>{preset.label}（群聊 100% 全自动收发）</div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                  仅存在你的本机磁盘，自动复用本窗口独立代理，无需导 Cookie、永不被谷歌登录拦截
                </div>
              </div>
            </div>
            <button
              className="btn btn-sm"
              onClick={() => window.aihub?.openExternal(preset.keyUrl)}
              title="打开官方后台获取或查看 API Key"
            >
              <ExternalLink size={11} /> 获取官方 Key
            </button>
          </div>

          {/* 剪贴板自动识别官方 API Key 一键确认条 */}
          {clipKeyCandidate && (
            <div
              style={{
                padding: '8px 11px',
                borderRadius: 9,
                background: 'var(--success-soft)',
                border: '1px solid var(--success)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 10,
                fontSize: 12
              }}
            >
              <span style={{ fontWeight: 700, color: 'var(--success)', display: 'flex', alignItems: 'center', gap: 5 }}>
                <Sparkles size={13} /> 已自动识别你剪贴板里的官方 API Key（{clipKeyCandidate.key.slice(0, 8)}••••{clipKeyCandidate.key.slice(-4)}）
              </span>
              <button
                className="btn btn-primary btn-sm"
                disabled={testing}
                onClick={() => {
                  const next = {
                    ...draft,
                    apiKey: clipKeyCandidate.key,
                    provider: clipKeyCandidate.hintProvider || draft.provider
                  };
                  setDraft(next);
                  handleSaveAndTest(next);
                }}
              >
                <Check size={12} /> 一键确认填入并测速
              </button>
            </div>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: '140px 1fr 1fr', gap: 8 }}>
            <div>
              <div style={{ fontSize: 11, color: 'var(--text-secondary)', marginBottom: 4, fontWeight: 600 }}>协议格式</div>
              <select
                className="select"
                style={{ width: '100%' }}
                value={draft.provider}
                onChange={(e) => setDraft((p) => ({ ...p, provider: e.target.value as AiApiProvider }))}
              >
                <option value="gemini">Google Gemini 官方</option>
                <option value="openai">OpenAI / 通用兼容</option>
                <option value="anthropic">Claude Anthropic 官方</option>
              </select>
            </div>
            <div>
              <div style={{ fontSize: 11, color: 'var(--text-secondary)', marginBottom: 4, fontWeight: 600 }}>接口地址 (Base URL)</div>
              <input
                className="input"
                value={draft.baseUrl}
                onChange={(e) => setDraft((p) => ({ ...p, baseUrl: e.target.value }))}
                placeholder={preset.baseUrl}
              />
            </div>
            <div>
              <div style={{ fontSize: 11, color: 'var(--text-secondary)', marginBottom: 4, fontWeight: 600 }}>模型 ID</div>
              <input
                className="input"
                value={draft.model}
                onChange={(e) => setDraft((p) => ({ ...p, model: e.target.value }))}
                placeholder={preset.defaultModel}
              />
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>推荐模型快选：</span>
            {preset.models.map((m) => (
              <button
                key={m}
                type="button"
                className="pill-tag"
                onClick={() => setDraft((p) => ({ ...p, model: m }))}
                style={{
                  cursor: 'pointer',
                  background: draft.model === m ? 'var(--accent-soft)' : 'var(--bg-panel-2)',
                  color: draft.model === m ? 'var(--accent)' : 'var(--text-secondary)',
                  fontWeight: draft.model === m ? 700 : 500
                }}
              >
                {m}
              </button>
            ))}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1.3fr 1fr', gap: 8 }}>
            <div>
              <div style={{ fontSize: 11, color: 'var(--text-secondary)', marginBottom: 4, fontWeight: 600 }}>
                <KeyRound size={11} style={{ marginRight: 3, verticalAlign: '-1px' }} />
                官方 API Key
              </div>
              <div style={{ display: 'flex', gap: 5 }}>
                <input
                  className="input"
                  style={{ flex: 1 }}
                  type={showKey ? 'text' : 'password'}
                  value={draft.apiKey}
                  onChange={(e) => setDraft((p) => ({ ...p, apiKey: e.target.value }))}
                  placeholder={preset.keyHint}
                />
                <button className="btn btn-sm" onClick={() => setShowKey((v) => !v)} title={showKey ? '隐藏密钥' : '显示密钥'}>
                  {showKey ? <EyeOff size={13} /> : <Eye size={13} />}
                </button>
              </div>
            </div>
            <div>
              <div style={{ fontSize: 11, color: 'var(--text-secondary)', marginBottom: 4, fontWeight: 600 }}>专属人设 / 系统提示词（可选）</div>
              <input
                className="input"
                value={draft.systemPrompt || ''}
                onChange={(e) => setDraft((p) => ({ ...p, systemPrompt: e.target.value }))}
                placeholder="例如：你是资深跨境电商爆款文案总监，全部用简体中文回复"
              />
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button
              className="btn btn-sm"
              onClick={() => {
                onUpdateApiConfig(draft);
                configRef.current = draft;
                if (draft.apiKey.trim()) setShowConfig(false);
                onNotify?.(`已保存「${account.name}」的官方协议配置`);
              }}
            >
              仅保存配置
            </button>
            <button className="btn btn-primary btn-sm" disabled={testing} onClick={() => handleSaveAndTest()}>
              {testing ? <Loader2 size={12} className="spin" /> : <Zap size={12} />}
              {testing ? '正在实测官方通道...' : '保存并实测连通性'}
            </button>
          </div>
        </div>
      )}

      {/* 原生对话消息流 */}
      <div
        style={{
          flex: 1,
          overflowY: 'auto',
          padding: '16px 18px 80px',
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
          minHeight: 0
        }}
      >
        {messages.length === 0 ? (
          <div
            style={{
              margin: 'auto',
              maxWidth: 460,
              textAlign: 'center',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: 10,
              color: 'var(--text-secondary)',
              padding: '24px 12px'
            }}
          >
            <PlatformIcon platform={account.platform} size={44} iconUrl={account.iconUrl} fallbackBadge={account.badge} fallbackColor={account.color} />
            <div style={{ fontSize: 15, fontWeight: 800, color: 'var(--text-primary)' }}>
              {account.name} · 官方协议直连就绪
            </div>
            <div style={{ fontSize: 12, lineHeight: 1.7 }}>
              当前采用 <strong>{preset.label}</strong>，不开启浏览器网页内核，几乎 <strong>0 内存占用</strong>，且在顶部 <strong>「群聊」</strong>、右侧 <strong>「拆单台」</strong> 与 <strong>「协作流」</strong> 中 100% 全自动收发与汇总回复！
            </div>
          </div>
        ) : (
          messages.map((m) => {
            const isUser = m.role === 'user';
            const isErr = m.role === 'error';
            return (
              <div
                key={m.id}
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: isUser ? 'flex-end' : 'flex-start',
                  gap: 4
                }}
              >
                <div style={{ fontSize: 10.5, color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span>{isUser ? '我' : isErr ? '通道提示' : `${account.name}${m.model ? ` · ${m.model}` : ''}`}</span>
                  <span>{m.time}</span>
                  {typeof m.latencyMs === 'number' && (
                    <span style={{ color: 'var(--success)', fontWeight: 700 }}>⚡ {(m.latencyMs / 1000).toFixed(1)}s</span>
                  )}
                </div>
                <div
                  style={{
                    maxWidth: '84%',
                    padding: '10px 13px',
                    borderRadius: isUser ? '13px 13px 4px 13px' : '13px 13px 13px 4px',
                    background: isUser
                      ? 'var(--accent)'
                      : isErr
                        ? 'rgba(220, 38, 38, 0.1)'
                        : 'var(--bg-card)',
                    color: isUser ? '#fff' : isErr ? 'var(--danger)' : 'var(--text-primary)',
                    border: isUser ? 'none' : `1px solid ${isErr ? 'var(--danger)' : 'var(--border)'}`,
                    fontSize: 13,
                    lineHeight: 1.7,
                    whiteSpace: 'pre-wrap',
                    wordBreak: 'break-word',
                    boxShadow: 'var(--shadow-sm)',
                    position: 'relative'
                  }}
                >
                  {m.text}
                  {!isUser && !isErr && (
                    <div style={{ marginTop: 6, display: 'flex', justifyContent: 'flex-end' }}>
                      <button
                        className="mini-icon-btn"
                        style={{ width: 'auto', padding: '2px 7px', fontSize: 10.5, gap: 4 }}
                        onClick={() => {
                          window.aihub?.copyText(m.text);
                          setCopiedId(m.id);
                          setTimeout(() => setCopiedId((cur) => (cur === m.id ? null : cur)), 1400);
                        }}
                      >
                        {copiedId === m.id ? <Check size={11} color="var(--success)" /> : <Copy size={11} />}
                        {copiedId === m.id ? '已复制' : '复制'}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}

        {sending && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: 'var(--accent)', padding: '6px 2px' }}>
            <Loader2 size={14} className="spin" />
            <span>⚡ 正在通过 {preset.label} 极速生成回复...</span>
          </div>
        )}
        <div ref={listEndRef} />
      </div>

      {/* 底部输入栏 */}
      <div
        style={{
          padding: '10px 14px',
          background: 'var(--bg-panel)',
          borderTop: '1px solid var(--border)',
          display: 'flex',
          alignItems: 'flex-end',
          gap: 8,
          flexShrink: 0
        }}
      >
        <textarea
          className="textarea"
          rows={2}
          style={{ flex: 1, minHeight: 42, maxHeight: 130, resize: 'none', fontSize: 13 }}
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              if (!sending && inputText.trim()) {
                const msg = inputText;
                setInputText('');
                sendMessageCore(msg);
              }
            }
          }}
          placeholder={`直接给 ${account.name} 发消息（Enter 发送，Shift+Enter 换行）...`}
        />
        <button
          className="btn btn-primary"
          style={{ height: 42, padding: '0 16px', flexShrink: 0 }}
          disabled={sending || !inputText.trim()}
          onClick={() => {
            const msg = inputText;
            setInputText('');
            sendMessageCore(msg);
          }}
        >
          <Send size={14} /> 发送
        </button>
      </div>
    </div>
  );
};
