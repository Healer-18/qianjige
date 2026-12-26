#!/bin/bash
set -e
cd "$(dirname "$0")"

echo "=========================================="
echo "   AIHUB STUDIO · 一键生成 macOS 安装包 (.dmg)"
echo "=========================================="

export PATH="/opt/homebrew/bin:/usr/local/bin:$HOME/.nvm/versions/node/$(ls "$HOME/.nvm/versions/node" 2>/dev/null | tail -n 1)/bin:$PATH"

if ! command -v node >/dev/null 2>&1; then
  echo "❌ 请先安装 Node.js（https://nodejs.org 或 brew install node）"
  read -n 1 -s -r -p "按任意键退出..."
  exit 1
fi

chmod +x bin/sing-box-darwin-* 2>/dev/null || true
export ELECTRON_MIRROR="https://npmmirror.com/mirrors/electron/"

if [ ! -d "node_modules/electron-builder" ]; then
  echo "⏳ 正在安装打包工具与依赖..."
  npm install --no-audit --no-fund
  node node_modules/electron/install.js || true
fi

echo "📦 正在打包原生 AIHUB STUDIO.app 与 .dmg 安装镜像..."
npm run pack:mac

echo ""
echo "✅ 打包完成！已自动打开 release 文件夹，直接把 AIHUB STUDIO 拖进「应用程序」即可使用！"
open release
read -n 1 -s -r -p "按任意键关闭此窗口..."
