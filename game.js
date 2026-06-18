import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

/* =========================================================
   箱庭かくれんぼ  -  3D Hide & Seek
   - 隠れる役（仲間たち）と探す役（探偵くん）に分かれてかくれんぼ。
   - プレイヤーは探偵くんとしてカメラを回し、箱庭に隠れた
     仲間をクリックして見つけ出す。
   ========================================================= */

const WORLD = 30;          // 箱庭の一辺（おおよそ）
const HALF = WORLD / 2;

let renderer, scene, camera, controls, raycaster;
const pointer = new THREE.Vector2();

let hiders = [];           // 隠れている仲間たち
let hideSpots = [];        // 隠れられる場所（オブジェクトの裏）
let seeker;                // 探す役のマスコット
const clock = new THREE.Clock();

const game = {
  state: "menu",           // menu | playing | over
  total: 0,
  found: 0,
  timeLeft: 0,
  hintReady: true,
  config: { hiders: 3, time: 70 },
};

let timerId = null;

/* ---------- DOM ---------- */
const $ = (id) => document.getElementById(id);
const ui = {
  menu: $("menu"),
  result: $("result"),
  hud: $("hud"),
  remaining: $("remaining"),
  timer: $("timer"),
  toast: $("toast"),
  hintBtn: $("hintBtn"),
  startBtn: $("startBtn"),
  againBtn: $("againBtn"),
  difficulty: $("difficulty"),
  resultTitle: $("resultTitle"),
  resultText: $("resultText"),
};

/* =========================================================
   初期化
   ========================================================= */
init();

function init() {
  const canvas = $("scene");
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x87ceeb);
  scene.fog = new THREE.Fog(0x87ceeb, 60, 110);

  camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.1, 500);
  camera.position.set(0, 28, 38);

  controls = new OrbitControls(camera, canvas);
  controls.target.set(0, 2, 0);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.minDistance = 12;
  controls.maxDistance = 70;
  controls.maxPolarAngle = Math.PI / 2.15;   // 地面より下にもぐらない
  controls.autoRotate = true;                // メニュー中はゆっくり回す
  controls.autoRotateSpeed = 0.6;

  raycaster = new THREE.Raycaster();

  buildLights();
  buildDiorama();
  seeker = buildSeeker();
  seeker.position.set(0, 0, 0);
  scene.add(seeker);

  bindEvents();
  animate();
}

/* =========================================================
   ライティング
   ========================================================= */
function buildLights() {
  scene.add(new THREE.HemisphereLight(0xbfe3ff, 0x4a7a3a, 0.9));

  const sun = new THREE.DirectionalLight(0xfff4d6, 1.6);
  sun.position.set(18, 34, 14);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const s = 28;
  sun.shadow.camera.left = -s;
  sun.shadow.camera.right = s;
  sun.shadow.camera.top = s;
  sun.shadow.camera.bottom = -s;
  sun.shadow.camera.far = 90;
  sun.shadow.bias = -0.0004;
  scene.add(sun);
}

/* =========================================================
   箱庭づくり
   ========================================================= */
function buildDiorama() {
  // 箱庭の木箱（土台）
  const soil = new THREE.Mesh(
    new THREE.BoxGeometry(WORLD + 4, 4, WORLD + 4),
    new THREE.MeshStandardMaterial({ color: 0x8b5a2b })
  );
  soil.position.y = -2;
  soil.receiveShadow = true;
  scene.add(soil);

  // 芝生
  const grass = new THREE.Mesh(
    new THREE.BoxGeometry(WORLD, 0.6, WORLD),
    new THREE.MeshStandardMaterial({ color: 0x7cbb4f })
  );
  grass.position.y = 0.3;
  grass.receiveShadow = true;
  scene.add(grass);

  // 小道（十字）
  const pathMat = new THREE.MeshStandardMaterial({ color: 0xd9c79a });
  for (const rot of [0, Math.PI / 2]) {
    const path = new THREE.Mesh(new THREE.BoxGeometry(WORLD, 0.05, 3), pathMat);
    path.position.y = 0.62;
    path.rotation.y = rot;
    path.receiveShadow = true;
    scene.add(path);
  }

  // 池
  const pond = new THREE.Mesh(
    new THREE.CircleGeometry(3.2, 32),
    new THREE.MeshStandardMaterial({ color: 0x4ea8de, metalness: 0.3, roughness: 0.2 })
  );
  pond.rotation.x = -Math.PI / 2;
  pond.position.set(-9, 0.63, 9);
  pond.receiveShadow = true;
  scene.add(pond);

  buildFence();

  // 箱庭にオブジェクトを散りばめる（=隠れ場所）
  scatterProps();
}

