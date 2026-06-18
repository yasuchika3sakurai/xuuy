"""FastAPI アプリケーション本体。"""
from __future__ import annotations

from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

from . import config
from .jobs import store

app = FastAPI(title="YouTube 切り抜き自動生成サービス")

# 生成された切り抜き動画を配信
app.mount("/clips", StaticFiles(directory=str(config.CLIPS_DIR)), name="clips")


class CreateJobRequest(BaseModel):
    url: str


@app.post("/api/jobs")
def create_job(req: CreateJobRequest):
    url = (req.url or "").strip()
    if not url:
        raise HTTPException(status_code=400, detail="URL を入力してください。")
    job = store.create(url)
    return job.to_dict()


@app.get("/api/jobs/{job_id}")
def get_job(job_id: str):
    job = store.get(job_id)
    if job is None:
        raise HTTPException(status_code=404, detail="ジョブが見つかりません。")
    return job.to_dict()


@app.get("/api/jobs")
def list_jobs():
    return [job.to_dict() for job in store.all()]


@app.get("/api/health")
def health():
    return {"status": "ok", "model": config.ANTHROPIC_MODEL}


@app.get("/")
def index():
    return FileResponse(str(config.STATIC_DIR / "index.html"))


# その他の静的アセット（最後にマウントしてルートと衝突させない）
app.mount("/", StaticFiles(directory=str(config.STATIC_DIR), html=True), name="static")
