<p align="center"><img src="ui/logo.svg" width="64" height="64" alt=""></p>
<h1 align="center">BotCradle</h1>
<p align="center">Run several Discord bots on Windows and keep each bot's launch settings and logs in one place.</p>
<p align="center"><a href="https://github.com/SF0629/botcradle/releases"><strong>Windows releases</strong></a> · <a href="README.md">한국어</a> · <a href="CONTRIBUTING.md">Build from source (Korean)</a></p>

![The Korean desktop UI with five local projects, Echo selected, and its live output](docs/images/overview.jpg)

Save a separate launch command and working folder for each bot. Start a Python project in its virtual environment, run a Node.js file or npm script, or launch a standalone Windows executable. Filter stdout and stderr, copy the visible lines, and stop one bot while the others keep running.

## Quick start

The interface is currently in Korean. Use Windows 11 x64 with the Microsoft Edge WebView2 Runtime. Install the runtime and packages for your own bots first.

1. Extract the Windows ZIP from [Releases](https://github.com/SF0629/botcradle/releases) and open **BotCradle.exe**. For a source build, use PowerShell 7.2 or later to run scripts/build.ps1 with Node.js 24, npm, Rust 1.100 or later for MSVC and the [Windows build prerequisites](https://v2.tauri.app/start/prerequisites/).
2. Click **봇 등록** (Add bot), then **프로젝트 폴더 선택** (Project folder) or **실행 파일 지정** (Executable).
3. Check the command and working folder. Click **등록하기** (Register), then **실행** (Start). To run it again, click **중지** (Stop) and wait for it to exit first.

With Python 3 installed, try [examples/Echo](examples/Echo) for an offline demo. It prints a READY message and a sample error, then waits for the manager to close its input. No token is needed.

## What to expect

- This app runs local processes. The running indicator shows process state. Check Discord separately to confirm a bot is connected.
- Saved settings apply on the next launch. Removing a registration leaves the project files intact.
- The optional environment file supplies values for log masking. Each project remains responsible for loading its own environment.
- Stop closes standard input. If the bot is still running after three seconds, the app asks before forcing it to exit.

[Report an issue](https://github.com/SF0629/botcradle/issues/new/choose) · [MIT license](LICENSE) · [Third-party notices](licenses) · [Windows dependencies and MPL source information](licenses/Rust-notices.txt)

BotCradle is an independent project and is not affiliated with Discord.
