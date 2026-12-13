# 应象（AI Infinite Canvas Workbench）

> 基于 [PRD.md](./PRD.md) 规格说明书与架构蓝图实现的本地优先、隐私掌控、专业级 AI 视觉创作桌面工作台。

---

## 🌟 核心特性落地情况

### 1. 启动大厅与多工程管理 (Project Dashboard)
- **多工程网格**：支持历史画布卡片、修改时间排序、节点数量统计与新建画布弹窗。
- **像素级坐标与视口自愈**：所有节点的 `(x, y)` 空间坐标、参数、连线拓扑、相机缩放与位置通过 Dexie/IndexedDB 500ms 防抖自动入库；桌面后端另行镜像到 SQLite。

### 2. 主交互界面 —— 无限画布 (Infinite Canvas)
- **视口自由漫游**：基于 `@xyflow/react`，支持空格/中键拖拽漫游平移、滚轮平滑缩放（10% ~ 500%）、自适应居中（Fit View）。
- **空间化文生图 (Spatial Generation)**：双击画布任意空白处或点击顶部工具栏原地生成生图框（Frame），支持实时参数调节、骨架屏流光与高清出图。
- **连线式演化动线 (Line-based Evolution)**：拖拽节点右侧锚点向外拉出贝塞尔连线，自动生成演化子节点，自动继承上游图作为图生图源图，形成可视化的血统树。
- **上下文感知浮动工具栏 (Context Toolbar)**：
  - 📂 **在文件夹中显示**：调用 Windows 原生 Shell 命令 `explorer.exe /select,"<path>"` 定位本地文件。
  - ✨ **一键抠图/透明通道**：前端 Canvas 智能色差平滑去除纯色背景，保留透明通道并即时回贴。
  - 🌿 **拉出演化节点**：一键右侧延展分支并自动连线。
  - 💬 **发送给 Agent**：一键将图像送入右侧助手，开启逆向 Prompt 与构图推演。
  - 📋 **复制/保存**：一键写入系统剪贴板或另存为本地 PNG。

### 3. 多模态 Agent 协同侧边栏 (Agent Sidecar)
- **唤起与自由拖拽**：右侧助手支持停靠与自由浮动、拖拽及四边四角 8 向缩放（约束范围 360×460 ~ 1280×1200），全局快捷键 **`Ctrl + J`**。
- **多模态看图**：支持本地拖拽/粘贴或从画布节点发送图片，Agent 具备逆向画风解析与光影推演能力。
- **格式化【提示词卡片】**：
  - 📋 **复制词条**：快速复制优化后的提示词；
  - 🚀 **填入画布联动**：
    - *情况 A（画布有选中图）*：自动从该图拉出贝塞尔连线并生成子节点填入提示词；
    - *情况 B（画布未选图）*：在当前画布相机正中央生成独立生图框并填入提示词。
- **MCP 原生服务**：
  - 本地 MCP stdio 服务与桥接模块保留在底层；当前侧边栏/设置界面不提供旧版 MCP 状态卡或配置面板。
  - 不要将保留底层服务误解为当前界面提供了 MCP 管理入口。
- **历史图库侧栏**：图库位于画布顶栏左侧，点击从左侧弹出三列缩略图；支持搜索、星标、预览、下载、拖拽图片至画布，以及确认后单张/批量删除当前工程中的图片引用。
- **区域标注与局部生成**：独立大弹窗提供可隔离操作的笔刷尺寸、白/冷灰/银灰/琥珀颜色、橡皮擦、逐笔撤回与重做。确认后创建标注节点但不自动生图；填写提示词后手动生成，可通过云端 `/images/edits` 或 ComfyUI 蒙版工作流针对区域生成。
- **中断生图**：生成中的节点提供“中断生成”；请求取消后会停止后续状态更新，ComfyUI 会尝试停止当前任务。
- **多会话管理**：多历史会话无缝切换与持久化存储。

### 4. 个性化换肤与系统设置 (Theming & Settings)
- **毛玻璃与壁纸换肤**：内置多款预设壁纸，支持用户本地上传任意图片作为壁纸。
- **实时质感滑块**：
  - 背景模糊度调节（Blur: 0px ~ 40px）
  - 暗色半透明蒙版浓度调节（Overlay Opacity: 20% ~ 95%）
