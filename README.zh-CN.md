<p align="center"><a href="README.md">한국어</a> · <a href="README.en.md">English</a> · <a href="README.ja.md">日本語</a> · <strong>简体中文</strong></p>
<p align="center"><img src="ui/logo.svg" width="76" height="76" alt=""></p>
<h1 align="center">BotCradle</h1>
<p align="center">在 Windows 上运行多个 Discord 机器人，在同一个窗口里管理各自的启动配置和实时日志。</p>
<p align="center">
  <a href="https://github.com/SF0629/botcradle/releases/download/v0.1.0/BotCradle-0.1.0-windows-x64.zip"><strong>下载 Windows x64 版</strong></a> ·
  <a href="https://github.com/SF0629/botcradle/releases/tag/v0.1.0">v0.1.0 预览版说明</a> ·
  <a href="https://github.com/SF0629/botcradle/releases/download/v0.1.0/SHA256SUMS.txt">SHA-256</a>
</p>

![示例列表里有五个机器人，Nimbus 和 Echo 正在运行。右侧显示 Echo 的运行时长、进程 ID、启动命令和实时日志。](docs/images/overview.png)

一个机器人用 Python 虚拟环境启动，另一个要运行 npm 脚本？为每个机器人保存一次工作目录和启动命令，以后就能直接从列表中单独启动或停止它们，无需逐个打开终端。

**실행 중**（运行中）表示进程正在这台电脑上运行。要确认机器人是否已连接 Discord，请查看登录日志并实际发送一条命令。电脑关机后，机器人也会停止运行。

## 快速开始

需要 Windows 11 x64 和 Microsoft Edge WebView2 Runtime。v0.1.0 是**未签名的预览版**，**应用界面为韩语**。下文会在界面原文旁标注中文含义。请先安装机器人所需的运行环境和依赖包。

1. 点击上方的 Windows x64 下载链接，将 ZIP 中的**所有文件**解压到同一个文件夹。
2. 打开 `BotCradle.exe`，在欢迎界面点击 **프로젝트 폴더 선택**（选择项目文件夹）。如果列表中已有机器人，请先点击左侧的 **봇 등록**（添加机器人）。
3. 选择项目文件夹和常用的启动方式。如果机器人是独立的 EXE 文件，请直接选择 **실행 파일 지정**（指定可执行文件）。
4. 核对 **작업 폴더**（工作目录）和 **실행 명령**（启动命令），点击 **등록하기**（确认添加），再点击 **실행**（启动）。重新打开应用时，列表会自动恢复，机器人需要手动启动。

<details>
<summary>用 PowerShell 校验 ZIP 的 SHA-256</summary>

