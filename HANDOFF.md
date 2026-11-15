# AI 无限画布桌面工作台 (AI Infinite Canvas Workbench)
## 项目跨窗口上下文交接文档 (Project Context & Handoff Document)

> 本文档由前序窗口工作区沉淀生成，旨在为新建的会话窗口提供完整的项目演进历史、技术架构、功能清单、测试基准以及后续推进方向。

---

## 1. 项目基本信息与核心约束

- **项目名称**：AI 无限画布桌面工作台 (AI Infinite Canvas Desktop Workbench)
- **代码仓库路径**：`d:\image agent` (Git 托管，最新分支 `main`)
- **核心规范（严格执行）**：
  1. 每次改动完成后，**必须创建一个对应的 Git commit**，以便追踪和回滚；
  2. 每次改动后**必须编写或更新相关测试**，并在交付给用户前确保所有测试和验证全部通过。

---

## 2. 窗口历史演进与 Git 提交里程碑

截至目前，本项目已历经多轮迭代推进，累计完成 10 次原子 Git 提交，所有功能均已就绪且经过自动化测试：

| Commit ID | 类型 | 说明与完成特性 |
| :--- | :---: | :--- |
| `e8a5821` | 初始化 | 项目工程框架初始化：Vite 5 + React 18 + TS + Tailwind + `@xyflow/react` + Dexie |
| `4dedeb5` | 规范 | 建立 `AGENTS.md` 行为准则（强制每次改动 Commit，交付前跑通测试） |
| `34b161b` | 测试/MVP | 引入 Vitest 2.1.8 测试套件，构建 Canvas 拓扑、Agent Sidecar、MCP 宿主与图像处理基石 |
| `80fb28c` | 交互打磨 | 画布高阶交互：右键上下文菜单、Ctrl+C/V/D 快捷键、外部图片拖拽入画布、血统树横向自动对齐 (`tidyUpLayout`) |
| `c9c6e59` | 文档 | 沉淀 `PRODUCT_DESIGN.md` 产品架构与全功能蓝图设计说明书 |
| `26be135` | 进阶工作流 | 局部重绘 (Inpainting) 画笔/橡皮擦蒙版编辑器、定向画幅外扩 (Outpainting)、版本对比 (Diff Slider) |
| `2e4355e` | 演示体验 | 顶部互动式 Demo 评测体验浮条、内置 3 套开箱即用大型拓扑工程（赛博演化树、太阳朋克、电商设计） |
| `30e90a5` | 参数升级 | 修复双击空白画布创建节点；扩展 8 种画幅；支持 4 种格式（PNG/WEBP/JPG/SVG）；3 档画质；构图词控优先 |
| `ae25d7e` | 优先级重构 | 画幅新增「🤖 模型自定 (auto)」选项；实现**“提示词为主，参数设置为辅”**的全维度参数决策机制 |
| `1d4de0d` | 流体交互 | **图片节点往后拉至空处自动生成新生图框，并将原节点作为参考图**（防误触，自动连线与继承上游图） |
| `9cb3c91` | 文档沉淀 | 沉淀跨窗口交接文档 `HANDOFF.md` 与更新 `AGENTS.md` 规范要求 |
| `d54b7e4` | 批量与工作流 | **多节点框选与批量操作栏**（等距对齐、批量出图/下载/删除）、**工作流宏预设中心**（三大工业级管线+自定义宏沉淀至 IndexedDB）、**工程全量 JSON 备份导入导出** |
| `34b93b2` | 凭据与架构解耦 | **重构模型凭证架构**：对齐 gpt-image-2 图像生成管道 (`/images/generations`) 与灵感助手管道 (`/chat/completions`)；彻底解耦生图模型与文本/推理 Agent（如 DeepSeek），修复错误路由并增加 DeepSeek 适配 |
| `652589a` | 放大与历史回退 | **2x / 4x 超分辨率超清细节放大管线**（双三次插值+边缘卷积锐化核、前后版本对比滑块联动）、**画布全局撤销/重做快照系统**（支持 Ctrl+Z / Ctrl+Y / 顶栏与右键菜单动作） |
| `c50c494` | 多协议与自定义助手 | **灵感助手与提示词架构师凭证模块彻底重构为纯自定义多协议接入架构**：支持 OpenAI 兼容协议 (`/chat/completions`) 与 Anthropic Claude 原生协议 (`/v1/messages` + `x-api-key`)；提供快捷模板药丸（OpenAI、Claude、DeepSeek、硅基流动、Ollama）与完全开放的 Base URL/Key/模型名称自定义输入；双管道彻底解耦与全量单测覆盖 |
| `32586a7` | 智能容器与画框 | **画布节点智能容器/编组画框 (Frame & Grouping)**：框选多节点一键编组生成智能画框 (Ctrl+G)；支持外接矩形自动计算与 NodeResizer 自由拉伸；画框拖动时内部所有子节点丝滑跟随联动平移；支持折叠/展开释放画布空间；支持 7 种主题色彩切换；支持画框内一键批量出图、一键打包下载、解散编组 (Ctrl+Shift+G) 与彻底删除 |
| `b0b39f0` | 画框可见性与直达入口 | **画框显性化与凭据直达交互增强**：顶栏显式增设【📦 智能画框】按钮；Demo 导览浮条增设画框体验入口；默认示例工程直接内置紫色智能画框演化树；侧边栏展示当前模型协议药丸并支持一键直达【模型与 API Key】设置卡片 |
| `229839d` | 稳定性与外观扩充 | **彻底修复框选/多选/Ctrl+G 编组 React Hooks 崩溃 Bug 并实装 8 款电影级艺术壁纸**：拔除 `ContextToolbar` 中 `useReactFlow` 条件调用导致的致命崩溃；加固画框拖动与子节点联动防御；设置面板【外观与换肤】全面扩充 8 款质感艺术壁纸（4 列大卡片网格呈现）；新增全量多选与编组回归测试套件 |
| `677b40f` | 功能深化与全局搜索 | **修复森林壁纸 404、上线工程克隆/重命名、全局节点快速搜索跳转 (Ctrl+F) 与生图动态进度文本**：更新冷雾森林壁纸为高可用 200 OK 资源并增加 CSS 渐变防丢失兜底；工程大厅支持一键克隆工程副本与就地重命名；画布顶栏工程名支持点击就地重命名；新增 `CanvasSearchModal` 支持 `Ctrl+F` 模糊检索并平滑居中聚焦节点；生图节点支持实时流式阶段文本 (`statusText`) |
| `4c3149a` | 动态视频壁纸 | **实装自定义动态视频壁纸 (Live Wallpaper)**：支持用户上传本地 MP4/WebM 视频作为画布动态背景；自动循环播放与原生硬件加速；支持原声与静音切换 (默认静音保护专注)；支持网络在线视频直链直接应用；视频背景同样支持毛玻璃 Blur 与深色半透明蒙版浓度调节 |
| `4d1c420` | 便签与血统连线徽章 | **实装灵感便签注释节点 (Sticky Note) 与血统连线演化关系徽章**：顶栏与右键菜单一键创建便签便利贴；支持 5 种主题色彩切换与富文本双向编辑；支持随画框编组移动；连线上实时标记演化类型徽章（如 `🌿 图生图衍生`、`🖌️ 局部重绘`、`🔍 2x 放大`、`↔️ 外扩`），让 AI 演化拓扑图具备工业级可读性 |
| `a1c6d3a` | 变体时光机与海报导出 | **实装节点历史变体轮播时光机、星标收藏系统、分类过滤器与全画布高清海报导出 (Poster Exporter)**：重复生图自动留存历史版本，节点卡片支持 `< V1/N >` 左右轮播切换历史变体并支持一键分叉另存为分支；节点支持 ⭐️ 星标收藏；全局搜索支持星标/生图/画框/便签分类过滤；顶栏新增【🖼️ 导出海报】，支持全量或选区以 1x/2x 高清印刷级分辨率与多种底色风格导出为 PNG 海报，并附带彩带粒子特效 |

