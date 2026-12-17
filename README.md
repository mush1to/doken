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

依存関係をインストールする:

```bash
npm ci
```

リリースビルドを実行する:

```bash
npm run build:android
npm run build:android -- x86_64
npm run build:ios
```