function buildFence() {
  const mat = new THREE.MeshStandardMaterial({ color: 0xb07d4f });
  const postGeo = new THREE.BoxGeometry(0.5, 2, 0.5);
  const railGeo = new THREE.BoxGeometry(WORLD, 0.3, 0.25);
  const fence = new THREE.Group();

  for (let i = -HALF; i <= HALF; i += 2.5) {
    for (const [x, z] of [[i, -HALF], [i, HALF], [-HALF, i], [HALF, i]]) {
      const post = new THREE.Mesh(postGeo, mat);
      post.position.set(x, 1.2, z);
      post.castShadow = true;
      fence.add(post);
    }
  }
  for (const [z, rot] of [[-HALF, 0], [HALF, 0]]) {
    const rail = new THREE.Mesh(railGeo, mat);
    rail.position.set(0, 1.6, z);
    fence.add(rail);
  }
  for (const x of [-HALF, HALF]) {
    const rail = new THREE.Mesh(railGeo, mat);
    rail.position.set(x, 1.6, 0);
    rail.rotation.y = Math.PI / 2;
    fence.add(rail);
  }
  scene.add(fence);
}

/* オブジェクトを置きつつ、その「裏側」を隠れ場所として記録 */
function scatterProps() {
  const place = (mesh, x, z, hideRadius) => {
    mesh.position.set(x, mesh.position.y, z);
    mesh.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    scene.add(mesh);
    if (hideRadius) {
      // 箱庭の中心から見て、オブジェクトの「奥側」を隠れ場所にする
      const dir = new THREE.Vector2(x, z).normalize();
      hideSpots.push({
        x: x + dir.x * hideRadius,
        z: z + dir.y * hideRadius,
        // 仲間が「のぞき見る」基準方向（中心向き）
        faceAngle: Math.atan2(-dir.x, -dir.y),
      });
    }
  };

  const layout = [
    ["tree", -10, -8], ["tree", 8, -11], ["tree", 12, 7], ["tree", -12, 11],
    ["tree", 4, 12], ["tree", -7, 4],
    ["house", -9, -2], ["house", 10, -3],
    ["rock", 6, -6], ["rock", -4, 9], ["rock", 13, 12],
    ["bush", 2, -10], ["bush", -13, 2], ["bush", 9, 3], ["bush", -3, -6],
    ["haystack", 5, 8], ["haystack", -11, -11],
  ];

  for (const [type, x, z] of layout) {
    let mesh, r;
    if (type === "tree") { mesh = makeTree(); r = 1.6; }
    else if (type === "house") { mesh = makeHouse(); r = 3.4; }
    else if (type === "rock") { mesh = makeRock(); r = 1.8; }
    else if (type === "bush") { mesh = makeBush(); r = 1.6; }
    else { mesh = makeHaystack(); r = 1.8; }
    place(mesh, x, z, r);
  }
}

/* ---------- プロップ生成 ---------- */
function makeTree() {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.45, 0.6, 3, 8),
    new THREE.MeshStandardMaterial({ color: 0x7a5230 })
  );
  trunk.position.y = 1.5;
  g.add(trunk);
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x2f9e44 });
  for (const [y, r] of [[3.6, 2.2], [4.8, 1.7], [5.8, 1.1]]) {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(r, 1.8, 10), leafMat);
    cone.position.y = y;
    g.add(cone);
  }
  return g;
}

function makeHouse() {
  const g = new THREE.Group();
  const colors = [0xfad2cf, 0xfff3b0, 0xcde7ff, 0xe6ccff];
  const base = new THREE.Mesh(
    new THREE.BoxGeometry(4, 3, 4),
    new THREE.MeshStandardMaterial({ color: colors[(Math.random() * colors.length) | 0] })
  );
  base.position.y = 1.5;
  g.add(base);
  const roof = new THREE.Mesh(
    new THREE.ConeGeometry(3.3, 2.2, 4),
    new THREE.MeshStandardMaterial({ color: 0xc1121f })
  );
  roof.position.y = 4.1;
  roof.rotation.y = Math.PI / 4;
  g.add(roof);
  const door = new THREE.Mesh(
    new THREE.BoxGeometry(1, 1.6, 0.1),
    new THREE.MeshStandardMaterial({ color: 0x6f4518 })
  );
  door.position.set(0, 0.8, 2.01);
  g.add(door);
  return g;
}