---

## 3. 核心功能全景与实现细节

### 3.1 无限画布与流体交互 (`src/components/canvas/`)
- **视口与漫游**：平移（中键/左键拖拽、空格漫游）、缩放（10% ~ 500%）、自适应居中；
- **空白画布双击**：双轨事件（`onPaneClick` + 容器 `onDoubleClick`），空白处双击立即在落点生成生图框；
- **往后拉至空处衍生 (`onConnectStart` -> `onConnectEnd`)**：
  - 用户从图片节点右侧发光锚点向后拖出连线；
  - 拖至空白画布松手时，自动在落点实例化新节点，继承原图为 `sourceImageUrl`（展示【继承上游参考源图】胶囊），并建立发光 smoothstep 连线；
- **右键上下文菜单 (`CanvasContextMenu.tsx`)**：
  - 画布空白处右键：新建生图框、整理画布排版（自动横向树状对齐）、重置缩放、快速体验 Demo；
  - 节点上右键：局部重绘、画幅外扩、版本对比、复制/副本/删除、一键抠图、在文件夹中显示。
- **快捷键系统**：`Delete`/`Backspace` 删除、`Ctrl+C`/`Ctrl+V` 复制粘贴、`Ctrl+D` 副本、`Ctrl+0` 重置缩放、`Ctrl+Enter` 快速发起生图。

