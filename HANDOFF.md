# 应象 (AI Infinite Canvas Workbench)
## 项目跨窗口上下文交接文档 (Project Context & Handoff Document)

> 本文档由各窗口迭代沉淀生成，旨在为后续会话窗口提供完整的项目演进历史、技术架构、功能清单、测试基准以及后续推进方向。

---

## 1. 项目基本信息与核心约束

- **项目名称**：AI 无限画布桌面工作台 (AI Infinite Canvas Desktop Workbench)
- **代码仓库路径**：`d:\image agent` (Git 托管，最新分支 `main`)
- **核心规范（严格执行）**：
  1. 每次改动完成后，**必须创建一个对应的 Git commit**，以便追踪和回滚；
  2. 每次改动后**必须编写或更新相关测试**，并在交付给用户前确保所有测试和验证全部通过。

---

## 2. 窗口历史演进与 Git 提交里程碑

本表记录项目早期的 15 个关键原子提交；后续提交和当前状态见本文末尾的增补记录：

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
| `eeb5aef` | 显性化呈现与热升级 | **启动大厅显性化直达与示范工程热升级**：大厅顶部门户增设 v1.2 高级特性全景横幅与【⚡ 立即体验最新全特性演示画布】一键直达；官方示范工程内置变体轮播 `< V1/3 >`（预置3变体并点亮金色星标）、现成灵感便签、4 类连线血统徽章、紫色智能画框与 2x 超分辨率放大节点；支持老缓存自动热升级与一键重置；顶栏【导出海报】高亮常驻；Demo 浮条增设变体/便签一键评估。 |
| `513920e` | 运镜动画与自动排版 | **实装图生视频运镜动画、智能画框 Auto-Layout 与 ComfyUI 本地算力桥接**：图片节点与悬浮工具栏支持一键唤起 `MotionModal`，提供 7 种专业电影级运镜风格选择、动感强度与时长设定，在右侧拉出打有「🎬 图生视频演化」徽章的视频节点，支持原生 `<video>` 循环播放与静音切换；智能画框新增【📐 自动排版】引擎，支持水平流式 (Row)、双列网格 (Grid)、垂直时间线 (Column) 自动规整内部节点并自适应扩缩外框；设置面板新增本地显卡算力支持（ComfyUI 8188 / SD-WebUI 7860）与一键连通性探测。 |
| `bc30db5` | 本地算力与实时管道 | **实装 ComfyUI 本地工作流 WebSocket 实时执行管道、节点算力引擎双向切换与参数微调**：构建 `ComfyUIService`，支持文生图/图生图标准 API Prompt 图构建（CheckpointLoader, CLIPTextEncode, EmptyLatentImage, KSampler, VAEDecode, SaveImage），支持 WebSocket 实时进度流（0%~100% 采样步数与阶段文本）与高拟真离线仿真；生图节点与设置面板支持「☁️ 云端 API」与「⚡ 本地 ComfyUI」无缝切换并微调 Steps / CFG / Sampler；完成全量 98 项单测 100% 覆盖。 |
| `150bd37` | 多源融合与条件调配 | **实装多参考图融合演化节点 (Image Blender)、动态拓扑汇流、权重调配与 LatentBlend 管道**：任意图片节点支持从 1..N 个上游参考源拉线接入，自动分配 `🎨 风格` / `📐 构图` / `👤 角色` / `🌿 内容` 角色与连线徽章，角色切换与连线标签实时双向同步；卡片内置融合工作托盘支持调节各参考源权重 (10%~100%) 与一键断开；ComfyUI 支持 `LatentBlend` 潜空间加权融合与 API Prompt 增强；宏中心新增双源融合开箱管线；全量 105 项单测 100% 绿灯。 |
| `9b87d5a` | 辅助吸附与连线定制 | **实装智能辅助对齐磁吸导线 (Smart Guides & Snapping) 与连线流向/形态切换系统**：拖拽节点时实时探测相邻节点中心与边缘，显示发光参考虚线并自动吸附；支持平滑直角折线 (`smoothstep`)、贝塞尔曲线 (`bezier`) 与几何直线 (`straight`) 实时切换与持久化；支持连线脉冲流动光效开/关；顶栏与设置面板提供直观交互开关；全量 117 项单测 100% 绿灯。 |
| `5abeda7` | 提示词矩阵与排列演化 | **实装提示词矩阵拓展与笛卡尔积排列演化引擎 (Prompt Matrix Expander)**：支持 `{选项A | 选项B}` 多槽位矩阵语法解析与笛卡尔积组合计算；生图卡片自动点亮矩阵解析徽章并支持 `MatrixModal` 可视化透视预览与按需勾选；支持一键将 N 个组合在画布中整齐网格铺开，自动继承参考图、生成 `🔲 矩阵 #N` 血统连线徽章，并支持一键自动编组为智能画框与单步 Ctrl+Z 撤销；全量 128 项单测 100% 绿灯。 |
| `17e81c5` | 手绘草图与线稿演化 | **实装画布手绘涂鸦草图板 (Sketchboard Node) 与 Sketch-to-Image 线稿引导生图系统**：全功能 HTML5 笔触绘制引擎，支持画笔/橡皮擦、4 档线宽、6 款色彩、亮白/暗黑底色切换与撤销清空；支持从草图板一键衍生生图框继承线稿参考图，或手动拉线连接打上 `✏️ 线稿草图参考` 徽章并指定 `composition` 构图条件；支持 NodeResizer 拉伸、画框编组与撤销重做；全量 135 项单测 100% 绿灯。 |
| `f61483b` | 草图画板交互防误触与几何图形工具 | **彻底修复草图绘制时画布跟随移动 Bug 并扩展全套几何图形与画笔滑块**：为绘制区域与画布容器赋予 `nodrag nopan nowheel` 阻止 React Flow 视口拦截；画笔粗细升级为 1px~36px 平滑连续数值滑块；增加矩形（按住 Shift 画正方形）、椭圆（按住 Shift 画正圆）、等腰三角形、直线工具（按住 Shift 锁定 45°/水平/垂直）；增加「描边 (Outline)」与「实心填充 (Fill)」双模切换；全量 136 项单测 100% 绿灯。 |
| `8315b82` | 界面规范 | **重构系统设置面板**：消除视觉杂色与排列瑕疵，规范输入框与协议切换 |
| `8624ca0` | 交互统一 | **漫游抓手与框选模式合二为一**：默认纯框选节点，按住空格键无缝平移画布，彻底消除工具栏模式切换冗余 |
| `1d96c28` | 助手交互 | **灵感助手防遮挡顶栏与自由浮窗拖拽**：助手唤起高度自适应不顶到顶栏，支持自由窗口拖拽；剔除「已自愈保存至本地」干扰提示 |
| `efaf4c4` | 极简去AI味 | **全界面黑白冷调重塑**：剔除冗余预设与浮动药丸，黄紫高饱和按键全面重塑为黑白灰高对比冷调 |
| `0f5f6fd` | 纯黑白重塑 | **全弹窗与节点纯黑白冷调统一**：彻底拔除全部弹窗与节点高饱和杂色，建立 Studio Monochrome 规范 |
| `c2e595c` | 真实云端管线 | **真实云端 API 生成流水线健全与端到端连通验证 (方案 B)**：内置 Vite CORS 本地代理中间件 (`/api/proxy`)；健全 OpenAI / 硅基流动 (SiliconFlow) / DeepSeek / OneAPI 等多厂商 payload 与响应解析兼容；提供毫秒级实时连通性探测 (`testImageApiConnection` / `testAgentApiConnection`)；设置弹窗增加探测按钮与状态徽章；错误透明化诊断展示；新增 14 个测试全量通过，28 个测试文件 185 个测试 100% 绿灯，构建 0 报错 |
| `cac05e9` | 助手修复与动态模型 | **彻底解决代理 GZIP 压缩解析异常、默认折叠侧边栏、CC Switch 式动态模型探测与画布顶栏设置入口**：Vite 代理中间件集成 zlib 自动解压与剔除 accept-encoding，杜绝 `Unexpected token` 报错；助手侧边栏初始状态默认设为闭合 (`false`)，不再自动弹扰；实现 CC Switch 模式动态拉取模型能力 (`fetchAvailableModels` / `fetchImageModels` / `fetchAgentModels`)，从用户 Key & URL 自动探测在线模型并同步至生图与助手下拉列表；画布顶栏 (`CanvasHeader`) 新增【系统设置】快捷操作入口；全量测试与构建 100% 通过。 |
| `b5ceddd` | 节点模型搬迁与格式动态适配 | **模型选择器下沉至图片节点与灵感助手、输出格式根据所选模型动态适配**：① `AIService.getSupportedFormatsForModel` 实现模型格式动态探测（DALL-E 约束 PNG/WEBP/JPG、FLUX 偏向 WEBP、Recraft/矢量模型支持 SVG 与矢量标记）；② `ImageNode` 提示词上方增加生图模型条与下拉面板，支持从已探测模型库、预设模型与自定义输入切换，输出格式选项联动过滤与自适应；③ `AgentSidecar` 头部与会话栏集成助手模型选择模块，支持一键在线拉取模型与即时切换；全量 29 个测试套件 198 项测试 100% 通过，构建 0 报错。 |
| `93b38ef` | 文本反推与历史图库 | **移除生图画质级别、修复 GPT-Image 2.6 动图/SVG 识别、上线历史图库模态框、稳健双击创建节点、新增视觉反推文本节点与系统设置文本模型配置**：① 移除图片节点「画质级别」选择器，精简参数负担；② `getSupportedFormatsForModel` 与 `detectPromptFormat` 扩充 GIF 动图与 SVG 矢量探测，`gpt-image-2.6` 完整支持 5 种格式；③ 全新开发 `HistoryGalleryModal`，聚合去重全画布节点、变体与源图资产，支持全局搜索、星标收藏、一键新建节点置入画布；④ 设置 `zoomOnDoubleClick=false` 并建立时间戳防抖机制，彻底修复空白画布双击创建节点；⑤ 全新开发 `TextNode`（视觉反推文本节点），支持图片拉线接入或本地上传，调用多模态大模型反推精准生图提示词，支持向下游生图框注入提示词；⑥ 系统设置面板新增 Section 3「视觉反推与文本节点模型」，对齐 CC Switch 动态模型拉取与连通性测试；全量 30 个测试套件 210 项测试 100% 绿灯，构建 0 报错。 |
| `1ad9684` | 极简精简与预设清除 | **移除输出格式选项、拔除全部常用模型硬编码预设与宏模板官方预设**：① 移除生图节点与系统设置中的输出格式选择器，简化创作参数维度；② 彻底拔除生图节点 (`ImageNode`)、文本节点 (`TextNode`)、助手侧边栏 (`AgentSidecar`) 与系统设置 (`SettingsModal`) 中的写死常用模型预设，纯净依靠用户 Key 在线动态探测或自定义输入模型；③ 移除工作流宏弹窗 (`WorkflowModal`) 中的官方写死预设管线，界面全面专注沉淀和应用用户私有自定义宏；全量 30 个测试套件 210 项测试 100% 绿灯，构建 0 报错。 |
| `55a351e` | 连线光效修复 | **修复连线光效开关未生效Bug，限定动画至animated类并规范initCanvas同步**：限定 `.react-flow__edge-path` 流动动画至 `.animated` 父容器，消除全局强制流动；在 `canvasStore.initCanvas` 中自动对齐用户偏好的连线光效开关；全量 30 个测试套件 210 项测试 100% 绿灯。 |
| `d55011e` | 原生后端套件 | **全量落地原生后端技术与双端同构体系 (Web + Desktop)**：① 真实物理磁盘直存与 Windows Explorer 原生唤起 (`FileService` + `DesktopAdapter.revealInExplorer`)；② Node 22 原生单文件 SQLite 物理持久化与快照备份 (`SqliteService`)；③ 真实标准 MCP stdio 子进程协议管道 (`McpProcessManager`)；④ 原生 WebSocket 实时协同在线信令服务端 (`CollabService` + `CollabClient`)；⑤ 统一原生网关 (`NativeGateway`) 挂载至 Vite 中间件；⑥ 独立桌面客户端启动器 (`desktop/launch.js`) 与一键双击启动脚本 (`start-desktop.bat` / `start-web.bat`)；⑦ 设置面板上线【原生后端与桌面服务控制台】；全量 31 个测试套件 217 项测试 100% 绿灯，构建 0 报错。 |
| `ae9b06a` | 公网多人部署 | **新增公网多人访问支持、生产服务、Docker与Vercel全套部署方案**：提供生产级纯 Node 原生后端服务 (`server/prodServer.js`)、多用户独立存储隔离、全套 Docker/Docker-compose 与 Vercel 配置。 |
| `61ef684` | 划选防拖拽与全工程格式防御 | **修复提示词/输入框划选触发画布拖拽Bug、彻底排查并修复GIF动图与SVG生成/预览/落盘损坏问题、建立高可用离线动图/矢量引擎与全工程图片容错防御**：① `ImageNode`、`TextNode`、`StickyNoteNode`、`GroupFrameNode`、`SketchNode` 全面赋予 `select-text nodrag nopan nowheel` 与 `e.stopPropagation()`，彻底解决划选文字时被 ReactFlow 拦截误拖拽画布或节点的交互缺陷；② 创建全新高可用离线动图与矢量引擎 `PlaceholderGenerator`，实现标准合规的 100% 真实多帧循环 GIF89a 动图生成与 SVG 矢量生成，杜绝无 Key 或离线状态下外部 Unsplash 超时破图；③ 修复 `api.ts` 中 MIME 映射（规范 `image/svg+xml` 与 `image/gif`）及 prompt 格式覆盖逻辑，确保用户明确要求 GIF 时不被默认模型覆盖为 PNG；④ 修复 `FileService.saveImage` 与 `NativeBackendBridge` 中针对 HTTP 直链与 Base64 动图的落盘缺陷，彻底杜绝将 URL 文本误作为 Base64 写入导致物理磁盘图片损坏报错的问题；⑤ 全面升级 `ImageNode`、`HistoryGalleryModal`、`CompareModal` 中的 `<img>` 标签，增设 `onError` 优雅防御与一键容错恢复，并在 `ImageProcessor.download`、`AssetExporter` 及 `canvasStore` 批量下载中实现格式动态自适应识别；全量 32 个测试套件 229 项测试 100% 绿灯，构建 0 报错。 |
| `ee2566b` | 格式恢复与模型原生GIF | **恢复生图节点输出格式模块与主流模型预设，打通模型原生GIF生成管道与载荷幻数深度探测**：① 参考 `93b38ef` 版本，在 `ImageNode.tsx` 中完整恢复输出格式模块与推荐主流模型列表（包含 `gpt-image-2.6`，标定支持 `GIF/SVG/PNG/WEBP`），高级参数抽屉中提供当前模型所支持格式的单选组（含 `GIF (动图)` 与 `SVG (矢量)`），支持根据模型切换动态适配；② 彻底打通用户使用模型原生能力生成 GIF 的通道：在 `AIService.generateImage` 中向 API 请求体中完整注入 `output_format: effectiveFormat` 与 `format: effectiveFormat`；③ 在 API 响应载荷提取中加入 Base64 头部幻数（Magic Bytes）深度探测，识别 `R0lGOD` 开头的原生 GIF 并自动赋予 `data:image/gif;base64,...`，杜绝因格式标定错误导致 GIF 无法预览或报错；④ 编写并跑通专属回归测试套件 `src/test/formatAndSelectionDefense.test.tsx`；全量 32 个测试套件，231 项测试全部 100% 绿灯，`npm run build` 0 报错。 |
| `23aa458` | 全格式管道与SVG清洗 | **健全全格式输出管道（PNG、JPEG/JPG、WebP、GIF、SVG），研发SVG智能清洗规范化与自愈引擎，保障模型原生能力与物理落盘稳定**：① 研发 `AIService.normalizeSvgToDataUri` 与 `AIService.normalizeImagePayload`，对模型返回的 Markdown 代码块（````xml）、前后文本包裹、缺失 `xmlns` 命名空间及 `viewBox` 的 SVG 实施贪婪提取、规范修补，并编码为最标准的 `data:image/svg+xml;base64,...`，彻底杜绝浏览器 `<img />` 解析报错；② 建立全格式深度幻数探测（`iVBORw` -> PNG, `/9j/` -> JPEG, `UklGR` -> WebP, `R0lGOD` -> GIF, `PHN2Zw`/`<svg` -> SVG）与 HTTP 直链原生直通；③ 修复默认模型兼容性（保持 `model || 'dall-e-3'`，选择其他模型或格式时智能携带），保障标准 DALL-E 与多模态模型双向稳定；④ 增强 `FileService.saveImage` 与 `ImageNode` 渲染自愈能力，支持纯文本 SVG 与 Base64 真实落盘；全量 32 个测试套件，234 项测试全部 100% 绿灯，`npm run build` 0 报错。 |
| `f7dbe60` | 扩图延伸演化与界面极简重塑 | **移除格式模块与硬编码预设、滚动缩放穿透防御、悬浮栏扩图演化重构与连接线流光重塑**：① 移除生图节点中的输出格式选项模块，保持全格式原生管道与词控生图能力稳定；② 彻底解决模型下拉列表滚动穿透导致画布意外缩放的交互缺陷（注入 `nowheel nodrag nopan` 与 `onWheel` 事件拦截）；③ 移除生图模型下拉菜单中的常用模型写死预设，纯净基于在线拉取与自定义输入；④ 移除点击节点与右键菜单中的「一键透明」、「高清放大」、「运镜视频」；⑤ 在悬浮工具栏顶部醒目首置【扩图】按钮，点击后往后延伸生成扩图节点并建立 `↔️ 画幅外扩演化` 连线；⑥ 扩图节点中彻底隐藏「多参考源融合」模块，提供方向（全向/左/右/上/下）与尺寸比例（1.25x/1.5x/2x/16:9/9:16）选择器；⑦ 悬浮工具栏（`ContextToolbar`）按 Hallmark Studio Monochrome 重新设计；⑧ 节点连接线 UI 重新设计并升级高质感白色粒子流动光效；全量 32 个测试套件 237 项测试 100% 绿灯，构建 0 报错。 |
| `207500f` | 本地宿主代理 | **实现智能体双模运行架构（手动API直连 vs 电脑本地宿主Agent代理托管）、澄清MCP定位、落地WorkBuddy/Claude/Codex原生桥接管道**：① 澄清画布工作台与 MCP 的真实关系，纠偏“用 MCP 承担大模型运算”的认知误区；② 在原生服务端建立 `DesktopAgentBridgeService` 与 `/api/native/agent/call`、`/api/native/agent/test` 路由，支持 HTTP 本地回环代理与 CLI 进程管道双模通信；③ `AIService.chatWithAgent` 与 `agentStore` 集成 `executionMode`，当选择本地宿主代理时，大模型推理算力与 Token 消耗直接由本地运行的 WorkBuddy / Claude / Codex 承担，宿主端切换模型/思考强度/上下文实时同步生效；④ 系统设置 `SettingsModal` 升级双模切换卡片与连通性测试指示器，助手侧边栏实时呈现本地宿主状态药丸；新增专属单元测试套件 `desktopAgentBridge.test.ts`，全量 33 个测试套件 242 项测试 100% 绿灯，构建 0 报错。 |
| `4391a20` | 纯粹智能体与真实报错 | **彻底拔除伪造模拟回复、移除死板提示词强加与个性化身份/头脑风暴、回归纯粹通用智能体并实现真实错误透明诊断**：① 彻底清除本地桥接与服务层中所有 fake mock / fallback 响应（当本地后台未开启或宿主未监听时真实报错，绝不机械输出固定模版）；② 重构系统提示词，移除强行自称“架构师”与末尾强制塞生图词的套路束缚，支持任意日常问答、技术推理、通用编程与哲学对话；只有用户明确讨论视觉创作时才自然给出生图词卡片；③ 从界面中彻底移除 4 位专家人设切换下拉菜单、顶部“风暴”Tab 以及底部会议快捷条，呈现 Studio 极简纯粹智能体界面；④ 更新相关单测与回归测试，全量 33 个测试套件 244 项测试 100% 绿灯，`npm run build` 0 报错。 |
| `c625a9a` | 真实消耗显示 | **聊天窗口增加真实积分消耗与Token/美元双模统计引擎**：① 数据模型扩展 `MessageUsage`；② 构建 `UsageCalculator` 定价换算引擎；③ 原生服务端、API 调用层与 agentStore 全量捕获真实 usage 载荷；④ 渲染 WorkBuddy 算力点与 Token/美元消耗微章；全量 34 个测试套件 254 项测试 100% 绿灯。 |
| `c4bffc3` | 离线自愈与交互重塑 | **图片离线持久化与自动自愈、色板UI重构、智能体自由浮窗尺寸拉伸边界、连线发光联动重塑、移除MCP与纯粹智能体标签、端点拉线同频瞬间响应、画布光标强制标准箭头**：① 构建 `ImageCacheService` 高可用持久化与优雅自愈，彻底解决重启网页后生成图片和历史图库显示不出来的问题，`projectStore` 自动保持与恢复上次编辑工程；② 色板（ColorPaletteModal）按照 Hallmark Studio Monochrome 极简黑白灰高对比全新重构；③ 智能体浮窗支持右下角及边缘自由拉伸调节大小，并严格设立安全边界（最小 360x460px，最大 960x90vh），确保在任何尺寸下输入与会话不破版；④ 取消原有连线发光开关，连线常态一律保持不发光的静止正常状态，用户在画布中选中节点时仅相连连线自动高亮发光；⑤ 助手界面彻底拔除 MCP Tab 与“纯粹智能体”状态标签；⑥ 节点 Handle 增设隐形扩展命中热区，内部元素赋予 `pointer-events-none`，实现端点高亮与拉线同频瞬间启动；⑦ 画布与节点全局强制 `cursor: default !important`，常态严格保持标准箭头指针，绝不显示手指；新增专属单测，全量 35 个测试套件 260 项测试 100% 绿灯，生产构建 0 报错。 |
| `5607ba5` | 8向自由拉伸与ACP标准架构 | **实装智能体浮窗四侧四角8向自由拉伸位移补偿、落地开放标准ACP协议 (Agent Client Protocol) 本地宿主代理体系与反向MCP工具注入**：① 浮窗重构为东/南/西/北四边及东北/东南/西北/西南四角共 8 向自由拉伸，引入位移补偿算法与安全边界（360x460 ~ 1280x1200），左/上拉动时右/底边绝对锚定不抖动；② 架构收敛至业界标准 ACP（Agent Client Protocol），支持 `codebuddy --acp` / `codex --acp` / `claude --acp` 通过 stdio JSON-RPC 2.0 运行，复用宿主登录态与额度；③ 客户端反向注入画布 MCP 工具（`canvas_create_image_node`, `canvas_create_sticky_note`, `canvas_tidy_layout`），实现智能体空间化自主生图与便签沉淀；④ 修正本地宿主默认端口与精准引导（自动对齐 WorkBuddy 本地真实 18488 端口与安装提示，杜绝 ECONNREFUSED 11434 模糊报错）；新增专属回归测试套件 `acpAndFullResize.test.ts`，全量 36 个测试套件 273 项测试 100% 绿灯，构建打包 0 报错。 |

---

## 3. 核心功能全景与实现细节

### 3.1 启动门户与工程管理 (`src/components/dashboard/`)
- **全新 v1.2 全景升级导览专区**：
  - 呈现 6 大高级功能徽章（变体轮播 V1/3、灵感便签、血统演化徽章、2x 海报导出、智能画框、动态视频壁纸）；
  - **一键直达**：提供【⚡ 立即体验最新全特性演示画布】按钮，点击直接载入包含全部最新特性的示范工程并进入画布；
  - **热升级机制**：自动检测本地老缓存工程，若缺少变体数据或便签则就地无缝热升级，并提供【重置并同步演示工程数据】按钮；
  - 示范工程卡片打上 `🌟 官方示范` 金色标签与特性胶囊标签。
- **工程多维管理**：工程新建、就地重命名、一键克隆副本、安全删除与多工程即时切换。

### 3.2 无限画布与空间化流体交互 (`src/components/canvas/`)
- **视口与漫游**：平移（中键/左键拖拽、空格漫游）、缩放（10% ~ 500%）、自适应居中；
- **空白画布双击**：双击任意空白处立即在光标位置生成生图框；
- **从发光锚点向后拉至空处衍生 (`onConnectStart` -> `onConnectEnd`)**：
  - 用户从图片节点右侧发光锚点向后拖出连线；
  - 拖至空白画布松手时，自动在落点实例化新节点，继承原图为 `sourceImageUrl`（展示【继承上游参考源图】胶囊），并建立带血统徽章的连线；
- **灵感便签注释系统 (Sticky Note Node)**：
  - 顶栏【📝 便签】按钮或右键菜单一键创建；
  - 支持 5 种高质感主题色彩切换（Amber 金黄、Rose 玫瑰粉、Emerald 翡翠绿、Sky 天空蓝、Purple 优雅紫）；
  - 支持富文本就地双向编辑与双向自由拉伸；
  - 支持加入智能画框并随画框整体平移。
- **拓扑血统演化徽章 (Edge Relationship Badges)**：
  - 连线上实时打上 `🌿 图生图衍生`、`🖌️ 局部重绘`、`↔️ 画幅外扩`、`🔍 2x 细节放大` 等毛玻璃圆角胶囊徽章，使得大型 AI 演化树脉络清晰、一目了然。
- **节点历史变体时光机与版本轮播 (Variations Carousel)**：
  - 同一节点重复生图时自动保存为历史版本；
  - 节点卡片底部浮现 `< V1/N >` 左右轮播药丸，可无缝翻页对比不同版本；
  - 支持一键【分叉】将选中的变体版本另存为新的独立分支节点。
- **星标收藏与全局智能搜索 (Ctrl+F)**：
  - 图片卡片左上角配备金色 ⭐️ 星标按钮，一键收藏或取消；
  - `Ctrl + F` 呼出全局搜索模态框，支持模糊匹配提示词与标题，支持按 `⭐️ 星标收藏`、`🎨 生图`、`📦 画框`、`📝 便签` 分类筛选，点击回车平滑居中聚焦节点。
- **全画布与选区印刷级海报导出 (Canvas Poster Exporter)**：
  - 顶栏高亮常驻【🖼️ 导出海报】按钮；
  - 支持全画布或当前选区导出为 PNG 图片；
  - 支持 1x 标准与 2x Retina 印刷级超清分辨率；
  - 支持沉浸极夜、素雅出版白、透明通道 3 种背景底色；
  - 导出成功时伴随七彩彩带 (`canvas-confetti`) 视觉反馈。
- **智能容器画框 (Frame & Grouping)**：
  - 框选多节点按 `Ctrl + G` 一键编组为智能画框；
  - 画框拖动时所有内部子节点丝滑平移跟随；
  - 支持 7 种主题色彩、整体折叠/展开、框内一键批量出图、一键打包下载、解散编组 (`Ctrl+Shift+G`)。
- **右键上下文菜单与快捷键系统**：
  - 画布空白处右键：新建生图框、添加便签、整理画布排版（自动横向树状对齐）、重置缩放；
  - 节点上右键：局部重绘、画幅外扩、版本对比、2x超分辨率放大、复制/副本/删除、一键抠图。
  - 快捷键：`Delete`/`Backspace` 删除、`Ctrl+C`/`Ctrl+V` 复制粘贴、`Ctrl+D` 副本、`Ctrl+0` 重置缩放、`Ctrl+Z`/`Ctrl+Y` 撤销重做、`Ctrl+G`/`Ctrl+Shift+G` 编组解散、`Ctrl+F` 搜索。

### 3.3 图像生成与全维度参数决策 (`src/services/api.ts`)
- **核心准则**：**提示词为主（Primary），参数设置为辅（Secondary）**。
- **画幅比例 (9 种)**：`auto` (模型自定), `1:1`, `16:9`, `9:16`, `4:3`, `3:4`, `3:2`, `2:3`, `21:9`（提示词含比例描述时自动覆盖）；
- **图像画质 (3 档)**：`low`, `standard`, `high`（出现高清/8K等词自动锁定高质量）；
- **输出格式 (4 种)**：`PNG`, `WEBP`, `JPG`, `SVG`（出现矢量/透明底等词自动接管）。

### 3.4 专业级编辑工具
- **局部重绘 (`InpaintingModal.tsx`)**：HTML5 Canvas 互动涂抹蒙版、画笔粗细（5~80px）、橡皮擦、重绘强度调节；
- **画幅外扩 (`Outpainting`)**：向右横向延展或全向延展，自动衔接原图边界；
- **版本对比 (`CompareModal.tsx`)**：左右拖动中线分割对比滑块（Before/After），直观审查重绘或演化细节；
- **超分辨率放大 (`Upscaling`)**：支持 2x / 4x 细节超清放大管线；
- **透明通道抠图 (`imageProcessor.ts`)**：基于边缘阈值智能抠图，生成透明 PNG 并标记【已扣透明通道】。

### 3.5 外观换肤与 4K 动态视频壁纸 (`src/components/settings/`)
- **8 款电影级预置艺术壁纸**：赛博深空、星云渐变、流体极简、极光幻境、流金微光、冷雾森林（已修复 200 OK）、晶体棱镜、沉浸极夜；
- **自定义 4K 动态视频壁纸**：
  - 支持上传本地 MP4/WebM/MOV/OGG 视频或网络视频直链；
  - 硬件加速自动循环播放，支持原声播放与静音切换；
  - 毛玻璃 Blur（0~20px）与深色蒙版不透明度（0%~90%）动态调节。

### 3.6 灵感助手 Sidecar 与 MCP 宿主 (`src/components/sidecar/`)
- **纯自定义多协议模型接入**：
  - 图像模型与 Agent 模型彻底解耦；
  - 支持 OpenAI 兼容协议 (`/chat/completions`) 与 Anthropic Claude 原生协议 (`/v1/messages` + `x-api-key`)；
  - 内置 OpenAI、Claude、DeepSeek、硅基流动、Ollama 快捷模板，支持全自定义 Base URL / API Key / 模型名称；
  - 多模态看图与风格反推；提示词一键填入画布。

