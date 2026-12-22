// Arcade kart handling: heading + velocity with lateral grip. Holding a
// drift drops grip and charges a two-stage boost; releasing it fires.
import * as THREE from '../vendor/three.min.js';

export function makeKartState(spec) {
  return {
    pos: new THREE.Vector3(), vel: new THREE.Vector3(), heading: 0,
    speed: 0, steerVisual: 0, roll: 0, spec,
    drifting: false, driftDir: 0, driftCharge: 0, driftStage: 0,
    boostTimer: 0, boostKind: '', spinTimer: 0, spinAngle: 0,
    shieldTimer: 0, slowTimer: 0, magnetTimer: 0,
    offTrack: false, onShortcut: false, sampleIndex: 0, lateral: 0,
    item: null, tokens: 0, tokenBonus: 0,
  };
}

const clamp = THREE.MathUtils.clamp;

// input: { throttle -1..1, steer -1..1, drift bool }
export function stepKart(state, input, dt, track) {
  const spec = state.spec;
  const forward = new THREE.Vector3(Math.sin(state.heading), 0, Math.cos(state.heading));
  const side = new THREE.Vector3(forward.z, 0, -forward.x);
  let fSpeed = state.vel.dot(forward);
  let lSpeed = state.vel.dot(side);

  const spinning = state.spinTimer > 0;
  if (spinning) {
    state.spinTimer -= dt;
    state.spinAngle += (Math.PI * 2 / 1.1) * dt; // exactly one full spin
    fSpeed *= Math.exp(-2.6 * dt);
    lSpeed *= Math.exp(-2.6 * dt);
  }

  // Drift: starts with steer + button at speed, charges blue then orange.
  const wantDrift = input.drift && Math.abs(input.steer) > 0.25 && fSpeed > 13 && !spinning;
  if (wantDrift && !state.drifting) {
    state.drifting = true;
    state.driftDir = Math.sign(input.steer);
    state.driftCharge = 0;
  }
  if (state.drifting) {
    if (!input.drift || fSpeed < 8) {
      if (state.driftStage >= 1) {
        state.boostTimer = Math.max(state.boostTimer, state.driftStage >= 2 ? 1.5 : 0.85);
        state.boostKind = 'drift';
      }
      state.drifting = false;
      state.driftCharge = 0;
      state.driftStage = 0;
    } else {
      state.driftCharge += dt * (0.75 + Math.abs(input.steer) * 0.45);
      state.driftStage = state.driftCharge > 1.55 ? 2 : state.driftCharge > 0.65 ? 1 : 0;
    }
  }

  // Steering scales with speed; drifting turns harder and rolls the body.
  const speedFactor = clamp(Math.abs(fSpeed) / 14, 0, 1) * (1 - clamp(Math.abs(fSpeed) / 90, 0, 0.35));
  const turnRate = state.drifting ? 2.05 : 1.45;
  if (!spinning) {
    const steer = state.drifting
      ? state.driftDir * (0.55 + Math.abs(input.steer) * 0.65)
      : input.steer;
    state.heading += steer * turnRate * speedFactor * dt * Math.sign(fSpeed || 1);
  }
  state.steerVisual = THREE.MathUtils.lerp(state.steerVisual, spinning ? 0 : input.steer, 0.25);
  state.roll = state.drifting ? -state.driftDir * 0.13 : -input.steer * clamp(fSpeed / 60, 0, 0.5) * 0.09;

  // Engine, brake, reverse, boost and surface drag.
  let topSpeed = spec.topSpeed + state.tokenBonus;
  if (state.magnetTimer > 0) topSpeed += 2;
  if (state.boostTimer > 0) { topSpeed += 13; state.boostTimer -= dt; }
  if (state.slowTimer > 0) { topSpeed *= 0.45; state.slowTimer -= dt; }
  if (state.shieldTimer > 0) state.shieldTimer -= dt;
  if (state.magnetTimer > 0) state.magnetTimer -= dt;
  if (state.offTrack && !state.onShortcut) topSpeed = Math.min(topSpeed, 13);

  if (!spinning) {
    if (input.throttle > 0) {
      const pull = state.boostTimer > 0 ? 32 : 21;
      fSpeed += pull * input.throttle * clamp(1 - fSpeed / (topSpeed * 1.12), 0.12, 1) * dt;
    } else if (input.throttle < 0) {
      fSpeed += (fSpeed > 1 ? -34 : -13) * dt;
      fSpeed = Math.max(fSpeed, -9);
    }
  }
  const drag = state.offTrack && !state.onShortcut ? 1.15 : 0.14;
  fSpeed *= Math.exp(-drag * dt * clamp(Math.abs(fSpeed) / 22, 0.25, 1));
  if (fSpeed > topSpeed) fSpeed = THREE.MathUtils.lerp(fSpeed, topSpeed, clamp(dt * 1.6, 0, 1));

  // Grip kills sideways velocity; a drift keeps the slide alive.
  const grip = state.drifting ? 2.1 : spec.grip;
  lSpeed *= Math.exp(-grip * dt);

  const newForward = new THREE.Vector3(Math.sin(state.heading), 0, Math.cos(state.heading));
  const newSide = new THREE.Vector3(newForward.z, 0, -newForward.x);
  state.vel.copy(newForward).multiplyScalar(fSpeed).addScaledVector(newSide, lSpeed);
  state.pos.addScaledVector(state.vel, dt);
  state.speed = fSpeed;

  // Ground height, off-track flag and the soft barrier at the curb.
  const near = track.nearest(state.pos, state.sampleIndex);
  state.sampleIndex = near.index;
  state.lateral = near.lateral;
  state.onShortcut = nearShortcut(state.pos, track);
  state.offTrack = Math.abs(near.lateral) > track.halfWidth + 0.7;
  let groundY = near.groundY;
  if (state.onShortcut) groundY = shortcutY(state.pos, track);
  state.pos.y = THREE.MathUtils.lerp(state.pos.y, groundY, clamp(dt * 14, 0, 1));
  const limit = track.halfWidth + 3.4;
  if (Math.abs(near.lateral) > limit && !state.onShortcut) {
    const push = (Math.abs(near.lateral) - limit) * Math.sign(near.lateral);
    state.pos.addScaledVector(near.sample.side, -push);
    const outward = state.vel.dot(near.sample.side);
    if (Math.sign(outward) === Math.sign(near.lateral)) {
      state.vel.addScaledVector(near.sample.side, -outward * 1.25);
    }
  }
  return near;
}

export function nearShortcut(pos, track) {
  const { a, b } = track.shortcut;
  const ab = b.clone().sub(a);
  const t = clamp(pos.clone().sub(a).dot(ab) / ab.lengthSq(), 0, 1);
  const closest = a.clone().addScaledVector(ab, t);
  const dx = pos.x - closest.x, dz = pos.z - closest.z;
  return dx * dx + dz * dz < 30;
}

function shortcutY(pos, track) {
  const { a, b } = track.shortcut;
  const ab = b.clone().sub(a);
  const t = clamp(pos.clone().sub(a).dot(ab) / ab.lengthSq(), 0, 1);
  return THREE.MathUtils.lerp(a.y, b.y, t);
}

// A hit spins the kart exactly once, unless a Bubble Shield eats it.
export function applyHit(state) {
  if (state.spinTimer > 0) return 'already';
  if (state.shieldTimer > 0) { state.shieldTimer = 0; return 'shielded'; }
  state.spinTimer = 1.1;
  state.spinAngle = 0;
  state.drifting = false;
  state.driftStage = 0;
  state.driftCharge = 0;
  return 'spun';
}
