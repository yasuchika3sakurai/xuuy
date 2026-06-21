# X 自動ツイートシステム

Claude にツイートのネタを「考えさせて」、X(旧Twitter) へ自動で投稿するシステムです。
cron スケジュールに従って定期的に投稿し、直近の投稿履歴を参照して内容の重複を避けます。

## 仕組み

```
スケジューラ(node-cron)
  └─ 1) Claude API でテーマからツイートを生成 (src/generator.js)
     └─ 2) X API v2 で投稿            (src/twitter.js)
        └─ 3) 投稿履歴を保存          (src/history.js)
```

## セットアップ

### 1. 依存パッケージのインストール

```bash
cd auto-tweet
npm install
```

### 2. APIキーの取得

- **X API**: [X Developer Platform](https://developer.x.com/) でアプリを作成し、
  **OAuth 1.0a / Read and Write** 権限を有効にして、API Key・Secret・Access Token・Secret を取得します。
- **Claude API**: [Anthropic Console](https://console.anthropic.com/) で API キーを取得します。

### 3. 環境変数の設定

```bash
cp .env.example .env
# .env を編集して各キーとアカウントの人格・テーマを記入
```

`TWEET_PERSONA` と `TWEET_TOPICS` を変えると、アカウントのキャラクターや
ツイートの題材を自由に調整できます。

## 使い方

```bash
# 投稿せずに生成内容だけ確認（おすすめの最初の一歩）
npm run tweet:dry

# 今すぐ1回だけ投稿する
npm run tweet:once

# スケジューラを常駐させて定期投稿する
npm start
```

`npm start` は `TWEET_CRON`（デフォルト: 毎日 9・12・19時 JST）に従って自動投稿します。
サーバーや常時起動マシン、もしくは PM2 等のプロセスマネージャでの常駐実行を推奨します。

## 設定一覧（.env）

| 変数 | 説明 |
| --- | --- |
| `X_API_KEY` / `X_API_SECRET` | X アプリのコンシューマキー |
| `X_ACCESS_TOKEN` / `X_ACCESS_SECRET` | 投稿アカウントのアクセストークン |
| `ANTHROPIC_API_KEY` | Claude API キー |
| `ANTHROPIC_MODEL` | 生成に使うモデル（既定: `claude-haiku-4-5-20251001`） |
| `TWEET_CRON` | 投稿スケジュール（cron 形式） |
| `TWEET_PERSONA` | アカウントの人格・方針 |
| `TWEET_TOPICS` | ツイートの題材（カンマ区切り） |
| `DRY_RUN` | `true` で投稿せずログのみ |

## テスト

```bash
npm test
```

## 注意事項

- X の API 利用規約・自動化ルールに従ってください（スパム的な大量投稿は禁止されています）。
- 無料プランの X API には投稿数の上限があります。投稿頻度は `TWEET_CRON` で調整してください。
- 生成された内容は完全に自動です。重要なアカウントでは `DRY_RUN` で内容を確認してから運用することを推奨します。
