export type ThemeId =
  | 'system'
  | 'ivory-light'
  | 'nordic-mist'
  | 'celadon-tea'
  | 'obsidian-dark'
  | 'midnight-slate'
  | 'liquid-glass'
  | 'eye-green'
  | 'liquid-glacier'
  | 'liquid-aqua'
  | 'liquid-porcelain'
  | 'liquid-obsidian'
  | 'liquid-carbon'
  | 'liquid-solar';

export type ResolvedColorMode = 'light' | 'dark';

export type NavTab =
  | 'workspace'
  | 'office'
  | 'overview'
  | 'groupchat'
  | 'collaboration'
  | 'batch'
  | 'analytics'
  | 'approval'
  | 'proxy'
  | 'notebook'
  | 'canvas';

export type LayoutMode = 'tile-1' | 'tile-2' | 'tile-3' | 'tile-4' | 'free';

export type AccountCategory = 'ai' | 'social' | 'custom';

export type AiApiProvider = 'gemini' | 'openai' | 'anthropic';

export interface ProtocolMessage {
  id: string;
  role: 'user' | 'assistant' | 'error';
  text: string;
  time: string;
  latencyMs?: number;
  model?: string;
}

export interface AccountApiConfig {
  provider: AiApiProvider;
  baseUrl: string;
  apiKey: string;
  model: string;
  systemPrompt?: string;
}

export interface AccountItem {
  id: string;
  name: string;
  platform: string;
  category: AccountCategory;
  url: string;
  badge: string;
  color: string;
  iconUrl?: string;
  avatarUrl?: string;
  isMaster?: boolean;
  partition: string;
  status: 'online' | 'idle' | 'error';
  proxyNodeId?: string;
  proxyUrl?: string;
  ip?: string;
  region?: string;
  countryCode?: string;
  latency?: number;
  lastCheckedAt?: number;
  userAgent?: string;
  note?: string;
  zoomFactor?: number;
  avatarVariant?: number;
  deskPos?: { x: number; y: number };
  sentCount?: number;
  quotaPercent?: number;
  quotaRemaining?: string;
  quotaResetAt?: string;
  quotaSyncedAt?: string;
  preferDockedChrome?: boolean;
  connMode?: 'web' | 'protocol';
  apiConfig?: AccountApiConfig;
  protocolMessages?: ProtocolMessage[];
  unreadCount?: number;
  unreadPreview?: string;
}

export interface ProxyNode {
  id: string;
  label: string;
  protocol: 'http' | 'https' | 'socks5' | 'vless' | 'vmess' | 'ss' | 'trojan' | 'direct';
  proxyUrl: string;
  region: string;
  countryCode: string;
  latency?: number;
  status: 'good' | 'slow' | 'error' | 'untested';
  source: 'manual' | 'port-range' | 'subscription';
}

export interface SkillItem {
  id: string;
  name: string;
  description: string;
  filePath: string;
  sourceLabel: string;
  content: string;
  updatedAt: number;
}

export interface DispatchLog {
  id: string;
  time: string;
  accountId: string;
  accountName: string;
  prompt: string;
  status: 'sent' | 'copied' | 'failed';
  detail: string;
}

export interface CanvasNode {
  id: string;
  title: string;
  role: string;
  accountId: string;
  prompt: string;
  x: number;
  y: number;
  color: string;
  status: 'ready' | 'running' | 'done';
}

export interface CanvasEdge {
  id: string;
  from: string;
  to: string;
}

export interface NoteItem {
  id: string;
  title: string;
  updatedAt: string;
  content: string;
}

export interface MetricBucket {
  hour: string;
  dispatches: number;
  checks: number;
  avgLatency: number;
  activeAccounts: number;
}

export interface DetectedApp {
  id: string;
  name: string;
  short: string;
  color: string;
  execPath: string;
  installed: boolean;
}

export interface BatchTaskItem {
  id: string;
  title: string;
  accountId: string;
  prompt: string;
  delaySec: number;
  status: 'pending' | 'running' | 'done';
  lastRunAt?: string;
}

export interface ApprovalItem {
  id: string;
  title: string;
  detail: string;
  time: string;
  status: 'pending' | 'approved' | 'rejected';
}

export interface GroupChatMessage {
  id: string;
  senderType: 'user' | 'agent' | 'system';
  senderName: string;
  accountId?: string;
  platform?: string;
  time: string;
  text: string;
  modeTag?: string;
}

export interface ChatGroupItem {
  id: string;
  name: string;
  scenario: string;
  demand: string;
  mode: 'parallel' | 'review' | 'relay' | 'commander';
  memberIds: string[];
  createdAt: string;
  messages: GroupChatMessage[];
}

