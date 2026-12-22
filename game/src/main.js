// KITE & CURRENT — Harbor Kart Grand Prix.
// Main loop: renderer + post, input, race flow (title, countdown, racing,
// pause, results), pickups, item effects, hazards, gulls and the camera.
import * as THREE from '../vendor/three.min.js';
import { buildTrack, buildTrackMeshes } from './track-spline.js';
import { buildHarborWorld, buildSkyAndLights, buildAnchorHazard, buildSeagull } from './harbor-world.js';
import { buildKart, animateKart } from './kart-model.js';
import { stepKart, applyHit } from './arcade-physics.js';
import { aiInput } from './rival-ai.js';
import { ITEMS, rollItem } from './items.js';
import { createRace, placeOnGrid, placeAt, updateProgress, updateStandings, ordinal, formatTime } from './race-state.js';
import { Hud } from './hud.js';
import { HarborAudio } from './audio-synth.js';
import { applyShot } from './shots.js';

const params = new URLSearchParams(location.search);
const shotName = params.get('shot');

const canvas = document.getElementById('game-canvas');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.9;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.setPixelRatio(shotName ? 1.25 : Math.min(devicePixelRatio, 1.75));

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, 16 / 10, 0.1, 1600);
const track = buildTrack();
const { sun, sunDir } = buildSkyAndLights(scene, renderer);
scene.add(buildTrackMeshes(track));
const world = buildHarborWorld(scene, track);
const hud = new Hud(track);
const audio = new HarborAudio();

let race = createRace('gale');
let models = [];
function buildModels() {
  for (const model of models) scene.remove(model.group);
  models = race.racers.map((racer) => {
    const model = buildKart({
      color: racer.color, accent: racer.accent, number: racer.number,
      body: racer.body, suit: racer.suit,
    });
    model.group.rotation.order = 'YXZ';
    scene.add(model.group);
    return model;
  });
}
buildModels();
placeOnGrid(race, track);

const composer = new THREE.EffectComposer(renderer,
  new THREE.WebGLRenderTarget(innerWidth, innerHeight, { samples: 4, type: THREE.HalfFloatType }));
composer.addPass(new THREE.RenderPass(scene, camera));
const bloom = new THREE.UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.22, 0.5, 1.9);
composer.addPass(bloom);
composer.addPass(new THREE.OutputPass());
composer.addPass(new THREE.SMAAPass(innerWidth, innerHeight));

function resize() {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  composer.setSize(innerWidth, innerHeight);
}
addEventListener('resize', resize);
resize();

// ---- input -------------------------------------------------------------
const keys = new Set();
let cameraMode = 0; // 0 chase, 1 far chase, 2 hood
addEventListener('keydown', (event) => {
  if (event.repeat) return;
  keys.add(event.code);
  audio.start();
  if (event.code === 'KeyE') useItem(race.player);
  if (event.code === 'KeyC') cameraMode = (cameraMode + 1) % 3;
  if (event.code === 'KeyR' && race.phase === 'racing') resetPlayerToTrack();
  if (event.code === 'Escape') togglePause();
  if (event.code === 'Enter' && race.phase === 'title') startRace();
});
addEventListener('keyup', (event) => keys.delete(event.code));
canvas.addEventListener('pointerdown', () => {
  audio.start();
  if (race.phase === 'racing') useItem(race.player);
});
function playerInput() {
  const left = keys.has('KeyA') || keys.has('ArrowLeft');
  const right = keys.has('KeyD') || keys.has('ArrowRight');
  const up = keys.has('KeyW') || keys.has('ArrowUp');
  const down = keys.has('KeyS') || keys.has('ArrowDown');
  return {
    throttle: up ? 1 : down ? -1 : 0,
    steer: (left ? 1 : 0) - (right ? 1 : 0),
    drift: keys.has('ShiftLeft') || keys.has('ShiftRight') || keys.has('Space'),
  };
}

