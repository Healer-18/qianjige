// 防关联指纹注入 + 宽屏水平滚动增强预加载脚本
// 指纹由主进程按账号(partition)生成，这里每个页面只同步取一次（内存查表，微秒级），在页面脚本执行前注入主世界。
(() => {
  try {
    const { ipcRenderer, webFrame } = require('electron');
    const { buildInjectionScript } = require('./fingerprint.cjs');
    const fp = ipcRenderer.sendSync('fingerprint:get-self');
    if (fp) {
      webFrame.executeJavaScript(buildInjectionScript(fp)).catch(() => {});
    }
    // 零延迟全语言流式自动翻译引擎（英/日/韩/俄/泰/阿/欧等 100+ 语言 -> 简体中文，直连主进程持久化高速缓存）
    const { installWebviewTranslator } = require('./webview-translate.cjs');
    installWebviewTranslator(ipcRenderer);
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
