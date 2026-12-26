#!/bin/bash
set -e
cd "$(dirname "$0")"

echo "=========================================="
echo "   AIHUB STUDIO · macOS 启动器"
echo "=========================================="

# 确保常见 Homebrew / nvm 路径里的 Node.js 可被找到
export PATH="/opt/homebrew/bin:/usr/local/bin:$HOME/.nvm/versions/node/$(ls "$HOME/.nvm/versions/node" 2>/dev/null | tail -n 1)/bin:$PATH"

if ! command -v node >/dev/null 2>&1; then
  echo "❌ 未检测到 Node.js，请先安装 Node.js（https://nodejs.org 或运行 brew install node）"
  read -n 1 -s -r -p "按任意键退出..."
  exit 1
fi

# 给内置双架构 sing-box 内核赋可执行权限
chmod +x bin/sing-box-darwin-* 2>/dev/null || true

# 首次运行自动安装 macOS 版 Electron 与前端依赖
if [ ! -d "node_modules/electron/dist/Electron.app" ]; then
  echo "⏳ 首次启动正在安装 macOS 运行环境（约 1~2 分钟，仅需一次）..."
  export ELECTRON_MIRROR="https://npmmirror.com/mirrors/electron/"
  npm install --no-audit --no-fund
  node node_modules/electron/install.js || true
fi

# 如需重新构建前端界面
if [ ! -f "dist/index.html" ]; then
  echo "⏳ 正在构建界面资源..."
  npm run build
fi

echo "🚀 正在启动 AIHUB STUDIO..."
nohup ./node_modules/.bin/electron . >/dev/null 2>&1 &
sleep 1
exit 0
