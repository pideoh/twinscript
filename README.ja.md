# Twinscript

[English](README.md) | 日本語

会議をリアルタイムで文字起こしし、2つ（または3つ）の言語のあいだで翻訳する、macOS / Windows 用のデスクトップアプリです。
言語を選んで「翻訳開始」を押すと、どの言語が話されているかを自動で判定して書き起こし、その横に訳文を表示します。
画面の表示言語は英語・日本語・中国語（簡体）に対応しています。

**Web サイトとドキュメント: https://pideoh.github.io/twinscript/ja/**

![日本語と英語の会議が、話すそばから文字になり、訳が並んでいく様子。止めたあと、「要約」タブに会議の要約が書かれ、「質問」タブで会議についての質問に答えが返る](docs/demo.png)

- 双方向: 選んだどの言語で話しても構いません。切り替えは不要です。一度出した訳は書き換えず、続きを足していきます。
- 1つの言語だけでも使えます。翻訳せずに、文字起こし、要約、質問を利用できます。
- スライドや会議アプリの上（全画面表示を含む）に出し続けられる字幕ウィンドウがあります。
- 会議のあとで: 要約、会議についての質問への回答、誰が話したかの聞き分け、録音の再生。
- サーバーはありません。アプリが Google の Gemini API と直接やりとりします。API キーはあなた自身のもので、PC に暗号化して保存します。
  セッション、録音、設定は PC の中だけに保存します。
- 料金は使った分を Google に払います。有料枠では文字起こしが1時間で約 $0.54 です。無料枠もあります。

## インストール

1. [Releases](https://github.com/pideoh/twinscript/releases/latest) から、お使いの PC に合った zip をダウンロードします。
2. アプリを開きます。初回は OS の警告が出ます。macOS と Windows での対処は[インストール](https://pideoh.github.io/twinscript/ja/install)にあります。
3. Gemini の API キーを発行し（[手順](https://pideoh.github.io/twinscript/ja/api-key)）、右上の設定（歯車のボタン）で入力して保存します。

## ドキュメント

| | |
| --- | --- |
| [インストール](https://pideoh.github.io/twinscript/ja/install) | どの zip をダウンロードするか、初めて開くときの手順、更新 |
| [API キーを取得する](https://pideoh.github.io/twinscript/ja/api-key) | Gemini の API キーの発行、無料と有料のキー、うまくいかないとき |
| [会議中に使う](https://pideoh.github.io/twinscript/ja/during-a-meeting) | 言語、音声入力、他のアプリの上に重ねる字幕、読み上げ、ショートカット、用語と置き換え |
| [会議のあとで](https://pideoh.github.io/twinscript/ja/after-a-meeting) | 録音の再生、要約、質問、話者つきの文字起こしの作り直し、音声ファイルの読み込み |
| [訳し方](https://pideoh.github.io/twinscript/ja/how-it-translates) | 同時通訳者にならった4つのやり方と、その測り方 |
| [プライバシー](https://pideoh.github.io/twinscript/ja/privacy) | 何を、どこに、いつ送るか。API キーの保存のしかた |
| [料金と利用量](https://pideoh.github.io/twinscript/ja/pricing) | 機能ごとの料金と、アプリで見られる利用量と料金の推定 |
| [制限](https://pideoh.github.io/twinscript/ja/limits) | できないこと、一部しかできないこと |
| [仕組み](https://pideoh.github.io/twinscript/ja/how-it-works) | 使っているモデルと、アプリの作り |

サイトは、このリポジトリの [`website/`](website/) から作っています。

## 開発

```sh
npm install
npm run app        # デスクトップアプリを起動
npm run dist:mac   # dist/ に macOS 用 zip（Apple シリコン / Intel）
npm run dist:win   # dist/ に Windows 用 zip（x64 と arm64）
npm start          # ブラウザで画面を開く（http://localhost:5173）
npm test           # 単体テスト。依存なしで動きます
npm run test:e2e   # ブラウザでの通しテスト。インストール済みの Chrome と偽マイクを使います
npm run test:e2e:desktop   # 同じテストをデスクトップアプリに対して実行。実際にウィンドウが開きます
npm run test:app   # デスクトップアプリの起動確認。実際にウィンドウが開きます
```

どのテストも Gemini の API は模擬しているので、API キーは不要です。`http://localhost:5173/?mock=1` も API キーなしで動く
デモモードです。デモの画面はアプリと同じで、話者、録音からの作り直し、音声ファイルの読み込みのボタンもあります。押すと、
実際のサービスが必要でデモでは行わないことを表示します。ブラウザは開発とテストのためのものです。
ブラウザでは、PC音声はタブや画面を音声付きで共有して取り込み、API キーはメモリ上にだけ置かれてページを閉じると消え、
字幕ウィンドウはピクチャー イン ピクチャーのウィンドウ（Chrome と Edge、常に不透明）になります。

## 質問・要望・予定

- 質問と要望: [Discussions](https://github.com/pideoh/twinscript/discussions)
- 不具合: [Issues](https://github.com/pideoh/twinscript/issues)
- 予定しているもの、進行中のもの、済んだもの: [プロジェクトボード](https://github.com/users/pideoh/projects/1)

## 開発に参加する

[CONTRIBUTING.md](CONTRIBUTING.md) を見てください。セキュリティ上の問題の報告は [SECURITY.md](SECURITY.md) にあります。

## ライセンス

[MIT](LICENSE)

画面には Primer Primitives のデザイントークンと Octicons のアイコンを使っています（どちらも MIT、© GitHub Inc.）。要約のテンプレート「セミナー・講義ノート」は、[Fabric](https://github.com/danielmiessler/Fabric)（MIT）のパターンを一部もとにしています。詳しくは [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md) を見てください。
