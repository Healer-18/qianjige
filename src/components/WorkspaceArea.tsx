import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AppWindow,
  ArrowLeft,
  ArrowRight,
  Building2,
  Camera,
  ChevronDown,
  Columns2,
  Cookie,
  ExternalLink,
  Globe,
  KeyRound,
  Languages,
  MessageSquareText,
  Moon,
  PanelLeft,
  PanelRight,
  Pin,
  RefreshCw,
  RotateCcw,
  Shield,
  Wifi,
  X,
  Zap
} from 'lucide-react';
import { AccountApiConfig, AccountItem, LayoutMode, ProtocolMessage } from '../types';
import { PLATFORM_PRESETS } from '../data/presets';
import { PlatformIcon } from './PlatformIcon';
import { ProtocolChatPane } from './ProtocolChatPane';
import { QianJiLogo } from './QianJiLogo';

export interface QuotaDetectedInfo {
  loggedIn: boolean;
  hasUsagePanel?: boolean;
  percent?: number;
  remaining?: string;
  resetAt?: string;
  email?: string;
  avatarUrl?: string;
  avatarRect?: { x: number; y: number; width: number; height: number };
  profileName?: string;
  unreadCount?: number;
  unreadPreview?: string;
  unreadOnly?: boolean;
}

export interface ReplySnapshot {
  text: string;
  count: number;
}

export interface WebviewHandle {
  injectPrompt: (text: string, autoSubmit?: boolean) => Promise<boolean>;
  readQuotaInfo: () => Promise<QuotaDetectedInfo>;
  readLatestReply: () => Promise<string>;
  readLatestReplySnapshot?: () => Promise<ReplySnapshot>;
  reload: () => void;
  openSubpage: (url: string) => void;
  triggerDockedChrome?: (url?: string) => void;
  getWebContentsId: () => number | null;
  matchesWebContentsId?: (webContentsId: number) => boolean;
}

interface CardRect {
  x: number;
  y: number;
  width: number;
  height: number;
  zIndex: number;
}

interface Props {
  accounts: AccountItem[];
  openAccountIds: string[];
  focusedAccountId: string | null;
  selectedPlatform?: string;
  layoutMode: LayoutMode;
  globalZoom: number;
  showDispatchPanel: boolean;
  sidebarCollapsed?: boolean;
  onToggleSidebar?: () => void;
  testingAll: boolean;
  webviewPreloadUrl: string;
  dockedChromeIds?: string[];
  suppressDockedChrome?: boolean;
  dockSyncTick?: number;
  onSetAccountDocked?: (id: string, docked: boolean) => void;
  onFocusAccount: (id: string) => void;
  onReloadFocused?: () => void;
  onCloseAccount: (id: string) => void;
  onCloseAllAccounts: () => void;
  onSleepOtherAccounts?: () => void;
  onSetAccountHomeUrl?: (id: string, url: string) => void;
  onQuotaDetected?: (id: string, info: QuotaDetectedInfo) => void;
  onNotify?: (msg: string) => void;
  onChangeLayout: (mode: LayoutMode) => void;
  onChangeGlobalZoom: (zoom: number) => void;
  onUpdateAccountZoom: (id: string, zoom: number) => void;
  onToggleDispatchPanel: () => void;
  onOpenOffice: () => void;
  onOpenGroupChat: () => void;
  onTestSingleAccount: (id: string) => void;
  onTestAllAccounts: () => void;
  onOpenCookie: (id: string) => void;
  onConfigureAccountProxy?: (acc: AccountItem) => void;
  onGoProxySettings: () => void;
  onChangeAccountConnMode?: (id: string, mode: 'web' | 'protocol') => void;
  onUpdateAccountApiConfig?: (id: string, config: AccountApiConfig) => void;
  onUpdateProtocolMessages?: (id: string, messages: ProtocolMessage[]) => void;
  onRegisterHandle: (accountId: string, handle: WebviewHandle | null) => void;
}

function buildInjectScript(promptText: string, autoSubmit: boolean): string {
  const safe = JSON.stringify(promptText);
  return `(async () => {
    const text = ${safe};
    const candidates = [
      'textarea[placeholder]',
      'div[contenteditable="true"][role="textbox"]',
      'div[contenteditable="true"]',
      'textarea',
      'input[type="text"]'
    ];
    const isBadInput = (node) => {
      if (!node || node.disabled || node.readOnly) return true;
      if (node.getAttribute('aria-hidden') === 'true') return true;
      if (node.closest('nav, aside, header')) return true;
      const ph = ((node.getAttribute('placeholder') || '') + ' ' + (node.getAttribute('aria-label') || '') + ' ' + (node.getAttribute('name') || '')).toLowerCase();
      if (/search|搜索|email|邮箱|password|密码|验证码|查找/.test(ph)) return true;
      return false;
    };
    const pickComposer = () => {
      const scored = [];
      for (let prio = 0; prio < candidates.length; prio++) {
        const list = Array.from(document.querySelectorAll(candidates[prio]));
        for (const node of list) {
          if (isBadInput(node)) continue;
          const rect = node.getBoundingClientRect();
          if (rect.width > 80 && rect.height > 18) {
            // 优先页面最下方、更宽的主聊天输入框（绝不误选侧栏或顶部搜索框）
            const score = (5 - prio) * 40 + rect.bottom * 0.6 + Math.min(rect.width, 900) * 0.2;
            scored.push({ node, score });
          }
        }
      }
      if (scored.length > 0) {
        scored.sort((a, b) => b.score - a.score);
        return scored[0].node;
      }
      // 兜底：若窗口尚未完成布局，按非隐藏属性找最后一个聊天输入框
      for (const sel of candidates) {
        const list = Array.from(document.querySelectorAll(sel)).filter((n) => !isBadInput(n));
        if (list.length > 0) return list[list.length - 1];
      }
      return null;
    };

    const el = pickComposer();
    if (!el) return false;
    el.focus();

    const getVal = () => (el.tagName === 'TEXTAREA' || el.tagName === 'INPUT' ? (el.value || '') : (el.innerText || el.textContent || '')).trim();

    if (el.tagName === 'TEXTAREA' || el.tagName === 'INPUT') {
      const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
      if (setter) setter.call(el, text);
      else el.value = text;
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    } else {
      try {
        document.execCommand('selectAll', false);
        const inserted = document.execCommand('insertText', false, text);
        if (!inserted) el.innerText = text;
      } catch {
        el.innerText = text;
      }
      el.dispatchEvent(new InputEvent('input', { bubbles: true, data: text, inputType: 'insertText' }));
    }

    if (!${autoSubmit ? 'true' : 'false'}) return 'filled';

    // 等待 220ms 让 React / Vue 将输入栏右侧按钮切换为可用发送按钮
    await new Promise((r) => setTimeout(r, 220));

    // 在输入框所属输入条容器内（高度 <= 280）精准找发送按钮
    const findSendBtn = () => {
      const elRect = el.getBoundingClientRect();
      const scopes = [];
      let cur = el.parentElement;
      for (let d = 0; d < 5 && cur && cur !== document.body; d++) {
        const sr = cur.getBoundingClientRect();
        if (sr.height === 0 || sr.height <= 300) scopes.push(cur);
        cur = cur.parentElement;
      }
      const form = el.closest('form');
      if (form && !scopes.includes(form)) scopes.unshift(form);

      for (const sc of scopes) {
        const btns = Array.from(sc.querySelectorAll('button, [role="button"]')).filter((b) => {
          if (b === el || b.disabled || b.getAttribute('aria-disabled') === 'true') return false;
          const lbl = ((b.getAttribute('aria-label') || '') + ' ' + (b.getAttribute('title') || '') + ' ' + (b.getAttribute('data-testid') || '') + ' ' + (b.textContent || '')).toLowerCase();
          if (/attach|upload|file|image|photo|mic|voice|record|plus|add|emoji|model|search|web|附件|上传|图片|语音|麦克风|联网|深度思考/.test(lbl)) return false;
          return true;
        });
        const explicit = btns.find((b) => {
          const lbl = ((b.getAttribute('aria-label') || '') + ' ' + (b.getAttribute('title') || '') + ' ' + (b.getAttribute('data-testid') || '') + ' ' + (b.textContent || '')).toLowerCase();
          return b.getAttribute('type') === 'submit' || /send|submit|发送|提交|arrow-up|plane/.test(lbl);
        });
        if (explicit) return explicit;
        // 兜底：选输入条最右侧带 SVG 的图标按钮（完美适配 Muse / ChatGPT 纯图标发送键）
        const iconBtns = btns.filter((b) => b.querySelector('svg'));
        if (iconBtns.length > 0) {
          iconBtns.sort((a, b) => b.getBoundingClientRect().right - a.getBoundingClientRect().right);
          const rightMost = iconBtns[0];
          const rr = rightMost.getBoundingClientRect();
          if (elRect.width === 0 || rr.left >= elRect.left + elRect.width * 0.45) {
            return rightMost;
          }
        }
      }
      return null;
    };

    const sendBtn = findSendBtn();
    if (sendBtn) {
      sendBtn.click();
      await new Promise((r) => setTimeout(r, 180));
      // 如果输入框已清空，确认 100% 发送成功，不再重复按回车！
      if (!getVal()) return 'sent';
    }

    // 输入框仍未清空：尝试合成回车，若还不行则交由 Electron 原生受信任键盘事件补发 Return！
    el.focus();
    el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true }));
    el.dispatchEvent(new KeyboardEvent('keypress', { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true }));
    el.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true }));
    await new Promise((r) => setTimeout(r, 150));
    if (!getVal()) return 'sent';
    el.focus();
    return 'need-enter';
  })();`;
}

// 零开销安装 DOM 变化监听器（仅在页面动态新增英文节点/弹窗/下拉内容时置位 __aihubTransDirty，静止时 0 CPU 开销）
const INSTALL_TRANSLATE_OBSERVER_SCRIPT = String.raw`(() => {
  if (window.__aihubTransObserverInstalled) return true;
  window.__aihubTransObserverInstalled = true;
  window.__aihubTransDirty = true;
  const target = document.body || document.documentElement;
  if (!target || typeof MutationObserver === 'undefined') return true;
  const obs = new MutationObserver((mutations) => {
    if (window.__aihubApplyingTrans) return;
    for (let i = 0; i < mutations.length; i++) {
      const m = mutations[i];
      if (m.type === 'childList' && m.addedNodes && m.addedNodes.length > 0) {
        window.__aihubTransDirty = true;
        return;
      }
      if (m.type === 'characterData') {
        const v = (m.target && m.target.nodeValue) || '';
        if (/[A-Za-z]{2,}/.test(v) && !/[\u4e00-\u9fa5]/.test(v)) {
          window.__aihubTransDirty = true;
          return;
        }
      }
    }
  });
  obs.observe(target, { childList: true, subtree: true, characterData: true });
  return true;
})();`;

// 全页深度丝滑提取英文（包含隐藏悬停下拉菜单、role="presentation"/aria-hidden 折叠菜单、按钮、多行输入框占位符、下拉选项与 Shadow DOM；首屏可见优先、去重缓存、精准跳过图标字体与品牌名、零重排不卡顿）
const EXTRACT_ENGLISH_SCRIPT = String.raw`(() => {
  const skipTags = new Set(['SCRIPT','STYLE','NOSCRIPT','CODE','PRE','SVG','MAT-ICON','KBD','SAMP','VAR']);
  const BRAND_KEEP = /^(Gemini|Muse|Claude|ChatGPT|DeepSeek|Grok|OpenAI|Meta|Kimi|YouTube|TikTok|Google|GitHub|X|USPS|UPS|FedEx|DHL|EMS|API|URL|IP|HTTP|HTTPS|JSON|PDF|ZIP|OK)$/i;
  const ICON_FONT_RE = /material|symbol|fontawesome|icomoon|codicon|lucide|glyph|remixicon|feather|octicon|bootstrap-icons|ionicons/i;
  const ICON_CLASS_RE = /\b(material-icons|material-symbols|google-symbols|mat-icon|fa|fas|far|fab|fa-[a-z0-9-]+|bi-[a-z0-9-]+|ri-[a-z0-9-]+|glyphicon)\b/i;

  if (!window.__aihubTransDone) window.__aihubTransDone = new WeakMap();
  const doneMap = window.__aihubTransDone;
  const iconCache = new WeakMap();

  const isIconElement = (el, forTextNode) => {
    if (!el || el.nodeType !== 1) return false;
    const cacheKey = forTextNode ? el : null;
    if (cacheKey && iconCache.has(cacheKey)) return iconCache.get(cacheKey);
    let result = false;
    let cur = el;
    for (let d = 0; d < 3 && cur && cur.nodeType === 1; d++) {
      if (skipTags.has(cur.tagName)) { result = true; break; }
      if (forTextNode && cur.tagName === 'TEXTAREA') { result = true; break; }
      if (cur.isContentEditable) { result = true; break; }
      if (cur.getAttribute('translate') === 'no' || cur.classList?.contains('notranslate')) { result = true; break; }
      // 仅对真正的叶子图标元素判断图标类名与 role="img"（绝不误杀带 role="presentation" 或 aria-hidden="true" 的整个折叠下拉菜单容器！）
      const isLeaf = cur.children.length === 0;
      if (isLeaf) {
        if (cur.tagName === 'I' && (cur.className || cur.getAttribute('aria-hidden') === 'true')) { result = true; break; }
        const role = (cur.getAttribute('role') || '').toLowerCase();
        if (role === 'img') { result = true; break; }
        const cls = typeof cur.className === 'string' ? cur.className : '';
        if (cls && ICON_CLASS_RE.test(cls)) { result = true; break; }
      }
      if (d === 0) {
        try {
          const ff = getComputedStyle(cur).fontFamily || '';
          if (ICON_FONT_RE.test(ff)) { result = true; break; }
        } catch {}
      }
      cur = cur.parentElement;
    }
    if (cacheKey) iconCache.set(cacheKey, result);
    return result;
  };

  // 判断是否为需要翻译的英文片段（排除纯数字/代码标识符/网址/邮箱；同时支持中英混排且以英文为主的商品标题，如 TikTok Shop / Amazon 商品名）
  const shouldTranslate = (s) => {
    if (!s || s.length < 2 || s.length > 360) return false;
    const enCount = (s.match(/[A-Za-z]/g) || []).length;
    if (enCount < 2) return false;
    const zhCount = (s.match(/[\u4e00-\u9fa5]/g) || []).length;
    if (zhCount > 0 && !(enCount >= 10 && enCount >= zhCount * 3)) return false;
    if (BRAND_KEEP.test(s)) return false;
    if (/^[a-z0-9]+_[a-z0-9_]+$/.test(s)) return false;
    if (/^(https?:\/\/|www\.|mailto:|@)/i.test(s)) return false;
    if (/^[\w.+-]+@[\w-]+\.[\w.-]+$/.test(s)) return false;
    return true;
  };

  const visibleUnique = [];
  const hiddenUnique = [];
  const groupByText = new Map();
  let totalNodes = 0;
  let hasMore = false;
  const MAX_UNIQUE = 650;

  const addTarget = (normText, target, isVisible) => {
    let grp = groupByText.get(normText);
    if (!grp) {
      if (groupByText.size >= MAX_UNIQUE) {
        hasMore = true;
        return;
      }
      grp = [];
      groupByText.set(normText, grp);
      if (isVisible) visibleUnique.push(normText);
      else hiddenUnique.push(normText);
    }
    grp.push(target);
    totalNodes += 1;
  };

  const scanRoot = (root) => {
    if (!root) return;
    // 1. 全文档文本节点扫描（包含所有悬停才展开的下拉菜单、role="presentation" 导航项与折叠面板！）
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      const parent = node.parentElement;
      if (!parent || isIconElement(parent, true)) continue;
      const orig = node.nodeValue || '';
      if (doneMap.get(node) === orig) continue;
      const norm = orig.replace(/\s+/g, ' ').trim();
      if (!shouldTranslate(norm)) continue;
      const lead = (orig.match(/^(\s*)/) || ['', ''])[1];
      const trail = (orig.match(/(\s*)$/) || ['', ''])[1];
      const isVis = parent.offsetParent !== null;
      addTarget(norm, { kind: 'text', node, lead, trail }, isVis);
    }

    // 2. 扫描单行/多行输入框 placeholder、按钮 value 与下拉 <option>（不再被 TEXTAREA 跳过！）
    const formEls = root.querySelectorAll('input[placeholder], textarea[placeholder], input[type="submit"][value], input[type="button"][value], option');
    for (let i = 0; i < formEls.length; i++) {
      const el = formEls[i];
      if (isIconElement(el, false)) continue;
      if (el.tagName === 'OPTION') {
        const orig = el.textContent || '';
        if (doneMap.get(el) === orig) continue;
        const norm = orig.replace(/\s+/g, ' ').trim();
        if (shouldTranslate(norm)) {
          addTarget(norm, { kind: 'option', el }, false);
        }
        continue;
      }
      const ph = (el.getAttribute('placeholder') || '').replace(/\s+/g, ' ').trim();
      if (ph && doneMap.get(el) !== ('ph:' + ph) && shouldTranslate(ph)) {
        addTarget(ph, { kind: 'placeholder', el }, el.offsetParent !== null);
      }
      if (el.tagName === 'INPUT' && (el.type === 'submit' || el.type === 'button')) {
        const val = (el.value || '').replace(/\s+/g, ' ').trim();
        if (val && doneMap.get(el) !== ('val:' + val) && shouldTranslate(val)) {
          addTarget(val, { kind: 'value', el }, el.offsetParent !== null);
        }
      }
    }

    // 3. 递归扫描开放 Shadow DOM 与同源 iframe
    const allEls = root.querySelectorAll('*');
    for (let i = 0; i < allEls.length; i++) {
      const el = allEls[i];
      if (el.shadowRoot) scanRoot(el.shadowRoot);
      if (el.tagName === 'IFRAME') {
        try {
          if (el.contentDocument && el.contentDocument.body) {
            scanRoot(el.contentDocument.body);
          }
        } catch {}
      }
    }
  };

  scanRoot(document.body || document.documentElement);

  // 可见首屏排最前，隐藏下拉菜单紧随其后
  const orderedTexts = visibleUnique.concat(hiddenUnique);
  const orderedGroups = orderedTexts.map((t) => groupByText.get(t) || []);
  window.__aihubTransGroups = orderedGroups;
  window.__aihubTransDirty = false;
  return {
    texts: orderedTexts,
    visibleCount: visibleUnique.length,
    totalNodes,
    hasMore
  };
})();`;