在下载文件夹中打开 PowerShell，运行以下命令。将 `Hash` 列的值与 [SHA256SUMS.txt](https://github.com/SF0629/botcradle/releases/download/v0.1.0/SHA256SUMS.txt) 中的值进行对比。如果不一致，请勿运行该文件。

```powershell
Get-FileHash -Algorithm SHA256 -LiteralPath '.\BotCradle-0.1.0-windows-x64.zip'
```

</details>

## 无需 Discord 账号即可试用 Echo

Windows 压缩包内的 [Echo 示例](examples/Echo/bot.py) 只需要 Python 3。无需令牌或网络连接，即可体验日志筛选和停止进程的操作。

1. 在解压后的文件夹中选择 `examples\Echo`，确认启动命令为 `python -u bot.py`。
2. 点击 **등록하기**（确认添加），再点击 **Echo 실행**（启动 Echo）。日志中应出现 `READY` 和 `Waiting for Stop...`。
3. 点击 **stderr**，此时应该只剩一行红色的 `Sample stderr message. This is expected.`。这是 Echo 特意输出的测试消息，用来验证筛选功能。
4. 切回 **전체**（全部），点击 **중지**（停止）。看到 `Echo stopped.` 就表示 Echo 已正常退出。

<details>
<summary>查看添加 Echo 的界面</summary>

![左侧选中了 Python 启动方式，右侧显示工作目录和启动命令，右下角是确认添加按钮。](docs/images/add-project.png)

</details>

## 选择启动方式

| 常用命令 | 添加时需要确认的内容 |
| --- | --- |
| `python -u bot.py` | 选择已安装依赖的环境中的 `python.exe`，例如 `.venv\Scripts\python.exe`。 |
| `node index.js` | 确认 `node.exe` 和入口文件。支持 `.js`、`.mjs` 和 `.cjs`。 |
| `npm run start` | 选择 `package.json` 中的 `start` 脚本。如果有 `prestart` 和 `poststart`，也请检查它们的内容。 |
| `MyBot.exe` | 点击 **실행 파일 지정**（指定可执行文件），选择 EXE，核对工作目录和参数。 |

如果列表中没有所需的命令，请使用 **실행 파일과 인수 직접 지정**（手动指定可执行文件和参数）。如果没有找到任何候选命令，应用会直接打开手动输入界面。例如，要运行 `python -u src\bot.py`，请选择 `python.exe`，然后在两个单独的输入框中分别填写 `-u` 和 `src\bot.py`。机器人使用相对路径读取文件时，会以工作目录为起点。

## 管理多个机器人

| 操作 | 方法 |
| --- | --- |
| 查找机器人 | 按 `Ctrl+K` 搜索名称或文件夹路径。用 `Alt+←` 和 `Alt+→` 在浏览记录中前进或后退。 |
| 修改启动配置 | 打开 **실행 설정**（启动设置），点击 **저장**（保存）。正在运行的机器人会在下次启动时采用新配置。 |
| 单独重启 | 选中机器人，点击 **중지**（停止），等进程退出后再点击 **실행**（启动）。其他机器人会继续运行。 |
| 只复制错误输出 | 在 **로그**（日志）中选择 **stderr**，点击复制图标。只会复制符合当前筛选条件的内容。 |
| 阅读之前的输出 | 关闭 **자동 스크롤**（自动滚动）即可保持阅读位置。重新开启后会跟随最新输出。 |
| 从列表中移除 | 停止机器人后选择 **등록 해제**（移除）。原项目文件会保留。 |

点击 **중지**（停止）后，BotCradle 会先关闭标准输入。如果 3 秒后进程仍在运行，应用会询问是否强制结束该进程及其子进程。如果机器人正在保存数据，请等待保存完成。

按 `Ctrl+N` 添加机器人，按 `Ctrl+B` 展开或收起侧边栏，按 `F10` 打开菜单，按 `F1` 查看快捷键。

## 日志和本地数据

- **日志**仅保存在内存中。达到容量上限后，最早的输出会被移除。关闭应用后日志会清空。如需长期保留，请让机器人自行将日志写入文件。
- **注册信息**保存在 `%LOCALAPPDATA%\Discord Bot Manager\library-v1.json`，其中包含路径和启动参数。请勿把令牌写入参数，也不要将此文件上传到公开的 Issue。
- 在 **환경변수 파일**（环境变量文件）中选择 `.env` 等文件后，BotCradle 会遮盖日志中与文件内容匹配的值。它不会把这些变量注入机器人进程。请保留项目原有的环境变量加载方式。

请只运行可信的项目。分享日志或截图前，先检查其中是否仍有令牌或个人文件夹路径。

## 帮助与开发

[故障排查（韩语）](docs/guide.md) · [报告问题或提出功能建议](https://github.com/SF0629/botcradle/issues/new/choose) · [构建与测试指南（韩语）](CONTRIBUTING.md)

<details>
<summary>启动失败或日志为空时如何处理</summary>

- **找不到依赖包**时，请检查所选的可执行文件和工作目录是否与平时使用的 Python 环境或 Node.js 项目一致。
- **npm 脚本有变动**时，在 **실행 설정**（启动设置）中检查脚本内容，依次点击 **변경된 스크립트 확인**（确认脚本变更）和 **저장**（保存）。如果需要指定 npm 路径，请选择 `npm-cli.js`。
- **没有输出**时，请把筛选条件切换为 **전체**（全部）。如果 Python 输出有延迟，请确认脚本名前有 `-u`。

</details>

<details>
<summary>在 Windows 上从源码构建</summary>

准备好 Node.js 24 和 npm、面向 MSVC 的 Rust 1.100 或更高版本、PowerShell 7.2 或更高版本、C++ 构建工具、Windows SDK 和 WebView2。在仓库根目录下运行以下命令。

```powershell
pwsh -File .\scripts\build.ps1
```

构建完成后会显示可执行文件的路径和 SHA-256 值。

</details>

[MIT 许可证](LICENSE) · [第三方组件声明](licenses) · [Windows 依赖项及 MPL 组件源码信息](licenses/Rust-notices.txt)

BotCradle 是独立项目，与 Discord 没有隶属或合作关系。
