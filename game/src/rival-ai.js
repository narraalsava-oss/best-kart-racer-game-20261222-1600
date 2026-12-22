// Rival drivers: pure-pursuit steering to a lookahead point on the spline,
// braking for curvature, light rubber-banding so the pack stays together.
import * as THREE from '../vendor/three.min.js';

export function makeDriverBrain(skill, laneSeed) {
  return {
    skill, // 0.9 .. 1.04 top-speed factor
    lanePhase: laneSeed * 1.7,
    laneAmp: 2.2 + (laneSeed % 3) * 0.9,
    itemTimer: 4 + laneSeed * 1.3,
    wobble: laneSeed * 2.39,
  };
}

export function aiInput(racer, track, playerDist, time) {
  const state = racer.state;
  const brain = racer.brain;
  const lookahead = 11 + Math.abs(state.speed) * 0.62;
  const u = racer.u + lookahead / track.length;
  const lane = Math.sin(time * 0.24 + brain.lanePhase) * brain.laneAmp;
  const target = track.pointAt(u, lane, 0).pos;
  const toTarget = target.clone().sub(state.pos);
  const wanted = Math.atan2(toTarget.x, toTarget.z);
  let diff = wanted - state.heading;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  const steer = THREE.MathUtils.clamp(diff * 2.1, -1, 1);

  // Brake when the road bends hard ahead of the kart.
  const aheadIdx = Math.floor(((racer.u + 26 / track.length) % 1) * track.samples.length);
  const bend = Math.abs(track.samples[aheadIdx].curv);
  const cornerSpeed = THREE.MathUtils.clamp(36 - bend * 42, 14, 34);
  const rubberBand = THREE.MathUtils.clamp(1 + (playerDist - racer.dist) * 0.00045, 0.93, 1.06);
  const targetSpeed = Math.min(cornerSpeed, state.spec.topSpeed * brain.skill * rubberBand);
  const throttle = state.speed > targetSpeed + 2.5 ? -0.55 : 1;
  // Latch the drift once started so the charge can reach stage 2.
  const drift = state.drifting
    ? state.speed > 16 && state.driftCharge < 1.75 &&
      (Math.sign(steer) === state.driftDir || Math.abs(steer) < 0.35)
    : Math.abs(steer) > 0.5 && state.speed > 18 && bend > 0.035;
  return { throttle, steer, drift };
}