// ---- menus -------------------------------------------------------------
let chosenBody = 'gale';
document.querySelectorAll('.kart-card').forEach((card) => {
  card.addEventListener('click', () => {
    document.querySelectorAll('.kart-card').forEach((c) => c.classList.remove('selected'));
    card.classList.add('selected');
    chosenBody = card.dataset.kart;
    audio.start();
  });
});
document.getElementById('start-button').addEventListener('click', () => { audio.start(); startRace(); });
document.getElementById('resume-button').addEventListener('click', togglePause);
document.getElementById('again-button').addEventListener('click', () => {
  document.getElementById('results-screen').style.display = 'none';
  startRace();
});

function startRace() {
  race = createRace(chosenBody);
  buildModels();
  placeOnGrid(race, track);
  for (const row of track.itemRows) for (const crate of row.crates) { crate.active = true; crate.respawn = 0; }
  for (const token of track.tokens) { token.taken = false; token.respawn = 0; }
  for (const hazard of race.hazards) scene.remove(hazard.mesh);
  document.getElementById('title-screen').style.display = 'none';
  document.body.classList.remove('title-mode');
  race.phase = 'countdown';
  race.countdown = 3.6;
  race.time = 0;
  lastCountBeep = 4;
  hud.banner('READY', 'SUNSPILL HARBOR CIRCUIT');
  hud.standings(updateStandings(race), true);
}

function togglePause() {
  if (race.phase === 'racing') {
    race.phase = 'paused';
    document.getElementById('pause-screen').style.display = 'flex';
  } else if (race.phase === 'paused') {
    race.phase = 'racing';
    document.getElementById('pause-screen').style.display = 'none';
  }
}

function resetPlayerToTrack() {
  const p = race.player;
  placeAt(p, track, p.u, 0, p.dist);
  p.state.vel.set(Math.sin(p.state.heading), 0, Math.cos(p.state.heading)).multiplyScalar(9);
  p.state.speed = 9;
  p.state.spinTimer = 0;
}

// ---- items -------------------------------------------------------------
function dropAnchorAt(pos, owner) {
  const mesh = buildAnchorHazard();
  mesh.position.copy(pos);
  mesh.rotation.y = Math.random() * Math.PI;
  scene.add(mesh);
  race.hazards.push({ mesh, pos: pos.clone(), owner, age: 0 });
  return mesh;
}

let toastTimer = 0;
function toast(big, small = '') {
  hud.banner(big, small);
  toastTimer = 1.5;
}

function useItem(racer) {
  const key = racer.state.item;
  if (!key || race.phase !== 'racing') return;
  racer.state.item = null;
  const st = racer.state;
  if (key === 'gust') { st.boostTimer = Math.max(st.boostTimer, 1.7); st.boostKind = 'gust'; }
  if (key === 'tide') { st.boostTimer = Math.max(st.boostTimer, 3.4); st.boostKind = 'tide'; }
  if (key === 'shield') st.shieldTimer = 9;
  if (key === 'magnet') st.magnetTimer = 7;
  if (key === 'anchor') {
    const behind = st.pos.clone().add(new THREE.Vector3(
      -Math.sin(st.heading) * 3.4, 0, -Math.cos(st.heading) * 3.4));
    behind.y = track.nearest(behind, st.sampleIndex).groundY;
    dropAnchorAt(behind, racer);
  }
  if (key === 'gull') {
    const ahead = race.racers.find((r) => r.position === racer.position - 1);
    if (ahead) {
      const mesh = buildSeagull();
      mesh.position.copy(st.pos).y += 2.6;
      scene.add(mesh);
      race.gulls.push({ mesh, from: mesh.position.clone(), target: ahead, t: 0 });
    } else {
      st.boostTimer = Math.max(st.boostTimer, 1.2);
      st.boostKind = 'gust';
    }
  }
  if (racer.isPlayer) {
    if (key === 'gull') audio.gull();
    else if (key === 'shield') audio.shieldPop();
    else audio.boost();
  }
}

