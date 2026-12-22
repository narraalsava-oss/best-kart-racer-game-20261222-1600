// DOM HUD over the WebGL canvas: position, lap, item slot, sector, clock,
// sun tokens, minimap with all 8 racers, standings, speed and drift bar.
import { ITEMS } from './items.js';
import { ordinal, formatTime, TOTAL_LAPS } from './race-state.js';

const $ = (id) => document.getElementById(id);

export class Hud {
  constructor(track) {
    this.track = track;
    this.els = {
      pos: $('pos-text'), lap: $('lap-text'), itemIcon: $('item-icon'),
      itemName: $('item-name'), itemHint: $('item-hint'), sector: $('hud-sector'),
      time: $('time-text'), best: $('best-text'), tokens: $('token-text'),
      speed: $('speed-text'), driftFill: $('drift-fill'), driftLabel: $('drift-label'),
      banner: $('hud-banner'), bannerBig: $('banner-big'), bannerSmall: $('banner-small'),
      standings: $('hud-standings'), map: $('minimap'),
    };
    this.mapCtx = this.els.map.getContext('2d');
    const xs = track.samples.map((s) => s.pos.x);
    const zs = track.samples.map((s) => s.pos.z);
    this.bounds = {
      minX: Math.min(...xs) - 14, maxX: Math.max(...xs) + 14,
      minZ: Math.min(...zs) - 14, maxZ: Math.max(...zs) + 14,
    };
    this.lastItem = undefined;
    this.lastStandings = '';
  }

  mapPoint(pos) {
    const { minX, maxX, minZ, maxZ } = this.bounds;
    const w = this.els.map.width, h = this.els.map.height;
    const scale = Math.min(w / (maxX - minX), h / (maxZ - minZ));
    return [
      w / 2 + (pos.x - (minX + maxX) / 2) * scale,
      h / 2 + (pos.z - (minZ + maxZ) / 2) * scale,
    ];
  }

  drawMinimap(race) {
    const g = this.mapCtx;
    const { width: w, height: h } = this.els.map;
    g.clearRect(0, 0, w, h);
    g.lineJoin = 'round';
    const path = () => {
      g.beginPath();
      this.track.samples.forEach((s, i) => {
        if (i % 6) return;
        const [x, y] = this.mapPoint(s.pos);
        if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
      });
      g.closePath();
    };
    path(); g.strokeStyle = 'rgba(255,90,71,0.9)'; g.lineWidth = 9; g.stroke();
    path(); g.strokeStyle = '#fdf6ec'; g.lineWidth = 5; g.stroke();
    // Pier shortcut as a dashed gold cut.
    const [ax, ay] = this.mapPoint(this.track.shortcut.a);
    const [bx, by] = this.mapPoint(this.track.shortcut.b);
    g.beginPath(); g.moveTo(ax, ay); g.lineTo(bx, by);
    g.strokeStyle = '#ffd98a'; g.lineWidth = 3; g.setLineDash([4, 3]); g.stroke();
    g.setLineDash([]);
    const [sx, sy] = this.mapPoint(this.track.samples[0].pos);
    g.fillStyle = '#17303c';
    g.fillRect(sx - 5, sy - 2, 10, 4);
    for (const racer of race.racers) {
      const [x, y] = this.mapPoint(racer.state.pos);
      g.beginPath();
      g.arc(x, y, racer.isPlayer ? 6 : 4.5, 0, 7);
      g.fillStyle = `#${racer.color.toString(16).padStart(6, '0')}`;
      g.fill();
      g.lineWidth = racer.isPlayer ? 2.6 : 1.4;
      g.strokeStyle = '#ffffff';
      g.stroke();
    }
  }

  banner(big, small = '', show = true) {
    this.els.banner.style.display = show ? 'block' : 'none';
    if (show) {
      this.els.bannerBig.textContent = big;
      this.els.bannerSmall.textContent = small;
    }
  }

  standings(sorted, show) {
    this.els.standings.style.display = show ? 'block' : 'none';
    if (!show) return;
    const html = sorted.map((r) =>
      `<div class="${r.isPlayer ? 'me' : ''}">${r.position}. <span style="color:#${r.color.toString(16).padStart(6, '0')}">●</span> ${r.name}${r.finished ? ' — ' + formatTime(r.finishTime) : ''}</div>`,
    ).join('');
    if (html !== this.lastStandings) {
      this.els.standings.innerHTML = html;
      this.lastStandings = html;
    }
  }

  update(race) {
    const p = race.player;
    const st = p.state;
    this.els.pos.innerHTML = `${ordinal(p.position)}<small> / 8</small>`;
    this.els.lap.textContent = `LAP ${p.lap}/${TOTAL_LAPS}`;
    this.els.sector.textContent = this.track.sectorAt(p.u);
    this.els.time.textContent = formatTime(race.time);
    this.els.best.textContent = `BEST LAP ${formatTime(p.bestLap)}`;
    this.els.tokens.textContent = `SUN TOKENS ${st.tokens}/24`;
    this.els.speed.textContent = String(Math.round(Math.abs(st.speed) * 3.6));
    if (st.item !== this.lastItem) {
      this.lastItem = st.item;
      if (st.item) {
        this.els.itemIcon.innerHTML = ITEMS[st.item].icon;
        this.els.itemName.textContent = ITEMS[st.item].name;
        this.els.itemHint.textContent = ITEMS[st.item].hint;
      } else {
        this.els.itemIcon.innerHTML = '<svg viewBox="0 0 48 48"><rect x="9" y="9" width="30" height="30" rx="6" fill="none" stroke="rgba(255,255,255,.5)" stroke-width="3" stroke-dasharray="6 5"/></svg>';
        this.els.itemName.textContent = 'NO ITEM';
        this.els.itemHint.textContent = 'GRAB A CRATE';
      }
    }
    const charge = Math.min(1, st.driftCharge / 1.55);
    this.els.driftFill.style.width = `${Math.round(charge * 100)}%`;
    this.els.driftFill.style.background = st.driftStage >= 2 ? '#ff9a2e' : '#57c8ff';
    this.els.driftLabel.textContent = st.boostTimer > 0
      ? 'BOOST!'
      : st.driftStage >= 2 ? 'DRIFT BOOST x2 — RELEASE!'
        : st.driftStage >= 1 ? 'DRIFT BOOST x1'
          : 'DRIFT BOOST';
    this.els.driftLabel.style.color = st.driftStage >= 2 || st.boostTimer > 0 ? '#ffb84d' : '#bfeef5';
    this.drawMinimap(race);
  }
}
