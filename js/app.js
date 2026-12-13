import * as THREE from "three";
import {
  SUN, PLANETS, MOON, EARTH_INFO,
  planetPosition, orbitPoints, moonAge, moonPhaseName,
  moonLongitude, sunLongitude, earthRotationAngle,
} from "./planets.js";

const $ = (id) => document.getElementById(id);
const D2R = Math.PI / 180;

const DEFAULT_CONFIG = {
  title: "天文AR",
  activeContent: "solar-system",
  allowVisitorContentSwitch: true,
  markerImage: "assets/marker-sample.png",
  markerThumb: "assets/marker-thumb.png",
  markerTarget: "assets/targets.mind",
  defaultSpeedDaysPerSecond: 10,
  defaultDate: "today",
  displayScale: 1.0,
  showLabels: true,
};

let config = { ...DEFAULT_CONFIG };
let currentContent = "solar-system";
let simTimeMs = Date.now();
let playing = true;
let speedDaysPerSecond = 10;
let displayScale = 1.0;
let showLabels = true;
let mode = null; // "ar" | "preview"
let renderer = null;
let scene = null;
let camera = null;
let contentRoot = null; // 天体コンテンツを載せる親（ARではアンカー配下、プレビューではシーン直下）
let solar = null;
let earthMoon = null;
let hitMeshes = [];
let lastTick = performance.now();
let lastDateInputValue = "";
let lastDateDisplayValue = "";

// ---------- 設定読み込み ----------
async function loadConfig() {
  try {
    const res = await fetch("config.json", { cache: "no-store" });
    if (res.ok) config = { ...DEFAULT_CONFIG, ...(await res.json()) };
  } catch (_) { /* 設定が読めなければ既定値で動く */ }
  document.title = config.title;
  $("app-title").textContent = config.title;
  currentContent = config.activeContent === "earth-moon" ? "earth-moon" : "solar-system";
  speedDaysPerSecond = Number(config.defaultSpeedDaysPerSecond) || 10;
  displayScale = Number(config.displayScale) || 1.0;
  showLabels = config.showLabels !== false;
  if (config.defaultDate && config.defaultDate !== "today") {
    const t = Date.parse(config.defaultDate + "T12:00:00Z");
    if (!Number.isNaN(t)) simTimeMs = t;
  }
  const thumb = $("marker-thumb");
  thumb.onload = () => { thumb.hidden = false; };
  thumb.onerror = () => {
    if (thumb.dataset.fallback) { thumb.hidden = true; return; }
    thumb.dataset.fallback = "1";
    thumb.src = config.markerImage;
  };
  thumb.src = config.markerThumb || "assets/marker-thumb.png";
  if (!config.allowVisitorContentSwitch) {
    $("start-content-choice").style.display = "none";
    $("hud-content-choice").style.display = "none";
  }
  syncContentButtons();
  $("labels-toggle").checked = showLabels;
  $("size-slider").value = Math.round(displayScale * 100);
  setSpeedFromDays(speedDaysPerSecond);
  updateDateDisplay(true);
}

// ---------- 表示スケール ----------
// 軌道半径: 対数スケールで水星0.5〜冥王星約2.55（マーカー幅=1が単位。
// A4に約19cm幅で印刷すると直径約1mの範囲に収まる）
function displayOrbitRadius(au) {
  return 0.5 + 1.02 * Math.log10(au / 0.387 + 1);
}
// 黄道面からの高さは控えめに
function displayHeight(zAu) {
  return Math.sign(zAu) * 0.16 * Math.log10(1 + Math.abs(zAu) * 4);
}
// 日心黄道座標(au) -> 表示座標（y上、北から見て反時計回り）
function toDisplay(p, target = new THREE.Vector3()) {
  const rAu = Math.hypot(p.x, p.y);
  const r = displayOrbitRadius(rAu);
  const scale = rAu > 0 ? r / rAu : 0;
  return target.set(p.x * scale, displayHeight(p.z), -p.y * scale);
}

