"""ffmpeg を使って動画から指定区間を切り出す。"""
from __future__ import annotations

import shutil
import subprocess
from pathlib import Path

from .. import config


def ensure_ffmpeg() -> None:
    if shutil.which("ffmpeg") is None:
        raise RuntimeError(
            "ffmpeg が見つかりません。システムに ffmpeg をインストールしてください。"
        )


def cut_clip(
    source: Path,
    start: float,
    end: float,
    out_name: str,
) -> Path:
    """source の start〜end を切り出して clips ディレクトリに保存する。"""
    ensure_ffmpeg()
    out_path = config.CLIPS_DIR / out_name
    duration = max(0.1, end - start)

    cmd = [
        "ffmpeg",
        "-y",
        "-ss", f"{start:.3f}",      # 入力前シーク（高速）
        "-i", str(source),
        "-t", f"{duration:.3f}",
        "-c:v", "libx264",
        "-preset", "veryfast",
        "-c:a", "aac",
        "-movflags", "+faststart",  # Web 再生向けに最適化
        str(out_path),
    ]
    result = subprocess.run(cmd, capture_output=True, text=True)
    if result.returncode != 0:
        raise RuntimeError(
            f"ffmpeg による切り出しに失敗しました: {result.stderr[-500:]}"
        )
    return out_path
