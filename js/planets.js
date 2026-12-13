// 天体データと位置計算。
// 惑星位置は NASA/JPL「Keplerian Elements for Approximate Positions of the
// Major Planets」(Standish) Table 1（1800-2050年有効）の近似式による。
// 冥王星は旧Table 1の値。表示上の距離・大きさはデフォルメするが、
// 太陽から見た方向（黄経）は実際の位置を再現する。

const D2R = Math.PI / 180;

export const SUN = {
  id: "sun", name: "太陽", reading: "たいよう",
  color: 0xffc93c, displayRadius: 0.22,
  period: "—", distance: "—", diameter: "約139万km（地球の約109倍）",
  description: "太陽系の中心にある恒星。表面温度は約5,500℃で、光と熱で地球の生命を支えています。太陽系の質量の99.8%以上を占めています。",
};

// elements: [a(au), e, I(deg), L(deg), ϖ(deg), Ω(deg)] と 1世紀あたりの変化率
export const PLANETS = [
  {
    id: "mercury", name: "水星", reading: "すいせい", color: 0xb8a89a,
    displayRadius: 0.055, tilt: 0.03, spinDays: 58.6,
    period: "約88日", distance: "約0.39天文単位", diameter: "約4,879km",
    description: "太陽にいちばん近い惑星。昼は約430℃、夜は約-170℃と温度差がとても大きい星です。表面には月のようなクレーターがたくさんあります。",
    elements: [0.38709927, 0.20563593, 7.00497902, 252.25032350, 77.45779628, 48.33076593],
    rates: [0.00000037, 0.00001906, -0.00594749, 149472.67411175, 0.16047689, -0.12534081],
  },
  {
    id: "venus", name: "金星", reading: "きんせい", color: 0xe8c47a,
    displayRadius: 0.085, tilt: 177.4, spinDays: -243,
    period: "約225日", distance: "約0.72天文単位", diameter: "約12,104km",
    description: "明けの明星・宵の明星として明るく輝く惑星。厚い二酸化炭素の大気の温室効果で、表面は約460℃と太陽系でいちばん熱い惑星です。自転は逆向きで、とてもゆっくりです。",
    elements: [0.72333566, 0.00677672, 3.39467605, 181.97909950, 131.60246718, 76.67984255],
    rates: [0.00000390, -0.00004107, -0.00078890, 58517.81538729, 0.00268329, -0.27769418],
  },
  {
    id: "earth", name: "地球", reading: "ちきゅう", color: 0x4a90d9,
    displayRadius: 0.09, tilt: 23.4, spinDays: 1,
    period: "約365日", distance: "1天文単位（約1億5,000万km）", diameter: "約12,742km",
    description: "私たちの住む惑星。表面の約7割が海で、液体の水と生命が確認されている唯一の天体です。大気のおかげで適度な温度に保たれています。",
    elements: [1.00000261, 0.01671123, -0.00001531, 100.46457166, 102.93768193, 0.0],
    rates: [0.00000562, -0.00004392, -0.01294668, 35999.37244981, 0.32327364, 0.0],
  },
  {
    id: "mars", name: "火星", reading: "かせい", color: 0xd1603a,
    displayRadius: 0.07, tilt: 25.2, spinDays: 1.03,
    period: "約687日", distance: "約1.52天文単位", diameter: "約6,779km",
    description: "赤く見える惑星。表面の鉄がさびて赤くなっています。太陽系最大の火山オリンポス山があり、探査車が今も地面を調べています。",
    elements: [1.52371034, 0.09339410, 1.84969142, -4.55343205, -23.94362959, 49.55953891],
    rates: [0.00001847, 0.00007882, -0.00813131, 19140.30268499, 0.44441088, -0.29257343],
  },
  {
    id: "jupiter", name: "木星", reading: "もくせい", color: 0xd8b48f,
    displayRadius: 0.20, tilt: 3.1, spinDays: 0.41, bands: true,
    period: "約12年", distance: "約5.2天文単位", diameter: "約139,820km（地球の約11倍）",
    description: "太陽系最大の惑星で、ガスでできています。縞模様と、地球より大きな嵐「大赤斑」が特徴。ガリレオが見つけた4つの大きな衛星を持ちます。",
    elements: [5.20288700, 0.04838624, 1.30439695, 34.39644051, 14.72847983, 100.47390909],
    rates: [-0.00011607, -0.00013253, -0.00183714, 3034.74612775, 0.21252668, 0.20469106],
  },
  {
    id: "saturn", name: "土星", reading: "どせい", color: 0xe3cf9e,
    displayRadius: 0.17, tilt: 26.7, spinDays: 0.44, bands: true, ring: true,
    period: "約29年", distance: "約9.5天文単位", diameter: "約116,460km",
    description: "大きな環で有名なガス惑星。環は無数の氷の粒でできています。平均密度は水より小さいので、大きなプールがあれば浮いてしまいます。",
    elements: [9.53667594, 0.05386179, 2.48599187, 49.95424423, 92.59887831, 113.66242448],
    rates: [-0.00125060, -0.00050991, 0.00193609, 1222.49362201, -0.41897216, -0.28867794],
  },
  {
    id: "uranus", name: "天王星", reading: "てんのうせい", color: 0x9fd8d4,
    displayRadius: 0.125, tilt: 97.8, spinDays: -0.72, ring: "faint",
    period: "約84年", distance: "約19天文単位", diameter: "約50,724km",
    description: "青緑色の氷惑星。自転軸が約98度も倒れていて、横倒しになって転がるように公転しています。大気中のメタンが青緑色に見せています。",
    elements: [19.18916464, 0.04725744, 0.77263783, 313.23810451, 170.95427630, 74.01692503],
    rates: [-0.00196176, -0.00004397, -0.00242939, 428.48202785, 0.40805281, 0.04240589],
  },
  {
    id: "neptune", name: "海王星", reading: "かいおうせい", color: 0x4a6fd4,
    displayRadius: 0.12, tilt: 28.3, spinDays: 0.67,
    period: "約165年", distance: "約30天文単位", diameter: "約49,244km",
    description: "太陽系でいちばん遠い惑星。深い青色で、時速2,000kmを超える太陽系最速級の風が吹いています。計算で位置が予測されてから発見されました。",
    elements: [30.06992276, 0.00859048, 1.77004347, -55.12002969, 44.96476227, 131.78422574],
    rates: [0.00026291, 0.00005105, 0.00035372, 218.45945325, -0.32241464, -0.00508664],
  },
  {
    id: "pluto", name: "冥王星", reading: "めいおうせい", color: 0xcbb59d,
    displayRadius: 0.05, tilt: 122.5, spinDays: -6.4,
    period: "約248年", distance: "約39天文単位", diameter: "約2,377km",
    description: "かつて9番目の惑星とされた準惑星。軌道が大きく傾いて楕円形をしています。表面にはハート形の明るい模様があります。",
    elements: [39.48211675, 0.24882730, 17.14001206, 238.92903833, 224.06891629, 110.30393684],
    rates: [-0.00031596, 0.00005170, 0.00004818, 145.20780515, -0.04062942, -0.01183482],
  },
];