function makeRock() {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: 0x9aa0a6, flatShading: true });
  const main = new THREE.Mesh(new THREE.DodecahedronGeometry(1.5), mat);
  main.position.y = 1;
  main.rotation.set(Math.random(), Math.random(), Math.random());
  g.add(main);
  const small = new THREE.Mesh(new THREE.DodecahedronGeometry(0.8), mat);
  small.position.set(1.3, 0.5, 0.4);
  g.add(small);
  return g;
}

function makeBush() {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: 0x40923c, flatShading: true });
  for (const [x, y, z, r] of [[0, 1, 0, 1.5], [1.2, 0.8, 0.3, 1], [-1, 0.9, -0.4, 1.1]]) {
    const s = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 0), mat);
    s.position.set(x, y, z);
    g.add(s);
  }
  return g;
}

function makeHaystack() {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: 0xe3c565 });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.7, 2.4, 14), mat);
  body.position.y = 1.2;
  g.add(body);
  const top = new THREE.Mesh(new THREE.ConeGeometry(1.7, 1.2, 14), mat);
  top.position.y = 3;
  g.add(top);
  return g;
}

/* =========================================================
   キャラクター
   ========================================================= */
const HIDER_COLORS = [0xef476f, 0xffd166, 0x06d6a0, 0x118ab2, 0x9b5de5, 0xf15bb5, 0xff8c42];

function makeCharacter({ bodyColor, hatColor = null, isSeeker = false }) {
  const g = new THREE.Group();
  const skin = 0xffd8b1;

  // 体
  const body = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.55, 0.9, 6, 12),
    new THREE.MeshStandardMaterial({ color: bodyColor })
  );
  body.position.y = 1.1;
  g.add(body);

  // 頭
  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.5, 16, 16),
    new THREE.MeshStandardMaterial({ color: skin })
  );
  head.position.y = 2.15;
  g.add(head);

  // 目
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x222222 });
  for (const dx of [-0.18, 0.18]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), eyeMat);
    eye.position.set(dx, 2.22, 0.44);
    g.add(eye);
  }

  // 腕
  const armMat = new THREE.MeshStandardMaterial({ color: bodyColor });
  for (const dx of [-0.62, 0.62]) {
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.7, 4, 8), armMat);
    arm.position.set(dx, 1.15, 0);
    g.add(arm);
  }

  // 帽子（探偵 or 隠れる役の目印）
  if (hatColor !== null) {
    const brim = new THREE.Mesh(
      new THREE.CylinderGeometry(0.7, 0.7, 0.08, 16),
      new THREE.MeshStandardMaterial({ color: hatColor })
    );
    brim.position.y = 2.5;
    g.add(brim);
    const top = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45, 0.45, 0.5, 16),
      new THREE.MeshStandardMaterial({ color: hatColor })
    );
    top.position.y = 2.75;
    g.add(top);
  }

  if (isSeeker) {
    // 探偵くんは虫めがねを持つ
    const glass = new THREE.Group();
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.32, 0.07, 8, 20),
      new THREE.MeshStandardMaterial({ color: 0x444444 })
    );
    const handle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.06, 0.5, 8),
      new THREE.MeshStandardMaterial({ color: 0x6f4518 })
    );
    handle.position.y = -0.45;
    glass.add(ring, handle);
    glass.position.set(0.9, 1.5, 0.5);
    glass.rotation.z = -0.4;
    g.add(glass);
  }

  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; } });
  return g;
}

function buildSeeker() {
  // 探す役：深緑の服＋茶色の探偵帽＋虫めがね
  return makeCharacter({ bodyColor: 0x3a5a40, hatColor: 0x6f4518, isSeeker: true });
}

/* =========================================================
   ラウンド開始：仲間を隠す
   ========================================================= */
function startGame() {
  clearHiders();

  game.total = game.config.hiders;
  game.found = 0;
  game.timeLeft = game.config.time;
  game.hintReady = true;
  game.state = "playing";

  // 隠れ場所をシャッフルして必要数だけ使う
  const spots = [...hideSpots].sort(() => Math.random() - 0.5).slice(0, game.total);

  spots.forEach((spot, i) => {
    const color = HIDER_COLORS[i % HIDER_COLORS.length];
    const c = makeCharacter({ bodyColor: color });
    c.position.set(spot.x, 0, spot.z);
    // 中心（探偵側）に背を向けつつ、ときどき顔をのぞかせる
    c.rotation.y = spot.faceAngle + Math.PI;
    c.userData = {
      found: false,
      baseY: 0,
      phase: Math.random() * Math.PI * 2,
      peekAngle: spot.faceAngle,
      hideAngle: spot.faceAngle + Math.PI,
    };
    scene.add(c);
    hiders.push(c);
  });

  // UI
  controls.autoRotate = false;
  ui.menu.classList.add("hidden");
  ui.result.classList.add("hidden");
  ui.hud.classList.remove("hidden");
  ui.hintBtn.disabled = false;
  updateHUD();

  // カメラを箱庭にぐっと寄せる
  controls.target.set(0, 2, 0);
  camera.position.set(0, 16, 26);

  startTimer();
  showToast("仲間を見つけ出せ！🔍");
}

