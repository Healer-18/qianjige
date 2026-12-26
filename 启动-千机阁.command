#!/bin/bash
set -e
cd "$(dirname "$0")"
echo "=========================================="
echo "  千机阁 (QianJi Studio) · macOS 启动器"
echo "=========================================="
xattr -cr . 2>/dev/null || true
chmod +x bin/sing-box-* 2>/dev/null || true
if ! command -v node >/dev/null 2>&1; then
  echo "[提示] 未检测到 Node.js，推荐直接前往 GitHub Releases 下载免配置 .dmg 安装包，"
  echo "       或先安装 Node.js (https://nodejs.org) 后再双击本启动器。"
  read -p "按回车键退出..."
  exit 1
fi
if [ ! -d "node_modules" ]; then
  echo "[千机阁] 首次启动正在安装依赖，请稍候..."
  npm install
fi
if [ ! -f "dist/index.html" ]; then
  echo "[千机阁] 正在编译界面..."
  npm run build
fi
npm start