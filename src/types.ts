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
  unreadWatcherStatus?: 'active' | 'idle';
  apiUsage?: {
    calls: number;
    fails: number;
    totalLatencyMs: number;
  };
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

export interface IpPurityReport {
  ok: boolean;
  source?: string;
  ip?: string;
  countryCode?: string;
  countryName?: string;
  city?: string;
  isp?: string;
  asn?: string;
  ipType?: string;
  isResidential?: boolean;
  isNative?: boolean;
  riskScore?: number;
  purityScore?: number;
  riskLevel?: string;
  sharingProfile?: string;
  dnsblListed?: number;
  botPct?: number | null;
  flags?: {
    isDatacenter: boolean;
    isVpn: boolean;
    isProxy: boolean;
    isTor: boolean;
    isAbuser: boolean;
    proxycheckRisk: number | null;
    proxycheckType: string;
  };
  businessFit?: {
    tiktok: { status: string; reason: string } | null;
    ai: { status: string; reason: string } | null;
    streaming: { status: string; reason: string } | null;
  };
  riskFactors?: { code: string; label: string; impact: string; delta: number }[];
  warnings?: string[];
  detailUrl?: string;
  cached?: boolean;
  error?: string;
}

export interface VpnGateNodeItem {
  id: string;
  hostName: string;
  ip: string;
  score: number;
  ping: number;
  speedMbps: number;
  countryLong: string;
  countryShort: string;
  sessions: number;
  uptimeHours: number;
  totalUsers: number;
  logType: string;
  operator: string;
  proto: string;
  port: number;
  ovpnBase64: string;
  directProxyUrl?: string;
  sourceTag?: string;
  stability?: 'stable' | 'observing' | 'crowded' | 'gone';
  stabilityLabel?: string;
  consecutiveDays?: number;
  firstSeen?: string;
  pinned?: boolean;
  poolStatus?: 'kept' | 'added';
  handshakeOk?: boolean;
  handshakeMs?: number;
  jumpCountry?: string;
  jumpLabel?: string;
  sessionLevel: 'low' | 'mid' | 'high';
  purity: IpPurityReport | null;
  purityError?: string;
  warnings: string[];
  recommended: boolean;
}

export interface GoneRadarNode {
  hostName: string;
  ip: string;
  countryShort: string;
  isp: string;
  lastSeen: string;
  consecutiveDays: number;
  stability: 'gone';
  stabilityLabel: string;
}

export interface RadarPoolDiff {
  keptCount: number;
  addedCount: number;
  removedCount: number;
  removedReasons: string[];
}

export interface VpnGateScanResult {
  ok: boolean;
  updatedAt?: number;
  totalRaw?: number;
  totalMatchedCountry?: number;
  filteredOutCrowded?: number;
  scannedCount?: number;
  nodes?: VpnGateNodeItem[];
  gone?: GoneRadarNode[];
  stabilityCounts?: { stable: number; observing: number; crowded: number; gone: number };
  diff?: RadarPoolDiff | null;
  lastDiff?: RadarPoolDiff | null;
  error?: string;
}

export interface RadarMapping {
  id: string;
  label: string;
  protocol: 'socks5' | 'http';
  proxyUrl: string;
  countryCode: string;
  region: string;
  localPort: number;
  exitIp: string;
  sessions: number;
  riskScore: number | null;
  verified?: boolean;
  verifiedIp?: string;
  verifiedCountry?: string;
  latencyMs?: number | null;
  verifyError?: string;
  jumpCountry?: string;
  jumpLabel?: string;
}

export interface RadarConfig {
  remoteUrl: string;
  localOvpnDir: string;
  upstreamProxyUrl: string;
  startPort: number;
  targetPlatforms: string[];
  maxSessions: number;
  maxRiskScore: number;
  onlyResidential: boolean;
  patrolEnabled: boolean;
  patrolIntervalMin: number;
  lastPatrolAt: number;
  lastPatrolSummary: string;
}

export interface MihomoRadarStatus {
  installed: boolean;
  running: boolean;
  binPath: string;
  workDir: string;
  mappings: RadarMapping[];
  lastError: string;
  logs: string[];
  config: RadarConfig;
  pool?: VpnGateScanResult;
  geoJumps?: Record<string, { countryCode: string; label: string; localPort: number; proxyUrl: string }>;
  geoJumpCountries?: string[];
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
  version?: string;
  revoked?: boolean;
  readTokenConfigured?: boolean;
  adminTokenConfigured?: boolean;
  readTokenMasked?: string;
  adminTokenMasked?: string;
  allowAutoSubmit?: boolean;
  sendPromptWhitelist?: string[];
  recentAuditCount?: number;
  token?: string;
}

export interface SkillRiskInfo {
  level: 'low' | 'medium' | 'high';
  flags: string[];
  externalUrls: string[];
  sourceUrl: string;
  byteLength: number;
}

