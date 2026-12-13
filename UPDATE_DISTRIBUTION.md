# 应象桌面版更新发布指南

## 官方 GitHub Releases 更新源

应象桌面版默认内置官方 GitHub Releases 更新清单地址：

- `https://github.com/yannno0221/yingxiang/releases/latest/download/latest.json`

软件启动后会自动静默检查一次新版本；当检测到新版时，顶部栏会出现更新提示徽章，用户也可随时进入【系统设置 → 版本与更新】手动检查或填入自定义镜像/私有清单地址。

每个正式 Release 只需包含以下两份核心资产：

- `latest.json`
- `Yingxiang-<版本>-x64-Setup.exe`（纯 ASCII 文件名，确保 GitHub Releases 资产名不被改写）

项目的 [desktop/build-installer.mjs](./desktop/build-installer.mjs) 会在本地打包目录同时产出中文命名的 `应象-<版本>-x64-Setup.exe` 与用于 GitHub Releases 分发的 `Yingxiang-<版本>-x64-Setup.exe` 及 `latest.json`（含版本号、相对路径 `./Yingxiang-<版本>-x64-Setup.exe` 与 SHA-256 校验值）。

## 用户如何更新

1. 用户在软件顶部栏看到新版本提示或点击【检查更新】。
2. 点击【下载并安装更新】后，Electron 主进程会通过 HTTPS 流式下载安装包并实时回传进度，随后严格核对 SHA-256。
3. 校验通过后应用退出并自动拉起 NSIS 安装器覆盖升级，原有工程、SQLite 数据库、系统设置与本地图片输出目录全部保留。
4. 若当前网络访问 GitHub 较慢，用户可在【系统设置 → 版本与更新】中填入加速镜像或私有 HTTPS 清单地址，由于 `latest.json` 默认使用相对路径 `./Yingxiang-<版本>-x64-Setup.exe`，安装包会自动跟随清单所在镜像地址下载。

## 发版流程

### 方式一：GitHub Actions 自动构建发布（推荐）

仓库已内置 [release.yml](./.github/workflows/release.yml)。升级 `package.json` 版本号并提交后，推送版本标签即可自动在云端完成测试、Windows NSIS 打包与 Release 发布：

```powershell
git tag v1.8.3
git push origin v1.8.3
```

### 方式二：本机打包后手动上传到 GitHub Release

```powershell
npm.cmd run desktop:package
```

默认产物输出到 `D:\Apps\应象-安装包\`，将其中新版本的 `Yingxiang-<版本>-x64-Setup.exe` 与 `latest.json` 上传到对应的 GitHub Release 即可。当前安装包未做代码签名，首次运行可能触发 Windows SmartScreen 与 UAC 确认提示，需手动放行。