- **本地密钥保险箱**：OpenAI、Claude、DeepSeek、第三方中转聚合 Base URL 与 API Key 本地安全加密存储。
- **本地服务仿真**：ComfyUI 不在线时可用内置样图检查画布流程，结果会明确标记为仿真。ComfyUI 和 SD-WebUI / Forge 也可使用不加载模型的本地 HTTP 模拟器测试请求与回填。参见 [本地 AI 功能审计与无模型测试指南](./LOCAL_AI_TESTING.md)。

---

### 5. 桌面卡顿与图片存储性能修复（1.1.3）

- 拖动节点时稳定选中节点订阅，避免每个指针事件都重建选择列表和无关工具栏；智能对齐直接扫描节点并减少逐帧临时对象。
- 平移/缩放只增量保存视口元数据，不再每次把完整节点图重写到 IndexedDB 与 SQLite；生图阶段进度仅更新内存，完成后再保存。
- 当前图片若与已有输出文件 SHA-256 完全匹配，则将重复 Base64 结果/变体迁移为文件 URL并清理对应缓存；不同图像或缺失文件保持原样。大图使用异步解码与懒加载。
- 保留原窗口和工具栏 UI；窄窗工具栏按控件自然宽度缩放，不缩放画布节点和整屏界面。
- 桌面端保留 Windows 原生标题栏和窗口边框，工程大厅恢复原有网格布局。
- 大厅升级时只清理三个已知内置示例工程；个人工程保留。参考图最多两张，按图一/图二顺序进入云端图片编辑或 ComfyUI 工作流。
- 历史图库可以筛选本画布、其他画布或所有画布；反推节点同时提供英文提示词及中文译本。
- 设置中的版本检查读取 HTTPS JSON 清单并由用户确认下载；安装更新需要运行新版安装器，不会静默替换现有安装。

### 6. 桌面端 Blob 资产与轻量预览（1.1.4–1.1.6）

产品名称为 **应象**。版本 1.1.6 沿用既有 Electron 应用 ID，并继续使用 %APPDATA%\AI Infinite Canvas 用户数据目录，覆盖升级后保留原工程、SQLite、密钥和 IndexedDB。

- Electron 现在与 Web 共用 IndexedDB Blob 资产库：节点/参考图/变体用轻量 `web-image://` 引用，原图按需读取，普通画布、图库和工程卡片只请求最长边不超过 1024px 的预览。
- 旧桌面工程打开时会把可迁移的 Data URI 安全转成 Blob 资产；成功后更新 IndexedDB 和 SQLite 镜像。存储失败时保留在内存中的图片并暂停工程/SQLite 同步，不把大 Data URI 回退写入工程。
- 桌面生成结果的 `/outputs/` 原图继续以用户输出目录中的文件为准；IndexedDB 只留预览 Blob 与文件 URL，不复制第二份大原图。导出或图像处理等明确的原图操作仍可读取完整文件。

### 7. 本地 SQLite 空间回收（1.1.7）

- 旧版曾把整张图片 Base64 写入 `nodes.data_json`。迁移为 `web-image://` / `/outputs/` 轻量引用后，数据库里的空闲页只会进入 freelist，SQLite 物理文件不会自己缩小：实际上曾出现 41.45 MB 文件里 41.39 MB 是空闲页、有效数据仅 0.06 MB 的情况。
- 1.1.7 在启动时按阈值（空闲页 ≥ 8 MB 且占比 ≥ 25%）自动执行一次 VACUUM 自愈，并把数据库切换为 `auto_vacuum=INCREMENTAL`；此后每次同步只做受限增量回收（最多 256 页、60 秒节流），避免自动保存造成文件持续膨胀。
- 设置 →「本地单文件 SQLite 数据库」显示可回收空间，并提供「回收磁盘空间」按钮手动触发；回收前数据不受影响，回收只重排页，不删除任何工程、节点或图片。

### 8. 开屏动画、品牌标记与壁纸取景（1.2.0）

