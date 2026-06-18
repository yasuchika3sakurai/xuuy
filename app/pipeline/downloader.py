"""yt-dlp を使った YouTube 動画のダウンロード。"""
from __future__ import annotations

import re
from dataclasses import dataclass
from pathlib import Path
from typing import Optional
from urllib.parse import parse_qs, urlparse

from .. import config


@dataclass
class DownloadResult:
    video_id: str
    title: str
    duration: float          # 秒
    video_path: Path         # ダウンロードした動画ファイル


_YT_ID_RE = re.compile(r"^[A-Za-z0-9_-]{11}$")


def extract_video_id(url: str) -> Optional[str]:
    """各種 YouTube URL 形式から動画IDを取り出す。"""
    url = url.strip()
    if _YT_ID_RE.match(url):
        return url

    parsed = urlparse(url)
    host = (parsed.hostname or "").lower()

    if host in ("youtu.be",):
        candidate = parsed.path.lstrip("/").split("/")[0]
        return candidate if _YT_ID_RE.match(candidate) else None

    if "youtube" in host:
        # /watch?v=ID
        qs = parse_qs(parsed.query)
        if "v" in qs and _YT_ID_RE.match(qs["v"][0]):
            return qs["v"][0]
        # /embed/ID, /shorts/ID, /live/ID
        parts = [p for p in parsed.path.split("/") if p]
        for i, part in enumerate(parts):
            if part in ("embed", "shorts", "live", "v") and i + 1 < len(parts):
                candidate = parts[i + 1]
                if _YT_ID_RE.match(candidate):
                    return candidate
    return None


def download(url: str, progress_cb=None) -> DownloadResult:
    """動画をダウンロードしてメタデータと共に返す。

    progress_cb(fraction: float) があれば 0..1 で進捗を通知する。
    """
    # 遅延 import（ライブラリ未インストールでも他機能を読み込めるように）
    import yt_dlp

    video_id = extract_video_id(url)
    if not video_id:
        raise ValueError("有効な YouTube の URL ではありません。")

    out_template = str(config.DOWNLOAD_DIR / f"{video_id}.%(ext)s")

    def _hook(d):
        if progress_cb and d.get("status") == "downloading":
            total = d.get("total_bytes") or d.get("total_bytes_estimate")
            done = d.get("downloaded_bytes")
            if total and done:
                progress_cb(min(0.99, done / total))

    ydl_opts = {
        # 720p 程度に抑えて処理を軽くしつつ単一ファイルにまとめる
        "format": "bestvideo[height<=720]+bestaudio/best[height<=720]/best",
        "merge_output_format": "mp4",
        "outtmpl": out_template,
        "quiet": True,
        "no_warnings": True,
        "noprogress": True,
        "progress_hooks": [_hook],
        "overwrites": True,
    }

    with yt_dlp.YoutubeDL(ydl_opts) as ydl:
        info = ydl.extract_info(url, download=True)

    # 実際に保存されたファイルを特定
    video_path = None
    for ext in ("mp4", "mkv", "webm"):
        candidate = config.DOWNLOAD_DIR / f"{video_id}.{ext}"
        if candidate.exists():
            video_path = candidate
            break
    if video_path is None:
        raise RuntimeError("ダウンロードした動画ファイルが見つかりませんでした。")

    return DownloadResult(
        video_id=video_id,
        title=info.get("title") or video_id,
        duration=float(info.get("duration") or 0.0),
        video_path=video_path,
    )
