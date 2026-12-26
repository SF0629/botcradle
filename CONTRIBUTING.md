# 개발 환경과 테스트

앱을 **사용**하려면 [README](README.md)에서 Windows용 배포 파일을 확인하세요. 아래 절차는 코드를 수정하거나 직접 빌드할 때 필요합니다.

## Windows에서 빌드하기

Windows 11 x64, MSVC용 Rust 1.100 이상, Node.js 24와 npm, PowerShell 7.2 이상을 준비합니다. C++ 빌드 도구, Windows SDK, WebView2 설정은 [Tauri Windows 환경 안내](https://v2.tauri.app/start/prerequisites/)를 참고하세요.

저장소 최상위 폴더에서 실행합니다.

```powershell
pwsh -File .\scripts\build.ps1
```

스크립트가 잠금 파일에 맞춰 패키지를 설치한 다음 TypeScript 검사, Vite 빌드, Rust 릴리스 빌드를 실행합니다. 마지막 줄에 실행 파일 경로와 SHA-256이 표시됩니다. 인터넷 연결 없이 빌드하려면 모든 의존성이 로컬에 준비된 상태에서 -Offline 옵션을 사용합니다.

## 변경 사항 검증하기

먼저 위 빌드를 완료하세요. 프런트엔드의 탐색과 로그 복사 시험은 다음 두 명령으로 실행할 수 있습니다.

```powershell
node .\tests\navigation.cjs
node .\tests\log-view.cjs
```

Windows에서 프로세스의 시작과 종료, 등록 목록 복원, 오류 처리를 확인하려면 Python 3.13과 Node.js, npm, rustc가 PATH에서 실행되는지 확인한 뒤 **일반 사용자**로 다음 명령을 실행하세요.

```powershell
pwsh -File .\scripts\test.ps1
```

실제 봇이나 Discord 계정을 사용하지 않습니다. 시험용 파일은 local 아래의 새 폴더에 생성되며 시험용 프로세스를 실제로 실행하고 종료합니다.

### 브라우저에서 UI 회귀 시험하기

아래 절차는 브라우저 시험 도구를 제품 의존성과 분리합니다. 시험에서는 Windows 명령과 클립보드를 대역으로 처리합니다. 실제 WebView2 창 동작은 Windows에서도 확인해 주세요.

```powershell
npm install --prefix local/probe --no-save --ignore-scripts --no-audit --no-fund playwright@1.62.1
$env:NODE_PATH = (Resolve-Path .\local\probe\node_modules).Path
& .\local\probe\node_modules\.bin\playwright.cmd install chromium
node .\tests\scan.cjs dist local/checks/scan
node .\tests\transitions.cjs dist local/checks/transitions
node .\tests\interactions.cjs dist local/checks/registration after
node .\tests\stationary.cjs dist local/checks/keyboard
node .\tests\ui-probe.cjs dist local/checks/ui
```

이미 설치한 Chromium을 쓰려면 브라우저 설치 단계 대신 LOCAL_CHROME 환경변수에 해당 실행 파일 경로를 지정하세요. scan과 transitions의 마지막 요약에 실패나 오류가 없는지 확인하세요. ui-probe는 관찰값을 기록합니다. 스크롤 위치나 버튼 동작을 바꿨다면 출력된 JSON과 화면을 함께 확인하세요.

## 변경 제안

- 큰 기능은 먼저 이슈에서 실제로 불편한 작업과 예상 동작을 설명해 주세요.
- PR에는 변경 이유, 확인한 실행 방식, 사용한 Windows 배율을 적어 주세요. UI가 달라지면 예제 데이터로 촬영한 화면이 도움이 됩니다.
- 실제 봇의 설정, 환경변수 파일, 토큰, 개인 경로와 로그는 올리지 마세요. 재현할 수 있는 최소 예제가 좋습니다.