// ---- pickups, hazards, contact -----------------------------------------
function updatePickups(dt) {
  for (const row of track.itemRows) {
    for (const crate of row.crates) {
      if (!crate.active) {
        crate.respawn -= dt;
        if (crate.respawn <= 0) crate.active = true;
        continue;
      }
      for (const racer of race.racers) {
        if (racer.state.item) continue;
        const d = racer.state.pos.distanceTo(crate.mesh.position);
        if (d < 2.5) {
          crate.active = false;
          crate.respawn = 7;
          racer.state.item = rollItem(racer.position);
          if (racer.isPlayer) {
            audio.pickup();
            toast(ITEMS[racer.state.item].name, ITEMS[racer.state.item].blurb);
          }
          break;
        }
      }
    }
  }
  for (const token of track.tokens) {
    if (token.taken) {
      token.respawn -= dt;
      if (token.respawn <= 0) token.taken = false;
      continue;
    }
    for (const racer of race.racers) {
      const reach = racer.state.magnetTimer > 0 ? 15 : 2.1;
      if (racer.state.pos.distanceTo(token.pos) < reach) {
        token.taken = true;
        token.respawn = 18;
        racer.state.tokens = Math.min(24, racer.state.tokens + 1);
        racer.state.tokenBonus = Math.min(2.1, Math.floor(racer.state.tokens / 8) * 0.7);
        if (racer.isPlayer) audio.token();
        break;
      }
    }
  }
  for (const pad of track.boostPads) {
    for (const racer of race.racers) {
      const dx = racer.state.pos.x - pad.pos.x;
      const dz = racer.state.pos.z - pad.pos.z;
      if (dx * dx + dz * dz < 7.5 && racer.state.boostTimer < 0.4) {
        racer.state.boostTimer = 1.15;
        racer.state.boostKind = pad.shortcut ? 'tide' : 'pad';
        if (racer.isPlayer) audio.boost();
      }
    }
  }
  for (let i = race.hazards.length - 1; i >= 0; i--) {
    const hazard = race.hazards[i];
    hazard.age += dt;
    hazard.mesh.rotation.y += dt * 0.6;
    for (const racer of race.racers) {
      if (racer === hazard.owner && hazard.age < 2.5) continue;
      if (racer.state.pos.distanceTo(hazard.pos) < 1.8) {
        const result = applyHit(racer.state);
        if (result !== 'already') {
          scene.remove(hazard.mesh);
          race.hazards.splice(i, 1);
          if (racer.isPlayer) {
            if (result === 'shielded') { audio.shieldPop(); toast('SHIELD POPPED!', 'THE BUBBLE ATE THE ANCHOR'); }
            else { audio.hit(); toast('ANCHOR HIT!', 'SPINNING OUT'); }
          }
        }
        break;
      }
    }
  }
  for (let i = race.gulls.length - 1; i >= 0; i--) {
    const gull = race.gulls[i];
    gull.t += dt / 0.95;
    const targetPos = gull.target.state.pos.clone(); targetPos.y += 2.7;
    gull.mesh.position.lerpVectors(gull.from, targetPos, Math.min(1, gull.t));
    gull.mesh.position.y += Math.sin(Math.min(1, gull.t) * Math.PI) * 3.2;
    gull.mesh.lookAt(targetPos);
    for (const { pivot, sign } of gull.mesh.userData.wings) {
      pivot.rotation.z = sign * Math.sin(performance.now() * 0.03) * 0.75;
    }
    if (gull.t >= 1) {
      const result = applyHit(gull.target.state);
      if (result === 'spun') gull.target.state.slowTimer = 2.4;
      if (gull.target.isPlayer) {
        if (result === 'shielded') { audio.shieldPop(); toast('SHIELD POPPED!', 'THE GULL BOUNCED OFF'); }
        else { audio.hit(); toast('SEAGULL SCOUT!', 'SLOWED BY A VERY RUDE GULL'); }
      }
      scene.remove(gull.mesh);
      race.gulls.splice(i, 1);
    }
  }
  // Kart-to-kart shove: soft push apart, a little speed traded.
  for (let i = 0; i < race.racers.length; i++) {
    for (let j = i + 1; j < race.racers.length; j++) {
      const a = race.racers[i].state, b = race.racers[j].state;
      const delta = b.pos.clone().sub(a.pos);
      delta.y = 0;
      const d = delta.length();
      if (d > 0.01 && d < 2.35) {
        const push = delta.normalize().multiplyScalar((2.35 - d) * 0.5);
        a.pos.sub(push);
        b.pos.add(push);
        const trade = (a.speed - b.speed) * 0.12;
        a.vel.addScaledVector(push, -trade);
        b.vel.addScaledVector(push, trade);
      }
    }
  }
}

