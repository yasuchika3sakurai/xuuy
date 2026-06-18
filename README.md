# YouTube 切り抜き自動生成サービス

長尺の YouTube 動画の URL を渡すと、**動画内のトピックを自動で検出し、トピックの量に応じて切り抜き動画を自動生成**する Web サービスです。

## 仕組み（パイプライン）

URL を送信すると、サーバー側で次の流れを順番に実行します。

1. **ダウンロード** — `yt-dlp` で動画を取得（720p 程度・mp4）
2. **文字起こし** — まず YouTube 字幕（`youtube-transcript-api`）を試し、無ければ Whisper（`faster-whisper`）で音声認識
3. **トピック検出** — タイムスタンプ付きの文字起こしを **Claude（`claude-opus-4-8`）** に渡し、意味のまとまりごとに「トピック（=1本の切り抜き）」へ分割。本数は内容に応じて自動決定
4. **切り抜き生成** — 各トピックの区間を `ffmpeg` で切り出し

進捗はフロントエンドがポーリングで取得し、完成した切り抜きをブラウザ上で再生・ダウンロードできます。

```
ブラウザ ──POST /api/jobs──▶ FastAPI ──▶ yt-dlp ─▶ 文字起こし ─▶ Claude ─▶ ffmpeg
   ▲                              │
   └────GET /api/jobs/{id}（進捗ポーリング）────┘
```

## 必要なもの

- Python 3.10+
- **ffmpeg**（システムにインストール必須）
- **`ANTHROPIC_API_KEY`**（トピック検出に使用）

## セットアップ

```bash
# 依存関係
pip install -r requirements.txt

# ffmpeg（例）
#   macOS:        brew install ffmpeg
#   Ubuntu/Debian: sudo apt-get install ffmpeg

# APIキー
export ANTHROPIC_API_KEY="sk-ant-..."

# 起動
python run.py
# → http://localhost:8000 を開く
```

ブラウザで URL を貼り付けて「切り抜きを生成」を押すだけです。

## 環境変数

| 変数 | 既定値 | 説明 |
|------|--------|------|
| `ANTHROPIC_API_KEY` | （必須） | Claude API キー |
| `ANTHROPIC_MODEL` | `claude-opus-4-8` | トピック検出に使うモデル |
| `ENABLE_WHISPER_FALLBACK` | `1` | 字幕が無い場合に音声認識を使う |
| `WHISPER_MODEL_SIZE` | `base` | Whisper モデルサイズ（tiny/base/small…） |
| `MIN_CLIP_SECONDS` | `15` | 切り抜きの最短秒数 |
| `MAX_CLIP_SECONDS` | `600` | 切り抜きの最長秒数 |
| `MAX_WORKERS` | `2` | 同時処理ジョブ数 |

## API

| メソッド | パス | 説明 |
|----------|------|------|
| `POST` | `/api/jobs` | `{"url": "..."}` でジョブ作成。ジョブ情報を返す |
| `GET` | `/api/jobs/{id}` | ジョブの進捗・結果を取得 |
| `GET` | `/api/jobs` | 全ジョブ一覧 |
| `GET` | `/api/health` | ヘルスチェック |
| `GET` | `/clips/{file}` | 生成された切り抜き動画 |

## 構成

```
app/
  main.py            FastAPI エンドポイント
  config.py          設定・パス
  schemas.py         Job / Topic などのデータ構造
  jobs.py            ジョブ管理とパイプライン実行（スレッドプール）
  pipeline/
    downloader.py    yt-dlp によるダウンロード
    transcriber.py   字幕取得 / Whisper フォールバック
    segmenter.py     Claude によるトピック分割
    clipper.py       ffmpeg による切り出し
static/              フロントエンド（HTML/CSS/JS）
data/                ダウンロード・生成物（gitignore）
```

## 注意 / 制約

- ジョブ状態はメモリ上に保持します（プロセス再起動で消えます）。永続化が必要なら DB やキュー（Redis/RQ・Celery 等）への置き換えを推奨。
- ダウンロード対象の動画は、各サービスの利用規約・著作権を遵守して扱ってください。
- 非常に長い動画は文字起こし・トピック検出に時間とコストがかかります。
