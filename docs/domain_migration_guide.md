# 次回独自ドメイン移行ガイド（こんだてボード）

将来、新しくクリーンな独自ドメインを取得して `https://kondate-navi.web.app/` から移行する際に、過去のトラブル（スパム前歴付き中古ドメイン、確認ファイルの 301、末尾スラッシュ 404、Fastly キャッシュ等）を踏まずに最短で切り替えるための手順書です。

---

## 前提（すでにコード側で省力化されている点）

- **正規ドメインは 1 箇所に集約済み**
  - [webapp/app/site.ts](../webapp/app/site.ts) の `SITE_URL` を書き換えるだけで、`canonical`・OGP・JSON-LD・`sitemap.xml`・`robots.txt`・非正規ホスト転送スクリプトがすべて自動で新ドメインに追従します。
- **URL 正規化と確認ファイルの安全設定済み**
  - [webapp/next.config.ts](../webapp/next.config.ts) で `trailingSlash: true`、[webapp/firebase.json](../webapp/firebase.json) で `cleanUrls: false` ＋ `trailingSlash: true` に統一しているため、Search Console 確認用 HTML ファイルが 301 リダイレクトされたり、末尾スラッシュ付き URL が 404 になったりしません。

---

## Phase 0: ドメイン購入前の「真っ白チェック」（必須）

取得予定のドメインが過去にスパム（オンラインカジノ・自動生成サイト等）に使われた中古ドメインでないか、**購入前に必ず**以下 3 点を確認してください。

1. **Wayback Machine に過去履歴がないこと**
   - 以下の URL（または PowerShell コマンド）で確認し、`archived_snapshots` が空（`{}`）であることを確認します。
   ```powershell
   curl.exe -sS "https://archive.org/wayback/available?url=example.com"
   ```
2. **RDAP で未登録（404）であること**
   - `.com` / `.net`: `https://rdap.verisign.com/com/v1/domain/<domain>`（`.net` は `/net/`）
   - `.dev`: `https://pubapi.registry.google/rdap/domain/<domain>`
   ```powershell
   curl.exe -sSI "https://pubapi.registry.google/rdap/domain/example.dev"
   ```
   - `404 Not Found` であれば誰にも登録されていない新規ドメインです。
3. **Google 検索で不審な痕跡・競合がないこと**
   - `site:<domain>` および `"<domain>"` で検索し、過去の怪しいページや紛らわしい同名サービスが出ないことを確認します。

---

## Phase 1: 新ドメインの先行確認（301 を打つ前に安全を確かめる）

いきなり `kondate-navi.web.app` から 301 リダイレクトを張る前に、まず新ドメイン自体が Google に受け入れられる状態か確認します。

1. **Firebase Hosting に新サイト・新ドメインを接続**
   - Firebase Console で新しい Hosting サイト（例：`kondateboard-new`）を作成するか、既存の `kondateboard` サイトから `kondateboard.rndesk.com` を外して新しいカスタムドメインを接続し、SSL 証明書を有効化します。
   - ※`kondateboard.rndesk.com` を残して `noindex` 案内を続けたい場合は、新ドメイン用に Hosting サイトをもう 1 つ追加するのが安全です。
2. **Search Console でドメインプロパティを追加（DNS TXT 認証）**
   - URL プレフィックスではなく**ドメインプロパティ**（DNS の TXT レコード認証）で追加します。
   - **「セキュリティと手動による対策」＞「手動による対策」** および **「インデックス作成」＞「削除」** が空であることを確認します。
3. **（推奨）本番切替前のクロール疎通確認**
   - 新ドメインに一時的または本番相当のページを載せ、Search Console の **URL 検査 ＞ 公開 URL をテスト** で Googlebot が `200 OK` で取得できること（より確実を期すなら 1 ページ以上が問題なくインデックスされること）を確認してから Phase 2 に進みます。

---

## Phase 2: リポジトリ内で変更するファイル（最小 4 箇所）

### 1. [webapp/app/site.ts](../webapp/app/site.ts)
```ts
export const SITE_URL = "https://<新ドメイン>";
```

