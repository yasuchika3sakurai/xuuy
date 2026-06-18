"""API とジョブで使うデータ構造。"""
from __future__ import annotations

import enum
import time
import uuid
from dataclasses import dataclass, field
from typing import Optional


class JobStatus(str, enum.Enum):
    QUEUED = "queued"                # 受付済み・処理待ち
    DOWNLOADING = "downloading"      # 動画ダウンロード中
    TRANSCRIBING = "transcribing"    # 文字起こし中
    DETECTING = "detecting_topics"   # トピック検出中
    CLIPPING = "clipping"            # 切り抜き生成中
    DONE = "done"                    # 完了
    ERROR = "error"                  # 失敗


# 進捗バー表示用の重み（合計 1.0 になる目安）
STAGE_PROGRESS = {
    JobStatus.QUEUED: 0.0,
    JobStatus.DOWNLOADING: 0.15,
    JobStatus.TRANSCRIBING: 0.35,
    JobStatus.DETECTING: 0.55,
    JobStatus.CLIPPING: 0.7,
    JobStatus.DONE: 1.0,
    JobStatus.ERROR: 0.0,
}


@dataclass
class Topic:
    """検出された1つのトピック = 1本の切り抜き。"""
    index: int
    title: str
    summary: str
    start: float            # 開始秒
    end: float              # 終了秒
    clip_filename: Optional[str] = None  # 生成後に設定される

    @property
    def duration(self) -> float:
        return max(0.0, self.end - self.start)

    def to_dict(self) -> dict:
        return {
            "index": self.index,
            "title": self.title,
            "summary": self.summary,
            "start": round(self.start, 2),
            "end": round(self.end, 2),
            "duration": round(self.duration, 2),
            "clip_url": f"/clips/{self.clip_filename}" if self.clip_filename else None,
        }


@dataclass
class Job:
    url: str
    id: str = field(default_factory=lambda: uuid.uuid4().hex[:12])
    status: JobStatus = JobStatus.QUEUED
    message: str = "処理を受け付けました。"
    progress: float = 0.0
    created_at: float = field(default_factory=time.time)

    video_id: Optional[str] = None
    video_title: Optional[str] = None
    video_duration: Optional[float] = None
    topics: list[Topic] = field(default_factory=list)
    error: Optional[str] = None

    def set_stage(self, status: JobStatus, message: str) -> None:
        self.status = status
        self.message = message
        self.progress = STAGE_PROGRESS.get(status, self.progress)

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "url": self.url,
            "status": self.status.value,
            "message": self.message,
            "progress": round(self.progress, 3),
            "video_id": self.video_id,
            "video_title": self.video_title,
            "video_duration": self.video_duration,
            "topic_count": len(self.topics),
            "topics": [t.to_dict() for t in self.topics],
            "error": self.error,
        }
