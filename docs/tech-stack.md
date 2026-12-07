# 技術スタック

決定済みの技術スタックをまとめる。機能要件と受け入れ条件は `docs/tasks.md` で扱う。

## 前提

- React Native（bare、Expo 不採用）
- TypeScript strict
- New Architecture
- Android 優先。当面は APK 配布とし、iOS も対応対象とする
- ローカル完結

## 基盤

| 項目 | 採用 | 備考 |
| --- | --- | --- |
| React Native | 0.88.1 | New Architecture のみ |
| CLI | @react-native-community/cli 21.1.1 | bare 構成で使う |
| 画面遷移 | React Navigation 7（native 7.5.2、native-stack 7.21.1、screens 4.30.1、safe-area-context 5.11.1） | |
| カメラ | react-native-vision-camera 5.2.5 | |
| ファイル | react-native-blob-util 1.2.0 | |
| DB | Nitro SQLite 10.5.0 | |
| 設定 | react-native-mmkv 4.3.2 | 設定がバックアップ対象外であることを構造で担保する |
| 通知 | react-native-notify-kit 10.10.2 | |
| ファイル選択・共有 | @react-native-documents/picker 12.1.0、react-native-share 12.3.1 | |
| 動画プレビュー | react-native-video 6.20.0 | |
| ネイティブ橋渡し | Nitro 0.37.2 | VisionCamera 5・Nitro SQLite・MMKV が共通で使う |
| 画面方向 | 自前ネイティブモジュール | 録画画面の横向き固定と解除に使う |

## 動画・書き出し

| 項目 | 採用 | 備考 |
| --- | --- | --- |
| Android のエンコード | Media3 1.11.1 | |
| Android の文字合成 | CanvasOverlay（StaticLayout） | 書き出し時に動画へ結合する |
| 固定フレームレート | 独自の CFR 検証 | 出力の PTS とフレーム数を検証する |
| エンコーダー選択 | 独自 EncoderSelector | ハードウェアを優先し、対応がなければソフトウェアを使う |
| iOS のエンコード | AVAssetReader / AVAssetWriter ＋ VTCompressionSession | |
| iOS の文字合成 | Core Animation のテキストレイヤーを動画トラックへ合成する | Android の StaticLayout 相当。合成の詳細は実装時に確認する |
| 書き出し形式 | MP4（H.264＋AAC） | 固定する |

整備されたサードパーティライブラリが存在しない（React Native 向けの FFmpeg ラッパー系は開発終了）ため、動画の書き出しは自前ネイティブモジュールで持つ。

### iOS のフォールバック

最低OSは React Native 0.88.1 の既定値とし、引き上げない。実装開始時に実機で固定値を確認してこの文書に記載する。ハードウェアエンコーダーの要求・判定キーは iOS 17.4 以上で使い、それ未満ではデフォルトのエンコーダーを使う。書き出しのバックグラウンド継続は iOS 26 以上の API を使い、それ未満では前面にある間だけ書き出す。

## バックアップ

`.doken` は SQLite のシリアライズバイト列に動画を BLOB として格納する。

## Lint・テスト

| 項目 | 採用 | 備考 |
| --- | --- | --- |
| Linter | Oxlint 1.96.0 | type-aware を有効にし、型チェックは tsc で行う |
| Markdown・文章 | markdownlint-cli2、textlint | |
| コンポーネントテスト | Jest 30、React Native Testing Library 14.1.1 | 純関数は Vitest を使ってよい |
| E2E | Maestro 2.13.0 | |
| ネイティブテスト | JUnit（Android）、XCTest（iOS） | |
| CI | GitHub Actions | 既存の `ci.yaml` を拡張する |

フォーマッタは `oxfmt` 0.82.0（MIT）を使う。bare 構成のため直接の devDependency として追加し、`.oxfmtrc.json` と `format` スクリプトを用意して、CI の lint に書式チェックを含める。インストールは実装開始時に行う。

## デザイン

| 項目 | 採用 | 備考 |
| --- | --- | --- |
| 基調 | Neobrutalism | |
| 色 | `neo` 9色（canvas / surface / surfaceMuted / ink / inkMuted / sun / coral / mint / lilac） | `inkMuted` は本文に使わない。コントラスト不足の組み合わせがあるため装飾と補助に限定する |
| 影・枠 | React Native の `boxShadow` によるゼロブラー影、2–3px の `#121212` 枠 | 押下で影へ沈む |
| フォント | 同梱フォント | `fontWeight` を使わずフォントファイルで太さを出す |
| アイコン | Phosphor Icons（`@phosphor-icons/core` 2.1.1、MIT） | `react-native-svg` 経由の薄い自前ラッパーで使う |

Phosphor の MIT 本文と著作権表示は `icons/LICENSE-phosphor.txt`、出所とアイコン名は `icons/ATTRIBUTION.md` に置き、Android の assets と iOS の Resources へ同梱する。

版は 2026-12 時点。React Native 0.88.1 での実ビルド・実機は未検証（導入時に確認）。
