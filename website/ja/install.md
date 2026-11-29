---
title: インストール
description: お使いの PC に合った zip、macOS と Windows で初めて開くときの手順、新しいバージョンのお知らせ。
---

# インストール

[Releases](https://github.com/pideoh/twinscript/releases) から、お使いの PC に合った zip をダウンロードします。

| ファイル | 対象 |
| --- | --- |
| `twinscript-<バージョン>-mac-arm64.zip` | Apple シリコンの Mac |
| `twinscript-<バージョン>-mac-x64.zip` | Intel の Mac |
| `twinscript-<バージョン>-win-x64.zip` | Intel / AMD の Windows |
| `twinscript-<バージョン>-win-arm64.zip` | Arm の Windows（Snapdragon X など） |

各リリースには、ダウンロードしたファイルを照合するための `SHA256SUMS.txt` も付いています。アプリは Apple の公証を受けておらず、
Windows の発行元証明書での署名もしていない（[署名について](https://github.com/pideoh/twinscript/blob/main/docs/code-signing-policy.md)）ため、初回に OS の警告が出ます。

- **macOS**: zip を展開して「Twinscript.app」をアプリケーションフォルダに移して開きます。
  「"Twinscript" Not Opened（開けませんでした）」と表示されます。ゴミ箱には入れず「完了（Done）」を押し、
  システム設定 → プライバシーとセキュリティ を下までスクロールして「このまま開く（Open Anyway）」を押すと、次から普通に開けます。
  ターミナルで `xattr -dr com.apple.quarantine "/Applications/Twinscript.app"` を実行しても同じです。
- **Windows**: zip を右クリック →「すべて展開」し、フォルダ内の「Twinscript.exe」を実行します。
  「Windows によって PC が保護されました」と出たら「詳細情報」→「実行」を押します。

続いて、[Google AI Studio](https://aistudio.google.com/apikey) で Gemini の API キーを発行し（[手順](./api-key)）、
Twinscript の右上の設定（歯車のボタン）で入力して保存します。

## 更新

新しいバージョンが公開されると、アプリは文字起こしの上にお知らせを出します。ボタンでそのリリースのページが開きます。
更新するには、新しい zip をダウンロードしてアプリを置き換えてください。お知らせを閉じると、そのバージョンについては
もう表示されません（次のバージョンはまた知らせます）。設定の「新しいバージョンを確認する」でオフにできます。
設定には使っているバージョンも表示され、「今すぐ確認」を押すと、毎日の確認がオンかどうかにかかわらず、その場で確認します。
