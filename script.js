/* どうぶつ変身カメラ
 * - カメラ映像から顔を検出し、表情・顔のかたちから「似ている動物」を判定
 * - 変顔（口を大きく開ける／びっくり顔）を検知すると自動で動物に変身
 * - 「変身する」ボタンで“似てる動物”にランダム変身
 * - すべて端末内（ブラウザ内）で処理。映像は外部送信されません。
 */
(() => {
    'use strict';

    // ====== 動物の定義 ======
    // 描画はすべて「顔ローカル座標」(1単位 = 両目間の距離) で行う。
    // y+ は あご方向（下）、x+ は 右目方向。center=(0,0)、目は(±0.5,0)あたり。
    const ANIMALS = {
        dog:     { name: 'イヌ',   emoji: '🐶', ear: 'floppy', earColor: '#8a5a2b', earInner: '#c89b6b', nose: 'dog',  noseColor: '#3a2a20', whiskers: false, cheeks: null,        comment: '人なつっこくて元気いっぱい！' },
        cat:     { name: 'ネコ',   emoji: '🐱', ear: 'pointed', earColor: '#9b9b9b', earInner: '#ffb6c1', nose: 'cat',  noseColor: '#ff9aa2', whiskers: true,  cheeks: null,        comment: 'マイペースでかわいい！' },
        rabbit:  { name: 'ウサギ', emoji: '🐰', ear: 'long',   earColor: '#f3eaea', earInner: '#ffc0cb', nose: 'cat',  noseColor: '#ff8fa3', whiskers: true,  cheeks: null,        comment: 'ぴょんぴょん甘えんぼ！' },
        bear:    { name: 'クマ',   emoji: '🐻', ear: 'round',  earColor: '#7a5230', earInner: '#a9784f', nose: 'dog',  noseColor: '#2e211a', whiskers: false, cheeks: null,        comment: 'おっとりしてて頼れる！' },
        fox:     { name: 'キツネ', emoji: '🦊', ear: 'pointed', earColor: '#e8702a', earInner: '#fff3e6', nose: 'dog',  noseColor: '#2e211a', whiskers: true,  cheeks: '#fff3e6',   comment: 'かしこくてクール！' },
        pig:     { name: 'ブタ',   emoji: '🐷', ear: 'round',  earColor: '#f7b8c8', earInner: '#ff9ab0', nose: 'pig',  noseColor: '#f08aa0', whiskers: false, cheeks: '#ffd0dc',   comment: 'ふくふく癒し系！' },
        panda:   { name: 'パンダ', emoji: '🐼', ear: 'round',  earColor: '#222',    earInner: '#444',    nose: 'dog',  noseColor: '#111',    whiskers: false, cheeks: null, patch: true, comment: 'のんびりマイペース！' },
        lion:    { name: 'ライオン', emoji: '🦁', ear: 'round', earColor: '#caa15a', earInner: '#e0c089', nose: 'dog',  noseColor: '#3a2a20', whiskers: false, cheeks: null, mane: true,  comment: '堂々として頼もしい！' },
        hamster: { name: 'ハムスター', emoji: '🐹', ear: 'round', earColor: '#d8a36a', earInner: '#f3d3ad', nose: 'cat', noseColor: '#ff9aa2', whiskers: true,  cheeks: '#ffd9c9',   comment: 'ちっちゃくて愛されキャラ！' },
    };
    const ANIMAL_KEYS = Object.keys(ANIMALS);

    const MODEL_URL = 'https://cdn.jsdelivr.net/npm/@vladmandic/face-api@1.7.13/model';

    // ====== DOM ======
    const $ = (id) => document.getElementById(id);
    const startScreen = $('startScreen');
    const startBtn = $('startBtn');
    const stage = $('stage');
    const videoWrap = $('videoWrap');
    const video = $('video');
    const overlay = $('overlay');
    const octx = overlay.getContext('2d');
    const loading = $('loading');
    const flash = $('flash');
    const animalBadge = $('animalBadge');
    const expressionLabel = $('expressionLabel');
    const modeLabel = $('modeLabel');
    const autoBtn = $('autoBtn');
    const transformBtn = $('transformBtn');
    const shutterBtn = $('shutterBtn');
    const resetBtn = $('resetBtn');
    const flipBtn = $('flipBtn');
    const resultScreen = $('resultScreen');
    const resultImg = $('resultImg');
    const resultCaption = $('resultCaption');
    const downloadBtn = $('downloadBtn');
    const retakeBtn = $('retakeBtn');

    // ====== 状態 ======
    let stream = null;
    let facingMode = 'user';
    let faceApiReady = false;
    let detecting = false;
    let lastAnchors = null;       // 直近の顔位置
    let lastExpression = '-';
    let currentAnimal = null;     // 表示中の動物キー（null = 素顔）
    let autoMode = true;
    let neutralSince = Date.now();
    let lastAutoTransform = 0;

    // ====== カメラ起動 ======
    startBtn.addEventListener('click', startApp);

    async function startApp() {
        try {
            await initCamera();
        } catch (e) {
            alert('カメラを起動できませんでした。カメラの使用を許可してください。\n' + e.message);
            return;
        }
        startScreen.hidden = true;
        stage.hidden = false;
        loadModels();
        loop();
    }

    async function initCamera() {
        if (stream) stream.getTracks().forEach((t) => t.stop());
        stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode, width: { ideal: 1280 }, height: { ideal: 960 } },
            audio: false,
        });
        video.srcObject = stream;
        videoWrap.classList.toggle('mirror', facingMode === 'user');
        await new Promise((res) => {
            if (video.readyState >= 2) return res();
            video.onloadedmetadata = () => res();
        });
        await video.play();
        overlay.width = video.videoWidth;
        overlay.height = video.videoHeight;
    }

    async function loadModels() {
        if (typeof faceapi === 'undefined') {
            loading.textContent = '⚠️ 顔認識ライブラリを読み込めませんでした（オフライン？）。ボタンでの変身は使えます。';
            setTimeout(() => (loading.hidden = true), 4000);
            return;
        }
        try {
            await faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URL);
            await faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URL);
            await faceapi.nets.faceExpressionNet.loadFromUri(MODEL_URL);
            faceApiReady = true;
            loading.hidden = true;
        } catch (e) {
            faceApiReady = false;
            loading.textContent = '⚠️ 顔認識モデルを読み込めませんでした。ボタンでの変身は使えます。';
            setTimeout(() => (loading.hidden = true), 4000);
        }
    }

    // ====== メインループ ======
    async function loop() {
        await detect();
        render();
        // 顔検出はやや重いので間隔をあける
        setTimeout(loop, faceApiReady ? 110 : 300);
    }

    async function detect() {
        if (!faceApiReady || detecting || video.paused || video.videoWidth === 0) return;
        detecting = true;
        try {
            const opts = new faceapi.TinyFaceDetectorOptions({ inputSize: 320, scoreThreshold: 0.4 });
            const res = await faceapi
                .detectSingleFace(video, opts)
                .withFaceLandmarks()
                .withFaceExpressions();

            if (res) {
                const lm = res.landmarks.positions;
                lastAnchors = computeAnchors(lm);
                handleExpression(res.expressions, lm);
            } else {
                lastAnchors = null;
                lastExpression = '顔が見つからないよ';
                updateLabels();
            }
        } catch (_) {
            /* 検出失敗時は無視 */
        } finally {
            detecting = false;
        }
    }

    // 表情判定 ＋ 変顔オート変身
    function handleExpression(expr, lm) {
        // 最も強い表情
        let top = 'neutral', topVal = 0;
        for (const k in expr) {
            if (expr[k] > topVal) { topVal = expr[k]; top = k; }
        }
        const jp = {
            neutral: '真顔', happy: '笑顔😄', sad: '悲しい😢',
            angry: '怒り😠', fearful: 'こわい😨', disgusted: 'うげっ', surprised: 'びっくり😲',
        };
        lastExpression = jp[top] || top;

        // 変顔 = 口を大きく開ける or びっくり顔
        const mouthOpen = mouthOpenRatio(lm);
        const funny = mouthOpen > 0.45 || (expr.surprised || 0) > 0.6;

        if (funny) lastExpression = '変顔だ！😝';
        else if (mouthOpen < 0.25 && (expr.surprised || 0) < 0.3) {
            neutralSince = neutralSince || Date.now();
        }

        const now = Date.now();
        if (funny && autoMode && !currentAnimal && now - lastAutoTransform > 1200) {
            // 変顔したら、表情と顔のかたちに合った動物へ自動変身
            currentAnimal = pickAnimal(expr, lm, true);
            lastAutoTransform = now;
            showBadge(currentAnimal, true);
        }
        // 真顔に戻ったら次の変顔トリガーを許可
        if (!funny && mouthOpen < 0.25) {
            // currentAnimal は手動リセットするまで保持
        }
        updateLabels();
    }

    function updateLabels() {
        expressionLabel.textContent = '表情: ' + lastExpression;
        modeLabel.textContent = 'モード: ' + (autoMode ? '自動(変顔で変身)' : '手動');
    }

    // ====== 描画 ======
    function render() {
        octx.clearRect(0, 0, overlay.width, overlay.height);
        if (!currentAnimal || !lastAnchors) return;
        drawAnimal(octx, ANIMALS[currentAnimal], lastAnchors);
    }

    // ====== ボタン操作 ======
    autoBtn.addEventListener('click', () => {
        autoMode = !autoMode;
        autoBtn.textContent = '😜 自動変身: ' + (autoMode ? 'ON' : 'OFF');
        updateLabels();
    });

    transformBtn.addEventListener('click', () => {
        // 似てる動物に（ランダム要素ありで）変身
        let expr = null, lm = null;
        // 直近の検出結果がなくても、似てる判定は anchors ベースで近似
        currentAnimal = pickAnimal(expr, lastLandmarks(), true);
        showBadge(currentAnimal, false);
        if (!lastAnchors) {
            // 顔未検出時は画面中央を顔とみなす
            lastAnchors = centerAnchors();
        }
        render();
    });

    resetBtn.addEventListener('click', () => {
        currentAnimal = null;
        animalBadge.hidden = true;
        render();
    });

    flipBtn.addEventListener('click', async () => {
        facingMode = facingMode === 'user' ? 'environment' : 'user';
        try { await initCamera(); } catch (e) { /* 背面が無い端末など */ }
    });

    shutterBtn.addEventListener('click', capture);

    // ====== 撮影 ======
    function capture() {
        flash.classList.remove('fire');
        void flash.offsetWidth;
        flash.classList.add('fire');

        const w = video.videoWidth;
        const h = video.videoHeight;
        const cap = document.createElement('canvas');
        cap.width = w;
        cap.height = h;
        const cctx = cap.getContext('2d');

        const mirror = videoWrap.classList.contains('mirror');
        cctx.save();
        if (mirror) { cctx.translate(w, 0); cctx.scale(-1, 1); }
        cctx.drawImage(video, 0, 0, w, h);
        cctx.drawImage(overlay, 0, 0, w, h);
        cctx.restore();

        // 下部にキャプション
        if (currentAnimal) {
            const a = ANIMALS[currentAnimal];
            const label = `${a.emoji} あなたは「${a.name}」タイプ！`;
            drawCaption(cctx, w, h, label);
            resultCaption.textContent = `${label} ${a.comment}`;
        } else {
            resultCaption.textContent = 'いい表情！📸';
        }

        const dataUrl = cap.toDataURL('image/png');
        resultImg.src = dataUrl;
        downloadBtn.href = dataUrl;

        stage.hidden = true;
        resultScreen.hidden = false;
    }

    function drawCaption(ctx, w, h, text) {
        const pad = Math.round(w * 0.03);
        const fontSize = Math.round(w * 0.05);
        ctx.font = `bold ${fontSize}px sans-serif`;
        ctx.textBaseline = 'middle';
        const tw = ctx.measureText(text).width;
        const boxH = fontSize * 1.8;
        const boxW = tw + pad * 2;
        const x = (w - boxW) / 2;
        const y = h - boxH - pad;
        ctx.fillStyle = 'rgba(0,0,0,0.55)';
        roundRect(ctx, x, y, boxW, boxH, boxH / 2);
        ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.textAlign = 'center';
        ctx.fillText(text, w / 2, y + boxH / 2);
    }

    retakeBtn.addEventListener('click', () => {
        resultScreen.hidden = true;
        stage.hidden = false;
    });

    // ====== 似てる動物の判定 ======
    // 表情(expr)と顔のかたち(landmarks)からスコアリング。randomize=true で毎回少し変化。
    function pickAnimal(expr, lm, randomize) {
        const score = {};
        ANIMAL_KEYS.forEach((k) => (score[k] = 1));

        // 顔のかたち
        const shape = lm ? faceShape(lm) : null;
        if (shape) {
            if (shape.ratio > 0.95) { score.pig += 2.2; score.bear += 1.8; score.panda += 1.6; score.hamster += 1.4; }
            if (shape.ratio < 0.82) { score.fox += 2.2; score.rabbit += 1.6; score.cat += 1.2; }
            if (shape.cheeky > 0.0) { score.hamster += shape.cheeky * 2; score.pig += shape.cheeky; }
            if (shape.bigEyes) { score.cat += 1.5; score.rabbit += 1.2; score.hamster += 1.0; }
        }

        // 表情
        if (expr) {
            if ((expr.happy || 0) > 0.4) { score.dog += 3; }
            if ((expr.surprised || 0) > 0.4) { score.rabbit += 3; score.fox += 1.5; }
            if ((expr.angry || 0) > 0.4) { score.lion += 3; score.bear += 2; }
            if ((expr.neutral || 0) > 0.5) { score.cat += 2; score.panda += 1.6; }
            if ((expr.sad || 0) > 0.4) { score.panda += 1.5; score.rabbit += 1.2; }
        }

        if (randomize) {
            ANIMAL_KEYS.forEach((k) => (score[k] += Math.random() * 2.2));
        }

        // 最大スコアの動物
        let best = ANIMAL_KEYS[0], bestVal = -Infinity;
        ANIMAL_KEYS.forEach((k) => {
            if (score[k] > bestVal) { bestVal = score[k]; best = k; }
        });
        return best;
    }

    function showBadge(key, auto) {
        const a = ANIMALS[key];
        animalBadge.textContent = `${a.emoji} ${auto ? '変顔チェンジ！' : ''}「${a.name}」に変身！`;
        animalBadge.hidden = false;
        animalBadge.style.animation = 'none';
        void animalBadge.offsetWidth;
        animalBadge.style.animation = '';
    }

    // ====== ランドマーク → 顔アンカー ======
    function avg(lm, from, to) {
        let x = 0, y = 0, n = 0;
        for (let i = from; i <= to; i++) { x += lm[i].x; y += lm[i].y; n++; }
        return { x: x / n, y: y / n };
    }
    const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

    function computeAnchors(lm) {
        const eyeR = avg(lm, 36, 41); // 被写体の右目
        const eyeL = avg(lm, 42, 47); // 被写体の左目
        const center = { x: (eyeR.x + eyeL.x) / 2, y: (eyeR.y + eyeL.y) / 2 };
        const s = dist(eyeR, eyeL) || 1;
        const angle = Math.atan2(eyeL.y - eyeR.y, eyeL.x - eyeR.x);
        return { center, s, angle, lm };
    }

    function centerAnchors() {
        const w = overlay.width, h = overlay.height;
        return { center: { x: w / 2, y: h * 0.42 }, s: w * 0.18, angle: 0, lm: null };
    }

    function lastLandmarks() {
        return lastAnchors && lastAnchors.lm ? lastAnchors.lm : null;
    }

    // 口の開き具合（縦/横）
    function mouthOpenRatio(lm) {
        const top = lm[62], bottom = lm[66];
        const left = lm[48], right = lm[54];
        const width = dist(left, right) || 1;
        return dist(top, bottom) / width;
    }

    // 顔のかたち特徴
    function faceShape(lm) {
        const faceW = dist(lm[0], lm[16]);
        const brow = { x: (lm[19].x + lm[24].x) / 2, y: (lm[19].y + lm[24].y) / 2 };
        const faceH = dist(brow, lm[8]) || 1;
        const eyeR = avg(lm, 36, 41), eyeL = avg(lm, 42, 47);
        const eyeOpen = (dist(lm[37], lm[41]) + dist(lm[43], lm[47])) / 2;
        const eyeW = (dist(lm[36], lm[39]) + dist(lm[42], lm[45])) / 2 || 1;
        // ほお幅（あご近くの幅 / 上部の幅）→ ふっくら度
        const lower = dist(lm[4], lm[12]);
        const upper = dist(lm[1], lm[15]) || 1;
        return {
            ratio: faceW / faceH,
            bigEyes: eyeOpen / eyeW > 0.35,
            cheeky: Math.max(0, lower / upper - 0.78),
        };
    }

    // ====== 動物描画（顔ローカル座標で描画） ======
    function drawAnimal(ctx, cfg, anchors) {
        const { center, s, angle } = anchors;
        ctx.save();
        ctx.translate(center.x, center.y);
        ctx.rotate(angle);
        ctx.scale(s, s); // 1単位 = 両目間距離

        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        if (cfg.mane) drawMane(ctx);
        drawEars(ctx, cfg);
        if (cfg.patch) drawPandaPatches(ctx);
        if (cfg.cheeks) drawCheeks(ctx, cfg.cheeks);
        drawNose(ctx, cfg);
        if (cfg.whiskers) drawWhiskers(ctx);

        ctx.restore();
    }

    function drawEars(ctx, cfg) {
        const baseY = -1.0;     // 額より少し上
        const spread = 1.05;    // 中心からの左右距離
        drawOneEar(ctx, -spread, baseY, -1, cfg);
        drawOneEar(ctx, spread, baseY, 1, cfg);
    }

    function drawOneEar(ctx, x, y, side, cfg) {
        ctx.fillStyle = cfg.earColor;
        if (cfg.ear === 'pointed') {
            ctx.beginPath();
            ctx.moveTo(x - 0.5, y + 0.3);
            ctx.lineTo(x + 0.5, y + 0.3);
            ctx.lineTo(x + side * 0.45, y - 1.0);
            ctx.closePath();
            ctx.fill();
            ctx.fillStyle = cfg.earInner;
            ctx.beginPath();
            ctx.moveTo(x - 0.22, y + 0.15);
            ctx.lineTo(x + 0.22, y + 0.15);
            ctx.lineTo(x + side * 0.28, y - 0.6);
            ctx.closePath();
            ctx.fill();
        } else if (cfg.ear === 'long') {
            // ウサギの長い耳
            ctx.save();
            ctx.translate(x, y);
            ctx.rotate(side * 0.18);
            ctx.fillStyle = cfg.earColor;
            ellipse(ctx, 0, -0.95, 0.32, 1.25);
            ctx.fill();
            ctx.fillStyle = cfg.earInner;
            ellipse(ctx, 0, -0.95, 0.16, 1.0);
            ctx.fill();
            ctx.restore();
        } else if (cfg.ear === 'floppy') {
            // イヌの垂れ耳
            ctx.fillStyle = cfg.earColor;
            ctx.save();
            ctx.translate(x * 1.15, y + 0.2);
            ctx.rotate(side * 0.25);
            ellipse(ctx, 0, 0.35, 0.42, 0.85);
            ctx.fill();
            ctx.restore();
        } else {
            // 丸い耳（クマ・パンダ・ブタ・ライオン・ハムスター）
            ctx.fillStyle = cfg.earColor;
            circle(ctx, x, y - 0.1, 0.55);
            ctx.fill();
            ctx.fillStyle = cfg.earInner;
            circle(ctx, x, y - 0.1, 0.3);
            ctx.fill();
        }
    }

    function drawMane(ctx) {
        ctx.fillStyle = '#a4732e';
        const spikes = 22;
        const r1 = 1.7, r2 = 2.35;
        ctx.beginPath();
        for (let i = 0; i < spikes * 2; i++) {
            const ang = (Math.PI * i) / spikes;
            const r = i % 2 === 0 ? r2 : r1;
            const px = Math.cos(ang - Math.PI / 2) * r * 1.1;
            const py = Math.sin(ang - Math.PI / 2) * r * 1.25 + 0.4;
            if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
    }

    function drawPandaPatches(ctx) {
        ctx.fillStyle = '#1c1c1c';
        ctx.save();
        ctx.rotate(-0.2); ellipse(ctx, -0.55, 0.05, 0.42, 0.5); ctx.fill();
        ctx.restore();
        ctx.save();
        ctx.rotate(0.2); ellipse(ctx, 0.55, 0.05, 0.42, 0.5); ctx.fill();
        ctx.restore();
    }

    function drawCheeks(ctx, color) {
        ctx.fillStyle = color;
        ctx.globalAlpha = 0.85;
        ellipse(ctx, -0.85, 0.85, 0.5, 0.42);
        ctx.fill();
        ellipse(ctx, 0.85, 0.85, 0.5, 0.42);
        ctx.fill();
        ctx.globalAlpha = 1;
    }

    function drawNose(ctx, cfg) {
        const ny = 0.95;
        if (cfg.nose === 'pig') {
            ctx.fillStyle = cfg.noseColor;
            ellipse(ctx, 0, ny, 0.4, 0.3);
            ctx.fill();
            ctx.fillStyle = '#b85f74';
            circle(ctx, -0.15, ny, 0.08); ctx.fill();
            circle(ctx, 0.15, ny, 0.08); ctx.fill();
        } else if (cfg.nose === 'cat') {
            ctx.fillStyle = cfg.noseColor;
            ctx.beginPath();
            ctx.moveTo(-0.14, ny - 0.06);
            ctx.lineTo(0.14, ny - 0.06);
            ctx.lineTo(0, ny + 0.14);
            ctx.closePath();
            ctx.fill();
        } else {
            // イヌ・クマ系の丸い鼻
            ctx.fillStyle = cfg.noseColor;
            ellipse(ctx, 0, ny, 0.2, 0.16);
            ctx.fill();
        }
    }

    function drawWhiskers(ctx) {
        ctx.strokeStyle = 'rgba(255,255,255,0.85)';
        ctx.lineWidth = 0.035;
        const ny = 0.95;
        for (const side of [-1, 1]) {
            for (const dy of [-0.15, 0, 0.15]) {
                ctx.beginPath();
                ctx.moveTo(side * 0.25, ny + dy * 0.5);
                ctx.lineTo(side * 1.1, ny + dy);
                ctx.stroke();
            }
        }
    }

    // ====== 図形ヘルパー ======
    function circle(ctx, x, y, r) {
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
    }
    function ellipse(ctx, x, y, rx, ry) {
        ctx.beginPath();
        ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    }
    function roundRect(ctx, x, y, w, h, r) {
        ctx.beginPath();
        ctx.moveTo(x + r, y);
        ctx.arcTo(x + w, y, x + w, y + h, r);
        ctx.arcTo(x + w, y + h, x, y + h, r);
        ctx.arcTo(x, y + h, x, y, r);
        ctx.arcTo(x, y, x + w, y, r);
        ctx.closePath();
    }

    updateLabels();
})();
