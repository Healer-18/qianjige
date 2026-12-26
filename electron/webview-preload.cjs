// 零阻塞轻量级防检测、中文优先与宽屏水平滚动增强预加载脚本（彻底移除同步 IPC，保证多窗口秒开秒刷新）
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

  // 支持 Shift + 鼠标滚轮左右平移宽屏页面（如抖音创作者中心、B站创作中心等），并在页面内容超出窗口宽度时自动允许底部横向滚动条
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