// ---------- テクスチャ・ラベル生成 ----------
function makePlanetTexture(body) {
  const c = document.createElement("canvas");
  c.width = 256; c.height = 128;
  const g = c.getContext("2d");
  const base = "#" + body.color.toString(16).padStart(6, "0");
  g.fillStyle = base;
  g.fillRect(0, 0, 256, 128);
  let seed = [...body.id].reduce((s, ch) => s + ch.charCodeAt(0) * 7, 13);
  const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  if (body.bands) {
    for (let y = 0; y < 128; y += 6) {
      g.fillStyle = `rgba(${rnd() > 0.5 ? "255,240,215" : "140,95,60"},${0.10 + rnd() * 0.16})`;
      g.fillRect(0, y + rnd() * 3, 256, 3 + rnd() * 5);
    }
    if (body.id === "jupiter") { // 大赤斑
      g.fillStyle = "rgba(205,90,55,0.9)";
      g.beginPath(); g.ellipse(175, 82, 26, 13, 0, 0, Math.PI * 2); g.fill();
    }
  } else if (body.id === "earth") {
    g.fillStyle = "#3f9e5f";
    for (let i = 0; i < 26; i++) {
      g.beginPath();
      g.ellipse(rnd() * 256, 22 + rnd() * 84, 7 + rnd() * 17, 5 + rnd() * 10, rnd() * 3, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = "rgba(255,255,255,0.75)";
    g.fillRect(0, 0, 256, 9); g.fillRect(0, 119, 256, 9);
    for (let i = 0; i < 22; i++) {
      g.beginPath();
      g.ellipse(rnd() * 256, rnd() * 128, 12 + rnd() * 22, 3 + rnd() * 5, 0, 0, Math.PI * 2);
      g.fillStyle = "rgba(255,255,255,0.35)"; g.fill();
    }
  } else if (body.id === "moon" || body.id === "mercury") {
    for (let i = 0; i < 90; i++) {
      const r = 2 + rnd() * 9;
      g.beginPath(); g.arc(rnd() * 256, rnd() * 128, r, 0, Math.PI * 2);
      g.fillStyle = `rgba(90,90,95,${0.15 + rnd() * 0.3})`; g.fill();
    }
    if (body.id === "moon") { // 海（暗い模様）: 同じ面が地球を向く目印
      g.fillStyle = "rgba(105,110,125,0.85)";
      for (const [x, y, r] of [[128, 52, 30], [105, 74, 20], [152, 76, 17], [128, 34, 14]]) {
        g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
      }
    }
  } else {
    for (let i = 0; i < 40; i++) {
      g.beginPath();
      g.ellipse(rnd() * 256, rnd() * 128, 10 + rnd() * 34, 4 + rnd() * 10, 0, 0, Math.PI * 2);
      g.fillStyle = `rgba(255,255,255,${0.05 + rnd() * 0.10})`; g.fill();
    }
    if (body.id === "pluto") { // ハート模様
      g.fillStyle = "rgba(245,235,220,0.95)";
      g.beginPath(); g.ellipse(128, 66, 34, 24, 0, 0, Math.PI * 2); g.fill();
    }
    if (body.id === "mars") {
      g.fillStyle = "rgba(255,255,255,0.9)";
      g.fillRect(0, 0, 256, 7);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeLabel(text) {
  const c = document.createElement("canvas");
  c.width = 256; c.height = 112;
  const g = c.getContext("2d");
  g.font = "bold 56px 'Hiragino Maru Gothic ProN','Yu Gothic UI',sans-serif";
  g.textAlign = "center"; g.textBaseline = "middle";
  const w = Math.min(246, g.measureText(text).width + 44);
  g.fillStyle = "rgba(10,14,48,0.72)";
  g.beginPath();
  g.roundRect((256 - w) / 2, 18, w, 76, 38);
  g.fill();
  g.strokeStyle = "rgba(255,214,90,0.85)"; g.lineWidth = 4; g.stroke();
  g.fillStyle = "#fff";
  g.fillText(text, 128, 58);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
    map: tex, transparent: true, depthTest: false,
  }));
  sprite.scale.set(0.26, 0.114, 1);
  sprite.renderOrder = 10;
  sprite.userData.isLabel = true;
  return sprite;
}

function makeGlowSprite(color, scale) {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d");
  const grad = g.createRadialGradient(128, 128, 10, 128, 128, 128);
  grad.addColorStop(0, color + "ff");
  grad.addColorStop(0.35, color + "88");
  grad.addColorStop(1, color + "00");
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(c);
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
    map: tex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  sprite.scale.set(scale, scale, 1);
  return sprite;
}

function addHitSphere(parent, info, radius) {
  const hit = new THREE.Mesh(
    new THREE.SphereGeometry(Math.max(radius * 2.4, 0.17), 12, 8),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  hit.userData.info = info;
  parent.add(hit);
  hitMeshes.push(hit);
  return hit;
}

// ---------- 太陽系コンテンツ ----------
function buildSolarSystem() {
  const group = new THREE.Group();
  group.add(new THREE.AmbientLight(0x8899cc, 0.55));
  const sunLight = new THREE.PointLight(0xfff2d8, 16, 0, 1.4);
  group.add(sunLight);

  const sunMesh = new THREE.Mesh(
    new THREE.SphereGeometry(SUN.displayRadius, 32, 22),
    new THREE.MeshBasicMaterial({ map: makePlanetTexture({ ...SUN, id: "sun", color: 0xffb52e }) }),
  );
  group.add(sunMesh);
  group.add(makeGlowSprite("#ffbe3c", 1.25));
  const sunLabel = makeLabel(SUN.name);
  sunLabel.position.y = SUN.displayRadius + 0.17;
  group.add(sunLabel);
  addHitSphere(group, SUN, SUN.displayRadius);

  const bodies = PLANETS.map((body) => {
    // 軌道線
    const orbitGeo = new THREE.BufferGeometry();
    const orbitLine = new THREE.Line(
      orbitGeo,
      new THREE.LineBasicMaterial({ color: 0x8fa8e8, transparent: true, opacity: 0.4 }),
    );
    group.add(orbitLine);

    const holder = new THREE.Group(); // 公転位置
    const tiltGroup = new THREE.Group();
    tiltGroup.rotation.z = (body.tilt || 0) * D2R;
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(body.displayRadius, 24, 16),
      new THREE.MeshStandardMaterial({ map: makePlanetTexture(body), roughness: 0.9, metalness: 0 }),
    );
    tiltGroup.add(mesh);
    if (body.ring) {
      const inner = body.displayRadius * 1.45;
      const outer = body.displayRadius * (body.ring === "faint" ? 2.0 : 2.35);
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(inner, outer, 48),
        new THREE.MeshBasicMaterial({
          color: body.ring === "faint" ? 0xbfe8e4 : 0xe8d9ae,
          transparent: true, opacity: body.ring === "faint" ? 0.4 : 0.85,
          side: THREE.DoubleSide,
        }),
      );
      ring.rotation.x = Math.PI / 2;
      tiltGroup.add(ring);
    }
    holder.add(tiltGroup);
    const label = makeLabel(body.name);
    label.position.y = body.displayRadius + 0.15;
    holder.add(label);
    addHitSphere(holder, body, body.displayRadius);
    group.add(holder);
    return { body, holder, mesh, orbitLine, orbitDate: null };
  });

  return {
    group,
    update(date) {
      sunMesh.rotation.y = date.getTime() / 86400000 * 0.25;
      for (const item of bodies) {
        const pos = planetPosition(item.body, date);
        toDisplay(pos, item.holder.position);
        const spinDays = item.body.spinDays || 1;
        item.mesh.rotation.y = (date.getTime() / 86400000 / spinDays) * Math.PI * 2 % (Math.PI * 2);
        // 軌道線は日付が大きく変わったときだけ引き直す
        if (!item.orbitDate || Math.abs(date - item.orbitDate) > 86400000 * 180) {
          item.orbitDate = date;
          const pts = orbitPoints(item.body, date).map((pt) => toDisplay(pt));
          const oldGeo = item.orbitLine.geometry;
          item.orbitLine.geometry = new THREE.BufferGeometry().setFromPoints(pts);
          oldGeo.dispose();
        }
      }
    },
  };
}

// ---------- 地球と月コンテンツ ----------
function buildEarthMoon() {
  const group = new THREE.Group();
  group.add(new THREE.AmbientLight(0x6677aa, 0.55));
  const sunLight = new THREE.DirectionalLight(0xfff4e0, 2.6);
  group.add(sunLight);
  group.add(sunLight.target);

  const earthRadius = 0.42;
  const moonOrbitRadius = 1.65;
  const earthTilt = new THREE.Group();
  earthTilt.rotation.z = 23.4 * D2R;
  const earthMesh = new THREE.Mesh(
    new THREE.SphereGeometry(earthRadius, 36, 24),
    new THREE.MeshStandardMaterial({ map: makePlanetTexture(EARTH_INFO), roughness: 0.85 }),
  );
  earthTilt.add(earthMesh);
  // 地軸
  const axis = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, -earthRadius * 1.5, 0),
      new THREE.Vector3(0, earthRadius * 1.5, 0),
    ]),
    new THREE.LineBasicMaterial({ color: 0xffd65a, transparent: true, opacity: 0.8 }),
  );
  earthTilt.add(axis);
  group.add(earthTilt);
  const earthLabel = makeLabel("地球");
  earthLabel.position.y = earthRadius + 0.22;
  group.add(earthLabel);
  addHitSphere(group, EARTH_INFO, earthRadius);

  // 月の軌道（黄道面から約5度傾ける）
  const moonOrbitTilt = new THREE.Group();
  moonOrbitTilt.rotation.x = 5.1 * D2R;
  group.add(moonOrbitTilt);
  const orbitPts = [];
  for (let i = 0; i <= 128; i++) {
    const a = (i / 128) * Math.PI * 2;
    orbitPts.push(new THREE.Vector3(Math.cos(a) * moonOrbitRadius, 0, -Math.sin(a) * moonOrbitRadius));
  }
  moonOrbitTilt.add(new THREE.Line(
    new THREE.BufferGeometry().setFromPoints(orbitPts),
    new THREE.LineBasicMaterial({ color: 0x8fa8e8, transparent: true, opacity: 0.45 }),
  ));

  const moonHolder = new THREE.Group();
  const moonMesh = new THREE.Mesh(
    new THREE.SphereGeometry(MOON.displayRadius, 28, 18),
    new THREE.MeshStandardMaterial({ map: makePlanetTexture(MOON), roughness: 1 }),
  );
  moonHolder.add(moonMesh);
  const moonLabel = makeLabel("月");
  moonLabel.position.y = MOON.displayRadius + 0.17;
  moonHolder.add(moonLabel);
  addHitSphere(moonHolder, MOON, MOON.displayRadius);
  moonOrbitTilt.add(moonHolder);

  const sunDir = new THREE.Vector3();
  // 太陽の方向を示す光源マーカー
  const sunMarker = new THREE.Group();
  sunMarker.add(makeGlowSprite("#ffbe3c", 0.8));
  const sunLabel = makeLabel("太陽の光");
  sunLabel.position.y = 0.42;
  sunMarker.add(sunLabel);
  group.add(sunMarker);

  return {
    group,
    update(date) {
      earthMesh.rotation.y = earthRotationAngle(date) * D2R;
      const moonLon = moonLongitude(date) * D2R;
      moonHolder.position.set(
        Math.cos(moonLon) * moonOrbitRadius, 0, -Math.sin(moonLon) * moonOrbitRadius,
      );
      // 潮汐固定: 常に同じ面（海の模様）が地球を向く
      moonMesh.rotation.y = -moonLon - Math.PI / 2;
      const sunLon = sunLongitude(date) * D2R;
      sunDir.set(Math.cos(sunLon), 0.12, -Math.sin(sunLon));
      sunLight.position.copy(sunDir).multiplyScalar(8);
      sunMarker.position.copy(sunDir).multiplyScalar(2.45);
    },
  };
}