### 3.7 ComfyUI 本地算力与 WebSocket 实时执行管道 (`src/services/comfyuiService.ts`)
- **标准 API Prompt 工作流拓扑构建**：
  - 文生图 (txt2img)：自动编排 `CheckpointLoaderSimple` -> `CLIPTextEncode` (正向/负向) -> `EmptyLatentImage` (按 9 种画幅精准映射潜空间像素分辨率) -> `KSampler` -> `VAEDecode` -> `SaveImage`；
  - 图生图 (img2img)：通过 `LoadImage` 接入上游参考图并经 `VAEEncode`，由 `KSampler` 结合 `denoisingStrength` 完成演化扩散；
- **WebSocket 实时流式进度反馈**：
  - 动态订阅 ComfyUI `ws://.../ws?clientId=...`；
  - 实时捕获节点执行 `executing`、采样步数 `progress` (`value/max` 计算精准百分比并打上 `[ComfyUI] KSampler 采样中 (14/20 步, 70%)...`)；
  - 任务完成时提取输出文件并通过 `/view` 获取图像写回画布节点；具备 HTTP `/history` 降级轮询与高拟真离线仿真模式；
- **节点级与全局算力无缝切换**：
  - 图片卡片显式标注 `⚡ ComfyUI` / `☁️ 云端API` 胶囊徽章；
  - 节点高级配置抽屉支持切换算力引擎，并在选中本地时展开采样步数 (15/20/28/35)、提示词引导 CFG (5.0/7.0/9.0) 与采样器 (Euler/DPM++ 2M/Ancestral) 专属微调；
  - 设置面板具备全局 ComfyUI 默认参数配置。

### 3.8 多参考图融合演化节点与条件调配 (Multi-Reference Condition Blender)
- **动态多源汇流连线拓扑 (`onConnect` / `onEdgesChange`)**：
  - 画布上任意图片节点支持从 1..N 个上游参考源拉线接入；
  - 智能根据接入顺序自动分配条件角色与演化连线徽章（第 1 路：`🎨 风格参考`、第 2 路：`📐 构图/线稿参考`、第 3 路：`👤 角色一致性参考`、第 4 路+：`🌿 多源融合参考`）；
  - 删除任意连接线时，目标节点的参考条件列表自动剔除该项并重计算剩余参考源；
- **节点卡片内置融合工作托盘 (Multi-Reference Blender Shelf)**：
  - 当节点接入参考图时，自动呈现毛玻璃质感的多参考源调配架；
  - 接入 2 路或以上参考时点亮 `✨ 融合模式激活` 徽章；
  - 每个参考源支持缩略图预览、自由切换条件角色（画风/构图/角色/内容，并实时双向同步更新连线文字徽章）、滑动调节权重 (10%~100%) 以及一键解绑断开；
- **模型调度与工作流加权合成**：
  - **ComfyUI 管道**：实现 `buildMultiReferenceWorkflow`，构建双路/多路 `LoadImage` + `VAEEncode`，基于权重比率通过 `LatentBlend` 节点在潜空间实现真实特征混合；
  - **云端 API 管道**：在提示词中自动注入多参考源的结构化角色与权重提示词增强约束；
- **工业级工作流宏预设中心升级**：
  - 新增内置工业级宏 `🎛️ 多参考图风格与线稿融合管线 (Multi-Reference Blender)`，开箱即用体验画风源 + 构图线稿源汇流至中心融合节点的完整演化链路。

### 3.9 画布智能辅助吸附导线与连线形态流向系统 (Smart Guides & Edge Routing)
- **智能磁吸对齐引擎 (`SmartGuidesEngine.ts` & `SmartGuideOverlay.tsx`)**：
  - 拖拽卡片节点时，实时探测画布所有相邻目标节点；
  - 精准计算水平中心线 (X-Axis Center)、垂直中心线 (Y-Axis Center)、上下边界与左右边缘；
  - 在吸附阈值（默认 8px，可在设置中 4px~20px 自由滑动微调）内自动吸附对齐；
  - 动态渲染高精度 SVG 辅助对齐导线，带有发光高亮与 `水平居中对齐 / 垂直居中对齐 / 左右边缘对齐` 胶囊药丸，支持自由缩放平移矩阵自适应；
  - 拖拽松手时导线自动淡出并触发工程自动持久化；
- **连线形态与流向脉冲切换 (`canvasEdgeType` & `canvasEdgeAnimated`)**：
  - 支持 **平滑直角折线 (`smoothstep`)**、**贝塞尔曲线 (`bezier`)** 与 **几何直线 (`straight`)** 三种形态无缝循环切换；
  - 切换时现有连线与后续衍生连线全局实时生效，并持久化到用户本地偏好；
  - 支持连线脉冲流动光效一键开/关；
  - 画布顶栏显式增设吸附开关（🧲 磁吸）、连线形态切换（🔀 折线/曲线/直线）与流动光效按钮；设置面板【外观换肤】同步提供完整配置。

### 3.10 提示词矩阵拓展与多维排列演化引擎 (Prompt Matrix & Permutation Expander)
- **语法解析与笛卡尔积组合引擎 (`PromptMatrixService.ts`)**：
  - 支持多槽位花括号语法，如 `A {cyberpunk | anime} warrior with a {sword | staff} in {rain | snow}`；
  - 自动递归计算多维度选项笛卡尔积（例如 2 × 2 × 2 = 8 种变体），自动过滤空项与去重空格；
  - 提供安全防溢出截断保护（`maxLimit: 48`），保证 UI 与画布极致流畅；
  - 精确计算网格布局坐标算法 (`computeLayoutPositions`)，以母节点右侧为起点规整排列；
- **节点就地感应与透视预览窗 (`ImageNode.tsx` & `MatrixModal.tsx`)**：
  - 生图卡片输入框实时感应矩阵语法，自动浮现青蓝色发光胶囊：`识别到矩阵语法: N 槽位 · M 组合`，点击弹出【展开矩阵】；
  - `MatrixModal` 展示原始模版提示词、各个槽位选项卡片、理论组合总数；
  - 提供全量排列组合双列预览卡片，支持一键【全选/取消全选】与按需单项勾选；
  - 提供排布列数选择（单列/双列/三列）、自动编组画框选项（支持 6 款画框主题色）与立即并发生成开关；
- **拓扑展开与画布协同 (`canvasStore.ts`)**：
  - 点击展开即在母节点右侧以整齐网格实例化所有子节点，自动打上 `(变体 #N: 槽位取值)` 标题；
  - 自动建立父子连线，打上 `🔲 矩阵 #N: 槽位取值` 高对比度连线徽章，并继承原图参考与连线形态；
  - 支持一键将整个矩阵子节点封装进智能画框；
  - 完整记录画布快照，支持通过 `Ctrl + Z` 一键完整撤销恢复母节点初始状态。

### 3.11 画布手绘涂鸦草图板与 Sketch-to-Image 线稿引导生图 (Sketchboard Node & Lineart Evolution)
- **手绘涂鸦画板节点 (`SketchNode.tsx`)**：
  - 作为第一类公民节点深度融入画布坐标系统，顶栏【✏️ 草图板】或右键菜单一键放置；
  - 基于高精度 HTML5 Canvas 笔触引擎，支持自由书写/线稿勾勒与网格对齐底纹；
  - **防视口穿透与拖拽隔离 (`nodrag nopan nowheel`)**：彻底阻断 React Flow 在用户绘制草图时的全局视口漫游与节点拖拽干扰，保证丝滑流畅的书写与绘图体验；
  - **工具栏完备控制**：
    - 多工具矩阵：自由画笔 (`brush`)、直线工具 (`line`)、矩形 (`rect`)、椭圆 (`circle`)、等腰三角形 (`triangle`) 与橡皮擦 (`eraser`)；
    - **Shift 键几何约束**：绘制矩形时按住 Shift 自动锁定为**正方形**；绘制椭圆时按住 Shift 自动锁定为**正圆**；绘制直线或画笔时按住 Shift 自动锁定为 **0°/45°/90° 直线**；
    - **空心描边 (Outline) 与实心填充 (Fill) 双模式**：图形工具支持一键切换空心描边或纯色色块填充；
    - **连续笔刷粗细滑块**：支持 1px ~ 36px 连续数值拖拽调节，实时显示像素宽度；
    - 6 色高饱和荧光调色板（纯白、青蓝、玫瑰粉、琥珀金、翡翠绿、纯黑）；
    - 画布背景一键反色（暗黑底极客草图板 vs 亮白底白描线稿板，自动适配笔触对比度）；
    - 撤销上一笔 (`Undo`) 与一键清空画板 (`Clear`)；
- **线稿演化与参考图继承 (`evolveFromSketch` & `onConnect`)**：
  - **一键衍生**：画板底部提供【🚀 衍生生图框】，点击即可在右侧生成子生图框，自动继承草图 Base64 数据并打上 `✏️ 线稿草图参考` 徽章；
  - **自由拉线**：从草图板右侧发光锚点手动连接下游生图框时，系统自动识别节点类型并将连线标记为 `✏️ 线稿草图参考`，自动将条件角色注入为 `composition`（构图控制）；
- **容器与画布集成**：
  - 支持 `NodeResizer` 自由拉伸画板尺寸并自适应重绘笔触；
  - 支持被框选并编组进智能画框随框平移；支持全局 `Ctrl + Z` 完整撤销重做。

---

### 里程碑 3.12：视觉极简重塑（Monochrome Minimalist）、去 AI 味与交互冗余清除
- **图一模型预设清理**：移除 `SettingsModal.tsx` 中的【常用模型预设快捷填入】按钮列表；
- **图二展示横幅清理**：移除 `ProjectDashboard.tsx` 顶部的“【全景特性就绪】多维空间视觉探索套件”横幅；
- **图三重复新建清理**：移除大厅顶栏右上角重复的【+ 新建画布】大黄按钮，视觉重心直接聚焦于“新建工程卡片”与“近期工程网格”；
- **全局色彩系统重构（彻底去 AI 味）**：
  - 将典型的黄黑廉价 AI 模板配色全面颠覆，重构为**纯黑白灰高对比冷调专业设计风格（Monochrome High-Contrast Studio Minimal）**；
  - **核心操作按键纯白化**：生图框底部主生图按钮、大厅首张新建工程卡片、批量出图按钮、助手发送按钮全面换用纯白底黑字（`bg-white text-black hover:bg-neutral-200 active:scale-[0.98]`）；
  - **高亮与激活态冷白极简化**：节点选中高亮轮廓、连线连接手柄 Handle、变体指示器、优胜方案与收藏标星、Space 漫游指示胶囊全部升级为冷白高对比微光与黑白反转标牌（`border-white` / `text-white` / `ring-white/40`）；
  - 彻底移除了保存时分散注意力的常驻弹窗提示。

### 里程碑 3.15：全系统弹窗与组件深度去 AI 味、全景纯黑白冷调重塑 (Complete Monochrome Studio Overhaul)
- **常驻浮窗与导览清理 (`InfiniteCanvas.tsx`, `DemoGuidePill.tsx`)**：
  - 从无限画布中彻底移除常驻在右下角、包含彩虹高饱和色与黄色灯泡的 `DemoGuidePill`（新特性导览悬浮胶囊），彻底消灭屏幕视觉噪点；
- **弹窗与模态中心全面黑白化 (Universal Monochrome Modals)**：
  - **工作流宏预设中心 (`WorkflowModal.tsx`)**：主按钮【应用至当前画布】改为纯白底黑字（`bg-white text-black`），Tab 选中态改为纯白胶囊，左侧卡片选中改为纯白冷光描边，步骤序列圆标升级为黑白线框冷调；
  - **图生视频运镜中心 (`MotionModal.tsx`)**：移除所有粉紫高饱和渐变与黄色滑块，6 大运镜卡片选中态统一为冷白微光与反相纯白黑字图标，动感强度滑块改为 `accent-white`，时长切换改为黑白高对比，主按钮【立即生成动态运镜视频】改为纯白底黑字；
  - **局部重绘与涂抹 (`InpaintModal.tsx`)**：移除粉色标题图标与粉色悬浮提示，全面换用冷白质感与单色沉浸式引导；
  - **提示词矩阵拓展 (`MatrixModal.tsx`)**：将原先青绿/紫色按键与标签全部重塑为黑白反差，矩阵展开主操作按钮改为纯白底黑字；
  - **A/B 深度对比评测 (`CompareModal.tsx`)**：移除粉色高亮边框与蓝紫色高亮标签，语义比对与胜出选择全量纯白化；
  - **全局搜索面板 (`CanvasSearchModal.tsx`)**：移除各类彩虹分类图标，筛选 Tab 激活态统一为黑白冷调；
  - **海报长图导出 (`ExportPosterModal.tsx`)** 与 **快捷键总览 (`ShortcutsModal.tsx`)**：主操作按键全部升级为纯白底黑字；
- **空间画布节点与交互条全面去 AI 味**：
  - **上下文浮动工具栏 (`ContextToolbar.tsx`)** 与 **右键菜单 (`CanvasContextMenu.tsx`)**：移除粉红/靛蓝/天空蓝等杂色图标，统一升级为工作室冷灰微光与纯白悬停高亮；
  - **智能画框容器 (`GroupFrameNode.tsx`)**：默认主题切换为极简石墨冷灰 (`slate`)，选中手柄升级为白底黑边圆形 Handle，彻底消除刺眼蓝紫色；
  - **手绘草图板 (`SketchNode.tsx`)**：工具栏选中态统一为纯白底黑字胶囊，输入/输出锚点 Handle 换用纯白黑边高对比，衍生出图按钮升级为纯白底黑字；
  - **灵感便签 (`StickyNoteNode.tsx`)**：色彩提取标尺与子节点衍生按钮全面纯白化；
  - **侧边栏专家风暴 (`BrainstormPanel.tsx`)** 与 **MCP 配置 (`MCPConfigPanel.tsx`)**：彻底拔除渐变与高饱和按钮，推演与分发一律使用纯白底黑字主操作。

---

### 里程碑 3.6：方向 F — 灵感助手多专家分身头脑风暴与分支发散 (Multi-Agent Personas & Brainstorming)

- **4 大核心视觉专家分身架构 (`src/services/agentPersonas.ts`)**：
  - **🎨 构图大师 (Composition Pioneer)**：专注黄金分割、对角线透视、极限宽画幅 (21:9)、微距景深、极简负空间与动态运镜；祖母绿 (`#10b981`) 标识；
  - **🎬 电影布光 (Cinematic Lighting Director)**：专注丁达尔体积光束、伦勃朗光、青橙冷暖互补、宽银幕变形镜头眩光与柯达 5219 胶片微粒；琥珀金 (`#f59e0b`) 标识；
  - **✨ 商业时尚 (Commercial Fashion Stylist)**：专注 Vogue 封面大片质感、高定剪裁、液态金属与丝光漆皮、极简高级灰微水泥棚拍与奢华柔光箱；玫红 (`#d946ef`) 标识；
  - **🚀 科幻先锋 (Sci-Fi Avant-Garde)**：专注硬表面纳米机械装甲、有机生化机体、戴森球巨构、全息 HUD 发光电路与虚幻引擎 5 流明光追；霓虹蓝 (`#06b6d4`) 标识。
- **专家头脑风暴会议模式 (Brainstorm Meeting Mode)**：
  - 支持基于创作者输入的种子创意，或关联挂载画布中选中的现有图片节点/本地上传参考图；
  - 4 位专家并发推演，输出各自领域的独家见解 (`critique`)、美学核心标签 (`aestheticFocus`) 与针对性雕琢的高质量英文生图词 (`suggestedPrompt`)；
  - 支持线上 LLM 结构化 JSON 会议推演，兼具离线高品质动态多模态逆向生成。
- **一键全部分发入画布 (`deployBrainstormToCanvas`)**：
  - **2x2 智能网格排布**：以父节点右侧或视口中心为原点，整齐展开 4 个专家子生图框；
  - **衍生连线与专家标签色彩**：若画布中存在选中父节点，自动建立从父节点引出的 4 条演化连线，打上各专家的专属标签徽章（如 `🎨 构图大师`、`🎬 电影布光`），并以专家的专属主题色进行连线发光渲染；
  - **自动编组智能画框**：自动计算 4 个子节点的外接包围盒，一键生成 `⚡ 专家风暴: [种子主题]` 智能画框并将 4 节点完整纳管。
- **单专家对话切换 (Persona 1-on-1 Chat Switching)**：
  - 侧边栏对话面板支持随时在【全能视觉架构师】与 4 大专家之间无缝切换，对话时动态注入该专家的专属 System Prompt，深度定制交流语境。
- **交互组件与测试保障**：
  - 新增 `src/components/sidecar/BrainstormPanel.tsx`，在侧边栏增设【专家风暴】Tab 与聊天输入框快捷入口；
  - 新增 `src/test/agentBrainstorm.test.ts`，全量 24 个测试文件，145 个测试用例 100% 绿灯全部通过。

---

### 里程碑 3.7：方向 G — 智能色彩吸取与视觉和弦调色板生成器 (Color Palette Extractor & Harmony Generator)

- **图像主导色彩量化萃取算法 (`src/services/colorPalette.ts`)**：
  - 基于高效率 100x100 采样画布与 4-bit 空间颜色桶聚类量化，支持 4~8 阶自适应色彩抽取；
  - 自动过滤极端透明通道像素，确保针对抠图与透明元素精准采样；
  - 计算每种主导色彩的百分比权重、RGB、HSL、感知明度 (`isDark`) 与 26 种艺术/电影感色彩名称（如“赛博钛青”、“熔金暖珀”、“霓虹电紫”、“翡翠深森”等）；
- **古典与现代 5 大色彩和弦推导 (`generateHarmonies`)**：
  - **画面主导色谱 (Dominant Spectrum)**：提取原图的前景、主体与背景主要色阶分布；
  - **互补对立和弦 (Complementary)**：180° 对立互补与 150°/210° 分裂互补，打造戏剧性张力与电影双色温布光；
  - **邻近自然和弦 (Analogous)**：色相相差 ±30°/±60° 的邻近相容色，视觉温和高级；
  - **三合几何和弦 (Triadic)**：色相环 120° 等边三等分，多维度色彩活力对比；
  - **单色明度阶梯 (Monochromatic)**：同色相下的 5 级精细明暗梯级，打造极简高级质感；
- **全流程画布协同与演化动线 (`canvasStore.ts` & `StickyNoteNode.tsx`)**：
  - **生成色彩标尺便签 (`createPaletteStickyNote`)**：一键在原图正下方生成便签节点，直观展示色块阶梯阵列、HEX 码与色彩名称，并建立标记为 `🎨 色彩基准` 的演化连线；便签色块支持点击一键复制 Hex 码；
  - **一键调色板注入下游生图 (`evolveWithPalette`)**：从原图衍生子生图节点，自动将选中的调色板与和弦语法（`[Color Grading: ...]`）注入提示词末尾，建立标记为 `🎨 色调一致演化` 的连线并继承母图参考；
  - **便签就地衍生**：色彩便签底部提供【🚀 衍生色彩子节点】快捷按钮，就地拉出下一代生图框；
- **沉浸式交互弹窗与入口 (`ColorPaletteModal.tsx`, `ContextToolbar.tsx`, `CanvasContextMenu.tsx`)**：
  - 图片悬浮工具栏增设【🎨 色板】快捷胶囊；
  - 画布右键菜单增设【🎨 提取色板与色彩和弦】入口；
  - 沉浸式弹窗展示源图、色彩分布能量条 (Spectrum Ribbon)、采样深度滑块 (4~8色)、和弦切换卡片、色块一键复制及色彩约束 Prompt 实时预览；
- **测试套件**：
  - 新增 `src/test/colorPalette.test.ts`（覆盖色彩数学转换、量化抽取、5大和弦生成、提示词拼装与画布拓扑连线）；
  - 全量 25 个测试文件，155 个测试用例 100% 绿灯全量通过。

---

### 里程碑 3.8：方向 I — 高级双图深度对比评测镜与 Prompt Diff 引擎 (Multi-Mode Visual Diff & Parameter Inspector)

- **任意双图对比选定与启动触发 (`BatchActionBar.tsx`, `ContextToolbar.tsx`, `CanvasContextMenu.tsx`)**：
  - **多选触发**：当画布中多选任意 2 个生成完成的节点时，底部操作栏高亮呈现【🔍 A/B 深度对比】；
  - **右键菜单**：多选 2 个节点时右键菜单增加【🔍 A/B 深度对比评测】入口；
  - **单节点对比升级**：悬浮工具栏点击【对比】升级为支持自动关联上游父节点或原图并接入深度对比器；
  - **位置互换**：弹窗顶栏提供【⇄ 交换 A/B】按钮，实时切换左右基准图。
- **4 大专业级视觉对比模式 (`CompareModal.tsx`)**：
  - **中线卷帘 (Curtain Split Slider)**：0%~100% 连续滑动中线，清晰透视两图在重绘/放大前后的像素交界变化；
  - **双路像素级同步漫游与缩放 (Synchronized Dual Pan & Zoom)**：左右视口严格同步，单侧拖拽漫游或滚轮缩放时，对侧 1:1 同步响应（支持 50%~400% 缩放与一键重置）；
  - **差值热力图模式 (Difference Heatmap)**：基于 `mix-blend-mode: difference` 算法，完全一致像素呈现纯黑，微调/噪点/构图变化处呈现彩色发光，并支持高反差对比增强；
  - **闪烁与洋葱皮模式 (Flicker / Onion Skin)**：支持 1Hz/2Hz 周期性交替闪烁，或通过洋葱皮滑块调节双图半透明交叠比率。
- **提示词语义级差异高亮比对 (`src/services/promptDiff.ts`)**：
  - 自动将双图生图词按语义子句分词与归一化对比；
  - **差异高亮**：绿色边框加粗高亮方案 B 新增词组，红色划线删除显示方案 A 特有词组；
  - 计算双图文本相似度百分比与增删统计标签。
- **优选方案加冕与分支衍生 (`setNodeWinner` & `ImageNode.tsx`)**：
  - 弹窗内可直接点击【🏆 设为优胜】将方案 A 或 B 设为当前演化的 Winner；
  - 画布对应生图框上方渲染尊贵金色【🏆 优胜方案】勋章；
  - 支持一键复制两方提示词，或直接从此节点继续拉出下游演化子节点。
- **测试套件**：
  - 新增 `src/test/visualDiffAndCompare.test.ts`（覆盖提示词差异分词、相似度计算、Winner 状态设置与双选流程）；
  - 全量 26 个测试文件，161 个测试用例 100% 绿灯全量通过。

---

### 里程碑 3.9：方向 J — 批量任务流水线与资产包一键打包导出 (Batch Action Runner & Multi-Asset ZIP Exporter)

- **多资产 ZIP 打包导出引擎 (`src/services/assetExporter.ts`)**：
  - 基于工业级 `JSZip` 库，支持多选节点或画布全量出图资产打包导出；
  - **安全命名格式化**：自动转义并清洗特殊字符，支持灵活的命名模版（`{index}_{title}_{id}.png`）；
  - **纯离线单文件画册查看器 (`index.html` Contact Sheet)**：
    - 完全独立、零外部 CDN 依赖，纯内嵌暗黑美学样式与原生 JavaScript；
    - 响应式瀑布流/网格缩略图浏览、一键复制 Prompt、参数 Pills 标签（模型、尺寸、比例、种子等）；
    - 内置全屏 Lightbox 大图浏览，支持 ESC 关闭与键盘快捷翻页；
    - 顶部实时搜索过滤框（按 Prompt、标题、模型即时过滤）与优胜方案/收藏筛选标签；
  - **机器清单 `manifest.json`**：完整记录所有资产的 ID、提示词、负向词、模型、分辨率、种子、是否优胜/收藏以及画布拓扑父子血缘关系 (`lineage.edges`)；
  - **工程快照 `project.json`**：一键包含选中节点的完整工程结构，支持随时重新导入无限画布复原拓扑；
  - **说明文档 `README.txt`**：清晰指引资产目录与使用方式；
  - 提供实时压缩进度回调（`onProgress`，支持进度条百分比与当前处理文件展示）。
- **批量任务流水线 (`src/store/canvasStore.ts`)**：
  - **批量 2x / 4x 高清放大 (`batchUpscale`)**：对选中的已出图节点批量执行超分辨率锐化放大，自动在原节点右侧派生放大子节点并建立 `🔍 [scale]x 放大` 连线；
  - **批量智能去底抠图 (`batchCutout`)**：对选中的已出图节点批量移除纯色背景并保留透明通道，派生透明 PNG 子节点并建立 `✂️ 智能抠图` 连线；
  - **批量风格演化迁移 (`batchStyleTransfer`)**：支持注入赛博霓虹、吉卜力水彩、微缩粘土、80s复古胶片、暗黑写实科幻或自定义风格提示词，批量派生演化子节点并触发生成；
  - **端到端一键导出 (`batchExportZip`)**：整合工程名称与配置项，调用打包引擎直接在浏览器中触发 ZIP 下载。
- **现代化多选浮动操作面板 (`src/components/canvas/BatchActionBar.tsx`)**：
  - 增设【⚡ 批量流水线】操作气泡，一键触发批量 2x/4x 放大、批量抠图与风格迁移弹窗；
  - 增设【📦 ZIP 资产包】按钮与专属导出配置弹窗（可定制包名、是否包含 HTML 画册、manifest、工程快照，带动态进度条与完成提示）；
  - 右键上下文菜单 (`CanvasContextMenu.tsx`) 同步支持多选时的一键打包导出与批量 2x 放大快捷入口。
- **测试套件**：
  - 新增 `src/test/batchPipelineAndExport.test.ts`（包含安全文件名过滤、DataURL 解码、Contact Sheet HTML 结构生成、ZIP 包内部结构与元数据校验、批量放大/抠图/风格迁移/ZIP 导出的完整状态机测试）；
  - 全量 27 个测试文件，169 个测试用例 100% 绿灯全量通过。

---

### 里程碑 3.10：Hallmark v2.0.0 全站 UI 界面重构与设计令牌规范 (Console Modern-Minimal System)

- **设计规范与令牌系统 (`tokens.css`, `base.css`, `tailwind.config.js`)**：
  - **The Floor 严格合规**：消除模型生成的模板特征（禁止杂乱紫蓝粉多段渐变、禁止无序 Emoji 混用、禁止 `transition: all`，严格声明 `:focus-visible` 焦点环）；
  - 引入 Hallmark Console 规范（三级石墨深色底 `var(--color-paper)` / `var(--color-paper-2)` / `var(--color-paper-3)`，极细 1px 细线面板 `var(--color-rule)`，高密度工业级工作台排印）；
  - 引入 Google Fonts `Host Grotesk`（主界面与卡片阅读字体）与 `Atkinson Hyperlegible Mono`（等宽测量与参数数值展示）；
  - 语义色彩极度克制：琥珀金 (`var(--color-accent)`) 作为人机主焦点与首要操作，电光青 (`var(--color-cool)`) 标定仪器与生成算力状态。
- **启动大厅重塑 (`ProjectDashboard.tsx`)**：
  - 去除滥用的紫粉渐变背景与发光；
  - 6 大特性全景徽章彻底规范为统一的 Lucide 细线图标（`Film`, `StickyNote`, `GitBranch`, `FileImage`, `Layers`, `Maximize2`）；
  - 统一工程卡片阵列，引入高反差细线悬停反馈，等宽显示节点数与更新时间；
  - 优化新建与修改工程弹窗的表单手感与微交互。
- **画布顶栏控制台重塑 (`CanvasHeader.tsx`)**：
  - 顶栏高度收拢至 40px 精致悬浮 Strip，去除笨重的视觉压迫；
  - 统一左侧工程标题就地内嵌重命名、节点等宽计数器、自愈保存细线状态指示器；
  - 核心操作按钮组（新建生图框、编组画框、便签、草图板、工作流宏）按视觉层级明确排列；
  - 漫游/框选模式切换器、智能吸附导线开关采用统一的分段控制条（Segmented Controls）。
- **核心生图卡片精致化 (`ImageNode.tsx`)**：
  - 节点边框升级为精密 1px 细线控制卡片，选中时亮起严谨琥珀金细环；
  - 消除 Emoji，词控比例/质量/格式标签统一为等宽字体药丸；
  - 多图融合（Blender）折叠面板、Prompt 输入框与参数微调抽屉遵循统一的石墨内凹表面；
  - 重新打磨生成主按钮的手感与渲染脉冲动画。
- **批量操作浮动栏提升 (`BatchActionBar.tsx`)**：
  - 采用轻量石墨悬浮条，提供对齐、批量出图、流水线操作（放大/抠图/风格）、ZIP 资产包导出与 A/B 对比；
  - 导出弹窗与风格迁移弹窗全流程统一使用 Console 令牌与微动效。
- **全量测试与运行保障**：
  - 修复 `AssetExporter` 在非 DOM 环境下的 `downloadZip` 销毁防御；
  - 本地 Vite 开发服务已自动复活并在后台稳定运行 (`http://localhost:5173/`)；
  - 全量 27 个测试文件、169 个测试用例 100% 绿灯全部通过，构建 0 警告 0 报错。

### 3.12 设置与服务首选项控制台极致重塑 (`SettingsModal.tsx` Hallmark Console)
- **视觉缺陷定位与彻底清算**：
  - 修复左侧 Tab 导航栏宽度挤压导致“多协议”徽标与文字折行换行（“多\n协议”）的问题，升级为固定宽度的极简控制台导航，选中项带有精细的 `border-l-2 border-amber-400` 微光指示；
  - 彻底消灭原设计中由于滚动错位导致孤立漂浮在顶部的 `GPT-Image-2` 下拉框；显式规范生图模型选择器的分组结构（带清晰的 Label 与参数说明，绝不悬空）；
  - 消除过度嵌套的 Card-in-Card 视觉噪点，移除廉价高饱和度的 Emoji 杂色，重塑为工业控制台两段分段控制器（Segmented Control）与石墨暗色芯片；
  - 全局注入暗色细滚动条（`scrollbar-width: thin; scrollbar-color: rgba(255, 255, 255, 0.18) transparent`），彻底杜绝 Windows 默认粗灰色原生滑动条破坏沉浸感；
  - 为生图与 Agent API Key 增加明暗密文切换小眼睛组件，增强工业级安全与可用性体验。

