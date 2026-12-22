// Deterministic screenshot states (?shot=cover|grid|items|finish). Each is
// a real race state a player can reach — same karts, items, HUD and track —
// frozen at a composed moment with a chosen camera.
import * as THREE from '../vendor/three.min.js';
import { placeAt, placeOnGrid, updateStandings } from './race-state.js';

function setRacer(racer, track, dist, lateral, speed) {
  const u = (((dist / track.length) % 1) + 1) % 1;
  placeAt(racer, track, u, lateral, dist);
  const { tangent } = track.pointAt(u, lateral, 0);
  racer.state.vel.copy(tangent).multiplyScalar(speed);
  racer.state.speed = speed;
  return u;
}

function chaseCamera(track, u, lateral, back, side, up, lookAhead, lookSide = 0) {
  const here = track.pointAt(u, lateral, 0);
  const camPos = here.pos.clone()
    .addScaledVector(here.tangent, -back)
    .addScaledVector(here.side, side);
  camPos.y += up;
  const lookAt = here.pos.clone().addScaledVector(here.tangent, lookAhead).addScaledVector(here.side, lookSide);
  lookAt.y += 1.4;
  return { camPos, lookAt, fov: 60 };
}

export function applyShot(name, ctx) {
  const { race, track, world, hud, dropAnchorAt } = ctx;
  const L = track.length;
  const p = race.player;
  const rivals = race.racers.slice(1);
  race.phase = 'shot';
  hud.banner('', '', false);
  hud.standings([], false);
  world.countdownLights.forEach((bulb) => bulb.material.color.set(0x3a3f45));

  if (name === 'grid') {
    placeOnGrid(race, track);
    race.time = 0;
    p.state.item = null;
    world.countdownLights[0].material.color.setRGB(2.4, 0.25, 0.15);
    world.countdownLights[1].material.color.setRGB(2.4, 0.25, 0.15);
    hud.banner('READY', '8 RACERS · 3 LAPS · SUNSPILL HARBOR');
    hud.standings(updateStandings(race), true);
    const behind = track.pointAt(1 - 34.5 / L, 0, 0);
    const camPos = behind.pos.clone(); camPos.y += 8.4;
    const lookAt = track.pointAt(0.012, 0, 0).pos; lookAt.y += 2.6;
    return { camPos, lookAt, fov: 58 };
  }

  if (name === 'items') {
    // Market Chicane, lap 2: crate row ahead, shield just picked up, a
    // rival alongside already bubbled, an anchor waiting on the line.
    const base = L + 0.345 * L;
    const u = setRacer(p, track, base, -1.2, 24);
    p.state.item = 'shield';
    p.state.tokens = 14;
    p.state.drifting = true;
    p.state.driftDir = 1;
    p.state.driftCharge = 0.85;
    p.state.driftStage = 1;
    p.state.steerVisual = 0.7;
    p.state.roll = -0.1;
    p.state.heading += 0.3;
    p.bestLap = 47.8;
    race.time = 74.6;
    const offsets = [16, 9, 2.5, -7, -14, -22, -31];
    const lanes = [-2.5, 2.8, 3.9, -3.2, 1.8, -1.5, 2.4];
    rivals.forEach((r, i) => setRacer(r, track, base + offsets[i], lanes[i], 24));
    rivals[2].state.shieldTimer = 6; // bubble visible alongside
    rivals[1].state.item = 'anchor';
    const anchorSpot = track.pointAt(u + 13 / L, 2.9, 0);
    dropAnchorAt(anchorSpot.pos, rivals[1]);
    hud.standings(updateStandings(race), false);
    return chaseCamera(track, u, -1.2, 6.6, -2.7, 2.9, 15);
  }

  if (name === 'finish') {
    // Crossing the line first on lap 3, confetti up, pack right behind.
    const base = 3 * L + 3;
    const u = setRacer(p, track, base, -0.8, 29);
    p.finished = true;
    p.finishTime = 142.4;
    p.lap = 3;
    p.bestLap = 46.2;
    p.state.item = 'gust';
    p.state.tokens = 19;
    p.state.boostTimer = 0.9;
    p.state.boostKind = 'drift';
    race.time = 142.4;
    const offsets = [-8, -14, -21, -29, -38, -48, -59];
    const lanes = [2.6, -2.8, 0.6, 3.6, -3.8, 1.6, -1.4];
    rivals.forEach((r, i) => { setRacer(r, track, base + offsets[i], lanes[i], 27); r.lap = 3; });
    hud.banner('FINISH — 1st PLACE!', 'BEST LAP 0:46.2 · SUNSPILL HARBOR');
    hud.standings(updateStandings(race), true);
    for (const token of track.tokens) if (token.u < 0.06 || token.u > 0.94) token.taken = true;
    const gantry = track.pointAt(0.004, 0, 0).pos;
    world.confetti.burst(new THREE.Vector3(gantry.x, gantry.y + 6, gantry.z), 15, 7);
    // Camera ahead-side, looking back at the hero crossing under FINISH.
    const ahead = track.pointAt(u + 15 / L, 7.5, 0);
    const camPos = ahead.pos.clone(); camPos.y += 3.4;
    const lookAt = p.state.pos.clone(); lookAt.y += 1.1;
    return { camPos, lookAt, fov: 58 };
  }

  // Cover: full opposite-lock drift around the Lighthouse Hairpin, lap 2,
  // orange stage-2 sparks, rival ahead to hunt, one closing behind.
  const base = L + 0.49 * L;
  const u = setRacer(p, track, base, 0.8, 27);
  p.state.item = 'gust';
  p.state.tokens = 11;
  p.state.drifting = true;
  p.state.driftDir = 1;
  p.state.driftCharge = 1.7;
  p.state.driftStage = 2;
  p.state.steerVisual = 0.85;
  p.state.roll = -0.13;
  p.state.heading += 0.42;
  p.bestLap = 48.2;
  race.time = 83.4;
  const offsets = [8.5, -6.5, -15, -24, -34, -45, -57];
  const lanes = [-1.8, 3.4, -3.4, 1.2, -2.2, 3.8, -0.6];
  rivals.forEach((r, i) => setRacer(r, track, base + offsets[i], lanes[i], 26));
  rivals[1].state.drifting = true;
  rivals[1].state.driftStage = 1;
  rivals[1].state.driftCharge = 0.9;
  rivals[1].state.roll = -0.1;
  updateStandings(race);
  return chaseCamera(track, u, 0.8, 8.0, -3.6, 3.4, 13, 5);
}