function buildApplyTranslationChunkScript(startIndex: number, translated: string[]): string {
  const safe = JSON.stringify(translated);
  return `(() => {
    const list = ${safe};
    const groups = window.__aihubTransGroups || [];
    const doneMap = window.__aihubTransDone || (window.__aihubTransDone = new WeakMap());
    const start = ${startIndex};
    return new Promise((resolve) => {
      const apply = () => {
        window.__aihubApplyingTrans = true;
        try {
          for (let i = 0; i < list.length; i++) {
            const t = list[i];
            if (!t) continue;
            const grp = groups[start + i];
            if (!grp) continue;
            for (let j = 0; j < grp.length; j++) {
              const item = grp[j];
              if (item.kind === 'text' && item.node) {
                const nextVal = (item.lead || '') + t + (item.trail || '');
                item.node.nodeValue = nextVal;
                doneMap.set(item.node, nextVal);
              } else if (item.kind === 'placeholder' && item.el) {
                item.el.setAttribute('placeholder', t);
                doneMap.set(item.el, 'ph:' + t);
              } else if (item.kind === 'value' && item.el) {
                item.el.value = t;
                doneMap.set(item.el, 'val:' + t);
              } else if (item.kind === 'option' && item.el) {
                item.el.textContent = t;
                doneMap.set(item.el, t);
              }
            }
          }
        } finally {
          window.__aihubApplyingTrans = false;
          resolve(true);
        }
      };
      if (typeof requestAnimationFrame === 'function') requestAnimationFrame(apply);
      else apply();
    });
  })();`;
}

