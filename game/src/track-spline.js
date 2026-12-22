// Sunspill Harbor Circuit: one closed Catmull-Rom spline drives the road
// ribbon, curbs, racing progress, AI lookahead, sectors and the minimap.
import * as THREE from '../vendor/three.min.js';

export const TRACK_HALF_WIDTH = 6.5;
export const SECTORS = [
  { until: 0.24, name: 'HARBOR STRAIGHT' },
  { until: 0.46, name: 'MARKET CHICANE' },
  { until: 0.72, name: 'LIGHTHOUSE HAIRPIN' },
  { until: 1.01, name: 'PIER SPRINT' },
];

// Control points (x, height, z): harbor straight, market chicane, the climb
// to the lighthouse hairpin, then the pier sprint back to the gantry.
const CONTROL_POINTS = [
  [0, 0, 0], [38, 0, -7], [72, 1, -24], [93, 3, -53], [79, 5, -85],
  [97, 7, -113], [85, 10, -149], [49, 13, -169], [9, 14, -161],
  [-25, 11, -133], [-45, 8, -97], [-39, 4, -59], [-53, 1.5, -27], [-31, 0.5, -5],
];

export function buildTrack() {
  const curve = new THREE.CatmullRomCurve3(
    CONTROL_POINTS.map(([x, y, z]) => new THREE.Vector3(x, y, z)), true, 'centripetal', 0.6);
  const count = 720;
  const samples = [];
  let length = 0;
  for (let i = 0; i < count; i++) {
    const u = i / count;
    const pos = curve.getPointAt(u);
    const tangent = curve.getTangentAt(u).normalize();
    if (i > 0) length += pos.distanceTo(samples[i - 1].pos);
    samples.push({ u, pos, tangent, dist: length, curv: 0, side: new THREE.Vector3(), up: new THREE.Vector3(0, 1, 0) });
  }
  length += samples[0].pos.distanceTo(samples[count - 1].pos);
  // Curvature + banked frames: lean the road into each corner a little.
  for (let i = 0; i < count; i++) {
    const prev = samples[(i - 6 + count) % count].tangent;
    const next = samples[(i + 6) % count].tangent;
    const crossY = prev.z * next.x - prev.x * next.z;
    samples[i].curv = Math.asin(THREE.MathUtils.clamp(crossY, -1, 1));
  }
  const rawCurv = samples.map((s) => s.curv);
  for (let i = 0; i < count; i++) {
    let sum = 0;
    for (let k = -8; k <= 8; k++) sum += rawCurv[(i + k + count) % count];
    samples[i].curv = sum / 17;
  }
  for (let i = 0; i < count; i++) {
    let bank = 0;
    for (let k = -10; k <= 10; k++) bank += samples[(i + k + count) % count].curv;
    bank = THREE.MathUtils.clamp(bank / 21 * 0.55, -0.16, 0.16);
    const s = samples[i];
    s.side.set(s.tangent.z, 0, -s.tangent.x).normalize();
    s.side.y = bank;
    s.side.normalize();
    s.up.crossVectors(s.side, s.tangent).normalize();
    if (s.up.y < 0) s.up.negate();
  }

  const track = {
    curve, samples, length, halfWidth: TRACK_HALF_WIDTH,
    pointAt(u, lateral = 0, lift = 0) {
      const wrapped = ((u % 1) + 1) % 1;
      const f = wrapped * count;
      const i = Math.floor(f) % count;
      const j = (i + 1) % count;
      const t = f - Math.floor(f);
      const pos = samples[i].pos.clone().lerp(samples[j].pos, t);
      const side = samples[i].side.clone().lerp(samples[j].side, t).normalize();
      const tangent = samples[i].tangent.clone().lerp(samples[j].tangent, t).normalize();
      pos.addScaledVector(side, lateral);
      pos.y += lift;
      return { pos, side, tangent, heading: Math.atan2(tangent.x, tangent.z) };
    },
    sectorAt(u) {
      const wrapped = ((u % 1) + 1) % 1;
      if (wrapped > 0.96) return 'HARBOR STRAIGHT';
      return SECTORS.find((s) => wrapped < s.until).name;
    },
    // Nearest spline sample near a kart's last index: progress, lap and
    // lateral offset all come from this one search.
    nearest(pos, lastIndex = 0) {
      let best = lastIndex, bestD = Infinity;
      for (let k = -50; k <= 50; k++) {
        const i = (lastIndex + k + count) % count;
        const d = samples[i].pos.distanceToSquared(pos);
        if (d < bestD) { bestD = d; best = i; }
      }
      const s = samples[best];
      const rel = pos.clone().sub(s.pos);
      return {
        index: best, u: s.u, lateral: rel.dot(s.side),
        groundY: s.pos.y + rel.dot(s.side) * s.side.y, sample: s,
      };
    },
  };

  // Pier shortcut: a plank cut across the inside of the last curve, entered
  // over a boost pad. Inside sign comes from the curve's own bend.
  const bend = samples[Math.floor(0.9 * count)].curv;
  const inside = bend >= 0 ? 1 : -1;
  track.shortcut = {
    inside,
    a: track.pointAt(0.866, inside * (TRACK_HALF_WIDTH + 0.5)).pos,
    b: track.pointAt(0.95, inside * (TRACK_HALF_WIDTH + 0.5)).pos,
    entryU: 0.866,
  };
  track.itemRows = [0.17, 0.36, 0.6, 0.88].map((u) => ({ u, crates: [] }));
  track.boostPads = [
    { u: 0.07, lateral: 0 }, { u: 0.3, lateral: -3.4 }, { u: 0.5, lateral: 3.2 },
    { u: 0.66, lateral: 0 }, { u: 0.866, lateral: inside * 4.4, shortcut: true },
    { u: 0.97, lateral: -2.6 },
  ].map((p) => ({ ...p, pos: track.pointAt(p.u, p.lateral, 0.06).pos, heading: track.pointAt(p.u).heading }));
  track.tokens = Array.from({ length: 24 }, (_, i) => {
    const u = (i + 0.5) / 24;
    const lateral = Math.sin(i * 2.4) * 3.6;
    return { u, lateral, pos: track.pointAt(u, lateral, 0.85).pos, taken: false, respawn: 0, mesh: null };
  });
  return track;
}

function asphaltTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#33383f'; g.fillRect(0, 0, 256, 256);
  let seed = 7;
  const rand = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let i = 0; i < 5200; i++) {
    const v = 42 + rand() * 34;
    g.fillStyle = `rgb(${v},${v + 4},${v + 9})`;
    g.fillRect(rand() * 256, rand() * 256, 2, 2);
  }
  g.fillStyle = 'rgba(20,22,26,0.35)'; // worn racing line
  g.fillRect(96, 0, 26, 256); g.fillRect(134, 0, 26, 256);
  g.fillStyle = '#f4f1e6'; // centre dash
  g.fillRect(124, 18, 8, 92);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

// A ribbon following the spline between two lateral offsets.
function ribbon(track, latA, latB, lift, material, vScale = 8, colorFn = null) {
  const n = track.samples.length;
  const pos = [], uv = [], col = [], idx = [];
  for (let i = 0; i <= n; i++) {
    const s = track.samples[i % n];
    for (const lat of [latA, latB]) {
      const p = s.pos.clone().addScaledVector(s.side, lat);
      pos.push(p.x, p.y + lift, p.z);
      uv.push(lat === latA ? 0 : 1, (s.dist + (i === n ? track.length - s.dist : 0)) / vScale);
      if (colorFn) { const c = colorFn(i, lat); col.push(c.r, c.g, c.b); }
    }
    if (i < n) {
      const a = i * 2;
      idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  if (colorFn) geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, material);
  mesh.receiveShadow = true;
  return mesh;
}

export function buildTrackMeshes(track) {
  const group = new THREE.Group();
  const hw = TRACK_HALF_WIDTH;
  // Sandy runoff, then the asphalt, white edge lines, coral-white curbs.
  group.add(ribbon(track, -hw - 3.6, hw + 3.6, -0.07,
    new THREE.MeshStandardMaterial({ color: 0xe3c491, roughness: 1 })));
  group.add(ribbon(track, -hw, hw, 0,
    new THREE.MeshStandardMaterial({ map: asphaltTexture(), roughness: 0.94 })));
  const lineMat = new THREE.MeshStandardMaterial({ color: 0xf7f3e8, roughness: 0.8 });
  group.add(ribbon(track, -hw + 0.18, -hw + 0.5, 0.015, lineMat));
  group.add(ribbon(track, hw - 0.5, hw - 0.18, 0.015, lineMat));
  const coral = new THREE.Color(0xff5a47), white = new THREE.Color(0xfdf6ec);
  const curbMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
  const curbColor = (i) => (Math.floor(i / 3) % 2 ? coral : white);
  group.add(ribbon(track, -hw - 1.15, -hw, 0.03, curbMat, 8, curbColor));
  group.add(ribbon(track, hw, hw + 1.15, 0.03, curbMat, 8, curbColor));
  // Rocky embankment skirts so the elevated road sits on the island.
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x9a7d63, roughness: 1, side: THREE.DoubleSide });
  for (const sign of [-1, 1]) {
    const n = track.samples.length;
    const pos = [], idx = [];
    for (let i = 0; i <= n; i++) {
      const s = track.samples[i % n];
      const top = s.pos.clone().addScaledVector(s.side, sign * (hw + 3.6));
      pos.push(top.x, top.y - 0.07, top.z, top.x + s.side.x * sign * 2.5, -1.4, top.z + s.side.z * sign * 2.5);
      if (i < n) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx); geo.computeVertexNormals();
    const skirt = new THREE.Mesh(geo, rockMat);
    skirt.receiveShadow = true;
    group.add(skirt);
  }
  // Checkered start/finish line across the road at u = 0.
  const c = document.createElement('canvas'); c.width = 256; c.height = 64;
  const g = c.getContext('2d');
  for (let x = 0; x < 16; x++) for (let y = 0; y < 4; y++) {
    g.fillStyle = (x + y) % 2 ? '#14181d' : '#fdfbf4';
    g.fillRect(x * 16, y * 16, 16, 16);
  }
  const checker = new THREE.CanvasTexture(c);
  checker.colorSpace = THREE.SRGBColorSpace;
  const start = track.pointAt(0, 0, 0.025);
  const line = new THREE.Mesh(new THREE.PlaneGeometry(hw * 2, 2.6),
    new THREE.MeshStandardMaterial({ map: checker, roughness: 0.85 }));
  line.rotation.set(-Math.PI / 2, 0, 0);
  line.rotateZ(-start.heading + Math.PI / 2);
  line.position.copy(start.pos);
  line.receiveShadow = true;
  group.add(line);
  // Grid slots painted behind the line: two staggered columns.
  const slotMat = new THREE.MeshBasicMaterial({ color: 0xffd98a, transparent: true, opacity: 0.85 });
  for (let i = 0; i < 8; i++) {
    const slot = gridSlot(track, i);
    const frame = new THREE.Mesh(new THREE.RingGeometry(1.15, 1.32, 4), slotMat);
    frame.rotation.set(-Math.PI / 2, 0, Math.PI / 4 - slot.heading);
    frame.position.copy(slot.pos).y += 0.03;
    group.add(frame);
  }
  return group;
}

// Grid: slot 0 at the front, alternating columns, stepping back.
export function gridSlot(track, slot) {
  const back = 7 + Math.floor(slot / 2) * 6.5;
  const lateral = slot % 2 === 0 ? -3.1 : 3.1;
  const u = 1 - back / track.length;
  const { pos, heading } = track.pointAt(u, lateral, 0);
  return { pos, heading, u, lateral, back };
}
