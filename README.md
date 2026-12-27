<p align="center"><strong>한국어</strong> · <a href="README.en.md">English</a> · <a href="README.ja.md">日本語</a> · <a href="README.zh-CN.md">简体中文</a></p>
<p align="center"><img src="ui/logo.svg" width="76" height="76" alt=""></p>
<h1 align="center">BotCradle</h1>
<p align="center">Windows에서 여러 Discord 봇을 실행하고, 봇별 설정과 실시간 로그를 한 창에서 관리하세요.</p>
<p align="center">
  <a href="https://github.com/SF0629/botcradle/releases/download/v0.1.0/BotCradle-0.1.0-windows-x64.zip"><strong>Windows x64 다운로드</strong></a> ·
  <a href="https://github.com/SF0629/botcradle/releases/tag/v0.1.0">v0.1.0 시험판 안내</a> ·
  <a href="https://github.com/SF0629/botcradle/releases/download/v0.1.0/SHA256SUMS.txt">SHA-256</a>
</p>

![봇 다섯 개 중 Nimbus와 Echo가 실행 중인 예시. Echo의 실행 시간, PID, 명령과 실시간 로그가 오른쪽에 표시됩니다.](docs/images/overview.png)

Python 봇은 가상환경에서, Node.js 봇은 npm 스크립트로 실행하시나요? 프로젝트마다 작업 폴더와 명령을 한 번만 등록하세요. 다음부터는 터미널을 여러 개 열 필요 없이 목록에서 봇을 골라 **실행**하거나 **중지**할 수 있습니다.

**실행 중**은 내 PC에서 프로세스가 동작한다는 뜻입니다. Discord 접속 여부는 봇의 로그인 로그와 실제 명령 응답으로 확인하세요. PC를 끄면 봇도 멈춥니다.

## 처음 실행하기

Windows 11 x64와 Microsoft Edge WebView2 Runtime이 필요합니다. v0.1.0은 **미서명 시험판**이며 앱 화면은 한국어로 제공됩니다. 봇에 필요한 Python, Node.js, 패키지 등은 미리 설치해 주세요.

1. 위의 **Windows x64 다운로드**에서 ZIP을 받고, 원하는 폴더에 **모든 파일**을 풉니다.
2. `BotCradle.exe`를 엽니다. 첫 화면에서 **프로젝트 폴더 선택**을 누릅니다. 이미 등록한 봇이 있다면 왼쪽 **봇 등록**에서 시작하세요.
3. 봇 폴더를 열고 평소 쓰는 실행 방식을 고릅니다. 단독 EXE는 폴더 대신 **실행 파일 지정**으로 선택하세요.
4. **작업 폴더**와 **실행 명령**을 확인해 **등록하기**를 누릅니다. 등록이 끝나면 **실행**을 눌러 시작합니다. 앱을 다시 열면 등록 목록이 복원되며 봇은 직접 실행합니다.

<details>
<summary>다운로드한 ZIP의 SHA-256 확인하기</summary>