function ensureContent(name) {
  if (name === "solar-system" && !solar) {
    solar = buildSolarSystem();
    contentRoot.add(solar.group);
  }
  if (name === "earth-moon" && !earthMoon) {
    earthMoon = buildEarthMoon();
    contentRoot.add(earthMoon.group);
  }
  applyContentVisibility();
  applyLabelVisibility();
  applyDisplayScale();
}

function buildContents() {
  hitMeshes = [];
  solar = null;
  earthMoon = null;
  ensureContent(currentContent);
}

function applyContentVisibility() {
  if (solar) solar.group.visible = currentContent === "solar-system";
  if (earthMoon) earthMoon.group.visible = currentContent === "earth-moon";
  $("moon-age-display").hidden = currentContent !== "earth-moon";
}

function applyLabelVisibility() {
  if (!contentRoot) return;
  contentRoot.traverse((obj) => {
    if (obj.userData.isLabel) obj.visible = showLabels;
  });
}

function applyDisplayScale() {
  // ARではマーカー幅が1単位。全体が約80cm四方に収まるよう少し小さめに始める
  // （大きさスライダーで最大約1.1mまで拡大できる）
  if (contentRoot) contentRoot.scale.setScalar(displayScale * (mode === "ar" ? 0.8 : 1));
}