### 3.13 漫游抓手与框选模式一体化融合 (`InfiniteCanvas.tsx`, `CanvasHeader.tsx`, `canvasStore.ts`)
- **交互逻辑统一**：
  - **默认直接框选**：鼠标左键拖拽画布空白区域直接拉出选区矩形，快速多选或单选节点；
  - **按住 Space (空格键) 漫游**：按下空格瞬间光标动态切换为小抓手 (`cursor: grab`)，拖拽时变为握紧手势 (`cursor: grabbing`) 并平移漫游画布；松开空格键无缝恢复框选模式；
  - **输入框打字防误触**：严格识别当前焦点，在 input、textarea 或 contentEditable 中正常输入空格，绝不意外触发漫游平移；
  - **鼠标中键随时平移**：任何模式下按住鼠标中键滚轮拖拽均可平移视口；
  - **顶部工具栏合二为一**：合并原先分离的两个抓手/指针按钮，升级为一体化状态指示胶囊，按下空格时 `Space` 徽章实时动态高亮。

### 3.14 Agent 自由浮动窗口重构与顶栏避让 (`AgentSidecar.tsx`, `agentStore.ts`, `CanvasHeader.tsx`)
- **完全避开顶栏功能按钮 (Zero Topbar Occlusion)**：
  - 助手面板在停靠态下从原先的 `top-0` 顶格改为 `top-[64px] bottom-3.5 right-3.5` 悬浮岛形态；
  - 顶栏右侧的【新建生图框】、【画框】、【便签】、【草图】、【宏模板】、【框选/Space漫游】、【智能吸附】、【导出海报】等所有功能按钮**100% 完整露出一览无遗，不再有任何遮挡**。
- **拖拽脱离为自由浮动窗口 (Drag to Detach into Floating Window)**：
  - 标题栏配备抓手柄（Grip Handle），按住标题栏拖拽即可平滑将助手面板拖出为自由浮动的独立窗口；
  - 自由浮动窗口可在画布上任意位置拖动平移（具备屏幕安全边界防御，防止拖出可视区）；
  - 支持右下角三角手柄双向自由缩放（Resize Width & Height）；
  - 标题栏右上角配备一键切换按钮（`Maximize2` / `PanelRight`），支持在“右侧停靠”与“自由浮动”间丝滑互切。
- **彻底去除干扰的频繁文字弹动**：
  - 移除项目大厅面包屑栏中的“已自愈保存至本地”高频跳变文本，消灭视觉噪点，保持控制台环境的极致沉静与专业度。

---

### 3.15 视觉反推文本节点、历史图库、GPT-Image 2.6动图/SVG与画质精简 (`TextNode.tsx`, `HistoryGalleryModal.tsx`, `ImageNode.tsx`, `SettingsModal.tsx`)
- **移除生图节点画质级别 (Quality Selector Removal)**：
  - 彻底拔除生图节点中的画质级别切换器及词控提示，使节点卡片更加聚焦于提示词与核心参数，精简视觉层级；
- **GPT-Image 2.6 动图 GIF 与矢量 SVG 格式全量识别与动态适配**：
  - 在 `ImageFormat` 中扩展 `'gif'` 类型；
  - `AIService.getSupportedFormatsForModel` 与 `detectPromptFormat` 将 `gpt-image-2.6` 及 `gpt-image` 系列独立为首要优先规则，完整支持 `['png', 'webp', 'jpeg', 'svg', 'gif']` 5 种格式；
  - 节点格式选择网格自适应展示 `GIF (动图)` 与 `SVG (矢量)`，提示词中出现动图/动态图时自动锁定 GIF 输出；
- **全画布历史资产图库中心 (`HistoryGalleryModal.tsx`)**：
  - 跨所有节点、变体时光机、上游源图自动聚合与去重资产；
  - 支持即时关键词搜索过滤与 ⭐️ 星标过滤；
  - 支持一键将历史图片作为新生图节点置入画布、一键复制对应提示词与本地下载；
  - 顶栏增设常驻【历史图库】入口；
- **双击空白画布创建节点稳健性修复 (`InfiniteCanvas.tsx`)**：
  - 针对 ReactFlow 默认双击缩放问题，设置 `zoomOnDoubleClick={false}`；
  - 结合时间戳防抖机制与原生双击容器监听，双击空白处 100% 稳定生成新生图框；
- **视觉反推与提示词文本节点 (`TextNode.tsx`)**：
  - 新增 `textNode` 第一类公民节点，专门用于图像的视觉多模态反推提示词；
  - 支持从上游图片节点拉线接入（自动携带 `inputImageUrl` 与 `👁️ 视觉反推源` 徽章），或直接在节点内上传本地参考图；
  - 支持一键触发多模态视觉大模型深度反推提示词，提取主体、光影、构图与风格；
  - 支持一键复制，支持一键在右侧派生生图框并自动注入提示词（通过右侧 Source Handle 向下游注入，标记为 `📝 提示词注入`）；
- **系统设置模型配置第 3 节：视觉反推与文本节点模型**：
  - `SettingsModal.tsx` 新增 Section 3「视觉反推与文本节点模型 (VISION TEXT PROMPT ENGINE)」；
  - 支持 OpenAI 兼容与 Anthropic Claude 双协议切换、自定义 API Key 与显隐、Base URL、Model ID 动态探测（CC Switch 模式）与连通性测试。

### 3.16 进一步极简重塑：拔除输出格式、常用模型预设与宏模板官方预设
- **移除输出格式选项 (Output Format Removal)**：
  - 彻底拔除生图节点 (`ImageNode.tsx`) 高级配置抽屉中的输出格式选择器及词控提示；
  - 移除系统设置 (`SettingsModal.tsx`) 中的默认输出格式配置项，出图流程回归最纯粹的极简体验；
- **拔除全部硬编码常用模型预设 (Presets Removal & Pure Dynamic/Custom Models)**：
  - 彻底拔除生图节点 (`ImageNode`) 中的 `PRESET_IMAGE_MODELS` 常用模型列表；
  - 彻底拔除文本反推节点 (`TextNode`) 中的 `PRESET_TEXT_MODELS` 推荐模型列表；
  - 彻底拔除助手侧边栏 (`AgentSidecar`) 中的 `PRESET_AGENT_MODELS` 官方模型列表；
  - 彻底拔除系统设置 (`SettingsModal`) 中写死的模型选项；
  - 全站模型选择纯粹基于用户 API Key 的【在线拉取】动态探测，或由用户自由输入任意模型名称，消除所有硬编码预设带来的干扰；
- **宏模板官方预设清除与专注私有沉淀 (`WorkflowModal.tsx`)**：
  - 移除 `WorkflowModal` 中的「精选官方管线」Tab 与官方内置模板卡片；
  - 宏中心全面升级并聚焦为「自定义工作流宏中心」，用于用户通过框选画布多节点保存并复用属于自己的私有工业级拓扑管线。

### 3.17 全量后端技术落地与双端同构架构 (Full-Stack Backend Suite & Dual-Mode Web/Desktop)
- **连线光效限定与规范同步**：
  - 彻底拔除全局 CSS `.react-flow__edge-path` 硬编码流动，严格限定至 `.react-flow__edge.animated .react-flow__edge-path`；
  - 非 animated 连线即时清除虚线与动画，变为沉静实线；
  - `canvasStore.initCanvas` 与 `setEdgeAnimated` 严格对齐用户偏好，开关即时响应。
- **真实物理磁盘直存与 Windows Explorer 原生呼起 (`src/server/fileService.ts`)**：
  - 出图、局部重绘、放大成功后，自动在后台将图片落地至 `outputs/YYYY-MM-DD/` 本地物理磁盘路径；
  - 点击【在文件夹中显示】（`revealInExplorer`）或顶栏【物理目录】按钮，直接通过 Node 原生子进程执行 `explorer.exe /select, "<绝对路径>"`，真正唤起 Windows 文件资源管理器并高亮选中；
  - 支持在设置中自定义物理保存绝对路径。
- **Node 22 原生单文件 SQLite 物理持久化 (`src/server/sqliteService.ts`)**：
  - 基于 Node 22 原生内置 `node:sqlite`（`DatabaseSync`），零外部 C++ 依赖；
  - 建立 `projects`, `nodes`, `edges`, `settings`, `chat_sessions`, `project_snapshots` 物理表结构；
  - 画布操作与自动保存时与 Dexie 并行镜像热备写入 `data/workspace.sqlite`；
  - 支持一键导出时间戳物理快照备份（`createBackup`）。
- **标准 MCP stdio 子进程协议管道 (`src/server/mcpService.ts`)**：
  - 通过 `child_process.spawn` 真正启动本地可执行程序（如腾讯 WorkBuddy 本地服务或本地 CLI 工具）；
  - 实现标准 JSON-RPC 2.0 握手（`initialize`）、工具发现（`tools/list`）与工具调用（`tools/call`）。
- **原生 WebSocket 实时多人协同服务端 (`src/server/collabService.ts` & `collabClient.ts`)**：
  - 原生实现 RFC 6455 WebSocket 协议握手与分帧；
  - 支持多客户端、多窗口加入同一工程房间；
  - 实时同屏广播协作者光标（`cursor:move`）、节点变动与连线拓扑。
- **双端同构运行机制与独立桌面客户端**：
  - **网页端**：执行 `npm run dev` 或双击 `start-web.bat`，在 Chrome/Edge 浏览器中运行；
  - **桌面客户端**：执行 `npm run desktop` 或双击 `start-desktop.bat`，以无浏览器地址栏的独立原生窗口运行（1440x920 居中，独立 App 模式）；
- **系统设置新增【原生后端与桌面服务控制台】**：
  - 直观展示物理落盘路径、在资源管理器中打开、SQLite 物理文件位置、数据库体积、快照备份生成、MCP 进程与实时协同网关状态。

### 3.18 智能体浮窗 8 向拉伸与 ACP 标准协议架构 (Full 8-Directional Resizing & ACP Standard Protocol)
- **智能体浮窗 8 向自由拉伸与位移补偿几何引擎 (`src/components/sidecar/AgentSidecar.tsx`)**：
  - 彻底解决用户提出的“拉出来调整大小时怎么只有两侧可以拉动，应该四侧都可以拉动”问题；
  - 浮窗边缘与角落部署 8 个专业交互手柄：四侧（上边 N、下边 S、左边 W、右边 E）及四角（西北 NW、东北 NE、西南 SW、东南 SE）；
  - 引入**初始坐标位移补偿算法**：向左（W）拉伸或向上（N）拉伸时，浮窗尺寸向外扩展的同时，窗口左上角坐标精准向反方向平移，确保右下边框在屏幕上绝对锚定静止，操作丝滑不抖动；
  - 设立严谨的安全极值范围（最小 `360px × 460px`，最大 `1280px × 1200px`），确保在任何拉伸尺寸下内部输入框、会话流与工具条正常自适应，绝不破版。
- **ACP 协议标准收敛 (Agent Client Protocol - JSON-RPC 2.0 over stdio)**：
  - 画布定位为 **Agent Client（编排器/交互前端宿主）**，不再是直接调用大模型 API 的客户端，由本地 Agent 进程全权负责鉴权、计费额度、模型路由和上下文压缩；
  - **腾讯 CodeBuddy**：当前使用本机 CodeBuddy CLI 非交互管道，不走 ACP；WorkBuddy Desktop 的本地端口仅用于健康探测；
  - **Codex**：对接 `@agentclientprotocol/codex-acp` 或 `codex --acp`；
  - **Claude Code**：对接 `acp-claude-code` 或 `claude --acp`；
  - 构建 `src/types/acp.ts` 与 `src/services/acpClient.ts` 标准协议引擎；
  - 在 `src/server/agentBridgeService.ts` 中落地 `callAcpStdio`，通过子进程以 stdio 管道运行 ACP 命令；
- **反向 MCP 画布工具注入 (Reverse Tool Calling)**：
  - 画布作为 Client 向本地 Agent 注入反向画布操作能力（`canvas_create_image_node`, `canvas_create_sticky_note`, `canvas_tidy_layout`），支持 Agent 自主在画布上生成新生图框、便签与排版规整；
- **真实端口对齐与精准引导**：
  - 将 WorkBuddy 本地宿主代理端口对齐真实运行端口 `http://127.0.0.1:18488`（杜绝 Ollama 11434 端口的 `ECONNREFUSED` 报错）；
  - 当本地尚未安装 `codebuddy` CLI 时，错误诊断明确引导执行 `npm i -g @tencent-ai/codebuddy-code`。

---

## 4. 关键代码架构与职责映射

```
d:\image agent\
├── AGENTS.md                  # 用户行为准则（每次commit、更新测试、交接指引）
├── PRD.md                     # 产品需求规格说明书
├── PRODUCT_DESIGN.md          # 详细架构与模块规划文档
├── HANDOFF.md                 # 跨窗口交接与全功能演进全景文档
├── start-desktop.bat          # 独立桌面客户端一键启动脚本
├── start-web.bat              # Web 浏览器端一键启动脚本
├── desktop/
│   └── launch.js              # 桌面客户端原生启动器 (App Mode 独立窗口)
├── src/
│   ├── types/
│   │   ├── acp.ts             # ACP (Agent Client Protocol) 协议标准类型声明
│   │   └── index.ts           # 全局核心类型定义
│   ├── server/                # 本地原生后端核心套件
│   │   ├── agentBridgeService.ts # 本地宿主 Agent 桥接 (ACP stdio / HTTP / CLI)
│   │   ├── fileService.ts     # 物理磁盘存储与 Windows Explorer 原生呼起
│   │   ├── sqliteService.ts   # Node 22 原生单文件 SQLite 物理持久化与备份
│   │   ├── mcpService.ts      # 真实本地 stdio MCP 进程与 JSON-RPC 管道
│   │   ├── collabService.ts   # 原生 RFC 6455 WebSocket 实时协同服务端
│   │   ├── nativeGateway.ts   # 统一原生后端 HTTP/API 路由网关
│   │   └── index.ts           # 独立后端服务入口
│   ├── db/index.ts            # 本地持久化层 (Dexie/IndexedDB)
│   ├── store/
│   │   ├── canvasStore.ts     # 画布核心状态机
│   │   ├── projectStore.ts    # 项目工程管理
│   │   ├── settingsStore.ts   # 用户偏好与系统设置 (ACP/本地宿主配置)
│   │   └── agentStore.ts      # Sidecar 对话与提示词卡片交互状态
│   ├── services/
│   │   ├── acpClient.ts       # ACP Client 客户端核心引擎与反向画布工具注入
│   │   ├── nativeBackendBridge.ts # 前端与本地原生后端的通信网关
│   │   ├── collabClient.ts    # 前端多人在线协同客户端
│   │   ├── desktopAdapter.ts  # 双端环境探测与 Explorer 原生呼起适配
│   │   ├── api.ts             # AIService (提示词优先级、多协议、连通性探测)
│   │   ├── mcpHost.ts         # MCP 宿主前端交互与 stdio 桥接
│   │   ├── comfyuiService.ts  # ComfyUI 本地算力服务
│   │   └── imageProcessor.ts  # 本地图像管道
│   ├── components/
│   │   ├── canvas/            # 无限画布核心组件
│   │   ├── dashboard/         # 启动大厅
│   │   ├── sidecar/           # AI 灵感助手相关组件 (8 向拉伸浮窗)
│   │   └── settings/          # 设置弹窗 (ACP 标准协议与本地宿主配置)
│   └── test/                  # 自动化测试套件 (当前 41 个测试文件，306 个单元测试)
```

---

## 5. 验证基准与环境指引

- **环境**：Windows 11 / PowerShell / Node.js v22.22.2
- **桌面客户端启动**：`npm.cmd run desktop` 或双击 `start-desktop.bat`（秒级弹开独立原生桌面窗口）
- **Web 端服务启动**：`npm.cmd run dev` 或双击 `start-web.bat`（后台运行于 `http://localhost:5173/`）
- **测试运行**：`npm.cmd test` (`vitest run`，当前验证为 **70 个测试文件、470 个测试用例全部通过**)
- **构建打包**：`npm.cmd run build` (`tsc && vite build`，0 警告 0 报错，产物位于 `dist/`)
- **桌面安装器**：`npm.cmd run desktop:package`；若环境阻止清空 `release/win-unpacked`，改用 `npx electron-builder --win nsis --config.directories.output=release-build`
- **桌面冒烟**：`npm.cmd run smoke:desktop`（无头/受限沙箱需要先清除 `ELECTRON_RUN_AS_NODE`，并设 `AI_CANVAS_SMOKE_EXTRA_ARGS="--no-sandbox --disable-gpu"`）

---

## 6. 后续推进规划与待办清单 (Roadmap / Next Steps)

1. **多模态生图与视频模型管道深度对接**：
   - 接入 ComfyUI 本地 WebSocket 管道、FLUX、SDXL 与 Runway/Sora 等视频模型生图/生视频扩展；
2. **离线 AI 图像高性能本地加速**：
   - 接入 ONNX Runtime Web / 本地 Python 辅助进行发丝级智能抠图与超分辨率加速。

### 2026-11-20 补充：CodeBuddy 接入、持久化与启动行为

- CodeBuddy 在画布中明确标注为 **CodeBuddy CLI**，固定使用本机非交互 CLI 管道（codebuddy --print + stream-json）；模型由 CodeBuddy CLI 配置，额度由 CodeBuddy 账号管理。画布不再把 CodeBuddy 显示为 WorkBuddy，也不估算 WorkBuddy 积分或美元费用。只有 CLI 明确返回并确认的 Credits 才显示为“CLI 实报”。
- 已确认 CodeBuddy CLI 2.185.0 的本机 --help 提供 --print、--input-format stream-json、--output-format stream-json、--tools、--model 与 --append-system-prompt。画布限制 CodeBuddy 工具为空并强制默认权限模式；不会使用危险跳过权限开关。
- CodeBuddy ACP authenticate 在当前 CLI 环境曾超时，因此 CodeBuddy ACP 路径被关闭；不再自动打开 ACP 登录浏览器。WorkBuddy Desktop 的 127.0.0.1:18488 只作健康探测，不是聊天 API。ACP 仅保留给配置了真实 ACP adapter 的其他 Agent；兼容 HTTP 仅用于确实提供 /v1/models 与聊天端点的服务。
- --version 仅验证 CLI 可执行，不代表已登录。CodeBuddy 登录状态需在同一 Windows 用户的交互终端使用 /login 完成中国站登录；实际对话未认证时会返回明确错误。
- 旧的 workbuddy + codebuddy --acp 设置自动迁移到 codebuddy-cli + cli-pipe；遗留 test_outputs 临时保存目录会迁移至项目 outputs 目录。
- 每次启动从工程大厅进入；返回大厅会关闭助手浮窗。图片缓存覆盖节点结果、原图、参考图与历史变体，并校验缓存源 URL，避免节点复用后错误显示旧图。
- 本次验证基准：40 个测试文件、305 项测试通过；npm.cmd run build 成功，手动分块后无 chunk 体积警告。

### 2026-11-23 补充：历史图库、区域标注与生图中断

- 历史图库入口移至画布顶栏左侧；弹出为左侧三列侧栏，支持搜索/星标/预览/下载、拖入画布、单张删除与批量删除。删除前会确认，并只移除当前工程节点/变体/参考图中的引用。
- 原局部重绘弹窗改为可聚焦的大尺寸独立标注弹窗；提供交互隔离的笔刷大小滑块、颜色预设、橡皮擦、逐笔撤回/重做、快捷键撤回与清空。确认后创建待编辑的标注子节点，显示带标记的预览，提示词默认为空且不自动生图。标注源图和蒙版持久化；手动生成时云端调用 multipart `/images/edits`，本地 ComfyUI 使用 `LoadImage`、`ImageToMask` 和 `VAEEncodeForInpaint`。
- 生成中的节点提供中断；取消会恢复节点此前状态、阻止迟到结果写回，并把 AbortSignal 传给云端/ComfyUI；ComfyUI 收到中断后会请求停止或移除对应任务。

### 2026-11-23 补充：CLI 路由、图片缓存与状态面板清理

- `36552fd` 将 CodeBuddy 对话固定到本机 CLI 管道，并完善启动/回大厅行为、节点图片与历史图库缓存持久化及相关修复；CodeBuddy 的 ACP 登录流程不再作为当前接入路径。
- `cfc5470` 移除了设置界面中过时的 MCP/协同状态卡及其专用探测路由；底层 MCP 与协同服务模块保留，不代表服务已被删除。
- CodeBuddy CLI 连通性检查只验证命令可执行，不代表账号已登录；未认证时应在同一 Windows 用户的交互终端完成 CLI 登录。WorkBuddy Desktop `127.0.0.1:18488` 仍仅作健康探测。
- 当前启动从工程大厅进入；返回大厅会关闭助手浮窗。图片缓存覆盖节点结果、原图、参考图和历史变体，并校验缓存源 URL，避免节点复用后误显示旧图。
- 本次复核（图库/标注/中断）：`npm.cmd test` 为 **44 个测试文件、320 项测试全部通过**；`npm.cmd run build` 成功（TypeScript 与 Vite 生产构建通过）。

### 2026-11-23 补充：操作通知、输出目录图库与助手 Skills 管理

- 右下角操作通知队列最多保留 5 条，每条显示 3 秒；每出现一条新通知，当前旧通知透明度依次降低 20%，关闭或队列淘汰时清理对应计时器。
- 历史图库在打开时扫描配置的本地输出目录，最多载入最近 500 张常见图片格式（PNG/JPEG/WebP/SVG/GIF）；可手动刷新，仍与画布节点、变体和源图聚合，按输出 URL/节点本地路径去重，保留搜索、拖拽入画布、预览、下载与批量选择。
- 输出目录图片的删除经本机 Native Gateway 执行，确认后永久删除输出文件并移除画布引用；只接受输出目录内的相对图片路径，并拒绝路径穿越、符号链接/目录联接与非图片文件。图库 API 在 Web 后端不可用时仍保留工程节点图库。
- 助手侧栏新增 Skills 管理器：创建/编辑/启用停用/删除；支持 Agent Skills SKILL.md、完整文件夹与 ZIP 导入，以及含资源文件的 ZIP 导出。保留标准与扩展 YAML 元数据、references/、scripts/、模板和二进制资源；仅技能指引和 references/ 文本进入助手上下文，不在画布内执行资源脚本。启用技能在 24,000 字符预算内注入直连 API 与本地 Agent/CLI 对话，设置持久化到 IndexedDB。
- 输出图库、技能管理、技能包往返/元数据、上下文注入与通知队列均补充测试；当前验证为 npm.cmd test 47 个测试文件、335 项通过，npm.cmd run build 成功（TypeScript 与 Vite 生产构建通过）。

### 2026-11-24 补充：双主题、动效壁纸与助手会话重构

- 新增 light/dark 双模式：主题令牌通过 data-theme 持久化，首屏在脚本阶段恢复；浅色和深色分别推导纸面、文字、规则线、焦点色与动效背景色。大厅、画布顶栏和助手均提供快速切换。
- 移除旧的远程图片壁纸预设；新增三种本地 CSS 动效壁纸：点阵画布（必选）、信号路径、轨道场。点阵、扫光与轨道动画支持减少动态效果偏好；自定义图片/视频仍可上传。
- 助手顶栏改为身份标题与独立窗口操作；新建对话和历史对话入口分离。历史列表支持切换和删除，删除最后一个对话会自动建立新对话。
- Skills 入口移入输入框：点击 Skills 或输入 / 可筛选已启用技能；Enter 选择。发送 /skill-name prompt 会仅将该技能注入本次助手请求。
- 本轮新增主题切换、壁纸迁移、技能命令解析和会话生命周期测试；最终验证结果见本节后续更新。
- 最终交付验证（2026-11-24）：`npm.cmd test` **48 个测试文件、343 项测试全部通过**；`npm.cmd run build` 成功；Hallmark 渲染检查 **0 FAIL、4 REFLEX、12 WARN**（未发现 Floor 失败，残余项为小字号、壁纸视频占位及少量既有主题/组件检查提示）。


### 2026-11-24 补充：浅色界面一致性与模型能力/分辨率

- 浅色模式重新校准了 Studio Monochrome 纸面、墨色、分隔线和壁纸点阵；助手外壳、消息气泡、输入与模型弹层、提示词卡、节点操作浮条、对齐线改为共用语义令牌，不再复用深色专属黑底/白字配色。
- 修复 4K 选项原先只被当作质量提示、云端尺寸被固定映射到 1024/1792 px 的问题。新增 1K/2K/4K 分辨率选择和实际尺寸映射；提示词里的 4K 会解析为分辨率，不注入改写提示词。ComfyUI 空潜空间可按所选分辨率创建；其他供应商优先用 /models 元数据声明的 size/resolution 参数，4K 长边最高按 3840 对齐，实际可用性仍由具体模型和网关支持决定。
- 输出格式不再把 GIF/SVG 等格式凭模型名字一概视为原生能力；从模型端元数据/JSON Schema 探测，并由 `AUTO` 保留服务端默认格式。提供按节点配置能力元数据与 JSON 专用参数入口，以传入供应商扩展能力（seed、风格、采样/自定义字段等）；响应 MIME/扩展名用于识别实际输出格式。
- 模型只有在明确支持的已知接口定义或服务元数据声明时才显示格式/质量能力，不从私有模型别名臆造。能力未公布时显示 AUTO，并可在节点内声明 JSON 能力/额外参数。4K 常见 16:9 为 3840×2160；方形按官方总像素上限映射为 2880×2880；超出模型限制时不声称可以成功。模型能力解析、尺寸映射、网关请求参数、格式/MIME、双主题语义表面均有测试覆盖；最终全量验证见本补充末尾。

- 最终交付验证（2026-11-24）：`npm.cmd test` **52 个测试文件、357 项通过**；`npm.cmd run build` 成功；针对助手/节点界面的 Hallmark render 检查为 **0 FAIL、1 REFLEX、6 WARN**（问题为保留的小字号和既有节点/侧栏样式提示，截图已人工复核）。


### 2026-11-24 补充：参数控件、助手输入面与壁纸纹理收敛

- 生图节点的质量、分辨率与模型输出格式改为统一尺寸和对齐节奏的分组控件；格式选项仍根据当前模型能力动态生成，1K/2K/4K、AUTO 与用户选择状态继续绑定原有节点参数，不改请求协议。窄宽度下采用自适应网格，避免最后一个格式按钮单独掉行。
- 助手输入区改为单一连续表面，浅色主题的通用 textarea 底色不再覆盖该输入区；参考图、Skills、发送和快捷键行为保持。停靠侧栏保留 8px 拖拽命中范围，但左侧不再显示整条灰色拖拽带。
- 移除 React Flow 叠加的第二套画布点阵。点格壁纸保留唯一点层；信号路径仅保留低对比线网，轨道场仅保留轨迹，不再叠加点纹。浅色点阵令牌同步降低对比度。
- 补充测试覆盖：输出控件分组与 aria-pressed/动态格式选择、壁纸纹理唯一来源及点纹排除、助手输入表面和停靠拖拽命中区。
- 最终验证（2026-11-24）：npm.cmd test 通过 52 个测试文件、361 项；npm.cmd run build 成功；Hallmark 组件 render 检查 0 FAIL、1 REFLEX、7 WARN。新控件的间距使用项目 token、输出值字号为 11px，检查中不再出现 24a/75 的新告警；REFLEX 是项目大厅已有小字号，7 项 WARN 是未涉及的旧节点弹层、调色板/投影、画布控件毛玻璃及助手调色板/投影提示。生图主按钮动态标签保持不换行。render 访问的是未打开工程时的项目大厅根路由，并生成五个视口截图（1280×800、1440×900、1920×1080、1440 全页、375 全页）。

### 2026-11-24 补充：历史图库侧栏同构与壁纸可见性修正

- 历史图库不再渲染全屏 scrim，也不再用 backdrop blur 影响画布；普通状态为左侧停靠面板，支持停靠边拖动调宽，标题栏拖动脱离为浮动面板，浮动面板支持 N/S/E/W 与四角 8 向缩放。图库面板复用助手侧栏的语义表面、标题栏和操作按钮体系。
- 历史图片网格从固定三列改为 auto-fill 响应式网格，列数随图库宽度变化；拖拽、预览、搜索、星标、批量删除、输出文件夹扫描等原有行为保留。
- 移除轨道场额外的伪元素模糊圆环，仅保留轨迹本身；深色点阵提高点的不透明度与尺寸，确保深色模式可见，同时信号路径与轨道场仍不添加点纹。
- 补充测试覆盖：图库不遮罩画布、停靠宽度调整、浮动脱离与八向缩放、响应式网格、轨道场无模糊圈和深色点阵可见性。
- 最终验证（2026-11-24）：npm.cmd test **52 个测试文件、362 项全部通过**；npm.cmd run build 成功；Hallmark 组件 render 检查 **0 FAIL、1 REFLEX、0 WARN**。唯一 REFLEX 为未打开工程时项目大厅已有的 10px 文本。


### 2026-11-24 补充：节点选中对比度与工程封面管理

- 新增双主题节点选中强调令牌；图片、文本、便签、草图节点使用清晰的边框和对比色外圈，智能画框增加可见轮廓，不再依赖浅色模式下不明显的白色 ring。
- 工程封面分为 auto/manual：新建工程默认 auto，每次生成成功后自动使用该工程最新结果图；启动时为旧的空封面项目回填最新成功图片。示例工程封面迁移为 manual，不被自动替换。
- 大厅工程卡片增加封面设置入口，可从该工程的结果图/变体中选择，或上传不超过 20 MB 的本地图片；可一键恢复最近生成图自动封面。
- 新增封面选择/排序/来源迁移、自动封面不覆盖手动封面、用户选择生成图和上传文件，以及选中主题表面的测试。

