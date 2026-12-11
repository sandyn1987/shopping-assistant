# Shopping Assistant PWA Ver.0.3

iPhoneのSafariやホーム画面から買い物リストを編集し、Green Beansの商品を1品ずつ検索できます。リスト、進捗、検索キーワードの記憶はIndexedDBに保存します。

## Windowsでの開発

Node.js 22.12以降の22系、または24以降とnpmを使います。プロジェクトルートで実行します。

```powershell
npm ci
npm run pwa:dev
npm run pwa:typecheck
npm run pwa:test
npm run pwa:build
npm run pwa:preview
```

`pwa:dev` は開発用です。Service Workerとオフライン動作は、ビルド後に `pwa:preview` が表示するURLで確認できます。ビルド成果物は `apps/pwa/dist/` に生成されます。PowerShellで `npm.ps1` がブロックされる場合は `npm.cmd` を使います。

## GitHub Pagesでの公開

1. 公開用リポジトリのルートに `package.json`、`package-lock.json`、`tsconfig.json`、`.github/workflows/pwa-pages.yml`、`apps/pwa/`、`src/core/`、`src/adapters/` を元の相対パスで配置します。
2. **Settings → Pages → Build and deployment** で **Source → GitHub Actions** を選びます。
3. 変更をプッシュしたら、**Actions → Deploy Shopping Assistant PWA → Run workflow** で公開ブランチを選んで実行します。Actionsが `apps/pwa/dist/` を生成して公開します。

Pagesを利用できない非公開リポジトリから分ける場合は、公開できるソースをPWA用のリポジトリに配置できます。[GitHub Pages公式手順](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)

## iPhoneでの操作・検証

Safariで公開URLを開きます。ホーム画面版は、共有メニューの「ホーム画面に追加」から追加したアイコンで開きます。更新前の画面が表示されている場合は、PWAを開いている画面を閉じてから開き直し、見出しのバージョンを確認します。[Appleの公式手順](https://support.apple.com/ja-jp/guide/iphone/iphea86e5236/ios)

### キーワード記憶

1. `牛乳 1L：2本` を読み込み、検索キーワードを `低脂肪乳 1L` に編集し、入力欄からフォーカスを外して確定します。
2. アプリを開き直し、`牛乳 1L：3本` と `牛乳 500mL：2本` でリストを読み込みます。前者には `低脂肪乳 1L`、後者には `牛乳 500mL` が入ることを確認します。数量欄を除いた品目名をPC版と同じルールで正規化し、完全一致した記憶を使います。
3. 「検索キーワードの記憶」から「キーワードの記憶をすべて消去」を実行します。現在のリストと進捗は維持されます。次に読み込んだ品目の初期キーワードには、消去した記憶が使われません。

Ver.0.2以前の買い物リストと進捗は引き継がれます。検索キーワードの記憶はVer.0.3で確定した編集から蓄積し、新しい買い物を開始しても残ります。

### オフライン

1. オンラインでアプリを開き、「オフラインでもリストと進捗を使えます。」と表示されるまで待ちます。
2. 通信を切り、アプリを開き直します。品目やキーワードを編集し、「追加済み」や「保留」を記録できることを確認します。
3. さらに開き直して編集内容と進捗を確認します。通信を戻して「Green Beansで検索」を押し、同一画面で検索結果を開けることを確認します。

Service Workerが保存するのはアプリの静的ファイルです。Green Beansの検索には通信が必要です。検索前に進捗の保存を待ち、保存に失敗した場合はアプリに留まります。

### Green Beansから戻る

「買い物を始める」で検索結果を開き、アプリに戻ります。追加済みや保留を記録すると次の品目に進みます。「検索結果が開けないとき」からキーワードをコピーし、Green Beansのトップで手動検索することもできます。

**既知の問題**として、iPhoneではGreen Beansから戻ったときに、買い物画面の検索キーワード欄が空になる場合があります。

### Ver.0.0の検索方式検証

画面下部のリンクから、技術検証用の `probe.html` を開けます。同一画面・新規タブ・名前付きタブの3方式を切り替え、検索操作と復帰をログに記録できます。iPhone実機ではSafariとホーム画面版の両方でGreen Beansの検索結果表示、キーワードの貼り付け、復帰後の進捗保持を確認しました。名前付きタブではSafariでタブが増え、ホーム画面版では再利用の有無を確認できませんでした。
