# 🍱 浦安市の給食献立 - こんだてボード (浦安市 小・中学校 給食非公式ポータル)

👉 **[こんだてボード](https://kondate-navi.web.app/)** （本番環境）

## 📌 プロジェクト概要
浦安市の学校給食（小学校 全17校 & 中学校 全10校相当）の献立PDFを毎月自動でダウンロードし、GeminiのAIパワーを使って構造化データ（JSON）に変換。Firebase上のモダンなWebアプリ（Next.js）でスマホからサクサク見れるようにするPWA対応アプリです。

## ⚙️ システム構成と全体像
- **バックエンド（データ生成）**: Pythonスクリプト (`src/`) + Gemini API 
- **フロントエンド（表示画面）**: Next.js (`webapp/`) + Tailwind CSS
- **インフラ**: GitHub Pages (JSON配信用) + Firebase Hosting (Webアプリ公開用)

---

## 🚀 毎月の運用フロー（通知が来たらやること）

GitHub Actions による自動監視システムから、LINE で「新しい献立 PDF が公開されたよ！」という通知が届いたら、以下の手順を実行するだけで毎月のデータ更新・運用が完結します。

### 手順: マスターパイプラインの実行
VSCode等のターミナルを開き、プロジェクトのルートディレクトリで以下の「魔法のコマンド」を1回だけ実行します。

```bash
# 通常（翌月分を自動取得して Git に Push する場合）
python src\run_pipeline.py --push

# イレギュラー（今月分が遅れて公開された場合や、特定の月を指定する場合）
python src\run_pipeline.py --year 2026 --month 4 --push
```

**【このスクリプトが自動でやってくれること】**
1. 最新のPDF（指定月、または翌月分）を市のサイトから自動ダウンロード（小・中学校の両方）
2. AI（Gemini）と画像解析（OpenCV）で「主菜・メニュー・食材・お箸の有無」をJSON抽出
3. `enrich_menu.py` により絵文字を自動付与し、重要メニュー（★）を最上位へソート
4. `validate_data.py` で品質検証（曜日と暦の整合・空メニュー・日付重複・栄養値の妥当性・牛乳/★主菜/箸フラグの健全性）。重大なエラーがあれば公開を中止
5. 完成したJSONを GitHub Pages の公開ディレクトリへ反映し、同時に Next.js の静的ページ（月別アーカイブ `/archive/YYYY-M` や `sitemap.xml` を含む）を再ビルドして Firebase Hosting へ自動デプロイします。

スクリプトが「Pipeline Processing Complete」と表示したら運用完了です。
[浦安市の給食献立 - こんだてボード](https://kondate-navi.web.app/) で最新の年月が表示されるか確認してください。

---

## 🛠️ トラブルシューティング・手動操作
万が一、絵文字の判定ルールなどをより良くするためにフロントエンド（Reactのコード等）側を修正した場合は、以下のコマンドでWebアプリ自体を再デプロイしてください。
※JSONの更新だけなら再デプロイは不要です。

```bash
cd webapp
npm run build
npx firebase deploy --only hosting
```

## 🌐 Hosting の構成（2サイト構成・触る前に読むこと）

`firebase.json` はホスト名でリダイレクトを分岐できないため、Hosting を **2つのサイト**に分けています。上のデプロイコマンドは両方をまとめて反映します。

| ターゲット | サイト | 配信するもの |
| --- | --- | --- |
| `app` | `kondate-navi` | アプリ本体（`kondate-navi.web.app` / `.firebaseapp.com`） |
| `legacy` | `kondateboard` | 旧 `kondateboard.rndesk.com`。**`noindex, nofollow` ＋ JS 転送のみ** |

### ⚠️ `kondateboard.rndesk.com` から HTTP 301 を張らないこと

2026-08-18 に一度 `kondateboard.rndesk.com` へ移転したものの、親ドメイン `rndesk.com` の取得前（2022〜2023年）のスパム履歴によりインデックスが拒否されていたため、2026-12-10 に `kondate-navi.web.app` 運用へ切り戻しました。

- **旧カスタムドメイン（`kondateboard.rndesk.com`）から `kondate-navi.web.app` への HTTP 301 リダイレクトは禁止**です。スパム履歴のあるドメインから 301 を張ると、悪評価まで引き継ぐリスクがあります
- そのため `legacy`（`kondateboard`）では `X-Robots-Tag: noindex, nofollow` と `legacy-redirect/index.html` の JS 転送＋`rel="nofollow"` リンクのみを配信し、人間・PWA 利用者だけを `kondate-navi.web.app` へ誘導しています
- `legacy-redirect/robots.txt` は `Allow: /` にしておき、Googlebot が `noindex` ヘッダを読んで旧 URL をインデックスから安全に外せる状態を維持してください
- 検証で `?cb=...` のようなクエリを付けるとキャッシュを回避してしまい、Googlebot が見る素の URL の状態を見落とします。素の URL で確認すること
- 将来クリーンな独自ドメインへ再移行する場合は、[独自ドメイン移行ガイド](docs/domain_migration_guide.md) のチェックリストに沿って進めてください

## 📊 アクセス解析について
- **Google Analytics (GA4)** が連携されています。
- 親御さんがどの月の献立を最も見ているかなどのトラフィック（アクセス数）は、GA4のダッシュボード「レポート > エンゲージメント」等からいつでも確認可能です。
