<div align="center">

<img src="./assets/qianji-logo.png" width="128" height="128" alt="千机阁 Logo" />

# 千机阁 · QianJi Studio

**跨平台多 AI 账号隔离、代理分流、官方 API 双模对话与自媒体矩阵桌面工作台**

[![Latest Release](https://img.shields.io/badge/最新版本-v2.2.0-2563eb?style=flat-square)](https://github.com/Healer-18/qianjige-release/releases/latest)
[![Platform](https://img.shields.io/badge/平台-Windows%20(.zip%20%2F%20.exe)%20%7C%20macOS%20(arm64%20%2F%20x64)-e11d48?style=flat-square)](https://github.com/Healer-18/qianjige-release/releases/latest)
[![CI](https://img.shields.io/badge/CI-类型检查%20%2B%20冒烟测试%20%2B%20SHA--256-16a34a?style=flat-square)](./.github/workflows/ci.yml)
[![Security](https://img.shields.io/badge/安全边界-IPC分级%20%2B%20MCP双令牌%20%2B%20加密备份-0ea5e9?style=flat-square)](./docs/SECURITY-AND-IPC.md)
[![License](https://img.shields.io/badge/开源协议-MIT-f59e0b?style=flat-square)](./LICENSE)

[下载安装包 (Windows / macOS)](https://github.com/Healer-18/qianjige-release/releases/latest) · [界面预览](#界面实拍预览) · [功能与安全改进](#核心能力与-v220-安全改进) · [外部请求清单](#隐私、本地存储与外部网络请求清单) · [快速开始](#快速开始（源码运行与打包）) · [详细说明书](./docs/使用说明书.md)

</div>

---

## 仓库关系说明（请先看这里）

本项目采用**源码仓与发布仓分离**结构，版本统一以本仓库 `package.json` 为单一来源（当前 **`v2.2.0`**）：

| 仓库 | 用途 | 提交问题 / 下载 |
| :--- | :--- | :--- |
| **`Healer-18/qianjige`**（本仓） | 开源代码、CI 检查、构建工作流、安全文档与测试 | 源码协作、Bug 反馈与 PR 请在此提交 |
| **`Healer-18/qianjige-release`** | 官方安装包分发与软件内自动更新中心（仅含文档、截图、`version.json` 与双端安装包，不含源代码） | 普通用户下载安装请前往此处 |

---

## 下载最新正式版（v2.2.0）

> [!NOTE]
> **无损覆盖升级与自动更新提示**：软件会在启动后、后台每 30 分钟及窗口重新聚焦（距上次检测 ≥ 15 分钟）时自动检查更新并弹出升级提醒；覆盖安装会保留现有本地数据目录中的账号配置、登录状态与偏好设置（建议在重大升级前导出一次加密备份）。  
> **未签名说明**：当前社区版 Windows（`.exe` / `.zip`）与 macOS（`.dmg`）安装包暂未接入商业代码签名与 Apple 公证。安装前请核对来源为官方发布仓 `Healer-18/qianjige-release`；切勿忽略来历不明文件的系统安全警告。

| 适用系统 | 下载文件 | 说明 |
| :--- | :--- | :--- |
| **Windows 10 / 11（免安装压缩包）** | [QianJiGe-Win-2.2.0-x64.zip](https://github.com/Healer-18/qianjige-release/releases/download/v2.2.0/QianJiGe-Win-2.2.0-x64.zip) | 解压后运行 `千机阁.exe` |
| **Windows 10 / 11（标准安装版）** | [QianJiGe-Setup-2.2.0.exe](https://github.com/Healer-18/qianjige-release/releases/download/v2.2.0/QianJiGe-Setup-2.2.0.exe) | 含桌面快捷方式与安装向导 |
| **macOS Apple Silicon（M1~M4）** | [QianJiGe-Mac-2.2.0-arm64.dmg](https://github.com/Healer-18/qianjige-release/releases/download/v2.2.0/QianJiGe-Mac-2.2.0-arm64.dmg) | 拖入「应用程序」后运行 |
| **macOS Intel 芯片** | [QianJiGe-Mac-2.2.0-x64.dmg](https://github.com/Healer-18/qianjige-release/releases/download/v2.2.0/QianJiGe-Mac-2.2.0-x64.dmg) | 拖入「应用程序」后运行 |

---

## 界面实拍预览

> 以下截图来自 **千机阁 v2.1.8** 界面（纯净无隐私演示态；`v2.2.0` 主要为安全边界收紧、自动更新弹窗提醒与工程化加固，未改动整体视觉布局）。

### 工作台与 AI 官方 API 协议直连
![千机阁工作台与官方协议直连对话窗](./docs/screenshots/01-workspace.png)

### 液态玻璃暗夜风格与主题菜单（保留原 8 款 + 新增 6 款）
![千机阁暗夜液态玻璃与主题切换菜单](./docs/screenshots/05-liquid-dark.png)

<table>
  <tr>
    <td width="50%" align="center">
      <b>AI 专属群聊中心</b><br />
      <img src="./docs/screenshots/03-group-chat.png" alt="千机阁 AI 专属群聊中心" />
      <br /><sub>支持协议直连与网页账号同群协作 · 调用统计与重试记录</sub>
    </td>
    <td width="50%" align="center">
      <b>2D 赛博办公指挥中枢</b><br />
      <img src="./docs/screenshots/02-office-hub.png" alt="千机阁 2D 赛博办公指挥中枢" />
      <br /><sub>可视化展示账号在线状态、工位与代理节点</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <b>全局代理池 · sing-box &amp; Mihomo</b><br />
      <img src="./docs/screenshots/04-proxy-pool.png" alt="千机阁全局代理池与家宽雷达" />
      <br /><sub>SOCKS5 握手校验、端口映射与出口检测</sub>
    </td>
    <td width="50%" align="center">
      <b>内置使用说明书 &amp; 加密备份</b><br />
      <img src="./docs/screenshots/06-manual.png" alt="千机阁内置使用说明书" />
      <br /><sub>版本动态读取 · 支持可选 AES-256-GCM 加密备份</sub>
    </td>
  </tr>
</table>

---

## 核心能力与 v2.2.0 安全改进

| 模块 | 当前能力与适用条件 |
| :--- | :--- |
| **账号隔离与代理分流** | 基于 Electron 独立 `persist:` 分区隔离 Cookie、缓存与本地存储；支持单窗绑定 `HTTP / SOCKS5 / HTTPS`、内置 `sing-box` 多端口映射与 SOCKS5 握手校验（实际风控与封号结果取决于目标平台条款与网络质量）。 |
| **Chrome / Edge 融合登录** | 调用本机已安装的 Chrome 或 Edge 独立资料目录以改善 Google 账号登录兼容性；通过原子去重 `ensureLaunch`、单源授权窗复用与后台禁抢弹减少重复弹窗。 |
| **AI 协议直连与网页双模** | 针对 AI 账号提供官方 API 协议直连（Gemini / OpenAI / Anthropic / DeepSeek 等自备 Key）与网页模式切换，减少多网页实例的内存占用，并记录调用次数、失败次数与耗时。 |
| **自动更新推送弹窗（v2.2.0）** | 启动后、后台每 30 分钟及窗口聚焦（距上次 ≥ 15 分钟）自动查询 3 个更新源（`raw.githubusercontent.com`、`api.github.com`、`cdn.jsdelivr.net`），发现新版本主动弹窗提醒并在顶栏保留更新入口。 |
| **IPC 分级与 MCP 安全加固（v2.2.0）** | IPC 划分为 `readonly` / `account` / `system` 三级并校验调用方来源；MCP 仅监听 `127.0.0.1:17890`，令牌加密存储且状态接口不返回原文，区分只读（`qj_ro_`）与控制（`qj_rw_`）令牌，支持轮换/吊销与 `send_prompt` 默认禁自动发送；版本号统一读取 `package.json`。 |
| **内核哈希校验与工程化（v2.2.0）** | `sing-box` 与 `mihomo` 下载脚本及 CI 构建均强制校验官方 SHA-256（`scripts/kernel-checksums.mjs`）；提交 `package-lock.json` 并改用 `npm ci`；新增核心链路冒烟测试与提交级 `ci.yml`。 |
| **外部技能审查与诊断导出（v2.2.0）** | GitHub 技能导入限制域名与 256 KB 体积，先预览内容与风险提示再由用户确认启用；提供一键复制与导出脱敏诊断日志（自动过滤令牌、密钥、Cookie 与密码）。 |
| **网页翻译与实时未读监测** | 支持多语种网页自动翻译（含本地词典与受上限治理的缓存：`50,000` 条 / `12 MB` LRU）；未读监测依赖平台页面结构，通过 MutationObserver 及时上报并区分监测活跃状态（平台改版可能影响识别准确率）。 |

> 完整 IPC 权限表、MCP 工具说明与安全约束见 **[docs/SECURITY-AND-IPC.md](./docs/SECURITY-AND-IPC.md)**。

---

## 隐私、本地存储与外部网络请求清单

千机阁的账号配置、Cookie、笔记与群聊记录仅保存在本机用户数据目录（Windows：`%APPDATA%\aihub-studio`），不包含软件遥测上报。但启用以下功能时，软件会按需向对应外部地址发起请求：

| 功能 | 外部目标 | 发送内容 | 触发与控制 |
| :--- | :--- | :--- | :--- |
| 自动网页翻译 | `translate.googleapis.com`、`clients5.google.com` | 当前页面待翻译文本片段 | 开启「自动中文」或手动翻译时触发；可随时关闭 |
| IP 与纯净度检测 | `ipwho.is`、`ip-api.com` 及内置规则接口 | 当前测速出口 IP | 用户点击测速/检测或启用巡检时触发 |
| 代理订阅抓取 | 用户自行输入的订阅 URL | 标准 HTTP 请求头 | 仅在用户点击解析订阅时触发 |
| GitHub 技能导入 | `github.com`、`raw.githubusercontent.com` | 请求目标 `SKILL.md` 文件 | 仅在用户手动拉取并审查确认时触发 |
| 官方 API 协议直连 | 用户配置的 AI 官方接口 | 用户对话内容与自备 API Key | 仅在 AI 协议模式下主动发消息时触发 |
| 自动更新检测 | `raw.githubusercontent.com`、`api.github.com`、`cdn.jsdelivr.net` | 无个人数据，仅读取 `version.json` / Release 信息 | 启动、每 30 分钟及聚焦检查（支持跳过当前版本） |

**备份提醒**：导出备份支持设置口令进行 `scrypt + AES-256-GCM` 加密；未加密的 JSON 备份包含账号与代理配置，请妥善保管并勿上传至公开环境。

---

## 快速开始（源码运行与打包）

```bash
git clone https://github.com/Healer-18/qianjige.git
cd qianjige
npm ci

# （可选）下载并 SHA-256 校验内置 sing-box 内核
npm run setup:singbox

# 运行类型检查、核心冒烟测试与版本一致性校验
npx tsc --noEmit
npm test
npm run check:version

# 编译并启动
npm run build:start
```

- 打包 Windows 安装包：`npm run pack:win`
- 打包 macOS 安装包：`npm run pack:mac`

---

## 本地控制服务与扩展

千机阁内置本地 MCP 服务（`http://127.0.0.1:17890/mcp`），支持分级 Bearer 令牌（`qj_ro_` / `qj_rw_`）与 7 个工具（`list_accounts`、`get_singbox_status`、`list_groups`、`get_diagnostics`、`wake_account`、`switch_proxy`、`send_prompt`）。

> 如需额外通过 AI 远程操控本机电脑，可配合了解开源项目 **[MuseLink](https://github.com/Aenvo/MuseLink)**。

---

## 合规提示与开源协议

- 多账号管理、代理分流与浏览器指纹相关功能可能触及部分第三方平台服务条款限制；本工具仅用于合法合规的个人效率办公、开发调试与跨区测试用途，请自行遵守当地法律法规及目标平台条款。
- 本项目基于 **[MIT License](./LICENSE)** 开源。