// 精准检测当前隔离窗口真实登录状态、通过官方前端同源接口+专属DOM区域抓取真实个人头像与设定昵称/ID，并精准解析 Muse 官方使用情况真实用量
const READ_QUOTA_SCRIPT = String.raw`(async () => {
  const url = (location.href || '').toLowerCase();
  const host = (location.hostname || '').toLowerCase();
  const vw = window.innerWidth || 1200;
  const vh = window.innerHeight || 800;
  const fullText = document.body?.innerText || '';
  const bodyHead = fullText.slice(0, 6000);
  const hasChatBox = Boolean(
    document.querySelector('textarea, div[contenteditable="true"][role="textbox"], div[contenteditable="true"]')
  );
  const isLoginUrl = /\/login|\/sign[_-]?in|\/auth\/|accounts\.google\.com|auth\.meta\.com/.test(url);
  const hasBigLoginForm = Boolean(document.querySelector('input[type="password"]')) || (
    /log in or create an account|sign in to continue|登录或创建账户|扫码登录|打开「?抖音APP」?点击左上角|验证码登录/i.test(bodyHead)
  );

  // 严格检测页面顶栏/侧栏是否仍显示明显的「登录 / 立即登录 / Sign in / Log in」按钮（防止未登录的抖音/B站/小红书/YouTube 误抓广告图或视频封面作头像！）
  let hasCornerLoginBtn = false;
  try {
    const btns = Array.from(document.querySelectorAll('button, a, [role="button"]'));
    for (const b of btns) {
      const txt = (b.textContent || '').replace(/\s+/g, ' ').trim();
      if (!/^(登录|立即登录|登录\/注册|登录或注册|注册\/登录|Sign in|Log in|Sign up)$/i.test(txt)) continue;
      const r = b.getBoundingClientRect();
      if (r.width < 24 || r.height < 16 || r.width > 220 || r.height > 70) continue;
      const inTopBar = r.top >= 0 && r.top < 100 && r.left > vw * 0.65;
      const inLeftBar = r.left >= 0 && r.left < 260 && r.bottom > vh - 140;
      if (inTopBar || inLeftBar) {
        hasCornerLoginBtn = true;
        break;
      }
    }
  } catch {}

  const isSoulAuthed = host.includes('soulapp.cn') && !isLoginUrl && !hasBigLoginForm && (/\/chat|\/square|\/home/i.test(location.pathname) || Boolean(document.querySelector('img[src*="soul"], [class*="avatar"], [class*="chat"]')));
  let loggedIn = isSoulAuthed || (!isLoginUrl && !hasBigLoginForm && !hasCornerLoginBtn && (hasChatBox || document.cookie.length > 20 || bodyHead.length > 160));

  let hasUsagePanel = false;
  let percent = undefined;
  let remaining = undefined;
  let resetAt = undefined;

  // 严格锚定 Muse 官方「设置 -> 通用 -> 使用情况 / Usage」弹窗区域，彻底避免误读聊天记录
  const usageAnchor = fullText.search(/(?:使用情况|Usage)\s*[\r\n]+[\s\S]{0,180}?(?:免费版|额外的使用额度|周限额重置时间|Extra usage|Weekly limit|Free\b)/i);
  if (usageAnchor !== -1) {
    const seg = fullText.slice(usageAnchor, usageAnchor + 700);
    hasUsagePanel = true;

    const freeBlock = seg.match(/(?:免费版|Free(?:\s+plan)?)([\s\S]{0,180}?)(?=额外的使用额度|Extra usage|升级|Upgrade|$)/i);
    let freeUsed = undefined;
    if (freeBlock) {
      const mUsed = freeBlock[1].match(/(?:已使用|used)\s*(\d{1,3})\s*%|(\d{1,3})\s*%\s*(?:used|已使用)/i);
      if (mUsed) {
        const raw = Number(mUsed[1] ?? mUsed[2]);
        if (!Number.isNaN(raw) && raw >= 0 && raw <= 100) {
          freeUsed = raw;
          percent = Math.max(0, Math.min(100, 100 - raw));
        }
      }
      const mReset = freeBlock[1].match(/(?:周限额重置时间|Weekly limit resets?)[:：\s]*([^\r\n]{1,24})/i);
      if (mReset) {
        resetAt = '重置: ' + mReset[1].trim();
      }
    }

    const extraBlock = seg.match(/(?:额外的使用额度|Extra usage)([\s\S]{0,220}?)(?=升级|Upgrade|语言|Language|$)/i);
    let extraUsed = undefined;
    if (extraBlock) {
      const mExtraUsed = extraBlock[1].match(/(?:已使用|used)\s*(\d{1,3})\s*%|(\d{1,3})\s*%\s*(?:used|已使用)/i);
      if (mExtraUsed) {
        const raw = Number(mExtraUsed[1] ?? mExtraUsed[2]);
        if (!Number.isNaN(raw) && raw >= 0 && raw <= 100) extraUsed = raw;
      }

      const mRemZh = extraBlock[1].match(/剩余\s*([\d.,]+)\s*(亿|万|百万|千)/);
      if (mRemZh) {
        remaining = mRemZh[1].replace(/,/g, '') + mRemZh[2];
      } else {
        const mRemEn = extraBlock[1].match(/([\d.,]+)\s*([BMK])\s*(?:tokens?\s*)?(?:remaining|left)/i);
        if (mRemEn) {
          const num = parseFloat(mRemEn[1].replace(/,/g, ''));
          const unit = mRemEn[2].toUpperCase();
          if (unit === 'B' && !Number.isNaN(num)) {
            const yi = Math.round(num * 10 * 10) / 10;
            remaining = yi + '亿';
          } else {
            remaining = mRemEn[1].replace(/,/g, '') + unit;
          }
        }
      }
    }

    if (percent === undefined && extraUsed !== undefined) {
      percent = Math.max(0, Math.min(100, 100 - extraUsed));
    }

    const detailParts = [];
    if (freeUsed !== undefined) detailParts.push('免费版已用 ' + freeUsed + '%');
    if (extraUsed !== undefined) detailParts.push('额外额度已用 ' + extraUsed + '%');
    if (resetAt) detailParts.push(resetAt);
    if (detailParts.length > 0) resetAt = detailParts.join(' · ');
  }

  // 全平台精准抓取当前已登录账号的真实个人头像与设定昵称/ID（按平台专属区域精确提取，严防抓到视频流封面或「作品/推荐/投稿」等导航词！）
  let avatarUrl = undefined;
  let avatarRect = undefined;
  let profileName = undefined;
  if (loggedIn) {
    try {

      const INVALID_NAMES = /^(已连接|空闲中|在线|离线|连接中|等待价格更新|编辑|设置|通用|登录|注册|首页|发现|消息|搜索|聊天|主聊天|旁聊|频道|全部|升级|帮助|更多|返回|关闭|取消|确定|作品|我的作品|笔记|我的笔记|个人主页|我的|精选|推荐|为你推荐|关注|关注中|粉丝|朋友|直播|短剧|活动|公司|放映厅|通知|投稿|充钻石|获取金币|获取应用|下载应用|领券中心|优惠券|客户端|壁纸|创作中心|创作者中心|收藏|历史|喜欢|我的喜欢|我的收藏|观看历史|稍后再看|我的预约|我的订单|下载|评论|分享|点赞|热搜|动态|大会员|番剧|游戏|音乐|舞蹈|知识|科技|美食|娱乐|新闻|视频|图文|发布|退出登录|保存登录信息|AI抖音|新对话|发起新对话|个人中心|账号|设置中心|免费版|专业版|connected|idle|online|offline|busy|thinking|edit|settings|general|login|sign in|sign up|home|explore|for you|following|friends|live|short dramas|activity|company|get coins|get app|chat|new chat|search|upgrade|more|profile|account|messages|notifications|upload|works|videos|likes|favorites|history|download|log out|logout|free|pro|plus|shop|orders|categories|coupon center)$/i;
      const cleanName = (s) => {
        const t = (s || '').replace(/\s+/g, ' ').trim();
        if (!t || t.length < 1 || t.length > 24) return '';
        if (INVALID_NAMES.test(t)) return '';
        if (/[。！？]$/.test(t) || (t.length > 8 && /[，。！？；,!?]/.test(t))) return '';
        if (/^https?:\/\//i.test(t) || /^\d+$/.test(t) || /^[\d.,]+\s*[万亿kKmM]?$/.test(t)) return '';
        if (/ms$|%$|词元|预定任务|播放量|条评论|人点赞|关注\s*\d+|粉丝\s*\d+|客户端登录/.test(t)) return '';
        return t;
      };

      // 0. 优先读取同源登录接口 / 前端本地缓存（抖音/B站/小红书/ChatGPT/今日头条无需悬停，秒拿 100% 真实昵称与头像！）
      const nowTs = Date.now();
      const cache = window.__qjUserProfileCache;
      if (cache && cache.host === host && nowTs - cache.ts < 18000) {
        if (cache.guest === true) loggedIn = false;
        if (cache.name) profileName = cache.name;
        if (cache.avatar) avatarUrl = cache.avatar;
      } else {
        let apiName = '';
        let apiAvatar = '';
        let apiGuest = false;
        try {
          if (host.includes('douyin.com')) {
            // 先查 localStorage 缓存的当前登录用户信息（零网络开销）
            for (let i = 0; i < localStorage.length; i++) {
              const k = localStorage.key(i) || '';
              if (!/user|profile|account|info/i.test(k)) continue;
              const rawVal = localStorage.getItem(k) || '';
              if (rawVal.length < 20 || rawVal.length > 40000 || !rawVal.includes('nickname')) continue;
              try {
                const mN = rawVal.match(/"nickname"\s*:\s*"([^"\\]{1,30})"/);
                const mA = rawVal.match(/"avatar(?:_thumb|Thumb|Larger|Medium)?[^"]*":\s*(?:"(https?:\/\/[^"]+)"|\{[^}]*"url_list"\s*:\s*\["(https?:\/\/[^"]+)")/);
                if (mN && cleanName(mN[1])) {
                  apiName = cleanName(mN[1]);
                  if (mA) apiAvatar = mA[1] || mA[2] || '';
                  break;
                }
              } catch {}
            }
            // 同源拉取抖音官方登录资料接口（复用本页已登录 Cookie，秒获真实昵称如 Y..）
            if (!apiName) {
              const apiUrl = host.includes('creator.douyin.com')
                ? '/janus/douyin/creator/data/user/info'
                : '/aweme/v1/web/user/profile/self/?device_platform=webapp&aid=6383';
              const r = await fetch(apiUrl, { credentials: 'include' });
              if (r.ok) {
                const j = await r.json();
                const u = j?.user || j?.user_profile || j?.data?.user || j?.data;
                const nm = cleanName(u?.nickname || u?.nick_name || u?.name || '');
                if (nm) apiName = nm;
                const av = u?.avatar_thumb?.url_list?.[0] || u?.avatar_url || u?.avatar || '';
                if (av && /^https?:\/\//i.test(av)) apiAvatar = av;
              }
            }
          } else if (host.includes('bilibili.com')) {
            const r = await fetch('https://api.bilibili.com/x/web-interface/nav', { credentials: 'include' });
            if (r.ok) {
              const j = await r.json();
              if (j?.data?.isLogin === false) apiGuest = true;
              else if (j?.data?.isLogin) {
                apiName = cleanName(j.data.uname || '');
                if (j.data.face && /^https?:\/\//i.test(j.data.face)) apiAvatar = j.data.face;
              }
            }
          } else if (host.includes('xiaohongshu.com')) {
            const stUser = window.__INITIAL_STATE__?.user?.userInfo?._rawValue || window.__INITIAL_STATE__?.user?.userInfo;
            if (stUser) {
              if (stUser.guest) apiGuest = true;
              else {
                apiName = cleanName(stUser.nickname || '');
                if (stUser.images && /^https?:\/\//i.test(stUser.images)) apiAvatar = stUser.images;
              }
            }
            if (!apiName && !apiGuest) {
              const r = await fetch('https://edith.xiaohongshu.com/api/sns/web/v2/user/me', { credentials: 'include' });
              if (r.ok) {
                const j = await r.json();
                if (j?.data?.guest) apiGuest = true;
                else if (j?.data) {
                  apiName = cleanName(j.data.nickname || '');
                  if (j.data.images && /^https?:\/\//i.test(j.data.images)) apiAvatar = j.data.images;
                }
              }
            }
          } else if (host.includes('chatgpt.com') || host.includes('chat.openai.com')) {
            const r = await fetch('/api/auth/session', { credentials: 'include' });
            if (r.ok) {
              const j = await r.json();
              if (!j?.user) apiGuest = true;
              else {
                apiName = cleanName(j.user.name || (j.user.email || '').split('@')[0]);
                if (j.user.image && /^https?:\/\//i.test(j.user.image)) apiAvatar = j.user.image;
              }
            }
          } else if (host.includes('toutiao.com')) {
            const r = await fetch('/api/pc/user/info/', { credentials: 'include' });
            if (r.ok) {
              const j = await r.json();
              const u = j?.data;
              if (u?.name) apiName = cleanName(u.name);
              if (u?.avatar_url && /^https?:\/\//i.test(u.avatar_url)) apiAvatar = u.avatar_url;
            }
          }
        } catch {}
        window.__qjUserProfileCache = { host, ts: nowTs, name: apiName, avatar: apiAvatar, guest: apiGuest };
        if (apiGuest) loggedIn = false;
        if (apiName) profileName = apiName;
        if (apiAvatar) avatarUrl = apiAvatar;
      }

      if (!loggedIn) {
        return { loggedIn: false, hasUsagePanel, percent, remaining, resetAt };
      }

      const isCircularNode = (el) => {
        let cur = el;
        for (let d = 0; d < 4 && cur; d++) {
          const cs = getComputedStyle(cur);
          const br = cs.borderRadius || '';
          const num = parseFloat(br) || 0;
          const r = cur.getBoundingClientRect();
          if (br.includes('50%') || br.includes('999') || (r.width > 0 && num >= r.width * 0.36)) {
            return true;
          }
          cur = cur.parentElement;
        }
        return false;
      };

      const isValidImg = (el, minSize = 22, maxSize = 200) => {
        if (!el) return false;
        const r = el.getBoundingClientRect();
        if (r.width < minSize || r.height < minSize || r.width > maxSize || r.height > maxSize) return false;
        if (r.bottom < 0 || r.top > vh || r.right < 0 || r.left > vw) return false;
        const ratio = r.width / r.height;
        if (ratio < 0.76 || ratio > 1.32) return false;
        if (el.tagName === 'IMG') {
          const src = el.currentSrc || el.src || '';
          if (!src || src.startsWith('data:image/svg') || !el.complete || el.naturalWidth < 20) return false;
          return true;
        }
        if (el.tagName === 'VIDEO') return el.readyState >= 2;
        if (el.tagName === 'CANVAS') return true;
        const bg = getComputedStyle(el).backgroundImage || '';
        const m = bg.match(/url\(["']?([^"')]+)["']?\)/i);
        return Boolean(m && !m[1].startsWith('data:image/svg'));
      };

      const extractAvatarFromEl = (el) => {
        if (!el) return;
        const r = el.getBoundingClientRect();
        avatarRect = { x: r.left, y: r.top, width: r.width, height: r.height };
        if (el.tagName === 'IMG' || el.tagName === 'CANVAS' || el.tagName === 'VIDEO') {
          try {
            const c = document.createElement('canvas');
            c.width = 96;
            c.height = 96;
            const ctx = c.getContext('2d');
            if (ctx) {
              ctx.drawImage(el, 0, 0, 96, 96);
              const dataUrl = c.toDataURL('image/png');
              if (dataUrl && dataUrl.length > 350 && dataUrl.length < 180000) {
                avatarUrl = dataUrl;
              }
            }
          } catch {}
        }
        if (!avatarUrl) {
          let src = el.tagName === 'IMG' ? (el.currentSrc || el.src || '') : '';
          if (!src) {
            const bg = getComputedStyle(el).backgroundImage || '';
            const m = bg.match(/url\(["']?([^"')]+)["']?\)/i);
            if (m) src = m[1];
          }
          if (src && (src.startsWith('http://') || src.startsWith('https://'))) {
            avatarUrl = src;
          }
        }
      };

      const findFirstValidTextIn = (container) => {
        if (!container) return '';
        const w = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
        let n;
        let cnt = 0;
        while ((n = w.nextNode()) && cnt < 80) {
          cnt++;
          const txt = cleanName(n.nodeValue);
          if (txt) return txt;
        }
        return '';
      };

      // 只有在上面同源接口还没同时拿到头像和昵称时，再走各平台专属 DOM 抓取补充
      let pickedEl = null;

      // 1. 抖音 & 抖音创作者中心专属精准抓取（严格限定本人接口/本人顶栏区域，绝不误抓视频流作者或评论区昵称！）
      if ((!avatarUrl || !profileName) && host.includes('douyin.com')) {
        if (host.includes('creator.douyin.com')) {
          const avs = Array.from(document.querySelectorAll('header img, [class*="header"] img')).filter((im) => {
            const r = im.getBoundingClientRect();
            return r.top >= 0 && r.top < 86 && r.left > vw * 0.72 && isValidImg(im, 22, 64) && isCircularNode(im);
          });
          avs.sort((a, b) => b.getBoundingClientRect().left - a.getBoundingClientRect().left);
          if (avs[0]) {
            pickedEl = avs[0];
            const hdr = avs[0].closest('header, [class*="header"]');
            if (hdr && !profileName) {
              const avR = avs[0].getBoundingClientRect();
              const tw = document.createTreeWalker(hdr, NodeFilter.SHOW_TEXT);
              let tn;
              while ((tn = tw.nextNode())) {
                const txt = cleanName(tn.nodeValue);
                if (!txt) continue;
                const pr = tn.parentElement?.getBoundingClientRect();
                if (pr && Math.abs(pr.top - avR.top) <= 28 && pr.left >= avR.left - 180 && pr.left <= avR.right + 160) {
                  profileName = txt;
                  break;
                }
              }
            }
          }
        }
        // 1a. 若右上角个人资料浮层已展开（含「关注」「粉丝」「退出登录」），精准抓浮层内的真实头像与昵称（如 Y..）
        const divs = Array.from(document.querySelectorAll('div, section'));
        let popover = null;
        let smallestArea = Infinity;
        for (const d of divs) {
          const r = d.getBoundingClientRect();
          if (r.width < 180 || r.width > 520 || r.height < 140 || r.height > 760) continue;
          if (r.left < vw * 0.45) continue;
          const t = d.innerText || '';
          if (/关注\s*\d+/.test(t) && (/粉丝\s*\d+/.test(t) || /退出登录/.test(t))) {
            const area = r.width * r.height;
            if (area < smallestArea) {
              smallestArea = area;
              popover = d;
            }
          }
        }
        if (popover) {
          const popImgs = Array.from(popover.querySelectorAll('img')).filter((im) => isValidImg(im, 28, 120) && isCircularNode(im));
          if (popImgs[0]) {
            pickedEl = popImgs[0];
            const avR = pickedEl.getBoundingClientRect();
            const tw = document.createTreeWalker(popover, NodeFilter.SHOW_TEXT);
            let tn;
            while ((tn = tw.nextNode())) {
              const txt = cleanName(tn.nodeValue);
              if (!txt) continue;
              const pr = tn.parentElement?.getBoundingClientRect();
              if (!pr) continue;
              // 紧邻浮层头像右侧且位于上半区的第一条非黑名单文本就是真实昵称
              if (pr.left >= avR.right - 8 && pr.top >= avR.top - 12 && pr.top <= avR.bottom + 14) {
                profileName = txt;
                break;
              }
            }
          }
        }
        // 1b. 若正在个人主页 /user/self
        if (!pickedEl && location.pathname.startsWith('/user/self')) {
          const h1 = document.querySelector('h1');
          const nm = cleanName(h1?.textContent || '');
          if (nm) profileName = nm;
          const selfAv = Array.from(document.querySelectorAll('img')).find((im) => {
            const r = im.getBoundingClientRect();
            return r.top < 260 && r.left < vw * 0.4 && isValidImg(im, 60, 180) && isCircularNode(im);
          });
          if (selfAv) pickedEl = selfAv;
        }
        // 1c. 兜底只取右上角顶栏圆形用户头像（x > 85% 且 y < 80px），绝不乱抓视频卡片或导航文字
        if (!pickedEl && !avatarUrl) {
          const headerAvs = Array.from(document.querySelectorAll('header img, img')).filter((im) => {
            const r = im.getBoundingClientRect();
            return r.top >= 0 && r.top < 80 && r.left > vw * 0.85 && isValidImg(im, 24, 56) && isCircularNode(im);
          });
          headerAvs.sort((a, b) => b.getBoundingClientRect().left - a.getBoundingClientRect().left);
          if (headerAvs[0]) pickedEl = headerAvs[0];
        }
      }
      // 2. X / Twitter 专属：左下角账号切换器（100% 精准真实头像与用户名）
      else if (host.includes('x.com') || host.includes('twitter.com')) {
        const sw = document.querySelector('[data-testid="SideNav_AccountSwitcher_Button"]');
        if (sw) {
          const im = sw.querySelector('img');
          if (im && isValidImg(im, 24, 80)) pickedEl = im;
          const spans = Array.from(sw.querySelectorAll('span'));
          for (const sp of spans) {
            const txt = cleanName(sp.textContent || '');
            if (txt && !txt.startsWith('@')) {
              profileName = txt;
              break;
            }
          }
          if (!profileName) {
            const at = spans.find((sp) => /^@[A-Za-z0-9_]+$/.test((sp.textContent || '').trim()));
            if (at) profileName = (at.textContent || '').trim();
          }
        }
      }
      // 3. B站专属：严格仅信官方 /x/web-interface/nav 本人接口与右上角本人头像，绝不读 #h-name（防止逛别人主页把别人 UP 名抓成自己！）
      else if (host.includes('bilibili.com')) {
        const im = document.querySelector('.header-avatar-wrap img, .bili-avatar img');
        if (!avatarUrl && im && isValidImg(im, 24, 90)) pickedEl = im;
        if (!profileName) {
          const nickEl = document.querySelector('.v-popover-content .nickname-item, .avatar-panel-popover .nickname-item');
          const nm = cleanName(nickEl?.textContent || '');
          if (nm) profileName = nm;
        }
      }
      // 4. 小红书专属：严格仅信本人登录状态接口与左侧栏本人主页头像，绝不读页面通用 .user-name（防止逛别人笔记抓错作者名！）
      else if (host.includes('xiaohongshu.com')) {
        const im = document.querySelector('a[href*="/user/profile/"] img, .side-bar img.avatar-img');
        if (!avatarUrl && im && isValidImg(im, 22, 80)) pickedEl = im;
      }
      // 5. YouTube 专属：仅信右上角本人头像与账号下拉面板本人频道名
      else if (host.includes('youtube.com')) {
        const im = document.querySelector('button#avatar-btn img, #avatar-btn img');
        if (im && isValidImg(im, 24, 70)) pickedEl = im;
        const nickEl = document.querySelector('ytd-active-account-header-renderer #account-name, ytd-active-account-header-renderer #channel-handle');
        const nm = cleanName(nickEl?.textContent || '');
        if (nm) profileName = nm;
      }
      // 6. TikTok 专属：严格仅信官方水合数据本人的 uid/nickName 与左侧栏本人 nav-profile 链接（绝不读通用 user-title 防止逛别人主页抓错人！）
      else if (host.includes('tiktok.com')) {
        try {
          const uniEl = document.getElementById('__UNIVERSAL_DATA_FOR_REHYDRATION__') || document.getElementById('SIGI_STATE');
          if (uniEl && uniEl.textContent) {
            const parsed = JSON.parse(uniEl.textContent);
            const appCtx = parsed?.['__DEFAULT_SCOPE__']?.['webapp.app-context'] || parsed?.AppContext?.appContext || {};
            const u = appCtx?.user || parsed?.UserModule?.users?.[appCtx?.user?.uniqueId];
            if (u && (u.uid || u.secUid)) {
              const nm = cleanName(u.nickName || u.nickname || (u.uniqueId ? '@' + u.uniqueId : ''));
              if (nm) profileName = nm;
              const av = Array.isArray(u.avatarUri) ? u.avatarUri[0] : (u.avatarUri || u.avatarThumb || u.avatarMedium || '');
              if (av && /^https?:\/\//i.test(av)) avatarUrl = av;
            }
          }
        } catch {}
        const navProf = document.querySelector('a[data-e2e="nav-profile"], [data-e2e="profile-icon"]');
        if (navProf) {
          const im = navProf.querySelector('img');
          if (!avatarUrl && im && isValidImg(im, 20, 72)) pickedEl = im;
          if (!profileName) {
            const href = navProf.getAttribute('href') || '';
            const hm = href.match(/\/@([A-Za-z0-9._-]{2,30})/);
            if (hm && cleanName(hm[1])) profileName = hm[1];
          }
        }
      }
      // 6b. Soul 网页版专属：仅抓最左侧导航栏顶部的本人圆形头像与本地登录存储中的本人昵称（绝不抓消息列表里的好友昵称如「也许」！）
      else if (host.includes('soulapp.cn')) {
        try {
          const leftSelfAvs = Array.from(document.querySelectorAll('img')).filter((im) => {
            const r = im.getBoundingClientRect();
            return r.left >= 0 && r.left < 96 && r.top >= 0 && r.top < 150 && isValidImg(im, 26, 76) && isCircularNode(im);
          });
          if (leftSelfAvs[0]) pickedEl = leftSelfAvs[0];
          for (const store of [localStorage, sessionStorage]) {
            for (let i = 0; i < store.length && !profileName; i++) {
              const k = store.key(i) || '';
              if (!/user|self|profile|account|login|soul/i.test(k)) continue;
              const val = store.getItem(k) || '';
              if (val.length < 15 || val.length > 30000) continue;
              if (!/(userId|userIdEcpt|signature|soulId|self)/i.test(val)) continue;
              const mN = val.match(/"(?:signature|nickName|nickname|userName)"\s*:\s*"([^"\\]{1,24})"/);
              if (mN && cleanName(mN[1])) profileName = cleanName(mN[1]);
            }
          }
        } catch {}
      }
      // 7. ChatGPT / Claude / 今日头条专属
      else if (host.includes('chatgpt.com') || host.includes('openai.com') || host.includes('claude.ai')) {
        const btn = document.querySelector('[data-testid="profile-button"], [data-testid="user-menu-button"]');
        if (btn) {
          const im = btn.querySelector('img');
          if (im && isValidImg(im, 20, 64)) pickedEl = im;
          const nm = findFirstValidTextIn(btn);
          if (nm) profileName = nm;
        }
      } else if (host.includes('toutiao.com')) {
        const im = document.querySelector('.user-icon img, .avatar img, .auth-avatar img');
        if (!avatarUrl && im && isValidImg(im, 22, 80)) pickedEl = im;
      }

      // 8. 仅对 Muse 右侧个人专属卡片执行视觉定位抓昵称（其他任意平台严格宁缺毋滥，绝不瞎猜角落旁边的按钮文字！）
      if (!pickedEl && !avatarUrl && host.includes('muse.ai')) {
        const candidates = [];
        const nodes = Array.from(document.querySelectorAll('img, canvas, video, [style*="background-image"]'));
        for (const el of nodes) {
          if (!isValidImg(el, 48, 220)) continue;
          const rect = el.getBoundingClientRect();
          if (rect.left <= vw * 0.62 || rect.top >= 360) continue;
          candidates.push({ el, rect, score: rect.width + (isCircularNode(el) ? 40 : 0) });
        }
        candidates.sort((a, b) => b.score - a.score);
        if (candidates[0]) {
          pickedEl = candidates[0].el;
          const bestRect = candidates[0].rect;
          if (!profileName) {
            const avCx = bestRect.left + bestRect.width / 2;
            const textCandidates = [];
            const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
            let tNode;
            let scanned = 0;
            while ((tNode = walker.nextNode()) && scanned < 700) {
              scanned++;
              const txt = cleanName(tNode.nodeValue);
              if (!txt) continue;
              const parent = tNode.parentElement;
              if (!parent || ['SCRIPT', 'STYLE', 'TEXTAREA', 'INPUT'].includes(parent.tagName)) continue;
              const r = parent.getBoundingClientRect();
              if (r.width < 6 || r.height < 10 || r.height > 48) continue;
              const tCx = r.left + r.width / 2;
              const belowDistY = r.top - bestRect.bottom;
              const horizAlign = Math.abs(tCx - avCx);
              if (belowDistY >= -8 && belowDistY <= 72 && horizAlign <= 110) {
                const fs = parseFloat(getComputedStyle(parent).fontSize) || 14;
                textCandidates.push({ txt, score: 120 - belowDistY + fs * 2 });
              }
            }
            textCandidates.sort((a, b) => b.score - a.score);
            if (textCandidates[0]) profileName = textCandidates[0].txt;
          }
        }
      }

      if (pickedEl) {
        extractAvatarFromEl(pickedEl);
      }

      // 通用兜底：Google 账号按钮的 aria-label（例如 "Google 账号：张三 (xxx@gmail.com)"）
      if (!profileName) {
        const gBtn = document.querySelector('a[aria-label*="Google"][aria-label*="@"], button[aria-label*="Google"][aria-label*="@"]');
        const al = gBtn?.getAttribute('aria-label') || '';
        const gm = al.match(/(?:Google\s*(?:账号|Account)[:：\s]+)([^(\n]+)/i);
        if (gm) {
          const nm = cleanName(gm[1]);
          if (nm) profileName = nm;
        }
      }
    } catch {}
  }

  // 实时抓取未读私信 / 聊天消息数量与最新弹出的消息预览（优先复用预加载层的零延迟实时检测结果，确保不冲突且严格屏蔽「谁看过我/点赞/粉丝/金币」等非对话角标）
  let unreadCount = 0;
  let unreadPreview = '';
  if (loggedIn) {
    try {
      const liveUnread = window.__qjLatestUnread;
      if (liveUnread && typeof liveUnread.unreadCount === 'number') {
        unreadCount = liveUnread.unreadCount;
        unreadPreview = liveUnread.unreadPreview || '';
      } else {
        const NON_CHAT_RE = /(谁看过我|看过我|访客|浏览|播放|点赞|赞过|喜欢|收藏|粉丝|关注|评论数|转发|分享|金币|钻石|会员|续费|积分|优惠券|领券|商品|购物车|订单|热搜|排名|等级|在线人数|views|likes|followers|following|subscribers|visitors|coins|cart|orders|功能上新)/i;
        const parseBadgeNum = (raw) => {
          const s = (raw || '').trim();
          if (!s) return 0;
          const m = s.match(/^(\d{1,3})\+?$/);
          if (!m) return 0;
          const n = parseInt(m[1], 10);
          return !Number.isNaN(n) && n > 0 && n <= 999 ? n : 0;
        };

        // 1. 网页标题前缀未读数，如 "(2) 抖音"、"收件箱 (3)"、"【3条新消息】"
        const titleM =
          (document.title || '').match(/^[\(（\[]\s*(\d{1,3})\+?\s*[\)）\]]/) ||
          (document.title || '').match(/(?:收件箱|Inbox)\s*[\(（]\s*(\d{1,3})\+?\s*[\)）]/i) ||
          (document.title || '').match(/(\d{1,3})\s*条(?:新|未读)消息/);
        if (titleM) {
          const tn = parseInt(titleM[1] || '0', 10);
          if (tn > unreadCount && tn <= 999) unreadCount = tn;
        }

        // 2. X / Twitter 私信与通知 aria-label
        if (host.includes('x.com') || host.includes('twitter.com')) {
          const els = document.querySelectorAll('[data-testid="AppTabBar_DirectMessage_Link"], [data-testid="AppTabBar_Notifications_Link"]');
          for (const el of els) {
            const al = el.getAttribute('aria-label') || '';
            const m = al.match(/(\d{1,3})\s*(?:unread|条未读)/i);
            if (m) unreadCount += parseInt(m[1], 10);
          }
        }

        // 3. 抖音 / 小红书 / B站 / TikTok / Soul / 头条 / Gmail 等顶栏与侧栏「消息 / 私信 / 通知 / 收件箱」红色数字角标精准抓取
        const navNodes = Array.from(document.querySelectorAll('header a, header button, header div, nav a, nav button, aside a, aside button, aside div, [class*="header"] div, [class*="side"] a, [class*="side"] div, [data-e2e*="message"], [data-e2e*="inbox"]'));
        let maxNavMsgBadge = 0;
        let checked = 0;
        for (const el of navNodes) {
          if (checked > 500) break;
          const r = el.getBoundingClientRect();
          if (r.width < 18 || r.height < 16 || r.width > 220 || r.height > 96) continue;
          const inTopHeader = r.top >= 0 && r.top < 105 && r.left > vw * 0.50;
          const inLeftNav = r.left >= 0 && r.left < 240 && r.top >= 0 && r.top < vh;
          if (!inTopHeader && !inLeftNav) continue;
          checked++;

          const txt = (el.innerText || '').replace(/\s+/g, ' ').trim();
          if (!txt || txt.length > 26) continue;
          if (NON_CHAT_RE.test(txt)) continue;
          if (!/(消息|私信|通知|聊天|收件箱|Inbox|Messages|Chat)/i.test(txt)) continue;

          const subs = el.querySelectorAll('span, sup, em, i, div');
          for (const sub of subs) {
            if (sub.children.length > 0) continue;
            const n = parseBadgeNum(sub.textContent);
            if (n > 0) {
              const sr = sub.getBoundingClientRect();
              if (sr.width >= 8 && sr.width <= 46 && sr.height >= 10 && sr.height <= 32) {
                if (n > maxNavMsgBadge) maxNavMsgBadge = n;
              }
            }
          }
          const inlineM = txt.match(/(?:消息|私信|通知|聊天|收件箱|Messages|Inbox)\s*(\d{1,3})\+?$|^(\d{1,3})\+?\s*(?:消息|私信|通知|聊天|收件箱)/i);
          if (inlineM) {
            const n = parseInt(inlineM[1] || inlineM[2] || '0', 10);
            if (n > maxNavMsgBadge && n <= 999) maxNavMsgBadge = n;
          }
        }
        if (maxNavMsgBadge > unreadCount) unreadCount = maxNavMsgBadge;

        // 4. 抖音右上角实时弹出的新私信通知卡片（含「回复」按钮），顺带抓取发信人与聊天内容摘要！
        if (host.includes('douyin.com')) {
          const popBtns = Array.from(document.querySelectorAll('button, div, span')).filter((b) => {
            const t = (b.textContent || '').trim();
            if (t !== '回复') return false;
            const r = b.getBoundingClientRect();
            return r.top > 40 && r.top < 260 && r.left > vw * 0.65 && r.width >= 24 && r.width <= 90;
          });
          if (popBtns[0]) {
            let card = popBtns[0].parentElement;
            for (let d = 0; d < 4 && card; d++) {
              const cr = card.getBoundingClientRect();
              if (cr.width >= 180 && cr.width <= 460 && cr.height >= 44 && cr.height <= 160) break;
              card = card.parentElement;
            }
            if (card) {
              const lines = (card.innerText || '')
                .split(/\r?\n/)
                .map((l) => l.trim())
                .filter((l) => l && l !== '回复' && l !== '×' && l.length <= 42);
              if (lines.length >= 2) unreadPreview = (lines[0] + ': ' + lines[1]).slice(0, 40);
              else if (lines.length === 1) unreadPreview = lines[0].slice(0, 40);
              if (unreadCount === 0 && unreadPreview) unreadCount = 1;
            }
          }
        }
      }
    } catch {}
  }

  return { loggedIn, hasUsagePanel, percent, remaining, resetAt, avatarUrl, avatarRect, profileName, unreadCount, unreadPreview };
})();`;

