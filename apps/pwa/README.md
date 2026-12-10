# Shopping Assistant PWA Ver.0.0

iPhoneのSafariとホーム画面から、Green Beansの商品検索をどの方法で開けるか比較するための検証版です。

## Windowsでの開発

Node.js 22.12以降の22系、または24以降とnpmを使います。`package.json` があるプロジェクトルートから実行します。

```powershell
npm ci
npm run pwa:dev
```

開発サーバーのURLをブラウザで開きます。PowerShellで `npm.ps1` がブロックされる場合は、`npm` を `npm.cmd` に置き換えます。

```powershell
npm run pwa:typecheck
npm run pwa:test
npm run pwa:build
npm run pwa:preview
```

PWAの成果物は `apps/pwa/dist/`、PC拡張機能の成果物はルートの `dist/` に生成されます。Service Workerを確認するときは、ビルド後に `pwa:preview` が表示するlocalhostのURLを開きます。

## GitHub Pagesでの公開

1. このプロジェクトの `package.json`、`apps/`、`src/`、`.github/` などを、公開に使うGitHubリポジトリのルートに置きます。`.github/workflows/pwa-pages.yml` はGitHub側のルート直下に必要です。
2. リポジトリの **Settings → Pages → Build and deployment** で、**Source → GitHub Actions** を選びます。
3. **Actions → Deploy Shopping Assistant PWA → Run workflow** を選び、デプロイ結果に表示されたHTTPS URLを開きます。通常のプロジェクトサイトでは `https://<所有者>.github.io/<リポジトリ名>/` になります。

ワークフローは手動起動で、`apps/pwa/dist/` を公開します。このWindows環境では `shopping-assistant` が上位のGitリポジトリのサブフォルダなので、公開先ではこのプロジェクトをルートとするリポジトリが簡単です。既存の非公開リポジトリでPagesを使えない場合は、公開してよいソースだけを置くPWA公開用リポジトリを別に用意できます。Pagesの利用可否とサイトの公開範囲は、契約・組織設定を確認してください。[GitHub Pages公式手順](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)

## iPhoneでの検証

1. Safariで公開URLを開き、「起動モードの目安」を記録します。
2. Safariの共有メニューから「ホーム画面に追加」を選びます。「Webアプリとして開く」に相当する設定があればオンにし、追加したアイコンから開いて起動モードを確認します。[Appleの公式手順](https://support.apple.com/ja-jp/guide/iphone/iphea86e5236/ios)
3. Safariで開いた場合とホーム画面から起動した場合の両方で、以下の表を試します。Green Beansがログインを求めた場合は、サイト側でログインしてから再試行します。

| 検索方式 | 操作と確認点 |
| --- | --- |
| A. 同一画面 | `牛乳` で検索し、ブラウザの「戻る」などで復帰します。検索語、方式、進捗が戻るか確認します。 |
| B. 新規タブ | `卵` で検索し、PWAへ戻ります。検索ページがどこで開いたかと、PWAを再表示できたかを記録します。 |
| C. 名前付きタブ | `豚バラ肉` で検索して戻り、続けて `木綿豆腐` で検索します。既存のタブが更新されたか、新しいタブが増えたかを確認します。 |

4. 「キーワードをコピー」を押し、Green Beansの検索欄などに貼り付けます。「追加済み・次を検索」で、現在の品目が追加済みに変わり、次の品目が検索されることも確認します。
5. 操作ログをコピーして、iOSのバージョン、起動モード、検索方式、結果画面の表示、戻り方、タブ数、進捗の復元を実際の観察結果として記録します。操作ログには検索語、URL、起動処理の結果が含まれます。

## 制約

- 名前付きタブは固定名で開き、同じPWA画面が保持しているタブへの遷移を試みます。外部サイトを開く前に `opener` を切り離します。ブラウザに再利用を拒否された場合は、新規タブで遷移を試み、その結果を操作ログに残します。
- 操作ログの検索結果欄には、ナビゲーション呼び出しの成否を記録します。商品検索結果の表示、カートへの追加、注文の成否は利用者がサイト上で確認します。
- データはブラウザの `localStorage` に保存します。Safariとホーム画面でデータの共有状況が異なる場合があります。初回の読み込み後にオフラインで使える範囲はPWAの画面、入力、進捗です。ネットスーパーへの検索には通信が必要です。
- GitHub Pagesで公開したHTTPS URLを使い、Safariとホーム画面からの起動、名前付きタブの再利用をiPhone実機で確認してください。[Green Beans 利用規約](https://service.greenbeans.com/media/feature/terms/)
