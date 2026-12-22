// Sunspill Harbor at golden hour: sky, sea, island, pastel harbor houses,
// the coral lighthouse, market awnings, kites, bunting, boats, gantry,
// item crates, boost pads, sun tokens and confetti. All procedural.
import * as THREE from '../vendor/three.min.js';

function mulberry(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = mulberry(20261222);
const PASTELS = [0xf6e3c5, 0xf9cfae, 0xcfe8dd, 0xf7d9d4, 0xd7e6f5, 0xf3ecc8, 0xe8d8f0];
const BRIGHTS = [0xff5a47, 0xffb84d, 0x2ec4b6, 0x4d96ff, 0xff6fb5, 0x9b5de5, 0xfee440];

function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

export function buildSkyAndLights(scene, renderer) {
  const sky = new THREE.Sky();
  sky.scale.setScalar(4000);
  const sunDir = new THREE.Vector3().setFromSphericalCoords(
    1, THREE.MathUtils.degToRad(90 - 15), THREE.MathUtils.degToRad(20));
  sky.material.uniforms.sunPosition.value.copy(sunDir);
  sky.material.uniforms.rayleigh.value = 0.7;
  sky.material.uniforms.mieCoefficient.value = 0.008;
  sky.material.uniforms.mieDirectionalG.value = 0.85;
  scene.add(sky);
  // Image-based light from a small gradient dome with a sun disc.
  // (PMREM straight from the Sky shader overflowed to black on this stack.)
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  const dome = new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false,
      uniforms: { sunDir: { value: sunDir } },
      vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `varying vec3 vDir; uniform vec3 sunDir;
        void main(){
          float h = clamp(vDir.y, -1.0, 1.0);
          vec3 zenith = vec3(0.25, 0.5, 0.78);
          vec3 horizon = vec3(1.05, 0.72, 0.42);
          vec3 ground = vec3(0.32, 0.3, 0.22);
          vec3 col = h > 0.0 ? mix(horizon, zenith, pow(h, 0.55)) : mix(horizon, ground, pow(-h, 0.6));
          float sunAmt = max(dot(vDir, sunDir), 0.0);
          col += vec3(1.0, 0.62, 0.3) * (pow(sunAmt, 90.0) * 2.4 + pow(sunAmt, 8.0) * 0.35);
          gl_FragColor = vec4(col, 1.0);
        }`,
    }));
  envScene.add(dome);
  scene.environment = pmrem.fromScene(envScene, 0.06).texture;
  scene.fog = new THREE.Fog(0xecc39b, 340, 1050);
  scene.environmentIntensity = 0.55;

  const sun = new THREE.DirectionalLight(0xffdfae, 2.6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -55; sun.shadow.camera.right = 55;
  sun.shadow.camera.top = 55; sun.shadow.camera.bottom = -55;
  sun.shadow.camera.near = 10; sun.shadow.camera.far = 320;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.6;
  scene.add(sun, sun.target);
  scene.add(new THREE.HemisphereLight(0xbfe3f2, 0xe8c9a0, 0.55));
  return { sun, sunDir };
}

function buildSeaAndIsland(group) {
  const sea = new THREE.Mesh(new THREE.CircleGeometry(900, 48),
    new THREE.MeshStandardMaterial({ color: 0x0f7d99, roughness: 0.16, metalness: 0.05, envMapIntensity: 1.3 }));
  sea.rotation.x = -Math.PI / 2;
  sea.position.set(22, -1.35, -84);
  group.add(sea);
  const sand = new THREE.Mesh(new THREE.CylinderGeometry(1, 1.06, 1.6, 56),
    new THREE.MeshStandardMaterial({ color: 0xe9cf9e, roughness: 1 }));
  sand.scale.set(158, 1, 138);
  sand.position.set(22, -1.0, -84);
  sand.receiveShadow = true;
  group.add(sand);
  const grass = new THREE.Mesh(new THREE.CircleGeometry(1, 56),
    new THREE.MeshStandardMaterial({ color: 0x4f9e57, roughness: 1 }));
  grass.rotation.x = -Math.PI / 2;
  grass.scale.set(148, 128, 1);
  grass.position.set(22, -0.18, -84);
  grass.receiveShadow = true;
  group.add(grass);
  const foam = new THREE.Mesh(new THREE.RingGeometry(0.985, 1.015, 64),
    new THREE.MeshBasicMaterial({ color: 0xeafcff, transparent: true, opacity: 0.65 }));
  foam.rotation.x = -Math.PI / 2;
  foam.scale.set(160, 140, 1);
  foam.position.set(22, -1.28, -84);
  group.add(foam);
}

