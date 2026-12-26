// 零阻塞轻量级防检测与中文优先预加载脚本（彻底移除同步 IPC，保证多窗口秒开秒刷新）
(() => {
  try {
    Object.defineProperty(navigator, 'webdriver', {
      get: () => undefined,
      configurable: true
    });
  } catch {}

  try {
    Object.defineProperty(navigator, 'language', {
      get: () => 'zh-CN',
      configurable: true
    });
    Object.defineProperty(navigator, 'languages', {
      get: () => Object.freeze(['zh-CN', 'zh', 'en']),
      configurable: true
    });
  } catch {}
})();
