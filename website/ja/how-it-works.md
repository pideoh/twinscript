---
title: 仕組み
description: Twinscript が文字起こし、翻訳、要約、質問、話者の識別に使う Gemini のモデルと、アプリの作り。
---

# 仕組み

| 役割 | 使用モデル |
| --- | --- |
| 文字起こし（途中経過つきストリーミング） | Gemini Live API `gemini-3.5-transcribe-live` |
| 翻訳（ストリーミング） | `gemini-3.5-flash-lite`（設定で変更可） |
| 要約と会議についての質問、作り直した文字起こしや読み込んだ音声ファイルの文字起こしに足りない句読点の補完 | 翻訳モデル |
| 話者の識別と文字起こしの作り直し（セッションのあと、録音から） | `gemini-3.5-transcribe` |

アプリは Web の技術で作り、Electron でパッケージしています。実行時に使うライブラリは [Mediabunny](https://github.com/Vanilagy/mediabunny)（MPL-2.0）ひとつで、
音声ファイルを少しずつ読むのに使います。音声のデコードはブラウザ自身のデコーダが行います。

ソースコード、ビルドの方法、開発への参加のしかたは [GitHub](https://github.com/pideoh/twinscript) にあります。