function buildHouses(group, track) {
  const spots = [];
  for (let i = 0; i < 260 && spots.length < 92; i++) {
    const u = rand();
    const s = track.samples[Math.floor(u * track.samples.length)];
    if (s.pos.y > 5.5) continue;
    const sign = rand() > 0.5 ? 1 : -1;
    const offset = 15 + rand() * 20;
    const p = s.pos.clone().addScaledVector(s.side, sign * offset);
    const dx = (p.x - 22) / 142, dz = (p.z + 84) / 122;
    if (dx * dx + dz * dz > 0.92) continue;
    if (spots.some((q) => q.p.distanceTo(p) < 11)) continue;
    spots.push({ p, heading: Math.atan2(-s.side.x * sign, -s.side.z * sign), u });
  }
  const wallGeo = new THREE.BoxGeometry(1, 1, 1);
  const walls = new THREE.InstancedMesh(wallGeo,
    new THREE.MeshStandardMaterial({ roughness: 0.9 }), spots.length);
  const roofGeo = new THREE.CylinderGeometry(0.02, 1, 1, 4, 1);
  const roofs = new THREE.InstancedMesh(roofGeo,
    new THREE.MeshStandardMaterial({ roughness: 0.85, flatShading: true }), spots.length);
  const awnGeo = new THREE.BoxGeometry(1, 0.12, 1);
  const awnings = new THREE.InstancedMesh(awnGeo,
    new THREE.MeshStandardMaterial({ roughness: 0.8 }), spots.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  const roofColors = [0xc8553d, 0x2a9d8f, 0xe76f51, 0x457b9d, 0xbc6c25];
  spots.forEach((spot, i) => {
    const w = 6 + rand() * 4, h = 4.5 + rand() * 4.5, d = 5.5 + rand() * 3;
    e.set(0, spot.heading, 0); q.setFromEuler(e);
    m.compose(new THREE.Vector3(spot.p.x, h / 2 - 0.2, spot.p.z), q, new THREE.Vector3(w, h, d));
    walls.setMatrixAt(i, m);
    walls.setColorAt(i, new THREE.Color(PASTELS[i % PASTELS.length]));
    e.set(0, spot.heading + Math.PI / 4, 0); q.setFromEuler(e);
    m.compose(new THREE.Vector3(spot.p.x, h + 1.15, spot.p.z), q,
      new THREE.Vector3(w * 0.78, 2.5, d * 0.78));
    roofs.setMatrixAt(i, m);
    roofs.setColorAt(i, new THREE.Color(roofColors[i % roofColors.length]));
    const front = new THREE.Vector3(Math.sin(spot.heading), 0, Math.cos(spot.heading));
    e.set(0.5, spot.heading, 0, 'YXZ'); q.setFromEuler(e);
    m.compose(spot.p.clone().addScaledVector(front, d / 2 + 0.7).setY(2.6), q,
      new THREE.Vector3(w * 0.8, 1, 1.7));
    awnings.setMatrixAt(i, m);
    awnings.setColorAt(i, new THREE.Color(BRIGHTS[i % BRIGHTS.length]));
  });
  walls.castShadow = roofs.castShadow = true;
  walls.receiveShadow = true;
  group.add(walls, roofs, awnings);
}

function buildLighthouse(group) {
  const tower = new THREE.Group();
  tower.position.set(27, 0, -143);
  tower.scale.setScalar(0.85);
  const coral = new THREE.MeshStandardMaterial({ color: 0xff5a47, roughness: 0.7 });
  const white = new THREE.MeshStandardMaterial({ color: 0xfdf6ec, roughness: 0.7 });
  for (let i = 0; i < 7; i++) {
    const r0 = 4.6 - i * 0.34, r1 = 4.6 - (i + 1) * 0.34;
    const band = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, 4.6, 24), i % 2 ? white : coral);
    band.position.y = 2.3 + i * 4.6;
    band.castShadow = true;
    tower.add(band);
  }
  const gallery = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.4, 0.7, 24),
    new THREE.MeshStandardMaterial({ color: 0x17303c, roughness: 0.6 }));
  gallery.position.y = 32.6;
  const lamp = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.7, 2.6, 18),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 2.0, 0.9) }));
  lamp.position.y = 34.2;
  const cap = new THREE.Mesh(new THREE.ConeGeometry(2.5, 2.4, 20), coral);
  cap.position.y = 36.6;
  cap.castShadow = true;
  const beam = new THREE.Mesh(new THREE.ConeGeometry(4.5, 46, 20, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0xffe9a8, transparent: true, opacity: 0.13,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
    }));
  beam.rotation.z = Math.PI / 2 - 0.1;
  beam.position.set(23, 34.2, 0);
  const beamPivot = new THREE.Group();
  beamPivot.add(beam);
  tower.add(gallery, lamp, cap, beamPivot);
  group.add(tower);
  return beamPivot;
}