ZIP이 있는 폴더에서 PowerShell을 열고 아래 명령을 실행하세요. `Hash` 열의 값이 [SHA256SUMS.txt](https://github.com/SF0629/botcradle/releases/download/v0.1.0/SHA256SUMS.txt)에 적힌 값과 일치하는지 확인합니다. 값이 다르면 파일을 실행하지 마세요.

```powershell
Get-FileHash -Algorithm SHA256 -LiteralPath '.\BotCradle-0.1.0-windows-x64.zip'
```

</details>

## 봇이 없다면 Echo로 시작하세요

배포 ZIP에 든 [Echo 예제](examples/Echo/bot.py)는 Python 3만 있으면 됩니다. Discord 계정, 토큰, 네트워크 연결 없이 로그 필터와 중지를 시험할 수 있습니다.

1. 압축을 푼 폴더에서 `examples\Echo`를 선택합니다. 아래처럼 `python -u bot.py`가 표시되는지 확인합니다.
2. **등록하기 → Echo 실행**을 누릅니다. `READY`와 `Waiting for Stop...`이 보이면 정상입니다.
3. **stderr**를 눌러 빨간색 `Sample stderr message. This is expected.` 한 줄만 남는지 확인합니다. 필터를 시험하기 위해 예제가 일부러 출력한 메시지입니다.
4. **전체**로 돌아와 **중지**를 누릅니다. `Echo stopped.`가 출력되면 정상 종료된 것입니다.

<details>
<summary>Echo 등록 화면 보기</summary>

![왼쪽에 선택된 Python 실행 방식, 오른쪽에 Echo의 작업 폴더와 실행 명령, 아래에 등록하기 버튼이 보입니다.](docs/images/add-project.png)

</details>

## 내 프로젝트에 맞는 실행 방식

| 평소 쓰는 명령 | 등록할 때 확인할 내용 |
| --- | --- |
| `python -u bot.py` | 패키지를 설치한 환경의 `python.exe`를 선택합니다. 가상환경이라면 `.venv\Scripts\python.exe` 같은 경로를 확인하세요. |
| `node index.js` | `node.exe`와 시작 파일을 확인합니다. `.js`, `.mjs`, `.cjs`를 지원합니다. |
| `npm run start` | `package.json`의 `start` 스크립트를 고릅니다. `prestart`와 `poststart`가 있으면 함께 확인하세요. |
| `MyBot.exe` | **실행 파일 지정**에서 EXE를 고르고 작업 폴더와 인수를 확인합니다. |

원하는 항목이 없다면 **실행 파일과 인수 직접 지정**을 선택하세요. 실행 후보가 하나도 없으면 직접 입력 화면이 바로 열립니다. 예를 들어 `python -u src\bot.py`는 `python.exe`를 고른 뒤 `-u`와 `src\bot.py`를 각각 한 칸에 입력합니다. 작업 폴더는 봇이 상대 경로로 설정 파일을 찾는 기준입니다.

## 여러 봇 관리하기

| 하고 싶은 일 | 방법 |
| --- | --- |
| 봇 찾기 | `Ctrl+K`로 이름이나 폴더 경로를 검색합니다. `Alt+←`와 `Alt+→`로 전에 보던 봇을 오갈 수 있습니다. |
| 설정 바꾸기 | **실행 설정 → 저장**을 누릅니다. 실행 중인 봇은 그대로 두고 다음 실행부터 새 설정을 적용합니다. |
| 한 봇만 다시 시작하기 | 해당 봇에서 **중지**를 누르고 종료를 확인한 뒤 **실행**합니다. 다른 봇은 계속 실행됩니다. |
| 오류만 복사하기 | **로그 → stderr**를 고르고 복사 아이콘을 누릅니다. 현재 필터에 해당하는 로그만 복사됩니다. |
| 이전 출력 읽기 | **자동 스크롤**을 끄면 읽던 위치를 유지합니다. 다시 켜면 최신 출력으로 이동합니다. |
| 목록에서 빼기 | 봇을 중지하고 **등록 해제**를 선택합니다. 원본 프로젝트 파일은 유지됩니다. |

**중지**를 누르면 BotCradle이 먼저 표준 입력을 닫습니다. 3초 뒤에도 봇이 동작 중이면 하위 프로세스까지 강제 종료할지 묻습니다. 봇이 작업을 저장하고 있다면 종료하기 전에 완료 여부를 확인하세요.

`Ctrl+N`으로 봇 등록, `Ctrl+B`로 목록 접기와 펼치기, `F10`으로 메뉴 열기, `F1`으로 단축키 확인이 가능합니다.

## 로그와 설정은 어디에 남나요?

- **로그**는 메모리에만 보관합니다. 보관 한도를 넘기면 오래된 출력부터 사라지고 앱을 닫으면 로그가 지워집니다. 장기 기록은 봇에서 파일로 남기세요.
- **등록 정보**는 `%LOCALAPPDATA%\Discord Bot Manager\library-v1.json`에 저장됩니다. 경로와 실행 인수가 포함되므로 토큰을 인수에 넣거나 이 파일을 공개 이슈에 올리지 마세요.
- **환경변수 파일**로 `.env`를 선택하면 로그에서 일치하는 값을 가립니다. BotCradle은 이 값을 봇에 전달하지 않습니다. 기존 프로젝트의 환경변수 로딩 방식을 유지하세요.

신뢰하는 프로젝트만 실행하세요. 로그나 화면을 공유하기 전에는 토큰과 개인 경로가 남아 있는지 확인해 주세요.

## 문제 해결과 기여

[등록 예시와 문제 해결](docs/guide.md) · [오류 신고 및 기능 제안](https://github.com/SF0629/botcradle/issues/new/choose) · [소스 빌드와 테스트](CONTRIBUTING.md)

<details>
<summary>시작에 실패하거나 로그가 비어 있을 때</summary>

- **패키지를 찾을 수 없을 때**는 터미널에서 쓰던 Python 가상환경이나 Node.js 프로젝트와 실행 설정이 일치하는지 확인하세요.
- **npm 스크립트가 바뀌었을 때**는 실행 설정에서 내용을 검토한 뒤 **변경된 스크립트 확인 → 저장**을 누릅니다. npm 실행 경로에는 `npm-cli.js`를 지정하세요.
- **출력이 안 보일 때**는 로그 필터를 **전체**로 바꾸세요. Python 출력만 늦게 보인다면 시작 파일 앞에 `-u`가 있는지 확인하세요.

</details>

<details>
<summary>소스에서 직접 빌드하기</summary>

Windows에서 Node.js 24와 npm, MSVC용 Rust 1.100 이상, PowerShell 7.2 이상, C++ 빌드 도구, Windows SDK, WebView2를 준비합니다. 저장소 최상위 폴더에서 아래 명령을 실행하세요.

```powershell
pwsh -File .\scripts\build.ps1
```

빌드가 끝나면 실행 파일 경로와 SHA-256이 표시됩니다.

</details>

[MIT 라이선스](LICENSE) · [외부 구성 요소 고지](licenses) · [Windows 의존성 및 MPL 소스 안내](licenses/Rust-notices.txt)

BotCradle은 Discord와 제휴하지 않은 독립 프로젝트입니다.
