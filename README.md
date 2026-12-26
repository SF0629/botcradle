<p align="center"><img src="ui/logo.svg" width="64" height="64" alt=""></p>
<h1 align="center">BotCradle</h1>
<p align="center">Windows에서 여러 Discord 봇을 실행하고, 봇마다 다른 설정과 로그를 한 창에서 관리하세요.</p>
<p align="center"><a href="https://github.com/SF0629/botcradle/releases"><strong>Windows 배포판</strong></a> · <a href="docs/guide.md">사용 가이드</a> · <a href="CONTRIBUTING.md">직접 빌드하기</a> · <a href="README.en.md">English</a></p>

![로컬 항목 다섯 개 중 실행 중인 Echo를 선택한 화면. 왼쪽에 봇 목록, 오른쪽에 실행 시간과 실시간 로그가 보입니다.](docs/images/overview.jpg)

Python 봇은 가상환경으로, Node.js 봇은 npm 스크립트로 실행하시나요? 프로젝트마다 실행 방법을 한 번만 등록하세요. 다음부터는 왼쪽 목록에서 봇을 고르고 **실행**을 누르면 됩니다.

- **봇별 실행 설정** — Python, Node.js, npm 스크립트, Windows 실행 파일을 지원합니다. 실행 중 설정을 편집하면 다음 실행부터 반영됩니다.
- **실시간 로그** — 표준 출력과 오류를 나눠 보고, 현재 필터에 표시된 내용만 복사할 수 있습니다.
- **독립적인 중지** — 선택한 봇과 그 하위 프로세스를 관리합니다. 다른 봇은 계속 실행됩니다.

## 시작하기

Windows 11 x64와 Microsoft Edge WebView2 Runtime이 필요합니다. 사용할 봇의 실행 환경과 패키지는 미리 설치해 주세요.

1. [Releases](https://github.com/SF0629/botcradle/releases)의 **Assets**에서 Windows용 ZIP을 받아 전체 압축을 풀고 **BotCradle.exe**를 엽니다. 실행 파일이 아직 없다면 [소스 빌드 안내](CONTRIBUTING.md)를 참고하세요.
2. **봇 등록 → 프로젝트 폴더 선택**에서 봇 폴더를 엽니다. 단독 EXE는 **실행 파일 지정**을 선택하세요.
3. 작업 폴더와 실행 명령을 확인하고 **등록하기 → 실행**을 누릅니다. 다시 실행하려면 먼저 **중지**를 누르고 종료를 확인합니다.

**봇이 없어도 시험할 수 있습니다.** Python 3가 설치돼 있다면 [examples/Echo](examples/Echo) 폴더를 등록하세요. 토큰이나 네트워크 연결 없이 READY 메시지와 예제 오류 한 줄을 볼 수 있습니다. 중지를 누르면 예제 프로그램이 종료됩니다.

## 알아 두세요

- **실행 중**은 이 PC에서 프로세스가 동작한다는 뜻입니다. Discord 접속 여부는 봇의 로그와 실제 명령 응답으로 확인하세요.
- 앱은 이 컴퓨터에서 봇을 실행합니다. PC를 끈 동안에는 봇을 호스팅하지 않습니다.
- 환경변수 파일 선택은 로그에서 값을 가리는 기능입니다. 봇이 환경변수를 읽는 방법은 기존 프로젝트 설정을 따릅니다.

[등록 예시와 문제 해결](docs/guide.md) · [오류 신고 및 기능 제안](https://github.com/SF0629/botcradle/issues/new/choose) · [기여 방법](CONTRIBUTING.md)

## 라이선스

프로젝트 코드는 [MIT](LICENSE)로 배포합니다. 화면 아이콘과 글꼴 등 외부 구성 요소의 고지는 [licenses](licenses)에서 확인할 수 있습니다. [Windows 고지문](licenses/Rust-notices.txt)에는 Rust 의존성, WebView2 로더, MPL 2.0 구성 요소의 소스 위치가 있습니다.

BotCradle은 Discord와 제휴하지 않은 독립 프로젝트입니다.