### 2. [webapp/.firebaserc](../webapp/.firebaserc)
`app` に新ドメイン側の Hosting サイト名、`legacy` に旧 `kondate-navi` を割り当てます。
```json
{
  "projects": {
    "default": "kondate-navi"
  },
  "targets": {
    "kondate-navi": {
      "hosting": {
        "app": [
          "<新サイト名>"
        ],
        "legacy": [
          "kondate-navi"
        ]
      }
    }
  }
}
```

### 3. [webapp/firebase.json](../webapp/firebase.json)
`legacy`（`kondate-navi`）から新ドメインへ **HTTP 301** を設定します。

```json
{
  "hosting": [
    {
      "target": "app",
      "public": "out",
      "cleanUrls": false,
      "trailingSlash": true,
      "ignore": [
        "firebase.json",
        "**/.*",
        "**/node_modules/**"
      ]
    },
    {
      "target": "legacy",
      "public": "legacy-redirect",
      "redirects": [
        {
          "source": "/",
          "destination": "https://<新ドメイン>/",
          "type": 301
        },
        {
          "source": "/:rest*",
          "destination": "https://<新ドメイン>/:rest",
          "type": 301
        }
      ]
    }
  ]
}
```

> [!WARNING]
> - Firebase Hosting のリダイレクト記法は `/:rest*` です（`:splat` は Netlify 用で無効）。`/**` はルート `/` に一致しないため、`/` と `/:rest*` の両方を必ず併記してください。
> - **`kondateboard.rndesk.com` から新ドメインへの HTTP 301 リダイレクトは絶対に張らないでください**（`rndesk.com` の過去スパム履歴による悪評価の引き継ぎを防ぐため、`noindex, nofollow` のまま切り離します）。

### 4. [webapp/public/sw.js](../webapp/public/sw.js)
`CACHE_VERSION` を 1 つ上げて古いアプリシェルキャッシュを破棄します（例：`'kondate-shell-v4'`）。

### 5. （任意）ドキュメント類の URL 更新
- [README.md](../README.md) / [webapp/README.md](../webapp/README.md) / [docs/frontend_design.md](./frontend_design.md) / [docs/operation_manual.md](./operation_manual.md) の公開 URL 記載を更新します。
- ※[webapp/app/layout.tsx](../webapp/app/layout.tsx) 内のコメントも必要に応じて更新してください（処理自体は `SITE_URL` を自動参照するため変更不要です）。

---

## Phase 3: ビルド・デプロイ・素の URL 検証

Windows PowerShell 5.1 での実行手順です。

```powershell
Set-Location webapp
npm.cmd run build
npx.cmd firebase deploy --only hosting
```

デプロイ後、**`?cb=...` のようなクエリを付けない素の URL** で確認してください（クエリを付けると CDN キャッシュ状態を見落とします。カスタムドメイン付け替え直後に `Site Not Found` が出た場合は再デプロイすると Fastly キャッシュが流れます）。

```powershell
foreach ($u in @(
  "https://<新ドメイン>/",
  "https://<新ドメイン>/sitemap.xml",
  "https://<新ドメイン>/robots.txt",
  "https://<新ドメイン>/about/",
  "https://<新ドメイン>/archive/",
  "https://<新ドメイン>/archive/2026-12/",
  "https://kondate-navi.web.app/",
  "https://kondate-navi.web.app/archive/2026-12/"
)) {
  Write-Output "=== $u ==="
  curl.exe -sSI --max-time 10 $u
}
```

確認基準：
- 新ドメインの各 URL（`/`, `/sitemap.xml`, `/robots.txt`, `/about/`, `/archive/`, `/archive/2026-12/`）が **`200 OK`** であること
- 旧 `https://kondate-navi.web.app/` およびサブパスが **`301 Moved Permanently`** で新ドメインの同パスへ飛ぶこと

---

## Phase 4: Search Console での移転申告と維持

1. Search Console の **`https://kondate-navi.web.app/`** プロパティ ＞ **設定 ＞ アドレス変更** から、新ドメインへの移転を申告します。
2. 新ドメイン側のプロパティで `sitemap.xml` を送信し、`/`・`/archive/`・`/about/` 等の主要ページのインデックス登録をリクエストします。
3. **最低 180 日（推奨 1 年以上）** は旧 `kondate-navi.web.app` の 301 リダイレクトと Firebase プロジェクトを維持してください。