interface SingleWindowProps {
  account: AccountItem;
  index: number;
  focused: boolean;
  hidden?: boolean;
  isFloating: boolean;
  isMultiTile?: boolean;
  isDockedChrome?: boolean;
  suppressDockedChrome?: boolean;
  dockSyncTick?: number;
  onSetDockedChrome?: (docked: boolean) => void;
  onOpenInSingle?: () => void;
  zoom: number;
  autoChinese: boolean;
  rect: CardRect;
  webviewPreloadUrl: string;
  onFocus: () => void;
  onClose: () => void;
  onChangeZoom: (z: number) => void;
  onSetHomeUrl?: (url: string) => void;
  onQuotaDetected?: (info: QuotaDetectedInfo) => void;
  onNotify?: (msg: string) => void;
  onOpenCookie: () => void;
  onConfigureProxy?: () => void;
  onGoProxySettings: () => void;
  onChangeConnMode?: (mode: 'web' | 'protocol') => void;
  onUpdateApiConfig?: (config: AccountApiConfig) => void;
  onUpdateProtocolMessages?: (messages: ProtocolMessage[]) => void;
  onUpdateRect: (next: Partial<CardRect>) => void;
  onRegisterHandle: (accountId: string, handle: WebviewHandle | null) => void;
}

const IsolatedBrowserCard: React.FC<SingleWindowProps> = React.memo(({
  account,
  index,
  focused,
  hidden,
  isFloating,
  isMultiTile,
  isDockedChrome,
  suppressDockedChrome,
  dockSyncTick,
  onSetDockedChrome,
  onOpenInSingle,
  zoom,
  autoChinese,
  rect,
  webviewPreloadUrl,
  onFocus,
  onClose,
  onChangeZoom,
  onSetHomeUrl,
  onQuotaDetected,
  onNotify,
  onOpenCookie,
  onConfigureProxy,
  onGoProxySettings,
  onChangeConnMode,
  onUpdateApiConfig,
  onUpdateProtocolMessages,
  onUpdateRect,
  onRegisterHandle
}) => {
  const webviewRef = useRef<any>(null);
  const subWebviewRef = useRef<any>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const [subZoom, setSubZoom] = useState(0.88);
  const [manualOptOut, setManualOptOut] = useState(false);
  const autoTriggeredRef = useRef(false);
  const [urlInput, setUrlInput] = useState(account.url);

  // 仅对 AI 账号启用官方 API 协议直连模式（0 内存、不挂载 webview、不拉起 Chrome 融合窗）
  const isProtocolMode = account.category === 'ai' && account.connMode === 'protocol';

  // 谷歌邮箱默认直接走正版 Chrome 融合窗；Gemini 仅在未明确切回内嵌（preferDockedChrome !== false）时默认走融合窗，导入 Cookie 后自动永久走内嵌模式直接全自动进群聊
  const isDirectGooglePlatform =
    account.platform === '谷歌邮箱' || (account.platform === 'Gemini' && account.preferDockedChrome !== false);
  const useChromeEngine =
    !isProtocolMode && (isDockedChrome || (!manualOptOut && (isDirectGooglePlatform || Boolean(account.preferDockedChrome))));

  const measureDockBounds = useCallback(
    (ignoreHidden = false) => {
      if (!ignoreHidden && hidden) return undefined;
      const el = wrapRef.current;
      if (!el) return undefined;
      const r = el.getBoundingClientRect();
      if (r.width < 120 || r.height < 120 || r.left < -500) return undefined;
      // 多屏滚动容器裁切检测：如果卡片已滚出可视区域则自动隐藏，绝不漂出工作区挡住顶部或底部菜单
      const grid = el.closest('.workspace-grid');
      if (grid) {
        const gr = grid.getBoundingClientRect();
        if (r.bottom <= gr.top + 40 || r.top >= gr.bottom - 40) return undefined;
        const top = Math.max(r.top, gr.top);
        const bottom = Math.min(r.bottom, gr.bottom);
        if (bottom - top < 120) return undefined;
        return {
          left: Math.round(r.left),
          top: Math.round(top),
          width: Math.round(r.width),
          height: Math.round(bottom - top)
        };
      }
      return {
        left: Math.round(r.left),
        top: Math.round(r.top),
        width: Math.round(r.width),
        height: Math.round(r.height)
      };
    },
    [hidden]
  );

  const launchDockedChrome = useCallback(
    async (overrideUrl?: string, silent = false, force = false) => {
      setManualOptOut(false);
      const target =
        overrideUrl ||
        (account.platform === '谷歌邮箱'
          ? 'https://mail.google.com/'
          : /accounts\.google\.com/i.test(urlInput)
            ? account.url
            : urlInput || account.url);
      const bounds = measureDockBounds(force);
      const res = await window.aihub?.openInIsolatedChrome({
        accountId: account.id,
        partition: account.partition,
        url: target,
        proxyUrl: account.proxyUrl,
        countryCode: account.countryCode,
        bounds,
        force
      });
      if (res?.ok) {
        onSetDockedChrome?.(true);
        if (!silent && !res.pending && !res.reused) {
          onNotify?.(`已将「${account.name}」的正版 ${res.browserName || 'Chrome'} 一步到位无边框融进工作区`);
        }
      } else if (!silent) {
        onNotify?.(res?.error || '唤起正版浏览器失败');
      }
    },
    [account.id, account.name, account.platform, account.proxyUrl, account.url, urlInput, measureDockBounds, onSetDockedChrome, onNotify]
  );

  // 零延迟自动一次到位融合：谷歌邮箱 / Gemini / 已启用融合模式的账号 / 刚跳转到 accounts.google.com 时立刻秒开贴合
  useEffect(() => {
    if (isProtocolMode || isDockedChrome || hidden || suppressDockedChrome || manualOptOut || autoTriggeredRef.current) return;
    const isGoogleAuthPage = /accounts\.google\.com/i.test(urlInput);
    const shouldAutoFuse = isDirectGooglePlatform || Boolean(account.preferDockedChrome) || isGoogleAuthPage;
    if (!shouldAutoFuse) return;
    autoTriggeredRef.current = true;
    if (isGoogleAuthPage && !isDirectGooglePlatform) {
      onNotify?.(`检测到需要 Google 登录，已一步到位切换正版 Chrome 无边框融合（直接登录即可，无需输两次）`);
    }
    launchDockedChrome(isGoogleAuthPage ? account.url : undefined, !isGoogleAuthPage);
  }, [isDockedChrome, hidden, suppressDockedChrome, manualOptOut, isDirectGooglePlatform, account.preferDockedChrome, account.name, account.url, urlInput, launchDockedChrome, onNotify]);

  // 自动联动停靠融合窗口的坐标与显隐：单屏/多屏均严丝合缝贴合进对应卡片，滚出视口/切号/开弹窗/开菜单秒隐！
  useEffect(() => {
    if (!isDockedChrome || !window.aihub?.syncDockedChrome) return;
    const syncNow = () => {
      const rawShow = !hidden && !suppressDockedChrome;
      const bounds = rawShow ? measureDockBounds() : undefined;
      const shouldShow = rawShow && Boolean(bounds);
      window.aihub?.syncDockedChrome?.({
        accountId: account.id,
        visible: shouldShow,
        bounds,
        activate: shouldShow && focused && !isMultiTile
      });
    };
    syncNow();
    const el = wrapRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => syncNow());
    ro.observe(el);
    return () => {
      ro.disconnect();
    };
  }, [isDockedChrome, hidden, suppressDockedChrome, focused, isMultiTile, dockSyncTick, rect.x, rect.y, rect.width, rect.height, account.id, measureDockBounds]);

  // 卡片卸载时（例如关闭或休眠该账号）确保立即隐藏该账号对应的融合 Chrome 窗
  useEffect(() => {
    return () => {
      if (isDockedChrome) {
        window.aihub?.syncDockedChrome?.({ accountId: account.id, visible: false, activate: false });
      }
    };
  }, [isDockedChrome, account.id]);
  const [subpageInitialUrl, setSubpageInitialUrl] = useState<string | null>(null);
  const [subpageDisplayUrl, setSubpageDisplayUrl] = useState<string | null>(null);
  const [subCanGoBack, setSubCanGoBack] = useState(false);
  const subpageInitialUrlRef = useRef<string | null>(null);
  subpageInitialUrlRef.current = subpageInitialUrl;
  const closeSubpage = useCallback(() => {
    setSubpageInitialUrl(null);
    setSubpageDisplayUrl(null);
    setSubCanGoBack(false);
    subWebviewRef.current = null;
  }, []);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [domReady, setDomReady] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [translating, setTranslating] = useState(false);
  const translatingMapRef = useRef<WeakMap<object, boolean>>(new WeakMap());
  const autoChineseRef = useRef(autoChinese);
  autoChineseRef.current = autoChinese;
  const hiddenRef = useRef(Boolean(hidden));
  hiddenRef.current = Boolean(hidden);

  // 零延迟全语言原生翻译控制器：直接通知 webview 预加载层秒级执行/还原（0ms 中转、支持英/日/韩/俄/泰/阿/欧 100+ 语种！）
  const translateWebview = useCallback(async (wv: any, _onlyIfDirty = false, showSpinner = false) => {
    if (!wv) return;
    if (showSpinner) setTranslating(true);
    try {
      wv.send?.('qianji:auto-translate', { enabled: true, force: true });
    } catch {}
    if (showSpinner) {
      setTimeout(() => setTranslating(false), 320);
    }
  }, []);

  const translateCurrentPage = useCallback(
    async (onlyIfDirty = false) => {
      if (subWebviewRef.current) {
        await translateWebview(subWebviewRef.current, onlyIfDirty, !onlyIfDirty);
      }
      await translateWebview(webviewRef.current, onlyIfDirty, !onlyIfDirty);
    },
    [translateWebview]
  );

  // 实时同步「自动中文:开/关」状态到当前主窗口与子窗口（打开秒翻，关闭 1ms 秒还原原文）
  useEffect(() => {
    if (!domReady) return;
    try {
      webviewRef.current?.send?.('qianji:auto-translate', { enabled: autoChinese, force: autoChinese });
    } catch {}
    try {
      subWebviewRef.current?.send?.('qianji:auto-translate', { enabled: autoChinese, force: autoChinese });
    } catch {}
  }, [autoChinese, domReady]);

  useEffect(() => {
    if (!domReady) return;
    try {
      webviewRef.current?.setZoomFactor(zoom);
    } catch {}
  }, [zoom, domReady]);

  useEffect(() => {
    const wv = webviewRef.current;
    if (!wv) return;
    let autoTimer: any = null;
    let usagePollTimer: any = null;
    let netRetryTimer: any = null;
    let netRetryCount = 0;
    let pollTick = 0;
    let lastQuotaSig = '';

    const resolveAvatarData = async (info: QuotaDetectedInfo): Promise<QuotaDetectedInfo> => {
      if (!info) return info;
      if (info.avatarUrl && info.avatarUrl.startsWith('data:image/')) {
        return info;
      }
      if ((info.avatarUrl || info.avatarRect) && window.aihub?.fetchAvatarDataUrl) {
        try {
          const wcId = wv.getWebContentsId?.() ?? undefined;
          const res = await window.aihub.fetchAvatarDataUrl({
            partition: account.partition,
            url: info.avatarUrl,
            webContentsId: wcId,
            rect: info.avatarRect
          });
          if (res?.ok && res.dataUrl) {
            return { ...info, avatarUrl: res.dataUrl };
          }
        } catch {}
      }
      return { ...info, avatarUrl: undefined };
    };

    const emitQuotaIfChanged = async (rawInfo: QuotaDetectedInfo | null | undefined) => {
      if (!rawInfo) return;
      const info = await resolveAvatarData(rawInfo);
      const avatarSig = info.avatarUrl ? `${info.avatarUrl.length}:${info.avatarUrl.slice(-36)}` : '';
      const sig = `${info.loggedIn}|${info.hasUsagePanel}|${info.percent ?? ''}|${info.remaining ?? ''}|${info.resetAt ?? ''}|${info.profileName ?? ''}|${avatarSig}|${info.unreadCount ?? 0}|${info.unreadPreview ?? ''}`;
      if (sig === lastQuotaSig) return;
      if (info.hasUsagePanel || info.loggedIn || info.avatarUrl || info.profileName || typeof info.unreadCount === 'number') {
        lastQuotaSig = sig;
        onQuotaDetected?.(info);
      }
    };

    const readReplySnapshotFn = async (): Promise<ReplySnapshot> => {
      try {
        const snap = await wv.executeJavaScript(`(() => {
          const isUserNode = (el) => {
            if (!el) return false;
            const role = (el.getAttribute('data-message-author-role') || el.getAttribute('data-role') || '').toLowerCase();
            if (role === 'user' || role === 'human') return true;
            const cls = (typeof el.className === 'string' ? el.className : '').toLowerCase();
            if (/(^|[-_\\s])(user-message|from-user|is-user|human-message|self-message|user-bubble)($|[-_\\s])/.test(cls)) return true;
            if (el.closest('[data-message-author-role="user"]')) return true;
            return false;
          };
          const selectors = [
            '[data-message-author-role="assistant"]',
            '.markdown-body',
            '.prose',
            '[class*="assistant"]',
            '[class*="message-content"]',
            '[class*="markdown"]',
            '[class*="message-bubble"]',
            '[class*="chat-message"]',
            '[class*="msg-content"]',
            'article'
          ];
          for (const sel of selectors) {
            const nodes = Array.from(document.querySelectorAll(sel)).filter((n) => {
              if (n.closest('nav, aside, header, footer, form, textarea, [contenteditable="true"]')) return false;
              const t = (n.innerText || '').trim();
              return t.length >= 2 && !/^(复制|重试|回复|点赞|踩|Copy|Retry)$/i.test(t);
            });
            if (nodes.length === 0) continue;
            // 优先从末尾找非用户气泡
            for (let i = nodes.length - 1; i >= 0; i--) {
              if (isUserNode(nodes[i])) continue;
              const t = (nodes[i].innerText || '').trim();
              if (t.length >= 2) return { text: t.slice(0, 1500), count: nodes.length };
            }
          }
          const main = document.querySelector('main') || document.body;
          if (main) {
            const blocks = Array.from(main.querySelectorAll('p, [class*="text"], [class*="content"]')).filter((el) => {
              if (el.closest('nav, aside, header, footer, form, textarea, [contenteditable="true"]')) return false;
              const t = (el.innerText || '').trim();
              return t.length >= 2 && t.length <= 1500;
            });
            if (blocks.length > 0) {
              return { text: (blocks[blocks.length - 1].innerText || '').trim().slice(0, 1500), count: blocks.length };
            }
          }
          return { text: '', count: 0 };
        })();`);
        if (snap && typeof snap === 'object') {
          return { text: typeof snap.text === 'string' ? snap.text : '', count: Number(snap.count) || 0 };
        }
        return { text: '', count: 0 };
      } catch {
        return { text: '', count: 0 };
      }
    };

    const handle: WebviewHandle = {
      injectPrompt: async (text, autoSubmit = false) => {
        try {
          const res = await wv.executeJavaScript(buildInjectScript(text, autoSubmit));
          if (!res) return false;
          // 仅当输入框尚未清空时，用 Electron 原生受信任键盘事件补发 Return（绝不重复发两次，也不会发送失败！）
          if (autoSubmit && res === 'need-enter') {
            setTimeout(() => {
              try {
                wv.focus?.();
                wv.sendInputEvent?.({ type: 'keyDown', keyCode: 'Return' });
                wv.sendInputEvent?.({ type: 'char', keyCode: 'Return' });
                wv.sendInputEvent?.({ type: 'keyUp', keyCode: 'Return' });
              } catch {}
            }, 100);
          }
          return true;
        } catch {
          return false;
        }
      },
      readQuotaInfo: async () => {
        try {
          const raw = await wv.executeJavaScript(READ_QUOTA_SCRIPT);
          return raw ? await resolveAvatarData(raw) : { loggedIn: false };
        } catch {
          return { loggedIn: false };
        }
      },
      readLatestReply: async () => (await readReplySnapshotFn()).text,
      readLatestReplySnapshot: readReplySnapshotFn,
      reload: () => {
        setLoadError(null);
        try {
          wv.reload();
        } catch {}
      },
      openSubpage: (url: string) => {
        const nextUrl = String(url || '').trim();
        if (!nextUrl) return;
        // 如果子页已经打开，直接调用 loadURL 跳转以保留浏览历史并支持连续点击跳转
        if (subpageInitialUrlRef.current && subWebviewRef.current) {
          try {
            subWebviewRef.current.loadURL(nextUrl);
            setSubpageDisplayUrl(nextUrl);
            return;
          } catch {}
        }
        setSubpageInitialUrl(nextUrl);
        setSubpageDisplayUrl(nextUrl);
        setSubCanGoBack(false);
      },
      triggerDockedChrome: () => {
        if (hiddenRef.current) return;
        if (!autoTriggeredRef.current) {
          autoTriggeredRef.current = true;
          onNotify?.(`检测到 Google 登录验证，已一步到位切换「${account.name}」到正版 Chrome 无边框融合`);
          launchDockedChrome(account.url, true);
        }
      },
      getWebContentsId: () => {
        try {
          return wv.getWebContentsId?.() ?? null;
        } catch {
          return null;
        }
      },
      matchesWebContentsId: (webContentsId: number) => {
        try {
          if (wv.getWebContentsId?.() === webContentsId) return true;
        } catch {}
        try {
          if (subWebviewRef.current?.getWebContentsId?.() === webContentsId) return true;
        } catch {}
        return false;
      }
    };
    onRegisterHandle(account.id, handle);

    const onDomReady = () => {
      setDomReady(true);
      netRetryCount = 0;
      clearTimeout(netRetryTimer);
      try {
        wv.setZoomFactor(zoom);
        wv.send?.('qianji:auto-translate', { enabled: autoChineseRef.current, force: false });
      } catch {}
    };
    const onDidStart = () => {
      setIsLoading(true);
      setLoadError(null);
    };
    const onDidStop = () => {
      setIsLoading(false);
      netRetryCount = 0;
      clearTimeout(netRetryTimer);
      try {
        const current = wv.getURL?.();
        if (current) setUrlInput(current);
      } catch {}
      // 页面加载或登录跳转后，自动同步真实登录态、账户设置的个人头像与官方使用情况弹窗
      setTimeout(() => {
        wv.executeJavaScript(READ_QUOTA_SCRIPT)
          .then((info: QuotaDetectedInfo) => emitQuotaIfChanged(info))
          .catch(() => {});
      }, 1300);
    };

    // 轻量巡检：可见窗口每 3 秒更新头像/未读/额度，隐藏后台窗口降频至每 18 秒一次，大幅降低 17 窗口同开时的 CPU 与代理压力
    usagePollTimer = setInterval(() => {
      pollTick += 1;
      if (hiddenRef.current && pollTick % 6 !== 0) return;
      try {
        const curUrl = (wv.getURL?.() || '').toLowerCase();
        if (!curUrl || curUrl === 'about:blank') return;
        wv.executeJavaScript(READ_QUOTA_SCRIPT)
          .then((info: QuotaDetectedInfo) => {
            if (info?.hasUsagePanel || info?.avatarUrl || info?.avatarRect || info?.profileName || typeof info?.unreadCount === 'number') {
              emitQuotaIfChanged(info);
            }
          })
          .catch(() => {});
      } catch {}
    }, 3000);

    const onWillNavigate = (e: any) => {
      if (hiddenRef.current) return;
      const nextUrl = String(e?.url || '');
      if (/accounts\.google\.com/i.test(nextUrl) && !manualOptOut && !autoTriggeredRef.current) {
        autoTriggeredRef.current = true;
        onNotify?.(`检测到 Google 登录跳转，已提前切换正版 Chrome 无边框融合（一步登录无需输两次）`);
        launchDockedChrome(account.url, true);
      }
    };

    const TRANSIENT_NET_ERR_RE =
      /ERR_PROXY_CONNECTION_FAILED|ERR_TUNNEL_CONNECTION_FAILED|ERR_CONNECTION_CLOSED|ERR_CONNECTION_RESET|ERR_TIMED_OUT|ERR_NETWORK_CHANGED|ERR_INTERNET_DISCONNECTED|ERR_NAME_NOT_RESOLVED|ERR_SOCKET_NOT_CONNECTED|ERR_CONNECTION_ABORTED/i;

    const onDidFail = (e: any) => {
      if (e.errorCode === -3) return;
      // 忽略子框架失败，仅处理主文档断网
      if (e.isMainFrame === false) return;
      setIsLoading(false);
      const desc = String(e.errorDescription || '页面连接超时或需要代理');
      // 遇到 VPN 切线/瞬时断网时，静默指数退避自动重连（2.5s → 6s → 12s），不再停死在错误页！
      if (TRANSIENT_NET_ERR_RE.test(desc) && netRetryCount < 3) {
        netRetryCount += 1;
        const waitMs = netRetryCount === 1 ? 2500 : netRetryCount === 2 ? 6000 : 12000;
        setLoadError(`网络瞬时波动，正在自动重连（第 ${netRetryCount}/3 次）...`);
        clearTimeout(netRetryTimer);
        netRetryTimer = setTimeout(() => {
          try {
            wv.reload();
          } catch {}
        }, waitMs);
        return;
      }
      setLoadError(desc);
    };

    const onOnlineRecover = () => {
      if (netRetryCount > 0) {
        netRetryCount = 0;
        clearTimeout(netRetryTimer);
        setTimeout(() => {
          try { wv.reload(); } catch {}
        }, 900);
      }
    };
    window.addEventListener('online', onOnlineRecover);

    const onInPageNav = () => {
      if (autoChineseRef.current) {
        try {
          wv.send?.('qianji:auto-translate', { enabled: true, force: false });
        } catch {}
      }
    };

    // 监听预加载层推送的「零延迟实时未读消息/私信」事件（哪怕窗口在后台隐藏，收到新私信 <180ms 立即点亮左侧红点，且不误改登录状态！）
    const onIpcMessage = (e: any) => {
      if (e?.channel === 'qianji:unread') {
        const payload = e.args?.[0];
        if (payload && typeof payload.unreadCount === 'number') {
          onQuotaDetected?.({
            loggedIn: true,
            unreadOnly: true,
            unreadCount: payload.unreadCount,
            unreadPreview: payload.unreadPreview || ''
          });
        }
      }
    };

    wv.addEventListener('ipc-message', onIpcMessage);
    wv.addEventListener('did-start-loading', onDidStart);
    wv.addEventListener('did-navigate-in-page', onInPageNav);
    wv.addEventListener('dom-ready', onDomReady);
    wv.addEventListener('did-stop-loading', onDidStop);
    wv.addEventListener('will-navigate', onWillNavigate);
    wv.addEventListener('did-navigate', onWillNavigate);
    wv.addEventListener('did-fail-load', onDidFail);

    return () => {
      clearTimeout(autoTimer);
      clearTimeout(netRetryTimer);
      if (usagePollTimer) clearInterval(usagePollTimer);
      window.removeEventListener('online', onOnlineRecover);
      onRegisterHandle(account.id, null);
      wv.removeEventListener('ipc-message', onIpcMessage);
      wv.removeEventListener('did-start-loading', onDidStart);
      wv.removeEventListener('did-navigate-in-page', onInPageNav);
      wv.removeEventListener('dom-ready', onDomReady);
      wv.removeEventListener('did-stop-loading', onDidStop);
      wv.removeEventListener('will-navigate', onWillNavigate);
      wv.removeEventListener('did-navigate', onWillNavigate);
      wv.removeEventListener('did-fail-load', onDidFail);
    };
  }, [account.id, account.category, account.url, account.name, manualOptOut, launchDockedChrome, onRegisterHandle, translateCurrentPage, onQuotaDetected, onNotify]);

  const navigateTo = (target: string) => {
    let next = target.trim();
    if (!next) return;
    if (!/^https?:\/\//i.test(next)) next = `https://${next}`;
    setUrlInput(next);
    setLoadError(null);
    try {
      webviewRef.current?.loadURL(next);
    } catch {}
  };

  const startDrag = (e: React.MouseEvent) => {
    if (!isFloating) return;
    if ((e.target as HTMLElement).closest('button, input')) return;
    onFocus();
    const startX = e.clientX;
    const startY = e.clientY;
    const originX = rect.x;
    const originY = rect.y;

    const onMove = (ev: MouseEvent) => {
      onUpdateRect({
        x: Math.max(0, originX + (ev.clientX - startX)),
        y: Math.max(0, originY + (ev.clientY - startY))
      });
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const startResize = (e: React.MouseEvent) => {
    e.stopPropagation();
    onFocus();
    const startX = e.clientX;
    const startY = e.clientY;
    const originW = rect.width;
    const originH = rect.height;

    const onMove = (ev: MouseEvent) => {
      onUpdateRect({
        width: Math.max(320, originW + (ev.clientX - startX)),
        height: Math.max(260, originH + (ev.clientY - startY))
      });
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  // 关键优化：对所有已打开的内嵌网页窗口（AI 与自媒体/聊天账号）隐藏时统一采用屏外真实尺寸（而非 display:none），确保后台窗口布局与坐标完整、新私信/未读红点 <180ms 零延迟触发、群聊自动抓回复 100% 稳定！
  const keepAliveHiddenStyle: React.CSSProperties =
    !useChromeEngine && !isProtocolMode
      ? { position: 'fixed', left: -12000, top: 0, width: 1024, height: 720, opacity: 0, pointerEvents: 'none', zIndex: -1 }
      : { display: 'none' };

  const floatingStyle: React.CSSProperties | undefined = isFloating
    ? { left: rect.x, top: rect.y, width: rect.width, height: rect.height, zIndex: rect.zIndex, ...(hidden ? keepAliveHiddenStyle : {}) }
    : hidden
      ? keepAliveHiddenStyle
      : undefined;

  return (
    <div
      className={`browser-card ${focused ? 'focused' : ''} ${isFloating ? 'floating' : ''}`}
      style={floatingStyle}
      onMouseDown={onFocus}
    >
      <div
        className="browser-header"
        onMouseDown={startDrag}
        style={isFloating ? { cursor: 'grab' } : undefined}
      >
        {account.avatarUrl ? (
          <img
            src={account.avatarUrl}
            alt={account.name}
            style={{ width: 20, height: 20, borderRadius: '50%', objectFit: 'cover', flexShrink: 0, border: '1px solid var(--border)' }}
          />
        ) : (
          <PlatformIcon
            platform={account.platform}
            size={20}
            iconUrl={account.iconUrl}
            fallbackBadge={account.badge}
            fallbackColor={account.color}
          />
        )}
        <span
          style={{
            fontWeight: 700,
            fontSize: 12,
            flexShrink: 0,
            maxWidth: 118,
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis'
          }}
          title={account.name}
        >
          {account.name}
        </span>

        <button
          type="button"
          className="pill-tag"
          onClick={(e) => {
            e.stopPropagation();
            onConfigureProxy?.();
          }}
          style={{
            fontSize: 10,
            padding: '2px 6px',
            flexShrink: 0,
            cursor: 'pointer',
            background:
              account.proxyUrl && account.proxyUrl !== 'system://' && account.proxyUrl !== 'direct://'
                ? 'var(--accent-soft)'
                : 'var(--bg-panel-2)',
            color:
              account.proxyUrl && account.proxyUrl !== 'system://' && account.proxyUrl !== 'direct://'
                ? 'var(--accent)'
                : 'var(--text-secondary)'
          }}
          title={`点击为此窗口单独设置独立网络（当前：${account.proxyUrl || '跟随系统代理'}）`}
        >
          <Shield size={9} />
          {account.countryCode || '配网'}
          {account.latency ? ` ${account.latency}ms` : ''}
        </button>

        <div className="zoom-chip" title="调整此窗口页面缩放">
          <button onClick={() => onChangeZoom(Math.max(0.55, Number((zoom - 0.1).toFixed(2))))}>-</button>
          <span style={{ minWidth: 30, textAlign: 'center', fontWeight: 700 }}>{Math.round(zoom * 100)}%</span>
          <button onClick={() => onChangeZoom(Math.min(1.25, Number((zoom + 0.1).toFixed(2))))}>+</button>
        </div>

        <button
          className="mini-icon-btn"
          title="后退"
          onClick={() => {
            try {
              if (subpageInitialUrlRef.current && subWebviewRef.current) {
                if (subWebviewRef.current.canGoBack?.()) subWebviewRef.current.goBack();
                else closeSubpage();
              } else {
                webviewRef.current?.goBack();
              }
            } catch {}
          }}
        >
          <ArrowLeft size={13} />
        </button>
        <button
          className="mini-icon-btn"
          title="刷新"
          onClick={() => {
            setLoadError(null);
            try {
              if (subpageInitialUrlRef.current && subWebviewRef.current) subWebviewRef.current.reload();
              else webviewRef.current?.reload();
            } catch {}
          }}
        >
          <RefreshCw size={12} />
        </button>

        <form
          style={{ flex: 1, display: 'flex' }}
          onSubmit={(e) => {
            e.preventDefault();
            navigateTo(urlInput);
          }}
        >
          <input
            className="browser-url-input"
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
            placeholder="输入网址回车跳转..."
          />
        </form>

        <button
          className="mini-icon-btn"
          title="一键截取当前网页高清图到剪贴板（直接 Ctrl+V 发送）"
          onClick={async () => {
            const activeWv = subpageInitialUrlRef.current && subWebviewRef.current ? subWebviewRef.current : webviewRef.current;
            const wcId = activeWv?.getWebContentsId?.();
            if (!wcId || !window.aihub) return;
            const res = await window.aihub.captureWebview({ webContentsId: wcId });
            if (res.ok) onNotify?.(`已截取「${account.name}」网页画面到剪贴板，按 Ctrl+V 即可粘贴`);
            else onNotify?.(res.error || '截图失败');
          }}
        >
          <Camera size={12} />
        </button>
        <button
          className="mini-icon-btn"
          title="把当前网址设为该账号的默认主页"
          onClick={() => onSetHomeUrl?.(urlInput)}
        >
          <Pin size={12} />
        </button>
        <button
          className="mini-icon-btn"
          title="立即把当前页面英文翻译为简体中文"
          onClick={() => translateCurrentPage(false)}
          style={translating ? { color: 'var(--accent)' } : undefined}
        >
          <Languages size={12} color={translating ? 'var(--accent)' : '#2563eb'} />
        </button>
        <button
          className="mini-icon-btn"
          title="直达该平台官方登录页"
          onClick={() => {
            const preset = PLATFORM_PRESETS.find((p) => p.name === account.platform);
            navigateTo(preset?.loginUrl || account.url);
          }}
        >
          <KeyRound size={12} color="var(--accent)" />
        </button>
        <button
          className="mini-icon-btn"
          title={isDockedChrome ? '重新对齐贴合正版 Chrome 融合窗' : '用独立正版 Chrome 融合进工作区打开（Google 账号 100% 秒登不串号）'}
          onClick={() => launchDockedChrome()}
        >
          <AppWindow size={12} color="#16a34a" />
        </button>
        <button className="mini-icon-btn" title="Cookie 管理" onClick={onOpenCookie}>
          <Cookie size={12} />
        </button>
        <button className="mini-icon-btn" title="在系统浏览器打开" onClick={() => window.aihub?.openExternal(urlInput)}>
          <ExternalLink size={12} />
        </button>
        <button className="mini-icon-btn" title="关闭窗口并进入休眠" onClick={onClose}>
          <X size={13} />
        </button>
      </div>

      <div className="webview-wrap" ref={wrapRef}>
        {isProtocolMode && (
          <ProtocolChatPane
            account={account}
            onUpdateApiConfig={(cfg) => onUpdateApiConfig?.(cfg)}
            onUpdateMessages={(msgs) => onUpdateProtocolMessages?.(msgs)}
            onSwitchToWeb={() => onChangeConnMode?.('web')}
            onNotify={onNotify}
            onRegisterHandle={onRegisterHandle}
          />
        )}
        {isLoading && !useChromeEngine && !isProtocolMode && <div className="webview-progress-bar" />}
        {useChromeEngine && !isProtocolMode && (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              background: 'var(--bg-panel)',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: isMultiTile ? 8 : 12,
              padding: isMultiTile ? 14 : 24,
              textAlign: 'center',
              overflow: 'hidden',
              zIndex: 25
            }}
          >
            <AppWindow size={isMultiTile ? 24 : 36} color="#16a34a" style={{ flexShrink: 0 }} />
            <div style={{ fontSize: isMultiTile ? 13 : 15, fontWeight: 800, lineHeight: 1.35 }}>
              {isDockedChrome ? '正版 Chrome 独立隔离窗口已融合停靠在此区域' : '正在极速融合正版 Chrome 独立隔离窗...'}
            </div>
            <div
              style={{
                fontSize: isMultiTile ? 11.5 : 12,
                color: 'var(--text-secondary)',
                maxWidth: 420,
                lineHeight: 1.55
              }}
            >
              已为「{account.name}」启用专属正版 Chrome 资料目录并焊死对齐；切号、打开菜单或弹窗时自动秒隐，切回即现。
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
              <button className="btn btn-primary btn-sm" onClick={() => launchDockedChrome(undefined, false, true)}>
                重新对齐贴合
              </button>
              <button
                className="btn btn-sm"
                onClick={async () => {
                  setManualOptOut(true);
                  autoTriggeredRef.current = false;
                  await window.aihub?.closeDockedChrome?.({ accountId: account.id });
                  onSetDockedChrome?.(false);
                }}
              >
                关闭融合窗 · 切回内嵌模式
              </button>
            </div>
          </div>
        )}
        {!useChromeEngine && !isProtocolMode && /accounts\.google\.com\/.*(rejected|signin|ServiceLogin)/i.test(urlInput) && (
          <div
            style={{
              padding: '7px 12px',
              background: 'linear-gradient(90deg, rgba(22,163,74,0.12), rgba(37,99,235,0.1))',
              borderBottom: '1px solid var(--border-strong)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 10,
              fontSize: 12,
              flexWrap: 'wrap',
              zIndex: 20
            }}
          >
            <span style={{ fontWeight: 700, color: 'var(--text-primary)' }}>
              💡 Google 官方限制内嵌窗直登：一键启用<strong>正版 Chrome 自动停靠融合</strong>（严丝合缝贴合进工作区、切换自动隐现、100% 秒登不串号）
            </span>
            <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
              <button
                className="btn btn-primary btn-sm"
                onClick={() => launchDockedChrome()}
              >
                <AppWindow size={12} /> 一键融合正版 Chrome 秒登
              </button>
              <button className="btn btn-sm" onClick={onOpenCookie}>
                <Cookie size={12} /> 导入 Cookie
              </button>
            </div>
          </div>
        )}
        {!useChromeEngine && !isProtocolMode && (
          <webview
            ref={webviewRef}
            src={account.url}
            partition={account.partition}
            preload={webviewPreloadUrl || undefined}
            useragent={account.userAgent || undefined}
            allowpopups={'true' as any}
          />
        )}

        {loadError && (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              background: 'var(--bg-panel)',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              padding: 24,
              textAlign: 'center',
              gap: 10,
              zIndex: 15
            }}
          >
            <Globe size={32} color="var(--warning)" />
            <div style={{ fontSize: 14, fontWeight: 700 }}>该页面未能连接</div>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)', maxWidth: 300, lineHeight: 1.6 }}>
              原因：{loadError}。海外站点请确认电脑代理已开启，或在「代理池」中为此账号绑定独立端口。
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button className="btn btn-primary btn-sm" onClick={() => { setLoadError(null); webviewRef.current?.reload(); }}>
                <RotateCcw size={12} /> 重试
              </button>
              <button className="btn btn-sm" onClick={onGoProxySettings}>
                <Globe size={12} /> 去配代理
              </button>
            </div>
          </div>
        )}

        {subpageInitialUrl && (
          <div className="subpage-overlay">
            <div className="subpage-bar">
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0, flex: 1 }}>
                <button className="btn btn-primary btn-sm" onClick={closeSubpage}>
                  <ArrowLeft size={12} /> 返回原列表
                </button>
                <button
                  className="mini-icon-btn"
                  title={subCanGoBack ? '返回子页上一页' : '返回原列表'}
                  onClick={() => {
                    try {
                      if (subWebviewRef.current?.canGoBack?.()) subWebviewRef.current.goBack();
                      else closeSubpage();
                    } catch {
                      closeSubpage();
                    }
                  }}
                >
                  <ArrowLeft size={12} />
                </button>
                <button
                  className="mini-icon-btn"
                  title="刷新子页"
                  onClick={() => {
                    try { subWebviewRef.current?.reload(); } catch {}
                  }}
                >
                  <RefreshCw size={12} />
                </button>
                <button
                  className="mini-icon-btn"
                  title="向左平移宽屏页面（也可用 Shift+滚轮）"
                  onClick={() => {
                    try {
                      subWebviewRef.current?.executeJavaScript('window.scrollBy({ left: -240, behavior: "smooth" })');
                    } catch {}
                  }}
                >
                  <ArrowLeft size={12} />
                </button>
                <button
                  className="mini-icon-btn"
                  title="向右平移宽屏页面（也可用 Shift+滚轮）"
                  onClick={() => {
                    try {
                      subWebviewRef.current?.executeJavaScript('window.scrollBy({ left: 240, behavior: "smooth" })');
                    } catch {}
                  }}
                >
                  <ArrowRight size={12} />
                </button>
                <div className="zoom-chip" title="缩小比例可一屏看全抖音创作者中心等宽页面">
                  <button
                    onClick={() => {
                      const next = Math.max(0.6, Number((subZoom - 0.1).toFixed(2)));
                      setSubZoom(next);
                      try { subWebviewRef.current?.setZoomFactor(next); } catch {}
                    }}
                  >
                    -
                  </button>
                  <span style={{ minWidth: 30, textAlign: 'center', fontWeight: 700 }}>{Math.round(subZoom * 100)}%</span>
                  <button
                    onClick={() => {
                      const next = Math.min(1.2, Number((subZoom + 0.1).toFixed(2)));
                      setSubZoom(next);
                      try { subWebviewRef.current?.setZoomFactor(next); } catch {}
                    }}
                  >
                    +
                  </button>
                </div>
                <span style={{ fontSize: 11, color: 'var(--text-secondary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {subpageDisplayUrl || subpageInitialUrl}
                </span>
              </div>
              <button
                className="mini-icon-btn"
                title="立即将当前子页全语言（英/日/韩/俄等）极速翻译为简体中文"
                onClick={() => translateWebview(subWebviewRef.current, false, true)}
              >
                <Languages size={12} color="#2563eb" />
              </button>
              <button className="mini-icon-btn" title="在系统浏览器打开" onClick={() => window.aihub?.openExternal(subpageDisplayUrl || subpageInitialUrl)}>
                <ExternalLink size={12} />
              </button>
              <button className="mini-icon-btn" title="关闭子页" onClick={closeSubpage}>
                <X size={14} />
              </button>
            </div>
            <div style={{ flex: 1, minHeight: 0, minWidth: 0, display: 'flex', background: '#fff', overflow: 'hidden' }}>
              <webview
                ref={(el: any) => {
                  subWebviewRef.current = el;
                  if (el && !el.__qjSubBound) {
                    el.__qjSubBound = true;
                    const syncSubNavState = (navUrl?: string) => {
                      try {
                        const cur = navUrl || el.getURL?.();
                        if (cur) setSubpageDisplayUrl(cur);
                        setSubCanGoBack(Boolean(el.canGoBack?.()));
                      } catch {}
                    };
                    el.addEventListener('dom-ready', () => {
                      try {
                        el.setZoomFactor(subZoom);
                        el.send?.('qianji:auto-translate', { enabled: autoChineseRef.current, force: false });
                      } catch {}
                      syncSubNavState();
                    });
                    el.addEventListener('did-navigate', (ev: any) => {
                      syncSubNavState(ev?.url);
                    });
                    el.addEventListener('did-navigate-in-page', (ev: any) => {
                      syncSubNavState(ev?.url);
                      if (autoChineseRef.current) {
                        try { el.send?.('qianji:auto-translate', { enabled: true, force: false }); } catch {}
                      }
                    });
                    el.addEventListener('did-stop-loading', () => {
                      syncSubNavState();
                    });
                  }
                }}
                src={subpageInitialUrl}
                partition={account.partition}
                preload={webviewPreloadUrl || undefined}
                useragent={account.userAgent || undefined}
                allowpopups={'true' as any}
              />
            </div>
          </div>
        )}
      </div>

      {isFloating && <div className="resize-handle" onMouseDown={startResize} title="按住调整浮窗尺寸" />}
    </div>
  );
});