function bannerTexture(lines, bg, fg) {
  return canvasTexture(1024, 192, (g, w, h) => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.strokeStyle = fg; g.lineWidth = 10; g.strokeRect(14, 14, w - 28, h - 28);
    g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '700 104px "Barlow Condensed", sans-serif';
    g.fillText(lines, w / 2, h / 2 + 4);
  });
}

function buildGantry(group, track) {
  const start = track.pointAt(0, 0, 0);
  const gantry = new THREE.Group();
  gantry.position.copy(start.pos);
  gantry.rotation.y = start.heading;
  const postMat = new THREE.MeshStandardMaterial({ color: 0x17303c, roughness: 0.5, metalness: 0.4 });
  for (const sign of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.9, 10.5, 0.9), postMat);
    post.position.set(sign * 8.6, 5.25, 0);
    post.castShadow = true;
    gantry.add(post);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.75, 16, 12),
      new THREE.MeshStandardMaterial({ color: 0xff5a47, roughness: 0.4 }));
    ball.position.set(sign * 8.6, 10.9, 0);
    gantry.add(ball);
  }
  const truss = new THREE.Mesh(new THREE.BoxGeometry(18.4, 0.7, 0.7), postMat);
  truss.position.y = 10.3;
  gantry.add(truss);
  const front = new THREE.Mesh(new THREE.PlaneGeometry(16.5, 3.1),
    new THREE.MeshStandardMaterial({ map: bannerTexture('FINISH', '#ff5a47', '#fff7e8'), roughness: 0.8 }));
  front.position.set(0, 8.3, 0.45);
  const back = new THREE.Mesh(new THREE.PlaneGeometry(16.5, 3.1),
    new THREE.MeshStandardMaterial({ map: bannerTexture('KITE & CURRENT', '#0d4a5f', '#ffd98a'), roughness: 0.8 }));
  back.position.set(0, 8.3, -0.45);
  back.rotation.y = Math.PI;
  gantry.add(front, back);
  const lights = [];
  for (let i = 0; i < 3; i++) {
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.52, 18, 14),
      new THREE.MeshBasicMaterial({ color: 0x3a3f45 }));
    bulb.position.set((i - 1) * 2.1, 6.2, 0.5);
    gantry.add(bulb);
    lights.push(bulb);
  }
  group.add(gantry);
  return lights;
}