export interface SkillPreviewInfo {
  ok: boolean;
  sourceUrl?: string;
  name?: string;
  description?: string;
  content?: string;
  risk?: SkillRiskInfo;
  error?: string;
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
  mcpRotateToken?: (params?: { scope?: 'read' | 'admin' }) => Promise<{ ok: boolean; scope: string; token: string; status: McpStatus }>;
  mcpRevokeTokens?: () => Promise<{ ok: boolean; status: McpStatus }>;
  mcpSetPolicy?: (patch: { allowAutoSubmit?: boolean; sendPromptWhitelist?: string[] }) => Promise<{ ok: boolean; status: McpStatus }>;
  mcpGetAuditLogs?: (params?: { limit?: number }) => Promise<{ ok: boolean; logs: any[] }>;
  getMeta: () => Promise<{
    userDataDir: string;
    builtinSkillsDir: string;
    userSkillsDir: string;
    webviewPreloadUrl: string;
    version: string;
  }>;
  loadState: () => Promise<PersistedAppState | null>;
  saveState: (payload: PersistedAppState) => Promise<{ ok: boolean; savedAt: number }>;
  exportBackup: (payload: PersistedAppState | { payload: PersistedAppState; passphrase?: string }) => Promise<{ ok?: boolean; canceled?: boolean; encrypted?: boolean; filePath?: string }>;
  importBackup: (params?: { passphrase?: string; filePath?: string }) => Promise<{ ok?: boolean; canceled?: boolean; encrypted?: boolean; code?: string; error?: string; data?: PersistedAppState; filePath?: string }>;
  getDiagnostics?: () => Promise<{ ok: boolean; text: string }>;
  exportDiagnostics?: () => Promise<{ ok?: boolean; canceled?: boolean; filePath?: string; count?: number }>;
  previewGithubSkill?: (params: { url: string }) => Promise<SkillPreviewInfo>;
  confirmGithubSkillImport?: (params: { sourceUrl: string; content: string }) => Promise<{ ok: boolean; filePath?: string; skill?: SkillItem; error?: string }>;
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
  checkIpPurity: (params?: {
    ip?: string;
    partition?: string;
    proxyUrl?: string;
    forceRefresh?: boolean;
  }) => Promise<IpPurityReport>;
  scanVpnGate: (params?: {
    upstreamProxyUrl?: string;
    countries?: string[];
    maxSessions?: number;
    maxRiskScore?: number;
    onlyResidential?: boolean;
    tcpOnly?: boolean;
    scanLimit?: number;
  }) => Promise<VpnGateScanResult>;
  exportVpnGateMihomo: (params: {
    nodes: VpnGateNodeItem[];
    startPort?: number;
    upstreamProxyUrl?: string;
  }) => Promise<{
    ok: boolean;
    dir?: string;
    configPath?: string;
    batPath?: string;
    mappings?: RadarMapping[];
    error?: string;
  }>;
  radarGetStatus?: () => Promise<MihomoRadarStatus | null>;
  radarSaveConfig?: (patch: Partial<RadarConfig>) => Promise<{ ok: boolean; config: RadarConfig; status: MihomoRadarStatus }>;
  radarPickOvpnDir?: () => Promise<{ ok: boolean; canceled?: boolean; dir?: string }>;
  radarImportOvpnDir?: (params?: { dirPath?: string; maxRiskScore?: number; maxSessions?: number }) => Promise<VpnGateScanResult & { dirPath?: string }>;
  radarSyncRemote?: (params: {
    url: string;
    upstreamProxyUrl?: string;
    countries?: string[];
    maxSessions?: number;
    maxRiskScore?: number;
    onlyResidential?: boolean;
    scanLimit?: number;
  }) => Promise<VpnGateScanResult>;
  radarStartMihomo?: (params: {
    nodes: VpnGateNodeItem[];
    startPort?: number;
    upstreamProxyUrl?: string;
  }) => Promise<{
    ok: boolean;
    mappings?: RadarMapping[];
    verifiedMappings?: RadarMapping[];
    diagnosis?: string;
    dir?: string;
    status: MihomoRadarStatus;
    error?: string;
  }>;
  radarVerifyMappings?: () => Promise<{
    ok: boolean;
    mappings?: RadarMapping[];
    verifiedMappings?: RadarMapping[];
    diagnosis?: string;
    status: MihomoRadarStatus;
  }>;
  radarStopMihomo?: () => Promise<{ ok: boolean; status: MihomoRadarStatus }>;
  radarPatrolNow?: () => Promise<{
    ok: boolean;
    summary?: string;
    warnCount?: number;
    items?: Array<{ label: string; proxyUrl: string; alive: boolean; ip: string; countryCode: string; riskScore: number | null; warnings: string[] }>;
    status?: MihomoRadarStatus;
    error?: string;
  }>;
  radarRefreshPool?: (params?: {
    upstreamProxyUrl?: string;
    countries?: string[];
    maxSessions?: number;
    maxRiskScore?: number;
    onlyResidential?: boolean;
    targetSize?: number;
  }) => Promise<VpnGateScanResult>;
  radarTogglePin?: (params: { id: string }) => Promise<{ ok: boolean; pool: VpnGateScanResult }>;
  radarRemovePoolNode?: (params: { id: string }) => Promise<{ ok: boolean; pool: VpnGateScanResult }>;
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
    partition?: string;
    url: string;
    proxyUrl?: string;
    countryCode?: string;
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
  translateBatch: (params: { texts: string[]; to?: string; sl?: string }) => Promise<{
    ok: boolean;
    translated: string[];
    error?: string;
  }>;
  setAutoTranslateEnabled?: (enabled: boolean) => Promise<{ ok: boolean; enabled: boolean }>;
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
  onIpAlert: (
    cb: (payload: {
      partition: string;
      kind: 'ip-changed' | 'country-changed' | 'country-mismatch' | 'unreachable' | 'purity-warning' | 'radar-patrol';
      blocked?: boolean;
      declared?: string;
      actual?: string;
      ip?: string;
      riskScore?: number;
      warnings?: string[];
      from?: { ip: string; loc?: string };
      to?: { ip: string; loc?: string };
      at: number;
    }) => void
  ) => () => void;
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