export interface PersistedAppState {
  version: number;
  theme: ThemeId;
  layoutMode: LayoutMode;
  globalZoom: number;
  accounts: AccountItem[];
  proxies: ProxyNode[];
  openAccountIds: string[];
  dispatchedAccountIds: string[];
  dispatchLogs: DispatchLog[];
  chatGroups?: ChatGroupItem[];
  batchTasks: BatchTaskItem[];
  approvals: ApprovalItem[];
  extraSkillDirs: string[];
  pinnedPlatforms?: string[];
  platformOrder?: string[];
  ignoredUpdateVersion?: string;
  canvasNodes: CanvasNode[];
  canvasEdges: CanvasEdge[];
  notes: NoteItem[];
  metrics: MetricBucket[];
}

export interface SingBoxMapping {
  nodeId: string;
  label: string;
  countryCode: string;
  region: string;
  localPort: number;
  localProxyUrl: string;
}

export interface SingBoxStatus {
  installed: boolean;
  running: boolean;
  binPath: string;
  mappings: SingBoxMapping[];
  lastError: string;
  logs: string[];
}

export interface FingerprintProfile {
  partition: string;
  countryCode: string;
  timezone: string;
  tzOffset: number;
  lang: string;
  languages: string[];
  acceptLanguage: string;
  hardwareConcurrency: number;
  deviceMemory: number;
  canvasNoiseSeed: number;
  webrtcProtected: boolean;
}

export interface McpStatus {
  running: boolean;
  port: number;
  endpoint: string;
  token: string;
}