function buildCratesTokensPads(group, track) {
  const crateTex = canvasTexture(256, 256, (g) => {
    const grad = g.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, '#19b8c9'); grad.addColorStop(1, '#0d6e8c');
    g.fillStyle = grad; g.fillRect(0, 0, 256, 256);
    g.strokeStyle = '#eafcff'; g.lineWidth = 16; g.strokeRect(14, 14, 228, 228);
    g.strokeStyle = '#ffd98a'; g.lineWidth = 15; g.lineCap = 'round';
    g.beginPath(); g.arc(128, 128, 58, 0.4, 4.6); g.stroke();
    g.beginPath(); g.arc(128, 128, 30, 3.4, 7.6); g.stroke();
    g.fillStyle = '#fff7e8';
    g.beginPath(); g.moveTo(196, 66); g.lineTo(222, 104); g.lineTo(178, 108); g.fill();
  });
  const crateMat = new THREE.MeshStandardMaterial({
    map: crateTex, roughness: 0.35, emissive: 0x0a4a5a, emissiveIntensity: 0.55,
  });
  const crateGeo = new THREE.BoxGeometry(1.55, 1.55, 1.55);
  const ringGeo = new THREE.TorusGeometry(1.25, 0.09, 10, 28);
  const ringMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.4, 1.8, 2.2) });
  for (const row of track.itemRows) {
    for (let i = 0; i < 5; i++) {
      const lateral = (i - 2) * 2.9;
      const crate = new THREE.Group();
      const box = new THREE.Mesh(crateGeo, crateMat);
      box.castShadow = true;
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = -0.95;
      crate.add(box, ring);
      crate.position.copy(track.pointAt(row.u, lateral, 1.55).pos);
      group.add(crate);
      row.crates.push({ mesh: crate, box, lateral, u: row.u, active: true, respawn: 0, phase: rand() * 6 });
    }
  }
  const tokenGeo = new THREE.CylinderGeometry(0.62, 0.62, 0.14, 20);
  const tokenMat = new THREE.MeshStandardMaterial({
    color: 0xffc53d, roughness: 0.25, metalness: 0.65, emissive: 0x8a5a00, emissiveIntensity: 0.7,
  });
  const rayGeo = new THREE.TorusGeometry(0.82, 0.07, 8, 24);
  for (const token of track.tokens) {
    const mesh = new THREE.Group();
    const disc = new THREE.Mesh(tokenGeo, tokenMat);
    disc.rotation.x = Math.PI / 2;
    const rays = new THREE.Mesh(rayGeo, tokenMat);
    mesh.add(disc, rays);
    mesh.position.copy(token.pos);
    mesh.rotation.y = track.pointAt(token.u).heading;
    group.add(mesh);
    token.mesh = mesh;
  }
  const padTex = canvasTexture(256, 256, (g) => {
    g.fillStyle = '#0d3a4a'; g.fillRect(0, 0, 256, 256);
    g.fillStyle = '#37e0ff';
    for (let i = 0; i < 3; i++) {
      const y = 196 - i * 62;
      g.beginPath();
      g.moveTo(38, y); g.lineTo(128, y - 52); g.lineTo(218, y);
      g.lineTo(218, y - 30); g.lineTo(128, y - 82); g.lineTo(38, y - 30);
      g.closePath(); g.fill();
    }
  });
  const padMat = new THREE.MeshBasicMaterial({ map: padTex, transparent: true, opacity: 0.95 });
  padMat.color.setRGB(1.5, 1.5, 1.5);
  for (const pad of track.boostPads) {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 4.6), padMat);
    mesh.rotation.set(-Math.PI / 2, 0, 0);
    mesh.rotateZ(-pad.heading + Math.PI);
    mesh.position.copy(pad.pos);
    group.add(mesh);
    pad.mesh = mesh;
  }
}

function buildShortcutPier(group, track) {
  const { a, b } = track.shortcut;
  const plankMat = new THREE.MeshStandardMaterial({ color: 0xa9744f, roughness: 0.95 });
  const steps = 26;
  const planks = new THREE.InstancedMesh(new THREE.BoxGeometry(7.5, 0.32, 1.15), plankMat, steps);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  const dir = b.clone().sub(a);
  const heading = Math.atan2(dir.x, dir.z);
  for (let i = 0; i < steps; i++) {
    const t = i / (steps - 1);
    const p = a.clone().lerp(b, t);
    e.set(0, heading, 0); q.setFromEuler(e);
    m.compose(new THREE.Vector3(p.x, p.y - 0.12, p.z), q, new THREE.Vector3(1, 1, 1));
    planks.setMatrixAt(i, m);
    planks.setColorAt(i, new THREE.Color().setHSL(0.07, 0.42, 0.34 + rand() * 0.12));
  }
  planks.receiveShadow = true;
  group.add(planks);
  // Signpost at the entry so the shortcut reads as a choice, not a glitch.
  const entry = track.pointAt(track.shortcut.entryU, track.shortcut.inside * 9.6, 0);
  const sign = new THREE.Group();
  sign.position.copy(entry.pos);
  sign.rotation.y = entry.heading + (track.shortcut.inside > 0 ? -0.5 : 0.5);
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 3.4, 8),
    new THREE.MeshStandardMaterial({ color: 0x6b4a2f, roughness: 1 }));
  post.position.y = 1.7;
  const board = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 1.5),
    new THREE.MeshStandardMaterial({
      map: canvasTexture(640, 172, (g, w, h) => {
        g.fillStyle = '#0d4a5f'; g.fillRect(0, 0, w, h);
        g.fillStyle = '#ffd98a'; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.font = '700 74px "Barlow Condensed", sans-serif';
        g.fillText('PIER SHORTCUT >>', w / 2, h / 2 + 2);
      }), roughness: 0.85, side: THREE.DoubleSide,
    }));
  board.position.y = 3.5;
  sign.add(post, board);
  group.add(sign);
}

