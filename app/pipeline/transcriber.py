"""文字起こし（タイムスタンプ付き）。

優先順位:
1. YouTube の字幕（youtube-transcript-api）— 高速・無料
2. Whisper による音声認識（faster-whisper）— 字幕が無い場合のフォールバック
"""
from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path

from .. import config


@dataclass
class TranscriptSegment:
    start: float      # 秒
    end: float        # 秒
    text: str


def _from_youtube_captions(video_id: str) -> list[TranscriptSegment]:
    from youtube_transcript_api import YouTubeTranscriptApi

    # 日本語→英語→任意 の順で取得を試みる
    transcript = YouTubeTranscriptApi.get_transcript(
        video_id, languages=["ja", "en"]
    )
    segments: list[TranscriptSegment] = []
    for entry in transcript:
        start = float(entry["start"])
        dur = float(entry.get("duration", 0.0))
        text = entry["text"].replace("\n", " ").strip()
        if text:
            segments.append(TranscriptSegment(start=start, end=start + dur, text=text))
    return segments


def _from_whisper(video_path: Path) -> list[TranscriptSegment]:
    from faster_whisper import WhisperModel

    model = WhisperModel(config.WHISPER_MODEL_SIZE, compute_type="int8")
    # 動画ファイルから直接音声を読み取れる（ffmpeg 経由）
    seg_iter, _info = model.transcribe(str(video_path), vad_filter=True)
    segments: list[TranscriptSegment] = []
    for s in seg_iter:
        text = (s.text or "").strip()
        if text:
            segments.append(TranscriptSegment(start=float(s.start), end=float(s.end), text=text))
    return segments


def transcribe(video_id: str, video_path: Path) -> tuple[list[TranscriptSegment], str]:
    """(segments, source) を返す。source は 'captions' か 'whisper'。"""
    try:
        segments = _from_youtube_captions(video_id)
        if segments:
            return segments, "captions"
    except Exception:
        # 字幕無し・無効化などはフォールバックに回す
        pass

    if config.ENABLE_WHISPER_FALLBACK:
        segments = _from_whisper(video_path)
        if segments:
            return segments, "whisper"

    raise RuntimeError(
        "字幕を取得できず、音声認識でも文字起こしできませんでした。"
    )