export const MOON = {
  id: "moon", name: "月", reading: "つき", color: 0xd9d9d9,
  displayRadius: 0.16,
  period: "約27.3日（地球のまわり）", distance: "地球から約38万km", diameter: "約3,474km",
  description: "地球唯一の衛星。自転と公転の周期が同じなので、いつも同じ面を地球に向けています。太陽の光の当たり方で、満ち欠けして見えます。",
};

export const EARTH_INFO = PLANETS.find((p) => p.id === "earth");

function centuriesPastJ2000(date) {
  const jd = date.getTime() / 86400000 + 2440587.5;
  return (jd - 2451545.0) / 36525;
}

function elementsAt(body, date) {
  const T = centuriesPastJ2000(date);
  return body.elements.map((v, i) => v + body.rates[i] * T);
}

function wrap180(deg) {
  return ((deg + 180) % 360 + 360) % 360 - 180;
}

// 平均近点角 M（度）から日心黄道座標（au）を求める
function positionFromMeanAnomaly(el, Mdeg) {
  const [a, e, I, , peri, node] = el;
  const omega = (peri - node) * D2R;
  const Omega = node * D2R;
  const incl = I * D2R;
  const M = wrap180(Mdeg) * D2R;
  // ケプラー方程式をニュートン法で解く
  let E = M + e * Math.sin(M);
  for (let i = 0; i < 12; i++) {
    const dE = (M - (E - e * Math.sin(E))) / (1 - e * Math.cos(E));
    E += dE;
    if (Math.abs(dE) < 1e-10) break;
  }
  const xp = a * (Math.cos(E) - e);
  const yp = a * Math.sqrt(1 - e * e) * Math.sin(E);
  const cw = Math.cos(omega), sw = Math.sin(omega);
  const cO = Math.cos(Omega), sO = Math.sin(Omega);
  const cI = Math.cos(incl), sI = Math.sin(incl);
  return {
    x: (cw * cO - sw * sO * cI) * xp + (-sw * cO - cw * sO * cI) * yp,
    y: (cw * sO + sw * cO * cI) * xp + (-sw * sO + cw * cO * cI) * yp,
    z: (sw * sI) * xp + (cw * sI) * yp,
  };
}

