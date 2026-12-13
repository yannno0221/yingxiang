# 应象桌面版更新发布

## 首次设置更新源

桌面版 1.8.0 支持应用内下载并校验更新安装包。发布者需要把下列文件放在同一 HTTPS 目录中：

- `latest.json`
- `应象-<版本>-x64-Setup.exe`

项目的 `desktop/build-installer.mjs` 会在生成安装包时自动写出 `latest.json`，包含版本、相对安装包地址和 SHA-256。只要两份文件在服务器上的相对位置与本地发布目录一致，清单会按相对路径找到安装包。

可以使用 GitHub Releases 配合 Pages、Cloudflare R2、S3 或其他静态 HTTPS 主机。`latest.json` 应设为不缓存或短缓存，版本安装包可设长缓存。后续发布新版本时上传新安装包和覆盖后的 `latest.json` 即可。

首次部署后，让每位用户在应象的【设置 → 版本与更新】中填写稳定清单地址，例如 `https://download.example.com/yingxiang/stable/latest.json`。该地址会保存在本机设置中。发布构建者也可以在打包前设置 `VITE_UPDATE_MANIFEST_URL`，把地址预置在新安装包中。

## 用户如何更新

用户点击【检查更新】。发现新版本后点击【下载并安装更新】。应象会通过 HTTPS 下载文件、核对 SHA-256，再用 Windows 打开 NSIS 安装器。安装器会按当前机器的安装范围提示管理员授权。安装时应象退出，原工程、SQLite、设置与图片目录按现有安装配置保留。

应象 1.7.11 及更早版本只有检查版本和打开下载页的能力。升级到 1.8.0 时需要从发布页手动运行一次安装器。之后可以从应用内下载和启动后续安装器。

## 发布命令

在完成版本号升级、提交代码并验证后运行：

```powershell
npm.cmd run desktop:package
```

默认产物目录为 `D:\Apps\应象-安装包`。如果安装包托管地址不是和清单同目录的相对地址，可在打包前设置：

```powershell
$env:YINGXIANG_UPDATE_DOWNLOAD_BASE_URL = 'https://download.example.com/yingxiang/stable'
npm.cmd run desktop:package
Remove-Item Env:YINGXIANG_UPDATE_DOWNLOAD_BASE_URL
```

此后将生成的安装包和 `latest.json` 上传到上述稳定目录。当前仓库未配置公开的更新域名或远程 Git 发布目标，因此需要发布者选择并配置自己的 HTTPS 文件托管地址。