function buildProps(group, track) {
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  // Tire stacks guarding the outside of the sharpest bends.
  const tireSpots = [];
  for (let i = 0; i < track.samples.length; i += 4) {
    const s = track.samples[i];
    if (Math.abs(s.curv) > 0.085) {
      const outside = s.curv > 0 ? -1 : 1;
      tireSpots.push(s.pos.clone().addScaledVector(s.side, outside * (track.halfWidth + 3.0)));
    }
  }
  const tires = new THREE.InstancedMesh(new THREE.TorusGeometry(0.54, 0.25, 10, 18),
    new THREE.MeshStandardMaterial({ roughness: 0.9 }), tireSpots.length * 2);
  tireSpots.forEach((p, i) => {
    for (let level = 0; level < 2; level++) {
      e.set(Math.PI / 2, 0, 0); q.setFromEuler(e);
      m.compose(new THREE.Vector3(p.x, p.y + 0.32 + level * 0.58, p.z), q, new THREE.Vector3(1, 1, 1));
      tires.setMatrixAt(i * 2 + level, m);
      tires.setColorAt(i * 2 + level, new THREE.Color([0xff5a47, 0xfdf6ec, 0x2ec4b6][(i + level) % 3]));
    }
  });
  tires.castShadow = true;
  group.add(tires);
  // Lamp posts alternating sides.
  const lampCount = 26;
  const poles = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.09, 0.13, 5.6, 8),
    new THREE.MeshStandardMaterial({ color: 0x27566b, roughness: 0.6 }), lampCount);
  const heads = new THREE.InstancedMesh(new THREE.SphereGeometry(0.34, 12, 10),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.7, 0.8) }), lampCount);
  for (let i = 0; i < lampCount; i++) {
    const u = i / lampCount;
    const sign = i % 2 ? 1 : -1;
    const p = track.pointAt(u, sign * (track.halfWidth + 2.2), 0).pos;
    e.set(0, 0, 0); q.setFromEuler(e);
    m.compose(new THREE.Vector3(p.x, p.y + 2.8, p.z), q, new THREE.Vector3(1, 1, 1));
    poles.setMatrixAt(i, m);
    m.compose(new THREE.Vector3(p.x, p.y + 5.7, p.z), q, new THREE.Vector3(1, 1, 1));
    heads.setMatrixAt(i, m);
  }
  group.add(poles, heads);
  // Palms scattered on the island away from the road.
  const palmMat = new THREE.MeshStandardMaterial({ color: 0x8a6a4a, roughness: 1 });
  const frondMat = new THREE.MeshStandardMaterial({ color: 0x2e9e5b, roughness: 0.9, side: THREE.DoubleSide });
  for (let i = 0; i < 30; i++) {
    const a = rand() * Math.PI * 2, r = 0.45 + rand() * 0.52;
    const x = 22 + Math.cos(a) * 146 * r, z = -84 + Math.sin(a) * 126 * r;
    if (track.nearest(new THREE.Vector3(x, 0, z), Math.floor(rand() * 720)).lateral !== undefined) {
      let minD = Infinity;
      for (let k = 0; k < track.samples.length; k += 12) {
        minD = Math.min(minD, track.samples[k].pos.distanceTo(new THREE.Vector3(x, track.samples[k].pos.y, z)));
      }
      if (minD < 13) continue;
    }
    const palm = new THREE.Group();
    palm.position.set(x, -0.15, z);
    const lean = (rand() - 0.5) * 0.35;
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.34, 6.4, 8), palmMat);
    trunk.position.y = 3.2; trunk.rotation.z = lean; trunk.castShadow = true;
    palm.add(trunk);
    for (let f = 0; f < 7; f++) {
      const frond = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 3.6), frondMat);
      const ang = (f / 7) * Math.PI * 2;
      frond.position.set(Math.cos(ang) * 1.5 - lean * 6, 6.7, Math.sin(ang) * 1.5);
      frond.rotation.set(1.05, -ang, 0, 'YXZ');
      palm.add(frond);
    }
    group.add(palm);
  }
  // Market crane over the chicane.
  const craneBase = track.pointAt(0.46, -17, 0).pos;
  const crane = new THREE.Group();
  crane.position.set(craneBase.x, 0, craneBase.z);
  crane.rotation.y = 0.7;
  const craneMat = new THREE.MeshStandardMaterial({ color: 0xe76f51, roughness: 0.55, metalness: 0.3 });
  for (const [x, z] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.5, 17, 0.5), craneMat);
    leg.position.set(x, 8.5, z); leg.castShadow = true;
    crane.add(leg);
  }
  const jib = new THREE.Mesh(new THREE.BoxGeometry(24, 0.7, 0.7), craneMat);
  jib.position.set(6, 17.4, 0); jib.castShadow = true;
  const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 8, 6), craneMat);
  cable.position.set(15, 13.4, 0);
  const load = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.6, 2.6),
    new THREE.MeshStandardMaterial({ color: 0x2a9d8f, roughness: 0.8 }));
  load.position.set(15, 8.2, 0); load.castShadow = true;
  crane.add(jib, cable, load);
  group.add(crane);
  // Barrels and crates stacked by the market straight.
  const barrels = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.55, 0.55, 1.25, 14),
    new THREE.MeshStandardMaterial({ roughness: 0.8 }), 46);
  for (let i = 0; i < 46; i++) {
    const u = 0.3 + rand() * 0.24;
    const sign = rand() > 0.5 ? 1 : -1;
    const p = track.pointAt(u, sign * (10.5 + rand() * 4), 0).pos;
    e.set(0, rand() * 3, 0); q.setFromEuler(e);
    m.compose(new THREE.Vector3(p.x, Math.max(0.45, p.y - 2.5) + 0.2, p.z), q, new THREE.Vector3(1, 1, 1));
    barrels.setMatrixAt(i, m);
    barrels.setColorAt(i, new THREE.Color(BRIGHTS[i % BRIGHTS.length]));
  }
  barrels.castShadow = true;
  group.add(barrels);
}