// 指定日時の惑星の日心黄道座標と黄経
export function planetPosition(body, date) {
  const el = elementsAt(body, date);
  const M = el[3] - el[4];
  const p = positionFromMeanAnomaly(el, M);
  const r = Math.hypot(p.x, p.y, p.z);
  const longitude = ((Math.atan2(p.y, p.x) / D2R) + 360) % 360;
  return { ...p, r, longitude };
}

// 軌道線用の点列（その日時の軌道要素で一周）
export function orbitPoints(body, date, n = 160) {
  const el = elementsAt(body, date);
  const pts = [];
  for (let i = 0; i <= n; i++) {
    pts.push(positionFromMeanAnomaly(el, (i / n) * 360));
  }
  return pts;
}

// ---- 月（低精度近似） ----

// 月齢（新月からの日数 0〜29.53）
export function moonAge(date) {
  const synodic = 29.53058867;
  const knownNewMoon = Date.UTC(2000, 0, 6, 18, 14) / 86400000;
  const days = date.getTime() / 86400000 - knownNewMoon;
  return ((days % synodic) + synodic) % synodic;
}

export function moonPhaseName(age) {
  if (age < 1.5 || age > 28) return "新月";
  if (age < 6) return "三日月〜上弦前";
  if (age < 9) return "上弦の月";
  if (age < 13.5) return "満月前";
  if (age < 16) return "満月";
  if (age < 21) return "下弦前";
  if (age < 24) return "下弦の月";
  return "新月前";
}

// 月の地心黄経（度、数度程度の精度）
export function moonLongitude(date) {
  const T = centuriesPastJ2000(date);
  const Lp = 218.3164477 + 481267.88123421 * T; // 平均黄経
  const D = 297.8501921 + 445267.1114034 * T;   // 平均離角
  const M = 357.5291092 + 35900.0502909 * T;     // 太陽の平均近点角
  const Mp = 134.9633964 + 477198.8675055 * T;   // 月の平均近点角
  const F = 93.2720950 + 483202.0175233 * T;     // 緯度引数
  const lon = Lp
    + 6.289 * Math.sin(Mp * D2R)
    + 1.274 * Math.sin((2 * D - Mp) * D2R)
    + 0.658 * Math.sin(2 * D * D2R)
    + 0.214 * Math.sin(2 * Mp * D2R)
    - 0.186 * Math.sin(M * D2R)
    - 0.114 * Math.sin(2 * F * D2R);
  return ((lon % 360) + 360) % 360;
}

// 地球から見た太陽の黄経
export function sunLongitude(date) {
  return (planetPosition(EARTH_INFO, date).longitude + 180) % 360;
}

// 地球の自転角（グリニッジ恒星時、度）
export function earthRotationAngle(date) {
  const jd = date.getTime() / 86400000 + 2440587.5;
  const T = (jd - 2451545.0) / 36525;
  const gmst = 280.46061837 + 360.98564736629 * (jd - 2451545.0)
    + 0.000387933 * T * T;
  return ((gmst % 360) + 360) % 360;
}
