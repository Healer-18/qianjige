// 千机阁 <webview> 沙箱全兼容预加载脚本（零相对 require，100% 适配 Electron 33 默认 sandbox:true！）
// 1. 深度防关联指纹注入（由主进程生成脚本直接下发）
// 2. 全语言（英/日/韩/俄/泰/阿/欧 100+ 语种）极速零延迟自动翻译引擎（内置 0ms 词典 + 50,000 持久化缓存）
// 3. 严谨实时未读消息与私信零延迟推送器（MutationObserver <180ms 即时同步，后台隐藏窗口同样实时生效）
// 4. Shift + 滚轮宽屏横向平移增强
(() => {
  let ipcRenderer = null;
  let webFrame = null;
  try {
    const electron = require('electron');
    ipcRenderer = electron.ipcRenderer;
    webFrame = electron.webFrame;
  } catch {}

  // 1) 防关联指纹注入（独立 try/catch，绝不阻塞翻译与未读监听）
  if (ipcRenderer && webFrame) {
    try {
      const payload = ipcRenderer.sendSync('fingerprint:get-self');
      const script = payload && typeof payload === 'object' ? payload.script : null;
      if (script) {
        webFrame.executeJavaScript(script).catch(() => {});
      }
    } catch {}
  }

  // 2) 零延迟全语言流式自动翻译引擎（完全内联，无相对 require）
  if (ipcRenderer) {
    try {
      (function () {
// 千机阁 v3 · 全语言（英/日/韩/俄/泰/阿/欧/东南亚等 100+ 语种）极速零延迟原生流式翻译引擎
// 直接运行于 <webview> 隔离预加载层（网页 JS 不可见、0 反爬痕迹、不走主渲染进程 executeJavaScript 中转）：
// 1. 内置 260+ 高频英/日/韩 UI 词典 + 页内记忆缓存：0.05ms 同步秒翻，React 重渲染零闪烁；
// 2. 全语言精准识别：完美覆盖韩文（含单字按钮）、日文假名与纯日文汉字（自动传 sl=ja）、俄/泰/阿/越/欧等全球脚本，绝不误伤原生中文站；
// 3. 视口首屏快车道 + 多路并发流式下发：视口内文字第一优先秒出，下拉隐藏菜单/滚动流/Shadow DOM/同源 iframe 并行补全；
// 4. DOMContentLoaded 0ms 即刻启动 + MutationObserver 30ms 微防抖 + 滚动节流 + SPA 路由监听；关闭开关 1ms 秒还原原文。

const SKIP_TAGS = new Set([
  'SCRIPT',
  'STYLE',
  'NOSCRIPT',
  'CODE',
  'PRE',
  'SVG',
  'MAT-ICON',
  'KBD',
  'SAMP',
  'VAR',
  'CANVAS',
  'VIDEO',
  'AUDIO'
]);

const BRAND_KEEP_RE =
  /^(Gemini|Muse|Claude|ChatGPT|DeepSeek|Grok|OpenAI|Meta|Kimi|YouTube|TikTok|Google|GitHub|X|USPS|UPS|FedEx|DHL|EMS|API|URL|IP|HTTP|HTTPS|JSON|PDF|ZIP|OK|AI|VIP|Pro|Plus|Max|HD|4K|8K|USD|JPY|KRW|EUR|GBP|CNY|RMB|FAQ|ID|SMS|QR|VPN|DNS|SDK|CSS|HTML|JS|TS|APP|PC|Mac|iOS|Android|Windows|Chrome|Edge|Safari|Amazon|eBay|Shopify|PayPal|Stripe|Naver|Kakao|Coupang|Line|Rakuten|Mercari|Pixiv|Yahoo|Instagram|Facebook|Twitter|Reddit|Discord|Telegram|WhatsApp|LinkedIn|Pinterest|Netflix|Spotify|Apple|Samsung|Sony|Nintendo)$/i;

const ICON_FONT_RE =
  /material|symbol|fontawesome|icomoon|codicon|lucide|glyph|remixicon|feather|octicon|bootstrap-icons|ionicons/i;
const ICON_CLASS_RE =
  /\b(material-icons|material-symbols|google-symbols|mat-icon|fa|fas|far|fab|fa-[a-z0-9-]+|bi-[a-z0-9-]+|ri-[a-z0-9-]+|glyphicon)\b/i;

const NATIVE_CN_HOSTS =
  /(^|\.)(douyin\.com|iesdouyin\.com|xiaohongshu\.com|bilibili\.com|zhihu\.com|baidu\.com|toutiao\.com|weibo\.com|taobao\.com|tmall\.com|jd\.com|qq\.com|weixin\.qq\.com|163\.com|sina\.com\.cn|sohu\.com|kimi\.moonshot\.cn|moonshot\.cn|doubao\.com|deepseek\.com|tongyi\.aliyun\.com|aliyun\.com|feishu\.cn|dingtalk\.com|1688\.com|pinduoduo\.com|meituan\.com|ctrip\.com|csdn\.net|juejin\.cn|gitee\.com)$/i;

const SKIP_AUTH_URL_RE =
  /accounts\.google\.com|auth\.meta\.com|appleid\.apple\.com|login\.microsoftonline\.com/i;

const JP_HOST_RE =
  /(\.jp$|\.co\.jp$|\.ne\.jp$|\.or\.jp$|(^|\.)(pixiv\.net|mercari\.com|ameblo\.jp|note\.com|nicovideo\.jp|rakuten\.co\.jp|yahoo\.co\.jp|amazon\.co\.jp|dmm\.co\.jp|dlsite\.com|booth\.pm|fanbox\.cc|tabelog\.com|zozo\.jp|qoo10\.jp|line\.me)$)/i;

const KR_HOST_RE =
  /(\.kr$|\.co\.kr$|(^|\.)(naver\.com|daum\.net|kakao\.com|coupang\.com|dcinside\.com|musinsa\.com|gmarket\.co\.kr|11st\.co\.kr|auction\.co\.kr|tmon\.co\.kr|wemakeprice\.com|oliveyoung\.co\.kr|baemin\.com|karrotmarket\.com|tistory\.com|velog\.io|fmkorea\.com|ruliweb\.com|inven\.co\.kr|zigbang\.com|danawa\.com)$)/i;

// 脚本检测正则（覆盖韩文/日文假名/俄文西里尔/阿拉伯/泰文/希伯来/希腊/印地等南亚/东南亚/越南及欧洲重音拉丁）
const RE_HANGUL = /[\uAC00-\uD7AF\u1100-\u11FF\u3130-\u318F]/;
const RE_KANA = /[\u3040-\u309F\u30A0-\u30FF\u31F0-\u31FF\uFF66-\uFF9D]/;
const RE_HAN = /[\u4E00-\u9FFF]/;
const RE_OTHER_NON_LATIN =
  /[\u0400-\u04FF\u0500-\u052F\u0590-\u05FF\u0600-\u06FF\u0750-\u077F\u0900-\u0D7F\u0E00-\u0E7F\u0E80-\u0EFF\u1000-\u109F\u10A0-\u10FF\u1200-\u137F\u1780-\u17FF\u0370-\u03FF\u0530-\u058F]/;
const RE_EXTENDED_LATIN = /[\u00C0-\u024F\u1E00-\u1EFF]/;

// 内置 0ms 高频英/日/韩 UI 词典（首访 0 毫秒、0 网络包即刻变中文！）
const INSTANT_DICT_RAW = {
  // === English UI ===
  home: '首页',
  search: '搜索',
  'sign in': '登录',
  'log in': '登录',
  login: '登录',
  'sign up': '注册',
  register: '注册',
  'log out': '退出登录',
  'sign out': '退出登录',
  logout: '退出登录',
  settings: '设置',
  setting: '设置',
  profile: '个人资料',
  account: '账号',
  accounts: '账号',
  messages: '消息',
  message: '消息',
  notifications: '通知',
  notification: '通知',
  explore: '探索',
  discover: '发现',
  following: '已关注',
  follow: '关注',
  followers: '粉丝',
  'for you': '为你推荐',
  'short dramas': '短剧',
  activity: '动态',
  company: '关于公司',
  'get coins': '获取金币',
  'get app': '下载应用',
  'auto scroll': '自动连播',
  trending: '热门趋势',
  popular: '热门',
  featured: '精选',
  recommended: '推荐',
  shop: '商店',
  store: '商店',
  orders: '订单',
  order: '订单',
  cart: '购物车',
  'shopping cart': '购物车',
  'add to cart': '加入购物车',
  'buy now': '立即购买',
  checkout: '去结算',
  categories: '分类',
  category: '分类',
  'coupon center': '领券中心',
  coupons: '优惠券',
  coupon: '优惠券',
  'free shipping': '免运费',
  'in stock': '有现货',
  'out of stock': '暂时缺货',
  'sold out': '已售罄',
  price: '价格',
  reviews: '评价',
  review: '评价',
  rating: '评分',
  'learn more': '了解更多',
  'read more': '阅读更多',
  'show more': '显示更多',
  'see more': '查看更多',
  'view more': '查看更多',
  'view all': '查看全部',
  'see all': '查看全部',
  more: '更多',
  all: '全部',
  reply: '回复',
  replies: '回复',
  share: '分享',
  like: '点赞',
  likes: '点赞',
  comment: '评论',
  comments: '评论',
  subscribe: '订阅',
  subscribed: '已订阅',
  subscriptions: '订阅内容',
  save: '保存',
  saved: '已保存',
  copy: '复制',
  copied: '已复制',
  edit: '编辑',
  delete: '删除',
  remove: '移除',
  cancel: '取消',
  confirm: '确认',
  submit: '提交',
  send: '发送',
  close: '关闭',
  next: '下一步',
  previous: '上一步',
  back: '返回',
  continue: '继续',
  done: '完成',
  apply: '应用',
  reset: '重置',
  refresh: '刷新',
  reload: '重新加载',
  menu: '菜单',
  help: '帮助',
  'help center': '帮助中心',
  support: '客户支持',
  'contact us': '联系我们',
  about: '关于',
  'about us': '关于我们',
  language: '语言',
  languages: '语言',
  privacy: '隐私',
  'privacy policy': '隐私政策',
  terms: '条款',
  'terms of service': '服务条款',
  download: '下载',
  downloads: '下载',
  upload: '上传',
  history: '历史记录',
  library: '媒体库',
  'watch later': '稍后观看',
  'liked videos': '赞过的视频',
  shorts: '短视频',
  live: '直播',
  music: '音乐',
  gaming: '游戏',
  news: '新闻',
  sports: '体育',
  podcasts: '播客',
  movies: '电影',
  track: '追踪',
  tracking: '追踪查询',
  tools: '工具',
  'quick tools': '快速工具',
  manage: '管理',
  overview: '概览',
  dashboard: '控制台',
  analytics: '数据分析',
  inbox: '收件箱',
  sent: '已发送',
  drafts: '草稿',
  spam: '垃圾邮件',
  trash: '回收站',
  starred: '已加星标',
  compose: '写邮件',
  primary: '主要',
  promotions: '推广',
  social: '社交',
  updates: '动态',
  upgrade: '升级',
  pricing: '价格方案',
  free: '免费',
  new: '最新',
  hot: '热门',
  sale: '促销',
  deals: '优惠',
  'today\'s deals': '今日特惠',
  filter: '筛选',
  filters: '筛选',
  sort: '排序',
  'sort by': '排序方式',
  'customer service': '客户服务',
  'my account': '我的账号',
  'my orders': '我的订单',
  wishlist: '心愿单',
  favorites: '收藏夹',
  bookmarks: '书签',
  post: '发帖',
  posts: '帖子',
  create: '创建',
  'new chat': '新对话',
  feedback: '反馈',
  report: '举报',
  block: '拉黑',
  mute: '静音',
  unfollow: '取消关注',
  loading: '加载中...',
  'loading...': '加载中...',

  // === 日本語 UI ===
  'ホーム': '首页',
  'トップ': '首页',
  '検索': '搜索',
  'さがす': '搜索',
  'ログイン': '登录',
  'サインイン': '登录',
  'ログアウト': '退出登录',
  '新規登録': '新用户注册',
  '会員登録': '会员注册',
  '無料登録': '免费注册',
  'マイページ': '个人中心',
  'アカウント': '账号',
  'プロフィール': '个人资料',
  '設定': '设置',
  'お知らせ': '通知公告',
  '通知': '通知',
  'メッセージ': '消息',
  'チャット': '聊天',
  'カート': '购物车',
  '買い物かご': '购物车',
  'カートに入れる': '加入购物车',
  '注文履歴': '订单记录',
  '購入履歴': '购买记录',
  'お気に入り': '收藏夹',
  'ほしい物リスト': '心愿单',
  'もっと見る': '查看更多',
  'すべて見る': '查看全部',
  '詳しく見る': '查看详情',
  '詳細を見る': '查看详情',
  '続きを読む': '阅读全文',
  '次へ': '下一页',
  '前へ': '上一页',
  '戻る': '返回',
  '閉じる': '关闭',
  'キャンセル': '取消',
  '確認': '确认',
  '送信': '发送',
  '投稿': '发布',
  '保存': '保存',
  '削除': '删除',
  '編集': '编辑',
  '共有': '分享',
  'シェア': '分享',
  '返信': '回复',
  'いいね': '点赞',
  'コメント': '评论',
  'フォロー': '关注',
  'フォローする': '关注',
  'フォロー中': '已关注',
  'フォロワー': '粉丝',
  'おすすめ': '推荐',
  'ランキング': '排行榜',
  '新着': '最新',
  '人気': '热门',
  'トレンド': '热门趋势',
  '無料': '免费',
  '送料無料': '免运费',
  '税込': '含税',
  '税抜': '不含税',
  '在庫あり': '有现货',
  '在庫なし': '暂无库存',
  '売り切れ': '已售罄',
  '購入する': '立即购买',
  '今すぐ購入': '立即购买',
  'レジに進む': '去结算',
  'ヘルプ': '帮助',
  'お問い合わせ': '联系我们',
  'メニュー': '菜单',
  'すべて': '全部',
  'カテゴリー': '分类',
  'カテゴリ': '分类',
  'クーポン': '优惠券',
  'ポイント': '积分',
  'ニュース': '新闻',
  '天気': '天气',
  'スポーツ': '体育',
  'ショッピング': '购物',
  '動画': '视频',
  '画像': '图片',
  '地図': '地图',
  'メール': '邮箱',
  '利用規約': '使用条款',
  'プライバシーポリシー': '隐私政策',
  '会社概要': '公司简介',
  '言語': '语言',
  '読み込み中...': '加载中...',

  // === 한국어 UI ===
  '홈': '首页',
  '검색': '搜索',
  '로그인': '登录',
  '로그아웃': '退出登录',
  '회원가입': '注册账号',
  '마이페이지': '个人中心',
  '내 정보': '我的信息',
  '계정': '账号',
  '프로필': '个人资料',
  '설정': '设置',
  '환경설정': '偏好设置',
  '알림': '通知',
  '메시지': '消息',
  '채팅': '聊天',
  '장바구니': '购物车',
  '장바구니 담기': '加入购物车',
  '주문내역': '订单记录',
  '주문배송': '订单物流',
  '주문/배송': '订单与物流',
  '배송조회': '物流查询',
  '찜': '收藏',
  '찜하기': '收藏',
  '즐겨찾기': '收藏夹',
  '좋아요': '点赞',
  '댓글': '评论',
  '답글': '回复',
  '공유': '分享',
  '공유하기': '分享',
  '더보기': '查看更多',
  '전체보기': '查看全部',
  '자세히 보기': '查看详情',
  '상세보기': '查看详情',
  '다음': '下一步',
  '이전': '上一步',
  '뒤로': '返回',
  '닫기': '关闭',
  '취소': '取消',
  '확인': '确认',
  '제출': '提交',
  '전송': '发送',
  '보내기': '发送',
  '저장': '保存',
  '삭제': '删除',
  '수정': '编辑',
  '편집': '编辑',
  '팔로우': '关注',
  '팔로잉': '已关注',
  '팔로워': '粉丝',
  '구독': '订阅',
  '구독중': '已订阅',
  '추천': '推荐',
  '인기': '热门',
  '최신': '最新',
  '랭킹': '排行榜',
  '베스트': '畅销榜',
  '무료': '免费',
  '무료배송': '免运费',
  '품절': '已售罄',
  '구매하기': '立即购买',
  '바로구매': '立即购买',
  '결제하기': '去结算',
  '도움말': '帮助',
  '고객센터': '客服中心',
  '문의하기': '联系我们',
  '메뉴': '菜单',
  '전체': '全部',
  '카테고리': '分类',
  '쿠폰': '优惠券',
  '포인트': '积分',
  '적립금': '积分余额',
  '뉴스': '新闻',
  '쇼핑': '购物',
  '지도': '地图',
  '카페': '社区',
  '블로그': '博客',
  '메일': '邮箱',
  '증권': '证券',
  '부동산': '房产',
  '웹툰': '漫画',
  '동영상': '视频',
  '이미지': '图片',
  '날씨': '天气',
  '스포츠': '体育',
  '연예': '娱乐',
  '이용약관': '使用条款',
  '개인정보처리방침': '隐私政策',
  '언어': '语言',
  '로딩중...': '加载中...'
};

const INSTANT_DICT = new Map();
for (const [k, v] of Object.entries(INSTANT_DICT_RAW)) {
  INSTANT_DICT.set(k.toLowerCase(), v);
}

function lookupInstantDict(norm) {
  if (!norm) return null;
  const hit = INSTANT_DICT.get(norm) || INSTANT_DICT.get(norm.toLowerCase());
  return hit || null;
}

function installWebviewTranslator(ipcRenderer) {
  if (globalThis.__qjPreloadTransInstalled) return;
  globalThis.__qjPreloadTransInstalled = true;

  let enabled = true;
  try {
    const initial = ipcRenderer.sendSync('system:getAutoTranslateEnabled');
    if (typeof initial === 'boolean') enabled = initial;
  } catch {}

  const doneMap = new WeakMap();
  const origMap = new WeakMap();
  const iconCache = new WeakMap();
  const pageMemCache = new Map(); // `${sl}\0${norm}` -> zhText
  const restoredNodes = new Set(); // weak tracking not iterable, keep bounded list for instant restore
  const trackedItems = [];
  const MAX_TRACKED = 6000;

  let applying = false;
  let running = false;
  let pendingRescan = false;
  let debounceTimer = null;
  let scrollTimer = null;
  let lastUrl = '';
  let cachedPageCtx = null;
  let cachedPageCtxAt = 0;

  function isSkippedPage() {
    const href = String(location.href || '');
    if (!href || href === 'about:blank' || href.startsWith('chrome-error://') || href.startsWith('data:')) return true;
    if (SKIP_AUTH_URL_RE.test(href)) return true;
    return false;
  }

  function detectPageContext(force = false) {
    const now = Date.now();
    const href = String(location.href || '');
    if (!force && cachedPageCtx && lastUrl === href && now - cachedPageCtxAt < 4000) {
      return cachedPageCtx;
    }
    lastUrl = href;
    cachedPageCtxAt = now;
    const host = (location.hostname || '').toLowerCase();
    const htmlLang = (document.documentElement?.lang || '').toLowerCase();
    const isNativeCnHost = NATIVE_CN_HOSTS.test(host);

    let isJapanesePage =
      htmlLang.startsWith('ja') || JP_HOST_RE.test(host);
    let isKoreanPage =
      htmlLang.startsWith('ko') || KR_HOST_RE.test(host);

    // 若域名与 lang 未明确标出，快速抽样页面前 1800 字符识别日/韩页
    if (!isJapanesePage && !isKoreanPage && document.body) {
      try {
        const sample = (document.body.innerText || '').slice(0, 1800);
        const kanaMatches = sample.match(/[\u3040-\u309F\u30A0-\u30FF]/g);
        if (kanaMatches && kanaMatches.length >= 4) isJapanesePage = true;
        const koMatches = sample.match(/[\uAC00-\uD7AF]/g);
        if (koMatches && koMatches.length >= 4) isKoreanPage = true;
      } catch {}
    }

    cachedPageCtx = { host, htmlLang, isNativeCnHost, isJapanesePage, isKoreanPage };
    return cachedPageCtx;
  }

  function isIconElement(el, forTextNode) {
    if (!el || el.nodeType !== 1) return false;
    if (forTextNode && iconCache.has(el)) return iconCache.get(el);
    let result = false;
    let cur = el;
    for (let d = 0; d < 3 && cur && cur.nodeType === 1; d++) {
      if (SKIP_TAGS.has(cur.tagName)) {
        result = true;
        break;
      }
      if (forTextNode && cur.tagName === 'TEXTAREA') {
        result = true;
        break;
      }
      if (cur.isContentEditable) {
        result = true;
        break;
      }
      if (cur.getAttribute('translate') === 'no' || cur.classList?.contains('notranslate')) {
        result = true;
        break;
      }
      const isLeaf = cur.children.length === 0;
      if (isLeaf) {
        if (cur.tagName === 'I' && (cur.className || cur.getAttribute('aria-hidden') === 'true')) {
          result = true;
          break;
        }
        const role = (cur.getAttribute('role') || '').toLowerCase();
        if (role === 'img') {
          result = true;
          break;
        }
        const cls = typeof cur.className === 'string' ? cur.className : '';
        if (cls && ICON_CLASS_RE.test(cls)) {
          result = true;
          break;
        }
      }
      if (d === 0) {
        try {
          const ff = getComputedStyle(cur).fontFamily || '';
          if (ICON_FONT_RE.test(ff)) {
            result = true;
            break;
          }
        } catch {}
      }
      cur = cur.parentElement;
    }
    if (forTextNode) iconCache.set(el, result);
    return result;
  }

  // 全语言检测：返回 null 表示无需翻译，否则返回推荐源语种 ('ko' | 'ja' | 'auto')
  function classifyText(s, ctx) {
    if (!s || s.length > 420) return null;
    if (/^[\d\s.,:%$¥€£₩₽฿+\-*/=<>()[\]{}|\\/~`'"!?;@#&^_·•—–…]+$/.test(s)) return null;
    if (/^(https?:\/\/|www\.|mailto:|@)/i.test(s)) return null;
    if (/^[\w.+-]+@[\w-]+\.[\w.-]+$/.test(s)) return null;
    if (/^[a-z0-9]+_[a-z0-9_]+$/.test(s)) return null;
    if (/^\d+(?:\.\d+)?\s*(?:px|em|rem|vh|vw|ms|s|m|h|d|w|mo|yr|k|m|b|kb|mb|gb|tb|fps|hz|ghz)$/i.test(s)) return null;
    if (BRAND_KEEP_RE.test(s)) return null;

    // 1. 韩文（哪怕 1 个韩文音节如「홈」「찜」也必须翻译！）
    if (RE_HANGUL.test(s)) return 'ko';

    // 2. 日文平假名 / 片假名（含汉字+假名混合句，哪怕 1 个假名也必须翻译！）
    if (RE_KANA.test(s)) return 'ja';

    // 3. 确认是日文站点/日文页时的纯汉字 UI 词条（如「注文履歴」「送料無料」「税込」「新規登録」「無料」「在庫あり」），显式按 sl=ja 精准转简体中文！
    if (ctx.isJapanesePage && RE_HAN.test(s) && s.length <= 120) {
      return 'ja';
    }

    // 4. 俄文/西里尔、阿拉伯/波斯、泰文、希伯来、希腊、印地/南亚、东南亚等全球非拉丁文字
    if (RE_OTHER_NON_LATIN.test(s)) return 'auto';

    // 5. 越南语、法/德/西/葡/意/波兰/土耳其等带变音符拉丁语
    if (RE_EXTENDED_LATIN.test(s) && s.length >= 2) return 'auto';

    // 6. 英文及常规拉丁字母
    const enMatches = s.match(/[A-Za-z]/g);
    const enCount = enMatches ? enMatches.length : 0;
    if (enCount < 2) return null;

    const zhMatches = s.match(/[\u4E00-\u9FFF]/g);
    const zhCount = zhMatches ? zhMatches.length : 0;
    if (zhCount > 0) {
      // 原生中文站不强翻短英文词；跨语言商品标题（如 TikTok Shop / Amazon 英文为主）照样全翻
      if (enCount >= 10 && enCount >= zhCount * 3) return 'auto';
      return null;
    }

    // 原生中文站上的纯短英文品牌/按钮谨慎跳过（超过 2 个单词或非全大写缩写才翻）
    if (ctx.isNativeCnHost && !/\s/.test(s) && s.length <= 10) {
      return null;
    }

    return 'auto';
  }

  function recordOriginal(item, origVal) {
    const keyObj = item.node || item.el;
    if (!keyObj) return;
    if (!origMap.has(keyObj)) {
      origMap.set(keyObj, origVal);
      if (trackedItems.length < MAX_TRACKED) {
        trackedItems.push(item);
      }
    }
  }

  function applySingleTarget(item, translated) {
    if (!translated) return;
    if (item.kind === 'text' && item.node) {
      recordOriginal(item, item.node.nodeValue || '');
      const nextVal = (item.lead || '') + translated + (item.trail || '');
      if (item.node.nodeValue !== nextVal) {
        item.node.nodeValue = nextVal;
      }
      doneMap.set(item.node, nextVal);
    } else if (item.kind === 'placeholder' && item.el) {
      recordOriginal(item, item.el.getAttribute('placeholder') || '');
      item.el.setAttribute('placeholder', translated);
      doneMap.set(item.el, 'ph:' + translated);
    } else if (item.kind === 'value' && item.el) {
      recordOriginal(item, item.el.value || '');
      item.el.value = translated;
      doneMap.set(item.el, 'val:' + translated);
    } else if (item.kind === 'option' && item.el) {
      recordOriginal(item, item.el.textContent || '');
      item.el.textContent = translated;
      doneMap.set(item.el, translated);
    }
  }

  function restoreAllOriginals() {
    applying = true;
    try {
      for (let i = 0; i < trackedItems.length; i++) {
        const item = trackedItems[i];
        const keyObj = item.node || item.el;
        if (!keyObj || !origMap.has(keyObj)) continue;
        const orig = origMap.get(keyObj);
        if (item.kind === 'text' && item.node) {
          item.node.nodeValue = orig;
          doneMap.delete(item.node);
        } else if (item.kind === 'placeholder' && item.el) {
          item.el.setAttribute('placeholder', orig);
          doneMap.delete(item.el);
        } else if (item.kind === 'value' && item.el) {
          item.el.value = orig;
          doneMap.delete(item.el);
        } else if (item.kind === 'option' && item.el) {
          item.el.textContent = orig;
          doneMap.delete(item.el);
        }
      }
    } catch {} finally {
      applying = false;
    }
  }

  async function runTranslatePass(forceRescan = false) {
    if (!enabled || isSkippedPage()) return;
    if (running) {
      pendingRescan = true;
      return;
    }
    const rootBody = document.body || document.documentElement;
    if (!rootBody) return;

    running = true;
    try {
      const ctx = detectPageContext(forceRescan);
      const vh = window.innerHeight || 900;
      const vw = window.innerWidth || 1400;

      // 3 级优先级队列：0=当前视口肉眼可见（第一秒优先） 1=屏下可见 2=悬停下拉/隐藏菜单
      // 按语种分桶（key = `${sl}\0${norm}`）避免日文纯汉字丢 sl=ja
      const tierKeys = [[], [], []];
      const groupByKey = new Map();
      const instantHits = [];
      let uniqueCount = 0;
      const MAX_UNIQUE = 720;
      let hasMore = false;

      const consider = (norm, target, parentEl) => {
        const sl = classifyText(norm, ctx);
        if (!sl) return;

        // 0ms 极速本地命中：先查本页已翻记忆缓存，再查内置 260+ 英/日/韩高频词典 —— 0 毫秒同步替换、零闪烁！
        const memKey = `${sl}\x00${norm}`;
        const memHit =
          pageMemCache.get(memKey) ||
          pageMemCache.get(`auto\x00${norm}`) ||
          lookupInstantDict(norm);
        if (memHit) {
          instantHits.push({ target, translated: memHit });
          return;
        }

        let grp = groupByKey.get(memKey);
        if (!grp) {
          if (uniqueCount >= MAX_UNIQUE) {
            hasMore = true;
            return;
          }
          uniqueCount += 1;
          let tier = 2;
          if (parentEl && parentEl.offsetParent !== null) {
            try {
              const r = parentEl.getBoundingClientRect();
              if (r.width > 0 && r.height > 0 && r.bottom >= -50 && r.top <= vh + 60 && r.right >= -50 && r.left <= vw + 50) {
                tier = 0;
              } else {
                tier = 1;
              }
            } catch {
              tier = 1;
            }
          }
          grp = { sl, norm, targets: [] };
          groupByKey.set(memKey, grp);
          tierKeys[tier].push(memKey);
        }
        grp.targets.push(target);
      };

      const scanRoot = (root) => {
        if (!root) return;
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        let node;
        while ((node = walker.nextNode())) {
          const parent = node.parentElement;
          if (!parent || isIconElement(parent, true)) continue;
          const orig = node.nodeValue || '';
          if (!forceRescan && doneMap.get(node) === orig) continue;
          const norm = orig.replace(/\s+/g, ' ').trim();
          if (!norm) continue;
          const lead = (orig.match(/^(\s*)/) || ['', ''])[1];
          const trail = (orig.match(/(\s*)$/) || ['', ''])[1];
          consider(norm, { kind: 'text', node, lead, trail }, parent);
        }

        const formEls = root.querySelectorAll(
          'input[placeholder], textarea[placeholder], input[type="submit"][value], input[type="button"][value], option'
        );
        for (let i = 0; i < formEls.length; i++) {
          const el = formEls[i];
          if (isIconElement(el, false)) continue;
          if (el.tagName === 'OPTION') {
            const orig = el.textContent || '';
            if (!forceRescan && doneMap.get(el) === orig) continue;
            const norm = orig.replace(/\s+/g, ' ').trim();
            if (norm) consider(norm, { kind: 'option', el }, null);
            continue;
          }
          const ph = (el.getAttribute('placeholder') || '').replace(/\s+/g, ' ').trim();
          if (ph && (forceRescan || doneMap.get(el) !== 'ph:' + ph)) {
            consider(ph, { kind: 'placeholder', el }, el);
          }
          if (el.tagName === 'INPUT' && (el.type === 'submit' || el.type === 'button')) {
            const val = (el.value || '').replace(/\s+/g, ' ').trim();
            if (val && (forceRescan || doneMap.get(el) !== 'val:' + val)) {
              consider(val, { kind: 'value', el }, el);
            }
          }
        }

        // 递归开放 Shadow DOM 与同源 iframe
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

      scanRoot(rootBody);

      // 1. 0ms 同步秒写所有缓存 & 内置词典命中项（肉眼零等待、React 重渲染零回闪！）
      if (instantHits.length > 0) {
        applying = true;
        try {
          for (let i = 0; i < instantHits.length; i++) {
            applySingleTarget(instantHits[i].target, instantHits[i].translated);
          }
        } finally {
          applying = false;
        }
      }

      // 同时翻译网页标题（方便多标签页辨识）
      try {
        const titleNorm = (document.title || '').replace(/\s+/g, ' ').trim();
        const titleSl = classifyText(titleNorm, ctx);
        if (titleSl && !pageMemCache.get(`title:${titleNorm}`)) {
          pageMemCache.set(`title:${titleNorm}`, '1');
          ipcRenderer
            .invoke('system:translateBatch', { texts: [titleNorm], to: 'zh-CN', sl: titleSl })
            .then((r) => {
              if (enabled && r?.ok && r.translated?.[0] && r.translated[0] !== titleNorm) {
                document.title = r.translated[0];
              }
            })
            .catch(() => {});
        }
      } catch {}

      const orderedKeys = tierKeys[0].concat(tierKeys[1], tierKeys[2]);
      if (orderedKeys.length === 0) return;

      // 2. 按「视口快车道（首批 28 条）+ 其余分块并行下发」组装任务队列，按 sl 分组不混语言
      const jobs = [];
      const packKeys = (keys, maxChunkSize) => {
        const bySl = new Map();
        for (const k of keys) {
          const g = groupByKey.get(k);
          if (!g) continue;
          let arr = bySl.get(g.sl);
          if (!arr) {
            arr = [];
            bySl.set(g.sl, arr);
          }
          arr.push(k);
        }
        for (const [sl, list] of bySl.entries()) {
          for (let i = 0; i < list.length; i += maxChunkSize) {
            jobs.push({ sl, keys: list.slice(i, i + maxChunkSize) });
          }
        }
      };

      // 视口前 32 条走超小快车道（极速 TTFB），剩余按每批 44 条多路并发（不再串行等待！）
      const expressCount = Math.min(orderedKeys.length, Math.max(24, Math.min(36, tierKeys[0].length || 28)));
      packKeys(orderedKeys.slice(0, expressCount), 32);
      if (orderedKeys.length > expressCount) {
        packKeys(orderedKeys.slice(expressCount), 44);
      }

      const executeJob = async (job) => {
        if (!enabled) return;
        const texts = job.keys.map((k) => groupByKey.get(k).norm);
        const res = await ipcRenderer.invoke('system:translateBatch', {
          texts,
          to: 'zh-CN',
          sl: job.sl
        });
        if (!enabled || !res?.ok || !Array.isArray(res.translated)) return;

        const applyNow = () => {
          applying = true;
          try {
            for (let i = 0; i < job.keys.length; i++) {
              const k = job.keys[i];
              const dst = (res.translated[i] || '').trim();
              const grp = groupByKey.get(k);
              if (!grp || !dst) continue;
              if (dst !== grp.norm) {
                pageMemCache.set(k, dst);
                if (pageMemCache.size > 8000) {
                  const firstK = pageMemCache.keys().next().value;
                  if (firstK) pageMemCache.delete(firstK);
                }
              }
              for (let j = 0; j < grp.targets.length; j++) {
                applySingleTarget(grp.targets[j], dst);
              }
            }
          } finally {
            applying = false;
          }
        };

        if (typeof requestAnimationFrame === 'function') {
          requestAnimationFrame(applyNow);
        } else {
          applyNow();
        }
      };

      // 3 路并发流式下发（视口快车道与屏下菜单同时发射、谁先回谁先渲染！）
      let jobIdx = 0;
      const CONC = Math.min(3, jobs.length);
      await Promise.all(
        Array.from({ length: CONC }, async () => {
          while (jobIdx < jobs.length) {
            const curJob = jobs[jobIdx++];
            try {
              await executeJob(curJob);
            } catch {}
          }
        })
      );

      if (hasMore) {
        pendingRescan = true;
      }
    } catch {} finally {
      running = false;
      if (pendingRescan && enabled) {
        pendingRescan = false;
        scheduleScan(45);
      }
    }
  }

  function scheduleScan(delayMs = 30, force = false) {
    if (!enabled) return;
    if (debounceTimer) clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      debounceTimer = null;
      runTranslatePass(force);
    }, delayMs);
  }

  function installObservers() {
    const target = document.body || document.documentElement;
    if (!target || typeof MutationObserver === 'undefined') return;
    const obs = new MutationObserver((mutations) => {
      if (!enabled || applying) return;
      let dirty = false;
      for (let i = 0; i < mutations.length; i++) {
        const m = mutations[i];
        if (m.type === 'childList' && m.addedNodes && m.addedNodes.length > 0) {
          dirty = true;
          break;
        }
        if (m.type === 'characterData') {
          const v = (m.target && m.target.nodeValue) || '';
          if (v && (RE_HANGUL.test(v) || RE_KANA.test(v) || RE_OTHER_NON_LATIN.test(v) || /[A-Za-z]{2,}/.test(v))) {
            dirty = true;
            break;
          }
        }
      }
      if (dirty) scheduleScan(30);
    });
    obs.observe(target, { childList: true, subtree: true, characterData: true });

    // 滚动懒加载（X/TikTok/YouTube/Naver 瀑布流）90ms 节流即时续翻
    window.addEventListener(
      'scroll',
      () => {
        if (!enabled || scrollTimer) return;
        scrollTimer = setTimeout(() => {
          scrollTimer = null;
          scheduleScan(20);
        }, 90);
      },
      { passive: true, capture: true }
    );

    // 监听 SPA 路由切换
    window.addEventListener('popstate', () => {
      cachedPageCtx = null;
      scheduleScan(50);
    });
    window.addEventListener('hashchange', () => {
      cachedPageCtx = null;
      scheduleScan(50);
    });
  }

  // 接收主渲染进程「自动中文:开/关」与「立即翻译」指令（0ms 响应，关掉即秒还原原文！）
  ipcRenderer.on('qianji:auto-translate', (_e, payload = {}) => {
    const nextEnabled = typeof payload.enabled === 'boolean' ? payload.enabled : enabled;
    enabled = nextEnabled;
    if (!enabled) {
      if (debounceTimer) clearTimeout(debounceTimer);
      restoreAllOriginals();
    } else {
      cachedPageCtx = null;
      scheduleScan(0, Boolean(payload.force));
    }
  });

  // 0ms 即刻启动：DOMContentLoaded 第一时间扫首屏（不等图片/脚本全加载！）
  if (document.readyState === 'loading') {
    window.addEventListener(
      'DOMContentLoaded',
      () => {
        installObservers();
        if (enabled) runTranslatePass(false);
      },
      { once: true }
    );
  } else {
    installObservers();
    if (enabled) runTranslatePass(false);
  }

  window.addEventListener('load', () => {
    if (enabled) scheduleScan(40);
  });
}


        installWebviewTranslator(ipcRenderer);
      })();
    } catch {}
  }

  // 3) 严谨实时未读消息与私信零延迟推送器
  if (ipcRenderer) {
    try {

  // 2b) 严谨实时未读消息与私信零延迟推送器（MutationObserver + <title> 监听，收到私信 <180ms 立刻推送至宿主点亮红点，后台隐藏窗口同样实时生效！）
  function installRealtimeUnreadWatcher(ipcRenderer) {
    if (globalThis.__qjUnreadWatcherInstalled) return;
    globalThis.__qjUnreadWatcherInstalled = true;

    const NON_CHAT_RE = /(谁看过我|看过我|访客|浏览|播放|点赞|赞过|喜欢|收藏|粉丝|关注|评论数|转发|分享|金币|钻石|会员|续费|积分|优惠券|领券|商品|购物车|订单|热搜|排名|等级|在线人数|views|likes|followers|following|subscribers|visitors|coins|cart|orders|功能上新)/i;
    const MSG_LABEL_RE = /(消息|私信|通知|聊天|收件箱|Inbox|Messages|Chat|DirectMessage|Activity)/i;
    const LOGIN_URL_RE = /\/login|\/sign[_-]?in|\/auth\/|accounts\.google\.com|auth\.meta\.com/i;

    let lastSig = '';
    let timer = null;

    const parseBadgeNum = (raw) => {
      const s = String(raw || '').trim();
      if (!s) return 0;
      const m = s.match(/^(\d{1,3})\+?$/);
      if (!m) return 0;
      const n = parseInt(m[1], 10);
      return !Number.isNaN(n) && n > 0 && n <= 999 ? n : 0;
    };

    const isReddishBadge = (el) => {
      try {
        const bg = getComputedStyle(el).backgroundColor || '';
        const m = bg.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/);
        if (!m) return false;
        const r = Number(m[1]), g = Number(m[2]), b = Number(m[3]);
        return r >= 185 && g <= 115 && b <= 125;
      } catch {
        return false;
      }
    };

    const scanUnreadNow = () => {
      try {
        const href = String(location.href || '').toLowerCase();
        if (!href || href === 'about:blank' || LOGIN_URL_RE.test(href)) return;
        const host = (location.hostname || '').toLowerCase();
        const vw = window.innerWidth || 1200;
        const vh = window.innerHeight || 800;

        let unreadCount = 0;
        let unreadPreview = '';

        // 1. 网页标题前缀未读数，如 "(2) 抖音"、"收件箱 (3) - Gmail"、"【3条新消息】"
        const title = String(document.title || '');
        const titleM =
          title.match(/^[\(（\[]\s*(\d{1,3})\+?\s*[\)）\]]/) ||
          title.match(/(?:收件箱|Inbox)\s*[\(（]\s*(\d{1,3})\+?\s*[\)）]/i) ||
          title.match(/(\d{1,3})\s*条(?:新|未读)消息/);
        if (titleM) {
          const tn = parseInt(titleM[1] || '0', 10);
          if (tn > unreadCount && tn <= 999) unreadCount = tn;
        }

        // 2. X / Twitter 私信与通知 aria-label
        if (host.includes('x.com') || host.includes('twitter.com')) {
          const els = document.querySelectorAll('[data-testid="AppTabBar_DirectMessage_Link"], [data-testid="AppTabBar_Notifications_Link"]');
          for (let i = 0; i < els.length; i++) {
            const al = els[i].getAttribute('aria-label') || '';
            const m = al.match(/(\d{1,3})\s*(?:unread|条未读)/i);
            if (m) unreadCount += parseInt(m[1], 10);
          }
        }

        // 3. TikTok 侧栏 Messages / Activity 真实红点
        if (host.includes('tiktok.com')) {
          const els = document.querySelectorAll('[data-e2e="nav-messages"], [data-e2e="nav-activity"], a[href*="/messages"]');
          let tkSum = 0;
          for (let i = 0; i < els.length; i++) {
            const subs = els[i].querySelectorAll('span, sup, div');
            for (let j = 0; j < subs.length; j++) {
              if (subs[j].children.length > 0) continue;
              const n = parseBadgeNum(subs[j].textContent);
              if (n > 0) { tkSum += n; break; }
            }
          }
          if (tkSum > unreadCount) unreadCount = tkSum;
        }

        // 4. 顶栏与左侧主导航「消息 / 私信 / 通知 / 聊天」图标上的真实未读数字角标（严格排除「谁看过我/访客/点赞/粉丝/金币」！）
        const navNodes = document.querySelectorAll(
          'header a, header button, header div, nav a, nav button, aside a, aside button, aside div, [class*="header"] div, [class*="side"] a, [class*="side"] div, [class*="nav"] div, [data-e2e*="message"], [data-e2e*="inbox"]'
        );
        let maxNavBadge = 0;
        let checked = 0;
        for (let i = 0; i < navNodes.length && checked < 520; i++) {
          const el = navNodes[i];
          const r = el.getBoundingClientRect();
          if (r.width < 18 || r.height < 16 || r.width > 220 || r.height > 96) continue;
          const inTopHeader = r.top >= 0 && r.top < 105 && r.left > vw * 0.50;
          const inLeftNav = r.left >= 0 && r.left < 240 && r.top >= 0 && r.top < vh;
          if (!inTopHeader && !inLeftNav) continue;
          checked++;

          const txt = (el.innerText || '').replace(/\s+/g, ' ').trim();
          if (!txt || txt.length > 26) continue;
          if (NON_CHAT_RE.test(txt)) continue;
          if (!MSG_LABEL_RE.test(txt)) continue;

          const subs = el.querySelectorAll('span, sup, em, i, div');
          for (let j = 0; j < subs.length; j++) {
            const sub = subs[j];
            if (sub.children.length > 0) continue;
            const n = parseBadgeNum(sub.textContent);
            if (n > 0) {
              const sr = sub.getBoundingClientRect();
              if (sr.width >= 8 && sr.width <= 46 && sr.height >= 10 && sr.height <= 32) {
                if (n > maxNavBadge) maxNavBadge = n;
              }
            }
          }
          const inlineM = txt.match(/(?:消息|私信|通知|聊天|收件箱|Messages|Inbox)\s*(\d{1,3})\+?$|^(\d{1,3})\+?\s*(?:消息|私信|通知|聊天|收件箱)/i);
          if (inlineM) {
            const n = parseInt(inlineM[1] || inlineM[2] || '0', 10);
            if (n > maxNavBadge && n <= 999) maxNavBadge = n;
          }
        }
        if (maxNavBadge > unreadCount) unreadCount = maxNavBadge;

        // 5. 聊天列表页（如 Soul /chat、抖音私信、小红书通知等）：严谨汇总每条对话行上的小红点数字（绝不统计「谁看过我 131」等非对话角标！）
        if (unreadCount === 0 && (host.includes('soulapp.cn') || /\/chat|\/messages|\/im\b/i.test(location.pathname))) {
          let rowSum = 0;
          const badgeEls = document.querySelectorAll('span, sup, div');
          let scanned = 0;
          for (let i = 0; i < badgeEls.length && scanned < 700; i++) {
            const el = badgeEls[i];
            if (el.children.length > 0) continue;
            const n = parseBadgeNum(el.textContent);
            if (n <= 0 || n > 99) continue;
            scanned++;
            const r = el.getBoundingClientRect();
            if (r.width < 12 || r.width > 40 || r.height < 12 || r.height > 28) continue;
            if (r.left > vw * 0.55) continue;
            if (!isReddishBadge(el)) continue;
            const ctxText = ((el.parentElement?.innerText || '') + ' ' + (el.parentElement?.parentElement?.innerText || '')).slice(0, 80);
            if (NON_CHAT_RE.test(ctxText)) continue;
            rowSum += n;
          }
          if (rowSum > unreadCount && rowSum <= 999) unreadCount = rowSum;
        }

        // 6. 抖音右上角实时弹出的新私信卡片（带「回复」按钮），即时抓发信人与内容摘要
        if (host.includes('douyin.com')) {
          const allBtns = document.querySelectorAll('button, div, span');
          for (let i = 0; i < allBtns.length; i++) {
            const b = allBtns[i];
            if ((b.textContent || '').trim() !== '回复') continue;
            const r = b.getBoundingClientRect();
            if (!(r.top > 40 && r.top < 260 && r.left > vw * 0.65 && r.width >= 24 && r.width <= 90)) continue;
            let card = b.parentElement;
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
              break;
            }
          }
        }

        try { window.__qjLatestUnread = { unreadCount, unreadPreview, watcherStatus: 'active', checkedAt: Date.now() }; } catch {}
        const sig = unreadCount + '|' + unreadPreview;
        if (sig !== lastSig) {
          lastSig = sig;
          ipcRenderer.sendToHost('qianji:unread', { unreadCount, unreadPreview, watcherStatus: 'active' });
        }
      } catch {}
    };

    const scheduleUnread = (ms = 160) => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        timer = null;
        scanUnreadNow();
      }, ms);
    };

    const start = () => {
      scanUnreadNow();
      try {
        const obs = new MutationObserver(() => scheduleUnread(160));
        if (document.body) obs.observe(document.body, { childList: true, subtree: true, characterData: true });
        const titleEl = document.querySelector('title');
        if (titleEl) {
          const tobs = new MutationObserver(() => scheduleUnread(80));
          tobs.observe(titleEl, { childList: true, subtree: true, characterData: true });
        }
      } catch {}
      setInterval(scanUnreadNow, 4000);
    };

    if (document.readyState === 'loading') {
      window.addEventListener('DOMContentLoaded', () => setTimeout(start, 350), { once: true });
    } else {
      setTimeout(start, 350);
    }
  }

      installRealtimeUnreadWatcher(ipcRenderer);
    } catch {}
  }

  // 4) Shift + 鼠标滚轮左右平移宽屏页面
  try {
    window.addEventListener(
      'wheel',
      (e) => {
        if (!e.shiftKey || !e.deltaY) return;
        const target = e.target;
        let scroller = target && target.nodeType === 1 ? target : null;
        while (scroller && scroller !== document.documentElement) {
          if (scroller.scrollWidth > scroller.clientWidth + 8) {
            scroller.scrollLeft += e.deltaY;
            e.preventDefault();
            return;
          }
          scroller = scroller.parentElement;
        }
        if (document.documentElement.scrollWidth > document.documentElement.clientWidth + 8) {
          window.scrollBy({ left: e.deltaY, top: 0 });
          e.preventDefault();
        }
      },
      { passive: false }
    );
    const ensureHorizontalScroll = () => {
      try {
        const doc = document.documentElement;
        const body = document.body;
        if (!doc || !body) return;
        const overflowed = Math.max(doc.scrollWidth, body.scrollWidth) > window.innerWidth + 16;
        if (overflowed) {
          if (getComputedStyle(body).overflowX === 'hidden') body.style.overflowX = 'auto';
          if (getComputedStyle(doc).overflowX === 'hidden') doc.style.overflowX = 'auto';
        }
      } catch {}
    };
    window.addEventListener('DOMContentLoaded', () => setTimeout(ensureHorizontalScroll, 600));
    window.addEventListener('resize', () => setTimeout(ensureHorizontalScroll, 200));
  } catch {}
})();