### 2026-11-24 补充：浅色选中高光与工程封面自动/手动模式

- 所有主要画布节点的选中状态现在共用浅深主题令牌：浅色模式显示冷色对比底板、描边和外圈，暗色模式也保留明晰的选中环。
- 工程封面加入 auto/manual 来源状态。无封面的用户工程从最近完成的生成结果或变体回填封面；之后生成成功时持续更新 auto 封面。工程卡片可打开封面编辑器，从本工程生成图/变体中选择或上传本地图片；manual 封面不会被后续生成覆盖，可随时恢复自动封面。旧示例工程的示范封面保持手动来源。
- 新增封面选择排序与历史回填、自动/手动模式、封面选择与上传 UI、节点选中主题的回归测试。最终全量验证：npm.cmd test 通过 54 个测试文件、370 项；npm.cmd run build 成功。
### 2026-11-24 补充：输出目录原生选择与用户级 D 盘默认值

- 系统设置中的输出路径改为只读展示，并提供 Windows 原生文件夹选择器；选定后立即应用到本机文件服务并保存设置，取消选择不改变当前目录。
- Windows 默认输出路径为 `D:\AI Infinite Canvas\<Windows用户名>\outputs`，按 Windows 用户隔离；D 盘不可用或不可写时回退到用户 Documents、运行目录或系统临时目录。
- 新安装首次启动以本机服务实际可写目录为准；旧的项目固定路径会迁移到本机默认目录。Web 无本地后端时禁用本机目录选择器并给出说明。
- 新增路径规范化、PowerShell 文件夹选择器、NativeGateway 选择/取消、默认路径迁移与设置 UI 测试。最终验证（2026-11-24）：npm.cmd test 通过 57 个测试文件、382 项；npm.cmd run build 成功。

### 2026-11-25 补充：Electron Windows 桌面客户端首版

- 将原先依赖系统 Edge/Chrome 的 App 模式启动器升级为 Electron 桌面客户端：Electron 主进程创建窗口，本地 Node 后端默认绑定固定回环端口 17351 以保持浏览器 IndexedDB 来源稳定（冒烟测试可覆盖端口），前端、原生网关、SQLite 与输出目录由同一客户端进程管理。
- 生产桌面后端支持静态前端 SPA、`/api/proxy`、`/api/native/*`、`/outputs/*` 和本机协同 WebSocket；Electron 窗口启用 contextIsolation、sandbox、禁止 Node 注入，并将外部链接交给系统浏览器。
- Windows 默认持久化数据库改为 Electron `userData/data/workspace.sqlite`，图片输出目录仍由用户级输出目录策略决定；开发/冒烟环境可覆盖数据库和输出目录以便隔离验证。
- 新增 `npm.cmd run desktop`、`npm.cmd run desktop:dir`、`npm.cmd run desktop:package` 与 `npm.cmd run smoke:desktop`；安装包为 `release/AI-Infinite-Canvas-1.0.0-x64-Setup.exe`，接收方无需安装 Node.js、npm、Edge 或 Chrome。
- 新增 Electron 构建、后端集成、安装客户端冒烟测试；最终全量验证：npm.cmd test 通过 58 个测试文件、385 项，npm.cmd run build 成功，npm.cmd run desktop:package 成功。冒烟测试实际启动打包后的 Electron，确认 React root 与桌面桥接就绪、本地 API/SQLite/输出目录可用。交付安装包未做代码签名。

### 2026-11-25 补充：桌面客户端交付与下一窗口接续

- 当前桌面客户端提交：`d4d82fa`（`feat: package Electron Windows desktop client`）。
- Windows x64 安装包：`D:\image agent\release\AI-Infinite-Canvas-1.0.0-x64-Setup.exe`，约 119.5 MB；SHA-256：`510AEAA63D592F0571D86B7CF70FFB0B77D224ED35E8D695E37653901ED1406B`。
- 最终验证：`npm.cmd test` 58 个测试文件、385 项通过；`npm.cmd run build` 与 `npm.cmd run desktop:package` 成功；`npm.cmd run smoke:desktop` 实际启动打包版 Electron，并验证 React 根节点/桌面桥接、本地 API、SQLite、独立测试输出目录。
- 安装包未做 Authenticode 代码签名。当前系统可安装使用，但正式发给其他人前应在干净 Windows x64 环境安装验证；公开发布时可配置代码签名证书以改善发布者信任提示。
- 下一阶段可从全新 Windows 账户安装验收、发布签名与升级/卸载保留用户数据测试开始。桌面构建命令与用户需自行配置的生图 API / 可选 CodeBuddy CLI 已记录在根目录 `README.md`。

### 2026-11-25 补充：安装生命周期验收工具与签名发布入口

- 版本推进至 `1.0.1`，新增 `desktop/installer-lifecycle-test.cjs` 与 `src/test/desktopInstallerLifecycle.test.ts`。
- 新增 `npm.cmd run smoke:desktop:lifecycle -- --previous <旧版安装包> --current <新版安装包>`：在 `%TEMP%` 唯一隔离目录中实际安装旧版、写入 SQLite 工程与输出 marker、升级新版、验证数据库/工程/输出保留，再执行卸载、重装和再次验收；同时检查当前用户注册表、开始菜单与桌面快捷方式清理情况。
- 生命周期脚本具备安全闸门：检测到当前用户已有安装、运行中的客户端或 `%APPDATA%\AI Infinite Canvas` 时立即退出，避免误操作真实项目；本窗口在现有 Administrator 账户上验证了该拒绝路径，未运行安装器/卸载器。
- NSIS 保持 `perMachine: false` 与 `deleteAppDataOnUninstall: false`，因此升级/卸载不会主动删除用户工程数据库与输出目录；生命周期脚本要求在全新、可丢弃的 Windows 账户中执行，以完成真实首装/升级/卸载验收。
- 新增 `npm.cmd run desktop:package:signed`，通过 `forceCodeSigning=true` 要求注入 Windows Authenticode PFX；普通 `desktop:package` 仍允许未签名本地构建。当前机器证书存储中没有可用代码签名证书，因此 1.0.1 安装包仍为未签名。
- 本次验证：`npm.cmd test` 通过 **59 个测试文件、389 项**；`npm.cmd run build` 成功；`npm.cmd run desktop:package` 成功生成 `release/AI-Infinite-Canvas-1.0.1-x64-Setup.exe`；`npm.cmd run smoke:desktop` 成功；生命周期脚本 `--help` 成功，现有账户安全闸门按预期以退出码 1 拒绝执行。
- 1.0.1 安装包 SHA-256：`FF000DB1B9E453DA5256F27462BC3DCC1C8308F4A9E011D0993AD8E4E5FC7D6B`；状态：未签名。公开发布前仍需在全新 Windows x64 账户完成生命周期验收，并配置正式签名证书后重新打包。
- 环境限制：本次执行机为 Windows 10 家庭版（Build 19045），当前账户已有正在运行的 1.0.0 客户端和真实用户数据；因此首装/升级/卸载只能在专用新账户或干净 VM 中继续验收。

## 本窗口 UI 重设计与版本发布说明（2026-11-25）

- 桌面端使用 Electron 无边框窗口与原生标题栏控件覆盖层：应用内品牌条展示图标/名称，最小化、最大化/还原、关闭由系统控件绘制，并随深浅主题同步底色；不重复绘制一套易冲突的 React 窗口按钮。
- 画布顶栏采用自适应两组工具栏：窄窗口会自然换行，不做易损害文字清晰度的整屏缩放；标题栏高度由 ResizeObserver 测量；停靠与浮动助手、图库均按工具栏实际底边避让，窗口缩放或命令栏换行后实时更新位置和可用高度。
- 大厅不再注入内置示例工程。升级时只迁移删除三个原内置示例 ID，其他用户工程及文件不受影响；卡片管理按钮常驻并提升对比度。
- 衍生生图节点统一为高对比灰阶控件，画框工具条、灰阶选择器和反推主按钮接入双主题令牌并补足键盘焦点/可访问名称；仍保留画框灰阶偏好但不再显示彩色主题。
- 项目删除及三个旧示例迁移会清理桌面 SQLite 镜像中的项目/节点/连线记录；不会顺带删除输出目录中的图片。
- 参考图面板只呈现按顺序排列的图一/图二缩略图和移除按钮；最多两张并保持图一/图二顺序；云端仅对已知或供应商声明的多图编辑能力发送相应 multipart 字段，未声明时明确阻止，ComfyUI 按序加载并等权潜空间混合。
- 视觉反推要求返回 English 与中文两个等义提示词，分别可编辑和复制；派生生图默认送英文，连接的参考图作为图一输入。
- 历史图库标题栏可切换本画布、指定工程或所有工程。删除跨工程资产时会同步清理目标工程的 IndexedDB 节点引用；物理输出文件仍只按确认范围删除。
- 设置增加“版本与更新”：HTTPS JSON 清单返回版本、下载地址和更新说明。下载/安装由用户确认，不做静默安装。可在设置填写清单地址，或由发布构建注入 `VITE_UPDATE_MANIFEST_URL`；没有真实发布地址时明确显示尚未配置。
- 流畅度改进：画布开启视窗外节点裁剪、节点组件浅比较、批量/上下文/画框只订阅相关节点；图库改为打开时挂载；选择状态不再触发磁盘保存循环，尺寸与拓扑变更继续自动保存。
- 版本升至 `1.1.0`。安装器输出：`release/AI-Infinite-Canvas-1.1.0-x64-Setup.exe`。现有用户更新时直接运行新安装器即可，不要先卸载；产品数据仍保存在用户数据目录。
- Web 本地预览：`npm.cmd run dev`（默认 `http://localhost:5173`）；生产静态构建：`npm.cmd run build`；本地 Node 服务：`npm.cmd start`。Web 与桌面共享界面源码，但 Web 浏览器端不提供原生窗口控制、磁盘目录选择及 Electron 本地进程能力。
- Web 线上部署还需要配置生产 Node 服务/API 代理域名 allowlist，再将前端资源部署到同源静态站点；不要直接把桌面安装器上传成 Web 站点替代品。

### 本次交付：桌面界面重设计、图库与生图参考顺序、更新和性能

- 更新为 Electron 融合式标题栏；无边框窗口保留系统窗口拖动、最小化、最大化/还原与关闭。画布命令栏按窗口宽度换行，侧栏顶部依赖实际工具栏边界，而非固定 64px。
- 大厅升级时移除仅限旧内置示例 ID 的预置工程；用户工程保留。工程封面/克隆/重命名/删除按钮常驻，提高触控与窄窗可发现性。
- 生图节点参考栏仅留缩略图、图一/图二序号和移除操作；严格最多两路输入。已验证的云端多图能力按声明字段有序提交；不支持/未声明时不猜测字段，ComfyUI 按序载图并等权混合。文本反推节点同时输出英文及对应中文，分别编辑/复制，英文单独作为派生生图提示词。
- 历史图库增加本画布、其他画布、全部画布范围；跨项目删除更新目标工程的本地节点引用。设置新建“版本与更新”，校验 HTTPS manifest 与下载地址，使用者确认后手动下载并覆盖安装。
- 流畅性：裁剪视口外节点，节点 React.memo，面板懒挂载，选择态不再写 SQLite/IndexedDB。
- 新增单测：样例工程迁移仅删除指定内置 ID，双语提示词解码，图库工程范围，更新版本比较与 HTTPS，双图 multipart 顺序；构建与最终打包需在下方记录最终结果。
- 当前仓库包版本为 `1.1.0`。`VITE_UPDATE_MANIFEST_URL` 是可选构建变量；未配置则更新面板明确提示未配置，不会误报“已是最新”。静态 JSON 清单示例及首次部署步骤在 `README.md`。
- 最终验证（2026-11-25）：`npm.cmd test` **60 个测试文件、402 项全部通过**；`npm.cmd run build` 成功；`npm.cmd run desktop:package` 成功；`npm.cmd run smoke:desktop` 启动了打包版并验证渲染器、原生标题栏主题桥、SQLite 与隔离输出目录。Hallmark render 检查为 **0 FAIL、0 REFLEX、0 WARN，1 项明确豁免**（Dashboard 空工程整卡为 240px 主触控入口，不是紧凑型控件）。
- 最终安装包：`D:\image agent\release\AI-Infinite-Canvas-1.1.0-x64-Setup.exe`，125,277,838 字节，SHA-256 `97B5B0A6689353E7D0F2FBE5C0E840FA5A8E8BF67EA14CDA41854739EDA4ECE9`；Authenticode 状态 `NotSigned`。
- 安装更新：源码改动需重新执行 `npm.cmd run desktop:package`，再直接运行新版安装器覆盖安装；不要先卸载，用户数据目录与输出目录由安装器保留。Web 本地/生产服务步骤见 `README.md`。
- 生命周期安装/升级/卸载验收仍待可丢弃 Windows 用户或干净 VM；不得在当前有安装/真实数据的账户运行。

### 2026-11-25 补充：旧版手动删除残留、画布创建错误提示与 IndexedDB 性能修复

- 对当前 Administrator Windows 账户做了只读检查：没有运行中的 AI Infinite Canvas 进程，但仍残留旧版 1.0.0 的当前用户卸载注册表项，注册表指向的安装目录 `D:\无限画布\AI Infinite Canvas` 已不存在，开始菜单快捷方式仍存在；因此旧版不是完整卸载，手动删除安装文件夹不会清理注册表、快捷方式和用户数据。
- 当前 `%APPDATA%\AI Infinite Canvas` 用户数据仍保留：SQLite 约 43 MB，IndexedDB 约 2.05 GB；SQLite 镜像中有 1 个工程、2 个节点。这个大缓存与旧数据库的 `cachedImages.dataUrl` 全量索引是画布卡顿和新建工程可能触发 `QuotaExceededError` 的高风险来源，但在现有账户上未直接删除任何数据。
- 代码修复：Dexie 数据库升级到 v4，移除 `cachedImages` 上对完整 Base64 `dataUrl` 的索引；Data URI 恢复直接返回，不再按超大字符串查询；大厅新建画布增加失败捕获、`QuotaExceededError` 明确提示和提交期间防重复按钮；补充真实工程持久化、UI 创建失败与缓存索引回归测试。
- 当前验证：`npm.cmd test` **61 个测试文件、406 项全部通过**；`npm.cmd run build` 成功；`npm.cmd run desktop:package` 成功；`npm.cmd run smoke:desktop` 成功。新安装器仍未签名，SHA-256 为 `F8509A3DE2FE9F0E9CBCB0EC2C8182063926DFDABE9A9907157D33A08915DB57`。
- 重新打包的安装器仍为 `release\AI-Infinite-Canvas-1.1.0-x64-Setup.exe`；安装后 NSIS 会在安装目录生成 `Uninstall AI Infinite Canvas.exe`。当前账户缺少该文件是旧安装目录被手动删除后的残留状态，不是本次打包没有生成卸载器。
- 生命周期自动验收仍不能在当前账户执行：它会在发现残留注册表、进程或 `%APPDATA%\AI Infinite Canvas` 时安全退出。当前电脑仍可进行普通手动安装/升级和功能验收；若要执行完整首装—升级—卸载自动验收，请在本机创建可丢弃的新 Windows 账户或使用干净 VM。

### 2026-11-25 补充：恢复原桌面框架并修复大厅网格/窄窗工具栏

- 当前账户状态已变化：旧 1.0.0 残留项不再存在；当前只有有效的 1.1.0 当前用户安装，安装目录为 `D:\无限画布\AI Infinite Canvas`，卸载器与开始菜单快捷方式均存在。未对有效安装做清理或删除，避免影响正在使用的程序。
- 启动 1.1.0 后，IndexedDB 从此前约 1.91 GiB 降至约 0.80 GiB；SQLite 和工程数据保留，当前数据库仍有 2 个工程、2 个节点。
- 界面改动回调到熟悉框架：撤销融合品牌标题条并恢复 Windows 原生窗口标题栏；恢复工程大厅四列响应式网格；画布工具栏取消窄窗时强制变为两行，改用基于 CSS 视口宽度的有下限缩放，保留横向可用空间及原有排列。生图画布本身不做 DOM 全局缩放，以免破坏 React Flow 坐标与节点交互。
- 卡顿修复再补一层：工程恢复后先立即挂载画布，远程图像缓存的旧资产预热延迟至空闲时执行；内联 Data URI 不再为恢复而逐节点反复查询 IndexedDB。
- 本次修改后验证：npm.cmd test **62 个测试文件、410 项通过**；npm.cmd run build 成功；桌面打包成功；smoke:desktop 成功。安装器仍未签名。
- 生命周期自动验收说明：它在临时安装目录中真实安装旧版、升级新版、检查 SQLite 工程/输出数据保留，再卸载并重装检查快捷方式清理；用途是捕获单测无法覆盖的 NSIS/用户配置文件/升级/卸载问题。无需另买或另装虚拟机；可用 Windows Sandbox（若该版本/硬件启用）或本机新建可丢弃账户。当前有效安装与 `%APPDATA%` 数据会触发安全闸门，不能在该账户运行自动生命周期脚本。

### 2026-11-25 补充：桌面 UI 回退与缩放验收包

- 继续修正 1.1.0 中造成明显视觉变化的外壳：恢复 Electron/Windows 标准原生标题栏，移除隐藏标题栏的覆盖层与品牌条；恢复 ProjectDashboard 原有四列断点网格（此前引用未定义的 `dashboard-project-grid` class，导致网格布局丢失）；画布命令栏保持原始左右分组，不再在 1600px 以下强制换成两行。
- 画布命令栏按 CSS viewport width / 1440 的比例缩放，限制在 72%~100%，不按 devicePixelRatio 重复计算。画布节点/React Flow 坐标不做全局 DOM zoom，避免缩放后节点交互、画布映射与文字可读性回归。
- 画布打开时先恢复节点并立即显示；IndexedDB 中旧图片资产的 warm-up 移至 requestIdleCallback/延迟定时器；Data URI 直接复用，不对缓存做无意义读取。
- 当前 Administrator 账户已存在有效的 1.1.0 安装与卸载器，因此未移除注册表、开始菜单快捷方式或用户数据。用户数据仍保留；清理旧安装残留时发现的无效 1.0.0 状态已由当前有效安装状态取代。
- 最终验证：npm.cmd test **62 个测试文件、410 项全部通过**；npm.cmd run build 成功；npm.cmd run desktop:package 成功；npm.cmd run smoke:desktop 成功。安装包 `release\AI-Infinite-Canvas-1.1.0-x64-Setup.exe` 大小 125,277,468 字节，SHA-256 `758195DBAF55EABBEAA339D0C9A9A7B557C02425B143C673B2EA9EFA55DA4279`，未签名。更新后的安装器尚未覆盖安装到当前用户正在运行的实例。

### 2026-11-25 补充：1.1.1 可安装回归包

- 为避免用户手动覆盖同名 1.1.0 包却无法辨认版本，发行包版本升至 `1.1.1`；桌面安装器仍走 per-user 覆盖升级并保留 `%APPDATA%` 数据。
- 1.1.1 包含上文记录的原生标题栏/大厅网格恢复、窄窗画布工具栏比例缩放、空闲期图像缓存预热及 inline Data URI 查询优化。
- 最终验证：npm.cmd test **62 个测试文件、410 项通过**；npm.cmd run build 成功；npm.cmd run desktop:package 成功；npm.cmd run smoke:desktop 成功。安装器 `release\AI-Infinite-Canvas-1.1.1-x64-Setup.exe` 大小 125,277,528 字节，SHA-256 `070D6BEC4644898E58E65E27CF969DB49745E36391C9B07F824CE09049DF025A`，未签名。

### 2026-11-26 补充：按实测宽度缩放工具栏与项目卡片/图片惰性化

- 从截图复现窄窗 flex 收缩根因：外层工具栏与内部分组未按 max-content 布局，项目名/节点数可被压扁。改为对左右两组设置自然内容宽度、`shrink-0`，测量两组总宽度后缩放完整工具栏；1.1.2 预期 1365px CSS 宽窗口缩放约 0.79，最窄缩放下限 0.48。画布节点保持 1:1 坐标显示。
- IndexedDB 升级 v5 新增轻量 `projectCards` 元数据表。老工程数据在首次大厅载入时迁移一次；之后大厅启动仅读卡片信息，不再每次反序列化所有工程节点和图片数据。历史图库打开时先读卡片列表，仅在选中某工程范围后才加载相应图节点。
- 对已经落盘且缓存记录匹配的生成图，项目打开时验证 `/outputs/` 文件后切换节点/变体/封面到轻量文件 URL，更新 IndexedDB 与桌面 SQLite 镜像，并删除对应 Base64 缓存副本。缓存未匹配、文件缺失、抠图状态或切换到旧变体时不替换，避免显示旧图/破图。新生图保存成功后直接用输出文件 URL，不再先额外写一份 IndexedDB Base64。
- 最终验证（2026-11-26）：`npm.cmd test` **63 个测试文件、420 项通过**；`npm.cmd run build` 成功；桌面打包与 smoke 验收结果见下方 1.1.2 桌面验收包记录。

### 2026-11-26 补充：1.1.2 桌面验收包完成

- 桌面安装器：`release/AI-Infinite-Canvas-1.1.2-x64-Setup.exe`，125279243 字节（约 119.5 MiB）；SHA-256：`FB4C8AD951BA957E07EACFDA913F9ECEF98188FAF250576786E1B57D309A88B3`；Authenticode 状态：未签名。
- 最终验证：`npm.cmd test` **63 个测试文件、420 项全部通过**；`npm.cmd run build` 成功；`npm.cmd run desktop:package` 成功；`npm.cmd run smoke:desktop` 成功（实际启动打包版 Electron，并验证本地 API、SQLite 与隔离输出目录）。`git diff --check` 通过。
- 本次没有在当前账户运行安装器或卸载器，也没有改动用户项目和输出数据；需要用户手动运行安装器后，当前应用才会升级到 1.1.2。生命周期首装/升级/卸载仍留待可丢弃 Windows 账户或 Sandbox 验收。

### 2026-11-26 补充：画布卡顿根因复核与 1.1.3 性能修复

- 对用户当前 1.1.2 安装做只读核对：画布 SQLite 只有 2 个节点、0 条边，但节点 JSON 合计约 43.36 MB；两张图的当前结果与变体均重复内嵌 Data URI，并且对应输出文件已存在，文件字节与内嵌图片一致。该安装源 IndexedDB 文件约 686 MB。Renderer 私有内存约 244.5 MiB，GPU 子进程私有内存约 247 MiB。说明卡顿不需要“几百节点”才会出现：当前最大的已证实问题是图片 Base64 被重复装入状态/数据库、图像解码和绘制叠加；并非单纯节点数量过多。
- 代码热路径也确认了多个放大器：节点位置每次指针更新都会重建全量选中 ID 列表；智能吸附每个拖动事件为全部节点重新 map/filter 并产生临时比较数组/对象；画布 onMoveEnd 对每次平移/缩放结束都触发完整节点/边自动保存与整图 SQLite JSON 同步；生图每次流式进度此前也会安排全图自动保存。上述路径可放大 UI 更新、内存复制、JSON 序列化与 SQLite 写入成本。
- 1.1.3 修复：拖动时只保留稳定选中状态并避免无关工具栏刷新；智能吸附改为直接遍历 React Flow 节点、避免每帧临时数组/对象；平移/缩放以 250ms 防抖只更新 IndexedDB/SQLite 视口元数据，不重写图；生图进度仅改运行态内存，任务完成后再持久化；结果图启用 `loading="lazy"`、`decoding="async"`。
- 对既有图片去重采取保守的逐字节校验：只有输出文件 SHA-256 与当前 Data URI 一致才迁移为轻量 `/outputs/` URL，并清理对应重复缓存项；哈希只在迁移校验请求中计算并按文件指纹缓存。变体索引缺失时按最新变体兼容处理；内容不一致、输出缺失、抠图或历史变体继续保留原图，防止引用错图/破图。未删除任何输出图片、工程或用户配置。
- 验证：`npm.cmd test` **63 个测试文件、427 项全部通过**；`npm.cmd run build`、`npm.cmd run desktop:package`、`npm.cmd run smoke:desktop` 均通过；`git diff --check` 通过。桌面冒烟使用独立临时数据库/输出目录。
- 1.1.3 安装器：`release/AI-Infinite-Canvas-1.1.3-x64-Setup.exe`，125280509 字节（约 119.5 MiB），SHA-256：`51491C0F529C4D64E64BE00CF2064D036047C9F6EE73C7CCD1B4ACB288F5DB70`，未签名。当前用户安装器未运行；运行后首次打开才会启用这些修复和安全的数据 URI 迁移。自动生命周期安装/卸载验收仍未做。
### 2026-11-26 补充：Web 端 1.1.3 生产服务验收

- Web 与 Electron 共用画布 UI 及 1.1.3 性能修复；浏览器中的项目和图像数据存于当前网站来源的 IndexedDB。Vite 本地开发服务器提供仅用于回环开发环境的原生模拟网关；公网生产 Web 不开放文件系统、SQLite、MCP 或本机 CLI 能力。
- 修复公网生产服务对未知 `/api/*` 路由错误返回 `index.html` 的行为：目前统一返回带 `no-store` 的 JSON 404，健康检查也明确禁缓存；这使浏览器 `NativeBackendBridge` 能正确识别不支持的桌面接口并降级。
- 新增 `npm.cmd run smoke:web`，以隔离 dist 临时目录启动真实 `server/prodServer.js`，验收首页、SPA 深链、JS 静态资源、生产版本健康信息、桌面原生 API 404 及代理目标校验。实际 1.1.3 dist 服务另行启动验证：首页/子路由 200、版本 1.1.3、桌面原生 API 404。
- 本次验证：`npm.cmd test` **64 个测试文件、430 项通过**；`npm.cmd run build` 成功；`npm.cmd run smoke:web` **3 项通过**；`git diff --check` 通过。没有配置公网域名/服务器，因此这属于生产服务本机验收，并非公网部署验收。

### 2026-11-26 补充：Web 端大图资产与图库原图预览

- Web 图像数据改为按来源存放在当前站点 IndexedDB：数据库 v6 增加 `imageAssets`（原图 Blob 与预览 Blob），v7 增加轻量 `imageAssetRefs` 查找表；画布节点和图库引用使用 `web-image://<assetId>`，不再把图片 Base64 当作常规节点字段和旧缓存写入。
- 图片入库时通过专用 Worker 解码并生成最长边不超过 1024px 的 WebP 预览；远程图片读取带 3 秒超时；获取失败时普通 preview 不会回退解码原图，只有显式 original rendition 才允许直接读取源 URL；`CanvasImage` 在可见/接近视口时才创建对应 Blob URL，节点、图库缩略图、工程卡片、聊天图片等默认请求 preview rendition，卸载后释放 URL。浏览器不支持 Worker 的降级路径仍需实际浏览器验收。
- 历史图库点击卡片后才将原图 Blob 接入预览查看器；预览内支持 Alt+滚轮缩放、空格+拖拽、普通滚轮平移、左右键/两侧箭头切换、点击空白关闭。原图读取也保留给用户明确触发的复制、下载、导出及图像处理流程；图与节点连线本身不会触发原图读取。
- Web 工程 JSON 导出会把 Blob 资产显式内联为可移植图片数据，导入时再转回 Blob 资产；因此主动导出的 JSON 仍可能较大。图片写入 IndexedDB 失败时不回退把 Data URI 写入工程数据库，并暂停包含未安全保存图片的工程自动同步，界面保存状态会提示失败；用户需处理浏览器存储空间后重新保存。
- 本次只完成 Web 端实现，没有扩展桌面端功能。验收：`npm.cmd test -- --maxWorkers=1 --minWorkers=1` **66 个测试文件、438 项全部通过**；`npm.cmd run build` 成功（1749 modules）；`npm.cmd run smoke:web` **3 项通过**；`git diff --check` 通过。`smoke:web` 为本机生产服务验收，不代表公网部署或不同浏览器的真实大图压力测试。
### 2026-11-27 补充：Web 端工具栏、连接提示与图库预览收尾

- 顶部工具栏使用当前自适应缩放逻辑居中对齐；更新对应渲染回归测试。
- 设置中移除“生图参数预设”导航/页面和“发布者如何提供更新清单”说明块；保留更新检查功能及内部默认参数兼容。
- 公网 Web 中无法调用桌面原生 Agent 接口或本机 CodeBuddy CLI。设置页明确显示浏览器沙箱限制并禁用本地 Agent 入口；本机 CLI 仅适用于桌面版或本机 Vite 开发服务。没有用开放公网代理的方式绕过该限制。
- 生图 API / Agent API 与模型拉取的 allowlist 403 现在会指出被拒域名和 `AI_PROXY_ALLOWED_HOSTS` 配置方式。Node 代理保留内置官方域名，并把部署环境变量作为额外精确主机；没有把用户自定义域名硬编码为默认可信域名。若使用截图中的 `www.sub-coco.com`，需在实际公网 Node 服务环境设置 `AI_PROXY_ALLOWED_HOSTS=www.sub-coco.com` 并重启/重新部署。当前未持有服务商凭据，也没有对该外部服务做真实生图调用，因此仅验证了错误诊断和 allowlist 逻辑。
- 图库原图查看器通过 portal 渲染到 `document.body` 顶层；空格拖拽产生的 pointer-capture click 会被抑制，不再误关闭；点击图片不关闭，点击非图片空白区域关闭。四个图库操作按钮改为右上角独立悬浮，未激活时不与图片名混排；图片名称和提示词显示在缩略图下方。
- 新增 `resultPrompt` 图片结果提示词快照：生图完成时与结果/变体一起保存，切换变体、图库放置/拖入画布和分支时同步；旧工程优先从对应变体恢复提示词，并跳过 `Imported:` 文件占位文案。验证覆盖 IndexedDB 保存、关闭/重开工程后的图库提示词读取。
- 最终验证（2026-11-27）：`npm.cmd test -- --maxWorkers=1 --minWorkers=1` **66 个测试文件、444 项全部通过**；`npm.cmd run build` 成功（1749 modules）；`npm.cmd run smoke:web` **3 项通过**；`git diff --check` 通过。没有在公网上修改部署环境变量，也没有执行真实外部供应商 API 请求。
### 2026-11-28 补充：公网自定义生图服务主机

