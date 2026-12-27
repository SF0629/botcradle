<p align="center"><a href="README.md">한국어</a> · <a href="README.en.md">English</a> · <strong>日本語</strong> · <a href="README.zh-CN.md">简体中文</a></p>
<p align="center"><img src="ui/logo.svg" width="76" height="76" alt=""></p>
<h1 align="center">BotCradle</h1>
<p align="center">Windows で複数の Discord Bot を起動し、Bot ごとの設定とリアルタイムログをひとつの画面で管理できます。</p>
<p align="center">
  <a href="https://github.com/SF0629/botcradle/releases/download/v0.1.0/BotCradle-0.1.0-windows-x64.zip"><strong>Windows x64 版をダウンロード</strong></a> ·
  <a href="https://github.com/SF0629/botcradle/releases/tag/v0.1.0">v0.1.0 プレビュー版の詳細</a> ·
  <a href="https://github.com/SF0629/botcradle/releases/download/v0.1.0/SHA256SUMS.txt">SHA-256</a>
</p>

![5 件の登録例のうち Nimbus と Echo が実行中。右側には Echo の稼働時間、PID、起動コマンド、ログが表示されています。](docs/images/overview.png)

ある Bot は Python の仮想環境で、別の Bot は npm スクリプトで起動していませんか。作業フォルダーと起動コマンドを Bot ごとに登録しておけば、毎回ターミナルを開かずに、一覧から個別に起動・停止できます。

**실행 중**（実行中）は、この PC 上でプロセスが動作していることを示します。Discord への接続は、Bot のログイン完了メッセージと実際のコマンドへの応答で確認してください。PC の電源を切ると Bot も停止します。

## はじめに

Windows 11 x64 と Microsoft Edge WebView2 Runtime が必要です。v0.1.0 は**コード署名のないプレビュー版**です。**アプリの表示言語は韓国語**のため、以下では画面上の表記に日本語訳を添えています。Bot が使うランタイムやパッケージは事前にインストールしてください。

1. 上のリンクから Windows 版の ZIP をダウンロードし、任意のフォルダーに**すべてのファイルを展開**します。
2. `BotCradle.exe` を開き、初期画面で **프로젝트 폴더 선택**（プロジェクトフォルダーを選択）をクリックします。登録済みの Bot がある場合は、左側の **봇 등록**（Bot を追加）から始めます。
3. Bot のフォルダーを開き、普段の起動方法を選びます。単体の EXE を使う場合は **실행 파일 지정**（実行ファイルを指定）を選びます。
4. **작업 폴더**（作業フォルダー）と **실행 명령**（起動コマンド）を確認し、**등록하기**（登録）をクリックしてから **실행**（起動）を押します。次回アプリを開くと一覧が復元されます。起動する Bot はその都度選びます。

<details>
<summary>ZIP の SHA-256 を PowerShell で確認する</summary>