// ---- race flow -----------------------------------------------------------
let lastCountBeep = 4;
let finishDelay = 0;
function updateRace(dt, time) {
  if (race.phase === 'countdown') {
    race.countdown -= dt;
    const n = Math.ceil(race.countdown);
    world.countdownLights.forEach((bulb, i) => {
      bulb.material.color.setRGB(...(race.countdown > 0.6 && i < 4 - n ? [2.4, 0.25, 0.15] : [0.23, 0.25, 0.27]));
    });
    if (n !== lastCountBeep && n >= 1 && n <= 3) {
      lastCountBeep = n;
      hud.banner(String(n), 'GET READY');
      audio.countBeep(false);
    }
    if (race.countdown <= 0) {
      race.phase = 'racing';
      world.countdownLights.forEach((bulb) => bulb.material.color.setRGB(0.3, 2.4, 0.5));
      hud.banner('GO!', 'FIRST TO THE FINISH');
      toastTimer = 1.2;
      audio.countBeep(true);
      hud.standings([], false);
    }
    return;
  }
  if (race.phase !== 'racing') return;
  race.time += dt;
  const playerDist = race.player.dist;
  for (const racer of race.racers) {
    if (racer.finished && !racer.isPlayer) {
      // Finished rivals cruise on so the world stays alive.
      stepKart(racer.state, aiInput(racer, track, playerDist, time), dt, track);
      updateProgress(racer, track, race.time);
      continue;
    }
    const input = racer.isPlayer
      ? playerInput()
      : aiInput(racer, track, playerDist, time);
    stepKart(racer.state, input, dt, track);
    const event = updateProgress(racer, track, race.time);
    if (!racer.isPlayer && racer.state.item) {
      racer.brain.itemTimer -= dt;
      if (racer.brain.itemTimer <= 0) {
        useItem(racer);
        racer.brain.itemTimer = 3.5 + Math.random() * 5;
      }
    }
    if (event === 'lap' && racer.isPlayer) {
      racer.state.tokens = 0;
      toast(racer.lap === 3 ? 'FINAL LAP!' : `LAP ${racer.lap}`, `LAST LAP ${formatTime(racer.lastLap)}`);
      audio.countBeep(true);
    }
    if (event === 'finish' && racer.isPlayer) {
      finishDelay = 2.6;
      world.confetti.burst(racer.state.pos.clone().add(new THREE.Vector3(0, 5, 0)), 13, 11);
      audio.fanfare();
      toast('FINISH!', `${ordinal(racer.position)} PLACE`);
    }
  }
  updateStandings(race);
  updatePickups(dt);
  if (race.player.finished) {
    finishDelay -= dt;
    if (finishDelay <= 0 && race.phase === 'racing') showResults();
  }
  const p = race.player.state;
  audio.engine(Math.abs(p.speed) / 44, p.drifting, p.boostTimer > 0);
}

function showResults() {
  race.phase = 'finished';
  const sorted = updateStandings(race);
  document.getElementById('results-title').textContent =
    `FINISH — ${ordinal(race.player.position)} PLACE`;
  document.getElementById('results-table').innerHTML = sorted.map((r) =>
    `<div class="${r.isPlayer ? 'me' : ''}">${r.position}. ${r.name} — ${r.finished ? formatTime(r.finishTime) : `+${Math.max(0, Math.round((sorted[0].dist - r.dist) / 26))}s`}</div>`,
  ).join('') + `<div style="font-size:19px;color:#bfeef5">BEST LAP ${formatTime(race.player.bestLap)} · SUN TOKENS ${race.player.state.tokens}/24</div>`;
  document.getElementById('results-screen').style.display = 'flex';
}