function buildKitesBuntingBoats(group, track) {
  const kites = [];
  for (let i = 0; i < 16; i++) {
    const kite = new THREE.Group();
    const shape = new THREE.Shape();
    shape.moveTo(0, 1.5); shape.lineTo(1.05, 0); shape.lineTo(0, -1.9); shape.lineTo(-1.05, 0); shape.closePath();
    const sail = new THREE.Mesh(new THREE.ShapeGeometry(shape),
      new THREE.MeshStandardMaterial({ color: BRIGHTS[i % BRIGHTS.length], roughness: 0.7, side: THREE.DoubleSide }));
    kite.add(sail);
    for (let t = 0; t < 4; t++) {
      const bow = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.22),
        new THREE.MeshStandardMaterial({ color: BRIGHTS[(i + t + 2) % BRIGHTS.length], side: THREE.DoubleSide }));
      bow.position.set(Math.sin(t * 1.7) * 0.35, -2.2 - t * 0.55, 0);
      bow.rotation.z = Math.sin(t * 2.1) * 0.7;
      kite.add(bow);
    }
    const u = rand();
    const anchor = track.pointAt(u, (rand() - 0.5) * 70, 0).pos;
    kite.position.set(anchor.x, 26 + rand() * 22, anchor.z);
    kite.rotation.y = rand() * Math.PI;
    kite.userData = { baseY: kite.position.y, phase: rand() * 9 };
    group.add(kite);
    kites.push(kite);
  }
  // Bunting strings across the road at four landmarks.
  const flagGeo = new THREE.BufferGeometry();
  flagGeo.setAttribute('position', new THREE.Float32BufferAttribute([-0.55, 0, 0, 0.55, 0, 0, 0, -1.25, 0], 3));
  flagGeo.computeVertexNormals();
  const perString = 17;
  const flags = new THREE.InstancedMesh(flagGeo,
    new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.85 }), perString * 4);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  [0.015, 0.36, 0.58, 0.9].forEach((u, s) => {
    const a = track.pointAt(u, -10.5, 7.6).pos;
    const b = track.pointAt(u, 10.5, 7.6).pos;
    const heading = track.pointAt(u).heading;
    for (let i = 0; i < perString; i++) {
      const t = i / (perString - 1);
      const p = a.clone().lerp(b, t);
      p.y -= Math.sin(t * Math.PI) * 1.7;
      e.set(0, heading, 0); q.setFromEuler(e);
      m.compose(p, q, new THREE.Vector3(1, 1, 1));
      flags.setMatrixAt(s * perString + i, m);
      flags.setColorAt(s * perString + i, new THREE.Color(BRIGHTS[(i + s * 2) % BRIGHTS.length]));
    }
  });
  group.add(flags);
  // Sailboats bobbing off the pier.
  const boats = [];
  for (let i = 0; i < 8; i++) {
    const boat = new THREE.Group();
    const hull = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 0.45, 5.6, 8),
      new THREE.MeshStandardMaterial({ color: BRIGHTS[i % BRIGHTS.length], roughness: 0.6 }));
    hull.rotation.x = Math.PI / 2;
    hull.scale.y = 1; hull.scale.x = 0.75;
    hull.position.y = 0.4;
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 6.4, 6),
      new THREE.MeshStandardMaterial({ color: 0x6b4a2f, roughness: 1 }));
    mast.position.y = 3.6;
    const sailShape = new THREE.Shape();
    sailShape.moveTo(0, 0); sailShape.lineTo(0, 5.4); sailShape.lineTo(2.7, 0.4); sailShape.closePath();
    const sail = new THREE.Mesh(new THREE.ShapeGeometry(sailShape),
      new THREE.MeshStandardMaterial({ color: 0xfdf6ec, side: THREE.DoubleSide, roughness: 0.85 }));
    sail.position.y = 1.1;
    boat.add(hull, mast, sail);
    const ang = 2.2 + rand() * 2.4;
    boat.position.set(22 + Math.cos(ang) * (168 + rand() * 55), -1.15, -84 + Math.sin(ang) * (148 + rand() * 50));
    boat.rotation.y = rand() * Math.PI * 2;
    boat.userData = { phase: rand() * 9 };
    group.add(boat);
    boats.push(boat);
  }
  // Crowd on bleachers by the start straight.
  const crowdCount = 110;
  const crowd = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.34, 0.55, 4, 10),
    new THREE.MeshStandardMaterial({ roughness: 0.9 }), crowdCount);
  const standBase = track.pointAt(0.985, -15, 0);
  const stand = new THREE.Mesh(new THREE.BoxGeometry(20, 3.4, 5),
    new THREE.MeshStandardMaterial({ color: 0x457b9d, roughness: 0.85 }));
  stand.position.copy(standBase.pos).y = 1.5;
  stand.rotation.y = standBase.heading;
  group.add(stand);
  for (let i = 0; i < crowdCount; i++) {
    const row = Math.floor(rand() * 3);
    const local = new THREE.Vector3((rand() - 0.5) * 18.5, 3.4 + row * 0.9, (row - 1) * 1.5);
    local.applyAxisAngle(new THREE.Vector3(0, 1, 0), standBase.heading).add(standBase.pos);
    e.set(0, standBase.heading, 0); q.setFromEuler(e);
    m.compose(local, q, new THREE.Vector3(1, 1, 1));
    crowd.setMatrixAt(i, m);
    crowd.setColorAt(i, new THREE.Color(BRIGHTS[i % BRIGHTS.length]));
  }
  group.add(crowd);
  return { kites, boats, crowd };
}

