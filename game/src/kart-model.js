// Procedural kart + driver: clearcoat bodywork, helmet and scarf, spinning
// wheels, drift sparks, boost flames, shield bubble and spin stars.
import * as THREE from '../vendor/three.min.js';

function roundelTexture(number, colorCss) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#fdfbf4'; g.beginPath(); g.arc(64, 64, 60, 0, 7); g.fill();
  g.lineWidth = 9; g.strokeStyle = colorCss; g.stroke();
  g.fillStyle = '#17303c'; g.font = '700 72px "Barlow Condensed", sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(String(number), 64, 68);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const darkRubber = new THREE.MeshStandardMaterial({ color: 0x1c1f24, roughness: 0.95 });
const chrome = new THREE.MeshStandardMaterial({ color: 0xd9e2e8, roughness: 0.25, metalness: 0.9 });

function wheel(radius, width, hubColor) {
  const group = new THREE.Group();
  const tire = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, width, 24), darkRubber);
  tire.rotation.z = Math.PI / 2;
  tire.castShadow = true;
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.55, radius * 0.55, width + 0.04, 18),
    new THREE.MeshStandardMaterial({ color: hubColor, roughness: 0.35, metalness: 0.55 }));
  hub.rotation.z = Math.PI / 2;
  group.add(tire, hub);
  for (let i = 0; i < 5; i++) {
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(width + 0.06, radius * 0.16, radius * 0.9), chrome);
    spoke.rotation.x = (i / 5) * Math.PI;
    group.add(spoke);
  }
  return group;
}

export const KART_BODIES = {
  dart: { topSpeed: 32.5, grip: 7.5, boost: 1.0, nose: 1.25, spoiler: 0.75, wheel: 0.95 },
  gale: { topSpeed: 31, grip: 9, boost: 1.1, nose: 1.0, spoiler: 1.0, wheel: 1.0 },
  anchor: { topSpeed: 29.5, grip: 11, boost: 1.3, nose: 0.82, spoiler: 1.3, wheel: 1.12 },
};

