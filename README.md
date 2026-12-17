# doken

外部へ送信することなく、端末内で完結するローカル完結型のVlog作成アプリです。  
5秒以内で動画を撮影し（秒数無制限も選択可）、1本の動画へまとめます。  
某アプリと異なり、解像度/フレームレートの選択、前後の日付間の結合など、かゆいところに手が届く機能がたくさん！  

## 注意事項

- Android版をメインに開発します。iOS版は開発・テスト環境がないので、気が向いたら頑張ります。
- アプリは当面APK形式で配布します。ストアに登録するかは未定。
- release ビルドの署名設定: `DOKEN_UPLOAD_STORE_FILE` / `DOKEN_UPLOAD_STORE_PASSWORD` / `DOKEN_UPLOAD_KEY_ALIAS` / `DOKEN_UPLOAD_KEY_PASSWORD`（`~/.gradle/gradle.properties` でも可）
- このプロジェクトでは主に日本語を使用します。ただし、英語を使用しても問題ありません。
- 現状は外部からのコントリビュートは求めていません。もし興味があれば、開発者に連絡を取ってみてください。

## 対応プラットフォーム

- Android
- iOS

## 開発

前提:

- Node.js 24
- JDK 17 または 21
- Android SDK（`build-tools;37.0.0` と `build-tools;36.0.0`）

依存関係をインストールする:

```bash
npm ci
```

チェックを実行する:

```bash
npm run typecheck
npm run lint
npm run format:check
npm test
```

アプリを起動する:

```bash
npm start
npm run android
npm run ios
```

リリースビルドを実行する:

```bash
npm run build:android
npm run build:android -- x86_64
npm run build:ios
```

`build:android` は引数が無ければ `arm64-v8a` 向けに `assembleRelease` を実行する。アーキテクチャは引数で変更でき、カンマ区切りで複数指定できる。署名設定の `DOKEN_UPLOAD_*` が環境変数・`~/.gradle/gradle.properties`・`android/gradle.properties` のいずれにも無い場合は `android/app/debug.keystore` の debug 署名を使う。

`build:ios` は macOS でのみ実行でき、iOS Simulator 向けの Release ビルドを `ios/build` へ出力する。実行前にリポジトリ直下の `Gemfile` と `ios/Podfile` で CocoaPods の依存関係をインストールする（`ios/doken.xcworkspace` が無い場合はエラーで終了する）:

```bash
bundle install
bundle exec pod install --project-directory=ios
```