export function buildAnchorHazard() {
  const anchor = new THREE.Group();
  const iron = new THREE.MeshStandardMaterial({ color: 0x2b3440, roughness: 0.45, metalness: 0.75 });
  const shank = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 1.7, 10), iron);
  shank.position.y = 0.85;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.08, 8, 18), iron);
  ring.position.y = 1.85;
  const cross = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.1, 8), iron);
  cross.rotation.z = Math.PI / 2;
  cross.position.y = 1.45;
  anchor.add(shank, ring, cross);
  for (const sign of [-1, 1]) {
    const fluke = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.95, 10), iron);
    fluke.position.set(sign * 0.62, 0.42, 0);
    fluke.rotation.z = sign * -0.85;
    anchor.add(fluke);
  }
  const glow = new THREE.Mesh(new THREE.RingGeometry(0.85, 1.1, 26),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 0.7, 0.3), transparent: true, opacity: 0.85, side: THREE.DoubleSide }));
  glow.rotation.x = -Math.PI / 2;
  glow.position.y = 0.06;
  anchor.add(glow);
  anchor.traverse((o) => { o.castShadow = true; });
  return anchor;
}

export function buildSeagull() {
  const gull = new THREE.Group();
  const white = new THREE.MeshStandardMaterial({ color: 0xfdfbf4, roughness: 0.8 });
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.42, 16, 12), white);
  body.scale.set(0.85, 0.75, 1.7);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.27, 14, 10), white);
  head.position.set(0, 0.22, 0.68);
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.45, 8),
    new THREE.MeshStandardMaterial({ color: 0xffb84d, roughness: 0.7 }));
  beak.rotation.x = Math.PI / 2;
  beak.position.set(0, 0.18, 1.05);
  gull.add(body, head, beak);
  const wings = [];
  for (const sign of [-1, 1]) {
    const wing = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 0.55),
      new THREE.MeshStandardMaterial({ color: 0xe8eef2, side: THREE.DoubleSide, roughness: 0.85 }));
    wing.position.x = sign * 0.95;
    const pivot = new THREE.Group();
    pivot.add(wing);
    gull.add(pivot);
    wings.push({ pivot, sign });
  }
  gull.userData.wings = wings;
  return gull;
}