// ---- camera --------------------------------------------------------------
const camPos = new THREE.Vector3(0, 8, 26);
const camLook = new THREE.Vector3();
let shotCamera = null;
function updateCamera(dt, time) {
  const p = race.player.state;
  if (shotCamera) {
    camera.position.copy(shotCamera.camPos);
    camera.fov = shotCamera.fov;
    camera.updateProjectionMatrix();
    camera.lookAt(shotCamera.lookAt);
    return;
  }
  let desired, look;
  if (race.phase === 'title') {
    const a = time * 0.07;
    desired = new THREE.Vector3(Math.sin(a) * 30, 9 + Math.sin(time * 0.3) * 1.5, -6 + Math.cos(a) * 30);
    look = track.pointAt(0.99, 0, 0).pos.clone(); look.y += 2;
  } else if (cameraMode === 2) {
    const fwd = new THREE.Vector3(Math.sin(p.heading), 0, Math.cos(p.heading));
    desired = p.pos.clone().addScaledVector(fwd, 0.4); desired.y += 1.85;
    look = p.pos.clone().addScaledVector(fwd, 24); look.y += 1.2;
    camera.position.copy(desired);
    camera.lookAt(look);
    camera.fov = THREE.MathUtils.lerp(camera.fov, p.boostTimer > 0 ? 72 : 64, 0.08);
    camera.updateProjectionMatrix();
    camPos.copy(desired); camLook.copy(look);
    return;
  } else {
    const back = cameraMode === 1 ? 11.5 : 7.4;
    const up = cameraMode === 1 ? 5.2 : 3.1;
    const fwd = new THREE.Vector3(Math.sin(p.heading), 0, Math.cos(p.heading));
    const side = new THREE.Vector3(fwd.z, 0, -fwd.x);
    desired = p.pos.clone().addScaledVector(fwd, -back)
      .addScaledVector(side, -p.steerVisual * 1.1);
    desired.y = p.pos.y + up;
    look = p.pos.clone().addScaledVector(fwd, 13);
    look.y = p.pos.y + 1.5;
  }
  const k = 1 - Math.exp(-dt * (race.phase === 'title' ? 1.6 : 5.2));
  camPos.lerp(desired, k);
  camLook.lerp(look, 1 - Math.exp(-dt * 7));
  camera.position.copy(camPos);
  camera.lookAt(camLook);
  const targetFov = race.player.state.boostTimer > 0 ? 70 : 62;
  if (Math.abs(camera.fov - targetFov) > 0.05) {
    camera.fov = THREE.MathUtils.lerp(camera.fov, targetFov, 0.07);
    camera.updateProjectionMatrix();
  }
}

function syncModels(time, dt) {
  race.racers.forEach((racer, i) => {
    const model = models[i];
    const st = racer.state;
    model.group.position.copy(st.pos);
    const sample = track.samples[st.sampleIndex];
    model.group.rotation.y = st.heading + (st.spinTimer > 0 ? st.spinAngle : 0);
    model.group.rotation.x = -Math.asin(THREE.MathUtils.clamp(sample.tangent.y, -0.5, 0.5)) * 0.85;
    animateKart(model, st, time, dt);
  });
  // Shadow frustum rides with the hero so kart shadows stay crisp.
  const hero = race.player.state.pos;
  sun.position.copy(hero).addScaledVector(sunDir, 150);
  sun.target.position.copy(hero);
}

// ---- boot / shot mode ------------------------------------------------------
if (shotName) {
  document.getElementById('title-screen').style.display = 'none';
  document.body.classList.remove('title-mode');
  shotCamera = applyShot(shotName, { race, track, world, hud, dropAnchorAt });
  syncModels(4.2, 0.016);
  hud.update(race);
}
window.__game = { race: () => race, track, startRace, useItem, scene, camera, renderer, sun, bloom, composer };

const clock = new THREE.Clock();
let frames = 0;
function frame() {
  requestAnimationFrame(frame);
  const dt = Math.min(clock.getDelta(), 0.05);
  const time = clock.elapsedTime;
  if (race.phase !== 'paused') {
    if (!shotName) updateRace(dt, time);
    if (toastTimer > 0) {
      toastTimer -= dt;
      if (toastTimer <= 0 && race.phase === 'racing') hud.banner('', '', false);
    }
    world.update(shotName ? 4.2 + time * 0.35 : time, shotName ? dt * 0.22 : dt);
    syncModels(shotName ? 4.2 + time : time, dt);
    updateCamera(dt, time);
    hud.update(race);
  }
  composer.render();
  frames++;
  if (shotName && frames === 3) {
    document.fonts.ready.then(() => { window.__shotReady = true; });
  }
}
frame();
