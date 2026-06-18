"use strict";

const form = document.getElementById("job-form");
const urlInput = document.getElementById("url");
const submitBtn = document.getElementById("submit-btn");

const statusCard = document.getElementById("status");
const videoTitle = document.getElementById("video-title");
const progressBar = document.getElementById("progress-bar");
const statusMessage = document.getElementById("status-message");

const resultsCard = document.getElementById("results");
const clipsEl = document.getElementById("clips");
const clipCount = document.getElementById("clip-count");

let pollTimer = null;

function fmtTime(sec) {
  sec = Math.floor(sec || 0);
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  const pad = (n) => String(n).padStart(2, "0");
  return h ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  const url = urlInput.value.trim();
  if (!url) return;

  submitBtn.disabled = true;
  resultsCard.classList.add("hidden");
  clipsEl.innerHTML = "";
  statusCard.classList.remove("hidden");
  statusMessage.classList.remove("error");
  videoTitle.textContent = "処理を開始しています…";
  statusMessage.textContent = "";
  progressBar.style.width = "0%";

  try {
    const res = await fetch("/api/jobs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || "リクエストに失敗しました。");
    }
    const job = await res.json();
    startPolling(job.id);
  } catch (err) {
    showError(err.message);
    submitBtn.disabled = false;
  }
});

function startPolling(jobId) {
  if (pollTimer) clearInterval(pollTimer);
  pollTimer = setInterval(() => poll(jobId), 1500);
  poll(jobId);
}

async function poll(jobId) {
  try {
    const res = await fetch(`/api/jobs/${jobId}`);
    if (!res.ok) throw new Error("ジョブの取得に失敗しました。");
    const job = await res.json();
    render(job);

    if (job.status === "done" || job.status === "error") {
      clearInterval(pollTimer);
      pollTimer = null;
      submitBtn.disabled = false;
    }
  } catch (err) {
    clearInterval(pollTimer);
    pollTimer = null;
    submitBtn.disabled = false;
    showError(err.message);
  }
}

function render(job) {
  videoTitle.textContent = job.video_title || "処理中…";
  progressBar.style.width = `${Math.round((job.progress || 0) * 100)}%`;

  if (job.status === "error") {
    showError(job.error || job.message);
    return;
  }
  statusMessage.classList.remove("error");
  statusMessage.textContent = job.message || "";

  if (job.topics && job.topics.length) {
    renderClips(job.topics);
  }
  if (job.status === "done") {
    clipCount.textContent = `${job.topic_count} 本`;
  }
}

function renderClips(topics) {
  resultsCard.classList.remove("hidden");
  // 既に描画済みのものはスキップ（再描画でプレーヤーがリセットされないように）
  const existing = clipsEl.childElementCount;
  for (let i = existing; i < topics.length; i++) {
    const t = topics[i];
    if (!t.clip_url) continue;
    const card = document.createElement("div");
    card.className = "clip";
    card.innerHTML = `
      <video src="${t.clip_url}" controls preload="metadata"></video>
      <div class="clip-body">
        <div class="clip-title">${escapeHtml(t.index + ". " + t.title)}</div>
        <div class="clip-summary">${escapeHtml(t.summary)}</div>
        <div class="clip-meta">${fmtTime(t.start)} 〜 ${fmtTime(t.end)}（${Math.round(t.duration)}秒）</div>
        <a class="clip-download" href="${t.clip_url}" download>ダウンロード</a>
      </div>`;
    clipsEl.appendChild(card);
  }
  clipCount.textContent = `${clipsEl.childElementCount} 本`;
}

function showError(msg) {
  statusCard.classList.remove("hidden");
  statusMessage.classList.add("error");
  statusMessage.textContent = `エラー: ${msg}`;
}

function escapeHtml(s) {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