export function buildConfetti(group) {
  const count = 260;
  const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.34, 0.2),
    new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), count);
  mesh.visible = false;
  mesh.frustumCulled = false;
  const parts = Array.from({ length: count }, () => ({
    pos: new THREE.Vector3(), vel: new THREE.Vector3(), rot: rand() * 9, spin: 2 + rand() * 6,
  }));
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  parts.forEach((_, i) => mesh.setColorAt(i, new THREE.Color(BRIGHTS[i % BRIGHTS.length])));
  group.add(mesh);
  let life = 0;
  return {
    burst(center, spread = 9, height = 13) {
      life = 3.2;
      mesh.visible = true;
      for (const p of parts) {
        p.pos.set(center.x + (rand() - 0.5) * spread, center.y + rand() * 3, center.z + (rand() - 0.5) * spread);
        p.vel.set((rand() - 0.5) * 5, height * (0.5 + rand() * 0.7), (rand() - 0.5) * 5);
      }
    },
    update(dt) {
      if (life <= 0) { mesh.visible = false; return; }
      life -= dt;
      parts.forEach((p, i) => {
        p.vel.y -= 7.5 * dt;
        p.vel.multiplyScalar(1 - 0.55 * dt);
        p.pos.addScaledVector(p.vel, dt);
        p.rot += p.spin * dt;
        e.set(p.rot, p.rot * 1.3, p.rot * 0.6); q.setFromEuler(e);
        m.compose(p.pos, q, new THREE.Vector3(1, 1, 1));
        mesh.setMatrixAt(i, m);
      });
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}

export function buildHarborWorld(scene, track) {
  const group = new THREE.Group();
  scene.add(group);
  buildSeaAndIsland(group);
  buildHouses(group, track);
  const beamPivot = buildLighthouse(group);
  const countdownLights = buildGantry(group, track);
  buildCratesTokensPads(group, track);
  buildShortcutPier(group, track);
  buildProps(group, track);
  const { kites, boats, crowd } = buildKitesBuntingBoats(group, track);
  const confetti = buildConfetti(group);
  return {
    group, countdownLights, confetti,
    update(time, dt) {
      beamPivot.rotation.y = time * 0.35;
      for (const kite of kites) {
        kite.position.y = kite.userData.baseY + Math.sin(time * 0.7 + kite.userData.phase) * 1.6;
        kite.rotation.z = Math.sin(time * 0.9 + kite.userData.phase) * 0.22;
      }
      for (const boat of boats) {
        boat.position.y = -1.15 + Math.sin(time * 0.8 + boat.userData.phase) * 0.22;
        boat.rotation.z = Math.sin(time * 0.6 + boat.userData.phase) * 0.05;
      }
      crowd.position.y = Math.abs(Math.sin(time * 3.2)) * 0.14;
      for (const row of track.itemRows) {
        for (const crate of row.crates) {
          crate.mesh.visible = crate.active;
          if (crate.active) {
            crate.box.rotation.y = time * 1.6 + crate.phase;
            crate.box.position.y = Math.sin(time * 2.4 + crate.phase) * 0.16;
          }
        }
      }
      for (const token of track.tokens) {
        token.mesh.visible = !token.taken;
        if (!token.taken) token.mesh.rotation.y += dt * 2.6;
      }
      const pulse = 1.25 + Math.sin(time * 5) * 0.45;
      for (const pad of track.boostPads) pad.mesh.material.color.setRGB(pulse, pulse, pulse);
      confetti.update(dt);
    },
  };
}