- 启动开屏（`src/components/common/SplashScreen.tsx` + `src/splash.css`）复刻线稿样片的节奏：圆点弹跳落定 → 线条向右延伸、镜头延迟跟随 → 线条贯穿画面且圆点收束融入 → Logo 轮廓自中线向上下绘制 → 上下纸面拉开露出大厅。总时长 5.65 秒，比样片放慢了结尾拉开节奏；任意键/点击可跳过，`prefers-reduced-motion` 下直接跳过。
- 品牌标记统一为 `BrandMark`（`src/components/common/BrandMark.tsx`），大厅头部与开屏共用同一组路径；开屏使用描边（`fill: none` + `stroke-dashoffset`）逐段绘制轮廓。favicon 换成 `public/brand-mark.svg`，Windows 安装包图标 `icon.ico` 换成新标记的多尺寸 ICO。
- 壁纸改为「先裁切再应用」：上传静态图直接进入裁切，裁切框默认按当前窗口比例取景，应用后仍可在设置里点「重新裁切」调整；移除了「背景遮罩」滑块，不再靠压低亮度来保证可读性。背景模糊度（0–40px）保留。
- 连通性测试按钮在探测期间不再旋转图标，改为高光沿按钮从左往右循环流动（`.sweep-button`）。

---

## 🚀 启动与运行指南

