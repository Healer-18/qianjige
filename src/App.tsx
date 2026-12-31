import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AccountApiConfig,
  AccountCategory,
  AccountItem,
  ApprovalItem,
  BatchTaskItem,
  CanvasEdge,
  CanvasNode,
  ChatGroupItem,
  DetectedApp,
  DispatchLog,
  GroupChatMessage,
  LayoutMode,
  NavTab,
  NoteItem,
  PersistedAppState,
  ProtocolMessage,
  ProxyNode,
  ResolvedColorMode,
  SingBoxMapping,
  SkillItem,
  ThemeId
} from './types';
import { createDefaultState, createInitialNotes, isDomesticAccount, PLATFORM_PRESETS, USER_AGENT_POOL } from './data/presets';
import { TopNavBar } from './components/TopNavBar';
import { LeftLauncher } from './components/LeftLauncher';
import { AccountSidebar } from './components/AccountSidebar';
import { QuotaDetectedInfo, WorkspaceArea, WebviewHandle } from './components/WorkspaceArea';
import { DispatchPanel } from './components/DispatchPanel';
import { OfficeCanvas } from './components/OfficeCanvas';
import { OverviewGrid } from './components/OverviewGrid';
import { CollaborationView } from './components/CollaborationView';
import { GroupChatHubView, matchModelsForDemand } from './components/GroupChatHubView';
import { BatchTasksView } from './components/BatchTasksView';
import { ApprovalSentinelView } from './components/ApprovalSentinelView';
import { ProxyPoolView } from './components/ProxyPoolView';
import { SkillsCenterModal } from './components/SkillsCenterModal';
import { CreationCanvas } from './components/CreationCanvas';
import { AnalyticsView } from './components/AnalyticsView';
import { NotebookManual } from './components/NotebookManual';
import { CookieModal } from './components/CookieModal';
import { AccountProxyModal, EditAccountModal, GroupChatModal, NewAccountModal, TranslateModal } from './components/ToolsModals';
import { AiButlerModal, DesktopAiModal, TeamSkillsModal, ToolboxModal, UpdateModal, UpdateModalData } from './components/ExtraModals';
import { CommandPalette } from './components/CommandPalette';
import { BottomDock } from './components/BottomDock';

interface ToastMessage {
  id: string;
  text: string;
}