export const WorkspaceArea: React.FC<Props> = ({
  accounts,
  openAccountIds,
  focusedAccountId,
  selectedPlatform,
  layoutMode,
  globalZoom,
  showDispatchPanel,
  sidebarCollapsed = false,
  onToggleSidebar,
  testingAll,
  webviewPreloadUrl,
  dockedChromeIds = [],
  suppressDockedChrome = false,
  dockSyncTick = 0,
  onSetAccountDocked,
  onFocusAccount,
  onReloadFocused,
  onCloseAccount,
  onCloseAllAccounts,
  onSleepOtherAccounts,
  onSetAccountHomeUrl,
  onQuotaDetected,
  onNotify,
  onChangeLayout,
  onChangeGlobalZoom,
  onUpdateAccountZoom,
  onToggleDispatchPanel,
  onOpenOffice,
  onOpenGroupChat,
  onTestSingleAccount,
  onTestAllAccounts,
  onOpenCookie,
  onConfigureAccountProxy,
  onGoProxySettings,
  onChangeAccountConnMode,
  onUpdateAccountApiConfig,
  onUpdateProtocolMessages,
  onRegisterHandle
}) => {
  const [rects, setRects] = useState<Record<string, CardRect>>({});
  const [openDrop, setOpenDrop] = useState<'none' | 'arrange' | 'multi'>('none');
  const [autoChinese, setAutoChinese] = useState(true);
  const [multiScope, setMultiScope] = useState<'platform' | 'all'>('platform');
  const [gridScrollTick, setGridScrollTick] = useState(0);
  const scrollRafRef = useRef<number | null>(null);
  const topZRef = useRef(10);

  // 打开工作台下拉菜单（单屏/多屏、100%缩放等）时立即隐藏所有融合 Chrome 窗，彻底杜绝遮挡下拉菜单
  useEffect(() => {
    if (openDrop !== 'none') {
      window.aihub?.hideAllDockedChrome?.();
    }
  }, [openDrop]);

  // 按账号列表顺序排列已打开窗口（确保 1/2/3/4 号在多屏里始终整齐顺序排列）
  const openSet = new Set(openAccountIds);
  const openAccounts = accounts.filter((a) => openSet.has(a.id));

  const focusedAccount = accounts.find((a) => a.id === focusedAccountId);

  const getRect = (id: string, index: number): CardRect => {
    if (rects[id]) return rects[id];
    return {
      x: 20 + (index % 4) * 44,
      y: 16 + (index % 3) * 34,
      width: 520,
      height: 520,
      zIndex: 10 + index
    };
  };

  const bringToFront = (id: string, index: number) => {
    onFocusAccount(id);
    if (layoutMode !== 'free') return;
    topZRef.current += 1;
    const current = getRect(id, index);
    setRects((prev) => ({ ...prev, [id]: { ...current, zIndex: topZRef.current } }));
  };

  const isFloating = layoutMode === 'free';
  const isMultiTile = layoutMode !== 'tile-1' && layoutMode !== 'free';
  const activeSingleId =
    openAccounts.find((a) => a.id === focusedAccountId)?.id || openAccounts[openAccounts.length - 1]?.id || null;

  // 多屏模式下默认仅展示当前选中平台（避免把 17 个其他平台窗口全部挤在一起导致画面压扁错乱），并支持一键切回「全部窗口」
  const platformFilteredOpen = openAccounts.filter((a) => {
    if (!selectedPlatform || selectedPlatform === 'ALL') return true;
    if (selectedPlatform === 'SOCIAL_MATRIX') return a.category === 'social' && a.platform !== '谷歌邮箱';
    return a.platform === selectedPlatform;
  });
  const effectiveMultiAccounts =
    isMultiTile && multiScope === 'platform' && platformFilteredOpen.length > 0 ? platformFilteredOpen : openAccounts;
  const visibleIdSet = new Set(
    layoutMode === 'tile-1'
      ? activeSingleId
        ? [activeSingleId]
        : []
      : isMultiTile
        ? effectiveMultiAccounts.map((a) => a.id)
        : openAccounts.map((a) => a.id)
  );

  const getSmartGridStyle = (): React.CSSProperties | undefined => {
    if (isFloating) return undefined;
    const count = visibleIdSet.size;
    if (layoutMode === 'tile-1' || count <= 1) {
      return { gridTemplateColumns: '1fr', gridTemplateRows: '1fr', overflowY: 'hidden' };
    }
    if (layoutMode === 'tile-2') {
      if (count <= 2) {
        return { gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gridTemplateRows: '1fr', overflowY: 'hidden' };
      }
      if (count <= 4) {
        return { gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gridTemplateRows: 'repeat(2, minmax(0, 1fr))', overflowY: 'hidden' };
      }
      return { gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gridAutoRows: 'minmax(420px, 1fr)', overflowY: 'auto' };
    }
    if (layoutMode === 'tile-3') {
      const cols = Math.min(3, count);
      if (count <= 3) {
        return { gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gridTemplateRows: '1fr', overflowY: 'hidden' };
      }
      if (count <= 6) {
        return { gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gridTemplateRows: 'repeat(2, minmax(0, 1fr))', overflowY: 'hidden' };
      }
      return { gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gridAutoRows: 'minmax(400px, 1fr)', overflowY: 'auto' };
    }
    const cols = Math.min(2, count);
    if (count <= 4) {
      return { gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gridTemplateRows: 'repeat(2, minmax(0, 1fr))', overflowY: 'hidden' };
    }
    return { gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gridAutoRows: 'minmax(380px, 1fr)', overflowY: 'auto' };
  };

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0, width: '100%' }}>
      {/* 1:1 复刻原帖红框第二排工作台专属操控条 */}
      <div className="workspace-subbar">
        {/* 左侧状态与快捷控制 */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
          {onToggleSidebar && (
            <button
              className="mini-icon-btn"
              title={sidebarCollapsed ? '展开左侧账号列表' : '收起左侧账号列表，给右侧宽屏网页腾出 +254px 宽度'}
              onClick={onToggleSidebar}
              style={sidebarCollapsed ? { color: 'var(--accent)', background: 'var(--accent-soft)' } : undefined}
            >
              <PanelLeft size={13} />
            </button>
          )}
          <button
            className="mini-icon-btn"
            title="立即刷新当前聚焦窗口"
            disabled={!focusedAccount}
            onClick={() => onReloadFocused?.()}
          >
            <RefreshCw size={12} />
          </button>
          <button
            className="mini-icon-btn"
            title="关闭当前聚焦窗口"
            disabled={!focusedAccount}
            onClick={() => focusedAccount && onCloseAccount(focusedAccount.id)}
          >
            <X size={13} />
          </button>

          <span style={{ fontSize: 12, fontWeight: 700, whiteSpace: 'nowrap', maxWidth: 120, overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {focusedAccount ? focusedAccount.name : '未选择账号'}
          </span>

          {focusedAccount?.category === 'ai' && (
            <span
              className="pill-tag"
              style={{
                background: typeof focusedAccount.quotaPercent === 'number' ? 'var(--success-soft)' : 'var(--bg-panel-2)',
                color: typeof focusedAccount.quotaPercent === 'number' ? 'var(--success)' : 'var(--text-muted)',
                whiteSpace: 'nowrap'
              }}
              title={
                focusedAccount.quotaSyncedAt
                  ? `上次同步：${focusedAccount.quotaSyncedAt}${focusedAccount.quotaResetAt ? ` · ${focusedAccount.quotaResetAt}` : ''}`
                  : '在 Muse 网页左下角点「设置 → 通用」打开「使用情况」即可自动同步'
              }
            >
              {typeof focusedAccount.quotaPercent === 'number'
                ? `可用 ${focusedAccount.quotaPercent}%${focusedAccount.quotaRemaining ? ` · 剩余 ${focusedAccount.quotaRemaining}` : ''}`
                : '额度待同步'}
            </span>
          )}

          {/* 仅针对 AI 账号开放：⚡ 官方 API 协议直连 / 网页模式 真实切换胶囊 */}
          {focusedAccount?.category === 'ai' && (
            <div style={{ display: 'inline-flex', background: 'var(--bg-panel-2)', border: '1px solid var(--border)', borderRadius: 7, padding: 1 }}>
              <button
                onClick={() => onChangeAccountConnMode?.(focusedAccount.id, 'protocol')}
                style={{
                  border: 'none',
                  borderRadius: 5,
                  padding: '2px 7px',
                  fontSize: 10.5,
                  fontWeight: 700,
                  cursor: 'pointer',
                  background: focusedAccount.connMode === 'protocol' ? 'var(--bg-card)' : 'transparent',
                  color: focusedAccount.connMode === 'protocol' ? '#b45309' : 'var(--text-muted)'
                }}
                title="官方 API 协议直连对话窗（零内存、永不被谷歌拦截、群聊 100% 全自动收发）"
              >
                <Zap size={9} style={{ marginRight: 2 }} />
                协议
              </button>
              <button
                onClick={() => onChangeAccountConnMode?.(focusedAccount.id, 'web')}
                style={{
                  border: 'none',
                  borderRadius: 5,
                  padding: '2px 7px',
                  fontSize: 10.5,
                  fontWeight: 700,
                  cursor: 'pointer',
                  background: focusedAccount.connMode !== 'protocol' ? 'var(--bg-card)' : 'transparent',
                  color: focusedAccount.connMode !== 'protocol' ? 'var(--accent)' : 'var(--text-muted)'
                }}
                title="独立隔离浏览器网页交互模式"
              >
                网页
              </button>
            </div>
          )}

          <button
            className="pill-tag"
            style={{ cursor: 'pointer' }}
            onClick={() => (focusedAccount && onConfigureAccountProxy ? onConfigureAccountProxy(focusedAccount) : onGoProxySettings())}
            title="点击为当前聚焦窗口单独设置独立网络代理"
          >
            <Globe size={10} />
            {focusedAccount?.proxyUrl === 'direct://'
              ? '本地直连'
              : focusedAccount?.proxyUrl && focusedAccount.proxyUrl !== 'system://'
                ? '独立代理'
                : '系统代理'}
          </button>

          <button
            className="pill-tag"
            style={{
              cursor: 'pointer',
              color: focusedAccount?.ip ? 'var(--success)' : 'var(--accent-2)',
              background: focusedAccount?.ip ? 'var(--success-soft)' : 'var(--bg-panel-2)'
            }}
            onClick={() => focusedAccount && onTestSingleAccount(focusedAccount.id)}
            title="点击立即检测当前账号出口 IP 与延迟"
          >
            {focusedAccount?.ip ? `IP ${focusedAccount.ip} · ${focusedAccount.latency || 0}ms` : 'IP 未测'}
          </button>
        </div>

        {/* 右侧原帖快捷操作按钮（紧凑防裁切） */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 4, position: 'relative', flexShrink: 0 }}>
          <button
            className={`btn btn-sm ${autoChinese ? 'btn-primary' : ''}`}
            style={{ padding: '3px 7px', fontSize: 11 }}
            onClick={() => {
              setAutoChinese((v) => {
                const next = !v;
                window.aihub?.setAutoTranslateEnabled?.(next);
                return next;
              });
            }}
            title="全局全语言自动翻译开关：英/日/韩/俄/泰/阿/欧等100+语种零延迟秒翻简体中文；关闭即1毫秒还原原文"
          >
            <Languages size={11} /> {autoChinese ? '自动中文:开' : '自动中文:关'}
          </button>

          <button
            className={`btn btn-sm ${showDispatchPanel ? 'btn-primary' : ''}`}
            style={{ padding: '3px 7px', fontSize: 11 }}
            onClick={onToggleDispatchPanel}
            title="展开或收起右侧多号拆单控制台"
          >
            <PanelRight size={11} /> 面板
          </button>

          <button
            className="btn btn-sm"
            style={{ padding: '3px 7px', fontSize: 11, background: 'linear-gradient(135deg, #4f46e5, #7c3aed)', color: '#fff', border: 'none' }}
            onClick={onOpenOffice}
            title="打开 2D 机能办公室实时看板"
          >
            <Building2 size={11} /> 办公室
          </button>

          <button className="btn btn-sm" style={{ padding: '3px 7px', fontSize: 11 }} onClick={onTestAllAccounts} disabled={testingAll} title="一键全员并发测 IP">
            <Wifi size={11} color="#2563eb" /> {testingAll ? '测速' : '测IP'}
          </button>

          {/* 多屏时快捷切换：仅平铺当前平台 / 平铺全部已开窗口 */}
          {isMultiTile && platformFilteredOpen.length > 0 && platformFilteredOpen.length < openAccounts.length && (
            <button
              className="btn btn-sm"
              style={{
                padding: '3px 7px',
                fontSize: 11,
                background: multiScope === 'platform' ? 'var(--accent-soft)' : undefined,
                color: multiScope === 'platform' ? 'var(--accent)' : undefined,
                borderColor: multiScope === 'platform' ? 'var(--accent)' : undefined
              }}
              onClick={() => setMultiScope((s) => (s === 'platform' ? 'all' : 'platform'))}
              title="点击切换多屏显示范围：仅看当前平台同屏对比，或查看全部已开窗口（可滚轮上下翻看，不压扁）"
            >
              {multiScope === 'platform'
                ? `仅当前平台 (${platformFilteredOpen.length})`
                : `全部窗口 (${openAccounts.length})`}
            </button>
          )}

          {/* 排列窗口下拉 */}
          <div style={{ position: 'relative' }}>
            <button
              className="btn btn-sm"
              style={{ padding: '3px 7px', fontSize: 11 }}
              onClick={() => setOpenDrop((d) => (d === 'arrange' ? 'none' : 'arrange'))}
              title="默认单屏秒切，需要多窗口并排对比时在此手动开启多屏"
            >
              <Columns2 size={11} />
              {layoutMode === 'tile-1'
                ? '单屏'
                : layoutMode === 'tile-2'
                  ? '2屏'
                  : layoutMode === 'tile-3'
                    ? '3屏'
                    : layoutMode === 'tile-4'
                      ? '4屏'
                      : '自由窗'}
              <ChevronDown size={10} />
            </button>
            {openDrop === 'arrange' && (
              <div
                style={{
                  position: 'absolute',
                  right: 0,
                  top: 30,
                  width: 146,
                  background: 'var(--bg-card)',
                  border: '1px solid var(--border)',
                  borderRadius: 10,
                  padding: 5,
                  boxShadow: 'var(--shadow-lg)',
                  zIndex: 80,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 2
                }}
              >
                {(
                  [
                    { id: 'tile-1', label: '单屏切换 (默认)' },
                    { id: 'tile-2', label: '左右并排 (2屏)' },
                    { id: 'tile-3', label: '三列平铺 (3屏)' },
                    { id: 'tile-4', label: '四宫格 (2×2)' },
                    { id: 'free', label: '自由浮窗叠放' }
                  ] as { id: LayoutMode; label: string }[]
                ).map((item) => (
                  <button
                    key={item.id}
                    onClick={() => {
                      onChangeLayout(item.id);
                      setOpenDrop('none');
                    }}
                    style={{
                      border: 'none',
                      borderRadius: 6,
                      padding: '6px 8px',
                      textAlign: 'left',
                      fontSize: 11.5,
                      fontWeight: 600,
                      cursor: 'pointer',
                      background: layoutMode === item.id ? 'var(--accent-soft)' : 'transparent',
                      color: layoutMode === item.id ? 'var(--accent)' : 'var(--text-primary)'
                    }}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* 多屏缩放 & 全部休眠下拉 */}
          <div style={{ position: 'relative' }}>
            <button
              className="btn btn-sm"
              style={{ padding: '3px 7px', fontSize: 11 }}
              onClick={() => setOpenDrop((d) => (d === 'multi' ? 'none' : 'multi'))}
            >
              {Math.round(globalZoom * 100)}% <ChevronDown size={10} />
            </button>
            {openDrop === 'multi' && (
              <div
                style={{
                  position: 'absolute',
                  right: 0,
                  top: 30,
                  width: 148,
                  background: 'var(--bg-card)',
                  border: '1px solid var(--border)',
                  borderRadius: 10,
                  padding: 6,
                  boxShadow: 'var(--shadow-lg)',
                  zIndex: 80,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 3
                }}
              >
                <div style={{ fontSize: 10.5, color: 'var(--text-muted)', padding: '2px 6px' }}>全局页面缩放</div>
                {[1.0, 0.9, 0.8, 1.1].map((z) => (
                  <button
                    key={z}
                    onClick={() => {
                      onChangeGlobalZoom(z);
                      setOpenDrop('none');
                    }}
                    style={{
                      border: 'none',
                      borderRadius: 6,
                      padding: '5px 8px',
                      textAlign: 'left',
                      fontSize: 11.5,
                      fontWeight: 600,
                      cursor: 'pointer',
                      background: Math.abs(globalZoom - z) < 0.03 ? 'var(--accent-soft)' : 'transparent',
                      color: Math.abs(globalZoom - z) < 0.03 ? 'var(--accent)' : 'var(--text-primary)'
                    }}
                  >
                    {z === 1.0 ? '100% 原生高清' : `缩放 ${Math.round(z * 100)}%`}
                  </button>
                ))}
                <div style={{ height: 1, background: 'var(--border)', margin: '2px 0' }} />
                {onSleepOtherAccounts && openAccounts.length > 1 && (
                  <button
                    onClick={() => {
                      onSleepOtherAccounts();
                      setOpenDrop('none');
                    }}
                    style={{
                      border: 'none',
                      borderRadius: 6,
                      padding: '5px 8px',
                      textAlign: 'left',
                      fontSize: 11.5,
                      fontWeight: 600,
                      cursor: 'pointer',
                      background: 'transparent',
                      color: 'var(--accent)',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 5
                    }}
                  >
                    <Zap size={12} /> 仅留当前窗省内存
                  </button>
                )}
                <button
                  onClick={() => {
                    onCloseAllAccounts();
                    setOpenDrop('none');
                  }}
                  style={{
                    border: 'none',
                    borderRadius: 6,
                    padding: '5px 8px',
                    textAlign: 'left',
                    fontSize: 11.5,
                    fontWeight: 600,
                    cursor: 'pointer',
                    background: 'transparent',
                    color: 'var(--danger)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 5
                  }}
                >
                  <Moon size={12} /> 全部窗口休眠
                </button>
              </div>
            )}
          </div>

          <button className="btn btn-sm" style={{ padding: '3px 7px', fontSize: 11 }} onClick={onOpenGroupChat} title="同一条消息一键同步发给多个 AI 账号">
            <MessageSquareText size={11} color="var(--accent)" /> 群发
          </button>
        </div>
      </div>

      {openAccounts.length === 0 ? (
        <div
          style={{
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 12,
            color: 'var(--text-secondary)',
            paddingBottom: 60
          }}
        >
          <QianJiLogo size={64} />
          <div style={{ fontSize: 16, fontWeight: 800, color: 'var(--text-primary)' }}>
            所有成员目前都在工位摸鱼休眠中
          </div>
          <div style={{ fontSize: 12.5, maxWidth: 420, textAlign: 'center', lineHeight: 1.65 }}>
            先在最左侧点选平台（Muse / ChatGPT / DeepSeek / 自媒体矩阵等），再点对应账号即可秒开独立隔离窗口。
          </div>
        </div>
      ) : (
        <div
          className={isFloating ? 'workspace-free' : 'workspace-grid'}
          style={getSmartGridStyle()}
          onScroll={() => {
            if (scrollRafRef.current) return;
            scrollRafRef.current = requestAnimationFrame(() => {
              scrollRafRef.current = null;
              setGridScrollTick((t) => t + 1);
            });
          }}
        >
          {openAccounts.map((acc, idx) => (
            <IsolatedBrowserCard
              key={acc.id}
              account={acc}
              index={idx}
              focused={focusedAccountId === acc.id}
              hidden={!isFloating && !visibleIdSet.has(acc.id)}
              isFloating={isFloating}
              isMultiTile={isMultiTile}
              isDockedChrome={dockedChromeIds.includes(acc.id)}
              suppressDockedChrome={suppressDockedChrome || openDrop !== 'none' || isFloating}
              dockSyncTick={(dockSyncTick || 0) + gridScrollTick}
              onSetDockedChrome={(docked) => onSetAccountDocked?.(acc.id, docked)}
              onOpenInSingle={() => {
                onFocusAccount(acc.id);
                onChangeLayout('tile-1');
              }}
              zoom={acc.zoomFactor ?? globalZoom}
              autoChinese={autoChinese}
              rect={getRect(acc.id, idx)}
              webviewPreloadUrl={webviewPreloadUrl}
              onFocus={() => bringToFront(acc.id, idx)}
              onClose={() => onCloseAccount(acc.id)}
              onChangeZoom={(z) => onUpdateAccountZoom(acc.id, z)}
              onSetHomeUrl={(u) => onSetAccountHomeUrl?.(acc.id, u)}
              onQuotaDetected={(info) => onQuotaDetected?.(acc.id, info)}
              onNotify={onNotify}
              onOpenCookie={() => onOpenCookie(acc.id)}
              onConfigureProxy={() => onConfigureAccountProxy?.(acc)}
              onGoProxySettings={onGoProxySettings}
              onChangeConnMode={(mode) => onChangeAccountConnMode?.(acc.id, mode)}
              onUpdateApiConfig={(cfg) => onUpdateAccountApiConfig?.(acc.id, cfg)}
              onUpdateProtocolMessages={(msgs) => onUpdateProtocolMessages?.(acc.id, msgs)}
              onUpdateRect={(next) => {
                const cur = getRect(acc.id, idx);
                setRects((prev) => ({ ...prev, [acc.id]: { ...cur, ...next } }));
              }}
              onRegisterHandle={onRegisterHandle}
            />
          ))}
        </div>
      )}
    </div>
  );
};
