# AI 无限画布桌面工作台 - Agent 行为规范与工程指南

## 核心行为准则（所有 Agent 必须严格遵守）

1. **改动必 Commit**：每次功能改动或修复完成后，都必须创建一个清晰的 Git commit（包含对应的描述与完成特性），以便追踪和回滚。
2. **测试必全绿**：每次改动后都必须编写或更新相关测试，并在交付给用户前执行全量验证，确保所有测试通过、构建 0 报错。
3. **上下文继承**：在新的会话窗口开始工作前，**首先完整读取根目录下的 [HANDOFF.md](./HANDOFF.md) 和 [PRD.md](./PRD.md)**，全面掌握此前所有窗口的开发历史、架构演进、已完成功能与代码状态。

---

## 常用命令与执行规范（Windows 环境）

> **重要**：在 Windows PowerShell 环境下运行 `npm` 可能会受 ExecutionPolicy 限制拦截 `npm.ps1`，命令行中**请一律使用 `npm.cmd`**：

- **运行全量单测**：`npm.cmd test`（基于 Vitest；以实际输出的文件数与用例数为准，必须全绿）
- **TypeScript 编译与生产打包**：`npm.cmd run build`（`tsc && vite build`，确保 0 警告 0 报错）
- **生成安装包**：`npm.cmd run desktop:package`，产物自动发布到 `D:\Apps\应象-安装包\`
- **启动独立桌面客户端**：`npm.cmd run desktop` 或双击 `start-desktop.bat`（1440x920 居中独立 App 模式）
- **启动 Web 开发服务**：`npm.cmd run dev` 或双击 `start-web.bat`（运行于 `http://localhost:5173/`）

### 安装包输出位置（重要）

- electron-builder 打包 NSIS 时会**执行**一个中间卸载器。本机安全策略会拦截项目目录下可执行文件的执行（exit code 5），所以打包产物一律先输出到系统临时目录，再由 `desktop/build-installer.mjs` 复制到 `D:\Apps\应象-安装包\`。
- **不要**把安装包放在 `D:\image agent\release\` 后直接双击运行——那里只做归档，双击会被安全策略拦掉。
- 若 `npm.cmd run build` 报错或 `esbuild.exe` 无输出，需把 `node_modules\@esbuild\win32-x64\esbuild.exe` 加入火绒信任区。
- 代码签名的方案对比与接入方式见 [desktop/SIGNING.md](./desktop/SIGNING.md)；当前产物未签名，SmartScreen 需手动放行。


---

## 架构与设计规范

1. **视觉风格体系**：全界面严格遵循 **Hallmark Studio Monochrome** 纯黑白灰高对比冷调设计规范。严禁引入未经许可的高饱和度紫/蓝/粉渐变、黄色发光或 Emoji 表情包，保持专业工业设计工作台的克制与纯粹。
2. **双端同构**：保持 Web 端与桌面客户端同构，本地原生功能（物理落盘、Explorer 唤起、SQLite 同步、MCP 进程、协同服务）通过 `NativeBackendBridge` 进行优雅降级与防御。
3. **ACP 协议标准**：本地宿主 Agent 对接统一收敛至标准 ACP (Agent Client Protocol)，由本地 Agent 负责鉴权、模型调度与计费，画布作为前端 Client 注入反向工具。

