(function () {
    "use strict";

    const STORAGE_KEY = "routineshare.routines.v1";
    const LIKES_KEY = "routineshare.likes.v1"; // ids the current user has liked

    /* ---------- Seed data ---------- */
    const SEED = [
        {
            id: "seed-1",
            title: "頭が冴える朝の45分ルーティーン",
            author: "はるか",
            type: "morning",
            description: "起きてすぐ光を浴びて、軽い運動と読書で頭をスッキリ。集中力が一日続きます。",
            tags: ["早起き", "瞑想", "読書"],
            steps: [
                { time: "06:00", text: "起床。カーテンを開けて朝日を浴びる" },
                { time: "06:10", text: "コップ1杯の白湯を飲む" },
                { time: "06:20", text: "5分間の瞑想で呼吸を整える" },
                { time: "06:30", text: "軽いストレッチとスクワット" },
                { time: "06:40", text: "本を10ページ読む" }
            ],
            likes: 128,
            createdAt: Date.now() - 1000 * 60 * 60 * 48
        },
        {
            id: "seed-2",
            title: "ぐっすり眠れる夜のリセット習慣",
            author: "Ken",
            type: "night",
            description: "スマホを手放して、湯船と日記で心を落ち着けます。寝つきが見違えるほど良くなりました。",
            tags: ["睡眠", "デジタルデトックス", "日記"],
            steps: [
                { time: "21:30", text: "スマホを寝室の外に置く" },
                { time: "21:45", text: "ぬるめのお風呂に15分浸かる" },
                { time: "22:15", text: "今日の良かったことを3つ書く" },
                { time: "22:30", text: "ストレッチをして照明を落とす" },
                { time: "22:45", text: "読書しながら就寝" }
            ],
            likes: 94,
            createdAt: Date.now() - 1000 * 60 * 60 * 24
        },
        {
            id: "seed-3",
            title: "忙しい人の時短モーニング",
            author: "みお",
            type: "morning",
            description: "15分で身支度と栄養補給。バタバタしがちな平日でも続けられるシンプル習慣。",
            tags: ["時短", "朝食", "効率化"],
            steps: [
                { time: "07:00", text: "起床して洗顔・歯磨き" },
                { time: "07:05", text: "バナナとヨーグルトで朝食" },
                { time: "07:10", text: "今日のToDoを3つ書き出す" },
                { time: "07:15", text: "出発" }
            ],
            likes: 56,
            createdAt: Date.now() - 1000 * 60 * 60 * 6
        }
    ];

    /* ---------- Storage ---------- */
    function loadRoutines() {
        try {
            const raw = localStorage.getItem(STORAGE_KEY);
            if (!raw) {
                localStorage.setItem(STORAGE_KEY, JSON.stringify(SEED));
                return SEED.slice();
            }
            return JSON.parse(raw);
        } catch (e) {
            return SEED.slice();
        }
    }
    function saveRoutines() {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(routines));
    }
    function loadLikes() {
        try {
            return new Set(JSON.parse(localStorage.getItem(LIKES_KEY) || "[]"));
        } catch (e) {
            return new Set();
        }
    }
    function saveLikes() {
        localStorage.setItem(LIKES_KEY, JSON.stringify([...likedIds]));
    }

    let routines = loadRoutines();
    let likedIds = loadLikes();

    /* ---------- State ---------- */
    const state = { view: "feed", filter: "all", search: "", sort: "new", editingId: null };

    /* ---------- Helpers ---------- */
    const $ = (sel) => document.querySelector(sel);
    const $$ = (sel) => Array.from(document.querySelectorAll(sel));
    const esc = (s) =>
        String(s).replace(/[&<>"']/g, (c) =>
            ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])
        );
    const typeLabel = (t) => (t === "morning" ? "☀️ モーニング" : "🌙 ナイト");
    const initial = (name) => (name ? name.trim().charAt(0).toUpperCase() : "?");

    let toastTimer;
    function toast(msg) {
        const el = $("#toast");
        el.textContent = msg;
        el.hidden = false;
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => (el.hidden = true), 2200);
    }

    /* ---------- View switching ---------- */
    function setView(view) {
        state.view = view;
        $$(".view").forEach((v) => (v.hidden = true));
        $("#view-" + view).hidden = false;
        $$(".nav-btn").forEach((b) => b.classList.toggle("active", b.dataset.view === view));
        window.scrollTo({ top: 0, behavior: "smooth" });
        if (view === "feed") renderFeed();
        if (view === "mine") renderMine();
    }

    /* ---------- Card rendering ---------- */
    function cardHTML(r) {
        const liked = likedIds.has(r.id);
        const tags = (r.tags || [])
            .map((t) => `<span class="tag">#${esc(t)}</span>`)
            .join("");
        return `
        <article class="card ${r.type}" data-id="${r.id}">
            <div class="card-top">
                <span class="badge ${r.type}">${typeLabel(r.type)}</span>
                <span class="step-count">${r.steps.length} ステップ</span>
            </div>
            <h3>${esc(r.title)}</h3>
            ${r.description ? `<p class="card-desc">${esc(r.description)}</p>` : ""}
            ${tags ? `<div class="tags">${tags}</div>` : ""}
            <div class="card-meta">
                <span class="card-author"><span class="avatar">${esc(initial(r.author))}</span>${esc(r.author)}</span>
                <button class="like-btn ${liked ? "liked" : ""}" data-like="${r.id}">
                    ${liked ? "♥" : "♡"} <span>${r.likes}</span>
                </button>
            </div>
        </article>`;
    }

    function applyFilterSort(list) {
        let out = list.slice();
        if (state.filter !== "all") out = out.filter((r) => r.type === state.filter);
        const q = state.search.trim().toLowerCase();
        if (q) {
            out = out.filter((r) => {
                const hay = [r.title, r.author, (r.tags || []).join(" ")].join(" ").toLowerCase();
                return hay.includes(q);
            });
        }
        if (state.sort === "popular") out.sort((a, b) => b.likes - a.likes);
        else out.sort((a, b) => b.createdAt - a.createdAt);
        return out;
    }

    function renderFeed() {
        const list = applyFilterSort(routines);
        $("#routineList").innerHTML = list.map(cardHTML).join("");
        $("#emptyState").hidden = list.length > 0;
    }

    function renderMine() {
        const mine = routines.filter((r) => r.own);
        $("#myRoutineList").innerHTML = mine.map(cardHTML).join("");
        $("#myEmptyState").hidden = mine.length > 0;
    }

    /* ---------- Detail ---------- */
    function renderDetail(id) {
        const r = routines.find((x) => x.id === id);
        if (!r) return;
        const liked = likedIds.has(r.id);
        const tags = (r.tags || []).map((t) => `<span class="tag">#${esc(t)}</span>`).join("");
        const steps = r.steps
            .map(
                (s) => `
            <li class="timeline-item">
                ${s.time ? `<div class="timeline-time">${esc(s.time)}</div>` : ""}
                <div class="timeline-text">${esc(s.text)}</div>
            </li>`
            )
            .join("");
        const ownActions = r.own
            ? `<button class="btn-ghost" data-edit="${r.id}">編集</button>
               <button class="btn-ghost" data-delete="${r.id}">削除</button>`
            : "";
        $("#detailContent").innerHTML = `
        <div class="detail-card ${r.type}">
            <div class="detail-header">
                <span class="badge ${r.type}">${typeLabel(r.type)}</span>
                <button class="like-btn ${liked ? "liked" : ""}" data-like="${r.id}">
                    ${liked ? "♥" : "♡"} <span>${r.likes}</span>
                </button>
            </div>
            <h1>${esc(r.title)}</h1>
            <div class="detail-meta">
                <span class="card-author"><span class="avatar">${esc(initial(r.author))}</span>${esc(r.author)}</span>
                <span>・ ${r.steps.length} ステップ</span>
            </div>
            ${r.description ? `<p class="detail-desc">${esc(r.description)}</p>` : ""}
            ${tags ? `<div class="tags" style="margin-bottom:20px">${tags}</div>` : ""}
            <ul class="timeline">${steps}</ul>
            <div class="detail-actions">${ownActions}</div>
        </div>`;
        setView("detail");
    }

    /* ---------- Like ---------- */
    function toggleLike(id) {
        const r = routines.find((x) => x.id === id);
        if (!r) return;
        if (likedIds.has(id)) {
            likedIds.delete(id);
            r.likes = Math.max(0, r.likes - 1);
        } else {
            likedIds.add(id);
            r.likes += 1;
        }
        saveLikes();
        saveRoutines();
        // re-render whatever is visible
        if (state.view === "feed") renderFeed();
        else if (state.view === "mine") renderMine();
        else if (state.view === "detail") renderDetail(id);
    }

    /* ---------- Form ---------- */
    function makeStepRow(time = "", text = "") {
        const div = document.createElement("div");
        div.className = "step-item";
        div.innerHTML = `
            <span class="step-handle">•</span>
            <input type="text" class="step-time" placeholder="07:00" value="${esc(time)}">
            <input type="text" class="step-text" placeholder="やること" value="${esc(text)}">
            <button type="button" class="step-remove" title="削除">×</button>`;
        div.querySelector(".step-remove").addEventListener("click", () => {
            div.remove();
            if ($("#stepList").children.length === 0) makeStepRow();
        });
        $("#stepList").appendChild(div);
        return div;
    }

    function resetForm() {
        $("#routineForm").reset();
        $("#routineId").value = "";
        $("#stepList").innerHTML = "";
        makeStepRow();
        makeStepRow();
        state.editingId = null;
        $("#formTitle").textContent = "ルーティーンを投稿する";
        $("#submitForm").textContent = "投稿する";
    }

    function openEdit(id) {
        const r = routines.find((x) => x.id === id);
        if (!r) return;
        state.editingId = id;
        $("#routineId").value = id;
        $("#fTitle").value = r.title;
        $("#fAuthor").value = r.author;
        $("#fType").value = r.type;
        $("#fDesc").value = r.description || "";
        $("#fTags").value = (r.tags || []).join(", ");
        $("#stepList").innerHTML = "";
        r.steps.forEach((s) => makeStepRow(s.time, s.text));
        if (r.steps.length === 0) makeStepRow();
        $("#formTitle").textContent = "ルーティーンを編集する";
        $("#submitForm").textContent = "更新する";
        setView("create");
    }

    function collectSteps() {
        return $$("#stepList .step-item")
            .map((row) => ({
                time: row.querySelector(".step-time").value.trim(),
                text: row.querySelector(".step-text").value.trim()
            }))
            .filter((s) => s.text.length > 0);
    }

    function handleSubmit(e) {
        e.preventDefault();
        const title = $("#fTitle").value.trim();
        const author = $("#fAuthor").value.trim();
        const steps = collectSteps();
        if (!title || !author) {
            toast("タイトルと名前を入力してください");
            return;
        }
        if (steps.length === 0) {
            toast("ステップを1つ以上入力してください");
            return;
        }
        const tags = $("#fTags").value
            .split(",")
            .map((t) => t.trim())
            .filter(Boolean)
            .slice(0, 6);

        if (state.editingId) {
            const r = routines.find((x) => x.id === state.editingId);
            Object.assign(r, {
                title,
                author,
                type: $("#fType").value,
                description: $("#fDesc").value.trim(),
                tags,
                steps
            });
            saveRoutines();
            toast("ルーティーンを更新しました");
            renderDetail(r.id);
        } else {
            const r = {
                id: "u-" + Date.now().toString(36),
                title,
                author,
                type: $("#fType").value,
                description: $("#fDesc").value.trim(),
                tags,
                steps,
                likes: 0,
                own: true,
                createdAt: Date.now()
            };
            routines.unshift(r);
            saveRoutines();
            toast("ルーティーンを投稿しました 🎉");
            setView("feed");
        }
        resetForm();
    }

    function deleteRoutine(id) {
        if (!confirm("このルーティーンを削除しますか？")) return;
        routines = routines.filter((r) => r.id !== id);
        likedIds.delete(id);
        saveRoutines();
        saveLikes();
        toast("削除しました");
        setView("mine");
    }

    /* ---------- Events ---------- */
    function init() {
        // nav
        $$(".nav-btn").forEach((b) =>
            b.addEventListener("click", () => {
                if (b.dataset.view === "create") resetForm();
                setView(b.dataset.view);
            })
        );
        $("#goHome").addEventListener("click", (e) => {
            e.preventDefault();
            setView("feed");
        });

        // filters
        $("#filterTabs").addEventListener("click", (e) => {
            const tab = e.target.closest(".filter-tab");
            if (!tab) return;
            state.filter = tab.dataset.filter;
            $$(".filter-tab").forEach((t) => t.classList.toggle("active", t === tab));
            renderFeed();
        });
        $("#searchInput").addEventListener("input", (e) => {
            state.search = e.target.value;
            renderFeed();
        });
        $("#sortSelect").addEventListener("change", (e) => {
            state.sort = e.target.value;
            renderFeed();
        });

        // delegated clicks: cards + like buttons (feed & mine)
        document.addEventListener("click", (e) => {
            const likeBtn = e.target.closest("[data-like]");
            if (likeBtn) {
                e.stopPropagation();
                toggleLike(likeBtn.dataset.like);
                return;
            }
            const editBtn = e.target.closest("[data-edit]");
            if (editBtn) {
                openEdit(editBtn.dataset.edit);
                return;
            }
            const delBtn = e.target.closest("[data-delete]");
            if (delBtn) {
                deleteRoutine(delBtn.dataset.delete);
                return;
            }
            const card = e.target.closest(".card");
            if (card && card.dataset.id) renderDetail(card.dataset.id);
        });

        // form
        $("#addStep").addEventListener("click", () => makeStepRow());
        $("#routineForm").addEventListener("submit", handleSubmit);
        $("#cancelForm").addEventListener("click", () => {
            resetForm();
            setView("feed");
        });
        $("#backFromDetail").addEventListener("click", () => setView("feed"));

        resetForm();
        setView("feed");
    }

    document.addEventListener("DOMContentLoaded", init);
})();