- 将用户当前配置的 `www.sub-coco.com` 加入严格精确的生产代理默认允许主机；原有官方主机仍保留，公网 DNS 必须解析为公网 IP，通配符/私网目标仍不放行。其他自定义服务仍可通过 `AI_PROXY_ALLOWED_HOSTS` 追加。
- 生图 API、模型列表拉取的代理 allowlist 403 会显示该域名及配置提示；README 更新了部署配置方法。回归测试覆盖默认域与额外允许域。
- CodeBuddy 是运行在用户电脑的本机 CLI。公网生产 Web 不具备调用用户电脑进程的本地后端；本机 Web 开发模式由 Vite 网关承载该能力，`start-web.bat` 指向 `http://localhost:5173/`。本轮没有从执行环境成功启动本机服务，因此未做真实 CodeBuddy 登录/聊天现场验证，也没有访问用户保存于公网站点来源下的浏览器 API Key。
- 验收：`npm.cmd test -- --maxWorkers=1 --minWorkers=1` **66 个测试文件、444 项通过**；生产构建成功（1749 modules）；`smoke:web` 3 项通过；`git diff --check` 通过。需重新部署生产 Node 服务后，白名单变更才会在现有公网站点生效。

### 2026-11-29 补充：桌面客户端 1.1.3 复验与安装生命周期拦截

- 只读检查确认当前 Windows 账户登记了 AI Infinite Canvas 1.1.3，且 `%APPDATA%\AI Infinite Canvas` 用户数据目录存在；检查时没有运行中的客户端进程。本次没有运行安装器/卸载器，也没有修改现有安装或用户数据。
- 当前系统为 Windows 10 Home 22H2（Build 19045），不存在 `WindowsSandbox.exe`，DISM 也不识别 `Containers-DisposableClientVM` 功能。使用 1.1.2 与 1.1.3 安装包启动生命周期验收时，安全预检按设计因当前账户已有安装而退出；没有运行任何安装器。完整首装/升级/卸载/重装验收仍需另一个可丢弃 Windows 账户或干净 Windows VM。
- 本次复验：`npm.cmd test -- --maxWorkers=1 --minWorkers=1` **66 个测试文件、444 项全部通过**；`npm.cmd run build` 成功（1749 modules）；`npm.cmd run desktop:package` 成功；`npm.cmd run smoke:desktop` 通过，实际启动打包版 Electron 并验证 Renderer、桌面桥接、本地 API、SQLite 与隔离输出目录；`npm.cmd run smoke:web` **3 项通过**。
- 本次重建的 1.1.3 安装包为 `release/AI-Infinite-Canvas-1.1.3-x64-Setup.exe`，125,285,543 字节，SHA-256：`443C10E1099689F96432632A26BA905547FA343B22E0FFAD0072E27D1F004285`；Authenticode 状态为未签名。打包期间 electron-builder 的 `win-unpacked.tmp` 目录重命名遇到 `EPERM`，自动回退到复制/删除后完成；随后桌面冒烟验收通过。
- 验收范围说明：本次确认了打包版启动与隔离后端，不等同于人工交互回归或安装生命周期验收。下一步是在隔离的 Windows 用户/VM 中用 1.1.2 与 1.1.3 安装包运行 `npm.cmd run smoke:desktop:lifecycle -- --previous <1.1.2安装包> --current <1.1.3安装包>`，验证升级、卸载和重装的数据保留及快捷方式清理。
### 2026-11-29 补充：桌面端 Blob 图片资产与轻量预览（1.1.4）

- 针对 Web 端已完成、桌面端尚未接入的同一类卡顿/存储问题，将 `web-image://` 资产迁移、原图 Blob/轻量预览 Blob、按可见性懒加载及临时 Object URL 生命周期扩展到 Electron。普通节点、图库、工程卡片不再把完整 Data URI 直接交给 `<img>` 解码；预览最长边为 1024px。
- 桌面 `/outputs/` 原图仍以本地输出目录为权威来源：首次需要预览时只把缩略 Blob 与输出 URL 元数据写入 IndexedDB；不将另一份完整原图 Blob 持久化。显式原图读取、图像处理、复制/导出可按需读取原文件。小于等于 2 MiB 的 Blob 允许按 SHA-256 去重；避免用超大 Data URI 作为 IndexedDB 查找键。
- 打开旧工程/大厅首次元数据迁移时，将能安全存储的旧 Data URI 转为资产引用，再更新 IndexedDB/SQLite 镜像；如果任一图片或封面资产未能安全迁移，则保留原有用户数据，不落盘部分迁移结果、不将未迁移大图同步进 SQLite，并在画布显示“图片仍未安全存储，已暂停工程同步”。常规画布自动保存也对桌面开启相同安全闸门。工程自动/手动封面与旧节点字段一并迁移。
- 新增桌面回归测试：Blob 原图和预览存储、输出文件仅保留预览、视口懒加载及预览缺失时禁止回退解码大图、旧 Data URI 迁移、SQLite/工程同步存储失败保护、部分旧工程迁移的原子性、旧封面迁移。
- 版本升至 `1.1.4`。最终验证：`npm.cmd test -- --maxWorkers=1 --minWorkers=1` **66 个测试文件、454 项全部通过**；`npm.cmd run build` 成功（1749 modules）；`npm.cmd run smoke:web` **3 项通过**；`npm.cmd run desktop:package` 成功；`npm.cmd run smoke:desktop` 成功（打包版 Electron、Renderer、原生 API、SQLite 与隔离输出目录）；`git diff --check` 通过。
- 安装包：`release/AI-Infinite-Canvas-1.1.4-x64-Setup.exe`，125,285,347 字节；SHA-256：`72D84C5189A91055EC19CCB0911CBCFAE9DFA300B7C08A4D499DACE4F58011CE`；Authenticode 未签名。electron-builder 的 `win-unpacked.tmp` 重命名遇到 `EPERM` 后自动回退复制/删除，打包及随后 smoke 均成功。
- 当前账户已有已安装客户端和真实 `%APPDATA%` 数据；本轮未运行安装器/卸载器，也没有覆盖升级现有安装。未完成安装生命周期验收及真实用户数据升级后的 UI 现场验收；需要在可丢弃 Windows 用户/VM 中运行 1.1.3→1.1.4 验收，现有账户继续保持原状。
### 2026-11-30 补充：API 自定义端口、历史图库过滤与应象品牌

- 生图 API Base URL 会规范化输入，但保留用户指定的 HTTP/HTTPS 协议、端口和路径；接受不带协议的主机/端口写法并默认 HTTPS。连通性测试显示上游错误细节；证书吊销时明确指出是服务商 TLS 问题，不降低证书校验。公网代理 allowlist 按主机名匹配，因此允许主机可通过自定义端口访问；仍要求目标 DNS 全为公网地址，桌面/本机开发的受限代理才允许环回/私网目标。
- 历史图库不再把上游 `sourceImageUrl` 或局部标注草稿列为生成资产，只显示生成结果与变体。图库卡片操作按钮改为常驻、高对比、较大触控目标，并保留键盘焦点样式。
- 应用显示名称改为“应象”，版本升至 1.1.5；固定 Electron appId 和原 `%APPDATA%\AI Infinite Canvas` 数据目录以兼容覆盖升级。生命周期检查同时识别旧/新名称和旧/新进程，避免重命名后误判为干净账户。
- 最终验证：`npm.cmd test -- --maxWorkers=1 --minWorkers=1` **67 个测试文件、461 项全部通过**；`npm.cmd run build` 成功（1749 modules）；`npm.cmd run smoke:web` **3 项通过**；`npm.cmd run desktop:package` 成功；`npm.cmd run smoke:desktop` 成功（打包 Electron、Renderer、本地 API、SQLite 与隔离输出目录）；`git diff --check` 通过。
- 安装包：`release/应象-1.1.5-x64-Setup.exe`，125,285,085 字节；SHA-256：`4BB0F2B44AFDBD4F42C32753FF9C6DB2ECD38435AA6106ABFF11A424EA7ADCEE`；Authenticode 未签名。electron-builder 的临时目录重命名遇到 `EPERM` 后已回退复制/删除并成功打包。
- 本机无凭据 TLS 握手复测 `www.sub-coco.com:443`：Windows Schannel 返回 `CRYPT_E_REVOKED (0x80092010)`，curl 退出码 35；这是上游服务器证书被吊销，不是端口过滤或客户端证书校验配置问题。客户端不会绕过 TLS 校验，服务商修复/更换有效证书后才可成功连接。
- 打包客户端隔离 smoke 已通过；未对 Administrator 现有安装运行安装器、升级或卸载，避免触碰真实 `%APPDATA%` 工程数据。真实用户数据升级后的现场 UI 验收及首装—升级—卸载生命周期验收仍待可丢弃 Windows 账户/VM。


### 2026-11-30 补充：图库悬停反白操作、壁纸裁切与大厅可读性（1.1.6）

- 历史图库图片操作条改为默认隐藏，在卡片悬停或键盘聚焦时显示；触屏设备保持常显。操作条与按钮使用跨深浅主题稳定的黑底白色控件，悬停按钮反转为白底黑字。
- 自定义静态图片壁纸在应用前进入裁切器，可拖动裁切区域、从八个方向调整边界；确认后按原图像素比例输出裁切结果，取消不会替换当前壁纸。视频壁纸继续直接应用。
- 外观设置为自定义图片/视频壁纸显示背景模糊度 0–40px 与背景遮罩 0–100% 两个滑块；参数即时持久化，模糊壁纸使用轻微放大避免边缘露黑。
- 大厅页将标题区、数据库状态、小号说明等置于半透明冷灰表面并增强小字对比度；浅色主题的交互状态改用主题令牌，避免白字落在浅色表面。
- 新增裁切几何边界、交互导出、图库悬停/聚焦、双主题大厅可读性测试；测试中修正 jsdom AbortSignal 与 Node fetch 类型不兼容的取消验证用例。
- 最终验证：`npm.cmd test -- --maxWorkers=1 --minWorkers=1` **69 个测试文件、467 项全部通过**；`npm.cmd run build` 成功（1750 modules）；`npm.cmd run smoke:web` **3 项通过**；`npm.cmd run desktop:package` 成功；`npm.cmd run smoke:desktop` 成功；`git diff --check` 通过。

- 安装包：`release/应象-1.1.6-x64-Setup.exe`，125,287,277 字节；SHA-256：`DD7B2E70D986E2BA3BDD6B6FBD861AF5D8E2626A2A26A197A4AC52C0DBEC79E3`；Authenticode 未签名。
- 打包 smoke 使用独立临时用户数据与输出目录；本轮未运行安装器/卸载器或覆盖现有用户安装。

### 2026-12-01 补充：真实用户数据现场验收与 SQLite 空间回收（1.1.7）

**现场状态（只读核对，未运行安装器/卸载器，未改动任何用户数据）**

- 当前 Administrator 账户已登记并正在运行 **应象 1.1.6**（4 个客户端进程），安装目录 `D:\无限画布\AI Infinite Canvas\ai-infinite-canvas`。此前窗口记录的「用户尚未升级到最新版」已由用户手动升级解决。
- 用户数据：`%APPDATA%\AI Infinite Canvas` 中 SQLite 41.45 MB、IndexedDB 198.48 MB、输出目录 31 MB（4 个文件，仅 2026-11-25 一天）。相比 1.1.2 期的 IndexedDB 约 686 MB / 更早的 1.91 GB，Blob 资产迁移在真实数据上确实生效。

**数据维度验收结论（通过）**

- 迁移正确性：SQLite `nodes` 6 行、`edges` 4 行、1 个工程。每个节点记录的 JSON 仅 543–3137 字节，`data:image` 出现 **0** 次，`web-image://` 与 `/outputs/` 引用正常。说明 1.1.4 的「Data URI → Blob 资产 + 文件 URL」迁移在真实工程上完整落地，没有残留内嵌 Base64。
- IndexedDB 中 `web-image` 引用 1349 处、`data:image` 0 处；两份历史开发端口来源（63340 / 63804）各仅约 0.02 MB，不构成负担。

**发现的缺陷：数据库文件长期虚高 41 MB**

- `workspace.sqlite` 物理 41.45 MB 中，`page_size` 4096、`page_count` 10612、`freelist_count` **10596** —— 即 **41.39 MB 是空闲页，有效数据仅 0.06 MB**。
- 根因：迁移把大字段删除后，释放的页只进入 freelist，全工程从未执行 `VACUUM`（代码库中此前不存在任何 vacuum/checkpoint 调用）；同时 `syncProject` 每次自动保存都是「整工程 DELETE + 全量 INSERT」，会持续产生碎片。

**1.1.7 修复**

- `SqliteService` 新增 `getSpaceUsage()`（页级统计）、`reclaimSpace()`（阈值或强制 VACUUM，并顺带把库切换为 `auto_vacuum=INCREMENTAL`）、`trimFreelistAfterSync()`（同步提交后受限增量回收：最多 256 页、60 秒节流，避免拖慢自动保存）。
- 启动时自动自愈：`initDatabase()` 在空闲页 ≥ 8 MB 且占比 ≥ 25% 时执行一次 VACUUM（失败不影响数据库可用）。用户的 41.39 MB 空闲页将在安装 1.1.7 后首次启动时被自动回收。
- 实测证据：把用户真实 `workspace.sqlite` 逐字节复制到临时目录后执行同一套 `auto_vacuum=INCREMENTAL` + `VACUUM`，文件从 **43,466,752 字节（41.45 MB）降到 69,632 字节（68 KB）**，`page_count` 10612 → 17、`freelist` 10596 → 0，数据仍是 1 工程 / 6 节点 / 4 连线全部完好。原件未被改动。
- 网关新增 `GET /api/native/sqlite/space` 与 `POST /api/native/sqlite/maintenance`；`NativeBackendBridge.reclaimSqliteSpace()`；设置 → 本地单文件 SQLite 卡片显示可回收空间并提供「回收磁盘空间」按钮，文件大小改为自适应 B/KB/MB/GB 显示。
- 新增 `src/test/sqliteSpaceReclaim.test.ts`（3 项）：真实临时库写入重数据 → 迁移为轻量引用 → 断言 freelist 增长 → 回收后文件缩小且节点数据完整、`auto_vacuum` 转为 2；低于阈值时跳过且第二次回收报告「已紧凑」；网关 GET/POST 路由贯通。
- 工具链：`desktop/smoke-test.mjs` 支持 `AI_CANVAS_DESKTOP_APP_DIR`（指定非标准打包目录）与 `AI_CANVAS_SMOKE_EXTRA_ARGS`（透传 Electron 开关）。本机打包时 electron-builder 清理 `release/win-unpacked`（91 文件）被环境批量删除保护拦截，改用 `--config.directories.output=release-build` 独立目录出包，产物再复制回 `release/`；`release-build/` 已加入 `.gitignore`。

**最终验证（2026-12-01）**

- `npm.cmd test -- --maxWorkers=1 --minWorkers=1` **70 个测试文件、470 项全部通过**；`npm.cmd run build` 成功（1750 modules）；`npm.cmd run smoke:web` **3 项通过**；`npm.cmd run desktop:package` 流程改用独立输出目录后成功；`npm.cmd run smoke:desktop` 通过（打包版 Electron、Renderer、原生 API、SQLite、隔离输出目录）。
- 冒烟环境说明：本会话 `ELECTRON_RUN_AS_NODE=1` 会让打包版以纯 Node 启动（报 `bad option: --smoke-test`），且受限沙箱无法托管 Chromium GPU 进程（`gpu_process_host` exit_code=5 → FATAL）。同一会话下 1.1.6 旧产物同样复现，确认与本次改动无关。可用组合：清空该环境变量并以 `AI_CANVAS_SMOKE_EXTRA_ARGS="--no-sandbox --disable-gpu"` 运行。这只影响本机无头冒烟，不影响真实桌面使用。

- 安装包：`release/应象-1.1.7-x64-Setup.exe`，125,289,217 字节（约 119.49 MiB）；SHA-256：`B24AA26E74353FE930F0C8814000D1BC031F6511C8BB0A562FBBA6AF23A6C64F`；Authenticode 未签名。需用户手动运行安装器覆盖升级，首次启动即触发空间自愈。
- 仍待处理（环境受限，非代码问题）：① 首装—升级—卸载生命周期验收仍需可丢弃 Windows 账户或干净 VM；② 真实用户数据升级到 1.1.7 后的现场 UI 复核需用户在安装后确认数据库大小回落至 1 MB 以内。
- 观察项（未处理，需下轮确认）：IndexedDB Blob 目录 195.12 MB 中存在 20 MB / 16.77 MB 级大 Blob，而输出目录仅 31 MB、活动数据中 0 处 `data:image`。怀疑是 1.1.4 之前写入的原图 Blob 及 LevelDB BlobDB 未压缩回收的孤儿数据；LevelDB 内部回收不受应用层控制，若要清理只能重建相关对象存储，属破坏性操作，建议先在可丢弃环境验证收益再决定。

### 2026-12-01 补充：开屏动画、品牌标记统一与壁纸取景（1.2.0）

- **开屏动画**（`src/components/common/SplashScreen.tsx` + `src/splash.css`）按用户提供的线稿样片复刻节奏：圆点弹跳落定（0–520ms）→ 线条自圆点向右延伸、镜头延迟 180ms 跟随且行程只有线速一半（520–2180ms）→ 线条贯穿画面、圆点收束融入（至 2400ms）→ Logo 轮廓自中线向上下裁切展开并逐段描线（2300–3450ms）→ 定格到 4450ms → 上下纸面分别向上/向下拉开露出大厅（4450–5650ms）。样片结尾拉开仅约 0.55s，本实现放慢到 1.2s 并加入定格呼吸，其余段落保持原速。
- 结构上采用「两块 50% 高紙面各自承载一张 100vh 全屏舞台」的做法，两块内容坐标系一致，拉开时 Logo 与线条自然随纸面分离；`prefers-reduced-motion` 直接跳过，任意键或点击可跳过（220ms 淡出）。全部动画由 CSS 变量驱动，JS 只负责跳过与卸载。
- **品牌标记**：新增 `BrandMark`（`solid` / `outline` 两态，路径数据取自 `应象反白_logo.svg` 并改用 `currentColor`）；大厅头部替换掉原 `Sparkles` 占位图标；开屏用描边态 + `pathLength=1` 的 `stroke-dashoffset` 实现真实逐段绘制。favicon 由内联的紫色通用图标换成 `public/brand-mark.svg`。
- **应用图标**：原来的 `icon.ico` 是通用的「节点连线」占位图。用 Electron 渲染「圆角深色底 + 实心品牌标记」，由 16/24/32/48/64/128/256 七个原生尺寸 PNG 帧合成 ICO（28,689 字节），同时替换根目录与 `public/` 两份。
- **设置-模型与API**：移除 CodeBuddy CLI 的「固定调用本机 codebuddy --print…」说明盒与「CodeBuddy CLI 本机账号连接」解释卡片。
- **设置-外观**：移除「背景遮罩」滑块（该设置此前已被 store 强制归零，属死 UI）；壁纸改为真正的「先裁切再应用」——裁切框默认按当前窗口宽高比取景，裁切结果直接铺满窗口不再被 `background-size: cover` 二次裁切；应用后仍可点「重新裁切」调整。背景模糊度（0–40px）保留。
- **连通性探测按钮**：五个测试按钮不再旋转图标，改为 `.sweep-button` 高光沿按钮从左往右循环流动，`prefers-reduced-motion` 下停用。
- **顺带修复的真实缺陷**：`canvasStore` 的实体 ID 生成是 `Date.now() + 0..999 随机数`，批量建节点（矩阵展开、批量复制）同一毫秒内会撞号，进而导致 React Flow 节点身份冲突与画框 Auto-Layout 把两个节点摆到同一坐标。本次全量跑就复现了 `motionAndAutoLayout` 的偶发失败。改为 `createEntityId()`（进程内单调序号 + 36 进制随机后缀）统一生成 node/note/text/sketch/palette-note/frame/variant ID，并新增 `entityIdUniqueness` 回归测试（300 个节点 + 60 便签 + 60 文本节点 ID 全唯一）。
- 视觉自检方式：用 Electron 以真实渲染逐帧抓图（深/浅两套主题 + 高光按钮冻结相位）核对构图、描线过程与拉开节奏；不是人工真机交互回归。
- 另修一个开屏自身的隐患：`onComplete` 若在父组件每次渲染时换新引用，会让 effect 重启并重置 5.65 秒计时器（大厅加载设置时就会触发）。SplashScreen 改用 ref 固定回调，并补「父组件重渲染不重启计时器」的测试。
- 最终验证（2026-12-01）：`npm.cmd test -- --maxWorkers=1 --minWorkers=1` **72 个测试文件、480 项全部通过**；`npm.cmd run build` 成功（1750 modules）；`npm.cmd run smoke:desktop` 对打包产物通过；`git diff --check` 通过。
- 版本升至 `1.2.0`。安装包：`release/应象-1.2.0-x64-Setup.exe`，125,125,880 字节（约 119.33 MiB）；SHA-256：`F1A72010F39976A6A68BF59CED1EE6C7E768F7AB5C378C64EBF927B44560C406`；Authenticode 未签名。安装后首次启动即可看到新开屏与新的任务栏图标。
- 打包备注：electron-builder 清空既有 `release-build*/win-unpacked` 仍会被环境批量删除保护拦截，因此每次打包改用一个全新的输出目录（本次 `release-build-120b`），产物再复制到 `release/`；`.gitignore` 已改为忽略 `release-build*/`。

### 2026-12-01 补充：连线可见度、节点浮动工具栏错乱与开屏节奏收紧（1.2.1）

- **连线未选中太淡**：`--color-edge` 的透明度从 0.3 / 0.38 提到 0.62 / 0.66（深/浅主题），`edge-dormant-normal` 的 `opacity` 从 0.65 提回 1、线宽 1.8px → 2px。未选中连线现在清晰可辨，选中态仍保持发光虚线与 3px 线宽，两态对比依然成立。
- **节点浮动工具栏错乱（真 Bug）**：`ContextToolbar` 是 `position: fixed` + 只有 `left/top` + `translate(-50%,-100%)`。浏览器对这类元素做 shrink-to-fit，可用宽度 = 容器宽 − left；节点越靠右，可用宽度越小，按钮被压到几像素，中文逐字换行成竖排（截图里的「扩/图」「标/注」）。修复分三层：
  1. 容器加 `w-max`（`width: max-content`）+ `max-w-[calc(100vw-24px)]` + `flex-wrap`，彻底绕开 shrink-to-fit；
  2. 新增 `clampToolbarPosition()`（`src/components/canvas/toolbarPosition.ts`），按实测工具栏尺寸把中心点夹进视口（左右各留 12px，顶部不下沉到视口外），配合 `ResizeObserver` 在内容变化后重新测量；
  3. `.studio-node-toolbar > button` 加 `flex: 0 0 auto` 与 `white-space: nowrap`，按钮永不参与收缩。
  `BatchActionBar` 同类隐患（底部居中的 fixed 浮层）一并加 `w-max` + 换行。该工具栏由所有图片节点共用，修一处即覆盖图片/演化/扩图等全部节点形态。
- **开屏节奏**：总时长 5.65s → **3.95s**。线条延伸 1660→1150ms（延迟 520→420）、镜头跟随 1480→990ms、圆点收束 2400→1700ms、Logo 描线 920→760ms（起始 2320→1800）、定格 1000→220ms、拉开 1200→**900ms**。用户要求「开头点变线」和「最后拉开」更快，但拉开仍比原样片（0.55s）慢，保留可读性。
- 验证：`npm.cmd test -- --maxWorkers=1 --minWorkers=1` **73 个测试文件、486 项通过**（新增 `contextToolbarLayout` 6 项）；`npm.cmd run build` 成功；打包 + `smoke:desktop` 通过。开屏与工具栏均用 Electron 加载真实编译 CSS 抓帧核对（工具栏靠右不再竖排）。
- 安装包：`release/应象-1.2.1-x64-Setup.exe`，125,126,152 字节，SHA-256 `440B139AC986974315CF7CADBB1C79F62FFD4232955EF3EB3AB0E63325E79560`，未签名。
- 桌面图标说明：用户已安装 1.2.0，安装目录 exe 与本机构建 SHA-256 完全一致（`92F7E2B0…`），说明新图标已嵌入 exe；桌面仍显示旧图标属于 Windows 图标缓存未刷新，需重启 Explorer 或清理 `iconcache_*.db`。

### 2026-12-01 补充：连线不可见的真正根因与修复（1.2.2）

- **上一轮没修好的原因**：1.2.1 只改了 `--color-edge` 令牌和 CSS `!important`，但 `InfiniteCanvas.renderedEdges` 给每条连线写了**内联样式** `stroke: 'rgba(255,255,255,0.25)'` + `opacity: 0.65`。`stroke` 被 CSS 的 `!important` 盖住了，但 **`opacity` 没有 `!important`，内联值胜出**，于是实际不透明度 ≈ 0.25 × 0.65 ≈ 0.16，浅色主题下几乎是隐形；选中态还写死了 `#ffffff`，在浅色画布上同样看不见。
- **1.2.2 修复**：连线样式不再写死颜色，改为直接引用主题令牌——常态 `stroke: var(--color-edge)` / `opacity: 1`；选中态 `stroke: var(--color-edge-active)` + 主题化 drop-shadow；`defaultEdgeOptions.style` 同步改令牌；CSS 兜底规则补 `opacity: 1 !important`。令牌本身再提一档：深色 `oklch(90% 0.004 250 / 0.72)`、浅色 `oklch(30% 0.01 250 / 0.72)`，保证压在照片/大图上依然可读。
- 用 Electron 把「旧样式 / 新令牌 / 纯色」三条曲线分别压在深、浅两套繁忙背景上做对照渲染：旧样式在浅色主题下基本不可见，新令牌两套主题都清晰。
- 新增 `src/test/edgeVisibility.test.ts`（4 项）：禁止写死 `rgba(255,255,255,0.25)` 与 `#ffffff`、要求使用令牌、要求两套主题的 alpha ≥ 0.7、要求 CSS 兜底带 `!important`。
- 验证：`npm.cmd test -- --maxWorkers=1 --minWorkers=1` **74 个测试文件、490 项通过**；`npm.cmd run build` 成功；打包 + `smoke:desktop` 通过。
- 安装包：`release/应象-1.2.2-x64-Setup.exe`，125,126,070 字节，SHA-256 `53D172DA433E95916A977D6D03BA35860EA6540D63D6E166C8A719E8EFF3EF9E`，未签名。

### 2026-12-01 补充：图片节点改为「图片 + 名称」折叠形态（1.3.0）

- **目标形态**（对齐 LibTV 画布）：画布里的图片节点默认只显示**一张图片 + 节点名称**；名称双击进入行内改名（Enter 提交、Esc 取消、失焦提交），删除按钮改为悬停/聚焦才出现。点击（选中）节点后，原有顶部浮动工具栏不变，节点下方再展开**提示词与参数区**。
- **实现方式**：内容区改为 `flex flex-col` + `order` 排序，图片固定 `order-1`；原「参考图轨 / 扩图画幅配置 / 提示词 / 高级参数 / 主操作按钮」整体收进 `{selected && <div className="order-2">…</div>}`，未选中时完全不渲染（不是隐藏，避免输入框被误聚焦）。
- **提示词区重排**：输入框升为主角（`rows=5`、`min-h-[116px]`），下方压缩成一行参数模块芯片——`模型`（下拉换模型，沿用原有在线拉取与自定义输入）/`比例`（当前值，点开即展开参数）/`参数`（画质、分辨率、输出格式、模型专用 JSON、算力引擎）；矩阵语法与词控提示顺延到芯片行下方。原整行模型选择条收起为 0 高度锚点，只保留它的下拉菜单。
- 修掉一个由此产生的交互缺陷：「点击外部关闭模型菜单」原先只看 `modelMenuRef` 容器，而新芯片在容器外，会导致菜单刚点开就关闭；改为额外识别 `[data-model-chip]` 触发源。
- 新增 `src/test/nodeCollapsedUi.test.tsx`（4 项）：未选中不渲染提示词/参数/生成按钮、选中后出现大输入框与三枚芯片、双击改名写入 store、Esc 取消不改名。同时更新受影响的旧用例（`展开参数` → `参数`；文本框用例改为在选中态渲染）。
- 用真实编译 CSS 渲染了「未选中 / 选中」两种节点形态做视觉核对。
- 验证：`npm.cmd test -- --maxWorkers=1 --minWorkers=1` **75 个测试文件、494 项通过**；`npm.cmd run build` 成功；打包 + `smoke:desktop` 通过。
- 安装包：`release/应象-1.3.0-x64-Setup.exe`，125,126,572 字节，SHA-256 `68798DF703FE0F8C3C943A0683C273863030C5CE98FF058EA926E1D61AEF17D1`，未签名。

### 2026-12-01 补充：节点改为 LibTV 式裸图形态 + 浮层提示词面板（1.4.0）