### 1. 启动 Web 开发预览服务
```bash
npm.cmd run dev
```
打开浏览器访问 [http://localhost:5173](http://localhost:5173) 即可体验完整无限画布、Agent 联动与换肤。

### 2. 生产构建打包
```bash
npm.cmd run build
```

### 3. 公网部署的 API 代理 allowlist
生产服务器默认允许 OpenAI、Anthropic、DeepSeek、SiliconFlow、OpenRouter，以及当前配置的 `www.sub-coco.com`，目标主机必须解析到公网 IP。其他自定义供应商可在 Node 服务部署环境中通过 `AI_PROXY_ALLOWED_HOSTS` 追加主机名；白名单按主机名匹配，不限制该主机使用的 API 端口，URL 中的自定义端口会原样转发。网页端不能自行扩展代理白名单；追加后重启/重新部署服务。不要加入环回地址、内网地址或通配符。

桌面开发服务仅绑定 `127.0.0.1`；原生文件、MCP 与本地 Agent 接口只接受本机同源请求。公网生产服务器不会启用旧版未鉴权协同 WebSocket；只有完成下方身份认证与房间令牌配置后才会开放协同。 API Base URL 中的 `:端口` 会保留并用于上游请求；若连通测试显示 `CERT_REVOKED`，需要服务商修复 TLS 证书，客户端不会关闭证书校验。

### 4. Windows 桌面客户端

- 本机开发运行：`npm.cmd run desktop`（构建前端和本地 Node 服务后启动 Electron 客户端）
- 只构建未安装目录：`npm.cmd run desktop:dir`
- 生成可分发的 Windows 安装程序：`npm.cmd run desktop:package`
- 验证已打包客户端：`npm.cmd run smoke:desktop`
- 安装包和 `latest.json` 更新清单发布到 `D:\Apps\应象-安装包`。桌面版 1.8.0 起可以从设置中检查、校验并启动安装器更新。发布与托管说明见 [UPDATE_DISTRIBUTION.md](./UPDATE_DISTRIBUTION.md)。
- 当前工作区后续重打包的 Windows x64 安装包 SHA-256 记录在 HANDOFF.md 最新补充中；安装器未签名。
- 交付前已运行全量测试、生产构建、Electron 安装器构建及打包版 smoke；测试数据和输出路径均使用隔离临时目录。

安装程序包含 Electron 桌面运行时、前端和本地 Node 后端；接收方无需另外安装 Node.js、npm、Edge 或 Chrome。安装后数据保存在该 Windows 用户的应用数据目录，图片默认写入该用户的 D 盘输出目录（D 盘不可用时回退至用户 Documents、运行目录或系统临时目录）。

默认 `desktop:package` 构建不签名，Windows 首次运行可能会显示发布者验证或 SmartScreen 提示；公开发行时可通过受保护的 Authenticode PFX 配置，改用 `desktop:package:signed` 强制签名。

应用源码改动不会自动进入已安装的客户端。重新执行 `npm.cmd run desktop:package` 后，直接运行新安装器覆盖升级即可；不要先卸载，工程数据库、设置和输出目录会保留。给其他用户更新时，可发布新版安装器并更新 HTTPS manifest 中的版本号、下载地址与说明。

真实云端生图仍需用户自行填写其图像服务 API Key / Base URL，或自行运行并配置 ComfyUI。灵感助手如选择 CodeBuddy CLI，也需要在同一 Windows 账户安装并登录 CodeBuddy CLI；该 CLI 与桌面安装包分开提供。


### 安装包签名（可选；公开发布推荐）

- `npm.cmd run desktop:package` 保留未签名构建，便于本地开发与验收。
- 配置 Windows Authenticode PFX 后，使用强制签名命令 `npm.cmd run desktop:package:signed`；缺少可用证书或签名失败时构建会失败，不会误产出“已签名”版本。
- PowerShell 示例（密码通过安全提示输入，不要写入仓库或命令行历史）：

```powershell
$env:WIN_CSC_LINK = (Resolve-Path .\release-cert.pfx).Path
$securePassword = Read-Host 'PFX password' -AsSecureString
$env:WIN_CSC_KEY_PASSWORD = [System.Net.NetworkCredential]::new('', $securePassword).Password
npm.cmd run desktop:package:signed
Remove-Item Env:WIN_CSC_LINK
Remove-Item Env:WIN_CSC_KEY_PASSWORD
```

CI 中请将证书与密码放入受保护的 secrets，并仅在可信发布流水线注入。构建后用 `Get-AuthenticodeSignature .\release\应象-1.6.3-x64-Setup.exe` 确认状态和签名者；当前工作环境没有可用的代码签名证书。

### 全新账户安装、升级与卸载验收

该验收会实际运行 NSIS 安装器和卸载器，并在当前 Windows 用户的 `%APPDATA%`、注册表、开始菜单/桌面快捷方式与输出目录中写入测试数据。**只能在全新的、可丢弃的 Windows 账户中运行**；脚本会在检测到既有安装、应用进程或 `%APPDATA%\AI Infinite Canvas` 时拒绝执行。验收完成后，脚本有意保留 SQLite 与工程测试数据以便确认卸载保留策略；删除此测试账户即可清理。不要在含有真实项目数据的账户运行。

先确保旧版与新版安装程序都在 `release/`，然后在那个全新账户中执行：

```powershell
npm.cmd run smoke:desktop:lifecycle -- `
  --previous .\release\应象-1.1.7-x64-Setup.exe `
  --current .\release\应象-1.6.3-x64-Setup.exe
```

脚本会在 `%TEMP%` 下创建唯一隔离安装目录，安装 `--previous` 指定的旧版、写入 SQLite 测试工程和输出 marker，再升级到 `--current` 指定的新版并验证用户数据保留；随后卸载、重装并再次复验，同时检查开始菜单与桌面快捷方式已移除。此验收应在干净、可丢弃的 Windows 用户/VM 中执行，不替代人工 UI 检查。
### 5. Windows 桌面更新与版本检查

- 在工作区改完源码后，已经安装的程序不会自动变化。运行 `npm.cmd run desktop:package` 生成新版安装器，然后**直接运行新版安装器覆盖升级**；不需要先卸载，项目数据库、设置和图片目录会保留在原位置。
- 若构建环境的安全策略不允许清空 `release/win-unpacked`，可改用独立输出目录：`npx electron-builder --win nsis --config.directories.output=release-build`，再把 `release-build/应象-<版本>-x64-Setup.exe` 复制回 `release/`。
- 打包后的无头冒烟在受限环境需要清除 `ELECTRON_RUN_AS_NODE` 并追加 Electron 开关：
  `$env:AI_CANVAS_SMOKE_EXTRA_ARGS="--no-sandbox --disable-gpu"; Remove-Item Env:ELECTRON_RUN_AS_NODE -ErrorAction SilentlyContinue; npm.cmd run smoke:desktop`。用 `AI_CANVAS_DESKTOP_APP_DIR` 可指向非默认打包目录。
- 当前版本的发行包为 `release/应象-1.6.3-x64-Setup.exe`。给他人更新时，把新版安装器放到自己的 HTTPS 下载站或受控文件分享位置，再把下载地址提供给接收者。
- 设置 →「版本与更新」可配置 HTTPS JSON 更新清单；按钮会对比版本并打开安装包下载地址，**不会静默下载或安装**。清单结构示例：

```json
{
  "version": "1.6.3",
  "downloadUrl": "https://downloads.example.com/应象-1.6.3-x64-Setup.exe",
  "releaseNotes": "更新说明"
}
```

### 6. Web 端开发与部署

**本地查看：**

```powershell
npm.cmd run dev
```

在浏览器打开 `http://localhost:5173`。Web 与 Electron 共用 React/画布界面和 1.1.3 性能修复；1.1.4 将 Blob 原图/轻量预览及安全迁移扩展到 Electron，1.1.6 增加自定义壁纸裁切与背景模糊控制，并改进图库操作和大厅文字对比度。桌面 `/outputs/` 原图仍以磁盘文件为准，仅缓存预览；本地 Vite 开发服务提供回环来源的文件/SQLite 网关。

**生产构建/服务：**

```powershell
npm.cmd run build
npm.cmd start
```

`npm.cmd start` 启动 `server/prodServer.js`，提供静态前端、受限 AI API 代理和可选的令牌协同。公网 Web 项目的持久化位置是用户自己的浏览器 IndexedDB（按网站来源隔离），不写入服务器 SQLite；桌面专用 `/api/native/*` 在公网 Web 服务中明确返回 JSON 404，避免与 SPA 页面混淆。桌面版 Explorer、原生文件夹对话框、本机 CLI 与 Electron 窗口控制不会出现在普通网页中。

验证 Web 生产服务路由：

```powershell
npm.cmd run smoke:web
```

正式公网部署使用 Docker/Node 服务（或等效 Node 后端），并配置 `AI_PROXY_ALLOWED_HOSTS`、HTTPS 同源与必要的认证/访问控制。仅部署 Vite 静态目录到 Vercel 等静态托管时，不会自动提供本仓库 Node API 代理或协同服务。

### WorkBuddy / CodeBuddy 本地 Agent 排错

- WorkBuddy 当前桌面端在 Windows 本地探测接口为 http://127.0.0.1:18488/workbuddy/probe；这是健康探测地址，不是聊天 API。不要把 http://127.0.0.1:18488 当成 OpenAI-compatible /v1/chat/completions 服务。
- **CodeBuddy 使用本机 CLI 管道**：在设置中选择「CodeBuddy CLI」。应用通过 `codebuddy` CLI 的非交互 stream-json 管道发送请求；模型配置与账号额度由 CodeBuddy CLI/账号管理。CodeBuddy 当前不走 ACP，应用不会自动打开 ACP 登录页。
- 连通性测试的 `--version` 只确认 CLI 可执行，不代表已登录。若实际对话提示未认证，请在同一 Windows 用户的交互终端运行 `codebuddy`，执行 `/login` 并选择“中国站登录”，然后回到应用重试。Codex CLI 使用 `codex exec`；CLI 必须已安装并在当前用户 `PATH` 中可执行。
- 【OpenAI 兼容 HTTP】仅适用于实际提供 GET /v1/models 和 POST /v1/chat/completions 的服务（例如 Ollama 或用户自建兼容网关）；WorkBuddy 的 18488 探测端口不属于此类服务。

### 公网协同配置

公网协同默认关闭。只有配置以下两个环境变量后才会接受 WebSocket 升级：

- `COLLAB_SECRET`：用于验证房间能力令牌的服务端密钥；
- `COLLAB_ADMIN_TOKEN`：用于调用 `POST /api/collab/token` 签发短期房间令牌。

令牌请求示例：

```bash
curl -X POST http://localhost:8080/api/collab/token ^
  -H "x-collab-admin-token: %COLLAB_ADMIN_TOKEN%" ^
  -H "content-type: application/json" ^
  -d "{\"roomId\":\"project-123\",\"expiresInSec\":3600}"
```

前端通过 `CollabClient.connect(roomId, user, token)` 连接。生产网关会校验房间、令牌有效期、来源、首条 join 消息、帧大小和 JSON 消息类型；缺少 `COLLAB_SECRET` 时会主动拒绝连接。