### 3.2 图像生成与全维度参数决策 (`src/services/api.ts` & `src/components/canvas/ImageNode.tsx`)
- **核心准则**：**提示词为主（Primary），参数设置为辅（Secondary）**。调整 UI 参数仅作为默认回退，绝不污染或修改提示词文本。
- **画幅比例 (9 种)**：`auto` (模型自定), `1:1`, `16:9`, `9:16`, `4:3`, `3:4`, `3:2`, `2:3`, `21:9`。
  - 提示词若写明 `3比4`、`三比四`、`16:9`、`--ar 3:4` 等，自动以提示词为准；
- **图像画质 (3 档)**：
  - 提示词出现 `高清`、`超清`、`8K`、`4K`、`极致细节`、`杰作`、`HD` 等自动锁定高质量（HD）；
  - 出现 `草稿`、`速写`、`草图`、`低画质`、`低显存` 等自动锁定低质量；
  - 出现 `标清`、`标准画质` 锁定标准质量；
- **输出格式 (4 种)**：`PNG`、`WEBP`、`JPG`、`SVG`。
  - 提示词出现 `SVG` / `矢量图`、`WEBP`、`JPG`、`透明底 PNG` 自动优先接管格式；
- **UI 状态感知**：节点头部及提示词输入框下方实时提示 `词控比例`、`词控画质`、`词控格式` 标牌与动效反馈。

### 3.3 专业编辑工具
- **局部重绘 (`InpaintingModal.tsx`)**：HTML5 Canvas 互动涂抹蒙版、画笔粗细（5~80px）、橡皮擦擦除、重绘强度（0.1~1.0），生成带蒙版参数的子演化节点；
- **画幅外扩 (`Outpainting`)**：向右横向延展或全向延展，自动衔接原图边界；
- **版本对比 (`CompareModal.tsx`)**：左右拖动中线分割对比滑块（Before/After），直观审查重绘或演化细节；
- **透明通道抠图 (`src/utils/imageProcessor.ts`)**：支持基于 Canvas 边缘色阈值智能抠图，生成透明 PNG 并在卡片上标注【已扣透明通道】。

