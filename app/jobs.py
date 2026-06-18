"""ジョブ管理とパイプライン実行。

スレッドプール上で download → transcribe → detect → clip を順に実行し、
進捗を Job オブジェクトに反映する。状態はメモリ上に保持する（単一プロセス前提）。
"""
from __future__ import annotations

import threading
import traceback
from concurrent.futures import ThreadPoolExecutor

from . import config
from .pipeline import clipper, downloader, segmenter, transcriber
from .schemas import Job, JobStatus, Topic


class JobStore:
    def __init__(self) -> None:
        self._jobs: dict[str, Job] = {}
        self._lock = threading.Lock()
        self._executor = ThreadPoolExecutor(max_workers=config.MAX_WORKERS)

    def create(self, url: str) -> Job:
        job = Job(url=url)
        with self._lock:
            self._jobs[job.id] = job
        self._executor.submit(self._run, job.id)
        return job

    def get(self, job_id: str) -> Job | None:
        with self._lock:
            return self._jobs.get(job_id)

    def all(self) -> list[Job]:
        with self._lock:
            return sorted(self._jobs.values(), key=lambda j: j.created_at, reverse=True)

    # --- パイプライン本体 ---
    def _run(self, job_id: str) -> None:
        job = self.get(job_id)
        if job is None:
            return
        try:
            self._run_pipeline(job)
        except Exception as exc:  # noqa: BLE001
            job.status = JobStatus.ERROR
            job.error = str(exc)
            job.message = f"エラー: {exc}"
            job.progress = 0.0
            traceback.print_exc()

    def _run_pipeline(self, job: Job) -> None:
        # 1) ダウンロード
        job.set_stage(JobStatus.DOWNLOADING, "動画をダウンロードしています…")

        def _dl_progress(frac: float) -> None:
            job.progress = 0.05 + frac * 0.10  # 0.05〜0.15 の範囲で表示

        dl = downloader.download(job.url, progress_cb=_dl_progress)
        job.video_id = dl.video_id
        job.video_title = dl.title
        job.video_duration = dl.duration

        # 2) 文字起こし
        job.set_stage(JobStatus.TRANSCRIBING, "文字起こしを行っています…")
        segments, source = transcriber.transcribe(dl.video_id, dl.video_path)
        job.message = (
            "YouTube字幕を取得しました。" if source == "captions"
            else "音声認識で文字起こししました。"
        )
        # 字幕に時間情報しか無く動画長が0の場合は推定
        if not job.video_duration and segments:
            job.video_duration = segments[-1].end

        # 3) トピック検出（Claude）
        job.set_stage(JobStatus.DETECTING, "トピックを検出しています…")
        raw_spans = segmenter.detect_topics(segments, job.video_duration or 0.0)
        spans = segmenter.normalize_spans(raw_spans, job.video_duration or 0.0)
        if not spans:
            raise RuntimeError("トピックを検出できませんでした。")

        # 4) 切り抜き生成（トピックの量だけ作る）
        job.set_stage(
            JobStatus.CLIPPING,
            f"{len(spans)} 個のトピックから切り抜きを生成しています…",
        )
        clipper.ensure_ffmpeg()
        total = len(spans)
        for i, span in enumerate(spans):
            out_name = f"{dl.video_id}_clip{i + 1:02d}.mp4"
            clipper.cut_clip(dl.video_path, span.start, span.end, out_name)
            topic = Topic(
                index=i + 1,
                title=span.title,
                summary=span.summary,
                start=span.start,
                end=span.end,
                clip_filename=out_name,
            )
            job.topics.append(topic)
            # 0.7〜1.0 の範囲で進捗を伸ばす
            job.progress = 0.7 + 0.3 * ((i + 1) / total)
            job.message = f"切り抜きを生成中… ({i + 1}/{total})"

        job.set_stage(JobStatus.DONE, f"{total} 本の切り抜きを生成しました。")


# アプリ全体で共有するシングルトン
store = JobStore()