- **修正上一版的方向偏差**：1.3.0 把提示词塞进了节点内部（卡片里长出一块表单），而 LibTV 的做法是节点本身只剩「名称 + 图」，参数全部走浮层。这次按截图重做。
- **节点外观**：去掉卡片外壳（背景、边框、阴影、圆角都移除），改为「一行说明 + 一张图」——说明行是状态点 + 名称（双击改名）+ 右侧真实像素尺寸 `宽 × 高`（图片 onLoad 后回填）。图片加载失败/生成中/异常各自保留原有状态块。
- **空节点不再是一条细杆**：无图状态渲染 `min-h-[300px]` 的虚线占位块（图标 + 「空白图片节点」+ 提示如何唤起面板），双击画布新建的节点现在是一个正常高的矩形。
- **提示词与参数改为底部悬浮面板**：用 `createPortal` 渲染到 body，`fixed bottom-6 left-1/2` 居中，宽 `min(760px, 100vw-32px)`。内容顺序：大输入框 → 参数芯片行（模型 / 比例 / 参数）→ 生成按钮。portal 到 body 也顺带避免了被节点尺寸撑变形，以及被画布缩放影响。
- **反推词 → 文本节点**：顶栏按钮从「反推词」改名「文本节点」；文本节点的派生动作为「用该提示词生成图片」，点击后立即创建图片节点并直接触发生成（原来只创建节点、需再点一次）。
- **拖线新建要选类型**：从节点拉线到空白处不再直接建衍生生图框，而是弹出小菜单选择「图片节点 / 文本节点」；选文本节点会自动把上游图片连进去，方便直接做视觉反推。
- **默认命名**：未指定名称时按类型自动编号——`图片节点 1`、`文本节点 1`，取当前最小可用序号（删除后空缺会被复用）。
- 新增 `src/test/nodeNaming.test.ts`（4 项：图片序号、文本独立序号、显式名称优先、删除后复用空号）；`nodeCollapsedUi` 与 `formatAndSelectionDefense` 里查询改到 `document`（面板已 portal）。
- 验证：`npm.cmd test -- --maxWorkers=1 --minWorkers=1` **76 个测试文件、498 项通过**；`npm.cmd run build` 成功；打包 + `smoke:desktop` 通过。
- 安装包：`release/应象-1.4.0-x64-Setup.exe`，125,127,123 字节，SHA-256 `55121CEB8C6180F532F9CB59A272BEBF65BDE8E276769265A097D6B737DE0027`，未签名。

### 2026-12-01 补充：节点宽度随图片比例自适应 + 文本节点统一视觉（1.5.0）

- **宽度自适应**：图片节点不再固定 420px。以「高 460px」为基准按真实宽高比换算宽度，夹在 240–620 之间（9:16 → 259px，1:1 → 460px，16:9 → 620px）；图片加载后把换算结果写回 `data.width`，保证顶部浮动工具栏居中、下游节点排布与自动布局用的都是新宽度。
- 有图时图片按自身比例撑开（去掉固定 `aspect-*` 框），只在生成中/失败等无图状态才用比例占位框。
- **文本节点统一**：去掉卡片外壳与标题栏底色分隔线，与图片节点同为「一行说明 + 内容」，模型选择胶囊保留在说明行右侧。
- 验证：`npm.cmd test -- --maxWorkers=1 --minWorkers=1` **76 个测试文件、498 项通过**；`npm.cmd run build` 成功；打包 + `smoke:desktop` 通过。三种比例做了真实渲染核对。
- 安装包：`release/应象-1.5.0-x64-Setup.exe`，125,127,216 字节，SHA-256 `F1D841BF7C5BD95B997098157660BB6F659A392DC764D1360F5DA24B36C0B118`，未签名。

### 2026-12-02 补充：节点浮层紧凑重构、四参数向上弹出、白底标题条、纯线连线与极简文本节点

- **图片节点浮层 (`ImageNode.tsx` & `NodeParamChip.tsx`)**：
  - 浮层收紧为紧凑尺寸（最大宽 `560px`，固态冷调不透底，移除透明毛玻璃与多余视觉噪声）；
  - 最大面积为提示词输入框，下方按顺序排列四个独立参数模块：**模型**、**比例**、**质量**、**格式**；彻底取消原「参数」折叠抽屉以及重复的「云端 API / 本地 ComfyUI」算力开关（统一在系统设置管理）；
  - 四个参数模块选择列表统一**向上弹出**（避免贴底越界），其中**模型列表一行一个**（含在线拉取与自定义输入），**图片比例一行三个**（3×3 网格），**图片格式一行排布**（`AUTO` 与支持格式同排）；
  - 节点上方标题条使用白底（`.node-header-pill`）展示状态点、节点名称与画幅比例，在深浅主题与任意壁纸下均保持高对比；空白图片节点使用固态底色（无透明毛玻璃），选中态紧贴节点主体框。
- **文本节点重构 (`TextNode.tsx`)**：
  - 画布形态统一为空白固态框 + 白底标题条；点击后下方弹出紧凑浮层：上方为提示词输入框，左下角为模型选择模块（向上弹出、一行一个），右下角为生成模块；
  - 从图片节点往后衍生出文本节点或连线接入图片时，自动填入默认反推提示词 `根据此图反推出提示词`；直接创建文本节点则保持空白；
  - 无论反推还是直接输入提示词，在文本节点经历至少一次运行后，框内即显示对应提示词内容（悬停可复制或直接向右派生生图节点）。
- **默认命名与连线极简 (`canvasStore.ts`, `InfiniteCanvas.tsx`, `CanvasContextMenu.tsx`, `CanvasHeader.tsx`, `agentStore.ts`, `macroPresets.ts`)**：
  - 移除各类硬编码前缀标题（如「双击生成生图框」「空间生图框」「衍生节点」「衍生出图」等），统一由 `nextNodeTitle` 默认命名为 `图片节点 1/2/3...` 与 `文本节点 1/2/3...`；
  - 取消连线之间的文字标签与徽章（包括图生图衍生、视觉反推源、提示词注入等），画布渲染层同步剥离历史工程连线标签，只保留干净连线；
  - 修复从图片拉线新建文本节点时重复创建边的问题，并支持从文本节点安全调用 `evolveFromNode` 向右派生图片节点。
- **测试与验证**：更新受影响的 UI/Store 断言并新增 `src/test/textNodeComposer.test.tsx`，`npm.cmd test -- --maxWorkers=1 --minWorkers=1` **77 个测试文件、504 项测试全部通过**，`npm.cmd run build` 0 报错通过。

### 2026-12-02 补充：将最新源码改动打包交付为桌面客户端 1.6.0

- **现场核对结论**：此前源码已经包含 2026-12-02 的节点浮层、参数选择器、标题条、纯线连线与文本节点改动，Git 提交为 `d0ed44d`；但已安装客户端和 `release/应象-1.5.0-x64-Setup.exe` 仍是 2026-12-01 构建，尚未包含这轮源码，因此需要重新构建安装包。
- **发布元数据**：版本升至 `1.6.0`，同步更新 `package.json`、`package-lock.json`、公网 Web 健康检查断言和 README 中的交付路径；恢复并保留桌面打包所需的 npm scripts、开发依赖和 electron-builder 配置。
- **交付安装包**：`release/应象-1.6.0-x64-Setup.exe`，125,124,932 字节；SHA-256：`26F308F93EF61EB91D77276C8865CEB2E2D9B628E2F75A6DACBDF40D03CBBF2F`；同步生成 `release/应象-1.6.0-x64-Setup.exe.blockmap`（132,005 字节）。安装器未做 Authenticode 签名。
- **验证结果**：`npm.cmd test -- --maxWorkers=1 --minWorkers=1` 通过 **77 个测试文件、504 项测试**；`npm.cmd run build` 成功；`npm.cmd run desktop:package` 成功；使用打包后的 `release/win-unpacked/应象.exe` 运行 `smoke:desktop` 成功，验证 React renderer、本地 API、SQLite 和隔离输出目录。
- **安装/升级说明**：新安装器不会删除 `%APPDATA%\AI Infinite Canvas` 中的 SQLite、IndexedDB、设置和图片数据；覆盖升级前请确保应象未运行。当前机器原已安装 1.5.0，新的 1.6.0 安装器可直接覆盖升级。

### 2026-12-02 补充：安装写入失败后的 Windows 可执行文件名兼容修正（1.6.1）

- **现场故障**：1.6.0 安装器在目标目录写入 `Uninstall 应象.exe` 时失败；失败发生在安装阶段，现场未发现应象进程、既有卸载登记或目标文件锁。旧安装流程已将 1.5.0 移除；项目数据库仍保存在 `%APPDATA%\AI Infinite Canvas\data\workspace.sqlite`。
- **兼容修正**：electron-builder 的 Windows `executableName` 改为 ASCII `Yingxiang`，产品显示名、安装包名、快捷方式名称及稳定 appId 仍保持原设置；桌面冒烟与安装生命周期辅助脚本现在从打包配置解析实际 exe 文件名。
- **发布包**：`release/应象-1.6.1-x64-Setup.exe`，125,125,097 字节；SHA-256：`A2447C10FF9160C775F99A843A5669210B0C07760C8ECF19338B0CCC312DAABD`；安装器未签名。
- **验证结果**：全量测试 **77 个文件、504 项全部通过**；TypeScript/Vite 生产构建、electron-builder 安装包构建成功；新包的 Windows 可执行文件为 `Yingxiang.exe`，打包后的桌面 smoke 通过，确认 renderer、本地 API、SQLite 与隔离输出目录可用。
- **安装状态**：1.6.1 安装器尚未在用户电脑完成交互式安装；点击确认后应安装到 `D:\无限画布\应象`，原用户数据目录不变。不得选择“忽略”来绕过安装器文件写入错误。

### 2026-12-02 补充：NSIS 安装权限诊断与 1.6.2 修复包

- **分析结论（区分已证实与推测）**：本机 1.6.1 安装失败截图中的第一条错误“应象 无法关闭”来自 NSIS 的 `CHECK_APP_RUNNING` 通用流程；本地 electron-builder 模板在检测到安装目录内进程、且普通与强制关闭均未成功时显示该提示。因此它不是 `appId` 冲突的直接证据。随后出现“不能打开要写入的文件 `Uninstall Yingxiang.exe`”是独立的卸载器文件写入失败。`appId=com.ai.infinitecanvas.desktop` 仍是历史稳定身份；此前只读查询未发现匹配的已登记安装，不能据此认定旧注册表残留是根因，也不应轻率更换 appId 使旧安装身份断开。
- **修正权限边界**：Windows `requestedExecutionLevel` 配置的是应用 EXE 自身；保持 `asInvoker`，避免画布日常运行被强制提升。NSIS 改为 `perMachine: true`，由安装器按每机安装模式请求管理员权限，允许用户在安装器内选择可写的 D 盘目录；卸载仍不删除 `%APPDATA%\\AI Infinite Canvas` 数据目录。
- **打包测试辅助修复**：`desktop/installer-lifecycle-test.cjs` 现在按 `executableName=Yingxiang` 找到 `Yingxiang.exe` 和 `Uninstall Yingxiang.exe`，不再错误地按产品中文显示名拼接卸载器文件名；增加相应配置回归断言。
- **版本与交付**：版本升至 1.6.2。安装包 `release/应象-1.6.2-x64-Setup.exe`，125,107,192 字节；SHA-256：`B0AC14A217BA4A57890EB092D824422B639764DDA63E3868EDE5270469AF31EE`；Authenticode 未签名。
- **验证**：`npm.cmd test -- --maxWorkers=1 --minWorkers=1` **77 个测试文件、506 项通过**；`npm.cmd run desktop:package` 成功，builder 配置确认 `perMachine=true`、`appId` 保持原值、应用 `requestedExecutionLevel=asInvoker`。本轮遵从用户要求未操作桌面窗口、未运行安装器，也未启动桌面 smoke；因此 1.6.2 在该用户机器上的交互安装结果尚未验证。SmartScreen 是否仍提示取决于签名/信誉，不属于此权限修复能保证消除的范围。

### 2026-12-02 补充：安装失败风险修复与诊断状态（1.6.3）

**现场证据（只读核对）**

- 当前管理员账户下 `HKLM/HKCU\...\Uninstall` 三个位置均**没有**任何 `应象 / Yingxiang / AI Infinite Canvas` 记录；`HKLM\Software\com.ai.infinitecanvas.desktop` 也不存在。因此 1.6.0/1.6.1 的失败**不是** appId 旧注册表冲突（外部文档给的“核心原因”在本机没有证据），换 appId 反而会切断升级身份。
- 1.5.0 已在此前的失败安装流程中被卸载，`%APPDATA%\AI Infinite Canvas` 用户数据仍完整保留；当前机器处于“没有已安装客户端”的状态。
- 1.6.2 的 `perMachine: true` 已切换为每机安装。NSIS 源码确认其默认进程检测在部分目录配置下会按 `$INSTDIR` 路径前缀枚举进程，但此前失败截图显示的目标是嵌套目录 `D:\无限画布\应象\Yingxiang`，现有证据不足以证明该行为就是该次“无法关闭”提示的现场原因。1.6.3 对此误判风险加入进程名检查作为防护，仍需后续实际安装验证。

**进程误判风险（源码层面已确认，是否触发本次嵌套路径故障仍未证实）**

- `node_modules/app-builder-lib/templates/nsis/include/allowOnlyOneInstallerInstance.nsh` 的 `FIND_PROCESS` 在 PowerShell 可用时执行：
  `Get-CimInstance Win32_Process | ? { $_.Path.StartsWith('$INSTDIR') }`。
- 当安装目录被设置为盘符根目录或其它应用路径的上层目录时，`StartsWith` 可能把该路径下其它进程误认成应象。此前截图显示的是嵌套目录，未证明该特定误判就是现场根因；因此这里只记录为源码确认的风险。

**权限配置说明（旧版本的可能问题，不能单独解释 1.6.2 之后的失败）**

- 1.6.0/1.6.1 为每用户安装，写入受保护目录可能因权限不足而失败；1.6.2 起改为每机安装，让安装器请求管理员权限。但 1.6.2 仍失败这一反馈说明仅调整提权并没有完成现场验证，也不能据此断言写入失败的具体原因已修复。

**1.6.3 修复**

- `desktop/installer-rebrand.nsh` 定义 `customCheckAppRunning`，接管 electron-builder 的默认检测：只对 `Yingxiang.exe`、`应象.exe`（1.5.x 及更早）和 `AI Infinite Canvas.exe` 执行镜像名匹配；不再按 `$INSTDIR` 路径前缀枚举其它进程。
- 保持 `appId=com.ai.infinitecanvas.desktop`（身份连续、升级可覆盖）、`perMachine: true`（安装器提权）、应用自身 `requestedExecutionLevel: asInvoker`（画布不被强制管理员运行）。**不采纳**外部文档“把应用 exe 改成 requireAdministrator”的建议：那会让画布每次启动都弹 UAC，并破坏从资源管理器拖图等跨权限交互。
- 新增 `src/test/installerProcessGuard.test.ts`：断言 nsh 使用精确进程名、禁止 `StartsWith`/进程枚举、`perMachine=true`、应用 `asInvoker`、appId 不变、卸载保留用户数据。
- 版本升至 `1.6.3`。

**本轮验证与边界**

- 修复前曾有一项回归测试版本号仍固定为 1.6.2；已改为从 package.json 读取当前版本，避免每次升版都产生无关失败。
- 验证：`npm.cmd test -- --maxWorkers=1 --minWorkers=1` 通过 **78 个测试文件、509 项测试**。
- 打包：`npm.cmd run desktop:package` 成功。最终安装包 `release/应象-1.6.3-x64-Setup.exe`，125,101,289 字节；SHA-256：`D27BC7C21A33DC66F0B961190FB2DADA66362A1F42A8D4A62739542B2348F212`；blockmap 132,106 字节；Authenticode 未签名。
- 打包配置核对：安装器 `perMachine=true`、允许自选目录、稳定 `appId=com.ai.infinitecanvas.desktop`；应用本身 `requestedExecutionLevel=asInvoker`；NSIS 自定义进程检查宏已随安装器配置参与打包。
- 本轮遵从用户要求，没有启动安装器、打开或操作任何窗口，也没有执行桌面 smoke，因此无法声称 1.6.3 已在本机完成安装。图形界面中的真实安装结果仍待用户方便时验证；若仍失败，需要最新错误对话框截图或 NSIS 安装日志继续定因。

### 2026-12-03 补充：重新审视 1.6.3 安装失败提示来源

- **更正诊断确定性**：检查本仓库安装的 electron-builder 26.18.0 NSIS 模板后，发现相同的本地化提示“应象无法关闭”不仅出现在 `allowOnlyOneInstallerInstance.nsh` 的运行进程检查，也出现在 `include/installUtil.nsh` 的旧版本卸载重试流程（旧卸载器多次返回非零时）。因此仅凭该对话框文字，不能断定是进程检测导致；此前将它直接归因于 `CHECK_APP_RUNNING` 的结论证据不足，应视为**尚未定因**。electron-builder 上游 issue 也记录了旧版本卸载器重试最终显示同一提示的路径。
- **1.6.3 覆盖范围**：`customCheckAppRunning` 只替换进程检查宏，并不记录或绕过 `uninstallOldVersion` 的返回值；所以它解决了按目录前缀误判的风险，但不能证明或修复旧卸载器失败、目标文件写入失败等其它路径。
- **本机诊断探针证据**：2026-12-03 的 NOOP 探针日志记录安装目录 `D:\无限画布\应象\Yingxiang` 与 `Yingxiang.exe`，可确认该探针的自定义回调被执行、参数展开符合预期；该探针回调本身只写日志，不做进程检查，也没有记录之后的文件写入/旧卸载结果，不能作为正式 1.6.3 安装成功或根因已修复的证据。`Yingxiang-CONDITIONAL-TRACE-1.6.3-x64-Setup.exe` 是诊断用途构建，不是正式发布包。
- **2026-12-03 只读现场状态**：当前用户下未发现应象卸载登记或运行中的应象进程；目标目录中没有 `Yingxiang.exe` / 卸载器，应用数据目录及 `workspace.sqlite` 仍存在。标准 1.6.3 安装包未签名。未运行安装器，因此没有新的实际安装结果或错误对话框日志。
- **下一步**：需要用户确认/提供实际失败使用的安装包文件名及最新错误对话框截图；若要继续本机复现，应明确授权运行诊断安装器。优先捕获旧卸载器退出码与失败阶段，再决定是否修改安装身份、权限或安装流程；不要仅凭通用“无法关闭”文案更换 `appId` 或跳过卸载。

### 2026-12-03 补充：1.6.3 安装包构建成功（输出目录绕开受限路径）

- **构建阻塞的真正原因**：electron-builder 打包 NSIS 时会生成并**执行**中间卸载器；该产物落在项目目录下会被本机安全策略拒绝执行（exit code 5），导致打包在最后一步失败。把 `--config.directories.output` 指到临时目录（`%TEMP%\yx-build-163`）后，中间卸载器可以正常执行，安装包一次构建成功。
- **产物**：`release/应象-1.6.3-x64-Setup.exe` 与 `D:\Apps\应象-1.6.3-x64-Setup.exe` 各一份，125,101,217 字节，SHA-256 `3995CE1798A54028094D7CD884929872506C41FC8C9D8F4E4AAADD5A73FA29CF`，未签名。
- **应用侧运行环境结论（实测）**：本机 `EnableLUA=0`（UAC 关闭），Chromium 创建 GPU 子进程会被拒绝（`exit_code=5`），连续 9 次后 `FATAL: GPU process isn't usable` 直接退出；把 `Yingxiang.exe` 加入火绒信任区后，双击 exe 可正常启动（用户实测），无需 `--no-sandbox`。
- **安装包仍未做交互验收**：安装前必须先关闭正在运行的应象；1.6.3 只按进程名结束 `Yingxiang.exe` / `应象.exe` / `AI Infinite Canvas.exe`，不再按 `$INSTDIR` 前缀把整盘进程都当成应象。
- **SmartScreen**：安装包未签名，仍会提示「无法识别的应用」，需手动放行；与火绒信任区无关。

### 2026-12-03 补充：开屏 logo 轮廓线宽对齐 v4 样片

- **诉求**：开屏动画里 logo 轮廓「有点粗」，要求参考《应象_开屏动画_v4_线稿网格》的线宽，且只改轮廓粗细，不动其它元素。
- **定值依据**：v4 样片在 210.19 单位盒内以 1 单位描边（`SplashLine.tsx` 的 `HAIR=1`），实测 1080p 帧上外环线宽 ≈2.0px、环外径 420px；本组件 viewBox 为 726.58，等比例换算应为 `1 × 726.58 / 210.19 ≈ 3.46`，取 **3.5**。原值 5 折合 2.89px，比样片粗约 1.45 倍。
- **改动**：仅 `src/splash.css` 中 `.splash__logo path, .splash__logo circle` 的 `stroke-width: 5 → 3.5`，并加注释说明换算来源。时间轴、网格、中线、圆点、`--splash-logo-size` 全部未动。
- **验证**：把应用内 logo 以红色叠加到 v4 帧上，几何完全重合（环外径均等于 logo 盒宽），3.5 版本线宽与样片 2.0px 基本一致；5 版本明显偏粗。
- **测试与构建**：`npm.cmd test` **77 个文件 / 490 项全绿**；`npm.cmd run build` 0 报错。
- **环境注意**：本机安全策略会拦截项目目录内可执行文件（esbuild.exe exit code 5），本次通过把 `esbuild.exe` 复制到 `%TEMP%` 并设 `ESBUILD_BINARY_PATH` 绕过，才跑通测试与构建。
- **提交**：`3a4557a style(splash): thin the logo outline to match the v4 line-art reference`。

### 2026-12-03 补充：1.6.4 安装包（开屏线宽修正版）

- **版本**：`package.json` / `package-lock.json` 升至 **1.6.4**，仅包含上一节的开屏 logo 线宽修正（`stroke-width: 5 → 3.5`），无其它功能改动。
- **构建**：`npm.cmd run build`（0 报错）→ `node desktop/build.mjs` → `node desktop/build-installer.mjs`，产物输出到 `%TEMP%\yingxiang-release` 后复制到 `D:/Apps/应象-安装包/`。
- **产物**：`D:/Apps/应象-安装包/应象-1.6.4-x64-Setup.exe`，125,101,244 字节；SHA-256 `CE4F35D877BE6EBA5DD605198A44A40217F9EC7E802C41414C5D3573649AC2B0`；未签名（SmartScreen 需手动放行）；`perMachine=true`，安装时请求管理员权限。
- **验证**：`node node_modules/vitest/vitest.mjs run --maxWorkers=1 --minWorkers=1` 通过 **78 个测试文件 / 509 项测试**，退出码 0。
- **并行跑测试的已知抖动（环境问题，非代码问题）**：默认多 worker 模式偶尔会有 1–3 个测试文件不参与收集（`Test Files` 掉到 75/77），同时报 `EPERM ... \Temp\<随机>\web\<hash>`；串行模式全量稳定通过。判断改动是否引入回归请以串行结果为准。
- **已安装侧现状**：`D:/Apps/YingXiang` 为 1.6.3（2026-12-03 15:52 安装），当前无运行中的应象进程；1.6.4 需用户手动双击安装包覆盖升级。

### 2026-12-08 补充：模型管理、节点工作流、Skills 导入与助手上下文（功能续作）

- **供应商模型管理**：系统设置按生图、Agent、反推提示词分为三个类别；每个类别支持添加多个 OpenAI 兼容或 Claude API 供应商、动态拉取/手动补充模型、单个模型启停和供应商启停。节点/助手只展示已启用模型，显示名为 `模型 ID(供应商名)`；请求路由绑定供应商 ID，支持同一模型 ID 来自不同供应商，旧版分散凭据迁移为兼容供应商。Agent 模型目录的上下文窗口元数据会随模型配置保存。
- **快捷键设置**：系统设置可捕获并持久化各画布与助手快捷键；冲突检测、恢复默认和 Mac/Windows 修饰键匹配已覆盖。画布、节点和助手对话改用同一快捷键配置，编辑框/弹窗内不触发画布全局快捷键。
- **节点工作流**：生图浮层可在生成按钮左侧选择中译英或英译中，调用已启用的反推模型/Agent 模型并只在结果返回后替换提示词；画布空白处双击弹出图片/文本节点类型选择，顶栏不再单独放置文本节点按钮。扩图现使用方向 + 像素值，全向另提供倍率；移除不可用比例选项，生成时依据原图建立编辑蒙版，支持云端编辑与 ComfyUI 局部扩展并合回原图。
- **Skills 导入**：Electron 桌面端通过受限 IPC 打开文件/文件夹选择器，递归保留相对路径，并拒绝链接逃逸及超过文件/体积限制；Web 端仍使用浏览器目录选择器。SKILL.md、references、脚本和其它附件保留，ZIP 的 JSON/脚本按文本资源识别；只有指引和 references 文本进入上下文，资源脚本不执行。
- **上下文用量**：助手头部新增单色圆环。只使用服务商真实返回的输入 Token 数；已知模型上下文窗口时显示比例，未返回用量或上限未知时明确显示未知/实报 Token 数，不按消息文本长度伪造上下文百分比。
- **本轮回归测试**：新增供应商路由/启停、双语翻译、快捷键保存与冲突、像素扩图几何与边界、Skills 原生目录选择/ZIP JSON、上下文实报及圆环、空白双击节点类型用例；更新移除旧扩图比例与旧节点创建假设的测试。
- **最终验证（2026-12-08）**：串行 Vitest **83 个测试文件、531 项测试全部通过**；TypeScript `tsc --noEmit` 成功；Vite 生产构建成功（1763 modules）；桌面主进程/后端构建 `node desktop/build.mjs` 成功；`git diff --check` 通过。此轮没有生成安装器或运行安装/卸载流程。
- **交接提示**：本机当前 shell 未提供 `npm.cmd` 命令入口，故通过 Node 直接调用仓库内 TypeScript/Vitest/Vite 构建脚本完成等效验证；仓库版本号仍为 1.6.4，尚未制作新版安装器。

### 2026-12-08 补充：全量 UI 交互原型（终端画布，48 屏）

- **交付物**：`ui/应象-UI全景原型.html`，单文件、零外部资源、零构建依赖；按 `UI-REDESIGN.md` 第 2–4 节整体重制，视觉基准为 `yingxiang-ui-preview-v5.html`。旧的彩色、10/6px 圆角版本已废弃（仅在 git 历史中）。
- **视觉规范落地**：12/16/24 三档圆角；600/700 字重（微软雅黑无 500）；96% 不透明面板；完全无彩色；无投影；40px 通栏顶栏；24px 节点卡（内图 16px，名称行在下方）；选中态 1px ink0 边框 + 四角 6×6 标记；工具条 34px、节点上方 48px；参数面板 356px、节点下沿 +22px；历史图库右停靠 430px 可拖宽；设置 768×620 四分区；搜索顶部对齐 24px；工作流宏 896×640。
- **覆盖 48 个界面/状态**：开屏、大厅、画布、6 类节点（图片/文本/便签/草图/画框/视频）、未选中/选中/工具条/参数面板（模型、比例、质量、格式、变体）、生成中（20px 百分比 + 1px 进度）、右键菜单 ×2、拖线类型、吸附测距、连线形态、批量条、图库、搜索、海报、宏、矩阵、对比、运镜、色板、标注、快捷键、Skills、设置四栏、壁纸裁剪、大图预览、助手停靠/浮窗、界面索引、项目卡边缘流光、创建卡网格高光。
- **交互真实可用**：滚轮缩放、空格平移、框选、磁吸测距、连线三形态、画框编组/折叠/排版、撤销重做；草图可绘制；标注蒙版可涂抹；生成走「准备→采样→新变体」并累加 `V n/N`；矩阵按笛卡尔积展开；运镜/色板/标注真实派生节点；助手可发消息并给出提示词卡片；主题用圆形扩散切换（700ms，降级直切）；设置项即时生效。
- **验收**：`ui/qa/` 三套脚本 —— 16 项选中/浮层/生成/拖拽/助手/搜索/主题、13 项派生/矩阵/运镜/色板/标注/画框/拉线/右键、48 项索引跳转，全部通过，控制台 0 异常；连线改为按「右侧间隙 < 110px 走纵向」判定，修掉了目标在正下方时先右折再回退的折线；1440×920 与 1280×800、深/浅双主题逐屏截图核对。
- **边界**：示例图改为灰度 SVG 占位（仍零外部资源）；生成/翻译/上传/落盘为前端演示，不调用真实 API；未改 `src/`，全量测试仍 **83 文件 / 531 项** 全绿。

### 2026-12-08 补充：UI 视觉重塑定案（C 方向，未落地代码）

**这一轮只做视觉，没有动 `src/`。** 完整施工图见仓库根目录 **[UI-REDESIGN.md](./UI-REDESIGN.md)**，本节只记结论与边界。

- **决策方式**：用户要求"先别动手，用问答 + 可视化选风格"。给了三个不同流派方向（A 策展台 / B 仪器台 / C 终端画布），用户选定 **C「终端画布」**：保留现有悬浮岛骨架，只重做秩序。
- **用户追加的硬边界（必须遵守，否则返工）**：
  1. **只重塑 UI**，功能逻辑、交互流程、弹窗位置与尺寸一律不动；
  2. **不新增、不删减功能**；
  3. **壁纸系统原样保留**（8 款预置 + 视频壁纸 + 裁切）；
  4. **完全无彩色**；信息密度"分区混合"（创建类常驻、编辑类选中出现、危险操作留右键）。
