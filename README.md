<div align="center">

<img src="./assets/qianji-logo.png" width="128" height="128" alt="千机阁 Logo" />

# 千机阁 · QianJi Studio

**一人坐镇中枢，统御千军万马 · 跨平台多 AI 独立隔离分网、智能群聊协作与自媒体矩阵桌面工作室**

[![Platform](https://img.shields.io/badge/平台-Windows%20%7C%20macOS%20(Apple%20Silicon%20%26%20Intel)-e11d48?style=flat-square)](#快速开始)
[![Electron](https://img.shields.io/badge/架构-Electron%20%2B%20React%20%2B%20TypeScript-2563eb?style=flat-square)](#技术架构)
[![Proxy](https://img.shields.io/badge/代理内核-内置%20sing--box%20多端口独立分流-16a34a?style=flat-square)](#核心亮点)
[![License](https://img.shields.io/badge/开源协议-MIT-f59e0b?style=flat-square)](./LICENSE)
[![Stars](https://img.shields.io/github/stars/Healer-18/qianjige?style=flat-square)](https://github.com/Healer-18/qianjige/stargazers)

[界面实拍预览](#界面实拍预览) · [核心亮点](#核心亮点) · [功能全景](#功能全景) · [快速开始](#快速开始) · [本地控制服务](#本地控制服务与扩展) · [详细使用说明书](./docs/使用说明书.md) · [打包安装版](#打包正式安装包)

</div>

---

## 项目简介

**千机阁（QianJi Studio）** 是一款专为 AI 重度创作者、自媒体矩阵操盘手与一人团队打造的开源桌面级工作台。

它彻底解决了日常多账号操作中的四大痛点：
1. **串号与登录冲突**：每个账号拥有完全独立的 `Partition` 隔离沙箱（独立缓存、Cookie、本地存储、指纹与代理通道），同一平台可同时登录 6~50+ 个账号互不干扰。
2. **多窗口独立分网难**：既支持**单窗口 1 秒快捷独立配网**（直接给某个窗口绑定专属住宅 IP 或本地端口），又内置 **`sing-box` 多端口代理内核**，一条订阅链接即可在本地映射出几十个独立端口，真正实现「一号一国一 IP」。
3. **多 AI 协同割裂**：内置 **AI 专属对话群聊中心**，输入业务需求即可自动匹配最擅长的异构模型组合建群，支持 `@全体` / `@单成员`、4 种协作模式与**一键汇总各窗口最新回复**。
4. **管理混乱与额度不透明**：配备 **2D 机能办公室实时盯盘看板**、**Muse 官方真实额度 1 秒自动精准同步**、**6 模式创作工作台**、**全网页自动中文翻译**以及**本地 MCP 服务接口**。

---

## 界面实拍预览

> 以下截图均来自「千机阁 v2.0」纯净初始状态的真实桌面运行界面，直观展示核心工作流：

### 1. 多号独立隔离工作台（单屏保活瞬切 / 多屏自由扩展）
默认采用清爽的单屏保活瞬切模式（点左侧任意账号 0 毫秒切换且不刷新页面），需要对比时点右上角「单屏 ▾」即可展开 2/3/4 屏或自由浮窗；支持自动抓取登录账号真实头像与原设定名称。

![千机阁多号独立隔离工作台](./docs/screenshots/01-workspace.png)

### 2. 千机阁 · 赛博办公指挥中枢（全员入座 + 趣味摸鱼 / 打工状态剧场）
12 款「一人千面」定制赛博角色坐进专属电竞工位，自动上演 `🐟 偷偷摸鱼中`、`📱 偷偷刷抖音`、`🎮 切屏打游戏`、`📕 刷小红书` 等趣味日常与屏幕彩蛋；底部配备茶水间实时播报、360° 哨兵雷达与多国代理机房，单击摸鱼员工立即“老板抓包”唤醒开工。

![千机阁赛博办公指挥中枢](./docs/screenshots/02-office-hub.png)

### 3. AI 专属群聊中心（智能匹配模型建群 + 一键拉入豆包 / Kimi / 任意 AI）
按需求自动匹配最佳异构模型组成专属对话群，自动实时同步左侧所有新增 AI 与自定义网址；支持双击原地改群名、4 种协作模式、一键拉入豆包/Kimi/通义千问进群以及「一键汇总群成员回复」。

![千机阁AI专属群聊中心](./docs/screenshots/03-group-chat.png)

### 4. 全局代理池 & 内置 `sing-box` 多端口独立分流
支持国内网站默认本地直连、海外网站跟随系统代理或单窗口 1 秒独立配网；粘贴订阅链接即可启动内置 `sing-box` 内核，自动为每个海外账号映射不同国家的独立本地端口。

![千机阁全局代理池与sing-box内核](./docs/screenshots/04-proxy-pool.png)

### 5. 内置图文官方使用说明书 & 一键本地备份
软件自带高定图文版操作手册、3 步极速上手指引与快捷键速查表，并支持全部账号配置、代理池、群聊记录与笔记的一键导出与恢复。

![千机阁内置官方使用说明书](./docs/screenshots/05-manual.png)

---

## 核心亮点

| 能力模块 | 亮点说明 |
| :--- | :--- |
| **真·多号独立隔离沙箱** | 基于 Electron 独立 `persist:` 分区，每个窗口隔离 Cookie、缓存与会话，支持 Muse、ChatGPT、Grok、Claude、DeepSeek、Gemini、豆包、Kimi、谷歌邮箱、小红书、B站、抖音、X、YouTube、TikTok 等 17+ 预设平台，并支持**输入任意自定义网址自动拉取官网图标与标题**。 |
| **单窗口快捷配网 + 内置 `sing-box`** | 点击左侧账号地区、窗口顶栏盾牌或顶部状态栏即可为单个窗口独立换网（支持 `HTTP / SOCKS5 / HTTPS` 及 `IP:端口:账号:密码` 四段式静态 IP）；国内站点默认本地直连，海外站点默认跟随系统代理；粘贴订阅链接可一键启动内置 `sing-box` 映射多国独立端口。 |
| **Muse 官方真实额度精准同步** | 精准适配 Muse 官方「设置 → 通用 → 使用情况」面板，自动解析免费版可用百分比、额外剩余词元与周限额重置时间，绝不误扫聊天记录。 |
| **智能匹配模型 · AI 专属群聊** | 按你的任务需求（短视频脚本、编程架构、海外研报、矩阵拆单等）自动匹配模型组成独立对话群；支持双击改群名、并行讨论 / 评审流 / 接力流水线 / 指挥官按行拆单 4 种模式、一键唤醒全群窗口、一键拉取汇总全部回复，并可拆成独立窗口拖到副屏。 |
| **高清多屏浮窗 & 丝滑中文体验** | 100% 原生锐利高清缩放，1~4 屏智能平铺与自由浮窗无缝切换；内置**自动中文网页极速翻译**、**一键高清网页截图到剪贴板**、**子页覆盖层不丢滚动条**、以及跟随 Windows / macOS 深浅色外观自适应的高级主题系统。 |
| **2D 机能办公室 & 6 模式创作工作台** | 60fps 2D 办公室实时显示所有账号在线/休眠工位与 IP 延迟，支持拖拽排桌与单击秒切；创作工作台内置思维导图、长文图文、短视频脚本、产品方案、调研研报、自由画布 6 种模式。 |
| **本地 MCP 服务 & 一键迁移备份** | 内置本地 `HTTP + JSON-RPC 2.0` MCP 服务（`127.0.0.1:17890`），支持外部 AI 编程工具远程操控窗口与派发指令；支持全部数据一键导出/恢复 JSON 备份。 |

---

## 功能全景

- **工作台（Workspace）**：多号智能平铺 / 自由浮窗、单窗配网、自动中文翻译、一键截图、主控防撞车按行拆单控制台。
- **群聊（Group Chat Hub）**：按需智能匹配模型建群、独立群上下文保存、原地改群名、一键拉取各模型最新回答同屏对比。
- **2D 办公室 & 运行总览**：可视化实时盯盘工位卡片墙、延迟分级标签、批量并发测出口 IP。
- **协作 & 批次任务**：多 AI 接力/评审流水线、定时串行/并行自动派发任务队列。
- **代理池 & 审批风控台**：`sing-box` 订阅拉取与多端口映射、国内直连自动优化、WebRTC / 指纹 / 高延迟节点一键环境质检。
- **创作工作台 & 笔记本说明书**：6 模式可视化节点创作画布、内置图文版官方使用说明书与本地数据一键备份。
- **技能库（SKILL.md）& 效率工具箱**：自动扫描本机 `.gemini` / `.claude` / `.cursor` 技能文件，支持从 GitHub 拉取远程技能并一键装配给 AI 账号。

---

## 快速开始

### 环境要求
- **Node.js** `>= 18.0`（推荐 20 LTS 或更高版本）
- 操作系统：**Windows 10/11 (x64)** 或 **macOS 12+ (Apple Silicon M1~M4 / Intel x64)**

### 1. 克隆并安装依赖

```bash
git clone https://github.com/Healer-18/qianjige.git
cd qianjige
npm install
```

### 2. （可选）一键自动下载内置 `sing-box` 代理内核

> 如果你只需要单窗口绑定已有 HTTP/SOCKS5 代理或系统代理，可跳过此步；如需在「代理池」粘贴机场订阅链接直接开多国独立端口，请运行：

```bash
npm run setup:singbox
```

脚本会自动检测你的系统与芯片架构（Windows x64 / macOS arm64 / macOS amd64），从官方仓库下载对应版本的 `sing-box` 内核到 `bin/` 目录并自动赋予可执行权限。

### 3. 编译并启动「千机阁」

```bash
npm run build:start
```

- **Windows 快捷启动**：也可直接双击仓库根目录的 `无黑窗启动-千机阁.vbs`（无终端黑窗）或 `启动-千机阁.bat`。
- **macOS 快捷启动**：直接双击 `启动-千机阁.command`（首次运行若遇系统安全提示，右键点击 →「打开」即可）。

---

## 打包正式安装包

仓库内置 `electron-builder` 跨平台打包配置：

```bash
# 在 Windows 上打包 .exe 安装包与绿色免安装版（输出至 release/ 目录）
npm run pack:win

# 在 macOS 上打包 .dmg 安装包与 .zip 压缩包（输出至 release/ 目录）
npm run pack:mac
```

---

## 本地控制服务与扩展

千机阁自身内置轻量级本地 MCP 接口（`http://127.0.0.1:17890`），方便本机工具查询账号状态与派发指令。

> [!TIP]
> **如需使用本地控制服务**（通过 AI 远程操控本机电脑、执行本地自动化任务等），推荐搭配下载开源项目：**[MuseLink (https://github.com/Aenvo/MuseLink)](https://github.com/Aenvo/MuseLink)**。

---

## 详细使用说明

完整的分步图文级教程（含单窗口独立配网 3 大快捷入口、Muse 官方真实额度同步方法、快捷键速查表与常见问题排查），请参阅：

👉 **[《千机阁 · 详细使用说明书》](./docs/使用说明书.md)**

---

## 技术架构

```text
qianjige/
├── assets/                   # 品牌专属图标（qianji-logo.svg / .png / .ico）
├── docs/                     # 详细使用说明书
├── electron/
│   ├── main.cjs              # 主进程：独立 Partition、代理路由、MCP、翻译、截图、双端窗口适配
│   ├── preload.cjs           # 安全 IPC 预加载桥接层
│   ├── webview-preload.cjs   # 隔离窗口注入层（中文语言偏好与防自动化特征检测）
│   ├── singbox.cjs           # 内置 sing-box 多协议订阅解析与多端口并发调度器
│   ├── fingerprint.cjs       # 地区时区/语言防关联指纹映射与质检器
│   └── mcp-server.cjs        # 本地 JSON-RPC 2.0 MCP 服务（127.0.0.1:17890）
├── scripts/
│   └── download-singbox.mjs  # 跨平台 sing-box 官方内核一键下载脚本
├── skills/                   # 内置示例 SKILL.md 技能包
└── src/                      # React + TypeScript + Vite 前端全套 10 大业务模块
```

---

## 隐私与安全承诺

1. **100% 本地运行与存储**：你的所有账号 Cookie、缓存、代理节点、群聊记录、创作画布与笔记均仅保存在本机用户数据目录中，软件不包含任何数据上报或云端遥测代码。
2. **开源合规**：本仓库不含任何个人隐私数据、预设节点、账号凭据或闭源二进制文件；代理工具仅用于合法合规的个人网络开发与跨区测试用途，请严格遵守当地法律法规与各平台服务条款。

---

## English

**QianJi Studio** is an open-source desktop workspace for AI power users and multi-account creators: every account (Muse, ChatGPT, Grok, Claude, DeepSeek, Gemini, Douyin, Xiaohongshu, X, YouTube, TikTok and any custom site) runs in a fully isolated sandbox partition with its own cookies, cache and proxy route — log into 6–50+ accounts of the same platform side by side without conflicts. Built-in sing-box multi-port routing gives each window its own country/IP from one subscription link. An AI group-chat hub auto-matches heterogeneous models to your task, with one-click reply aggregation. 100% local storage, no telemetry. Electron + React + TypeScript, Windows & macOS.

```bash
git clone https://github.com/Healer-18/qianjige.git
cd qianjige && npm install && npm run build:start
```

## 开源协议

本项目基于 **[MIT License](./LICENSE)** 开源，欢迎 Star、Fork 与提交 Pull Request！

