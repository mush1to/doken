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
| 画面遷移 | React Navigation 7（native 7.5.3、native-stack 7.21.1、screens 4.30.1、safe-area-context 5.11.1） | |
| カメラ | react-native-vision-camera 5.2.5 | |
| ファイル | react-native-blob-util 1.2.0 | |
| DB | Nitro SQLite 10.5.0 | |
| 設定 | react-native-mmkv 4.3.2 | 設定がバックアップ対象外であることを構造で担保する |
| 通知 | react-native-notify-kit 10.10.3 | timestamp trigger で正時を予約。正確なアラーム権限は要求せず、権限がない場合は inexact alarm にフォールバックする（配信は OS の制約により遅れ得る） |
| 権限 | react-native-permissions 5.7.1 | カメラ・マイク・通知の状態取得と要求 |
| ファイル選択・共有 | @react-native-documents/picker 12.1.0 | |
| 動画プレビュー | react-native-video 6.20.0 | bare RN の autolinking で導入 |
| ネイティブ橋渡し | Nitro 0.37.2 | VisionCamera 5・Nitro SQLite・MMKV が共通で使う |
| 画面方向 | 自前ネイティブモジュール | 録画画面の横向き固定と解除に使う |

## 動画・書き出し

| 項目 | 採用 | 備考 |
| --- | --- | --- |
| Android のエンコード | Media3 1.11.1 | |
| Android の文字合成 | CanvasOverlay（StaticLayout） | 書き出し時に動画へ結合する |
| 固定フレームレート | 独自の CFR 検証 | 出力の PTS とフレーム数を検証する |
| エンコーダー選択 | 独自 EncoderSelector | ハードウェアを優先し、対応がなければソフトウェアを使う |
| iOS のエンコード | AVAssetReader / AVAssetWriter | エンコーダーは AVAssetWriter 経由で VideoToolbox の既定選択に任せる |
| iOS の文字合成 | Core Animation のテキストレイヤーを動画トラックへ合成する | Android の StaticLayout 相当。合成の詳細は実装時に確認する |
| 書き出し形式 | MP4（H.264＋AAC） | 固定する |

整備されたサードパーティライブラリが存在しない（React Native 向けの FFmpeg ラッパー系は開発終了）ため、動画の書き出しは自前ネイティブモジュールで持つ。

### iOS のフォールバック

最低OSは React Native 0.88.1 の既定値とし、引き上げない。実装開始時に実機で固定値を確認してこの文書に記載する。iOS の書き出しではハードウェアエンコーダーを明示指定せず、AVAssetWriter 経由で VideoToolbox の既定選択に任せる。書き出しのバックグラウンド継続は iOS 26 以上の API を使い、それ未満では前面にある間のみ書き出す。

`AVVideoEncoderSpecificationKey` は macOS 用で iOS では使えない。VT セッション直の Enable/Require は iOS 17.4+ で使えるが、採用する Writer では指定しない。

## バックアップ

`.doken` は `VACUUM INTO` で複製したメタデータDB（`days`・`recordings`）に動画を BLOB（`videos` テーブル）として格納した SQLite ファイル。`meta` テーブルに形式版（整数、現在は1）・スキーマ版（`user_version`）・書き出し時刻を持つ。動画は document 領域の実ファイルから読む。

取り込みは外部ファイルを直接開かず、一時DBへコピーしてから `ATTACH` し、形式版とスキーマ版を検証して1トランザクションでマージする。

## Lint・テスト

| 項目 | 採用 | 備考 |
| --- | --- | --- |
| Linter | Oxlint 1.96.0 | 型チェックは tsc で行い、oxlint は type-aware を使わない |
| Markdown・文章 | markdownlint-cli2、textlint | |
| コンポーネントテスト | Jest 30、React Native Testing Library 14.1.1 | 純関数は Vitest を使ってよい |
| E2E | Maestro 2.13.0 | |
| ネイティブテスト | JUnit（Android）、XCTest（iOS） | |
| CI | GitHub Actions | 既存の `ci.yaml` を拡張する |

フォーマッタは `oxfmt` 0.82.0（MIT）を使う。bare 構成のため直接の devDependency として追加し、`.oxfmtrc.json` と `format` スクリプトを用意して、CI の lint に書式チェックを含める。インストールは実装開始時に行う。

## ライセンス表示

設定画面のライセンス画面は `licenses/thirdPartyLicensesData.json` を表示する。生成は `node scripts/generate-licenses.mjs`。CI とビルドは生成済みの JSON を使い、ネットワークを使わない。

- 対象: release の JS バンドル（Android・iOS）に入る npm パッケージ、`package.json` の dependencies、`:app` の `releaseRuntimeClasspath` の Maven 成果物、React Native が取り込む iOS の外部 Pod
- 全文の出どころ: npm パッケージ同梱の LICENSE・NOTICE、同じリポジトリの別パッケージの LICENSE、Gradle キャッシュの AAR・JAR 内 `META-INF` の LICENSE。手元に無いものは `licenses/upstreamLicenses.json` に書いた上流リポジトリの版固定の LICENSE を生成時に取得する
- Apache-2.0 は `licenses/spdx/Apache-2.0.txt` の 1 本を共有する
- Pod の種別は取得した原文から判定し、podspec の宣言と食い違えば原文を優先する
- 全文を取得できないものはライセンス種別と出典 URL（POM の license URL）で代替し、生成時に一覧を出す
- 著作権者は全文の Copyright 行、なければ `package.json` の `author`・`contributors` か POM の `organization`・`developers`
- 種別が無い、または全文も出典 URL も無い項目があると一覧を出して失敗し、JSON を書かない。`--allow-missing` はそのまま書き出す

## デザイン

| 項目 | 採用 | 備考 |
| --- | --- | --- |
| 基調 | Neobrutalism | |
| 色 | `neo` 11色（canvas / surface / surfaceMuted / ink / inkMuted / sun / coral / mint / sage / lilac / lime） | `inkMuted` は本文に使わない。コントラスト不足の組み合わせがあるため装飾と補助に限定する |
| 影・枠 | React Native の `boxShadow` によるゼロブラー影、2–3px の `#121212` 枠 | 影はカード・モーダル・映像枠・ヘッダーのアイコンボタン・設定の保存ボタンのみ、押下は不透明度 0.6 |
| 当日カードのタイル | 録画あり: `lime`（`#C9E265`）＋ ink 2px 枠。録画あり＋現在時: `lime` ＋ ink 3px 枠。録画なし＋現在時: coral ＋ ink 3px 枠 | 現在時は録画ありの塗りを上書きせず、枠で示す |
| フォント | 同梱フォント | `fontWeight` を使わずフォントファイルで太さを出す |
| アイコン | Lucide（`lucide-react-native` 1.88.0、ISC、`react-native-svg` 経由） | ISC の著作権表示と許諾文を `THIRD_PARTY_NOTICES.md` に掲載する |

版は 2026-12 時点。React Native 0.88.1 での実ビルド・実機は未検証（導入時に確認）。
