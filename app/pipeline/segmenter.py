"""Claude を使って文字起こしを「トピック」に分割する。

長尺動画の内容を意味のまとまり（トピック）ごとに区切り、
それぞれ1本の切り抜き動画の元になる区間を返す。
切り抜きの本数はトピックの量に応じて自動的に決まる。
"""
from __future__ import annotations

import json
from dataclasses import dataclass

from .. import config
from .transcriber import TranscriptSegment


@dataclass
class TopicSpan:
    title: str
    summary: str
    start: float
    end: float


def _format_timestamp(seconds: float) -> str:
    seconds = int(seconds)
    h, rem = divmod(seconds, 3600)
    m, s = divmod(rem, 60)
    if h:
        return f"{h:02d}:{m:02d}:{s:02d}"
    return f"{m:02d}:{s:02d}"


def _build_transcript_text(segments: list[TranscriptSegment]) -> str:
    """[mm:ss] 形式のタイムスタンプ付き文字起こしを組み立てる。"""
    lines = []
    for seg in segments:
        lines.append(f"[{_format_timestamp(seg.start)}] {seg.text}")
    return "\n".join(lines)


# Claude に出力させる JSON スキーマ
_TOPIC_SCHEMA = {
    "type": "object",
    "properties": {
        "topics": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "title": {"type": "string", "description": "トピックの短い見出し"},
                    "summary": {"type": "string", "description": "1〜2文の要約"},
                    "start_seconds": {"type": "number", "description": "開始時刻（秒）"},
                    "end_seconds": {"type": "number", "description": "終了時刻（秒）"},
                },
                "required": ["title", "summary", "start_seconds", "end_seconds"],
                "additionalProperties": False,
            },
        }
    },
    "required": ["topics"],
    "additionalProperties": False,
}

_SYSTEM = (
    "あなたは動画編集のアシスタントです。長尺動画の文字起こしを読み、"
    "視聴者にとって意味のあるまとまり（トピック）ごとに区切ります。"
    "各トピックは独立した1本の『切り抜き動画』として成立する内容にしてください。"
)

_PROMPT_TEMPLATE = """\
以下はタイムスタンプ付きの動画の文字起こしです。動画の長さは約 {duration} 秒です。

この内容を、話題の切れ目に沿って複数のトピックに分割してください。ルール:
- トピックの本数は内容に応じて決めてください（短い動画なら少なく、長く話題が多い動画なら多く）。
- 各トピックは {min_sec}〜{max_sec} 秒程度の長さが望ましいです。
- start_seconds と end_seconds は文字起こしのタイムスタンプに基づいて推定してください。
- トピック同士はおおむね時系列順に並べ、大きく重複させないでください。
- title は内容が一目で分かる簡潔な見出し、summary は1〜2文の要約にしてください。

# 文字起こし
{transcript}
"""


def detect_topics(
    segments: list[TranscriptSegment],
    video_duration: float,
) -> list[TopicSpan]:
    import anthropic

    client = anthropic.Anthropic()  # ANTHROPIC_API_KEY を環境変数から解決

    transcript_text = _build_transcript_text(segments)
    prompt = _PROMPT_TEMPLATE.format(
        duration=int(video_duration),
        min_sec=config.MIN_CLIP_SECONDS,
        max_sec=config.MAX_CLIP_SECONDS,
        transcript=transcript_text,
    )

    response = client.messages.create(
        model=config.ANTHROPIC_MODEL,
        max_tokens=16000,
        system=_SYSTEM,
        output_config={"format": {"type": "json_schema", "schema": _TOPIC_SCHEMA}},
        messages=[{"role": "user", "content": prompt}],
    )

    text = next((b.text for b in response.content if b.type == "text"), "")
    data = json.loads(text)

    spans: list[TopicSpan] = []
    for item in data.get("topics", []):
        spans.append(
            TopicSpan(
                title=str(item["title"]).strip(),
                summary=str(item["summary"]).strip(),
                start=float(item["start_seconds"]),
                end=float(item["end_seconds"]),
            )
        )
    return spans


def normalize_spans(
    spans: list[TopicSpan], video_duration: float
) -> list[TopicSpan]:
    """範囲を動画の長さに収め、最短/最長で丸め、時系列順に整える。"""
    cleaned: list[TopicSpan] = []
    for span in sorted(spans, key=lambda s: s.start):
        start = max(0.0, min(span.start, video_duration))
        end = max(0.0, min(span.end, video_duration))
        if end <= start:
            continue
        # 最長を超える場合は切り詰める
        if config.MAX_CLIP_SECONDS and (end - start) > config.MAX_CLIP_SECONDS:
            end = start + config.MAX_CLIP_SECONDS
        # 最短に満たない場合はスキップ
        if (end - start) < config.MIN_CLIP_SECONDS:
            continue
        cleaned.append(TopicSpan(span.title, span.summary, start, end))
    return cleaned
