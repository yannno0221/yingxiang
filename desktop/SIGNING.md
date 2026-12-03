# Windows 代码签名说明（应象）

当前所有安装包都是**未签名**的。这不会让程序无法运行，但会让 Windows SmartScreen 在首次运行时
显示「Windows 已保护你的电脑 / 未知发布者」，用户必须点「更多信息 → 仍要运行」才能继续；
在启用严格策略的企业电脑上，可能直接被拦死。

## 先明确一件事

签名**不等于**打开就没有警告。2024 年 3 月之后，微软取消了 EV 证书的「即时信誉」，
无论 OV 还是 EV，新证书签名的新文件都要靠**实际下载与运行量**逐步积累 SmartScreen 信誉。
签名真正解决的是：

- 文件属性里显示发布者名称，而不是「未知发布者」；
- 不被基于「未签名」的策略直接拦截；
- 安装包被篡改时可以被发现（签名校验）。

## 三条可选路线

| 方案 | 成本 | 资质要求 | 效果 | 适合 |
|---|---|---|---|---|
| **不签名** | 0 | 无 | 用户需手动放行；企业环境可能被禁 | 小范围给朋友/同事用 |
| **OV 代码签名证书** | Certum ≈ ¥800–1200/年；GlobalSign ≈ ¥2800/年 | 企业营业执照；个人可考虑 Sectigo IV（≈ ¥3200/年） | 显示公司名，信誉随下载量累积 | 正式对外分发 |
| **微软商店（MSIX）** | 个人开发者账号免费 | 需把安装包改成 MSIX，适配只读安装目录 | 商店重签名，用户从商店安装无警告 | 想走正规渠道且不想买证书 |
| **Azure 制品签名** | $9.99/月 | 个人仅限美国/加拿大；组织需美/加/欧/英 + 3 年纳税记录 | 短期证书，签名有效 | 中国大陆主体目前不适用 |

结论：**如果只是给身边的人用，不签名完全可以**，配一份图文说明即可；要长期对外发布，
Certum 的 OV 证书是性价比最高的一档。

## 证书到位后如何接上构建

### 1. PFX / 硬件令牌（OV、EV 证书）

electron-builder 原生支持，证书到手后设置两个环境变量即可，无需改代码：

```powershell
$env:CSC_LINK = "D:\certs\yingxiang.pfx"   # 或 https 链接 / base64
$env:CSC_KEY_PASSWORD = "证书密码"
npm.cmd run desktop:package
```

如果证书是 USB 令牌（EV 常见），需要先用厂商工具把证书导出为 PFX，或者改用下面的云签名。

### 2. 云签名（Certum SimplySign、Azure 制品签名）

electron-builder 26 已支持 Azure 制品签名，在 `package.json` 的 `build.win` 里加：

```json
"azureSignOptions": {
  "publisherName": "你的法定名称",
  "endpoint": "https://xxx.codesigning.azure.net",
  "codeSigningAccountName": "账号名",
  "certificateProfileName": "证书配置名"
}
```

Certum 的云签名则通过 SimplySign 客户端 + `signtool` 完成，可用 electron-builder 的
`win.sign` 自定义签名命令接入。

### 3. 微软商店（MSIX）

```powershell
npx electron-builder --win appx
```

注意 MSIX 的安装目录是只读的：任何「写在 exe 旁边」的逻辑都会失败。应象目前的 SQLite、
IndexedDB、输出目录都在 `%APPDATA%\AI Infinite Canvas` 下，理论上兼容，但仍需实测。

## 验证签名是否生效

```powershell
Get-AuthenticodeSignature "D:\Apps\应象-安装包\应象-1.6.3-x64-Setup.exe" | Select-Object Status, SignerCertificate
```

`Status` 为 `Valid` 才算签名成功；`NotSigned` 说明构建时没有读到证书。

## 没有证书时的分发建议

1. 给安装包配一份 `安装说明.txt`：写明「点更多信息 → 仍要运行」，并附 SHA-256 校验值；
2. 同时提供免安装的绿色版 ZIP，部分用户更愿意用免安装版；
3. 不要把安装包放进项目目录再发给别人——本机策略会拦截该项目目录下的可执行文件。