export default function App() {
  const detachedTab = (() => {
    try {
      const p = new URLSearchParams(window.location.search).get('detached');
      return (p as NavTab | null) || null;
    } catch {
      return null;
    }
  })();

  const [state, setState] = useState<PersistedAppState>(() => createDefaultState());
  const [loaded, setLoaded] = useState(false);
  const [activeTab, setActiveTab] = useState<NavTab>(detachedTab || 'workspace');
  const [selectedPlatform, setSelectedPlatform] = useState<string>('Muse');
  const [focusedAccountId, setFocusedAccountId] = useState<string | null>('muse-1');
  const [activeGroupId, setActiveGroupId] = useState<string | null>(null);
  const [showDispatchPanel, setShowDispatchPanel] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [isMaximized, setIsMaximized] = useState(false);

  const [systemPrefersDark, setSystemPrefersDark] = useState<boolean>(() =>
    typeof window !== 'undefined' && window.matchMedia
      ? window.matchMedia('(prefers-color-scheme: dark)').matches
      : false
  );

  const [webviewPreloadUrl, setWebviewPreloadUrl] = useState('');
  const [userDataDir, setUserDataDir] = useState('');
  const [userSkillsDir, setUserSkillsDir] = useState('');
  const [detectedApps, setDetectedApps] = useState<DetectedApp[]>([]);
  const [skills, setSkills] = useState<SkillItem[]>([]);

  // 弹窗状态
  const [skillsOpen, setSkillsOpen] = useState(false);
  const [teamSkillsOpen, setTeamSkillsOpen] = useState(false);
  const [toolboxOpen, setToolboxOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [aiButlerOpen, setAiButlerOpen] = useState(false);
  const [desktopAiOpen, setDesktopAiOpen] = useState(false);
  const [translateOpen, setTranslateOpen] = useState(false);
  const [groupChatOpen, setGroupChatOpen] = useState(false);
  const [newAccountOpen, setNewAccountOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState<AccountItem | null>(null);
  const [proxyTargetAccount, setProxyTargetAccount] = useState<AccountItem | null>(null);
  const [updateModalData, setUpdateModalData] = useState<UpdateModalData | null>(null);
  const [availableUpdate, setAvailableUpdate] = useState<UpdateModalData | null>(null);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const lastUpdateCheckAtRef = useRef<number>(0);
  const [dockedChromeIds, setDockedChromeIds] = useState<string[]>([]);
  const [dockSyncTick, setDockSyncTick] = useState(0);
  const [cookieTargetId, setCookieTargetId] = useState<string | null>(null);
  const skipNextSaveRef = useRef(false);
  const [cookieOpen, setCookieOpen] = useState(false);
  const [topMenuOpen, setTopMenuOpen] = useState(false);
  const [testingAll, setTestingAll] = useState(false);
  const [groupTypingMap, setGroupTypingMap] = useState<Record<string, string[]>>({});

  const setGroupMemberTyping = useCallback((groupId: string | undefined, accountId: string, active: boolean) => {
    if (!groupId) return;
    setGroupTypingMap((prev) => {
      const cur = prev[groupId] || [];
      const next = active
        ? cur.includes(accountId)
          ? cur
          : [...cur, accountId]
        : cur.filter((id) => id !== accountId);
      if (next.length === cur.length && next.every((v, i) => v === cur[i])) return prev;
      return { ...prev, [groupId]: next };
    });
  }, []);

  const isDockedSuppressed =
    activeTab !== 'workspace' ||
    state.layoutMode === 'free' ||
    topMenuOpen ||
    skillsOpen ||
    teamSkillsOpen ||
    toolboxOpen ||
    commandOpen ||
    aiButlerOpen ||
    desktopAiOpen ||
    translateOpen ||
    groupChatOpen ||
    newAccountOpen ||
    cookieOpen ||
    Boolean(editingAccount) ||
    Boolean(proxyTargetAccount) ||
    Boolean(updateModalData);

  // 铁律守卫：打开任何弹窗/菜单/切去其他标签页时立刻全量隐藏融合 Chrome 窗；单屏切换到非融合账号时也立刻全量隐藏
  useEffect(() => {
    const focusedIsDocked = Boolean(focusedAccountId && dockedChromeIds.includes(focusedAccountId));
    if (isDockedSuppressed || (state.layoutMode === 'tile-1' && !focusedIsDocked)) {
      window.aihub?.hideAllDockedChrome?.();
    }
  }, [isDockedSuppressed, state.layoutMode, focusedAccountId, dockedChromeIds]);

  // 后台静默预热已开启的谷歌邮箱融合窗（0 闪屏、不弹到桌面，点开时 0.002 秒真正秒开！）
  const prewarmStartedRef = useRef(false);
  useEffect(() => {
    if (!loaded || prewarmStartedRef.current || !window.aihub?.openInIsolatedChrome) return;
    const gmailTargets = state.accounts
      .filter((a) => state.openAccountIds.includes(a.id) && a.platform === '谷歌邮箱')
      .slice(0, 4);
    if (gmailTargets.length === 0) return;
    prewarmStartedRef.current = true;
    const timers: number[] = [];
    gmailTargets.forEach((acc, idx) => {
      const tid = window.setTimeout(async () => {
        try {
          const res = await window.aihub?.openInIsolatedChrome({
            accountId: acc.id,
            partition: acc.partition,
            url: 'https://mail.google.com/',
            proxyUrl: acc.proxyUrl,
            countryCode: acc.countryCode,
            prewarm: true
          });
          if (res?.ok) {
            setDockedChromeIds((prev) => (prev.includes(acc.id) ? prev : [...prev, acc.id]));
          }
        } catch {}
      }, 1200 + idx * 450);
      timers.push(tid);
    });
    return () => timers.forEach((t) => window.clearTimeout(t));
  }, [loaded, state.accounts, state.openAccountIds]);

  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const webviewHandlesRef = useRef<Map<string, WebviewHandle>>(new Map());

  const notify = useCallback((text: string) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), { id, text }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3400);
  }, []);

  const recordApprovalAudit = useCallback((title: string, detail: string) => {
    const item: ApprovalItem = {
      id: `ap-${Date.now().toString(36)}`,
      title,
      detail,
      time: new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      status: 'approved'
    };
    setState((prev) => ({ ...prev, approvals: [item, ...(prev.approvals || [])].slice(0, 40) }));
  }, []);

  // 出口 IP 监控告警：专属代理漂移 / 国家不符 / 掉线 / 纯净度与雷达巡检预警
  const ipAlertAccountsRef = useRef<AccountItem[]>([]);
  ipAlertAccountsRef.current = state.accounts;
  useEffect(() => {
    const off = window.aihub?.onIpAlert?.((p) => {
      const acc = ipAlertAccountsRef.current.find((a) => a.partition === p.partition);
      const name = acc?.name || p.partition;
      let text = '';
      if (p.kind === 'country-changed') {
        text = `【已熔断】「${name}」出口国家从 ${p.from?.loc || '?'} 变成 ${p.to?.loc || '?'}，网络已切断。请检查代理后重新应用。`;
      } else if (p.kind === 'ip-changed') {
        text = `「${name}」出口 IP 变了：${p.from?.ip} → ${p.to?.ip}（国家未变）`;
      } else if (p.kind === 'country-mismatch') {
        text = `「${name}」环境设为 ${p.declared}，但实际出口在 ${p.actual}（${p.ip}），请修正国家或更换 IP`;
      } else if (p.kind === 'purity-warning') {
        const w = (p.warnings || []).slice(0, 3).join(' / ');
        text = `【纯净度预警】「${name}」出口 ${p.ip} XBuding 风险分 ${p.riskScore ?? '?'}/100${w ? `（${w}）` : ''}，不建议登录主力号`;
      } else if (p.kind === 'radar-patrol') {
        text = `【家宽雷达定时巡检预警】${(p.warnings || []).join('；')}`;
      } else {
        text = `「${name}」专属代理连续 3 次探测失败，请检查代理是否在线`;
      }
      notify(text);
      recordApprovalAudit('网络告警', text);
    });
    return () => off?.();
  }, [notify, recordApprovalAudit]);

  useEffect(() => {
    if (!window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handler = (e: MediaQueryListEvent) => setSystemPrefersDark(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  const [solarHour, setSolarHour] = useState<number>(() => new Date().getHours());
  useEffect(() => {
    const t = window.setInterval(() => setSolarHour(new Date().getHours()), 5 * 60 * 1000);
    return () => window.clearInterval(t);
  }, []);

  const resolveSolarLiquidTheme = (h: number): ThemeId => {
    if (h >= 6 && h < 11) return 'liquid-glacier';
    if (h >= 11 && h < 17) return 'liquid-aqua';
    if (h >= 17 && h < 20) return 'liquid-porcelain';
    return 'liquid-obsidian';
  };

  const effectiveTheme =
    state.theme === 'system'
      ? systemPrefersDark
        ? 'obsidian-dark'
        : 'ivory-light'
      : state.theme === 'liquid-solar'
        ? resolveSolarLiquidTheme(solarHour)
        : state.theme;

  const resolvedMode: ResolvedColorMode =
    effectiveTheme === 'ivory-light' ||
    effectiveTheme === 'nordic-mist' ||
    effectiveTheme === 'celadon-tea' ||
    effectiveTheme === 'liquid-glacier' ||
    effectiveTheme === 'liquid-aqua' ||
    effectiveTheme === 'liquid-porcelain'
      ? 'light'
      : 'dark';

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', effectiveTheme);
  }, [effectiveTheme]);

  useEffect(() => {
    let mounted = true;
    const init = async () => {
      if (!window.aihub) {
        setLoaded(true);
        return;
      }
      const [meta, saved, detected, localPortsRes] = await Promise.all([
        window.aihub.getMeta(),
        window.aihub.loadState(),
        window.aihub.detectApps(),
        window.aihub.detectLocalPorts()
      ]);
      if (!mounted) return;
      setWebviewPreloadUrl(meta.webviewPreloadUrl);
      setUserDataDir(meta.userDataDir);
      setUserSkillsDir(meta.userSkillsDir);
      setDetectedApps(detected.apps || []);

      const isLatestValid = saved && saved.version >= 5 && Array.isArray(saved.accounts);
      const initialState = isLatestValid ? saved : createDefaultState();

      // 清理旧配置里不存在的死示例端口（如未开启的 10808），并自动补充本机真实探测到的活跃代理端口
      const detectedPorts = localPortsRes?.ports || [];
      const alivePortUrls = new Set(detectedPorts.map((p) => p.proxyUrl));
      let cleanProxies = (initialState.proxies || []).filter((p) => {
        if (p.id === 'proxy-local-10808' && !alivePortUrls.has(p.proxyUrl)) return false;
        if (p.id === 'proxy-local-7890' && !alivePortUrls.has(p.proxyUrl)) return false;
        return true;
      });
      if (!cleanProxies.some((p) => p.proxyUrl === 'system://')) {
        cleanProxies.unshift({
          id: 'proxy-system',
          label: '跟随本机系统代理（海外站点推荐）',
          protocol: 'direct',
          proxyUrl: 'system://',
          region: '自动跟随系统代理',
          countryCode: 'SYS',
          status: 'good',
          source: 'manual'
        });
      }
      for (const lp of detectedPorts) {
        if (!cleanProxies.some((p) => p.proxyUrl === lp.proxyUrl)) {
          cleanProxies.push({
            id: `proxy-detected-${lp.port}`,
            label: lp.label,
            protocol: lp.protocol,
            proxyUrl: lp.proxyUrl,
            region: `本机端口 ${lp.port}`,
            countryCode: 'AUTO',
            status: 'good',
            source: 'manual'
          });
        }
      }

      // 无损兼容升级：如果已有本地配置里还没有谷歌邮箱，自动平滑补加 1 个独立谷歌邮箱账号（不丢失已有数据）
      const hasGmail = initialState.accounts.some((a) => a.platform === '谷歌邮箱' || a.url.includes('mail.google.com'));
      const baseAccounts = hasGmail
        ? initialState.accounts
        : [
            ...initialState.accounts,
            {
              id: 'social-gmail-1',
              name: '谷歌邮箱-主号',
              platform: '谷歌邮箱',
              category: 'social' as const,
              url: 'https://mail.google.com/',
              badge: '邮',
              color: '#ea4335',
              partition: 'persist:aihub-social-gmail-1',
              status: 'idle' as const,
              region: '自动系统代理',
              countryCode: 'US',
              avatarVariant: 0,
              zoomFactor: initialState.globalZoom ?? 0.85,
              userAgent: USER_AGENT_POOL[0],
              deskPos: { x: 0.27, y: 0.74 },
              sentCount: 0
            }
          ];

      // 自动修正旧版谷歌邮箱主页地址为直达登录/收件箱入口，避免跳进营销介绍页
      const syncedAccounts = await Promise.all(
        baseAccounts.map(async (acc) => {
          const hdZoom = acc.zoomFactor && acc.zoomFactor < 0.9 ? 1.0 : acc.zoomFactor ?? 1.0;
          const fixedUrl =
            acc.platform === '谷歌邮箱' && (acc.url === 'https://mail.google.com/' || acc.url.includes('workspace.google.com'))
              ? 'https://accounts.google.com/ServiceLogin?service=mail&continue=https://mail.google.com/mail/'
              : acc.url;
          const domestic = isDomesticAccount(acc.platform, fixedUrl);
          if (domestic) {
            return {
              ...acc,
              url: fixedUrl,
              zoomFactor: hdZoom,
              proxyUrl: 'direct://',
              region: '本地网络直连',
              countryCode: 'CN'
            };
          }
          if (acc.proxyUrl && acc.proxyUrl !== 'system://' && acc.proxyUrl !== 'direct://') {
            let check = await window.aihub!.checkLocalProxyAlive({ proxyUrl: acc.proxyUrl });
            // 若是内置雷达/sing-box 端口（10801-10899 / 45001-45099），开机时多等 1.2s 再复查一次，避免刚启动未就绪就误重置
            if (!check.alive && /127\.0\.0\.1:(108\d\d|450\d\d)/.test(acc.proxyUrl)) {
              await new Promise((r) => setTimeout(r, 1200));
              check = await window.aihub!.checkLocalProxyAlive({ proxyUrl: acc.proxyUrl });
            }
            if (!check.alive) {
              return {
                ...acc,
                url: fixedUrl,
                zoomFactor: hdZoom,
                proxyUrl: 'system://',
                region: '自动跟随系统代理',
                countryCode: acc.countryCode || 'US'
              };
            }
          }
          return { ...acc, url: fixedUrl, zoomFactor: hdZoom };
        })
      );

      const mergedExtraDirs = Array.from(
        new Set([...(initialState.extraSkillDirs || []), ...(detected.detectedSkillDirs || [])])
      );
      const defaultGroups: ChatGroupItem[] =
        Array.isArray(initialState.chatGroups) && initialState.chatGroups.length > 0
          ? initialState.chatGroups
          : [
              (() => {
                const m1 = matchModelsForDemand('小红书与短视频爆款策划脚本', syncedAccounts);
                return {
                  id: 'grp-default-content',
                  name: m1.name,
                  scenario: m1.scenario,
                  demand: '爆款短视频与小红书图文多模型协同生产',
                  mode: m1.mode,
                  memberIds: m1.memberIds,
                  createdAt: '内置群组',
                  messages: [
                    {
                      id: 'sys-init-1',
                      senderType: 'system',
                      senderName: '群组调度中心',
                      time: '就绪',
                      text: `${m1.reason} 在下方发消息即可派发给全群，也可点左上角「智能建群」按你的新需求自动匹配模型建新群。`
                    }
                  ]
                };
              })(),
              (() => {
                const m2 = matchModelsForDemand('编程开发与代码架构评审', syncedAccounts);
                return {
                  id: 'grp-default-dev',
                  name: m2.name,
                  scenario: m2.scenario,
                  demand: '代码编写、排错与架构评审',
                  mode: m2.mode,
                  memberIds: m2.memberIds,
                  createdAt: '内置群组',
                  messages: [
                    {
                      id: 'sys-init-2',
                      senderType: 'system',
                      senderName: '群组调度中心',
                      time: '就绪',
                      text: m2.reason
                    }
                  ]
                };
              })()
            ];

      // 一次性清理此前版本自动误抓残留的不准确额度数值（保留用户手动校准值）
      const cleanedAccounts = syncedAccounts.map((acc) => {
        if (initialState.version < 6) {
          return {
            ...acc,
            quotaPercent: undefined,
            quotaRemaining: acc.quotaRemaining === '已登录' ? '已登录' : undefined,
            quotaResetAt: undefined
          };
        }
        return acc;
      });

      // 自动把旧版内置说明书标题与内容平滑升级为最新《千机阁 · 官方使用说明书》（保留用户其他笔记）
      const latestManual = createInitialNotes()[0];
      const upgradedNotes = (initialState.notes || []).map((n) =>
        n.id === 'note-manual' && (n.title.includes('AIHUB') || n.updatedAt === '内置说明书')
          ? latestManual
          : n
      );

      // 自动修正早期版本因“脚本”关键词导致默认第一个内容群重名的问题
      const fixedGroups = defaultGroups.map((g) =>
        g.id === 'grp-default-content' && g.name === '💻 全栈研发攻坚群'
          ? { ...g, name: '🎬 爆款内容增长群', scenario: '创意策划 · 接力生产', mode: 'relay' as const }
          : g
      );

      const nextState: PersistedAppState = {
        ...initialState,
        version: 7,
        layoutMode: initialState.version < 7 ? 'tile-1' : initialState.layoutMode || 'tile-1',
        globalZoom: initialState.globalZoom && initialState.globalZoom < 0.9 ? 1.0 : initialState.globalZoom ?? 1.0,
        proxies: cleanProxies,
        accounts: cleanedAccounts,
        chatGroups: fixedGroups,
        notes: upgradedNotes.length > 0 ? upgradedNotes : createInitialNotes(),
        batchTasks: initialState.batchTasks || [],
        approvals: initialState.approvals || [],
        extraSkillDirs: mergedExtraDirs
      };
      setState(nextState);
      setActiveGroupId(defaultGroups[0]?.id || null);
      setFocusedAccountId(nextState.openAccountIds[0] || nextState.accounts[0]?.id || null);

      const healedIds: string[] = [];
      await Promise.all(
        nextState.accounts.map(async (acc) => {
          const defaultProxy = isDomesticAccount(acc.platform, acc.url) ? 'direct://' : 'system://';
          const res: any = await window.aihub?.applyProxy({
            partition: acc.partition,
            proxyUrl: acc.proxyUrl || defaultProxy,
            userAgent: acc.userAgent,
            countryCode: acc.countryCode
          });
          if (res?.healedFrom) healedIds.push(acc.id);
        })
      );
      if (mounted && healedIds.length > 0) {
        setState((prev) => ({
          ...prev,
          proxies: prev.proxies.filter((p) => !/^socks5?:\/\/(127\.0\.0\.1|localhost):7891/i.test(p.proxyUrl)),
          accounts: prev.accounts.map((a) =>
            healedIds.includes(a.id)
              ? {
                  ...a,
                  proxyUrl: 'system://',
                  region: a.region === '请求超时' ? '跟随系统代理' : a.region,
                  status: prev.openAccountIds.includes(a.id) ? 'online' : 'idle'
                }
              : a
          )
        }));
      }

      const scanned = await window.aihub.scanSkills({ extraDirs: mergedExtraDirs });
      if (mounted && scanned.ok) setSkills(scanned.skills || []);
      setLoaded(true);
    };

    init();

    const unsubMax = window.aihub?.onWindowMaximized((val) => setIsMaximized(val));
    const unsubBounds = window.aihub?.onWindowBoundsChanged?.(() => setDockSyncTick((t) => t + 1));
    const unsubSynced = window.aihub?.onStateSynced((remoteState) => {
      if (remoteState && Array.isArray(remoteState.accounts)) {
        skipNextSaveRef.current = true;
        setState(remoteState);
      }
    });
    const unsubSubpage = window.aihub?.onWebviewOpenSubpage(({ webContentsId, url }) => {
      for (const handle of webviewHandlesRef.current.values()) {
        const hit = handle.matchesWebContentsId
          ? handle.matchesWebContentsId(webContentsId)
          : handle.getWebContentsId() === webContentsId;
        if (hit) {
          handle.openSubpage(url);
          return;
        }
      }
    });
    const unsubGoogleAuth = window.aihub?.onGoogleAuthDetected?.(({ webContentsId, url }) => {
      for (const handle of webviewHandlesRef.current.values()) {
        const hit = handle.matchesWebContentsId
          ? handle.matchesWebContentsId(webContentsId)
          : handle.getWebContentsId() === webContentsId;
        if (hit) {
          handle.triggerDockedChrome?.(url);
          return;
        }
      }
    });

    return () => {
      mounted = false;
      unsubMax?.();
      unsubBounds?.();
      unsubSynced?.();
      unsubSubpage?.();
      unsubGoogleAuth?.();
    };
  }, []);

  useEffect(() => {
    if (!loaded || !window.aihub) return;
    if (skipNextSaveRef.current) {
      skipNextSaveRef.current = false;
      return;
    }
    const timer = setTimeout(() => {
      window.aihub?.saveState(state);
    }, 1200);
    return () => clearTimeout(timer);
  }, [state, loaded]);

  const checkAppUpdate = useCallback(
    async (silent = false) => {
      if (!window.aihub?.checkUpdate) return;
      setCheckingUpdate(true);
      lastUpdateCheckAtRef.current = Date.now();
      try {
        const res = await window.aihub.checkUpdate();
        if (!res?.ok) return;
        if (res.hasUpdate) {
          setAvailableUpdate(res);
        } else {
          setAvailableUpdate(null);
        }
        if (silent) {
          if (res.hasUpdate && res.latestVersion !== state.ignoredUpdateVersion) {
            setUpdateModalData(res);
          }
        } else {
          setUpdateModalData(res);
        }
      } finally {
        setCheckingUpdate(false);
      }
    },
    [state.ignoredUpdateVersion]
  );

  // 自动推送最新版本弹窗：启动 3.5 秒检测 + 后台每 30 分钟定时检测 + 窗口重新聚焦（距上次 ≥ 15 分钟）自动检测
  const autoCheckedUpdateRef = useRef(false);
  useEffect(() => {
    if (!loaded || detachedTab) return;
    if (!autoCheckedUpdateRef.current) {
      autoCheckedUpdateRef.current = true;
      const bootTimer = setTimeout(() => {
        checkAppUpdate(true);
      }, 3500);
      return () => clearTimeout(bootTimer);
    }
  }, [loaded, detachedTab, checkAppUpdate]);

  useEffect(() => {
    if (!loaded || detachedTab) return;
    const intervalId = window.setInterval(() => {
      checkAppUpdate(true);
    }, 30 * 60 * 1000);
    const onFocusCheck = () => {
      if (Date.now() - lastUpdateCheckAtRef.current >= 15 * 60 * 1000) {
        checkAppUpdate(true);
      }
    };
    window.addEventListener('focus', onFocusCheck);
    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('focus', onFocusCheck);
    };
  }, [loaded, detachedTab, checkAppUpdate]);

  const pinPlatformToRail = useCallback(
    (platformName: string) => {
      setState((prev) => ({
        ...prev,
        pinnedPlatforms: Array.from(new Set([...(prev.pinnedPlatforms || []), platformName]))
      }));
      setSelectedPlatform(platformName);
      notify(`已将「${platformName}」独立拉出到最左侧菜单栏`);
    },
    [notify]
  );

  const registerHandle = useCallback((accountId: string, handle: WebviewHandle | null) => {
    if (handle) webviewHandlesRef.current.set(accountId, handle);
    else webviewHandlesRef.current.delete(accountId);
  }, []);

  const openAccountInWorkspace = useCallback((accountId: string) => {
    setState((prev) => {
      const targetAcc = prev.accounts.find((a) => a.id === accountId);
      const exists = prev.openAccountIds.includes(accountId);
      const openAccountIds = exists ? prev.openAccountIds : [...prev.openAccountIds, accountId];
      // 若从「自媒体矩阵」点击了某个平台（如抖音/小红书/B站/X），同步把它拉到左侧独立菜单栏方便单独管理
      const nextPinned =
        targetAcc && targetAcc.category === 'social'
          ? Array.from(new Set([...(prev.pinnedPlatforms || []), targetAcc.platform]))
          : prev.pinnedPlatforms;
      return {
        ...prev,
        pinnedPlatforms: nextPinned,
        openAccountIds,
        accounts: prev.accounts.map((a) => (a.id === accountId ? { ...a, status: 'online' } : a))
      };
    });
    setFocusedAccountId(accountId);
    setActiveTab('workspace');
  }, []);

  const closeAccountWindow = useCallback((accountId: string) => {
    window.aihub?.closeDockedChrome?.({ accountId });
    setDockedChromeIds((prev) => prev.filter((id) => id !== accountId));
    setState((prev) => {
      const remaining = prev.openAccountIds.filter((id) => id !== accountId);
      setFocusedAccountId((cur) => (cur === accountId ? remaining[0] || null : cur));
      return {
        ...prev,
        openAccountIds: remaining,
        accounts: prev.accounts.map((a) => (a.id === accountId ? { ...a, status: 'idle' } : a))
      };
    });
  }, []);

  const closeAllAccounts = useCallback(() => {
    for (const id of dockedChromeIds) {
      window.aihub?.closeDockedChrome?.({ accountId: id });
    }
    window.aihub?.hideAllDockedChrome?.();
    setDockedChromeIds([]);
    setState((prev) => ({
      ...prev,
      openAccountIds: [],
      accounts: prev.accounts.map((a) => ({ ...a, status: 'idle' }))
    }));
    setFocusedAccountId(null);
    notify('全部窗口已关闭，账号已进入咖啡区休眠');
  }, [dockedChromeIds, notify]);

  // 仅保留当前聚焦窗口，其余全部安全休眠以瞬间释放内存
  const sleepOtherAccounts = useCallback(() => {
    const keepId = focusedAccountId || state.openAccountIds[0];
    if (!keepId) {
      notify('当前没有打开的窗口');
      return;
    }
    const closedCount = Math.max(0, state.openAccountIds.length - 1);
    if (closedCount === 0) {
      notify('当前已经只保留了 1 个窗口，内存已是最省状态');
      return;
    }
    for (const id of dockedChromeIds) {
      if (id !== keepId) window.aihub?.closeDockedChrome?.({ accountId: id });
    }
    setDockedChromeIds((prev) => prev.filter((id) => id === keepId));
    setState((prev) => ({
      ...prev,
      openAccountIds: [keepId],
      accounts: prev.accounts.map((a) => ({
        ...a,
        status: a.id === keepId ? 'online' : 'idle'
      }))
    }));
    notify(`已休眠 ${closedCount} 个闲置窗口，仅保留当前聚焦窗口以释放内存`);
  }, [focusedAccountId, state.openAccountIds, dockedChromeIds, notify]);

  const handleCreateDesktopShortcut = useCallback(async () => {
    const res = await window.aihub?.createDesktopShortcut();
    if (res?.ok) notify('已在桌面创建「千机阁」快捷方式，以后直接双击即可启动');
    else notify(res?.error || '创建桌面快捷方式失败');
  }, [notify]);

  // 全局效率快捷键：Ctrl+K 命令面板 / Ctrl+1~4 排屏 / Ctrl+0 自由浮窗 / Ctrl+R 刷新 / Esc 关弹窗
  useEffect(() => {
    if (detachedTab) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen((v) => !v);
        return;
      }
      if (e.key === 'Escape') {
        setCommandOpen(false);
        setSkillsOpen(false);
        setTeamSkillsOpen(false);
        setToolboxOpen(false);
        setAiButlerOpen(false);
        setDesktopAiOpen(false);
        setTranslateOpen(false);
        setGroupChatOpen(false);
        setNewAccountOpen(false);
        setCookieOpen(false);
        setEditingAccount(null);
        return;
      }
      if (e.ctrlKey || e.metaKey) {
        if (e.key === '1') {
          e.preventDefault();
          setState((p) => ({ ...p, layoutMode: 'tile-1' }));
          setActiveTab('workspace');
        } else if (e.key === '2') {
          e.preventDefault();
          setState((p) => ({ ...p, layoutMode: 'tile-2' }));
          setActiveTab('workspace');
        } else if (e.key === '3') {
          e.preventDefault();
          setState((p) => ({ ...p, layoutMode: 'tile-3' }));
          setActiveTab('workspace');
        } else if (e.key === '4') {
          e.preventDefault();
          setState((p) => ({ ...p, layoutMode: 'tile-4' }));
          setActiveTab('workspace');
        } else if (e.key === '0') {
          e.preventDefault();
          setState((p) => ({ ...p, layoutMode: 'free' }));
          setActiveTab('workspace');
        } else if (e.key.toLowerCase() === 'r' && activeTab === 'workspace' && focusedAccountId) {
          e.preventDefault();
          webviewHandlesRef.current.get(focusedAccountId)?.reload();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [detachedTab, activeTab, focusedAccountId]);

  const sendPromptToAccount = useCallback(
    async (accountId: string, prompt: string, autoSubmit: boolean, opts?: { groupId?: string }) => {
      const acc = state.accounts.find((a) => a.id === accountId);
      if (!acc) return;

      // 若该 AI 账号已开启「⚡ 协议」官方 API 直连且已配置 Key：
      // 1. 无论是否勾选“自动回车”、无论窗口是否打开/休眠，一律直接调用官方 API 秒级回复；
      // 2. 不向群聊塞“正在调用/已发送”进度气泡，仅在底部显示轻量输入提示，收到正文直接落入群聊！
      if (acc.category === 'ai' && acc.connMode === 'protocol' && acc.apiConfig?.apiKey && window.aihub?.protocolChat) {
        const nowStr = new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
        const userMsg: ProtocolMessage = { id: `pm-u-${Date.now()}-${accountId}`, role: 'user', text: prompt, time: nowStr };
        const history = (acc.protocolMessages || [])
          .filter((m) => m.role === 'user' || m.role === 'assistant')
          .slice(-14)
          .map((m) => ({ role: m.role as 'user' | 'assistant', content: m.text }));
        setGroupMemberTyping(opts?.groupId, accountId, true);
        setState((prev) => ({
          ...prev,
          accounts: prev.accounts.map((a) =>
            a.id === accountId ? { ...a, protocolMessages: [...(a.protocolMessages || []), userMsg].slice(-60) } : a
          )
        }));
        const res = await window.aihub.protocolChat({
          partition: acc.partition,
          proxyUrl: acc.proxyUrl,
          provider: acc.apiConfig.provider,
          baseUrl: acc.apiConfig.baseUrl,
          apiKey: acc.apiConfig.apiKey,
          model: acc.apiConfig.model,
          systemPrompt: acc.apiConfig.systemPrompt,
          messages: [...history, { role: 'user', content: prompt }]
        });
        setGroupMemberTyping(opts?.groupId, accountId, false);
        const repTime = new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
        const replyText = res?.ok && res.reply ? res.reply : '';
        const errText = res?.error || '协议直连调用失败，请检查 API Key、模型 ID 与当前账号代理设置';
        const replyMsg: ProtocolMessage = replyText
          ? { id: `pm-a-${Date.now()}-${accountId}`, role: 'assistant', text: replyText, time: repTime, latencyMs: res.latencyMs, model: (res as any)?.usedModel || acc.apiConfig.model }
          : { id: `pm-e-${Date.now()}-${accountId}`, role: 'error', text: errText, time: repTime };

        const usedModelLabel = (res as any)?.usedModel || acc.apiConfig.model;
        const finalGroupReply: GroupChatMessage | null = opts?.groupId
          ? {
              id: `rep-${Date.now()}-${accountId}-${Math.random().toString(36).slice(2, 5)}`,
              senderType: 'agent',
              senderName: acc.name,
              accountId: acc.id,
              platform: acc.platform,
              time: repTime,
              text: replyText ? replyText : `⚠️ ${errText}`,
              modeTag: replyText ? `⚡ ${usedModelLabel}` : '⚠️ 异常'
            }
          : null;

        setState((prev) => ({
          ...prev,
          dispatchedAccountIds: Array.from(new Set([...prev.dispatchedAccountIds, accountId])),
          dispatchLogs: [
            {
              id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
              time: repTime,
              accountId,
              accountName: acc.name,
              prompt,
              status: (res?.ok ? 'sent' : 'failed') as DispatchLog['status'],
              detail: res?.ok ? `⚡ 官方协议直连已自动回复（${res.latencyMs || 0}ms）` : errText
            },
            ...prev.dispatchLogs
          ].slice(0, 60),
          accounts: prev.accounts.map((a) =>
            a.id === accountId
              ? {
                  ...a,
                  sentCount: (a.sentCount || 0) + 1,
                  apiUsage: {
                    calls: (a.apiUsage?.calls || 0) + 1,
                    fails: (a.apiUsage?.fails || 0) + (res?.ok ? 0 : 1),
                    totalLatencyMs: (a.apiUsage?.totalLatencyMs || 0) + (res?.latencyMs || 0)
                  },
                  protocolMessages: [...(a.protocolMessages || []), replyMsg].slice(-60)
                }
              : a
          ),
          chatGroups: finalGroupReply
            ? (prev.chatGroups || []).map((g) =>
                g.id === opts?.groupId ? { ...g, messages: [...g.messages, finalGroupReply] } : g
              )
            : prev.chatGroups
        }));
        return;
      }

      // 若是协议模式但还没填 Key：在群聊里明确给出提示，不再静默无反应
      if (acc.category === 'ai' && acc.connMode === 'protocol' && !acc.apiConfig?.apiKey) {
        notify(`「${acc.name}」已切到 ⚡ 协议模式但尚未填写 API Key，请先在工作台填入 Key`);
        if (opts?.groupId) {
          const tipTime = new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
          const tipMsg: GroupChatMessage = {
            id: `sys-key-${Date.now()}-${accountId}`,
            senderType: 'system',
            senderName: acc.name,
            time: tipTime,
            text: `「${acc.name}」当前为 ⚡ 协议模式，但尚未填写官方 API Key。请切到工作台点开该账号填入 Key 后即可在群聊中秒级直回。`
          };
          setState((prev) => ({
            ...prev,
            chatGroups: (prev.chatGroups || []).map((g) =>
              g.id === opts.groupId ? { ...g, messages: [...g.messages, tipMsg] } : g
            )
          }));
        }
        return;
      }

      const wasOpen = state.openAccountIds.includes(accountId);
      if (!wasOpen) openAccountInWorkspace(accountId);

      const tryInject = async () => {
        const handle = webviewHandlesRef.current.get(accountId);
        let beforeSnap = { text: '', count: 0 };
        if (handle && opts?.groupId) {
          try {
            if (handle.readLatestReplySnapshot) {
              beforeSnap = await handle.readLatestReplySnapshot();
            } else {
              beforeSnap = { text: (await handle.readLatestReply()) || '', count: 0 };
            }
          } catch {}
        }
        let injected = false;
        if (handle) injected = await handle.injectPrompt(prompt, autoSubmit);

        const time = new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
        let status: DispatchLog['status'] = 'sent';
        let detail = autoSubmit ? '已自动填充并触发回车发送' : '已精准填充到该账号对话输入框';

        if (!injected) {
          await window.aihub?.copyText(prompt);
          status = 'copied';
          detail = '页面未完全加载或需先登录，已自动复制到剪贴板，按 Ctrl+V 即可粘贴';
        }

        const log: DispatchLog = {
          id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          time,
          accountId,
          accountName: acc.name,
          prompt,
          status,
          detail
        };

        setState((prev) => ({
          ...prev,
          dispatchedAccountIds: Array.from(new Set([...prev.dispatchedAccountIds, accountId])),
          dispatchLogs: [log, ...prev.dispatchLogs].slice(0, 60),
          accounts: prev.accounts.map((a) =>
            a.id === accountId ? { ...a, sentCount: (a.sentCount || 0) + 1 } : a
          )
        }));

        // 后台静默监听在线网页 AI 的真实回答：不向群聊插入任何“已发送/拉取中”假气泡，仅在真正收到正文时直接落入群聊（支持重复相同答复如“你好老大”也能凭消息计数精准捕获！）
        if (injected && autoSubmit && opts?.groupId && handle) {
          const groupId = opts.groupId;
          const replyMsgId = `rep-web-${Date.now()}-${accountId}-${Math.random().toString(36).slice(2, 5)}`;
          setGroupMemberTyping(groupId, accountId, true);
          let inserted = false;
          let lastSeen = '';
          let stableTicks = 0;
          const cleanPrompt = prompt.trim();
          const cleanBefore = beforeSnap.text.trim();

          const poll = async (attempt: number) => {
            const h = webviewHandlesRef.current.get(accountId);
            if (!h) {
              setGroupMemberTyping(groupId, accountId, false);
              return;
            }
            try {
              const snap = h.readLatestReplySnapshot
                ? await h.readLatestReplySnapshot()
                : { text: (await h.readLatestReply()) || '', count: 0 };
              const cur = (snap.text || '').trim();
              const countGrew = beforeSnap.count > 0 && snap.count > beforeSnap.count;
              const textChanged = Boolean(cur && cur !== cleanBefore);
              const isNew = Boolean(cur && cur.length >= 2 && cur !== cleanPrompt && (countGrew || textChanged));
              if (isNew) {
                const nowRep = new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
                if (cur === lastSeen) stableTicks += 1;
                else {
                  lastSeen = cur;
                  stableTicks = 0;
                }
                if (!inserted) {
                  inserted = true;
                  setGroupMemberTyping(groupId, accountId, false);
                  const newBubble: GroupChatMessage = {
                    id: replyMsgId,
                    senderType: 'agent',
                    senderName: acc.name,
                    accountId: acc.id,
                    platform: acc.platform,
                    time: nowRep,
                    text: cur,
                    modeTag: acc.isMaster ? '主控' : undefined
                  };
                  setState((prev) => ({
                    ...prev,
                    chatGroups: (prev.chatGroups || []).map((g) =>
                      g.id === groupId ? { ...g, messages: [...g.messages, newBubble] } : g
                    )
                  }));
                } else {
                  setState((prev) => ({
                    ...prev,
                    chatGroups: (prev.chatGroups || []).map((g) =>
                      g.id === groupId
                        ? {
                            ...g,
                            messages: g.messages.map((m) =>
                              m.id === replyMsgId ? { ...m, text: cur, time: nowRep } : m
                            )
                          }
                        : g
                    )
                  }));
                }
                if (stableTicks >= 2) return;
              }
            } catch {}

            // 前 15 秒每 700ms 极速捕获，之后放慢至 1.5s 最长守护 55 秒，超时静默结束不留垃圾气泡
            if (attempt < 46) {
              setTimeout(() => { poll(attempt + 1); }, attempt < 20 ? 700 : 1500);
            } else {
              setGroupMemberTyping(groupId, accountId, false);
            }
          };
          setTimeout(() => { poll(0); }, 700);
        }
      };

      if (wasOpen) await tryInject();
      else setTimeout(() => { tryInject(); }, 1500);
    },
    [state.accounts, state.openAccountIds, openAccountInWorkspace, setGroupMemberTyping]
  );

  const handleDispatchLines = async ({
    lines,
    targetAccountIds,
    skipDispatched,
    autoSubmit
  }: {
    lines: string[];
    targetAccountIds: string[];
    skipDispatched: boolean;
    autoSubmit: boolean;
  }) => {
    const candidates = skipDispatched
      ? targetAccountIds.filter((id) => !state.dispatchedAccountIds.includes(id))
      : targetAccountIds;

    if (candidates.length === 0) {
      notify('所选账号在本轮均已派发过（防撞车保护），点「清台账」可开始新一轮');
      return;
    }

    const pairCount = Math.min(lines.length, candidates.length);
    for (let i = 0; i < pairCount; i++) {
      await sendPromptToAccount(candidates[i], lines[i], autoSubmit);
    }
    recordApprovalAudit('主控防撞车拆单', `按行派发了 ${pairCount} 条独立指令到不同隔离账号`);
    notify(`防撞车按行拆单完成：共派发 ${pairCount} 条独立指令`);
  };

  // 收到页面自动扫描捕获的真实登录态、账号个人头像、设定名称与官方额度状态时实时更新
  const handleQuotaDetected = useCallback((accountId: string, info: QuotaDetectedInfo) => {
    const nowStr = new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
    const BAD_NAV_NAMES = /^(作品|我的作品|笔记|我的笔记|精选|推荐|为你推荐|关注|关注中|粉丝|朋友|直播|短剧|活动|公司|放映厅|消息|通知|投稿|充钻石|获取金币|获取应用|下载应用|领券中心|优惠券|客户端|壁纸|首页|发现|全部|退出登录|Get Coins|Get App|Short dramas|For You|Activity|Company|Explore|Shop|Profile|Messages|Upload|LIVE|Friends|Following|More|Search)$/i;
    setState((prev) => ({
      ...prev,
      accounts: prev.accounts.map((a) => {
        if (a.id !== accountId) return a;
        // 预加载层推送的纯实时未读更新：只更新未读数字与消息摘要，绝不误改登录态、头像与名称
        if (info.unreadOnly) {
          const nextUnread = typeof info.unreadCount === 'number' ? info.unreadCount : a.unreadCount;
          const nextUnreadPreview = nextUnread && nextUnread > 0 ? (info.unreadPreview || a.unreadPreview) : undefined;
          if (nextUnread === a.unreadCount && nextUnreadPreview === a.unreadPreview) return a;
          return {
            ...a,
            unreadCount: nextUnread,
            unreadPreview: nextUnreadPreview
          };
        }
        const isBadName = BAD_NAV_NAMES.test((a.name || '').trim());
        let nextName = isBadName ? `${a.platform}-账号` : a.name;
        if (info.loggedIn && info.profileName) {
          const clean = info.profileName.trim();
          if (clean && !BAD_NAV_NAMES.test(clean)) {
            nextName = a.isMaster ? (clean.includes('主控') ? clean : `${clean} (主控)`) : clean;
          }
        }
        // 未登录状态时自动清掉此前误抓的广告/未登录假头像，恢复官方清晰平台图标
        const nextAvatar = info.loggedIn ? (info.avatarUrl || a.avatarUrl) : undefined;
        const nextUnread = typeof info.unreadCount === 'number' ? info.unreadCount : a.unreadCount;
        const nextUnreadPreview =
          nextUnread && nextUnread > 0 ? (info.unreadPreview || a.unreadPreview) : undefined;
        return {
          ...a,
          name: nextName,
          avatarUrl: nextAvatar,
          unreadCount: nextUnread,
          unreadPreview: nextUnreadPreview,
          quotaPercent: info.percent !== undefined ? info.percent : a.quotaPercent,
          quotaRemaining: info.remaining || (info.loggedIn ? (a.quotaRemaining && a.quotaRemaining !== '未登录' ? a.quotaRemaining : '已登录') : '未登录'),
          quotaResetAt: info.resetAt || a.quotaResetAt,
          quotaSyncedAt: nowStr
        };
      })
    }));
  }, []);

  // 群聊核心：发消息并按当前群协作模式派发给成员（支持 @单独成员 或 @全体成员）
  const handleSendGroupMessage = useCallback(
    async ({
      group,
      text,
      mentionAccountId,
      autoSubmit
    }: {
      group: ChatGroupItem;
      text: string;
      mentionAccountId?: string | null;
      autoSubmit: boolean;
    }) => {
      const now = new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      const targetIds = mentionAccountId ? [mentionAccountId] : group.memberIds;
      const targetNames = targetIds
        .map((id) => state.accounts.find((a) => a.id === id)?.name)
        .filter(Boolean)
        .join('、');

      const userMsg: GroupChatMessage = {
        id: `gm-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        senderType: 'user',
        senderName: mentionAccountId ? `我 → @${targetNames}` : '我 → @全体成员',
        time: now,
        text,
        modeTag: group.mode === 'parallel' ? '并行' : group.mode === 'review' ? '评审' : group.mode === 'relay' ? '接力' : '拆单'
      };

      setState((prev) => ({
        ...prev,
        chatGroups: (prev.chatGroups || []).map((g) =>
          g.id === group.id ? { ...g, messages: [...g.messages, userMsg] } : g
        )
      }));

      // 保持留在群聊页体验流畅，后台并发呼叫所有协议 AI 与在线网页 AI，回答直接落入本群消息流
      const opts = { groupId: group.id };
      if (mentionAccountId) {
        await sendPromptToAccount(mentionAccountId, text, autoSubmit, opts);
      } else if (group.mode === 'commander') {
        const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
        const count = Math.min(lines.length, targetIds.length);
        await Promise.all(
          Array.from({ length: count }, (_, i) => sendPromptToAccount(targetIds[i], lines[i], autoSubmit, opts))
        );
      } else if (group.mode === 'review') {
        const [authorId, ...reviewers] = targetIds;
        const tasks: Promise<void>[] = [];
        if (authorId) tasks.push(sendPromptToAccount(authorId, `【群聊·主笔初稿】\n${text}`, autoSubmit, opts));
        for (const rid of reviewers) {
          tasks.push(sendPromptToAccount(rid, `【群聊·评审打磨】请针对以下议题给出批判性改进建议：\n${text}`, autoSubmit, opts));
        }
        await Promise.all(tasks);
      } else if (group.mode === 'relay') {
        const stages = ['第一棒·思路拆解', '第二棒·主体深化', '第三棒·精修交付', '第四棒·多平台改写'];
        for (let i = 0; i < targetIds.length; i++) {
          await sendPromptToAccount(targetIds[i], `【群聊接力 · ${stages[i] || `第${i + 1}棒`}】\n${text}`, autoSubmit, opts);
        }
      } else {
        await Promise.all(targetIds.map((id) => sendPromptToAccount(id, text, autoSubmit, opts)));
      }
      // 派发完仍保持当前停留在群聊界面，方便持续查看
      setActiveTab('groupchat');
    },
    [state.accounts, sendPromptToAccount]
  );

  // 一键抓取本群各成员窗口的最新回复汇总到群聊消息流
  const handlePullRepliesToGroup = useCallback(
    async (group: ChatGroupItem) => {
      const now = new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      const fetched: GroupChatMessage[] = [];

      for (const id of group.memberIds) {
        const acc = state.accounts.find((a) => a.id === id);
        if (!acc) continue;
        let reply = '';
        const handle = webviewHandlesRef.current.get(id);
        if (handle) {
          reply = await handle.readLatestReply();
        } else if (acc.category === 'ai' && acc.connMode === 'protocol' && acc.protocolMessages?.length) {
          for (let i = acc.protocolMessages.length - 1; i >= 0; i--) {
            if (acc.protocolMessages[i].role === 'assistant' && acc.protocolMessages[i].text.trim()) {
              reply = acc.protocolMessages[i].text.slice(0, 2000);
              break;
            }
          }
        }
        if (reply) {
          fetched.push({
            id: `rep-${Date.now()}-${id}`,
            senderType: 'agent',
            senderName: acc.name,
            accountId: acc.id,
            platform: acc.platform,
            time: now,
            text: reply
          });
        }
      }

      if (fetched.length === 0) {
        notify('暂未抓到新回复（请先点「唤醒全群窗口」并确认各模型已完成登录与回复）');
        return;
      }

      setState((prev) => ({
        ...prev,
        chatGroups: (prev.chatGroups || []).map((g) =>
          g.id === group.id ? { ...g, messages: [...g.messages, ...fetched] } : g
        )
      }));
      notify(`已成功汇总 ${fetched.length} 位群成员的最新回复到对话群`);
    },
    [state.accounts, notify]
  );

  // 从「协作」页一键发起独立对话群并自动派发首条需求
  const handleLaunchIndependentGroup = useCallback(
    async ({
      demand,
      mode,
      memberIds,
      autoSubmit
    }: {
      demand: string;
      mode: ChatGroupItem['mode'];
      memberIds: string[];
      autoSubmit: boolean;
    }) => {
      const matched = matchModelsForDemand(demand, state.accounts);
      const now = new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
      const finalMembers = memberIds.length > 0 ? memberIds : matched.memberIds;
      const newGroup: ChatGroupItem = {
        id: `grp-${Date.now().toString(36)}`,
        name: matched.name,
        scenario: matched.scenario,
        demand,
        mode,
        memberIds: finalMembers,
        createdAt: now,
        messages: [
          {
            id: `sys-${Date.now()}`,
            senderType: 'system',
            senderName: '协作自动建群',
            time: now,
            text: `已由「协作中心」为你自动匹配模型并建立专属对话群！${matched.reason}`
          }
        ]
      };
      setState((prev) => ({ ...prev, chatGroups: [newGroup, ...(prev.chatGroups || [])] }));
      setActiveGroupId(newGroup.id);
      setActiveTab('groupchat');
      await handleSendGroupMessage({ group: newGroup, text: demand, autoSubmit });
    },
    [state.accounts, handleSendGroupMessage]
  );

  const wakeGroupMembers = useCallback(
    (memberIds: string[]) => {
      const valid = memberIds.filter((id) => state.accounts.some((a) => a.id === id));
      if (valid.length === 0) return;
      const layout: LayoutMode = valid.length <= 1 ? 'tile-1' : valid.length === 2 ? 'tile-2' : valid.length === 3 ? 'tile-3' : 'tile-4';
      setState((prev) => ({
        ...prev,
        layoutMode: layout,
        openAccountIds: valid,
        accounts: prev.accounts.map((a) => (valid.includes(a.id) ? { ...a, status: 'online' } : a))
      }));
      setFocusedAccountId(valid[0]);
      setActiveTab('workspace');
      notify(`已将本群 ${valid.length} 位模型窗口平铺唤醒到工作台`);
    },
    [state.accounts, notify]
  );

  // 从所有已打开的 Muse / AI 隔离窗口同步最新用量与额度状态
  const syncAllOpenQuotas = async () => {
    const openIds = state.openAccountIds;
    if (openIds.length === 0) {
      notify('请先打开并登录至少 1 个 Muse / AI 窗口再同步用量');
      return;
    }
    const nowStr = new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
    let synced = 0;
    let exactNumCount = 0;
    let unlogged = 0;
    let sampleSummary = '';
    const updates = new Map<string, Partial<AccountItem>>();

    for (const id of openIds) {
      const handle = webviewHandlesRef.current.get(id);
      if (!handle) continue;
      const info = await handle.readQuotaInfo();
      const existing = state.accounts.find((a) => a.id === id);
      if (!info.loggedIn && !info.hasUsagePanel) {
        unlogged++;
        updates.set(id, { quotaRemaining: '未登录', quotaSyncedAt: nowStr });
      } else {
        synced++;
        const nextName = info.profileName?.trim()
          ? existing?.isMaster
            ? info.profileName.includes('主控')
              ? info.profileName.trim()
              : `${info.profileName.trim()} (主控)`
            : info.profileName.trim()
          : existing?.name;
        if (info.hasUsagePanel && (info.percent !== undefined || info.remaining)) {
          exactNumCount++;
          const parts: string[] = [];
          if (info.percent !== undefined) parts.push(`可用 ${info.percent}%`);
          if (info.remaining) parts.push(`剩余 ${info.remaining}`);
          sampleSummary = `${nextName || '账号'}（${parts.join(' · ')}）`;
          updates.set(id, {
            ...(nextName ? { name: nextName } : {}),
            avatarUrl: info.avatarUrl || existing?.avatarUrl,
            quotaPercent: info.percent,
            quotaRemaining: info.remaining || '已登录',
            quotaResetAt: info.resetAt,
            quotaSyncedAt: nowStr
          });
        } else {
          // 未打开官方「使用情况」面板时，保留上次精准同步过的真实数值，绝不误覆盖
          updates.set(id, {
            ...(nextName ? { name: nextName } : {}),
            avatarUrl: info.avatarUrl || existing?.avatarUrl,
            quotaRemaining:
              existing?.quotaRemaining && existing.quotaRemaining !== '未登录'
                ? existing.quotaRemaining
                : '已登录',
            quotaSyncedAt: nowStr
          });
        }
      }
    }

    setState((prev) => ({
      ...prev,
      accounts: prev.accounts.map((a) => (updates.has(a.id) ? { ...a, ...updates.get(a.id) } : a))
    }));

    if (exactNumCount > 0) {
      notify(`已精准同步官方真实额度：${sampleSummary}`);
    } else if (synced > 0) {
      notify(`已确认 ${synced} 个账号在线；在 Muse 网页左下角点「设置 → 通用」打开「使用情况」面板后即可 1 秒自动精准读取剩余额度`);
    } else {
      notify(`当前打开的 ${unlogged} 个窗口尚未登录，请在窗口中完成登录`);
    }
  };

  const testSingleAccount = async (accountId: string) => {
    const acc = state.accounts.find((a) => a.id === accountId);
    if (!acc || !window.aihub) return;
    notify(`正在检测「${acc.name}」的出口 IP 与延迟...`);
    const res = await window.aihub.testAccountProxy({
      partition: acc.partition,
      proxyUrl: acc.proxyUrl || 'system://'
    });

    setState((prev) => ({
      ...prev,
      accounts: prev.accounts.map((a) => {
        if (a.id !== accountId) return a;
        if (res.ok) {
          return {
            ...a,
            ip: res.ip,
            countryCode: res.countryCode,
            region: res.region,
            latency: res.latency,
            status: prev.openAccountIds.includes(a.id) ? 'online' : 'idle',
            lastCheckedAt: Date.now()
          };
        }
        return { ...a, status: 'error', region: res.error || '代理不可达', latency: undefined, lastCheckedAt: Date.now() };
      })
    }));

    if (res.ok) notify(`「${acc.name}」检测成功：${res.ip} (${res.countryCode}) · ${res.latency}ms`);
    else notify(`「${acc.name}」检测失败：${res.error || '请检查代理'}`);
  };

  const testAllAccounts = async () => {
    if (testingAll || !window.aihub) return;
    setTestingAll(true);
    notify(`开始对全部 ${state.accounts.length} 个隔离账号执行出口 IP 检测...`);
    const list = [...state.accounts];
    const batchSize = 4;
    let okCount = 0;

    for (let i = 0; i < list.length; i += batchSize) {
      const slice = list.slice(i, i + batchSize);
      const results = await Promise.all(
        slice.map(async (acc) => {
          const r = await window.aihub!.testAccountProxy({
            partition: acc.partition,
            proxyUrl: acc.proxyUrl || 'system://'
          });
          if (r.ok) okCount++;
          return { id: acc.id, r };
        })
      );

      setState((prev) => ({
        ...prev,
        accounts: prev.accounts.map((a) => {
          const hit = results.find((x) => x.id === a.id);
          if (!hit) return a;
          if (hit.r.ok) {
            return {
              ...a,
              ip: hit.r.ip,
              countryCode: hit.r.countryCode,
              region: hit.r.region,
              latency: hit.r.latency,
              status: prev.openAccountIds.includes(a.id) ? 'online' : 'idle',
              lastCheckedAt: Date.now()
            };
          }
          return { ...a, status: 'error', region: hit.r.error || '连接失败', latency: undefined, lastCheckedAt: Date.now() };
        })
      }));
    }

    setTestingAll(false);
    recordApprovalAudit('全员环境体检', `完成 ${list.length} 个隔离账号出口检测，连通 ${okCount} 个`);
    notify(`全员检测完成：${okCount}/${list.length} 个账号网络正常`);
  };

  // 响应本地 MCP 服务的远程操控指令（来自本机 Antigravity / Cursor / 脚本）
  useEffect(() => {
    const unsub = window.aihub?.onMcpCommand(({ action, accountId, prompt, autoSubmit }) => {
      if (action === 'wake_account' && accountId) {
        openAccountInWorkspace(accountId);
        notify(`本地 MCP 已远程唤醒账号窗口`);
      } else if (action === 'send_prompt' && accountId && prompt) {
        sendPromptToAccount(accountId, prompt, Boolean(autoSubmit));
        notify(`本地 MCP 已远程下发指令到指定账号`);
      }
    });
    return () => unsub?.();
  }, [openAccountInWorkspace, sendPromptToAccount, notify]);

  const handleApplySingBoxMappings = async (mappings: SingBoxMapping[], autoBindAccounts: boolean) => {
    const mappedNodes: ProxyNode[] = mappings.map((m) => ({
      id: `sb-${m.localPort}`,
      label: `[内核:${m.localPort}] ${m.label}`,
      protocol: 'http',
      proxyUrl: m.localProxyUrl,
      region: m.region,
      countryCode: m.countryCode,
      status: 'good',
      source: 'port-range'
    }));

    const existingWithoutOldSb = state.proxies.filter((p) => !p.id.startsWith('sb-'));
    const nextProxies = [...existingWithoutOldSb, ...mappedNodes];

    let nextAccounts = state.accounts;
    if (autoBindAccounts && mappedNodes.length > 0) {
      nextAccounts = state.accounts.map((acc, idx) => {
        const chosen = mappedNodes[idx % mappedNodes.length];
        return {
          ...acc,
          proxyUrl: chosen.proxyUrl,
          proxyNodeId: chosen.id,
          countryCode: chosen.countryCode,
          region: chosen.region
        };
      });
      for (const acc of nextAccounts) {
        await window.aihub?.applyProxy({
          partition: acc.partition,
          proxyUrl: acc.proxyUrl || 'system://',
          userAgent: acc.userAgent,
          countryCode: acc.countryCode
        });
      }
    }

    setState((prev) => ({ ...prev, proxies: nextProxies, accounts: nextAccounts }));
    recordApprovalAudit(
      'sing-box 内核多端口映射',
      `已映射 ${mappings.length} 个独立本地端口${autoBindAccounts ? '并自动绑定给全部隔离账号' : ''}`
    );
  };

  const assignProxyToAccount = async (
    accountId: string,
    proxyUrl: string,
    proxyNodeId?: string,
    countryCode?: string,
    region?: string
  ) => {
    const acc = state.accounts.find((a) => a.id === accountId);
    if (!acc) return;
    await window.aihub?.applyProxy({
      partition: acc.partition,
      proxyUrl,
      userAgent: acc.userAgent,
      countryCode: countryCode || acc.countryCode
    });
    setState((prev) => ({
      ...prev,
      accounts: prev.accounts.map((a) =>
        a.id === accountId
          ? { ...a, proxyUrl, proxyNodeId, countryCode: countryCode || a.countryCode, region: region || a.region }
          : a
      )
    }));
    notify(`已为「${acc.name}」绑定代理：${proxyUrl}`);
  };

  const batchAssignProxies = async (mode: 'random' | 'sequential' | 'missing') => {
    const rawPool = state.proxies.filter(
      (p) => ['http', 'https', 'socks5'].includes(p.protocol) && p.proxyUrl !== 'direct://' && p.proxyUrl !== 'system://'
    );
    // 分配前自动校验哪些本地端口真的开着，绝不分配死端口！
    const pool: ProxyNode[] = [];
    for (const p of rawPool) {
      const check = await window.aihub?.checkLocalProxyAlive({ proxyUrl: p.proxyUrl });
      if (!check || check.alive) pool.push(p);
    }

    if (pool.length === 0) {
      notify('未检测到活跃的独立代理端口，已保持国内号本地直连、海外号跟随系统代理');
      return;
    }

    const updatedAccounts = state.accounts.map((acc, idx) => {
      // 国内平台自动保持本地网络直连，绝不浪费海外代理
      if (isDomesticAccount(acc.platform, acc.url)) {
        return { ...acc, proxyUrl: 'direct://', region: '本地网络直连', countryCode: 'CN' };
      }
      if (mode === 'missing' && acc.proxyUrl && acc.proxyUrl !== 'direct://' && acc.proxyUrl !== 'system://') return acc;
      const chosen = mode === 'random' ? pool[Math.floor(Math.random() * pool.length)] : pool[idx % pool.length];
      return {
        ...acc,
        proxyUrl: chosen.proxyUrl,
        proxyNodeId: chosen.id,
        countryCode: chosen.countryCode,
        region: chosen.region
      };
    });

    for (const acc of updatedAccounts) {
      await window.aihub?.applyProxy({
        partition: acc.partition,
        proxyUrl: acc.proxyUrl || (isDomesticAccount(acc.platform, acc.url) ? 'direct://' : 'system://'),
        userAgent: acc.userAgent,
        countryCode: acc.countryCode
      });
    }

    setState((prev) => ({ ...prev, accounts: updatedAccounts }));
    notify(`已完成「${mode === 'random' ? '随机' : mode === 'sequential' ? '顺序' : '补全未分配'}」分配（国内站点保持本地直连，仅海外站点分配代理）`);
  };

  // 一键智能分流修复：国内号全部切本地网络直连，海外号全部切本机系统代理并立即生效
  const smartRepairAllNetworks = async () => {
    const fixed = state.accounts.map((acc) => {
      if (isDomesticAccount(acc.platform, acc.url)) {
        return { ...acc, proxyUrl: 'direct://', region: '本地网络直连', countryCode: 'CN', status: state.openAccountIds.includes(acc.id) ? ('online' as const) : ('idle' as const) };
      }
      return { ...acc, proxyUrl: 'system://', region: '跟随系统代理', countryCode: acc.countryCode || 'SYS', status: state.openAccountIds.includes(acc.id) ? ('online' as const) : ('idle' as const) };
    });
    for (const acc of fixed) {
      await window.aihub?.applyProxy({
        partition: acc.partition,
        proxyUrl: acc.proxyUrl,
        userAgent: acc.userAgent,
        countryCode: acc.countryCode
      });
    }
    setState((prev) => ({ ...prev, accounts: fixed }));
    // 同时刷新当前打开的所有窗口，立刻恢复连通
    for (const handle of webviewHandlesRef.current.values()) {
      handle.reload();
    }
    notify('已一键完成智能分流：所有国内站点直连本地网络，海外站点自动跟随系统代理');
  };

  const resetSlowProxies = async () => {
    const slow = state.accounts.filter((a) => a.latency && a.latency > 1000);
    for (const acc of slow) {
      await window.aihub?.applyProxy({ partition: acc.partition, proxyUrl: 'system://', userAgent: acc.userAgent });
    }
    setState((prev) => ({
      ...prev,
      accounts: prev.accounts.map((a) =>
        a.latency && a.latency > 1000 ? { ...a, proxyUrl: 'system://', region: '已重置为系统代理', latency: undefined } : a
      )
    }));
    recordApprovalAudit('一键弃用高延迟慢节点', `已将 ${slow.length} 个超过 1000ms 的账号切回系统默认代理`);
    notify(`已弃用 ${slow.length} 个慢节点，可重新分配新端口`);
  };

  const createAccounts = ({
    name,
    platform,
    url,
    badge,
    color,
    iconUrl,
    category,
    count
  }: {
    name: string;
    platform: string;
    url: string;
    badge: string;
    color: string;
    iconUrl?: string;
    category: AccountCategory;
    count: number;
  }) => {
    const domestic = isDomesticAccount(platform, url);
    const created: AccountItem[] = [];
    for (let i = 0; i < count; i++) {
      const id = `acc-${Date.now().toString(36)}-${i}`;
      created.push({
        id,
        name: count > 1 ? `${name}-${i + 1}` : name,
        platform,
        category,
        url,
        badge,
        color,
        iconUrl,
        partition: `persist:aihub-${id}`,
        status: 'idle',
        proxyUrl: domestic ? 'direct://' : 'system://',
        region: domestic ? '本地网络直连' : '跟随系统代理',
        countryCode: domestic ? 'CN' : 'SYS',
        avatarVariant: (state.accounts.length + i) % 4,
        zoomFactor: state.globalZoom,
        userAgent: USER_AGENT_POOL[(state.accounts.length + i) % USER_AGENT_POOL.length],
        sentCount: 0
      });
    }
    setState((prev) => ({
      ...prev,
      pinnedPlatforms: Array.from(new Set([...(prev.pinnedPlatforms || []), platform])),
      accounts: [...prev.accounts, ...created]
    }));
    setSelectedPlatform(platform);
    // 无论建 1 个还是批量建多个，立即打开并聚焦首个新窗口，避免「只加列表没弹窗口」
    if (created.length > 0) openAccountInWorkspace(created[0].id);
    notify(`已创建 ${created.length} 个独立隔离账号，并已将「${platform}」拉到左侧菜单栏`);
  };

  const quickAddInPlatform = (platformName: string) => {
    const sample = state.accounts.find((a) => a.platform === platformName);
    const preset = PLATFORM_PRESETS.find((p) => p.name === platformName);
    const nextNum = state.accounts.filter((a) => a.platform === platformName).length + 1;
    const id = `acc-${Date.now().toString(36)}`;
    const nextAcc: AccountItem = {
      id,
      name: `${platformName}-${nextNum}`,
      platform: platformName,
      category: sample?.category || preset?.category || 'ai',
      url: sample?.url || preset?.url || 'https://muse.ai/',
      badge: sample?.badge || preset?.badge || platformName.slice(0, 1),
      color: sample?.color || preset?.color || '#2563eb',
      partition: `persist:aihub-${id}`,
      status: 'idle',
      region: sample?.region || '自动系统代理',
      countryCode: sample?.countryCode || 'SYS',
      avatarVariant: nextNum % 4,
      zoomFactor: state.globalZoom,
      userAgent: USER_AGENT_POOL[nextNum % USER_AGENT_POOL.length],
      sentCount: 0
    };
    setState((prev) => ({ ...prev, accounts: [...prev.accounts, nextAcc] }));
    openAccountInWorkspace(id);
    notify(`已一键新增并唤醒独立账号「${nextAcc.name}」`);
  };

  const cloneAccount = (acc: AccountItem) => {
    const sameCount = state.accounts.filter((a) => a.platform === acc.platform).length + 1;
    const id = `acc-${Date.now().toString(36)}`;
    const cloned: AccountItem = {
      ...acc,
      id,
      isMaster: false,
      name: `${acc.platform}-${sameCount}`,
      partition: `persist:aihub-${id}`,
      status: 'idle',
      ip: undefined,
      latency: undefined,
      deskPos: undefined,
      avatarVariant: sameCount % 4,
      userAgent: USER_AGENT_POOL[sameCount % USER_AGENT_POOL.length],
      sentCount: 0
    };
    setState((prev) => ({ ...prev, accounts: [...prev.accounts, cloned] }));
    notify(`已克隆独立小号「${cloned.name}」`);
  };

  const openPlatformFromDock = (platformId: string) => {
    const preset = PLATFORM_PRESETS.find((p) => p.id === platformId);
    if (!preset) return;
    setSelectedPlatform('SOCIAL_MATRIX');
    const existing = state.accounts.find((a) => a.platform === preset.name);
    if (existing) openAccountInWorkspace(existing.id);
    else {
      createAccounts({
        name: `${preset.name}-1`,
        platform: preset.name,
        url: preset.url,
        badge: preset.badge,
        color: preset.color,
        category: preset.category,
        count: 1
      });
    }
  };

  const rescanSkills = async (dirs?: string[]) => {
    if (!window.aihub) return;
    const targetDirs = dirs ?? state.extraSkillDirs;
    const res = await window.aihub.scanSkills({ extraDirs: targetDirs });
    if (res.ok) {
      setSkills(res.skills || []);
      notify(`已扫描加载 ${res.skills.length} 个本地技能`);
    }
  };

  const addLocalSkillDir = async () => {
    if (!window.aihub) return;
    const res = await window.aihub.pickSkillDir();
    if (res.ok && res.dir) {
      const nextDirs = Array.from(new Set([...state.extraSkillDirs, res.dir]));
      setState((prev) => ({ ...prev, extraSkillDirs: nextDirs }));
      await rescanSkills(nextDirs);
    }
  };

  const handleBatchInstallSkills = async ({
    skills: selectedSkills,
    accountIds,
    autoSubmit
  }: {
    skills: SkillItem[];
    accountIds: string[];
    autoSubmit: boolean;
  }) => {
    const bundle = selectedSkills
      .map((s, i) => `【技能 ${i + 1}：${s.name}】\n${s.content.trim()}`)
      .join('\n\n---\n\n');
    const prompt = `请你记住并严格遵循以下我为你安装的本地技能规范，后续对话直接按此标准执行。收到请简短回复“已装好技能”：\n\n${bundle}`;
    for (const id of accountIds) {
      await sendPromptToAccount(id, prompt, autoSubmit);
    }
    notify(`已向 ${accountIds.length} 个账号批量下发 ${selectedSkills.length} 个技能包`);
  };

  const handleExportBackup = async () => {
    const passphrase = window.prompt('可选：输入备份加密口令（至少 4 位，强烈建议设置以保护账号资产；留空则导出普通 JSON）', '') || '';
    if (passphrase && passphrase.trim().length < 4) {
      notify('加密口令至少需要 4 个字符，已取消导出');
      return;
    }
    const res = await window.aihub?.exportBackup(
      passphrase.trim() ? { payload: state, passphrase: passphrase.trim() } : state
    );
    if (res?.ok) {
      notify(res.encrypted ? `已导出 AES-256 加密备份：${res.filePath}` : `备份已保存到：${res.filePath}（未加密，请妥善保管）`);
    }
  };

  const handleImportBackup = async () => {
    const first = await window.aihub?.importBackup();
    if (!first || first.canceled) return;
    if (!first.ok && first.code === 'PASSPHRASE_REQUIRED' && first.filePath) {
      const passphrase = window.prompt('检测到这是一个加密备份文件，请输入解密口令：', '') || '';
      if (!passphrase) return;
      const second = await window.aihub?.importBackup({ filePath: first.filePath, passphrase });
      if (second?.ok && second.data && Array.isArray(second.data.accounts)) {
        setState(second.data);
        notify(`已成功解密并恢复备份（包含 ${second.data.accounts.length} 个账号）`);
      } else {
        notify(second?.error || '解密失败，请核对口令');
      }
      return;
    }
    if (first.ok && first.data && Array.isArray(first.data.accounts)) {
      setState(first.data);
      notify(`已恢复备份（包含 ${first.data.accounts.length} 个账号）`);
    } else if (!first.ok) {
      notify(first.error || '读取备份文件失败');
    }
  };

  const autoArrangeDesks = () => {
    setState((prev) => {
      let workIdx = 0;
      let napIdx = 0;
      return {
        ...prev,
        accounts: prev.accounts.map((acc) => {
          if (acc.isMaster) return { ...acc, deskPos: { x: 0.16, y: 0.27 } };
          const isOnline = prev.openAccountIds.includes(acc.id);
          if (isOnline) {
            const col = workIdx % 5;
            const row = Math.floor(workIdx / 5) % 3;
            workIdx++;
            return { ...acc, deskPos: { x: 0.39 + col * 0.125, y: 0.22 + row * 0.16 } };
          }
          const col = napIdx % 4;
          const row = Math.floor(napIdx / 4) % 2;
          napIdx++;
          return { ...acc, deskPos: { x: 0.08 + col * 0.072, y: 0.75 + row * 0.11 } };
        })
      };
    });
    notify('已按在线工作 / 咖啡休眠状态自动整理全部工位');
  };

  // 副屏独立子窗口渲染模式（拖到第二块显示器常驻盯盘）
  if (detachedTab) {
    return (
      <div className="app-shell">
        <div className="main-body">
          <main className="center-stage">
            {detachedTab === 'office' && (
              <OfficeCanvas
                accounts={state.accounts}
                openAccountIds={state.openAccountIds}
                proxies={state.proxies}
                resolvedMode={resolvedMode}
                testingAll={testingAll}
                onSelectAccountToWorkspace={(id) => notify(`请在主工作台操作账号 ${id}`)}
                onUpdateDeskPos={(id, pos) =>
                  setState((prev) => ({
                    ...prev,
                    accounts: prev.accounts.map((a) => (a.id === id ? { ...a, deskPos: pos } : a))
                  }))
                }
                onSwitchToCards={() => setActiveTab('overview')}
                onBackToWorkspace={() => window.aihub?.windowControl('close')}
                onTestAll={testAllAccounts}
                onAutoArrangeDesks={autoArrangeDesks}
              />
            )}
            {detachedTab === 'proxy' && (
              <ProxyPoolView
                accounts={state.accounts}
                proxies={state.proxies}
                testingAll={testingAll}
                onAddProxies={(nodes: ProxyNode[]) => {
                  setState((prev) => ({ ...prev, proxies: [...prev.proxies, ...nodes] }));
                  notify(`已新增 ${nodes.length} 个节点`);
                }}
                onDeleteProxy={(id) =>
                  setState((prev) => ({ ...prev, proxies: prev.proxies.filter((p) => p.id !== id) }))
                }
                onAssignProxyToAccount={assignProxyToAccount}
                onBatchAssign={batchAssignProxies}
                onTestSingleAccount={testSingleAccount}
                onTestAllAccounts={testAllAccounts}
                onApplySingBoxMappings={handleApplySingBoxMappings}
                onNotify={notify}
              />
            )}
            {detachedTab === 'groupchat' && (
              <GroupChatHubView
                accounts={state.accounts}
                groups={state.chatGroups || []}
                activeGroupId={activeGroupId}
                openAccountIds={state.openAccountIds}
                onSelectGroup={setActiveGroupId}
                onCreateGroup={(g) => {
                  setState((prev) => ({ ...prev, chatGroups: [g, ...(prev.chatGroups || [])] }));
                  setActiveGroupId(g.id);
                }}
                onUpdateGroup={(id, patch) =>
                  setState((prev) => ({
                    ...prev,
                    chatGroups: (prev.chatGroups || []).map((g) => (g.id === id ? { ...g, ...patch } : g))
                  }))
                }
                onDeleteGroup={(id) =>
                  setState((prev) => ({
                    ...prev,
                    chatGroups: (prev.chatGroups || []).filter((g) => g.id !== id)
                  }))
                }
                onSendGroupMessage={handleSendGroupMessage}
                onPullRepliesToGroup={handlePullRepliesToGroup}
                onWakeGroupMembers={wakeGroupMembers}
                onWakeSingleAccount={openAccountInWorkspace}
              />
            )}
            {detachedTab === 'overview' && (
              <OverviewGrid
                accounts={state.accounts}
                openAccountIds={state.openAccountIds}
                testingAll={testingAll}
                onOpenAccount={(id) => notify(`账号 ${id} 已标记`)}
                onTestSingle={testSingleAccount}
                onTestAll={testAllAccounts}
                onSwitchToOffice={() => window.aihub?.openDetachedWindow({ tab: 'office', title: '2D 机能办公室' })}
              />
            )}
          </main>
        </div>
        <div className="toast-stack">
          {toasts.map((t) => (
            <div key={t.id} className="toast-item">
              {t.text}
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="app-shell">
      <TopNavBar
        activeTab={activeTab}
        onChangeTab={setActiveTab}
        theme={state.theme}
        resolvedMode={resolvedMode}
        onChangeTheme={(theme: ThemeId) => setState((prev) => ({ ...prev, theme }))}
        onOpenTeamSkills={() => setTeamSkillsOpen(true)}
        onOpenSkills={() => setSkillsOpen(true)}
        onOpenToolbox={() => setToolboxOpen(true)}
        onOpenAiButler={() => setAiButlerOpen(true)}
        onOpenTranslate={() => setTranslateOpen(true)}
        onOpenCookie={() => {
          setCookieTargetId(focusedAccountId || state.accounts[0]?.id || null);
          setCookieOpen(true);
        }}
        onOpenDesktopAi={() => setDesktopAiOpen(true)}
        onMenuOpenChange={setTopMenuOpen}
        isMaximized={isMaximized}
        skillCount={skills.length}
        availableUpdateVersion={availableUpdate?.latestVersion}
        onOpenUpdateModal={() => {
          if (availableUpdate) setUpdateModalData(availableUpdate);
          else checkAppUpdate(false);
        }}
      />

      <div className="main-body">
        <LeftLauncher
          accounts={state.accounts}
          openAccountIds={state.openAccountIds}
          selectedPlatform={selectedPlatform}
          pinnedPlatforms={state.pinnedPlatforms || []}
          platformOrder={state.platformOrder || []}
          detectedApps={detectedApps}
          onSelectPlatform={(plat) => {
            setSelectedPlatform(plat);
            if (plat !== 'ALL') {
              const pinnedSet = new Set(state.pinnedPlatforms || []);
              const counts = new Map<string, number>();
              for (const a of state.accounts) counts.set(a.platform, (counts.get(a.platform) || 0) + 1);
              const matchOpen = state.accounts.find(
                (a) =>
                  state.openAccountIds.includes(a.id) &&
                  (plat === 'SOCIAL_MATRIX'
                    ? a.category === 'social' &&
                      a.platform !== '谷歌邮箱' &&
                      !pinnedSet.has(a.platform) &&
                      (counts.get(a.platform) || 0) < 2
                    : a.platform === plat)
              );
              if (matchOpen) {
                setFocusedAccountId(matchOpen.id);
              } else if (plat === 'SOCIAL_MATRIX' || plat !== '谷歌邮箱') {
                // 若当前停留在谷歌邮箱融合窗，而点击了其他空分类（如自媒体矩阵），立即隐藏融合窗，绝不误弹谷歌邮箱！
                const curFocused = state.accounts.find((a) => a.id === focusedAccountId);
                if (curFocused && curFocused.platform === '谷歌邮箱') {
                  window.aihub?.hideAllDockedChrome?.();
                  const nonGmailOpen = state.accounts.find(
                    (a) => state.openAccountIds.includes(a.id) && a.platform !== '谷歌邮箱'
                  );
                  if (nonGmailOpen) setFocusedAccountId(nonGmailOpen.id);
                }
              }
            }
          }}
          onChangePlatformOrder={(order, reason) => {
            setState((prev) => ({ ...prev, platformOrder: order }));
            if (reason) notify(reason);
          }}
          onOpenNewAccount={() => setNewAccountOpen(true)}
          onLaunchApp={async (app) => {
            const res = await window.aihub?.launchApp({ execPath: app.execPath });
            if (res?.ok) notify(`正在唤起本机 ${app.name}...`);
            else notify(res?.error || `启动 ${app.name} 失败`);
          }}
          onOpenDesktopAi={() => setDesktopAiOpen(true)}
          onOpenDataFolder={() => window.aihub?.openPath(userDataDir)}
        />

        {!sidebarCollapsed && (
        <AccountSidebar
          selectedPlatform={selectedPlatform}
          pinnedPlatforms={state.pinnedPlatforms || []}
          accounts={state.accounts}
          openAccountIds={state.openAccountIds}
          focusedAccountId={focusedAccountId}
          testingAll={testingAll}
          onSelectAccount={openAccountInWorkspace}
          onOpenNewAccount={() => setNewAccountOpen(true)}
          onQuickAddInPlatform={quickAddInPlatform}
          onCloneAccount={cloneAccount}
          onEditAccount={(acc) => setEditingAccount(acc)}
          onConfigureProxy={(acc) => setProxyTargetAccount(acc)}
          onPinPlatformToRail={pinPlatformToRail}
          onReorderAccounts={(draggedId, targetId, insertAfter) => {
            setState((prev) => {
              const list = [...prev.accounts];
              const fromIdx = list.findIndex((a) => a.id === draggedId);
              if (fromIdx === -1) return prev;
              const [moved] = list.splice(fromIdx, 1);
              const toIdx = list.findIndex((a) => a.id === targetId);
              if (toIdx === -1) return prev;
              list.splice(insertAfter ? toIdx + 1 : toIdx, 0, moved);
              return { ...prev, accounts: list };
            });
          }}
          onDeleteAccount={(id) => {
            setState((prev) => ({
              ...prev,
              accounts: prev.accounts.filter((a) => a.id !== id),
              openAccountIds: prev.openAccountIds.filter((x) => x !== id)
            }));
            notify('已移除该隔离账号');
          }}
          onOpenCookieFor={(id) => {
            setCookieTargetId(id);
            setCookieOpen(true);
          }}
          onTestSingleAccount={testSingleAccount}
          onTestAllAccounts={testAllAccounts}
          onSyncQuota={syncAllOpenQuotas}
        />
        )}

        <main className="center-stage">
          <div
            style={
              activeTab === 'workspace'
                ? { display: 'flex', flex: 1, minHeight: 0 }
                : {
                    position: 'fixed',
                    left: -12000,
                    top: 0,
                    width: 1100,
                    height: 760,
                    display: 'flex',
                    opacity: 0,
                    pointerEvents: 'none',
                    zIndex: -1
                  }
            }
          >
            <WorkspaceArea
              accounts={state.accounts}
              openAccountIds={state.openAccountIds}
              focusedAccountId={focusedAccountId}
              selectedPlatform={selectedPlatform}
              layoutMode={state.layoutMode}
              globalZoom={state.globalZoom ?? 1.0}
              showDispatchPanel={showDispatchPanel}
              sidebarCollapsed={sidebarCollapsed}
              onToggleSidebar={() => setSidebarCollapsed((v) => !v)}
              testingAll={testingAll}
              webviewPreloadUrl={webviewPreloadUrl}
              dockedChromeIds={dockedChromeIds}
              suppressDockedChrome={isDockedSuppressed}
              dockSyncTick={dockSyncTick}
              onSetAccountDocked={(id, docked) => {
                setDockedChromeIds((prev) => (docked ? Array.from(new Set([...prev, id])) : prev.filter((x) => x !== id)));
                setState((prev) => ({
                  ...prev,
                  accounts: prev.accounts.map((a) => (a.id === id ? { ...a, preferDockedChrome: docked } : a))
                }));
              }}
              onFocusAccount={setFocusedAccountId}
              onReloadFocused={() => {
                if (focusedAccountId) webviewHandlesRef.current.get(focusedAccountId)?.reload();
              }}
              onCloseAccount={closeAccountWindow}
              onCloseAllAccounts={closeAllAccounts}
              onSleepOtherAccounts={sleepOtherAccounts}
              onSetAccountHomeUrl={(id, url) => {
                setState((prev) => ({
                  ...prev,
                  accounts: prev.accounts.map((a) => (a.id === id ? { ...a, url } : a))
                }));
                notify('已将当前网址设为该账号的默认打开主页');
              }}
              onQuotaDetected={handleQuotaDetected}
              onNotify={notify}
              onChangeLayout={(layoutMode: LayoutMode) => setState((prev) => ({ ...prev, layoutMode }))}
              onChangeGlobalZoom={(z) =>
                setState((prev) => ({
                  ...prev,
                  globalZoom: z,
                  accounts: prev.accounts.map((a) => ({ ...a, zoomFactor: z }))
                }))
              }
              onUpdateAccountZoom={(id, z) =>
                setState((prev) => ({
                  ...prev,
                  accounts: prev.accounts.map((a) => (a.id === id ? { ...a, zoomFactor: z } : a))
                }))
              }
              onToggleDispatchPanel={() => setShowDispatchPanel((v) => !v)}
              onOpenOffice={() => setActiveTab('office')}
              onOpenGroupChat={() => setActiveTab('groupchat')}
              onTestSingleAccount={testSingleAccount}
              onTestAllAccounts={testAllAccounts}
              onOpenCookie={(id) => {
                setCookieTargetId(id);
                setCookieOpen(true);
              }}
              onConfigureAccountProxy={(acc) => setProxyTargetAccount(acc)}
              onGoProxySettings={() => setActiveTab('proxy')}
              onChangeAccountConnMode={async (id, mode) => {
                if (mode === 'protocol') {
                  await window.aihub?.closeDockedChrome?.({ accountId: id });
                  setDockedChromeIds((prev) => prev.filter((x) => x !== id));
                }
                setState((prev) => ({
                  ...prev,
                  accounts: prev.accounts.map((a) => (a.id === id ? { ...a, connMode: mode } : a))
                }));
                const target = state.accounts.find((a) => a.id === id);
                notify(
                  mode === 'protocol'
                    ? `已为「${target?.name || 'AI'}」开启 ⚡ 官方协议直连模式（零内存、群聊 100% 全自动）`
                    : `已将「${target?.name || 'AI'}」切回网页浏览模式`
                );
              }}
              onUpdateAccountApiConfig={(id, cfg: AccountApiConfig) => {
                setState((prev) => ({
                  ...prev,
                  accounts: prev.accounts.map((a) => (a.id === id ? { ...a, apiConfig: cfg } : a))
                }));
              }}
              onUpdateProtocolMessages={(id, msgs: ProtocolMessage[]) => {
                setState((prev) => ({
                  ...prev,
                  accounts: prev.accounts.map((a) => (a.id === id ? { ...a, protocolMessages: msgs } : a))
                }));
              }}
              onRegisterHandle={registerHandle}
            />
          </div>

          {activeTab === 'office' && (
            <OfficeCanvas
              accounts={state.accounts}
              openAccountIds={state.openAccountIds}
              proxies={state.proxies}
              resolvedMode={resolvedMode}
              testingAll={testingAll}
              onSelectAccountToWorkspace={openAccountInWorkspace}
              onUpdateDeskPos={(id, pos) =>
                setState((prev) => ({
                  ...prev,
                  accounts: prev.accounts.map((a) => (a.id === id ? { ...a, deskPos: pos } : a))
                }))
              }
              onSwitchToCards={() => setActiveTab('overview')}
              onBackToWorkspace={() => setActiveTab('workspace')}
              onDetachWindow={() => window.aihub?.openDetachedWindow({ tab: 'office', title: '2D 机能办公室' })}
              onTestAll={testAllAccounts}
              onAutoArrangeDesks={autoArrangeDesks}
            />
          )}

          {activeTab === 'overview' && (
            <OverviewGrid
              accounts={state.accounts}
              openAccountIds={state.openAccountIds}
              testingAll={testingAll}
              onOpenAccount={openAccountInWorkspace}
              onTestSingle={testSingleAccount}
              onTestAll={testAllAccounts}
              onSwitchToOffice={() => setActiveTab('office')}
            />
          )}

          {activeTab === 'groupchat' && (
            <GroupChatHubView
              accounts={state.accounts}
              groups={state.chatGroups || []}
              activeGroupId={activeGroupId}
              openAccountIds={state.openAccountIds}
              onSelectGroup={setActiveGroupId}
              onCreateGroup={(g) => {
                setState((prev) => ({ ...prev, chatGroups: [g, ...(prev.chatGroups || [])] }));
                setActiveGroupId(g.id);
                notify(`已创建专属对话群「${g.name}」`);
              }}
              onUpdateGroup={(id, patch) =>
                setState((prev) => ({
                  ...prev,
                  chatGroups: (prev.chatGroups || []).map((g) => (g.id === id ? { ...g, ...patch } : g))
                }))
              }
              onDeleteGroup={(id) => {
                setState((prev) => ({
                  ...prev,
                  chatGroups: (prev.chatGroups || []).filter((g) => g.id !== id)
                }));
                notify('已解散该对话群');
              }}
              onSendGroupMessage={handleSendGroupMessage}
              onPullRepliesToGroup={handlePullRepliesToGroup}
              onWakeGroupMembers={wakeGroupMembers}
              onWakeSingleAccount={openAccountInWorkspace}
              typingAccountIds={groupTypingMap[activeGroupId || state.chatGroups?.[0]?.id || ''] || []}
              onOpenNewAccount={() => setNewAccountOpen(true)}
              onQuickAddAiToGroup={(platformName, groupId) => {
                const preset = PLATFORM_PRESETS.find((p) => p.name === platformName);
                if (!preset) return;
                const existing = state.accounts.find((a) => a.platform === platformName);
                if (existing) {
                  setState((prev) => ({
                    ...prev,
                    chatGroups: (prev.chatGroups || []).map((g) =>
                      g.id === groupId && !g.memberIds.includes(existing.id)
                        ? { ...g, memberIds: [...g.memberIds, existing.id] }
                        : g
                    )
                  }));
                  notify(`已将「${existing.name}」拉入当前群聊`);
                  return;
                }
                const id = `acc-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
                const domestic = isDomesticAccount(preset.name, preset.url);
                const newAcc: AccountItem = {
                  id,
                  name: `${preset.name}-1`,
                  platform: preset.name,
                  category: preset.category,
                  url: preset.url,
                  badge: preset.badge,
                  color: preset.color,
                  partition: `persist:aihub-${id}`,
                  status: 'idle',
                  proxyUrl: domestic ? 'direct://' : 'system://',
                  region: domestic ? '本地网络直连' : '自动跟随系统代理',
                  countryCode: domestic ? 'CN' : 'US',
                  avatarVariant: state.accounts.length % 4,
                  zoomFactor: state.globalZoom ?? 1.0,
                  userAgent: USER_AGENT_POOL[state.accounts.length % USER_AGENT_POOL.length],
                  sentCount: 0
                };
                window.aihub?.applyProxy({
                  partition: newAcc.partition,
                  proxyUrl: newAcc.proxyUrl || 'system://',
                  userAgent: newAcc.userAgent,
                  countryCode: newAcc.countryCode
                });
                setState((prev) => ({
                  ...prev,
                  accounts: [...prev.accounts, newAcc],
                  chatGroups: (prev.chatGroups || []).map((g) =>
                    g.id === groupId ? { ...g, memberIds: [...g.memberIds, newAcc.id] } : g
                  )
                }));
                notify(`已一键新增独立账号「${newAcc.name}」并同步拉入当前群聊！`);
              }}
              onDetachWindow={() => window.aihub?.openDetachedWindow({ tab: 'groupchat', title: 'AI 专属群聊中心' })}
            />
          )}

          {activeTab === 'collaboration' && (
            <CollaborationView
              accounts={state.accounts}
              openAccountIds={state.openAccountIds}
              logs={state.dispatchLogs}
              onSendToAccount={sendPromptToAccount}
              onWakeAccount={openAccountInWorkspace}
              onLaunchIndependentGroup={handleLaunchIndependentGroup}
              onNotify={notify}
            />
          )}

          {activeTab === 'batch' && (
            <BatchTasksView
              accounts={state.accounts}
              tasks={state.batchTasks || []}
              onChangeTasks={(batchTasks: BatchTaskItem[]) => setState((prev) => ({ ...prev, batchTasks }))}
              onExecuteTask={async (task) => {
                await sendPromptToAccount(task.accountId, task.prompt, false);
              }}
              onNotify={notify}
            />
          )}

          {activeTab === 'approval' && (
            <ApprovalSentinelView
              accounts={state.accounts}
              approvals={state.approvals || []}
              testingAll={testingAll}
              onTestAll={testAllAccounts}
              onResetSlowProxies={resetSlowProxies}
              onApprove={(id) =>
                setState((prev) => ({
                  ...prev,
                  approvals: (prev.approvals || []).map((a) => (a.id === id ? { ...a, status: 'approved' } : a))
                }))
              }
              onReject={(id) =>
                setState((prev) => ({
                  ...prev,
                  approvals: (prev.approvals || []).map((a) => (a.id === id ? { ...a, status: 'rejected' } : a))
                }))
              }
              onClearHandledApprovals={() =>
                setState((prev) => ({
                  ...prev,
                  approvals: (prev.approvals || []).filter((a) => a.status === 'pending')
                }))
              }
            />
          )}

          {activeTab === 'proxy' && (
            <ProxyPoolView
              accounts={state.accounts}
              proxies={state.proxies}
              testingAll={testingAll}
              onAddProxies={(nodes: ProxyNode[]) => {
                setState((prev) => ({ ...prev, proxies: [...prev.proxies, ...nodes] }));
                notify(`已向代理池新增 ${nodes.length} 个节点`);
              }}
              onDeleteProxy={(id) =>
                setState((prev) => ({ ...prev, proxies: prev.proxies.filter((p) => p.id !== id) }))
              }
              onAssignProxyToAccount={assignProxyToAccount}
              onBatchAssign={batchAssignProxies}
              onTestSingleAccount={testSingleAccount}
              onTestAllAccounts={testAllAccounts}
              onSmartRepairAll={smartRepairAllNetworks}
              onApplySingBoxMappings={handleApplySingBoxMappings}
              onApplyRadarMappings={async (mappings, targetPlatforms) => {
                if (!mappings || mappings.length === 0) return;
                const newNodes: ProxyNode[] = mappings.map((m) => ({
                  id: m.id,
                  label: m.label,
                  protocol: m.protocol,
                  proxyUrl: m.proxyUrl,
                  region: m.region,
                  countryCode: m.countryCode,
                  status: 'untested',
                  source: 'port-range'
                }));
                const newUrls = new Set(newNodes.map((n) => n.proxyUrl));
                const targetSet = new Set(targetPlatforms || []);
                let assignIdx = 0;
                const assignedAccounts: AccountItem[] = [];
                const nextAccounts = state.accounts.map((acc) => {
                  if (targetSet.size === 0 || !targetSet.has(acc.platform)) return acc;
                  const chosen = mappings[assignIdx % mappings.length];
                  assignIdx++;
                  const updated: AccountItem = {
                    ...acc,
                    proxyUrl: chosen.proxyUrl,
                    proxyNodeId: chosen.id,
                    countryCode: chosen.countryCode && chosen.countryCode !== 'AUTO' ? chosen.countryCode : acc.countryCode,
                    region: chosen.region || acc.region
                  };
                  assignedAccounts.push(updated);
                  return updated;
                });

                for (const acc of assignedAccounts) {
                  await window.aihub?.applyProxy({
                    partition: acc.partition,
                    proxyUrl: acc.proxyUrl,
                    userAgent: acc.userAgent,
                    countryCode: acc.countryCode
                  });
                }

                setState((prev) => ({
                  ...prev,
                  proxies: [...newNodes, ...prev.proxies.filter((p) => !newUrls.has(p.proxyUrl))],
                  accounts: assignedAccounts.length > 0 ? nextAccounts : prev.accounts
                }));

                // 分配完立刻为目标账号跑一次真实出口 IP 测速，让账号行立刻亮出实测 IP 与延迟
                if (assignedAccounts.length > 0) {
                  notify(
                    `已将 ${mappings.length} 条实测可用家宽分配给 ${assignedAccounts.length} 个「${Array.from(targetSet).join(' / ')}」账号，正在刷新实测出口 IP...`
                  );
                  assignedAccounts.forEach((acc, i) => {
                    window.setTimeout(() => testSingleAccount(acc.id), 300 + i * 350);
                  });
                } else {
                  notify(`已启动 ${mappings.length} 条实测可用家宽端口并加入代理池`);
                }
              }}
              onDetachWindow={() => window.aihub?.openDetachedWindow({ tab: 'proxy', title: '全局代理池' })}
              onNotify={notify}
            />
          )}

          {activeTab === 'canvas' && (
            <CreationCanvas
              accounts={state.accounts}
              nodes={state.canvasNodes}
              edges={state.canvasEdges}
              onChangeCanvas={(nodes: CanvasNode[], edges: CanvasEdge[]) =>
                setState((prev) => ({ ...prev, canvasNodes: nodes, canvasEdges: edges }))
              }
              onRunNodeToAccount={(node) => {
                if (!node.accountId) {
                  notify('请先在右侧为该节点选择一个目标账号');
                  return;
                }
                sendPromptToAccount(node.accountId, node.prompt, false);
                notify(`已将节点「${node.title}」的指令派发给目标账号`);
              }}
              onRunAllNodes={async (nodes) => {
                for (const node of nodes) {
                  if (node.accountId && node.prompt.trim()) {
                    await sendPromptToAccount(node.accountId, node.prompt, false);
                  }
                }
                notify(`已一键派发整条流水线（共 ${nodes.length} 个分工节点）`);
              }}
            />
          )}

          {activeTab === 'analytics' && (
            <AnalyticsView
              accounts={state.accounts}
              openAccountIds={state.openAccountIds}
              metrics={state.metrics}
              logs={state.dispatchLogs}
            />
          )}

          {activeTab === 'notebook' && (
            <NotebookManual
              notes={state.notes}
              userDataDir={userDataDir}
              onChangeNotes={(notes: NoteItem[]) => setState((prev) => ({ ...prev, notes }))}
              onExportBackup={handleExportBackup}
              onImportBackup={handleImportBackup}
            />
          )}

          <BottomDock
            layoutMode={state.layoutMode}
            onChangeLayout={(layoutMode: LayoutMode) => {
              setState((prev) => ({ ...prev, layoutMode }));
              setActiveTab('workspace');
            }}
            onOpenPlatform={openPlatformFromDock}
            onOpenOffice={() => setActiveTab('office')}
            onOpenGroupChat={() => setActiveTab('groupchat')}
          />
        </main>

        {showDispatchPanel && activeTab === 'workspace' && (
          <DispatchPanel
            accounts={state.accounts}
            openAccountIds={state.openAccountIds}
            dispatchedAccountIds={state.dispatchedAccountIds}
            logs={state.dispatchLogs}
            onDispatchLines={handleDispatchLines}
            onResetLedger={() => {
              setState((prev) => ({ ...prev, dispatchedAccountIds: [] }));
              notify('已清空防撞车台账');
            }}
            onWakeAccount={openAccountInWorkspace}
            onQuickSendOne={(id, text, autoSubmit) => {
              sendPromptToAccount(id, text, autoSubmit);
              notify('已单发指令到目标账号');
            }}
          />
        )}
      </div>

      <SkillsCenterModal
        open={skillsOpen}
        skills={skills}
        accounts={state.accounts}
        userSkillsDir={userSkillsDir}
        onClose={() => setSkillsOpen(false)}
        onRescan={() => rescanSkills()}
        onAddLocalDir={addLocalSkillDir}
        onCreateSkill={async (payload) => {
          await window.aihub?.saveSkill(payload);
          await rescanSkills();
          notify(`新技能「${payload.name}」已保存到本地技能库`);
        }}
        onFetchGithub={async (url) => {
          const res = await window.aihub?.fetchGithubSkill({ url });
          if (res?.ok) {
            await rescanSkills();
            notify(`已拉取远程技能：${res.skill?.name || '成功'}`);
          } else {
            notify(`拉取失败：${res?.error || '请检查链接或网络'}`);
          }
        }}
        onBatchInstallToAccounts={handleBatchInstallSkills}
        onCopySkillBundle={(list) => {
          const text = list.map((s) => `# ${s.name}\n\n${s.content}`).join('\n\n---\n\n');
          window.aihub?.copyText(text);
          notify(`已复制 ${list.length} 个技能包内容到剪贴板`);
        }}
      />

      <TeamSkillsModal
        open={teamSkillsOpen}
        accounts={state.accounts}
        onClose={() => setTeamSkillsOpen(false)}
        onDeployPack={async (ids, prompt, packName) => {
          for (const id of ids) {
            await sendPromptToAccount(id, prompt, false);
          }
          notify(`已为 ${ids.length} 个 AI 账号装配「${packName}」`);
        }}
      />

      <AiButlerModal
        open={aiButlerOpen}
        accounts={state.accounts}
        openAccountIds={state.openAccountIds}
        onClose={() => setAiButlerOpen(false)}
        onTestAll={testAllAccounts}
        onAutoArrangeDesks={autoArrangeDesks}
        onOpenOffice={() => setActiveTab('office')}
        onOpenProxy={() => setActiveTab('proxy')}
        onSleepOthers={sleepOtherAccounts}
        onWakeTopAi={() => {
          const top3 = state.accounts.slice(0, 3).map((a) => a.id);
          setState((prev) => ({
            ...prev,
            layoutMode: 'tile-3',
            openAccountIds: top3,
            accounts: prev.accounts.map((a) => (top3.includes(a.id) ? { ...a, status: 'online' } : a))
          }));
          setFocusedAccountId(top3[0] || null);
          setActiveTab('workspace');
          notify('已一键唤醒主力 3 连屏');
        }}
      />

      <DesktopAiModal
        open={desktopAiOpen}
        detectedApps={detectedApps}
        userDataDir={userDataDir}
        onClose={() => setDesktopAiOpen(false)}
        onNotify={notify}
        onLaunchApp={async (app) => {
          const res = await window.aihub?.launchApp({ execPath: app.execPath });
          if (res?.ok) notify(`正在唤起本机 ${app.name}...`);
          else notify(res?.error || `启动 ${app.name} 失败`);
        }}
      />

      <CookieModal
        open={cookieOpen}
        accounts={state.accounts}
        initialAccountId={cookieTargetId}
        onClose={() => setCookieOpen(false)}
        onAfterImport={async (acc) => {
          // 针对 AI 账号导入 Cookie 后：自动关闭其 Chrome 融合窗并永久切回内嵌模式，无需手动点「关闭融合窗」，立刻支持全自动群聊与自动翻译！
          if (acc.category === 'ai' && (dockedChromeIds.includes(acc.id) || acc.platform === 'Gemini' || acc.preferDockedChrome)) {
            await window.aihub?.closeDockedChrome?.({ accountId: acc.id });
            setDockedChromeIds((prev) => prev.filter((id) => id !== acc.id));
            setState((prev) => ({
              ...prev,
              accounts: prev.accounts.map((a) => (a.id === acc.id ? { ...a, preferDockedChrome: false } : a))
            }));
            openAccountInWorkspace(acc.id);
            setTimeout(() => webviewHandlesRef.current.get(acc.id)?.reload(), 320);
            notify(`已为「${acc.name}」自动关闭融合窗并切回内嵌模式，现在可直接全自动参与群聊`);
            return;
          }
          const handle = webviewHandlesRef.current.get(acc.id);
          if (handle) {
            handle.reload();
          } else {
            openAccountInWorkspace(acc.id);
          }
        }}
        onNotify={notify}
      />

      <TranslateModal open={translateOpen} onClose={() => setTranslateOpen(false)} onNotify={notify} />

      <GroupChatModal
        open={groupChatOpen}
        accounts={state.accounts}
        onClose={() => setGroupChatOpen(false)}
        onBroadcast={async (ids, prompt, autoSubmit) => {
          for (const id of ids) {
            await sendPromptToAccount(id, prompt, autoSubmit);
          }
          notify(`已同步群发给 ${ids.length} 个 AI 窗口`);
        }}
      />

      <ToolboxModal
        open={toolboxOpen}
        userDataDir={userDataDir}
        onClose={() => setToolboxOpen(false)}
        onOpenGroupChat={() => setGroupChatOpen(true)}
        onOpenOffice={() => setActiveTab('office')}
        onTestAll={testAllAccounts}
        onExportBackup={handleExportBackup}
        onImportBackup={handleImportBackup}
        onCreateDesktopShortcut={handleCreateDesktopShortcut}
        onSleepOthers={sleepOtherAccounts}
        onCheckUpdate={() => checkAppUpdate(false)}
        onNotify={notify}
      />

      <UpdateModal
        data={updateModalData}
        checking={checkingUpdate}
        onClose={() => setUpdateModalData(null)}
        onIgnoreVersion={(ver) => {
          setState((prev) => ({ ...prev, ignoredUpdateVersion: ver }));
          notify(`已忽略 v${ver} 版本提醒，可在「工具箱 → 检查软件更新」随时查看`);
        }}
        onRecheck={() => checkAppUpdate(false)}
      />

      <CommandPalette
        open={commandOpen}
        accounts={state.accounts}
        onClose={() => setCommandOpen(false)}
        onSelectAccount={openAccountInWorkspace}
        onChangeTab={setActiveTab}
        onTestAll={testAllAccounts}
        onSleepOthers={sleepOtherAccounts}
        onOpenSkills={() => setSkillsOpen(true)}
        onOpenToolbox={() => setToolboxOpen(true)}
        onCreateDesktopShortcut={handleCreateDesktopShortcut}
      />

      <NewAccountModal
        open={newAccountOpen}
        onClose={() => setNewAccountOpen(false)}
        onCreateAccounts={createAccounts}
      />

      <AccountProxyModal
        account={proxyTargetAccount}
        proxies={state.proxies}
        onClose={() => setProxyTargetAccount(null)}
        onGoGlobalProxyPool={() => setActiveTab('proxy')}
        onApplyProxy={async ({ accountId, proxyUrl, proxyNodeId, countryCode, region, saveToPool, autoTestAndReload }) => {
          let finalNodeId = proxyNodeId;
          if (saveToPool && proxyUrl !== 'system://' && proxyUrl !== 'direct://') {
            const exists = state.proxies.find((p) => p.proxyUrl === proxyUrl);
            if (exists) {
              finalNodeId = exists.id;
            } else {
              const proto = proxyUrl.startsWith('socks5') ? 'socks5' : proxyUrl.startsWith('https://') ? 'https' : 'http';
              const newNode: ProxyNode = {
                id: `proxy-win-${Date.now().toString(36)}`,
                label: region ? `${region} (${proxyUrl.replace(/^https?:\/\/|^socks5h?:\/\//i, '').slice(0, 26)})` : proxyUrl,
                protocol: proto,
                proxyUrl,
                region: region || '单窗口专属代理',
                countryCode: countryCode || 'US',
                status: 'untested',
                source: 'manual'
              };
              finalNodeId = newNode.id;
              setState((prev) => ({ ...prev, proxies: [...prev.proxies, newNode] }));
            }
          }
          await assignProxyToAccount(accountId, proxyUrl, finalNodeId, countryCode, region);
          if (autoTestAndReload) {
            await testSingleAccount(accountId);
            webviewHandlesRef.current.get(accountId)?.reload();
          }
        }}
      />

      <EditAccountModal
        account={editingAccount}
        onClose={() => setEditingAccount(null)}
        onSave={(id, patch) => {
          setState((prev) => ({
            ...prev,
            accounts: prev.accounts.map((a) => (a.id === id ? { ...a, ...patch } : a))
          }));
          notify('账号信息已更新保存');
        }}
      />

      <div className="toast-stack">
        {toasts.map((t) => (
          <div key={t.id} className="toast-item">
            {t.text}
          </div>
        ))}
      </div>
    </div>
  );
}