export function buildKart({ color, accent, number, body = 'gale', suit = 0xfdfbf4 }) {
  const spec = KART_BODIES[body];
  const kart = new THREE.Group();
  const paint = new THREE.MeshPhysicalMaterial({
    color, roughness: 0.32, metalness: 0.08, clearcoat: 1, clearcoatRoughness: 0.18,
  });
  const accentMat = new THREE.MeshPhysicalMaterial({
    color: accent, roughness: 0.38, clearcoat: 0.8, clearcoatRoughness: 0.25,
  });
  const add = (mesh, x, y, z) => { mesh.position.set(x, y, z); mesh.castShadow = true; kart.add(mesh); return mesh; };

  // Floor pan and rounded nosecone (kart faces +Z).
  add(new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.22, 2.9), accentMat), 0, 0.34, 0);
  const nose = add(new THREE.Mesh(new THREE.SphereGeometry(0.78, 24, 18), paint), 0, 0.52, 1.28 * spec.nose);
  nose.scale.set(1.12, 0.62, 1.35 * spec.nose);
  const stripe = add(new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.1, 1.7 * spec.nose), accentMat), 0, 0.86, 1.05 * spec.nose);
  stripe.rotation.x = 0.16;
  // Side pods with number roundels.
  const roundel = new THREE.MeshBasicMaterial({ map: roundelTexture(number, `#${new THREE.Color(color).getHexString()}`), transparent: true });
  for (const sign of [-1, 1]) {
    const pod = add(new THREE.Mesh(new THREE.SphereGeometry(0.62, 20, 14), paint), sign * 0.92, 0.55, -0.25);
    pod.scale.set(0.62, 0.66, 1.9);
    const disc = new THREE.Mesh(new THREE.CircleGeometry(0.4, 24), roundel);
    disc.position.set(sign * 1.32, 0.62, -0.25);
    disc.rotation.y = sign * Math.PI / 2;
    kart.add(disc);
  }
  // Rear roundel and tail lights so the hero reads from the chase camera.
  const rearDisc = new THREE.Mesh(new THREE.CircleGeometry(0.42, 24), roundel);
  rearDisc.position.set(0, 0.68, -1.74);
  rearDisc.rotation.y = Math.PI;
  kart.add(rearDisc);
  const tailMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.0, 0.25, 0.18) });
  for (const sign of [-1, 1]) {
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.16, 0.08), tailMat);
    tail.position.set(sign * 0.68, 0.78, -1.72);
    kart.add(tail);
  }
  // Seat, headrest and rear bodywork.
  add(new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.95, 0.28), accentMat), 0, 0.95, -0.95).rotation.x = -0.22;
  add(new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.55, 0.9), paint), 0, 0.62, -1.28);
  // Spoiler on twin struts.
  for (const sign of [-1, 1]) add(new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.62, 0.3), accentMat), sign * 0.72, 1.12, -1.62);
  const wing = add(new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.1, 0.62 * spec.spoiler), paint), 0, 1.46, -1.66);
  wing.rotation.x = -0.18;
  for (const sign of [-1, 1]) add(new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.42, 0.66 * spec.spoiler), accentMat), sign * 1.05, 1.42, -1.66);
  // Exhausts: the boost flames live here.
  const flames = [];
  for (const sign of [-1, 1]) {
    const pipe = add(new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.16, 0.55, 14), chrome), sign * 0.42, 0.55, -1.78);
    pipe.rotation.x = Math.PI / 2;
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.24, 1.5, 14),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.1, 0.25), transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
    flame.rotation.x = -Math.PI / 2;
    flame.position.set(sign * 0.42, 0.55, -2.65);
    flame.visible = false;
    kart.add(flame);
    flames.push(flame);
  }
  // Wheels: front pair steers, all four spin.
  const wheels = [], frontPivots = [];
  const wr = 0.46 * spec.wheel;
  for (const [x, z, front] of [[-1.02, 1.12, 1], [1.02, 1.12, 1], [-1.08, -1.12, 0], [1.08, -1.12, 0]]) {
    const pivot = new THREE.Group();
    pivot.position.set(x, front ? wr * 0.92 : wr, z);
    const w = wheel(front ? wr * 0.92 : wr, 0.42, accent);
    pivot.add(w);
    kart.add(pivot);
    wheels.push(w);
    if (front) frontPivots.push(pivot);
  }
  // Driver: suit torso, glossy helmet with visor, arms to the wheel, scarf.
  const driver = new THREE.Group();
  const suitMat = new THREE.MeshStandardMaterial({ color: suit, roughness: 0.8 });
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.42, 0.5, 6, 14), suitMat);
  torso.position.set(0, 1.12, -0.62); torso.rotation.x = 0.28; torso.castShadow = true;
  const belt = new THREE.Mesh(new THREE.TorusGeometry(0.43, 0.09, 10, 20), accentMat);
  belt.position.set(0, 0.98, -0.55); belt.rotation.x = Math.PI / 2 - 0.28;
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.44, 26, 20),
    new THREE.MeshPhysicalMaterial({ color, roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.08 }));
  helmet.position.set(0, 1.78, -0.48); helmet.castShadow = true;
  const visor = new THREE.Mesh(new THREE.SphereGeometry(0.4, 24, 16, -0.85, 1.7, 1.05, 0.85),
    new THREE.MeshPhysicalMaterial({ color: 0x10222e, roughness: 0.08, metalness: 0.35, clearcoat: 1 }));
  visor.position.copy(helmet.position);
  visor.rotation.y = Math.PI / 2;
  driver.add(torso, belt, helmet, visor);
  for (const sign of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.13, 0.55, 4, 10), suitMat);
    arm.position.set(sign * 0.48, 1.22, -0.18);
    arm.rotation.set(1.15, 0, sign * -0.5);
    arm.castShadow = true;
    driver.add(arm);
  }
  const steering = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.055, 10, 24), darkRubber);
  steering.position.set(0, 1.12, 0.02);
  steering.rotation.x = -0.5;
  driver.add(steering);
  // Scarf: a ribbon of segments that streams behind the helmet.
  const scarfSegs = [];
  const scarfMat = new THREE.MeshStandardMaterial({ color: accent, roughness: 0.85, side: THREE.DoubleSide });
  for (let i = 0; i < 5; i++) {
    const seg = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.34), scarfMat);
    seg.position.set(0, 1.62 - i * 0.05, -0.92 - i * 0.3);
    driver.add(seg);
    scarfSegs.push(seg);
  }
  kart.add(driver);
  // Bubble Shield shell, hidden until the item is used.
  const shield = new THREE.Mesh(new THREE.SphereGeometry(1.95, 28, 20),
    new THREE.MeshPhysicalMaterial({
      color: 0x7fe3ff, transparent: true, opacity: 0.26, roughness: 0.05,
      metalness: 0, clearcoat: 1, side: THREE.DoubleSide, depthWrite: false,
    }));
  shield.position.y = 0.95;
  shield.scale.set(1, 0.82, 1.25);
  shield.visible = false;
  kart.add(shield);
  // Spin stars orbiting the helmet after a hit.
  const stars = new THREE.Group();
  const starMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 1.9, 0.5) });
  for (let i = 0; i < 5; i++) {
    const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.14), starMat);
    const a = (i / 5) * Math.PI * 2;
    star.position.set(Math.cos(a) * 0.72, 0, Math.sin(a) * 0.72);
    stars.add(star);
  }
  stars.position.set(0, 2.42, -0.48);
  stars.visible = false;
  kart.add(stars);
  // Drift sparks: one Points cloud recycled around the rear wheels.
  const sparkCount = 90;
  const sparkPos = new Float32Array(sparkCount * 3);
  const sparkGeo = new THREE.BufferGeometry();
  sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPos, 3));
  const sparkCanvas = document.createElement('canvas');
  sparkCanvas.width = sparkCanvas.height = 64;
  const sg = sparkCanvas.getContext('2d');
  const grad = sg.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.4, 'rgba(255,255,255,0.85)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  sg.fillStyle = grad;
  sg.fillRect(0, 0, 64, 64);
  const sparkTex = new THREE.CanvasTexture(sparkCanvas);
  const sparks = new THREE.Points(sparkGeo, new THREE.PointsMaterial({
    color: 0x57c8ff, size: 0.3, map: sparkTex, transparent: true, opacity: 0.95,
    blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  sparks.visible = false;
  sparks.frustumCulled = false;
  kart.add(sparks);

  return {
    group: kart, wheels, frontPivots, flames, shield, stars, sparks,
    sparkPos, scarfSegs, steering, spec, sparkSeed: Math.random() * 100,
  };
}

// Per-frame kart cosmetics driven by race state: wheel spin/steer, body
// roll in a drift, scarf flutter, boost flames, sparks, shield, stars.
export function animateKart(model, state, time, dt) {
  const spin = state.speed * dt / 0.46;
  for (const w of model.wheels) w.rotation.x += spin;
  for (const p of model.frontPivots) p.rotation.y = state.steerVisual * 0.42;
  model.steering.rotation.z = -state.steerVisual * 1.6;
  model.group.rotation.z = THREE.MathUtils.lerp(model.group.rotation.z, state.roll, 0.18);
  model.scarfSegs.forEach((seg, i) => {
    seg.rotation.x = -1.25 + Math.sin(time * 11 + i * 1.3 + model.sparkSeed) * (0.16 + state.speed * 0.006);
    seg.rotation.y = Math.sin(time * 7 + i) * 0.3 - state.steerVisual * 0.4;
  });
  const boosting = state.boostTimer > 0;
  model.flames.forEach((flame, i) => {
    flame.visible = boosting;
    if (boosting) {
      const flicker = 0.85 + Math.sin(time * 47 + i * 2.4) * 0.3;
      flame.scale.set(flicker, 0.8 + state.speed * 0.02, flicker);
      flame.material.color.setRGB(0.4, 1.3, 2.6); // blue boost flame
      if (state.boostKind === 'tide') flame.material.color.setRGB(0.3, 2.2, 1.6);
    }
  });
  model.shield.visible = state.shieldTimer > 0;
  if (model.shield.visible) model.shield.rotation.y = time * 0.7;
  model.stars.visible = state.spinTimer > 0;
  if (model.stars.visible) model.stars.rotation.y = time * 9;
  const stage = state.driftStage;
  model.sparks.visible = stage > 0;
  if (stage > 0) {
    model.sparks.material.color.set(stage >= 2 ? 0xff9a2e : 0x57c8ff);
    model.sparks.material.size = stage >= 2 ? 0.25 : 0.19;
    const pos = model.sparkPos;
    for (let i = 0; i < pos.length / 3; i++) {
      const life = ((time * 2.6 + i * 0.618 + model.sparkSeed) % 1);
      const side = i % 2 ? 1 : -1;
      pos[i * 3] = side * (1.05 + life * 1.5) + Math.sin(i * 12.9) * 0.2;
      pos[i * 3 + 1] = 0.14 + life * 0.6 - life * life * 0.55;
      pos[i * 3 + 2] = -1.15 - life * 3.4;
    }
    model.sparks.geometry.attributes.position.needsUpdate = true;
  }
}