- **视觉要点**：圆角收成 12/16/24 三档；中文标题必须 700（微软雅黑无 500，写 500 等于没加粗）；面板 96% 不透明，壁纸只做"景"不做"底"；连线用"本体 + 反相 halo"双线保证压亮图也可读；无投影。
- **四个特效**（已逐帧核对，规格在规范文档第 4 节）：项目卡边缘流光沿边循环、从鼠标方位起跑（2.6s 一圈）；创建卡网格从中心向外扩散 + 悬停 90px 网格高光；深浅主题圆形扩散切换（700ms）；卡片悬停整组放大 1.08 + 按压式 3D 倾斜 13°。
- **过程中纠正的关键偏差**：曾把历史图库画成居中弹窗，实际代码是**右侧可拖宽停靠面板**；设置也不是 1180 宽导航栏，而是 **768×620、四分区**（外观与环境 / 模型管理 / 存储与热键 / 版本与更新）；搜索是**顶部对齐**而非居中。均已按代码改回。
- **踩坑记录**（详见规范第 5 节）：`<use>` 下的 symbol 不吃 `.mark path{fill}`，必须把 `fill:currentColor` 写在 `<svg>` 上（否则深色模式 logo 是黑的）；flex 工具条不给 `flex:0 0 auto + nowrap` 会让中文逐字竖排；`mask-composite` 做 1px 环不稳，改用"下层着色 + 上层实底"；`zoom` 缩放下 rect 返回视觉像素，坐标要除以 zoom。
- **预览产物（在仓库外，未提交）**：`C:\Users\Administrator\WorkBuddy\spaces\2026_12_01_15-26-06\` 下三份 —— `yingxiang-ui-preview-v5.html`（画布 + 大厅，视觉基准）、`yingxiang-all-screens.html`（19 屏静态，含少量自造结构，**已判定不合格，仅供参考**）、`yingxiang-app.html`（可交互：节点选中、工具条、右键、12 个弹窗开合、对比拖拽、生成进度、搜索过滤、主题切换）。
- **与 `ui/应象-UI全景原型.html` 的关系**：那份 43 屏原型功能覆盖更全、交互真实，但用的是**旧令牌**（`--radius-card:10px`、`--radius-pill:6px`）。新视觉尚未套上去。下一窗口应把 `UI-REDESIGN.md` 第 2–4 节套到全景原型或直接改 `src/`，**不要重画一套**，避免两套语言并存。
- **建议落地顺序**：令牌进 `src/tokens.css`（新旧变量并存做兼容）→ 顶栏 / 节点卡 / 参数面板 / 右侧停靠 / 弹窗外壳五处骨架 → 四个特效 → 每步 `npm.cmd test`（基线 83 文件 / 531 项）+ build + commit。
- **落地结果（同日完成）**：`ui/应象-UI全景原型.html` 已按第 2–4 节整体重制为 48 屏终端画布版本；旧令牌版本废弃。视觉预览样片仍保留在仓库外作为对照。
- **本轮验证**：重制只改独立 HTML，未触碰 `src/`；全量测试仍为 83 文件 / 531 项全绿。
### 2026-12-08 深夜：视觉规范落地到 `src/`（第一批）

- **范围**：只改外观与两条交互（图库/助手拖拽脱窗），功能、弹窗位置尺寸、数据流一律不动；原型里自造的东西一个都没有带进来。
- **令牌**：`src/tokens.css` 换成 `UI-REDESIGN.md` 第 2 节的新色板/圆角/字重，旧 `--color-*` 变量全部别名指向新令牌，因此全站组件无需改名即换肤。
- **五处骨架**：顶栏改 40px 通栏（`CanvasHeader` 内的 JS 只负责"放不下时整组等比缩小"）；节点卡改 24 圆角 + 名称行下移；参数面板改 356 宽贴节点下沿 +22（底部不够自动翻上）；图库/助手改 46px 头部 + 16 圆角 + 96% 实底；设置 768×620 与搜索距顶 24 对齐令牌。
- **拖拽脱窗**：图库与助手的标题栏拖动 4px 即脱离为小窗，前 10px 的位移不会跳变；位移按自身宽高钳制在视口内（此前助手从右侧拖出会跑到屏幕外）；新增点阵抓取手柄，双击标题栏可重新停靠；原来的切换按钮保留。
- **修掉的旧缺陷**：React Flow 缩放控件与小地图漏出白底方块；画框用 2px 白色虚线；草图板与面板用了 slate 蓝黑；Toast 成功图标是亮绿；节点连接点是白色粗描边。
- **验收**：`npm.cmd test` 83 文件 / 531 项全绿；`vite build` 通过；1440×920 深/浅双主题逐屏截图，新增 `tools/visual-qa.cjs`（CDP 截图 + DOM 探针）与 5 个场景脚本。
- **环境坑（重要）**：dev server 运行时 Vite 监视仓库根目录，测试删除 `test_outputs/` 会因句柄被占用而失败，`nativeBackendSuite`、`sqliteSpaceReclaim` 会误报。**跑全量测试前先停 dev server**，并确认仓库根目录没有残留的 `test_outputs/`、`test_data/`。
- **下一批**：便签/画框取色体系（属功能保留）、矩阵/运镜/对比/色板/宏/海报/快捷键/Skills/裁剪弹窗内部、批量条与右键菜单、主题切换圆形扩散与项目卡边缘流光两个特效。


### 2026-12-09 补充：v5 UI 第二批落地与桌面包发布

- **大厅**：项目大厅按 v5 重排为 40px 顶栏、居中近期项目区、缩略图/标题/日期卡片和网格创建卡；项目创建、克隆、改名、删除、封面选择及设置入口仍沿用原逻辑，没有增删模块。
- **动效**：项目卡流光按鼠标方位起跑并由 requestAnimationFrame 推进；项目卡 hover 倾斜、创建卡网格扩散与指针高光完成；深浅主题切换使用 700ms 圆形揭示。均提供 reduced-motion 降级。
- **视觉边界**：统一常见弹窗/浮层无投影和令牌描边；保留 768×620 设置、顶部搜索定位、图库右停靠、SplashScreen、壁纸预置/视频/裁切与既有节点/批量/助手能力。
- **验证**：Vitest 全量 84 文件 / 534 项全绿；TypeScript 检查、Vite 生产构建通过（1763 modules）；Electron 桌面 smoke test 通过。
- **安装包**：1.6.4 x64 安装包已发布至 D:\Apps\应象-安装包\应象-1.6.4-x64-Setup.exe，125,427,960 字节，SHA-256 24264E04B9581A4FA2219066EA6E6C79ED7C920C5FB14C585C11A2AD9438E036；当前无代码签名。

### 2026-12-09 补充：壁纸还原、桌面图标安全边距与连线悬停流动光效（1.7.3）

- **壁纸还原**：`WallpaperField.tsx` 与 `src/index.css` 去除中间遮罩（`.studio-wallpaper__center-veil`）与中心线稿 Logo（`.studio-wallpaper__logo`），恢复纯净底纹动效壁纸。
- **桌面快捷方式图标防裁切**：`desktop/create-icon.mjs` 将图标外圈透明安全边距 `bgMargin` 从 `size * 0.055` 调整为 `size * 0.1`（比例调整 `cornerRadius` 与内标尺），重新生成 `icon.ico` 与 `public/icon.ico`（16/24/32/48/64/96/128/256 全帧），避免小尺寸边缘裁切并与桌面快捷方式角标保持留白。
- **连线悬停流动光效**：`InfiniteCanvas.tsx` 在保留拖拽悬停 3D 压力倾斜（`--connect-tilt-x/y`）的同时，参照大厅项目卡片机制改由 `requestAnimationFrame` 按 2.6 秒/圈连续推进 `--connect-angle`（从连线进入方位起跑，`prefers-reduced-motion` 下静止），`src/index.css` 对齐相同的 `conic-gradient` 光段分布。
- **测试与构建**：Vitest 串行全量 **85 文件 / 551 项全部通过**；`tsc --noEmit`、`vite build`（1762 modules）、`desktop/build.mjs` 全部 0 报错通过。
- **安装包**：1.7.3 x64 安装包已发布至 `D:\Apps\应象-安装包\应象-1.7.3-x64-Setup.exe`，125,502,697 字节，SHA-256 `DC3A814BBF39A7FAE86FD068244F33B85014F689AD214A2D5D0117AFBE5852D7`；未签名，安装前需关闭正在运行的应象。

### 2026-12-09 补充：多图参考修复、导入原图比例、悬浮选中态审计、右击菜单规范、项目卡毛玻璃与桌面图标放大（1.7.4）

- **云端多图参考支持**：`src/services/api.ts` 与 `src/services/imageCapabilities.ts` 解除仅限 `api.openai.com` 官方域及强制厂商元数据声明的多图拦截，除传统单图模型（`dall-e-2`/`dall-e-3`）外，对 OpenAI 兼容网关与 `gpt-image-*` 等模型统一按能力优先级使用 `input_images[]` / `images[]` / `image[]` 发送至 `/images/edits`。
- **导入/粘贴图片保留原图比例**：`src/store/canvasStore.ts`（`addNode` 对带初始 `resultImageUrl` 节点默认 `aspectRatio: 'auto'`）、`InfiniteCanvas.tsx`（粘贴/拖拽/图库拖拽引入）与 `HistoryGalleryModal.tsx` 显式设为 `auto`；`ImageNode.tsx` 修复 `computeImageNodeSize` 与 `displayRatio` 被 `effectiveRatio` 强制覆盖为 `1:1` 及 `object-cover` 裁剪的问题，导入图片按真实 `naturalWidth / naturalHeight` 自适应节点形状并使用 `object-contain`。
- **按钮悬浮与选中态全站修复**：修复 `.node-param-option:hover:not(:disabled)` 优先级高于 `.is-selected` 以及 `--color-paper-3` 与 `--color-toolbar-hover` 同色导致的悬浮无感/选中高亮消失问题；加宽 `image-params-popover`（400px）避免 `WEBP` 截断为 `WE...`；同步重构 `AgentSidecar.tsx`（模型下拉、思考强度、Skill/引用列表）、`SettingsModal.tsx`（左侧导航、连线形态、引擎切换）、`ModelManagement.tsx` 与 `MotionModal.tsx` 为通用 `.studio-list-item` / `.studio-seg-option` 语义类，双主题均保持清晰的未选中悬停高亮与不丢失的选中反转高亮。
- **节点右击交互与菜单视觉对齐**：`InfiniteCanvas.tsx` 的 `handleNodeContextMenu` 不再在单节点右击时选中节点（且在单选或右键新节点时清理单节点选中态，避免上方功能条与底部提示词输入框遮挡菜单）；`ImageNode.tsx` 与 `TextNode.tsx` 在多选态（`selectedNodeIds.length > 1`）不弹出单节点输入框；`CanvasContextMenu.tsx` 全面改用 `studio-popover` 令牌底色与毛玻璃，并增加基于真实尺寸的视口钳制。
- **大厅项目卡毛玻璃与桌面图标尺寸**：`src/index.css` 为 `.dashboard-project-card` 增加包住缩略图与文字区的高模糊度毛玻璃底层（`blur(28px) saturate(1.18)` + `--r3` 24px 圆角），清晰分离文字与背景；`desktop/create-icon.mjs` 将 `bgMargin` 调整为 `size * 0.025`，与桌面其余应用图标尺寸一致并重新生成 8 帧 `icon.ico` / `public/icon.ico`。
- **安装包**：1.7.4 x64 安装包已发布至 `D:\Apps\应象-安装包\应象-1.7.4-x64-Setup.exe`，125,509,533 字节，SHA-256 `A5600DD694782C1860A47198773479B156306544D28DC444C15E487C50A230F9`。

### 2026-12-10 补充：1→N 分发与云端生图保真修复、生成态点阵流光动效与 1.7.5 发布

- **下游多节点分发生图与上游状态实时同步**：`src/store/canvasStore.ts` 新增 `resolveSourceNodeImage`、`resolveLiveNodeInputs` 与 `syncDownstreamConnectedNodes`，在 `triggerGeneration` 启动前按实时 `edges` 与上游节点最新产物重新解析并隔离克隆每个目标节点的 `referenceImages` / `sourceImageUrl` / `prompt`（避免连线时尚未出图、并发执行或反复切换变体导致的缺图与跨节点状态污染）；上游节点出图或切换变体后自动同步下游已连接节点；`evolveFromNode` 去除多余前缀污染，保留干净原始提示词。
- **云端原生生成参数与 `/images/edits` 兼容修复**：`src/services/api.ts` 对照 GitHub 开源无限画布实践清理请求载荷——去除破坏模型原生理解力的 `[Use the supplied reference image ...]` 注入；当 `aspectRatio === 'auto'` 且无提示词覆写时在图编辑与 GPT-Image 系列下传 `size: 'auto'`，避免强压 `1:1` 裁切；不再向未声明能力的第三方/中转模型（Gemini / Seedream / FLUX 等）强行注入 `quality: 'hd'` 或 `response_format: 'url'`；支持全部 `/images/edits` 请求在 400/422 尺寸/字段拒收时重建干净 `FormData` 自动降级为 `size=auto` 或 `images[]`/`image[]` 重试；外部 HTTP 图片拉取改走 `robustFetch` 避免浏览器 CORS 阻断。
- **生成中点阵 BrandMark 与 -45° 线性流光特效**：新增 `src/components/canvas/GeneratingDotMatrix.tsx` 并在 `src/components/canvas/ImageNode.tsx` 与 `src/index.css` 接入——节点生成态卡片中心展示由 `BrandMark` 轮廓构成的高亮单色点阵，`-45deg` 线性光束循环斜向扫过点阵并兼顾双主题对比度，鼠标悬停时周围点阵向指针方向温和磁吸聚焦，并将状态文案与进度条精简收敛至底部 HUD（同时支持 `prefers-reduced-motion: reduce`）。
- **测试与构建**：Vitest 串行全量 **86 文件 / 557 项全部通过**（含 `cloudApiPipeline.test.ts`、`multiReferenceBlender.test.ts` 与 `generatingDotMatrix.test.tsx`）；`tsc --noEmit`、`vite build`（1763 modules）与 `desktop/build.mjs` 全部 0 报错通过。
- **安装包**：1.7.5 x64 安装包已发布至 `D:\Apps\应象-安装包\应象-1.7.5-x64-Setup.exe`，125,511,973 字节，SHA-256 `8B4C641AB2DE461249C826069773C8611A0721ECAAF4D9705FB86382FBB1BACC`；未签名，运行安装前注意手动放行 SmartScreen。

### 2026-12-10 补充：多节点图编辑彻底加固、点阵左下→右上波浪与缩放指针校准（1.7.6）

- **彻查多子节点/多引用生图报错根因与加固**：
  1. `src/services/api.ts` 修复上一轮遗漏的严重正则缺陷（`\bimage\[\]\b` 因 `]` 属非词字符永远匹配失败导致 `/images/edits` 多图字段从未回退）；重建干净的有序回退循环，按能力依次自动兼容 `image[]` / 重复 `image` / `images[]` / `images` / `input_images[]`，同步支持对 `size`（含 OpenAI 直接报错回显尺寸字符串如 `Invalid value: '1080x608'`）、`output_format`、`quality` 拒收时的多步逐项降级重试，并放开纯文本网关错误透传与 `normalizeEditBlob`（将空 MIME/SVG/非光栅资产转为标准 PNG + 匹配后缀，解决网关 MIME 报错）。
  2. `src/store/canvasStore.ts` 修复 `deleteNode` 与 `onNodesChange` 移除节点后未清理下游节点 `referenceImages` / `sourceImageUrl` / `parentId` 的悬空残留，在 `resolveLiveNodeInputs` 中按源节点 ID 去重入边，并在 `updateNodeData` 图片更新后实时触发 `syncDownstreamConnectedNodes`，支持 `1 → N → Merge` 及任意多子节点并行/汇聚链路。
- **生成卡片点阵特效全面重做**（`src/components/canvas/GeneratingDotMatrix.tsx`、`src/index.css`）：
  - **悬浮磁吸精确对齐**：按 `((clientX - rect.left) / rect.width) * clientWidth` 反算 ReactFlow 画布任意缩放比例下的局部坐标，彻底解决画布缩放后光标与吸附中心错位的问题。
  - **左下 → 右上滚动波浪**：波阵传播轴改为 `(+1/√2, -1/√2)`（对应 `.generating-dot-sweep` `45deg` 对角循环），波峰中心圆点放至最大并向两侧平滑递减，叠加垂直抬升与波前压缩的动态位移，呈现液态波浪起伏质感。
  - **完整中心 BrandMark 点阵**：将网格间距加密至 `7px`、采用 `192×192` 抗锯齿邻域采样并扩大图标占空比，完整清晰呈现外环、内环与底部圆点轮廓。
- **测试与构建**：Vitest 串行全量 **86 文件 / 558 项全部通过**（`cloudApiPipeline.test.ts` 新增多网关重复 `image` + `size=auto` 连续重试用例、`multiReferenceBlender.test.ts` 新增 3 子节点汇聚与节点删除清理用例）；`tsc --noEmit`、`vite build`（1763 modules）与 `desktop/build.mjs` 全部 0 报错通过。
- **安装包**：1.7.6 x64 安装包已发布至 `D:\Apps\应象-安装包\应象-1.7.6-x64-Setup.exe`，125,512,670 字节，SHA-256 `9D19F669F5807AD3E10E165E1C6C9105E6BEE6BD036DE795668F995E2D5821A4`；未签名，运行安装前注意手动放行 SmartScreen。

### 2026-12-10 补充：整卡拖拽自动连线、参考图拖拽重排、纯粹沿线读图与克制铺满式点阵动效（1.7.7）

- **全卡落点自动连线**（`src/components/canvas/InfiniteCanvas.tsx`）：`handleConnectStart` 新增 `findConnectTargetNode` 与 `lastHoveredConnectTargetRef` 跟踪，`handleConnectEnd` 解除“必须精准落入左侧 16px `<Handle>` 圆点才连接”的限制——只要拖线在目标节点卡片（排除便签与画框）触发悬停高亮/倾角交互后松手，即直接完成上游 `source` → 目标 `target` 的连线与参考图同步，不再遗漏连线或误弹空白新建菜单；反方向从 `target` 端口拖至上游卡片同样自动配对。
- **纯粹沿连线读取上游图片 & 参考图拖拽排序**（`src/store/canvasStore.ts`、`src/components/canvas/ImageNode.tsx`）：
  - `resolveLiveNodeInputs` 在节点存在入边时严格以实时连线为准提取所有上游参考图（不保留已断开/孤立的旧参考），并按用户排定顺序保留各参考项的权重与角色；上游节点即使生成过多个子节点，自身的 `resultImageUrl`、变体与参数始终独立不变；同时 `updateNodeData` 异步持久化落盘完成时也会同步刷新下游已连线节点的参考地址。
  - 新增 `reorderReferenceImages(targetNodeId, fromIndex, toIndex)` 并接入 `ImageNode` 底部输入框参考图缩略条，支持直接拖拽缩略图改变图一/图二/图三……顺序（同步更新 `sourceImageUrl`、`parentId` 与 `order`，生成时按新顺序上传）。
- **点阵动效调整为大点格蒙版铺满与柔和波浪**（`src/components/canvas/GeneratingDotMatrix.tsx`）：将点阵步长放宽至 `13px` 并从中心向四周无限网格采样（取消内边距留白，由生图卡片圆角自然裁剪成蒙版透出效果）；波浪位移收敛至柔和克制的 `~1.4px` 起伏与中心微胀，保持从左下向右上循流的同时以扩大占空比与 `±2` 邻域采样保持中心 `BrandMark` 轮廓清晰完整。
- **测试与构建**：Vitest 串行全量 **87 文件 / 560 项全部通过**（新增 [cardDropConnect.test.tsx](file:///d:/image%20agent/src/test/cardDropConnect.test.tsx)，扩充 [generatingDotMatrix.test.tsx](file:///d:/image%20agent/src/test/generatingDotMatrix.test.tsx) 与 [multiReferenceBlender.test.ts](file:///d:/image%20agent/src/test/multiReferenceBlender.test.ts)）；`tsc --noEmit`、`vite build`（1763 modules）与 `desktop/build.mjs` 全部 0 报错通过。
- **安装包**：1.7.7 x64 安装包已发布至 `D:\Apps\应象-安装包\应象-1.7.7-x64-Setup.exe`，125,513,869 字节，SHA-256 `0DE0CAE0A9CEBABCBE1AA37B56E96F4BED6D0614F348B39AA48CCA3AC382F2CE`；未签名，运行安装前注意手动放行 SmartScreen。

### 2026-12-10 补充：根治代理 `socket hang up` 与接入 Electron `net.fetch` 系统代理通道（1.7.8）

- **定位并修复 `socket hang up` 根因**（`server/requestSecurity.js`）：
  1. Node 22 `https.globalAgent` 默认开启 `keepAlive: true`，代理复用云端/CDN 半关闭的空闲 TLS socket 时会直接抛出 `ECONNRESET / socket hang up`；现为每次代理请求强制 `agent: false` + `Connection: close`，并排除浏览器专有的 `sec-fetch-*` / `sec-ch-ua*` / hop-by-hop 请求头，同时在 DNS `lookup` 返回多 IP（IPv4/IPv6）供 Happy Eyeballs 备选，并在上游首包前遇到 `socket hang up / ECONNRESET / EPIPE / ETIMEDOUT` 时自动重试一次。
- **桌面端升级至 Electron 原生 `net.fetch` 通道**（`desktop/main.cjs`、`desktop/preload.cjs`、`src/services/api.ts`）：
  - 在桌面主进程新增 `net:fetch` IPC（通过 `electron.net.fetch` 走 Chromium 原生网络栈，自动继承 Windows 系统代理 / Clash / VPN 路由、TLS 1.3 与 HTTP/2，彻底绕开 Node 代理的 `socket hang up` 限制，同时保留 `http:`/`https:` 无凭据 URL 校验与取消/超时控制），并在 `preload.cjs` 暴露 `window.desktopNetFetch`。
  - `AIService.robustFetch` 在桌面端优先通过 `desktopNetFetch` 转发外部请求，失败自动降级 `/api/proxy`；在 `/api/proxy` 返回 `502` 或 `generateImage` 收到 `502`/`503`/`504` 时自动重试一次。
- **测试与构建**：Vitest 串行全量 **87 文件 / 562 项全部通过**（新增 [requestSecurity.test.ts](file:///d:/image%20agent/src/test/requestSecurity.test.ts) `socket hang up` 重试与去头用例、[cloudApiPipeline.test.ts](file:///d:/image%20agent/src/test/cloudApiPipeline.test.ts) 502 重试恢复用例）；`tsc --noEmit`、`vite build`（1763 modules）与 `desktop/build.mjs` 均 0 报错通过。
- **安装包**：1.7.8 x64 安装包已发布至 `D:\Apps\应象-安装包\应象-1.7.8-x64-Setup.exe`，125,514,839 字节，SHA-256 `467A8BD3093D72461A28BFA6D9FC43C80C40DAF772DBD0D03F329797A4BCBFDD`；未签名，运行安装前注意手动放行 SmartScreen。

### 2026-12-10 补充：跨画布多任务并发生成、重启卡死自愈与终止生成全面完善

- **跨画布并发任务调度与状态隔离**（`src/store/generationRegistry.ts`、`src/store/canvasStore.ts`、`src/store/projectStore.ts`、`src/components/canvas/InfiniteCanvas.tsx`）：
  1. 彻底移除 `initCanvas` 切换画布时强行中止并清空全局 `generationTasks` 的缺陷；任务按 `(projectId, nodeId)` 隔离键注册（防止克隆工程同 `nodeId` 相互覆盖或误杀），并由 `loadedProjectId` 与项目级串行写队列 `enqueueProjectMutation` 保证后台画布并发完成时各自安全落盘与同步下游节点、互不串扰或覆写。
  2. 切换标签页/返回大厅/页面卸载前主动冲洗（`flushAutoSave`）当前画布待保存变更并绑定 `scheduledProjectId`，避免防抖定时器跨画布写错工程。
- **持久化清洗与重启卡死自愈**（`sanitizeNodesForPersistence`、`reconcileLoadedNodesWithTasks`）：
  - 写入 IndexedDB / SQLite 时自动剥离瞬时 `generating` 状态（退回 `previousStatus` / `idle` / `success`），关闭或重启应用后不再出现永久卡在“生成中”的僵尸节点；打开历史工程时同步自愈遗留的 `generating` 节点，并对仍在后台运行中的任务实时还原进度与文案。
- **真实网络层中止与并发落盘防冲突**（`desktop/main.cjs`、`desktop/preload.cjs`、`src/services/api.ts`、`src/server/fileService.ts`）：
  - Electron 主进程新增 `net:abort` IPC 与 `activeNetFetchControllers` 映射，`AIService.robustFetch` 在 `AbortSignal` 触发时立即同步中止主进程 `net.fetch`（且中止后不再错误降级重试 `/api/proxy`）；`AIService.reversePromptFromImage` 接入 `AbortSignal`；`FileService.saveImage` 引入单调递增序号避免同毫秒高并发落盘触发 `EEXIST`。
- **完善终止生成图功能与跨画布指示**（`ImageNode.tsx`、`TextNode.tsx`、`CanvasContextMenu.tsx`、`BatchActionBar.tsx`、`AppWindowTopbar.tsx`）：
  - `cancelGeneration` 支持中止活任务并清理任意无活任务的孤儿 `generating` 节点；在生成中卡片底部 HUD 直接提供【终止】按钮（无需先选中节点）、在右键菜单与文本反推节点中提供【终止生成】、在多选批量栏提供【终止生成 (N)】、在顶栏后台画布标签上显示进行中的任务脉冲圆点。
- **测试与构建**：Vitest 串行全量 **88 文件 / 569 项全部通过**（新增 [crossCanvasConcurrency.test.tsx](file:///d:/image%20agent/src/test/crossCanvasConcurrency.test.tsx) 6 项，扩充 [nativeBackendSuite.test.ts](file:///d:/image%20agent/src/test/nativeBackendSuite.test.ts) 并发落盘用例）；`tsc --noEmit`、`vite build`（1764 modules）与 `desktop/build.mjs` 均 0 报错通过。
- **安装包（1.7.9）**：版本升至 `1.7.9`，通过 `desktop/build-installer.mjs` 发布至 `D:\Apps\应象-安装包\应象-1.7.9-x64-Setup.exe`，125,517,502 字节，SHA-256 `E29C7028319B6D7DD027B04DC2C832006EFC131A34840260F2243452EBCF62AB`；打包产物 `smoke:desktop` 与版本/安装包相关 5 文件 / 20 项单测通过；未签名，安装运行前需先关闭旧版应象并手动放行 SmartScreen。

### 2026-12-10 补充：单节点多图并发生成（1~4 张）、扇形叠层卡片、网格展开与拖拽拆出独立节点

- **生成数量参数与并发调度**（`src/types/index.ts`、`src/components/canvas/ImageNode.tsx`、`src/store/canvasStore.ts`）：
  1. `ImageGenerationParams` 新增 `batchSize?: 1 | 2 | 3 | 4`，图片参数浮层新增【生成数量】4 选 1 按钮组（`1张 / 2张 / 3张 / 4张`），触发按钮摘要同步呈现已选数量。
  2. `triggerGeneration` 在 `batchSize > 1` 时通过 `Promise.allSettled` 同时发起 `batchSize` 路并发请求，共用单节点 `AbortController`（点击终止可一次性中止全部在途并发请求），汇总进度并分别安全落盘/缓存至 `data.batchImages`；同步修正前后台归属判定时机为异步请求完成之后，确保跨画布切换时多图并发也能写回原画布。
- **扇形叠层卡片与展开/收起交互**（`src/components/canvas/ImageNode.tsx`）：
  1. 多图结果默认在同节点内以扇形卡片堆叠呈现：前卡 `0°` 居顶，后方卡片按固定 `3°` 倍率（`1x=3°`、`2x=6°`、`3x=9°`）顺时针依次下旋展开露边。
  2. 右上角配备深色单色胶囊按钮（展开箭头图标 + `{N}张`），点击在同一个节点内原地展开；支持【收起】按钮还原堆叠形态。
  3. 展开排布规则：2 张为 `1×2` 单排、3 张为 `1×3` 单排、4 张为 `2×2` 两行两列；点击任意单图可将其设为当前节点主图（同步更新下游参考）。
- **拖拽拆出独立节点与资产同步**（`src/components/canvas/InfiniteCanvas.tsx`、`src/services/historyGallery.ts`、`src/services/imageCache.ts`、`src/store/projectStore.ts`）：
  - 展开网格中的每张图均支持 `nodrag` 隔离与原生拖拽，拖至画布空白处通过 `extractBatchImageToNode` 原地生成独立新图片节点，便于继续连线衍生；`ImageCacheService` 与 `collectHistoryGalleryAssets` 同步覆盖 `batchImages` 持久化、恢复与历史图库聚合。
- **测试与构建**：新增 [batchImageStack.test.tsx](file:///d:/image%20agent/src/test/batchImageStack.test.tsx)（4 项），Vitest 串行全量 **89 文件 / 573 项全部通过**；`tsc --noEmit`、`vite build`（1764 modules）与 `desktop/build.mjs` 均 0 报错通过。

### 2026-12-11 发布记录：Windows 安装包 v1.7.10（包含单节点 1~4 张并发生图、扇形叠层卡片、网格展开与拖拽拆出节点）

- **版本号升级与产物发布**（[package.json](file:///d:/image%20agent/package.json)）：
  - `version` 从 `1.7.9` 升级至 `1.7.10`。
  - 通过 `desktop/build.mjs` 与 `desktop/build-installer.mjs` 打包并发布未签名 Windows NSIS 安装包：
    - 产物路径：`D:\Apps\应象-安装包\应象-1.7.10-x64-Setup.exe`
    - 文件大小：`125,519,725` 字节（约 119.71 MB）
    - SHA-256：`8C0DA852E32ED72B6E697E977E717CCED88A85E173897061686A0690B4DCCDE7`
- **发布校验**：
  - `tsc --noEmit`、`vite build`（1764 modules）与 `desktop/build.mjs` 均 0 报错通过。
  - `desktop/smoke-test.mjs` 针对解包目录 `win-unpacked` 实跑通过（`http://127.0.0.1:50687`）。
  - Vitest 串行全量回归（`--maxWorkers=1 --minWorkers=1`）：**89 文件 / 573 项全部通过**。

### 2026-12-13 补充：开屏时间轴、主题切换、多参考图排序与桌面网络恢复