// ---------- UI ----------
function syncContentButtons() {
  document.querySelectorAll("[data-content]").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.content === currentContent);
  });
}

function setContent(name) {
  currentContent = name;
  syncContentButtons();
  if (contentRoot) ensureContent(name);
  applyContentVisibility();
  hideInfo();
  updateDateDisplay(true);
}

function formatSpeed(days) {
  if (days < 1) return `1秒＝${(days * 24).toFixed(days * 24 < 10 ? 1 : 0)}時間`;
  if (days < 60) return `1秒＝${days < 10 ? days.toFixed(1) : Math.round(days)}日`;
  if (days < 730) return `1秒＝約${Math.round(days / 30.4)}か月`;
  return `1秒＝約${(days / 365.25).toFixed(1)}年`;
}

// スライダー0-100 <-> 0.1日/秒〜3650日/秒（対数）
function sliderToDays(v) {
  return Math.pow(10, -1 + (v / 100) * (Math.log10(3650) + 1));
}
function daysToSlider(days) {
  return Math.round(((Math.log10(Math.max(days, 0.1)) + 1) / (Math.log10(3650) + 1)) * 100);
}
function setSpeedFromDays(days) {
  speedDaysPerSecond = days;
  $("speed-slider").value = daysToSlider(days);
  $("speed-label").textContent = formatSpeed(days);
}

