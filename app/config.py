"""アプリケーション全体の設定とパス定義。"""
from __future__ import annotations

import os
from pathlib import Path

# プロジェクトのルートディレクトリ
BASE_DIR = Path(__file__).resolve().parent.parent

# 生成物の保存先（.gitignore 済み）
DATA_DIR = BASE_DIR / "data"
DOWNLOAD_DIR = DATA_DIR / "downloads"   # 元動画・音声のダウンロード先
CLIPS_DIR = DATA_DIR / "clips"          # 生成された切り抜き動画の保存先

for _d in (DATA_DIR, DOWNLOAD_DIR, CLIPS_DIR):
    _d.mkdir(parents=True, exist_ok=True)

# 静的ファイル（フロントエンド）
STATIC_DIR = BASE_DIR / "static"

# --- Claude (トピック検出) ---
# 最新かつ最も高性能なモデルを既定で使用する。
ANTHROPIC_MODEL = os.environ.get("ANTHROPIC_MODEL", "claude-opus-4-8")
ANTHROPIC_API_KEY = os.environ.get("ANTHROPIC_API_KEY")

# --- 文字起こし ---
# YouTube字幕が取得できない場合に Whisper へフォールバックするか
ENABLE_WHISPER_FALLBACK = os.environ.get("ENABLE_WHISPER_FALLBACK", "1") == "1"
WHISPER_MODEL_SIZE = os.environ.get("WHISPER_MODEL_SIZE", "base")

# --- 切り抜き生成の制約 ---
# 1本の切り抜きの最短/最長（秒）。トピックがこの範囲外なら丸める。
MIN_CLIP_SECONDS = int(os.environ.get("MIN_CLIP_SECONDS", "15"))
MAX_CLIP_SECONDS = int(os.environ.get("MAX_CLIP_SECONDS", "600"))

# 同時に処理するジョブ数
MAX_WORKERS = int(os.environ.get("MAX_WORKERS", "2"))