### 3.4 灵感助手 Sidecar 与 MCP 宿主 (`src/components/sidecar/`)
- 抽屉式侧边栏（`Ctrl+J` 快捷键切换，可左右拖动调节宽度）；
- 支持多模态看图（向 AI 发送画布中选中的图片进行视觉分析与风格反推）；
- 智能提取 Markdown 中的 ` ```prompt ``` ` 卡片，提供一键【填入画布】，支持选中有图时拉出子分支、未选图时新建生图框；
- MCP 协议配置解析（支持 stdio 与 SSE 格式，可配置 API 密钥与第三方模型端点）。

---

## 4. 关键代码架构与职责映射

```
d:\image agent\
├── AGENTS.md                  # 用户行为准则（每次commit、更新测试、交接指引）
├── PRD.md                     # 产品需求规格说明书
├── PRODUCT_DESIGN.md          # 详细架构与模块规划文档
├── src/
│   ├── types/index.ts         # 全局核心类型定义（AspectRatio, Quality, ImageFormat, CanvasNodeData等）
│   ├── db/index.ts            # 本地持久化层 (Dexie/IndexedDB: projects, settings, chatSessions)
│   ├── store/
│   │   ├── canvasStore.ts     # 画布核心状态机（节点、连线、CRUD、拉拽衍生、横向排版等）
│   │   ├── projectStore.ts    # 项目工程管理（多工程切换、内置 Demo 数据种子初始化）
│   │   ├── settingsStore.ts   # 用户偏好与系统设置（默认画幅/质量/格式、背景换肤、API密钥等）
│   │   └── agentStore.ts      # Sidecar 对话与提示词卡片交互状态
│   ├── services/
│   │   ├── api.ts             # AIService (提示词优先级解析、GPT-Image/OpenAI通信、流式仿真)
│   │   ├── desktopAdapter.ts  # 桌面与系统适配层 (Tauri/Web/explorer.exe 兼容)
│   │   ├── imageProcessor.ts  # 本地图像管道 (透明通道抠图、蒙版合成、外扩画布)
│   │   ├── macroPresets.ts    # 工作流宏预设中心 (电商、原画、角色三套管线与实例化)
│   │   └── mcpHost.ts         # MCP 宿主连接与配置解析服务
│   ├── components/
│   │   ├── canvas/            # 无限画布组件 (InfiniteCanvas, ImageNode, ContextToolbar, BatchActionBar, WorkflowModal等)
│   │   ├── sidecar/           # AI 灵感助手相关组件 (AgentSidecar, PromptCard等)
│   │   └── settings/          # 设置弹窗 (SettingsModal)
│   └── test/                  # 自动化测试套件 (10 个测试文件，57 个单元测试全覆盖)
```

---

## 5. 验证基准与环境指引

- **环境**：Windows 11 / PowerShell
- **Git 路径**：`& "D:\workbuddy\resources\vendor\PortableGit\cmd\git.exe"`（若终端默认环境变量未加载 git 命令，请使用该绝对路径）
- **开发服务启动**：`npm.cmd run dev`（后台服务默认运行于 `http://localhost:5173/`）
- **测试运行**：`npm.cmd test` (`vitest run`，目前 **17 个测试文件、85 个用例 100% 通过**)
- **构建打包**：`npm.cmd run build` (`tsc && vite build`，0 警告 0 报错，产物位于 `dist/`)

---

## 6. 后续演进建议与待办清单 (Roadmap / Next Steps)

1. **真实 AI 后端与 Tauri 打包集成**：
   - 接入 Tauri 2.0 Rust 原生层，调用系统级 `explorer.exe /select` 本地保存及文件系统；
   - 接入真实的 OpenAI / FLUX / SD / ComfyUI WebSocket 管道；
2. **画布节点编组与容器画框 (Frame / Grouping)**：
   - 支持像 Figma 那样将多个演化分支放入一个具名的半透明编组容器中，支持整体折叠、拖拽与重命名；
3. **图像超分辨率与高清放大 (Upscaling)**：
   - 接入 Real-ESRGAN / 局部细节重绘放大管线，支持 2x / 4x 无损超清放大。