function clearHiders() {
  for (const h of hiders) scene.remove(h);
  hiders = [];
}

function startTimer() {
  stopTimer();
  timerId = setInterval(() => {
    game.timeLeft--;
    updateHUD();
    if (game.timeLeft <= 0) endGame(false);
  }, 1000);
}
function stopTimer() {
  if (timerId) clearInterval(timerId);
  timerId = null;
}

function updateHUD() {
  ui.remaining.textContent = game.total - game.found;
  ui.timer.textContent = Math.max(0, game.timeLeft);
  ui.timer.classList.toggle("danger", game.timeLeft <= 10);
}

/* =========================================================
   発見処理（クリック）
   ========================================================= */
function onPointerDown(e) {
  if (game.state !== "playing") return;
  pointerStart = { x: e.clientX, y: e.clientY, moved: false };
}

let pointerStart = null;

function onPointerMove(e) {
  if (!pointerStart) return;
  if (Math.hypot(e.clientX - pointerStart.x, e.clientY - pointerStart.y) > 6) {
    pointerStart.moved = true;
  }
}

function onPointerUp(e) {
  if (game.state !== "playing" || !pointerStart) return;
  const wasDrag = pointerStart.moved;
  pointerStart = null;
  if (wasDrag) return; // カメラ回転とクリック発見を区別

  const rect = renderer.domElement.getBoundingClientRect();
  pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

  raycaster.setFromCamera(pointer, camera);
  const targets = hiders.filter((h) => !h.userData.found);
  const hits = raycaster.intersectObjects(targets, true);

  if (hits.length) {
    let obj = hits[0].object;
    while (obj.parent && !hiders.includes(obj)) obj = obj.parent;
    if (hiders.includes(obj) && !obj.userData.found) findHider(obj);
  }
}

function findHider(h) {
  h.userData.found = true;
  game.found++;
  updateHUD();

  // 発見演出：パッと振り向いてジャンプ
  h.userData.foundTime = clock.getElapsedTime();
  spawnFoundMark(h);
  showToast(pickPraise());

  if (game.found >= game.total) {
    setTimeout(() => endGame(true), 700);
  }
}

const PRAISE = ["みーつけた！", "ナイス発見！👀", "そこにいたか！", "おみごと！✨", "ばっちり！"];
function pickPraise() { return PRAISE[(Math.random() * PRAISE.length) | 0]; }

/* 発見した仲間の頭上に「！」マークを出す */
function spawnFoundMark(h) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#fff";
  ctx.beginPath();
  ctx.arc(64, 64, 56, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#ef476f";
  ctx.font = "bold 96px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("!", 64, 70);

  const tex = new THREE.CanvasTexture(canvas);
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true }));
  sprite.scale.set(1.4, 1.4, 1.4);
  sprite.position.y = 3.4;
  h.add(sprite);
}

/* =========================================================
   ヒント：未発見の仲間1人の位置にリングを光らせる
   ========================================================= */
function useHint() {
  if (game.state !== "playing" || !game.hintReady) return;
  const remaining = hiders.filter((h) => !h.userData.found);
  if (!remaining.length) return;

  game.hintReady = false;
  ui.hintBtn.disabled = true;
  game.timeLeft = Math.max(1, game.timeLeft - 5);
  updateHUD();

  const target = remaining[(Math.random() * remaining.length) | 0];
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(1.4, 2, 32),
    new THREE.MeshBasicMaterial({ color: 0xffd166, transparent: true, side: THREE.DoubleSide })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(target.position.x, 0.7, target.position.z);
  ring.userData.spawn = clock.getElapsedTime();
  scene.add(ring);
  hintRings.push(ring);

  showToast("ピカッ！あの辺にいるよ✨");

  // クールダウン
  setTimeout(() => {
    if (game.state === "playing") {
      game.hintReady = true;
      ui.hintBtn.disabled = false;
    }
  }, 6000);
}
const hintRings = [];

