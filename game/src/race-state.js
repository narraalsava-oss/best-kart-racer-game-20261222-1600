// Race bookkeeping: the 8-racer roster, grid placement, spline progress,
// laps, live positions, lap timing and the finish order.
import { KART_BODIES } from './kart-model.js';
import { makeKartState } from './arcade-physics.js';
import { makeDriverBrain } from './rival-ai.js';
import { gridSlot } from './track-spline.js';

export const TOTAL_LAPS = 3;
export const ROSTER = [
  { name: 'YOU', color: 0xff5a47, accent: 0xffd98a, suit: 0xfdfbf4 },
  { name: 'MIRA', color: 0x2ec4b6, accent: 0x0d4a5f, suit: 0xe6fffa },
  { name: 'JUNIPER', color: 0x9b5de5, accent: 0xfee440, suit: 0xf3e8ff },
  { name: 'TOMAS', color: 0x4d96ff, accent: 0xfdfbf4, suit: 0xe3f0ff },
  { name: 'WREN', color: 0xffb84d, accent: 0xc8553d, suit: 0xfff3e0 },
  { name: 'SOLENNE', color: 0xff6fb5, accent: 0x7b2d8b, suit: 0xffe8f4 },
  { name: 'BRAM', color: 0x57cc5e, accent: 0x14532d, suit: 0xe8f7e8 },
  { name: 'ODILE', color: 0xfee440, accent: 0x17303c, suit: 0xfffbe0 },
];
const AI_SKILLS = [0, 1.02, 1.0, 0.985, 0.97, 0.955, 0.94, 0.925];
const AI_BODIES = ['gale', 'dart', 'gale', 'anchor', 'dart', 'gale', 'anchor', 'gale'];

export function createRace(playerBody = 'gale') {
  const racers = ROSTER.map((entry, i) => ({
    ...entry,
    number: i + 1,
    isPlayer: i === 0,
    body: i === 0 ? playerBody : AI_BODIES[i],
    state: makeKartState(KART_BODIES[i === 0 ? playerBody : AI_BODIES[i]]),
    brain: i === 0 ? null : makeDriverBrain(AI_SKILLS[i], i),
    dist: 0, u: 0, lap: 1, position: i + 1,
    finished: false, finishTime: 0, lapStart: 0, bestLap: Infinity, lastLap: 0,
  }));
  return {
    racers,
    player: racers[0],
    phase: 'title', // title | countdown | racing | paused | finished
    countdown: 0,
    time: 0,
    hazards: [], // dropped anchors { mesh, pos, owner, armTimer }
    gulls: [], // seagull scouts in flight { mesh, target, t }
  };
}

// Player starts 5th: a small comeback story baked into the grid.
const GRID_ORDER = [1, 2, 3, 4, 0, 5, 6, 7]; // roster index per grid slot
export function placeOnGrid(race, track) {
  GRID_ORDER.forEach((rosterIdx, slot) => {
    const racer = race.racers[rosterIdx];
    const { pos, heading, u, back } = gridSlot(track, slot);
    racer.state.pos.copy(pos);
    racer.state.heading = heading;
    racer.state.vel.set(0, 0, 0);
    racer.state.speed = 0;
    racer.state.sampleIndex = Math.floor(u * track.samples.length);
    racer.u = u;
    racer.dist = -back;
    racer.lap = 1;
    racer.finished = false;
    racer.finishTime = 0;
    racer.bestLap = Infinity;
    racer.lapStart = 0;
    racer.state.item = null;
    racer.state.tokens = 0;
    racer.state.tokenBonus = 0;
  });
  updateStandings(race);
}

// Teleport a racer to a spline position with a chosen race distance.
// Used by the deterministic screenshot states and the R reset.
export function placeAt(racer, track, u, lateral, dist) {
  const { pos, heading } = track.pointAt(u, lateral, 0);
  racer.state.pos.copy(pos);
  racer.state.heading = heading;
  racer.state.sampleIndex = Math.floor((((u % 1) + 1) % 1) * track.samples.length);
  racer.u = ((u % 1) + 1) % 1;
  racer.dist = dist;
  racer.lap = Math.min(TOTAL_LAPS, Math.max(1, Math.floor(dist / track.length) + 1));
}

// Fold the kart's spline position into unwrapped race distance, laps and
// lap times. Returns 'lap' / 'finish' when the racer crosses the line.
export function updateProgress(racer, track, raceTime) {
  const near = track.nearest(racer.state.pos, racer.state.sampleIndex);
  let delta = near.u - racer.u;
  if (delta > 0.5) delta -= 1;
  if (delta < -0.5) delta += 1;
  racer.dist += delta * track.length;
  racer.u = near.u;
  const lapNow = Math.floor(racer.dist / track.length) + 1;
  if (lapNow > racer.lap && racer.dist > 0) {
    const lapTime = raceTime - racer.lapStart;
    if (racer.lap >= 1 && lapTime > 5) {
      racer.lastLap = lapTime;
      racer.bestLap = Math.min(racer.bestLap, lapTime);
    }
    racer.lapStart = raceTime;
    if (lapNow > TOTAL_LAPS && !racer.finished) {
      racer.finished = true;
      racer.finishTime = raceTime;
      racer.lap = TOTAL_LAPS;
      return 'finish';
    }
    racer.lap = Math.min(lapNow, TOTAL_LAPS);
    return 'lap';
  }
  return null;
}

export function updateStandings(race) {
  const sorted = [...race.racers].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.dist - a.dist;
  });
  sorted.forEach((racer, i) => { racer.position = i + 1; });
  return sorted;
}

export function ordinal(n) {
  return n + (['th', 'st', 'nd', 'rd'][((n % 100) > 10 && (n % 100) < 14) ? 0 : Math.min(n % 10, 4)] || 'th');
}

export function formatTime(seconds) {
  if (!isFinite(seconds)) return '--:--.-';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}