ダウンロード先のフォルダーで PowerShell を開き、次のコマンドを実行します。`Hash` 列の値を [SHA256SUMS.txt](https://github.com/SF0629/botcradle/releases/download/v0.1.0/SHA256SUMS.txt) と照合してください。値が異なる場合は実行しないでください。

```powershell
Get-FileHash -Algorithm SHA256 -LiteralPath '.\BotCradle-0.1.0-windows-x64.zip'
```

</details>

## Discord アカウントなしで Echo を試す

Windows 版の ZIP には、Python 3 だけで動く[サンプルの Echo](examples/Echo/bot.py) が入っています。トークンやネットワーク接続がなくてもログの絞り込みや停止を試せます。

1. 展開先の `examples\Echo` を選び、起動コマンドに `python -u bot.py` が表示されることを確認します。
2. **등록하기**（登録）をクリックし、**Echo 실행**（Echo を起動）を押します。ログに `READY` と `Waiting for Stop...` が表示されます。
3. **stderr** を選ぶと、赤字で `Sample stderr message. This is expected.` の 1 行だけが残ります。これはフィルターの動作を確認するために Echo が出力するメッセージです。
4. **전체**（すべて）に戻し、**중지**（停止）を押します。`Echo stopped.` が表示されれば正常に終了しています。

<details>
<summary>Echo の登録画面を見る</summary>

![左側に選択した Python の起動方法、右側に作業フォルダーと起動コマンド、右下に登録ボタンがあります。](docs/images/add-project.png)

</details>

## プロジェクトに合う起動方法を選ぶ

| 普段のコマンド | 登録時の確認事項 |
| --- | --- |
| `python -u bot.py` | パッケージをインストールした環境の `python.exe` を選びます。仮想環境の例は `.venv\Scripts\python.exe` です。 |
| `node index.js` | `node.exe` と起動ファイルを確認します。`.js`、`.mjs`、`.cjs` に対応しています。 |
| `npm run start` | `package.json` の `start` を選択します。`prestart` と `poststart` があれば、内容も確認します。 |
| `MyBot.exe` | **실행 파일 지정**（実行ファイルを指定）から EXE を選び、作業フォルダーと引数を確認します。 |

目的のコマンドが見つからない場合は **실행 파일과 인수 직접 지정**（実行ファイルと引数を手動で指定）を使います。候補が 1 件もない場合は、手動入力画面が自動で開きます。たとえば `python -u src\bot.py` なら `python.exe` を選び、`-u` と `src\bot.py` を別々の欄に入力します。Bot が相対パスでファイルを探すときの基準は作業フォルダーです。

## 複数の Bot を管理する

| 操作 | 手順 |
| --- | --- |
| Bot を探す | `Ctrl+K` で名前やフォルダーのパスを検索します。`Alt+←` と `Alt+→` で表示履歴を移動できます。 |
| 設定を変更する | **실행 설정**（起動設定）で **저장**（保存）を押します。実行中の Bot には次回起動時に反映されます。 |
| 1 つだけ再起動する | 対象の Bot で **중지**（停止）を押し、終了後に **실행**（起動）を押します。他の Bot は動き続けます。 |
| エラーだけをコピーする | **로그**（ログ）で **stderr** を選び、コピーアイコンを押します。フィルターに一致する行だけがコピーされます。 |
| 過去の出力を読む | **자동 스크롤**（自動スクロール）をオフにすると表示位置を保てます。オンに戻すと最新の出力を追いかけます。 |
| 一覧から外す | Bot を停止して **등록 해제**（登録解除）を選びます。プロジェクトのファイルはそのまま残ります。 |

**중지**（停止）を押すと、まず標準入力を閉じます。3 秒後も動作している場合は、子プロセスを含めて強制終了するかどうかを確認する画面が出ます。データを保存中なら、完了を待ってください。

`Ctrl+N` で Bot の追加、`Ctrl+B` でサイドバーの表示切り替え、`F10` でメニューの表示、`F1` でショートカットの確認ができます。

## ログと設定の保存先

- **ログ**はメモリ上にのみ保持します。上限を超えると古い行から消え、アプリを閉じるとログは消去されます。長期保存が必要な場合は Bot 側でファイルに記録してください。
- **登録情報**の保存先は `%LOCALAPPDATA%\Discord Bot Manager\library-v1.json` です。パスと引数が含まれます。引数にトークンを指定したり、このファイルを公開の Issue に添付したりしないでください。
- **환경변수 파일**（環境変数ファイル）で `.env` などを選ぶと、一致する値をログ上で伏せます。BotCradle から Bot に環境変数は渡されません。プロジェクトで使っている読み込み方法を継続してください。

信頼できるプロジェクトだけを実行し、ログやスクリーンショットを共有する前にトークンや個人用フォルダーのパスが残っていないか確認してください。

## サポートと開発

[トラブルシューティング（韓国語）](docs/guide.md) · [不具合の報告・機能の提案](https://github.com/SF0629/botcradle/issues/new/choose) · [ビルドとテスト（韓国語）](CONTRIBUTING.md)

<details>
<summary>起動できない場合やログが空の場合</summary>

- **パッケージが見つからない場合**は、普段使う Python 環境や Node.js プロジェクトと、実行ファイルや作業フォルダーが一致しているか確認してください。
- **npm スクリプトを変更した場合**は、**실행 설정**（起動設定）で内容を確認し、**변경된 스크립트 확인**（変更を確認）、**저장**（保存）の順に押します。npm のパスを求められたら `npm-cli.js` を選びます。
- **ログが空の場合**は **전체**（すべて）に切り替えます。Python の出力が遅れる場合は、スクリプト名の前に `-u` があるか確認してください。

</details>

<details>
<summary>Windows でソースからビルドする</summary>

Node.js 24 と npm、MSVC 向け Rust 1.100 以上、PowerShell 7.2 以上、C++ ビルドツール、Windows SDK、WebView2 を用意します。リポジトリのルートで次のコマンドを実行します。

```powershell
pwsh -File .\scripts\build.ps1
```

ビルドが完了すると実行ファイルのパスと SHA-256 が表示されます。

</details>

[MIT ライセンス](LICENSE) · [サードパーティーのライセンス表記](licenses) · [Windows 版の依存関係と MPL 対象のソース](licenses/Rust-notices.txt)

BotCradle は Discord と提携していない独立したプロジェクトです。