export interface AihubBridge {
  windowControl: (action: 'minimize' | 'maximize' | 'close') => Promise<void>;
  openDetachedWindow: (params: { tab: NavTab; title: string }) => Promise<{ ok: boolean }>;
  onWindowMaximized: (cb: (isMax: boolean) => void) => () => void;
  onWindowBoundsChanged?: (cb: () => void) => () => void;
  onWebviewOpenSubpage: (cb: (payload: { webContentsId: number; url: string }) => void) => () => void;
  onGoogleAuthDetected?: (cb: (payload: { webContentsId: number; url: string }) => void) => () => void;
  onMcpCommand: (cb: (payload: { action: string; accountId?: string; prompt?: string; autoSubmit?: boolean }) => void) => () => void;
  onStateSynced: (cb: (payload: PersistedAppState) => void) => () => void;
  inspectFingerprints: () => Promise<{ ok: boolean; fingerprints: Record<string, FingerprintProfile> }>;
  singboxStatus: () => Promise<SingBoxStatus>;
  singboxStart: (params: { nodes: ProxyNode[]; startPort?: number }) => Promise<{ ok: boolean; error?: string; mappings?: SingBoxMapping[]; status: SingBoxStatus }>;
  singboxStop: () => Promise<{ ok: boolean; status: SingBoxStatus }>;
  mcpStatus: () => Promise<McpStatus>;
  mcpStart: (params?: { port?: number }) => Promise<{ ok: boolean; error?: string; status: McpStatus }>;
  mcpStop: () => Promise<{ ok: boolean; status: McpStatus }>;
  getMeta: () => Promise<{
    userDataDir: string;
    builtinSkillsDir: string;
    userSkillsDir: string;
    webviewPreloadUrl: string;
    version: string;
  }>;
  loadState: () => Promise<PersistedAppState | null>;
  saveState: (payload: PersistedAppState) => Promise<{ ok: boolean; savedAt: number }>;
  exportBackup: (payload: PersistedAppState) => Promise<{ ok?: boolean; canceled?: boolean; filePath?: string }>;
  importBackup: () => Promise<{ ok?: boolean; canceled?: boolean; data?: PersistedAppState; filePath?: string }>;
  applyProxy: (params: {
    partition: string;
    proxyUrl?: string;
    userAgent?: string;
    countryCode?: string;
  }) => Promise<{ ok: boolean; mode: string; proxyRules: string }>;
  detectLocalPorts: () => Promise<{
    ok: boolean;
    ports: { port: number; protocol: 'http' | 'socks5'; label: string; proxyUrl: string }[];
  }>;
  checkLocalProxyAlive: (params: { proxyUrl: string }) => Promise<{ alive: boolean }>;
  testAccountProxy: (params: {
    partition: string;
    proxyUrl?: string;
  }) => Promise<{
    ok: boolean;
    ip?: string;
    countryCode?: string;
    region?: string;
    latency?: number;
    error?: string;
  }>;
  clearAccountStorage: (params: { partition: string }) => Promise<{ ok: boolean }>;
  fetchSubscription: (params: { url: string }) => Promise<{ ok: boolean; lines?: string[]; error?: string }>;
  getCookies: (params: { partition: string; url?: string }) => Promise<{ ok: boolean; cookies: any[] }>;
  setCookies: (params: { partition: string; cookies: any[] }) => Promise<{ ok: boolean; success: number; failed: number }>;
  clearCookies: (params: { partition: string }) => Promise<{ ok: boolean }>;
  scanSkills: (params?: { extraDirs?: string[] }) => Promise<{ ok: boolean; skills: SkillItem[] }>;
  saveSkill: (params: { slug?: string; name: string; description: string; body: string }) => Promise<{ ok: boolean; filePath: string }>;
  fetchGithubSkill: (params: { url: string }) => Promise<{ ok: boolean; error?: string; skill?: SkillItem }>;
  pickSkillDir: () => Promise<{ ok?: boolean; canceled?: boolean; dir?: string }>;
  detectApps: () => Promise<{ apps: DetectedApp[]; detectedSkillDirs: string[] }>;
  launchApp: (params: { execPath: string }) => Promise<{ ok: boolean; error?: string }>;
  openPath: (targetPath: string) => Promise<{ ok: boolean }>;
  openExternal: (url: string) => Promise<{ ok: boolean }>;
  openInIsolatedChrome: (params: {
    accountId: string;
    url: string;
    proxyUrl?: string;
    prewarm?: boolean;
    force?: boolean;
    bounds?: { left?: number; top?: number; x?: number; y?: number; width: number; height: number };
  }) => Promise<{
    ok: boolean;
    browserName?: string;
    profileDir?: string;
    docked?: boolean;
    reused?: boolean;
    pending?: boolean;
    prewarmed?: boolean;
    fallback?: boolean;
    error?: string;
  }>;
  syncDockedChrome?: (params: {
    accountId: string;
    visible: boolean;
    bounds?: { left?: number; top?: number; x?: number; y?: number; width: number; height: number };
    activate?: boolean;
  }) => Promise<{ ok: boolean }>;
  hideAllDockedChrome?: () => Promise<{ ok: boolean }>;
  closeDockedChrome?: (params: { accountId: string }) => Promise<{ ok: boolean }>;
  protocolChat?: (params: {
    partition?: string;
    proxyUrl?: string;
    provider: AiApiProvider;
    baseUrl: string;
    apiKey: string;
    model: string;
    systemPrompt?: string;
    messages: { role: 'user' | 'assistant'; content: string }[];
  }) => Promise<{
    ok: boolean;
    reply?: string;
    latencyMs?: number;
    error?: string;
  }>;
  copyText: (text: string) => Promise<{ ok: boolean }>;
  readClipboardText?: () => Promise<{ ok: boolean; text: string }>;
  fetchSiteMeta: (params: { url: string }) => Promise<{
    ok: boolean;
    url?: string;
    name?: string;
    iconUrl?: string;
    badge?: string;
    error?: string;
  }>;
  captureWebview: (params: { webContentsId: number }) => Promise<{ ok: boolean; width?: number; height?: number; error?: string }>;
  getSystemMemory: () => Promise<{ ok: boolean; memoryMB: number; processCount: number }>;
  createDesktopShortcut: () => Promise<{ ok: boolean; lnkPath?: string; error?: string }>;
  translateText: (params: { text: string; from?: string; to?: string }) => Promise<{
    ok: boolean;
    translated?: string;
    error?: string;
  }>;
  translateBatch: (params: { texts: string[]; to?: string }) => Promise<{
    ok: boolean;
    translated: string[];
    error?: string;
  }>;
  fetchAvatarDataUrl: (params: {
    partition?: string;
    url?: string;
    webContentsId?: number;
    rect?: { x: number; y: number; width: number; height: number };
  }) => Promise<{ ok: boolean; dataUrl?: string }>;
  checkUpdate: () => Promise<{
    ok: boolean;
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
  }>;
  downloadAndInstallUpdate: (params: { url: string; version?: string }) => Promise<{
    ok: boolean;
    filePath?: string;
    openedBrowser?: boolean;
    cancelled?: boolean;
    error?: string;
  }>;
  cancelUpdateDownload: () => Promise<{ ok: boolean }>;
  onUpdateProgress: (
    cb: (payload: {
      stage: 'connecting' | 'downloading' | 'installing' | 'cancelled';
      percent: number;
      downloadedMB: number;
      totalMB: number;
      filePath?: string;
    }) => void
  ) => () => void;
}

declare global {
  interface Window {
    aihub?: AihubBridge;
  }
}