/* =========================================================
   終了
   ========================================================= */
function endGame(win) {
  if (game.state !== "playing") return;
  game.state = "over";
  stopTimer();
  controls.autoRotate = true;

  // 残っている仲間をすべて見せる
  for (const h of hiders) {
    if (!h.userData.found) {
      h.userData.reveal = true;
      h.rotation.y = h.userData.peekAngle;
    }
  }

  ui.hud.classList.add("hidden");
  ui.result.classList.remove("hidden");

  if (win) {
    ui.resultTitle.textContent = "クリア！ 🎉";
    ui.resultText.innerHTML = `${game.total}人ぜんいん発見！<br>のこり時間 <b>${game.timeLeft}秒</b>でクリアしたよ。`;
  } else {
    ui.resultTitle.textContent = "タイムアップ！ ⏰";
    ui.resultText.innerHTML = `発見できたのは <b>${game.found}/${game.total}人</b>。<br>かくれんぼ名人にはもう一歩！`;
  }
}

/* =========================================================
   トースト
   ========================================================= */
let toastTimer = null;
function showToast(msg) {
  ui.toast.textContent = msg;
  ui.toast.classList.remove("hidden");
  requestAnimationFrame(() => ui.toast.classList.add("show"));
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    ui.toast.classList.remove("show");
    setTimeout(() => ui.toast.classList.add("hidden"), 220);
  }, 1100);
}

/* =========================================================
   入力イベント
   ========================================================= */
function bindEvents() {
  const canvas = renderer.domElement;
  canvas.addEventListener("pointerdown", onPointerDown);
  canvas.addEventListener("pointermove", onPointerMove);
  canvas.addEventListener("pointerup", onPointerUp);

  ui.startBtn.addEventListener("click", startGame);
  ui.againBtn.addEventListener("click", () => {
    ui.result.classList.add("hidden");
    ui.menu.classList.remove("hidden");
    game.state = "menu";
    clearHiders();
  });
  ui.hintBtn.addEventListener("click", useHint);

  ui.difficulty.addEventListener("click", (e) => {
    const btn = e.target.closest("button");
    if (!btn) return;
    [...ui.difficulty.children].forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    game.config.hiders = parseInt(btn.dataset.hiders, 10);
    game.config.time = parseInt(btn.dataset.time, 10);
  });

  window.addEventListener("resize", onResize);
}

function onResize() {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
}

/* =========================================================
   メインループ
   ========================================================= */
function animate() {
  requestAnimationFrame(animate);
  const t = clock.getElapsedTime();

  // 探偵くんはカメラの注視点のほうを向いて見回す
  if (seeker) {
    seeker.rotation.y = Math.atan2(
      camera.position.x - seeker.position.x,
      camera.position.z - seeker.position.z
    );
    seeker.position.y = Math.sin(t * 2) * 0.04;
  }

  // 仲間たちのアニメーション
  for (const h of hiders) {
    const d = h.userData;
    if (d.found) {
      // 発見後：飛び上がって振り向き、こちらを向く
      const e = Math.min(1, (t - d.foundTime) * 3);
      h.position.y = Math.sin(Math.min(e, 1) * Math.PI) * 1.2;
      h.rotation.y = THREE.MathUtils.lerp(d.hideAngle, d.peekAngle, e);
      h.scale.setScalar(1 + Math.sin(t * 8) * 0.03 * (1 - e));
    } else if (d.reveal) {
      // ゲーム終了で正体ばらし
      h.position.y = 0.2 + Math.sin(t * 3 + d.phase) * 0.06;
    } else {
      // 隠れ中：上下にそわそわ＋ときどき顔をのぞかせる
      h.position.y = Math.sin(t * 2 + d.phase) * 0.06;
      const peek = Math.max(0, Math.sin(t * 0.6 + d.phase) - 0.7) / 0.3; // たまに0→1
      h.rotation.y = THREE.MathUtils.lerp(d.hideAngle, d.peekAngle, peek * 0.8);
    }
  }

  // ヒントリングのフェード
  for (let i = hintRings.length - 1; i >= 0; i--) {
    const r = hintRings[i];
    const age = t - r.userData.spawn;
    r.scale.setScalar(1 + age * 0.3);
    r.material.opacity = Math.max(0, 1 - age / 2.5);
    if (age > 2.5) { scene.remove(r); hintRings.splice(i, 1); }
  }

  controls.update();
  renderer.render(scene, camera);
}
