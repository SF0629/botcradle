<p align="center"><a href="README.md">한국어</a> · <strong>English</strong> · <a href="README.ja.md">日本語</a> · <a href="README.zh-CN.md">简体中文</a></p>
<p align="center"><img src="ui/logo.svg" width="76" height="76" alt=""></p>
<h1 align="center">BotCradle</h1>
<p align="center">Run multiple Discord bots on Windows and manage their launch settings and live logs in one window.</p>
<p align="center">
  <a href="https://github.com/SF0629/botcradle/releases/download/v0.1.0/BotCradle-0.1.0-windows-x64.zip"><strong>Download for Windows x64</strong></a> ·
  <a href="https://github.com/SF0629/botcradle/releases/tag/v0.1.0">v0.1.0 preview notes</a> ·
  <a href="https://github.com/SF0629/botcradle/releases/download/v0.1.0/SHA256SUMS.txt">SHA-256</a>
</p>

![Five sample bots in the Korean interface. Nimbus and Echo are running. The right pane shows the uptime, PID, command and live output for Echo.](docs/images/overview.png)

Run one bot in a Python virtual environment and another with an npm script? Save each bot’s working directory and launch command once. Then start or stop individual bots from the list without opening a terminal for each one.

**실행 중** (Running) means the process is running on this PC. Check your bot’s login messages and try a Discord command to confirm it’s connected. Shutting down your PC stops the bots.

## Get started

Use Windows 11 x64 with the Microsoft Edge WebView2 Runtime. v0.1.0 is an **unsigned preview** with a **Korean interface**. The labels below match the buttons in the app. Install the runtimes and packages your bots need before starting them.

1. Download the Windows ZIP above and **extract all files** to a folder of your choice.
2. Open `BotCradle.exe`. Click **프로젝트 폴더 선택** (Choose project folder) on the welcome screen. If you already have a bot in the list, start with **봇 등록** (Add bot) in the sidebar.
3. Select your bot’s folder and choose how you normally start it. For a standalone EXE, use **실행 파일 지정** (Choose executable) instead of selecting a folder.
4. Check **작업 폴더** (Working directory) and **실행 명령** (Command). Click **등록하기** (Register), then **실행** (Start). When you reopen BotCradle, it restores your list and waits for you to start each bot.

<details>
<summary>Verify the ZIP with PowerShell</summary>

Open PowerShell in the download folder and run the command below. Compare the `Hash` column with [SHA256SUMS.txt](https://github.com/SF0629/botcradle/releases/download/v0.1.0/SHA256SUMS.txt). If they differ, do not run the file.

```powershell
Get-FileHash -Algorithm SHA256 -LiteralPath '.\BotCradle-0.1.0-windows-x64.zip'
```

</details>

## Try Echo without a Discord account

The Windows ZIP includes [Echo](examples/Echo/bot.py), an offline demo that only needs Python 3. You can try the log filters and stop a process without a token or a network connection.

1. Choose `examples\Echo` inside the extracted folder. Look for `python -u bot.py` in the command preview.
2. Click **등록하기** (Register), then **Echo 실행** (Start Echo). Look for `READY` and `Waiting for Stop...` in the log.
3. Click **stderr**. You should see a single red line, `Sample stderr message. This is expected.` Echo prints it deliberately so you can test the filter.
4. Switch to **전체** (All) and click **중지** (Stop). `Echo stopped.` confirms that Echo finished normally.

<details>
<summary>See the Echo registration screen</summary>

![The selected Python command on the left, Echo’s folder and command on the right, and the Register button at the bottom right.](docs/images/add-project.png)

</details>

## Choose a launch method

| Usual command | What to check |
| --- | --- |
| `python -u bot.py` | Select the `python.exe` from the environment where you installed the packages, such as `.venv\Scripts\python.exe`. |
| `node index.js` | Check `node.exe` and the entry file. BotCradle recognizes `.js`, `.mjs` and `.cjs`. |
| `npm run start` | Pick the `start` script from `package.json`. Review `prestart` and `poststart` if present. |
| `MyBot.exe` | Use **실행 파일 지정** (Choose executable) and check the working directory and arguments. |

If the command you need is missing, use **실행 파일과 인수 직접 지정** (Set executable and arguments manually). If no commands are found, the manual form opens automatically. For `python -u src\bot.py`, select `python.exe` and enter `-u` and `src\bot.py` in separate fields. The working directory determines where the bot looks for files referenced by relative paths.

## Manage your bots

| Task | How |
| --- | --- |
| Find a bot | Press `Ctrl+K` and search by name or folder path. Use `Alt+←` and `Alt+→` to revisit bots. |
| Change a command | Open **실행 설정** (Launch settings) and click **저장** (Save). A running bot keeps its current settings until its next start. |
| Restart one bot | Click **중지** (Stop), wait for it to exit, then click **실행** (Start). Other bots keep running. |
| Copy errors | In **로그** (Logs), select **stderr** and click the copy icon. Only lines matching the current filter are copied. |
| Read older output | Turn off **자동 스크롤** (Auto-scroll) to hold your place. Turn it back on to follow new output. |
| Remove a bot | Stop it and select **등록 해제** (Remove from list). Your project files stay on disk. |

**중지** (Stop) closes standard input first. If the bot is still running after three seconds, BotCradle asks before forcing the process and its children to exit. If the bot is saving work, let it finish before confirming.

Use `Ctrl+N` to add a bot, `Ctrl+B` to toggle the sidebar, `F10` to open the menu and `F1` to see keyboard shortcuts.

## Logs and local data

- **Logs** stay in memory. The oldest output drops off when the buffer fills. Closing the app clears the log. Configure file logging in your bot if you need a permanent record.
- **Registrations** live in `%LOCALAPPDATA%\Discord Bot Manager\library-v1.json`. This file contains paths and launch arguments. Keep tokens out of arguments and keep this file out of public issues.
- **환경변수 파일** (Environment file) lets you select a file such as `.env` to mask matching values in log output. BotCradle does not inject those variables into the bot. Keep your project’s existing configuration loader.

Only run projects you trust. Before sharing logs or screenshots, check for tokens and personal paths.

## Help and development

[Troubleshooting (Korean)](docs/guide.md) · [Report a bug or request a feature](https://github.com/SF0629/botcradle/issues/new/choose) · [Build and test guide (Korean)](CONTRIBUTING.md)

<details>
<summary>Fix a failed start or an empty log</summary>

- **Missing package?** Check that the interpreter and working directory match the Python environment or Node.js project you normally use.
- **npm script changed?** In **실행 설정** (Launch settings), review the script, click **변경된 스크립트 확인** (Confirm changed script), then **저장** (Save). If prompted for the npm path, choose `npm-cli.js`.
- **No output?** Set the filter to **전체** (All). For delayed Python output, check that `-u` comes before the script name.

</details>

<details>
<summary>Build from source on Windows</summary>

Install Node.js 24 with npm, Rust 1.100 or later for MSVC, PowerShell 7.2 or later, C++ Build Tools, the Windows SDK and WebView2. Run this command at the repository root.

```powershell
pwsh -File .\scripts\build.ps1
```

The build prints the executable path and SHA-256 digest when it finishes.

</details>

[MIT license](LICENSE) · [Third-party notices](licenses) · [Windows dependencies and MPL source information](licenses/Rust-notices.txt)

BotCradle is an independent project with no affiliation to Discord.