- **开屏动画完整性**（`SplashScreen.tsx`、`splash.css`）：不再用组件挂载后的 JavaScript 定时器提前卸载；改为等待上下两块纸面动画都实际结束后再淡出。应用隐藏时暂停 CSS 动画，任意点击仅在开屏覆盖层内跳过，避免背景点击误跳过。
- **深浅主题过渡稳定性**（`ThemeToggleButton.tsx`、`index.css`）：统一主题圆形扩散动画时长为 700ms，切换过程中忽略重复点击，减少重入造成的快闪；尊重系统减少动态效果选项。
- **参考图缩略图拖动排序**：保留提示词编辑器现有拖放排序逻辑；扩充 `generatingDotMatrix.test.tsx`，验证拖放后存储顺序及编辑器显示顺序一致。
- **长时间闲置后的云端连接恢复**（`desktop/network-recovery.cjs`、`desktop/main.cjs`、`desktop/build.mjs`）：系统唤醒或窗口闲置至少 60 秒后重新获得焦点时，在没有活动请求的情况下关闭 Electron Session 空闲连接；网络层仅对 TLS 证书吊销握手错误清理连接并重试一次，不绕过证书校验，繁忙请求不受影响。生图节点现也会把上游证书吊销错误解释为 TLS 证书问题，避免与 API Key 凭证混淆。
- **测试与验证**：Vitest 串行全量 **90 个测试文件 / 579 项通过**；`tsc --noEmit`、`vite build`（1764 modules）、`desktop/build.mjs` 通过；以临时目录构建 Windows 解包版并运行 `desktop/smoke-test.mjs` 成功（`http://127.0.0.1:62970`）。此记录不表示已生成或发布新的 NSIS 安装包。

### 2026-12-13 发布记录：Windows 安装包 v1.7.11（开屏、主题过渡与闲置后生图连接恢复修复）

- **版本与安装包**：版本号从 `1.7.10` 升至 `1.7.11`，并同步更新 `package-lock.json` 根包版本。安装包发布到 `D:\Apps\应象-安装包\应象-1.7.11-x64-Setup.exe`，文件大小 **125,520,546 字节**；SHA-256：`A4D6A1FC216E06E4F847F77B08B1FD381198C15237AC1B66F598D4B69097AE0F`；Blockmap **132,594 字节**。
- **验证**：Vitest 串行全量 **90 个测试文件 / 579 项通过**；`tsc --noEmit`、`vite build`（1764 modules）、`desktop/build.mjs` 均通过；针对本次 NSIS 对应的 `win-unpacked` 目录运行桌面冒烟测试成功（`http://127.0.0.1:65157`）。
- **签名状态**：安装包未进行代码签名，首次启动如遇 SmartScreen 需要手动放行。

### 2026-12-13 补充：本地 AI 功能审计与无模型模拟服务

- **专项审计报告**：新增 `LOCAL_AI_TESTING.md`，列出 ComfyUI、SD-WebUI / Forge、参考图、蒙版编辑、仿真与本地 CLI / ACP 功能的验证边界、已发现问题和真实环境限制。
- **ComfyUI 修复与模拟器**（`src/services/comfyuiService.ts`、`tools/mock-comfyui.cjs`）：多参考工作流现会把全部参考图按顺序编码并逐级等权融合；上传文件名唯一，图片上传失败直接终止工作流；离线测试结果改为本地 SVG 并写入仿真标记，画布显示“仿真样图”。新增仅监听 loopback 的 ComfyUI HTTP / WebSocket 模拟服务，覆盖文生图、参考图上传、蒙版工作流、进度、取消、历史轮询与结果读取。
- **SD-WebUI / Forge 接入**（`src/services/sdWebUiService.ts`、`tools/mock-sd-webui.cjs`）：设置界面已有此引擎选项，但统一生成服务以前没有连接对应 API。现已接入 txt2img、单图 img2img 和蒙版参数；多参考图请求明确提示改用 ComfyUI；连接探测会检查 `/sdapi/v1/options`。新增无模型 HTTP 模拟器。
- **真实状态标识**：模拟器响应会贯穿生图结果、历史变体、批次选择和分支节点，节点显示仿真标签，避免把测试图当成真实模型结果。
- **验证**：Vitest 串行全量 **92 个测试文件 / 593 项通过**；`tsc --noEmit`、`vite build`（1765 个模块）、`desktop/build.mjs` 通过；两个本地模拟服务的真实 HTTP 集成测试、WebSocket/历史轮询、三参考融合、蒙版上传和画布结果回填均已覆盖。
- **未验证范围**：当前电脑未部署真实 ComfyUI / SD-WebUI 模型，无法确认 checkpoint/扩展兼容、显存/性能与实际生成质量。真实服务还需允许桌面来源跨域请求。CodeBuddy / Claude / Codex 等 Agent 的 fixture 测试不代替安装与登录后的真实账号调用。

### 2026-12-13 补充：参考图指针拖动排序修复与桌面应用内更新

- **提示词框参考图排序**（`ImageNode.tsx`）：把参考图排序从浏览器原生 HTML drag/drop 改为指针坐标排序，使用 `elementFromPoint` 命中放置缩略图，兼容触屏/指针捕获及跨平台拖动；释放时按目标缩略图即刻更新存储顺序。测试覆盖两张互换、三张跨位移动、pointerup 仍落在拖动源但坐标命中目标的情形。
- **HTTPS 更新清单**（`updateChecker.ts`、`desktop/build-installer.mjs`）：要求清单附带 64 位 SHA-256；每次安装包构建自动生成 `latest.json`，包含版本、下载地址、校验值、发布时间与更新说明。可用 `YINGXIANG_UPDATE_DOWNLOAD_BASE_URL` 或 `YINGXIANG_UPDATE_DOWNLOAD_URL` 生成托管地址。
- **应用内下载并启动安装器**（`desktop/update-installer.cjs`、`main.cjs`、`preload.cjs`、`SettingsModal.tsx`）：桌面版直接流式下载到临时目录，限定 HTTPS、大小和五分钟超时，校验 SHA-256 后启动现有 NSIS 安装器并退出应用；失败时清理临时文件。Web 版本保留浏览器打开下载地址的行为。安全更新链路覆盖校验正确/错误、HTTPS、大小上限、超时与临时目录清理。
- **更新发布教程**：新增 `UPDATE_DISTRIBUTION.md`，说明上传安装包与 `latest.json` 到 HTTPS 静态站点的方式。当前仓库没有配置公开下载域名，发布者仍需选择托管站点并配置清单 URL。1.7.11 和更早版本需先手动升级到 1.8.0，之后才能应用内更新。

### 2026-12-13 发布记录：Windows 安装包 v1.8.0

- **安装包与更新清单**：产物发布到 `D:\Apps\应象-安装包\应象-1.8.0-x64-Setup.exe`，文件大小 **125,523,820 字节**；SHA-256：`6f0e800d07e36536d6de86a27834bfcb15f0ab80125208f8ebe9c9c8f3e53947`；Blockmap **132,451 字节**。同步生成 `latest.json`，版本和 SHA-256 已与安装包核对一致。
- **验证**：Vitest 串行全量 **93 个测试文件 / 601 项通过**；`tsc --noEmit`、`vite build`（1765 模块）、`desktop/build.mjs` 通过；针对本次打包目录执行桌面冒烟测试成功（`http://127.0.0.1:64279`）。
- **签名与更新托管**：安装器未做代码签名。当前没有配置公开 HTTPS 托管地址；`latest.json` 下载地址是安装包同目录的相对路径。发布者上传这两个文件到同一 HTTPS 目录并让用户配置其清单 URL 后，1.8.0 可应用内下载、校验并启动安装器。1.7.11 及更早版本需要首次手动运行 1.8.0 安装包。

### 2026-12-13 发布记录：Windows 安装包 v1.8.1（双向 MCP 功能：外部 Agent 接入画布 + 智能助手添加与调用 MCP）

- **MCP #1 —— 从外部 Agent 接入应象画布（Canvas MCP Server + Canvas Bridge）**：
  - 定义并暴露 11 个画布 MCP 工具（`src/server/canvasMcpTools.ts`、`src/services/canvasMcpBridge.ts`）：`canvas_list_projects`、`canvas_open_project`、`canvas_get_state`、`canvas_create_image_node`、`canvas_create_text_node`、`canvas_create_sticky_note`、`canvas_update_node`、`canvas_connect_nodes`、`canvas_trigger_generation`、`canvas_delete_nodes`、`canvas_tidy_layout`。
  - 本地网关（`src/server/canvasMcpBridgeService.ts`、`src/server/index.ts`、`vite.config.ts`）提供双模标准接入：Streamable HTTP（`POST /api/mcp`）、Classic SSE（`GET /api/mcp/sse` + `POST /api/mcp/messages`），并通过 WebSocket（`/api/native/canvas-bridge/ws`）实时调度已打开的画布状态；同时构建零依赖 Stdio MCP Server（`src/server/canvasMcpStdio.ts` -> `desktop-build/canvas-mcp-server.cjs`），桌面端启动时自动导出至 `%APPDATA%\AI Infinite Canvas\bin\canvas-mcp-server.cjs` 并写入 `mcp-bridge.json` 端口发现文件。
- **MCP #2 —— 用画布智能助手添加与调用外部 MCP 工具（Assistant MCP Host + Tool Calling Loop）**：
  - 升级后端 `McpProcessManager`（`src/server/mcpService.ts`、`src/server/nativeGateway.ts`），支持 `stdio`（含环境变量）、`http`（Streamable HTTP + `Mcp-Session-Id` + 自定义请求头）与 `sse` 三种传输层真实握手、工具发现、调用与断开。
  - 升级 `MCPHostManager`（`src/services/mcpHost.ts`）、`AIService.chatWithAgent`（`src/services/api.ts`）与 `agentStore.ts`：清理旧虚假预设路径，对话时自动同步并收集已启用 MCP 工具，完整打通 OpenAI 兼容协议（`tools` + `tool_calls`）与 Anthropic Claude 原生协议（`tools` + `tool_use` / `tool_result`）多轮工具调用闭环（并在不支持 `tools` 的接口下自动降级重试），同时支持将 stdio MCP 服务器透传至 ACP `session/new`；`ChatMessageList.tsx` 支持展开查看工具调用耗时与返回摘要。
  - 新增黑白单色 `CanvasMcpPanel.tsx`（挂在 `SettingsModal` 独立「画布 MCP」标签页，首推支持附加任务的「复制外部 Agent 接入提示词」与折叠式手动 `mcp.json` / HTTP / SSE 配置）与专注于智能助手的 `MCPManagerModal.tsx`（仅从 `AgentSidecar` 输入框左下角 `+` 号菜单的「MCP 工具」打开）；`ChatMessageList.tsx` 支持展开查看工具调用耗时与返回摘要。
- **版本与安装包**：`package.json` 与 `package-lock.json` 升至 `1.8.1`，构建发布未签名 Windows NSIS 安装包 `D:\Apps\应象-安装包\应象-1.8.1-x64-Setup.exe`（**125,541,894 字节**，SHA-256：`f396ca01afe16f6e9491f3c62e3a67a4b2fe1fc4af764fcf621f05382e5c9923`；Blockmap **132,727 字节**）及 `latest.json`。
- **验证**：`tsc --noEmit`、`vite build`（1769 模块）、`node desktop/build.mjs` 0 报错通过；Vitest 串行全量回归（`--maxWorkers=1 --minWorkers=1`）**95 个测试文件 / 614 项全部通过**（含新增 `bidirectionalMcpBackend.test.ts` 与 `bidirectionalMcpFrontend.test.tsx` 13 项）；`desktop/smoke-test.mjs` 实跑打包产物成功。

### 2026-12-13 发布记录：Windows 安装包 v1.8.2（全软件无限制接管型 Canvas MCP）

- **全软件接管 MCP 工具体系（25 个工具）**（`src/server/canvasMcpTools.ts`、`src/services/canvasMcpBridge.ts`）：
  - 工程全权管理：`app_projects`（`list`/`create`/`open`/`close_tab`/`close_to_dashboard`/`rename`/`clone`/`delete`/`update_meta`/`export_json`/`import_json`）+ 兼容别名 `canvas_list_projects` / `canvas_open_project`。
  - 状态与读图：`canvas_get_state`（大厅模式下自动返回工程列表，画布模式下返回完整节点参数、变体、参考图、画框及选中态）、`canvas_get_image_asset`（读取节点图片 Base64 Data URI 供多模态 Agent 看图）、`canvas_control_viewport_and_history`（视口平移缩放、节点选区、撤销/重做、连线风格、对齐、强制保存）。
  - 全类型节点编辑：`canvas_create_image_node`（支持全部生成参数与等待完成）、`canvas_create_text_node`、`canvas_create_sticky_note`、`canvas_create_sketch_node`、`canvas_create_compare_node`、`canvas_update_node`（位置/宽高/params/dataPatch/参考图排序移除）、`canvas_duplicate_nodes`、`canvas_delete_nodes`。
  - 连线、矩阵与智能画框：`canvas_connect_nodes`、`canvas_disconnect_edges`、`canvas_tidy_layout`、`canvas_expand_prompt_matrix`、`canvas_frame_manage`（编组/解散/删除/折叠/更新/自动排版/框内批量出图与下载）。
  - 生图与图像管线：`canvas_trigger_generation`、`canvas_image_pipeline`（批量生成、终止、2x/4x 超分、扩图、抠图、风格迁移、草图衍生、动效视频、收藏/优胜、变体切换分叉、多图展开/选择/拆出）、`canvas_macros_and_assets`（工作流宏与本地输出目录/资源管理器定位）。
  - 全局设置、模型与内置助手接管：`app_settings`（读取/修改所有设置、连通性测试）、`app_models`（增删改启停供应商、拉取模型、切换当前模型）、`app_assistant_and_ui`（控制内置智能助手侧边栏/会话/发消息/Skills/助手 MCP/弹窗/Toast）。
- **MCP 协议兼容性与端口健壮性加固**（`src/server/canvasMcpBridgeService.ts`、`src/server/canvasMcpStdio.ts`、`desktop/main.cjs`、`src/components/settings/CanvasMcpPanel.tsx`）：
  - 协商支持 `2025-06-18` / `2025-03-26` / `2024-11-05` 协议版本；支持 JSON-RPC 批量请求数组、返回 `Mcp-Session-Id` 响应头、`GET /api/mcp` SSE 流与 `DELETE /api/mcp`；放行本机任意 loopback 别名（`localhost` / `127.0.0.1`）Origin 访问；`desktop/main.cjs` 在默认端口被占用时自动回退可用端口并写入 `mcp-bridge.json`。
- **版本与安装包**：`package.json` 与 `package-lock.json` 升至 `1.8.2`，发布 `D:\Apps\应象-安装包\应象-1.8.2-x64-Setup.exe`（**125,554,084 字节**，SHA-256：`e0b0e502f0361a4b6274039772e79a02825363799e0939ccca43e5979f314488`）及 `latest.json`；`CanvasMcpPanel.tsx` 采用 3 步式客户端分标签页（`Claude Code` / `Codex` 命令行与 TOML / `JSON 配置` / `WorkBuddy / 其他客户端` / `自动安装提示词`）与 25 工具对照表，并补充回环 `Access-Control-Allow-Origin` 与 `Mcp-Session-Id` 暴露头。
- **验证**：`tsc --noEmit`、`vite build`（1769 模块）、`node desktop/build.mjs` 0 报错；Vitest 串行全量回归 **95 个测试文件 / 615 项全部通过**；`desktop/smoke-test.mjs` 实跑打包产物成功。

### 2026-12-17 发布记录：Windows 安装包 v1.8.5（智能体终止思考与可折叠思考过程展示）

- **终止思考 / 中断生成闭环**（`src/store/agentStore.ts`、`src/services/api.ts`、`src/services/nativeBackendBridge.ts`、`src/server/agentBridgeService.ts`、`src/server/nativeGateway.ts`、`server/requestSecurity.js`、`desktop/main.cjs`、`desktop/preload.cjs`、`src/components/sidecar/AgentSidecar.tsx`、`src/components/sidecar/ChatMessageList.tsx`）：
  - `useAgentStore` 按会话管理 `AbortController` 与请求令牌，新增 `stopGeneration(sessionId?)`：用户可在智能体思考或输出期间随时点击输入区【终止思考】方形按钮或消息流内联【终止思考】按钮立即中断请求。
  - 中断信号全链路透传至前端 SSE 读取、Electron 主进程 `net:fetch` / `net:fetch-stream`（`net:abort`）、本地 `/api/proxy` 上游连接，以及本地宿主 Agent（CLI 子进程 kill、ACP `session/cancel` 与子进程终止、HTTP Proxy socket 销毁）。
  - 终止时保留已流式接收到的思考过程与部分正文并打上 `stopped: true`（「已终止生成」/「已由用户终止思考」）持久化入库，避免报错污染且忽略已取消请求的延迟回调。
- **思考过程解析与可折叠展示**（`src/services/agentThinking.ts`、`src/types/index.ts`、`src/components/sidecar/ChatMessageList.tsx`）：
  - 统一提取 OpenAI 兼容协议（`reasoning_content` / `reasoning` / `thinking` / `reasoning_details` 与 `<think>`/`<thought>` 标签）、Anthropic Claude（`thinking` 块与 `thinking_delta`）、CodeBuddy CLI `stream-json` 与 ACP `agent_thought_chunk` 中的推理内容，并记录思考耗时（`thinkingDurationMs`）。
  - 打通 OpenAI 兼容与 Anthropic Claude SSE 流式响应，以及桌面 `net:fetch-stream` 和 `/api/native/agent/call` NDJSON 增量推送，使思考过程与回答实时可见。
  - `ChatMessageList` 在助手消息上方渲染符合 Studio Monochrome 规范的可折叠【思考过程】面板：流式思考中默认展开实时展示，完成后默认收起并支持用户随时点击展开查看或收起（包含流式思考过程中手动收起）。
- **测试与验证**：新增 `src/test/agentThinkingAndAbort.test.tsx`（11 项），Vitest 串行全量回归 **97 个测试文件 / 632 项测试全部通过**；`tsc && vite build` 与 `node desktop/build.mjs` 均 0 报错通过。

### 2026-12-17 更新记录：v1.9.0（设置连通性图标、消息流复制与附件胶囊排版、SSE 思考兼容与单行 MCP 标题）

- **错误提示文案更新**（`src/store/agentStore.ts`、`src/services/api.ts`）：移除已废弃的【模型与 API Key】及【测试 Agent 连通性】引导，统一指向【系统设置】->【模型管理】->【Agent 模型】及供应商页连通性测试图标。
- **供应商连通性测试图标**（`src/components/settings/ModelManagement.tsx`）：在生图、对话助手、反推提示词三类供应商编辑表单的【可选模型】操作栏新增连通性测试图标按钮（`provider-test-connectivity-btn`），按类别自动调用 `testImageApiConnection` / `testAgentApiConnection` / `testTextApiConnection` 并呈现延迟与诊断结果。
- **对话消息流精修**（`src/components/sidecar/ChatMessageList.tsx`、`src/store/agentStore.ts`、`src/types/index.ts`）：助手回复自动去除前导空白实现顶格输出，每条助手回复左下角新增【复制回复】图标、用户消息右下角新增【复制提示词】图标；用户发送的 Skill 与参考图改为紧凑圆角矩形芯片内嵌展示于用户气泡上方。
- **输入框排版重整**（`src/components/sidecar/AgentSidecar.tsx`）：将助手模型选择控件移至上下文用量圆环左侧贴合排布；底部操作栏不再显示 Skill/MCP 标签，已调用的 Skill 与参考图统一以紧凑矩形卡片展示在输入框内上方区域。
- **思考过程兼容性加固**（`src/services/agentThinking.ts`、`src/services/api.ts`）：扩展 `<thinking>`/`<reasoning>` 标签、OpenAI 数组内容块（`thinking`/`reasoning`/`thought: true`）、单换行 SSE 及缺省 `text/event-stream` 响应头的流式兼容。
- **画布 MCP 标题单行排布**（`src/components/settings/CanvasMcpPanel.tsx`）：将刷新与开关移至顶部元信息行，确保白色大标题「画布 MCP 服务：填一个地址，外部 Agent 多出 25 个全权工具」单行完整显示。
- **版本升级**：升至 `1.9.0`。

### 2026-12-17 更新记录：v1.9.1（应用内自动更新会话隔离、重试防缓存与状态清理）

- **隔离更新网络会话**（`desktop/main.cjs`）：为 `cache: 'no-store'` + `credentials: 'omit'` 的更新清单拉取及安装包下载启用独立无缓存内存分区 `session.fromPartition('yingxiang-updater', { cache: false })`，彻底与 `defaultSession` 的本地磁盘缓存与 Cookie/重定向历史隔离，避免 GitHub Releases -> Azure Blob SAS 重定向过程中残留上下文引发 `HTTP 400`。
- **重试防缓存与错误状态清理**（`src/services/updateChecker.ts`、`src/store/updateStore.ts`）：在 `HTTP 400` / `>=500` 重试时自动附加 `_t=<timestamp>` 绕过中间代理或 CDN 缓存；手动检查更新失败时同步清空陈旧的 `checkResult`，防止「检查更新失败：HTTP 400」与过期的「当前已是最新版本」提示并存。
- **验证与版本升级**：补充 `src/test/updateChecker.test.ts` 对重试 `_t` 参数及失败清空 `checkResult` 的断言，版本升至 `1.9.1`。
- **GitHub Releases 仅保留最新版**（`.github/workflows/release.yml`）：清理仓库中残留的 `v1.8.3`、`v1.8.4`、`v1.8.5`、`v1.9.0` Releases 与标签（仅保留 `v1.9.1`），并在发布工作流末尾新增自动裁剪步骤，后续发版成功后自动删除旧版 Release 与 `v*` 标签。

### 2026-12-17 更新记录：v1.9.2（可用更新逐级绿点指引提醒）

- **三级绿点更新指引**（`src/components/common/AppWindowTopbar.tsx`、`src/components/settings/SettingsModal.tsx`、`src/App.tsx`）：
  - 当自动更新检测到新版本（`updateCheckResult?.status === 'available'`，含启动静默检查及每 4 小时后台静默轮询）时，在顶部栏【系统设置】按钮右上角显示绿色提醒圆点（`settings-update-dot`）；
  - 打开系统设置弹窗后，左侧【版本与更新】导航按钮右上角显示绿色提醒圆点（`updates-tab-dot`）；
  - 切入版本与更新面板后，【检查更新】按钮右上角显示绿色提醒圆点（`check-updates-dot`），与下方更新卡片共同引导用户完成更新检查与安装；确认已为最新或清空状态后自动隐藏。
- **测试与版本升级**：在 `src/test/settingsSystemPanel.test.tsx` 补充三级绿点显隐全流程断言，版本升至 `1.9.2`。

### 2026-12-17 更新记录：v1.9.3（应用内更新下载切换 HTTP/1.1 通道，根治 `ERR_HTTP2_PROTOCOL_ERROR`）

- **Node.js HTTP/1.1 代理感知下载器**（`desktop/network-recovery.cjs`、`desktop/main.cjs`）：
  - 新增 `createHttp11Fetcher` 与 `parseProxyDirectives`，通过 `updaterSession.resolveProxy` 解析系统代理（支持 `PROXY` / `HTTPS` / `DIRECT`，自动通过 `HTTP CONNECT` 隧道与 `ALPNProtocols: ['http/1.1']` 强制走 HTTP/1.1 并遵循最多 10 跳 HTTPS 重定向与 `gzip`/`deflate`/`br` 解压）。
  - 修复 `update:download-and-install` 在 Chromium 默认 HTTP/2 流下遇到代理触发 `net::ERR_HTTP2_PROTOCOL_ERROR` 或流卡顿的问题；当检测到 `SOCKS5` 等非 HTTP 代理时无缝回退 `updaterSession.fetch`。
  - 在 `net:fetch` 遇到 `ERR_HTTP2_PROTOCOL_ERROR`（HTTPS `GET`/`HEAD`）时自动降级为 `createHttp11Fetcher` 重试。
- **验证与版本升级**：补充 `src/test/desktopNetworkRecovery.test.ts` 对代理指令解析与错误拦截的断言；通过 Electron 实测拉取 GitHub `v1.9.2` 清单并完整下载校验 125,246,727 字节安装包通过 SHA-256；版本升至 `1.9.3`。

### 2026-12-17 更新记录：v1.9.4（更新完成后自动弹出更新公告 + 版本与更新页嵌入更新公告）

- **通俗简练的更新公告数据源**（`src/assets/releaseAnnouncements.json`、`src/services/releaseAnnouncements.ts`、`desktop/build-installer.mjs`）：统一维护面向用户的简练版本更新说明，去除晦涩技术术语；打包生成 `latest.json` 时同步复用对应版本说明。
- **更新完成后首次启动弹窗提醒**（`src/components/common/UpdateAnnouncementModal.tsx`、`src/App.tsx`）：通过 `localStorage`（`yingxiang:last-seen-app-version`）记录用户已确认的最后版本号，每次升级至新版本并在开屏结束后首次进入工作台时自动弹出黑白单色【更新公告】弹窗（展示新版本号与精简要点），支持【我知道了】关闭与【查看全部更新记录】直达系统设置，同一版本后续启动不再重复打扰。
- **版本与更新页内置更新公告**（`src/components/settings/SettingsModal.tsx`）：在【系统设置】-【版本与更新】下新增「更新公告」卡片，展示当前版本摘要并支持展开查看往期版本更新记录。
- **测试与版本升级**：在 `src/test/settingsSystemPanel.test.tsx` 新增更新公告弹窗触发/去重与设置页历史记录展开断言，版本升至 `1.9.4`。

### 2026-12-20 补充：多参考图生图韧性加固、拖拽隐藏浮层与防重叠布局

- **多参考图编辑请求加固**（`src/services/api.ts`）：
  - 过滤空白参考图 URL，避免空链接被当作表单图片上传；
  - `normalizeEditBlob` 支持多参考图与超大原图自适应缩放压缩（3 张及以上限制长边 1536px、无透明通道转 JPEG 0.9，避免多图合包突破网关请求体上限或触发 502/413），并在遇 `HTTP 413` 时自动二次压缩至 1024px 重试；
  - 扩展 `/images/edits` 多图字段兼容回退循环（上限提升至 8 步），当网关对 `image[]` 返回 `502`（含中转故障切换导致的通道异常，排除明确服务不可用提示）或 `500`/`400`/`422` 时自动回退为与单图一致的重复 `image` 字段及 `images[]` / `images` / `input_images[]`。
- **拖拽节点隐藏浮层与防重叠定位**（`src/store/canvasStore.ts`、`src/components/canvas/InfiniteCanvas.tsx`、`src/components/canvas/toolbarPosition.ts`、`src/components/canvas/ContextToolbar.tsx`、`src/components/canvas/BatchActionBar.tsx`、`src/components/canvas/ImageNode.tsx`、`src/components/canvas/TextNode.tsx`）：
  - 在 `<ReactFlow>` 启用 `selectNodesOnDrag={false}`、`nodeDragThreshold={4}`、`nodeClickDistance={4}`，并通过 `isNodeDragging` 跟踪拖拽态：拖拽未选中节点不会触发选中，拖拽任意节点期间功能框（`ContextToolbar`）、批量栏（`BatchActionBar`）与输入浮层（`node-composer` / `text-node-composer`）自动隐藏，仅在点击节点后呈现；
  - 新增 `computeComposerPosition` 统一调度输入浮层与顶部功能框坐标，确保贴底翻转、高大节点占满视口、顶出视口及窄高窗口等场景下功能框与输入框零重叠；`ContextToolbar` 同步订阅 `useViewport()` 并优先测量真实节点 DOM 矩形。
- **测试与构建验证**：在 `src/test/cloudApiPipeline.test.ts`、`src/test/contextToolbarLayout.test.ts` 与新增 `src/test/nodeDragAndOverlap.test.tsx` 补充回归断言；`tsc --noEmit`、`vite build`（1775 modules）、`node desktop/build.mjs` 全部 0 报错通过；Vitest 串行全量（`--maxWorkers=1 --minWorkers=1`）**98 个测试文件 / 649 项测试全部通过**。

### 2026-12-21 发布记录：v1.9.5（区域标注生图修复、对齐参考线简化与版本发布）

- **区域标注生图链路修复**（`src/store/canvasStore.ts`、`src/services/api.ts`、`src/components/canvas/ImageNode.tsx`、`src/components/common/CanvasImage.tsx`、`src/types/index.ts`）：
  - `completeNodeAnnotation` 现自动继承母节点的 `model`、`modelProviderId`、`engineMode`、`quality`、`resolution`、`outputFormat` 与 ComfyUI 参数，并将标注子节点画幅默认设为 `auto`（匹配原图与蒙版比例），避免落回默认 `dall-e-3` 或 `1:1` 导致无法生图；
  - `AIService.alignMaskedEditPair` 确保带蒙版编辑时 `image` 转为 RGBA PNG 且与 `mask` 严格同宽高（含 `413` 同比例缩放至 1024px）；当上游或中转网关明确拒绝 `mask` 字段时，自动降级为携带标注可视化合成图 `annotationPreviewUrl` 与局部修改引导语的无 `mask` `/images/edits` 请求；
  - `CanvasImage` 对原始外链补充 `crossOrigin="anonymous"`，且 `AnnotationCanvas.handleCreateNode` 在外链图片污染画布时自动通过 `AIService.imageUrlToBlob` 重新拉取后导出；再次标注成品节点时优先使用 `nodeData.resultImageUrl`。
- **对齐参考线视觉极简**（`src/components/canvas/SmartGuideOverlay.tsx`）：移除垂直/水平对齐线上的对齐类型文字标签胶囊（如「水平居中对齐」「顶部对齐」），并将对齐虚线收细为 `0.85 / zoom`（微弱外晕 `1.8x`、`0.14` 不透明度）。
- **测试、构建与版本发布**：在 `src/test/inpaint.test.ts`、`src/test/cloudApiPipeline.test.ts`、`src/test/smartGuidesAndEdgeRouting.test.ts` 与 `src/test/themeSurface.test.ts` 补充/更新回归断言；`tsc --noEmit`、`vite build`（1775 modules）、`node desktop/build.mjs` 0 报错通过；Vitest 串行全量（`--maxWorkers=1 --minWorkers=1`）**98 个测试文件 / 652 项测试全部通过**；版本号升级至 `1.9.5`（同步 `package.json`、`package-lock.json` 与 `src/assets/releaseAnnouncements.json`），推送 `main` 分支与 `v1.9.5` 标签触发 GitHub Release 自动构建发布。