function updateDateDisplay(forceInput = false) {
  const d = new Date(simTimeMs);
  const y = d.getFullYear(), m = d.getMonth() + 1, day = d.getDate();
  const iso = `${y}-${String(m).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  // 表示は日単位なので、日が変わるまではDOM更新も月齢計算もしない
  if (iso === lastDateDisplayValue && !forceInput) return;
  lastDateDisplayValue = iso;
  $("date-display").textContent = `${y}年${m}月${day}日`;
  if (forceInput || iso !== lastDateInputValue) {
    if (document.activeElement !== $("date-input")) $("date-input").value = iso;
    lastDateInputValue = iso;
  }
  if (currentContent === "earth-moon") {
    const age = moonAge(d);
    $("moon-age-display").textContent = `月齢 ${age.toFixed(1)}（${moonPhaseName(age)}）`;
  }
}

function showInfo(info) {
  $("info-name").textContent = info.name;
  $("info-reading").textContent = info.reading ? `（${info.reading}）` : "";
  $("info-desc").textContent = info.description;
  $("info-period").textContent = info.period;
  $("info-distance").textContent = info.distance;
  $("info-diameter").textContent = info.diameter;
  $("info-card").hidden = false;
  $("tap-hint").style.opacity = "0";
}
function hideInfo() {
  $("info-card").hidden = true;
}

let toastTimer = null;
function showToast(message, ms = 6000) {
  const toast = $("toast");
  toast.textContent = message;
  toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toast.hidden = true; }, ms);
}

// ---------- タップ判定 ----------
const raycaster = new THREE.Raycaster();
function handleTap(clientX, clientY) {
  if (!renderer || !camera) return;
  const rect = renderer.domElement.getBoundingClientRect();
  const ndc = new THREE.Vector2(
    ((clientX - rect.left) / rect.width) * 2 - 1,
    -((clientY - rect.top) / rect.height) * 2 + 1,
  );
  raycaster.setFromCamera(ndc, camera);
  const targets = hitMeshes.filter((h) => {
    let obj = h;
    while (obj) { if (!obj.visible) return false; obj = obj.parent; }
    return true;
  });
  const hits = raycaster.intersectObjects(targets, false);
  if (hits.length > 0) showInfo(hits[0].object.userData.info);
}

// ---------- 3Dプレビュー（ARなし） ----------
let previewState = null;
function startPreview() {
  mode = "preview";
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.01, 100);
  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(innerWidth, innerHeight);
  $("ar-container").appendChild(renderer.domElement);

  // 星空背景
  const starGeo = new THREE.BufferGeometry();
  const starPos = [];
  for (let i = 0; i < 900; i++) {
    const r = 30 + Math.random() * 20;
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    starPos.push(r * Math.sin(phi) * Math.cos(theta), r * Math.cos(phi), r * Math.sin(phi) * Math.sin(theta));
  }
  starGeo.setAttribute("position", new THREE.Float32BufferAttribute(starPos, 3));
  scene.add(new THREE.Points(starGeo, new THREE.PointsMaterial({
    color: 0xcfe0ff, size: 0.14, sizeAttenuation: true, transparent: true, opacity: 0.85,
  })));

  contentRoot = new THREE.Group();
  scene.add(contentRoot);
  buildContents();

  previewState = { azimuth: 0.6, polar: 1.02, distance: 7.8 };
  const updateCamera = () => {
    const { azimuth, polar, distance } = previewState;
    camera.position.set(
      distance * Math.sin(polar) * Math.sin(azimuth),
      distance * Math.cos(polar),
      distance * Math.sin(polar) * Math.cos(azimuth),
    );
    camera.lookAt(0, 0, 0);
  };
  updateCamera();

  // ドラッグで回転、ピンチ/ホイールで拡大縮小、タップで天体選択
  const pointers = new Map();
  let downInfo = null;
  let pinchDist = 0;
  const el = renderer.domElement;
  el.style.touchAction = "none";
  el.addEventListener("pointerdown", (e) => {
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    downInfo = { x: e.clientX, y: e.clientY, t: performance.now() };
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      pinchDist = Math.hypot(a.x - b.x, a.y - b.y);
    }
  });
  el.addEventListener("pointermove", (e) => {
    if (!pointers.has(e.pointerId)) return;
    const prev = pointers.get(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 1) {
      previewState.azimuth -= (e.clientX - prev.x) * 0.006;
      previewState.polar = THREE.MathUtils.clamp(
        previewState.polar - (e.clientY - prev.y) * 0.006, 0.15, Math.PI - 0.15);
      updateCamera();
    } else if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinchDist > 0) {
        previewState.distance = THREE.MathUtils.clamp(
          previewState.distance * (pinchDist / d), 2.2, 14);
        updateCamera();
      }
      pinchDist = d;
    }
  });
  const endPointer = (e) => {
    const wasTap = downInfo && pointers.size === 1
      && Math.hypot(e.clientX - downInfo.x, e.clientY - downInfo.y) < 10
      && performance.now() - downInfo.t < 500;
    pointers.delete(e.pointerId);
    if (wasTap) handleTap(e.clientX, e.clientY);
    downInfo = null;
  };
  el.addEventListener("pointerup", endPointer);
  el.addEventListener("pointercancel", endPointer);
  el.addEventListener("wheel", (e) => {
    e.preventDefault();
    previewState.distance = THREE.MathUtils.clamp(
      previewState.distance * (e.deltaY > 0 ? 1.1 : 0.9), 2.2, 14);
    updateCamera();
  }, { passive: false });

  addEventListener("resize", () => {
    if (mode !== "preview") return;
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight);
  });

  renderer.setAnimationLoop(tick);
}

// ---------- AR ----------
async function startAR() {
  mode = "ar";
  let MindARThree;
  try {
    ({ MindARThree } = await import("mindar-image-three"));
  } catch (e) {
    showToast("ARライブラリの読み込みに失敗しました。通信環境を確認して、もう一度お試しください。");
    throw e;
  }
  const mindarThree = new MindARThree({
    container: $("ar-container"),
    imageTargetSrc: config.markerTarget,
    maxTrack: 1,
    uiLoading: "no",
    uiScanning: "no",
    uiError: "no",
    filterMinCF: 0.0001,
    filterBeta: 0.01,
    warmupTolerance: 3,
    missTolerance: 8,
  });
  ({ renderer, scene, camera } = mindarThree);
  const anchor = mindarThree.addAnchor(0);

  // マーカー面（XY平面、zが手前）に、天体コンテンツ（y上）を載せる
  const wrapper = new THREE.Group();
  wrapper.rotation.x = Math.PI / 2;
  wrapper.position.z = 0.18; // 紙面から少し浮かせる
  anchor.group.add(wrapper);
  contentRoot = new THREE.Group();
  wrapper.add(contentRoot);
  buildContents();

  $("scan-guide").hidden = false;
  anchor.onTargetFound = () => { $("scan-guide").hidden = true; };
  anchor.onTargetLost = () => { $("scan-guide").hidden = false; };

  // タップ判定（カメラ映像の上）
  let downInfo = null;
  const container = $("ar-container");
  container.addEventListener("pointerdown", (e) => {
    downInfo = { x: e.clientX, y: e.clientY, t: performance.now() };
  });
  container.addEventListener("pointerup", (e) => {
    if (downInfo && Math.hypot(e.clientX - downInfo.x, e.clientY - downInfo.y) < 12
      && performance.now() - downInfo.t < 500) {
      handleTap(e.clientX, e.clientY);
    }
    downInfo = null;
  });

  try {
    await mindarThree.start();
  } catch (e) {
    $("scan-guide").hidden = true;
    showToast("カメラを開始できませんでした。ブラウザのカメラ許可を確認してください。ARなしの3D表示でも楽しめます。", 9000);
    throw e;
  }
  renderer.setAnimationLoop(tick);
}

// ---------- メインループ ----------
function tick() {
  const now = performance.now();
  const dt = Math.min((now - lastTick) / 1000, 0.1);
  lastTick = now;
  if (playing) {
    simTimeMs += dt * speedDaysPerSecond * 86400000;
    updateDateDisplay();
  }
  const date = new Date(simTimeMs);
  if (currentContent === "solar-system" && solar) solar.update(date);
  if (currentContent === "earth-moon" && earthMoon) earthMoon.update(date);
  renderer.render(scene, camera);
}

// ---------- 起動 ----------
function enterApp() {
  $("start-screen").style.display = "none";
  $("hud").hidden = false;
  lastTick = performance.now();
  setTimeout(() => { $("tap-hint").style.opacity = "0"; }, 9000);
}

async function init() {
  await loadConfig();

  document.querySelectorAll("[data-content]").forEach((btn) => {
    btn.addEventListener("click", () => setContent(btn.dataset.content));
  });
  $("play-btn").addEventListener("click", () => {
    playing = !playing;
    $("play-btn").textContent = playing ? "⏸" : "▶";
    $("play-btn").setAttribute("aria-label", playing ? "一時停止" : "再生");
  });
  $("speed-slider").addEventListener("input", (e) => {
    speedDaysPerSecond = sliderToDays(Number(e.target.value));
    $("speed-label").textContent = formatSpeed(speedDaysPerSecond);
  });
  $("date-input").addEventListener("change", (e) => {
    const t = Date.parse(e.target.value + "T12:00:00");
    if (!Number.isNaN(t)) {
      simTimeMs = t;
      updateDateDisplay(true);
    }
  });
  $("today-btn").addEventListener("click", () => {
    simTimeMs = Date.now();
    updateDateDisplay(true);
  });
  $("size-slider").addEventListener("input", (e) => {
    displayScale = Number(e.target.value) / 100;
    applyDisplayScale();
  });
  $("labels-toggle").addEventListener("change", (e) => {
    showLabels = e.target.checked;
    applyLabelVisibility();
  });
  $("info-close").addEventListener("click", hideInfo);
  $("back-btn").addEventListener("click", () => location.reload());

  $("start-preview").addEventListener("click", () => {
    enterApp();
    try {
      startPreview();
    } catch (_) {
      showToast("3D表示を開始できませんでした。ブラウザを最新版に更新して、もう一度お試しください。", 9000);
    }
  });
  $("start-ar").addEventListener("click", async () => {
    enterApp();
    try {
      await startAR();
    } catch (_) {
      // カメラが使えない場合は3D表示へフォールバック
      $("ar-container").innerHTML = "";
      mode = null;
      try {
        startPreview();
      } catch (_) {
        showToast("3D表示を開始できませんでした。ブラウザを最新版に更新して、もう一度お試しください。", 9000);
      }
    }
  });

  // ?preview=1 で直接3D表示（動作確認・リンク共有用）
  const params = new URLSearchParams(location.search);
  if (params.get("content") === "earth-moon" || params.get("content") === "solar-system") {
    setContent(params.get("content"));
  }
  if (params.has("preview")) {
    enterApp();
    try {
      startPreview();
    } catch (_) {
      showToast("3D表示を開始できませんでした。ブラウザを最新版に更新して、もう一度お試しください。", 9000);
    }
  }
}

init();
