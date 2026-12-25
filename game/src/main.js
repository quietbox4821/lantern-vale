// main.js — Lantern Vale game state and loop. An original open-world adventure:
// cross a whole vale on foot, on horseback (Biscuit) and by boat, follow the
// five-task story chain, and relight the shrine. Keyboard + mouse, offline.
import { WORLD, LANDMARKS, biomeAt, scatterDecor, villageHouses } from './world.js';
import { QUESTS, NPCS, SHARDS } from './quests.js';
import {
  drawGround, drawRoadsAndRiver, drawDecor, drawHouse, drawLandmark,
  drawPerson, drawHorse, drawBoat, drawSlime, drawShard, drawMinimap, panel, drawSky,
  drawAmbient, drawVignette,
} from './render.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const VW = 1280, VH = 800;
const params = new URLSearchParams(location.search);
const SHOT = params.get('shot');

const state = {
  t: 0,
  mode: SHOT ? 'play' : 'title', // title | play | dialogue | ending
  dayT: 0.32, // 0 dawn … 0.5 noon … 1 midnight-ish cycle position
  quest: 0,
  shards: SHARDS.map((s) => ({ ...s, taken: false })),
  shardCount: 0,
  lit: false,
  player: { x: 2400, y: 2240, dir: 1, walk: 0, hp: 6, maxHp: 6, stamina: 1, swing: 0, hurtT: 0 },
  mount: null, // null | 'horse' | 'boat'
  horse: { x: 2260, y: 2180, dir: 1, gallop: 0 },
  boat: { x: 3300, y: 2960, dir: 1 },
  slimes: [],
  particles: [],
  dialogue: null,
  toast: null,
  discovered: new Set(['village']),
  banner: null,
  keys: {},
  mouse: { x: 0, y: 0 },
};
const decor = scatterDecor();
const houses = villageHouses();
const npcs = NPCS.map((n) => ({ ...n, walk: Math.random() * 6 }));

function spawnSlimes() {
  const spots = [[3050, 1050], [2850, 760], [3250, 820], [4400, 1300], [1250, 2500], [820, 760], [1150, 420], [980, 820]];
  state.slimes = spots.map(([x, y], i) => ({ x, y, hp: 3, maxHp: 3, t: i * 1.7, hitT: 0, shrine: i >= 5 }));
}
spawnSlimes();

function toast(text, secs = 4) { state.toast = { text, until: state.t + secs }; }
function banner(title, sub) { state.banner = { title, sub, until: state.t + 4.5 }; }

function questTarget() {
  const q = QUESTS[state.quest];
  if (q.id === 'shards') {
    let best = null, bd = Infinity;
    for (const s of state.shards) if (!s.taken) {
      const d = Math.hypot(s.x - state.player.x, s.y - state.player.y);
      if (d < bd) { bd = d; best = s; }
    }
    return best;
  }
  return q.target;
}

function advanceQuest() {
  state.quest = Math.min(state.quest + 1, QUESTS.length - 1);
  const q = QUESTS[state.quest];
  banner(q.title, q.text);
  if (q.id === 'done') state.mode = 'ending';
}

function burst(x, y, color, n = 22) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, sp = 40 + Math.random() * 170;
    state.particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 60, life: 0.9, color, r: 2 + Math.random() * 4 });
  }
}

// ---------- input ----------
addEventListener('keydown', (e) => {
  state.keys[e.key.toLowerCase()] = true;
  if (state.mode === 'title' && (e.key === 'Enter' || e.key === ' ')) startGame();
  else if (state.mode === 'dialogue' && (e.key === ' ' || e.key === 'Enter' || e.key.toLowerCase() === 'e')) nextDialogue();
  else if (state.mode === 'play') {
    if (e.key.toLowerCase() === 'e') interact();
    if (e.key === ' ' || e.key.toLowerCase() === 'j') swing();
  } else if (state.mode === 'ending' && e.key === 'Enter') state.mode = 'play';
  if ([' ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) e.preventDefault();
});
addEventListener('keyup', (e) => { state.keys[e.key.toLowerCase()] = false; });
canvas.addEventListener('mousemove', (e) => {
  const r = canvas.getBoundingClientRect();
  state.mouse.x = (e.clientX - r.left) * (VW / r.width);
  state.mouse.y = (e.clientY - r.top) * (VH / r.height);
});
canvas.addEventListener('click', () => {
  if (state.mode === 'title') startGame();
  else if (state.mode === 'dialogue') nextDialogue();
  else if (state.mode === 'play') swing();
});

function startGame() {
  state.mode = 'play';
  banner('Lantern Vale', QUESTS[0].text);
}

function nearestNpc() {
  let best = null, bd = 120;
  for (const n of npcs) {
    const d = Math.hypot(n.x - state.player.x, n.y - state.player.y);
    if (d < bd) { bd = d; best = n; }
  }
  return best;
}

function interact() {
  const p = state.player;
  if (state.mount) { // dismount
    if (state.mount === 'horse') { state.horse.x = p.x; state.horse.y = p.y; }
    if (state.mount === 'boat') { state.boat.x = p.x; state.boat.y = p.y; }
    state.mount = null;
    toast('You step down. Press E near Biscuit or the boat to ride again.');
    return;
  }
  const npc = nearestNpc();
  if (npc) {
    state.dialogue = { npc, line: 0 };
    state.mode = 'dialogue';
    return;
  }
  if (Math.hypot(state.horse.x - p.x, state.horse.y - p.y) < 130) {
    state.mount = 'horse';
    toast('You mount Biscuit. Gallop with Shift — the vale is wide!');
    return;
  }
  if (Math.hypot(state.boat.x - p.x, state.boat.y - p.y) < 150) {
    state.mount = 'boat';
    toast('You push off in Wren\'s boat. Sail the lake!');
    return;
  }
  const shrine = LANDMARKS.find((l) => l.id === 'shrine');
  if (Math.hypot(shrine.x - p.x, shrine.y - p.y) < 220 && QUESTS[state.quest].id === 'shrine') {
    state.lit = true;
    burst(shrine.x, shrine.y - 60, '#ffd97a', 70);
    toast('The Shrine of First Light blazes — but gloom slimes are coming!');
    advanceQuest();
  }
}

function nextDialogue() {
  const d = state.dialogue;
  if (!d) { state.mode = 'play'; return; }
  d.line++;
  if (d.line >= d.npc.lines.length) {
    const qid = QUESTS[state.quest].id;
    state.dialogue = null;
    state.mode = 'play';
    if (d.npc.name === 'Elder Maren' && qid === 'elder') advanceQuest();
    else if (d.npc.name === 'Keeper Bram' && qid === 'lighthouse') {
      state.shardCount = 0;
      burst(d.npc.x, d.npc.y - 60, '#ffd97a', 50);
      advanceQuest();
    }
  }
}

function swing() {
  const p = state.player;
  if (p.swing > 0 || state.mount === 'boat') return;
  p.swing = 0.32;
  for (const s of state.slimes) {
    if (Math.hypot(s.x - p.x, s.y - p.y) < 118) {
      s.hp--; s.hitT = 0.25;
      s.x += (s.x - p.x) * 0.35; s.y += (s.y - p.y) * 0.35;
      burst(s.x, s.y - 24, '#b388eb', 14);
      if (s.hp <= 0) {
        burst(s.x, s.y - 20, '#ffd97a', 30);
        toast('Gloom slime dispersed!');
        checkBeacon();
      }
    }
  }
  state.slimes = state.slimes.filter((s) => s.hp > 0);
}

function checkBeacon() {
  if (QUESTS[state.quest].id !== 'beacon') return;
  const left = state.slimes.filter((s) => s.shrine && s.hp > 0).length;
  if (left === 0) advanceQuest();
  else toast(`${left} shrine slime${left > 1 ? 's' : ''} still to defeat.`);
}

// ---------- update ----------
function update(dt) {
  state.t += dt;
  if (!SHOT) state.dayT = (state.dayT + dt / 240) % 1;
  const p = state.player;
  p.swing = Math.max(0, p.swing - dt);
  p.hurtT = Math.max(0, p.hurtT - dt);

  if (state.mode === 'play') {
    let dx = 0, dy = 0;
    if (state.keys['a'] || state.keys['arrowleft']) dx -= 1;
    if (state.keys['d'] || state.keys['arrowright']) dx += 1;
    if (state.keys['w'] || state.keys['arrowup']) dy -= 1;
    if (state.keys['s'] || state.keys['arrowdown']) dy += 1;
    const moving = dx !== 0 || dy !== 0;
    const sprint = (state.keys['shift']) && p.stamina > 0.02;
    let speed = state.mount === 'horse' ? (sprint ? 560 : 380) : state.mount === 'boat' ? 330 : sprint ? 340 : 225;
    if (moving) {
      const len = Math.hypot(dx, dy);
      const nx = p.x + (dx / len) * speed * dt;
      const ny = p.y + (dy / len) * speed * dt;
      const b = biomeAt(nx, ny);
      const water = b === 'lake' || b === 'river';
      if (state.mount === 'boat' ? water || biomeAt(p.x, p.y) === 'lake' || b !== 'lake' : !water) {
        // boat may beach at the shore; walkers/horses may not enter deep water
        if (state.mount === 'boat' && !water && Math.hypot(nx - state.boat.x, ny - state.boat.y) > 0) {
          // allow a little beaching so the player can step off
          if (biomeAt(nx + dx * 60, ny + dy * 60) === 'lake' || biomeAt(p.x, p.y) !== 'lake') { p.x = nx; p.y = ny; }
        } else { p.x = nx; p.y = ny; }
      }
      p.x = Math.max(50, Math.min(WORLD.w - 50, p.x));
      p.y = Math.max(50, Math.min(WORLD.h - 50, p.y));
      if (dx !== 0) p.dir = dx > 0 ? 1 : -1;
      // kicked-up dust / splashes while moving (game feel, purely cosmetic)
      if (Math.random() < dt * (sprint || state.mount ? 26 : 15)) {
        const onWater = state.mount === 'boat';
        state.particles.push({
          x: p.x - dx * 16 + (Math.random() - 0.5) * 22,
          y: p.y + 4 + (Math.random() - 0.5) * 10,
          vx: -dx * 26 + (Math.random() - 0.5) * 30, vy: -14 - Math.random() * 22,
          life: 0.55, maxLife: 0.55,
          color: onWater ? 'rgba(220,242,255,0.8)' : 'rgba(226,208,170,0.75)',
          r: 3 + Math.random() * 4, kind: 'dust',
        });
      }
      p.walk += dt * (state.mount ? 13 : sprint ? 12 : 9);
      if (state.mount === 'horse') state.horse.gallop += dt * (sprint ? 15 : 10);
      if (sprint && !state.mount) p.stamina = Math.max(0, p.stamina - dt * 0.32);
    } else if (!state.mount) {
      p.stamina = Math.min(1, p.stamina + dt * 0.22);
    }
    if (state.mount === 'horse') { state.horse.x = p.x; state.horse.y = p.y; state.horse.dir = p.dir; }
    if (state.mount === 'boat') { state.boat.x = p.x; state.boat.y = p.y; state.boat.dir = p.dir; }

    // shard pickup
    for (const s of state.shards) {
      if (!s.taken && Math.hypot(s.x - p.x, s.y - p.y) < 72) {
        s.taken = true; state.shardCount++;
        burst(s.x, s.y, '#ffd97a', 34);
        state.particles.push({ x: s.x, y: s.y, vx: 0, vy: 0, life: 0.6, maxLife: 0.6, color: '#ffd97a', r: 10, kind: 'ring' });
        toast(`Star shard ${state.shardCount} of 5 — found at ${s.where}!`);
        if (state.shardCount >= 5 && QUESTS[state.quest].id === 'shards') advanceQuest();
      }
    }
    // landmark discovery
    for (const lm of LANDMARKS) {
      if (!state.discovered.has(lm.id) && Math.hypot(lm.x - p.x, lm.y - p.y) < 330) {
        state.discovered.add(lm.id);
        banner(lm.name, `Discovered · ${state.discovered.size} of ${LANDMARKS.length} landmarks`);
      }
    }
    // slime AI: hop toward the player when close, hurt on touch
    for (const s of state.slimes) {
      s.t += dt; s.hitT = Math.max(0, s.hitT - dt);
      const d = Math.hypot(p.x - s.x, p.y - s.y);
      if (d < 460 && d > 54) {
        const hop = Math.max(0, Math.sin(s.t * 4.2)) * 150;
        s.x += ((p.x - s.x) / d) * hop * dt;
        s.y += ((p.y - s.y) / d) * hop * dt;
      } else if (d <= 58 && p.hurtT <= 0 && state.mount !== 'boat') {
        p.hp--; p.hurtT = 1.1;
        burst(p.x, p.y - 40, '#e86a6a', 16);
        if (p.hp <= 0) {
          p.hp = p.maxHp; p.x = 2400; p.y = 2240; state.mount = null;
          toast('You wake up in Ember Village, lantern still lit.');
        } else toast('Ouch! Swing with Space or click.');
      }
    }
  }

  for (const pt of state.particles) {
    pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.vy += 260 * dt; pt.life -= dt;
  }
  state.particles = state.particles.filter((pt) => pt.life > 0);
}

// ---------- draw ----------
function nightAmount() {
  // dayT 0.32 ≈ morning, 0.62 dusk, 0.8 deep night, 0.05 dawn
  const d = state.dayT;
  if (d < 0.55) return 0;
  if (d < 0.72) return (d - 0.55) / 0.17;
  if (d < 0.92) return 1;
  return Math.max(0, 1 - (d - 0.92) / 0.13);
}

function draw() {
  const p = state.player;
  const cam = {
    x: Math.max(0, Math.min(WORLD.w - VW, p.x - VW / 2)),
    y: Math.max(0, Math.min(WORLD.h - VH, p.y - VH / 2)),
  };
  const night = nightAmount();
  drawGround(ctx, cam, VW, VH, state.t);
  drawRoadsAndRiver(ctx, cam, state.t);

  // quest target beacon in the world
  const target = questTarget();
  if (target && state.mode !== 'title') {
    const tx = target.x - cam.x, ty = target.y - cam.y;
    if (tx > -80 && tx < VW + 80 && ty > -80 && ty < VH + 80) {
      const bob = Math.sin(state.t * 4) * 8;
      ctx.fillStyle = '#ffd97a'; ctx.strokeStyle = '#8c5a1e'; ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(tx, ty - 118 + bob); ctx.lineTo(tx + 17, ty - 152 + bob); ctx.lineTo(tx - 17, ty - 152 + bob);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      const g = ctx.createRadialGradient(tx, ty, 4, tx, ty, 90);
      g.addColorStop(0, 'rgba(255,217,122,0.4)'); g.addColorStop(1, 'rgba(255,217,122,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(tx, ty, 90, 0, Math.PI * 2); ctx.fill();
    }
  }

  // y-sorted world objects
  const drawables = [];
  for (const item of decor) {
    if (item.x > cam.x - 90 && item.x < cam.x + VW + 90 && item.y > cam.y - 160 && item.y < cam.y + VH + 90)
      drawables.push({ y: item.y, fn: () => drawDecor(ctx, item, cam, state.t) });
  }
  for (const h of houses) drawables.push({ y: h.y + h.h / 2, fn: () => drawHouse(ctx, h, cam, night, state.t) });
  for (const lm of LANDMARKS)
    if (lm.id !== 'village') drawables.push({ y: lm.y + 90, fn: () => drawLandmark(ctx, lm, cam, state.t, state.lit) });
  drawables.push({ y: 2130, fn: () => drawLandmark(ctx, LANDMARKS[0], cam, state.t, state.lit) });
  for (const s of state.shards) if (!s.taken)
    drawables.push({ y: s.y, fn: () => drawShard(ctx, s.x - cam.x, s.y - cam.y, state.t) });
  for (const n of npcs) drawables.push({
    y: n.y,
    fn: () => {
      drawPerson(ctx, n.x - cam.x, n.y - cam.y, { color: n.color, hat: n.hat, walk: Math.sin(state.t * 1.4 + n.walk) * 0.4 });
      if (n.x - cam.x < -60 || n.x - cam.x > VW + 60 || n.y - cam.y < -60 || n.y - cam.y > VH + 60) return; // off-screen: no name plate
      ctx.font = 'bold 15px Georgia'; ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(16,24,43,0.65)';
      const w = ctx.measureText(n.name).width + 16;
      const plateY = Math.max(84, n.y - cam.y - 112); // never slide under the HUD
      const plateX = Math.max(w / 2 + 8, Math.min(VW - w / 2 - 8, n.x - cam.x));
      if (!(plateX > 960 && plateY < 270)) { // keep clear of the minimap
        ctx.beginPath(); ctx.roundRect(plateX - w / 2, plateY, w, 24, 8); ctx.fill();
        ctx.fillStyle = '#fff7e0'; ctx.fillText(n.name, plateX, plateY + 17);
      }
    },
  });
  for (const s of state.slimes) drawables.push({ y: s.y, fn: () => drawSlime(ctx, s.x - cam.x, s.y - cam.y, s.t, s.hp, s.maxHp) });
  if (state.mount !== 'horse') drawables.push({
    y: state.horse.y,
    fn: () => drawHorse(ctx, state.horse.x - cam.x, state.horse.y - cam.y, state.horse.dir, state.t * 2, null),
  });
  if (state.mount !== 'boat') drawables.push({
    y: state.boat.y,
    fn: () => drawBoat(ctx, state.boat.x - cam.x, state.boat.y - cam.y, state.boat.dir, state.t, null),
  });
  drawables.push({
    y: p.y + 1,
    fn: () => {
      const rider = { color: '#31597d', hat: '#b5523c', walk: p.walk, lantern: night > 0.25 };
      if (state.mount === 'horse') drawHorse(ctx, p.x - cam.x, p.y - cam.y, p.dir, state.horse.gallop, rider);
      else if (state.mount === 'boat') drawBoat(ctx, p.x - cam.x, p.y - cam.y, p.dir, state.t, rider);
      else {
        if (p.hurtT > 0 && Math.floor(state.t * 14) % 2) ctx.globalAlpha = 0.45;
        drawPerson(ctx, p.x - cam.x, p.y - cam.y, { ...rider, dir: p.dir, scale: 1.08 });
        ctx.globalAlpha = 1;
        if (p.swing > 0) {
          const prog = (0.32 - p.swing) / 0.32;
          const a = -1.9 + prog * 2.6;
          const start = p.dir > 0 ? a : Math.PI - a - 1.15;
          const cxp = p.x - cam.x, cyp = p.y - cam.y - 34;
          // translucent crescent sweep + bright leading edge
          ctx.fillStyle = `rgba(255,238,190,${0.34 * (1 - prog)})`;
          ctx.beginPath();
          ctx.arc(cxp, cyp, 88, start, start + 1.15);
          ctx.arc(cxp, cyp, 46, start + 1.15, start, true);
          ctx.closePath(); ctx.fill();
          ctx.strokeStyle = 'rgba(255,255,255,0.95)'; ctx.lineWidth = 6; ctx.lineCap = 'round';
          ctx.beginPath(); ctx.arc(cxp, cyp, 84, start + 0.55, start + 1.15); ctx.stroke();
          ctx.strokeStyle = 'rgba(255,217,122,0.6)'; ctx.lineWidth = 3;
          ctx.beginPath(); ctx.arc(cxp, cyp, 66, start, start + 0.9); ctx.stroke();
        }
      }
    },
  });
  drawables.sort((a, b) => a.y - b.y);
  for (const d of drawables) d.fn();

  for (const pt of state.particles) {
    if (pt.kind === 'ring') {
      const prog = 1 - pt.life / (pt.maxLife || 0.6);
      ctx.globalAlpha = Math.max(0, 0.85 * (1 - prog));
      ctx.strokeStyle = pt.color; ctx.lineWidth = 4 - prog * 2.4;
      ctx.beginPath(); ctx.arc(pt.x - cam.x, pt.y - cam.y, 12 + prog * 86, 0, Math.PI * 2); ctx.stroke();
    } else if (pt.kind === 'dust') {
      const prog = 1 - pt.life / (pt.maxLife || 0.55);
      ctx.globalAlpha = Math.max(0, 0.5 * (1 - prog));
      ctx.fillStyle = pt.color;
      ctx.beginPath(); ctx.arc(pt.x - cam.x, pt.y - cam.y, pt.r * (1 + prog * 1.6), 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.globalAlpha = Math.max(0, pt.life);
      ctx.fillStyle = pt.color;
      ctx.beginPath(); ctx.arc(pt.x - cam.x, pt.y - cam.y, pt.r, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.globalAlpha = 1;

  // landmark name plates when near
  ctx.textAlign = 'center';
  for (const lm of LANDMARKS) {
    const d = Math.hypot(lm.x - p.x, lm.y - p.y);
    if (d < 620 && lm.id !== 'village') {
      ctx.font = 'bold 19px Georgia';
      const w = ctx.measureText(lm.name).width + 26;
      ctx.fillStyle = 'rgba(16,24,43,0.62)';
      const plateY = Math.max(84, lm.y - cam.y - 238);
      const plateX = Math.max(w / 2 + 8, Math.min(VW - w / 2 - 8, lm.x - cam.x));
      if (plateX > 950 && plateY < 270) continue; // keep clear of the minimap
      ctx.beginPath(); ctx.roundRect(plateX - w / 2, plateY, w, 32, 10); ctx.fill();
      ctx.fillStyle = '#fff7e0'; ctx.fillText(lm.name, plateX, plateY + 22);
    }
  }

  drawSky(ctx, cam, state.t, night);

  // day/night tint + lantern glow
  if (night > 0) {
    ctx.fillStyle = `rgba(18,24,58,${0.42 * night})`;
    ctx.fillRect(0, 0, VW, VH);
    const g = ctx.createRadialGradient(p.x - cam.x, p.y - cam.y - 30, 30, p.x - cam.x, p.y - cam.y - 30, 330);
    g.addColorStop(0, `rgba(255,205,110,${0.34 * night})`); g.addColorStop(1, 'rgba(255,205,110,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, VW, VH);
  }
  // dusk wash
  const dusk = Math.max(0, 1 - Math.abs(state.dayT - 0.63) / 0.09);
  if (dusk > 0) { ctx.fillStyle = `rgba(255,140,80,${0.14 * dusk})`; ctx.fillRect(0, 0, VW, VH); }

  drawAmbient(ctx, state.t, night);
  drawVignette(ctx, VW, VH, night);

  if (state.mode !== 'title') drawHUD(target);
  if (state.mode === 'title') drawTitle();
  if (state.mode === 'dialogue') drawDialogue();
  if (state.mode === 'ending') drawEnding();
}

function drawHUD(target) {
  const p = state.player;
  // hearts + stamina + shards
  panel(ctx, 18, 18, 252, 96);
  for (let i = 0; i < p.maxHp; i++) {
    ctx.fillStyle = i < p.hp ? '#e84a5f' : 'rgba(255,255,255,0.22)';
    const hx = 44 + i * 34, hy = 48;
    ctx.beginPath();
    ctx.moveTo(hx, hy + 10);
    ctx.bezierCurveTo(hx - 15, hy - 6, hx - 7, hy - 18, hx, hy - 8);
    ctx.bezierCurveTo(hx + 7, hy - 18, hx + 15, hy - 6, hx, hy + 10);
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.beginPath(); ctx.roundRect(34, 72, 196, 12, 6); ctx.fill();
  ctx.fillStyle = '#7ed491'; ctx.beginPath(); ctx.roundRect(34, 72, 196 * p.stamina, 12, 6); ctx.fill();
  ctx.fillStyle = '#fff7e0'; ctx.font = 'bold 16px Georgia'; ctx.textAlign = 'left';
  ctx.fillText(`★ ${state.shardCount} / 5 shards`, 34, 106 - 4);

  // quest tracker
  const q = QUESTS[state.quest];
  ctx.font = '17px Georgia';
  const qLines = wrapLines(q.text, 356);
  const qH = 44 + qLines.length * 22 + (target ? 26 : 8);
  panel(ctx, 18, 128, 392, qH);
  ctx.fillStyle = '#ffd97a'; ctx.font = 'bold 15px Georgia';
  ctx.fillText(`TASK · ${q.title.toUpperCase()}`, 36, 156);
  ctx.fillStyle = '#fff7e0'; ctx.font = '17px Georgia';
  qLines.forEach((line, i) => ctx.fillText(line, 36, 182 + i * 22));
  if (target) {
    const d = Math.round(Math.hypot(target.x - p.x, target.y - p.y) / 10);
    ctx.fillStyle = '#bfe0f2'; ctx.font = '15px Georgia';
    ctx.fillText(`➤ ${target.name || target.where || 'Star shard'} · ${d} m`, 36, 182 + qLines.length * 22 + 6);
  }

  drawMinimap(ctx, state, target);

  // compass: direction letters on their own row, gold task diamond rides a
  // track below them — the two can never overlap (v1 bug).
  panel(ctx, VW / 2 - 190, 18, 380, 56);
  ctx.font = 'bold 16px Georgia'; ctx.textAlign = 'center';
  const dirs = [['W', -150], ['NW', -75], ['N', 0], ['NE', 75], ['E', 150]];
  for (const [label, off] of dirs) {
    ctx.fillStyle = label === 'N' ? '#e86a6a' : label.length > 1 ? 'rgba(255,247,224,0.55)' : 'rgba(255,247,224,0.9)';
    ctx.font = label.length > 1 ? 'bold 12px Georgia' : 'bold 16px Georgia';
    ctx.fillText(label, VW / 2 + off, 42);
  }
  ctx.strokeStyle = 'rgba(255,247,224,0.28)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(VW / 2 - 162, 60); ctx.lineTo(VW / 2 + 162, 60); ctx.stroke();
  for (const off of [-150, -75, 0, 75, 150]) {
    ctx.beginPath(); ctx.moveTo(VW / 2 + off, 55); ctx.lineTo(VW / 2 + off, 65); ctx.stroke();
  }
  if (target) {
    const ang = Math.atan2(target.x - p.x, -(target.y - p.y));
    const cx = VW / 2 + Math.max(-162, Math.min(162, Math.sin(ang) * 162));
    const g = ctx.createRadialGradient(cx, 60, 1, cx, 60, 18);
    g.addColorStop(0, 'rgba(255,217,122,0.75)'); g.addColorStop(1, 'rgba(255,217,122,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, 60, 18, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffd97a'; ctx.strokeStyle = '#8c5a1e'; ctx.lineWidth = 1.8;
    ctx.save(); ctx.translate(cx, 60); ctx.rotate(Math.PI / 4);
    ctx.fillRect(-6.5, -6.5, 13, 13); ctx.strokeRect(-6.5, -6.5, 13, 13); ctx.restore();
  }
  ctx.textAlign = 'left';

  // controls hint
  panel(ctx, 18, VH - 52, 716, 38);
  ctx.fillStyle = 'rgba(255,247,224,0.92)'; ctx.font = '14.5px Georgia';
  ctx.fillText('WASD / arrows move · Shift sprint · E talk / ride / sail · Space or click swing', 34, VH - 28);

  // context prompt
  let prompt = null;
  if (state.mode === 'play') {
    const npc = nearestNpc();
    if (state.mount) prompt = 'E — dismount';
    else if (npc) prompt = `E — talk to ${npc.name}`;
    else if (Math.hypot(state.horse.x - p.x, state.horse.y - p.y) < 130) prompt = 'E — ride Biscuit the horse';
    else if (Math.hypot(state.boat.x - p.x, state.boat.y - p.y) < 150) prompt = 'E — sail Wren\'s boat';
    else if (QUESTS[state.quest].id === 'shrine' && Math.hypot(980 - p.x, 560 - p.y) < 220) prompt = 'E — light the shrine';
  }
  if (prompt) {
    ctx.font = 'bold 18px Georgia';
    const w = ctx.measureText(prompt).width + 36;
    panel(ctx, VW / 2 - w / 2, VH - 118, w, 42);
    ctx.fillStyle = '#ffd97a'; ctx.textAlign = 'center';
    ctx.fillText(prompt, VW / 2, VH - 91);
    ctx.textAlign = 'left';
  }

  if (state.toast && state.t < state.toast.until) {
    ctx.font = 'bold 19px Georgia';
    const w = ctx.measureText(state.toast.text).width + 44;
    panel(ctx, VW / 2 - w / 2, 88, w, 46);
    ctx.fillStyle = '#fff7e0'; ctx.textAlign = 'center';
    ctx.fillText(state.toast.text, VW / 2, 118);
    ctx.textAlign = 'left';
  }
  if (state.banner && state.t < state.banner.until) {
    const a = Math.min(1, (state.banner.until - state.t) / 0.8);
    ctx.globalAlpha = a;
    ctx.textAlign = 'center';
    ctx.font = 'bold 46px Georgia';
    ctx.fillStyle = 'rgba(16,24,43,0.55)';
    ctx.fillText(state.banner.title, VW / 2 + 3, 178 + 3);
    ctx.fillStyle = '#fff7e0';
    ctx.fillText(state.banner.title, VW / 2, 178);
    ctx.font = '20px Georgia'; ctx.fillStyle = '#ffd97a';
    ctx.fillText(state.banner.sub, VW / 2, 214);
    ctx.globalAlpha = 1; ctx.textAlign = 'left';
  }
}

function wrapLines(text, maxW) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const w of words) {
    if (ctx.measureText(line + w).width > maxW && line) { lines.push(line.trim()); line = ''; }
    line += w + ' ';
  }
  if (line.trim()) lines.push(line.trim());
  return lines;
}

function wrapText(text, x, y, maxW, lh) {
  const words = text.split(' ');
  let line = '', yy = y;
  for (const w of words) {
    if (ctx.measureText(line + w).width > maxW && line) { ctx.fillText(line, x, yy); line = ''; yy += lh; }
    line += w + ' ';
  }
  if (line) ctx.fillText(line, x, yy);
}

function drawTitle() {
  // dusk gradient over the live vale + hanging lanterns framing the title
  const g = ctx.createLinearGradient(0, 0, 0, VH);
  g.addColorStop(0, 'rgba(14,20,48,0.38)');
  g.addColorStop(0.55, 'rgba(14,20,48,0.30)');
  g.addColorStop(1, 'rgba(10,14,36,0.82)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, VW, VH);

  for (let i = 0; i < 9; i++) {
    const lx = 90 + i * 137.5;
    const drop = 54 + (i % 3) * 30 + Math.sin(state.t * 1.2 + i * 1.9) * 5;
    const sway = Math.sin(state.t * 0.9 + i * 2.4) * 7;
    ctx.strokeStyle = 'rgba(20,26,44,0.8)'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(lx, -4);
    ctx.quadraticCurveTo(lx + sway * 0.4, drop * 0.6, lx + sway, drop); ctx.stroke();
    const glow = ctx.createRadialGradient(lx + sway, drop + 20, 2, lx + sway, drop + 20, 62);
    glow.addColorStop(0, 'rgba(255,214,110,0.8)'); glow.addColorStop(1, 'rgba(255,214,110,0)');
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(lx + sway, drop + 20, 62, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f7c65c';
    ctx.beginPath(); ctx.roundRect(lx + sway - 13, drop, 26, 38, 9); ctx.fill();
    ctx.strokeStyle = '#8c5a1e'; ctx.lineWidth = 2.4; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(lx + sway - 13, drop + 13); ctx.lineTo(lx + sway + 13, drop + 13);
    ctx.moveTo(lx + sway - 13, drop + 26); ctx.lineTo(lx + sway + 13, drop + 26); ctx.stroke();
    ctx.fillStyle = '#b5523c'; ctx.fillRect(lx + sway - 15, drop - 7, 30, 8);
  }

  ctx.textAlign = 'center';
  ctx.font = 'italic 21px Georgia'; ctx.fillStyle = '#ffd97a';
  ctx.fillText('✦  A N   O P E N - W O R L D   A D V E N T U R E  ✦', VW / 2, 196);
  ctx.font = 'bold 104px Georgia';
  ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillText('Lantern Vale', VW / 2 + 5, 302 + 5);
  const tg = ctx.createLinearGradient(0, 215, 0, 310);
  tg.addColorStop(0, '#fffdf4'); tg.addColorStop(1, '#f2d492');
  ctx.fillStyle = tg; ctx.fillText('Lantern Vale', VW / 2, 302);
  // gold rule with a star
  ctx.strokeStyle = 'rgba(242,193,78,0.9)'; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.moveTo(VW / 2 - 300, 336); ctx.lineTo(VW / 2 - 26, 336);
  ctx.moveTo(VW / 2 + 26, 336); ctx.lineTo(VW / 2 + 300, 336); ctx.stroke();
  ctx.fillStyle = '#f2c14e'; ctx.font = '26px Georgia';
  ctx.fillText('★', VW / 2, 345);
  ctx.font = 'italic 25px Georgia'; ctx.fillStyle = '#ffeec2';
  ctx.fillText('The great lanterns are dimming. Five star shards fell across the vale —', VW / 2, 392);
  ctx.fillText('gather them, and relight the Shrine of First Light.', VW / 2, 426);

  // feature chips
  const chips = ['★ 5 star shards', '🐴 Ride Biscuit', '⛵ Sail the lake', '⌂ 9 landmarks', '☀ Day & night'];
  ctx.font = 'bold 16.5px Georgia';
  const widths = chips.map((c) => ctx.measureText(c).width + 34);
  let cx = VW / 2 - (widths.reduce((a, b) => a + b, 0) + (chips.length - 1) * 12) / 2;
  chips.forEach((c, i) => {
    panel(ctx, cx, 462, widths[i], 40);
    ctx.fillStyle = '#fff7e0'; ctx.textAlign = 'center';
    ctx.fillText(c, cx + widths[i] / 2, 488);
    cx += widths[i] + 12;
  });

  // start pill
  const pulse = 0.82 + Math.sin(state.t * 3.4) * 0.18;
  ctx.save(); ctx.globalAlpha = pulse;
  const bw = 430, bh = 62, bx = VW / 2 - bw / 2, by = 540;
  const bg = ctx.createLinearGradient(0, by, 0, by + bh);
  bg.addColorStop(0, '#f7c65c'); bg.addColorStop(1, '#dd9435');
  ctx.fillStyle = bg;
  ctx.beginPath(); ctx.roundRect(bx, by, bw, bh, 31); ctx.fill();
  ctx.strokeStyle = '#fff3cf'; ctx.lineWidth = 2.6; ctx.stroke();
  ctx.fillStyle = '#3c2a10'; ctx.font = 'bold 27px Georgia'; ctx.textAlign = 'center';
  ctx.fillText('▶  Click or press Enter to begin', VW / 2, by + 41);
  ctx.restore();

  ctx.font = '17px Georgia'; ctx.fillStyle = 'rgba(255,247,224,0.88)'; ctx.textAlign = 'center';
  ctx.fillText('WASD move · Shift sprint · E talk / ride / sail · Space swing · follow the gold route on the map', VW / 2, 656);
  ctx.font = 'italic 15.5px Georgia'; ctx.fillStyle = 'rgba(255,247,224,0.6)';
  ctx.fillText('Meadow · pinewood · desert · snowpeak · one whole vale to cross', VW / 2, 692);
  ctx.textAlign = 'left';
}

function drawDialogue() {
  const d = state.dialogue;
  if (!d) return;
  panel(ctx, 190, VH - 196, VW - 380, 150);
  ctx.fillStyle = '#ffd97a'; ctx.font = 'bold 21px Georgia'; ctx.textAlign = 'left';
  ctx.fillText(d.npc.name, 226, VH - 152);
  ctx.fillStyle = '#fff7e0'; ctx.font = '21px Georgia';
  wrapText(d.npc.lines[d.line], 226, VH - 114, VW - 460, 28);
  ctx.fillStyle = 'rgba(255,247,224,0.7)'; ctx.font = '15px Georgia'; ctx.textAlign = 'right';
  ctx.fillText('Space / click ▸', VW - 226, VH - 66);
  ctx.textAlign = 'left';
}

function drawEnding() {
  ctx.fillStyle = 'rgba(16,24,58,0.55)'; ctx.fillRect(0, 0, VW, VH);
  ctx.textAlign = 'center';
  ctx.font = 'bold 64px Georgia'; ctx.fillStyle = '#fff7e0';
  ctx.fillText('The Vale Shines Again', VW / 2, 330);
  ctx.font = '23px Georgia'; ctx.fillStyle = '#ffd97a';
  ctx.fillText(`Landmarks discovered: ${state.discovered.size} of ${LANDMARKS.length} · the lanterns burn bright`, VW / 2, 386);
  ctx.font = '20px Georgia'; ctx.fillStyle = '#e8eef4';
  ctx.fillText('Press Enter to keep exploring the open world', VW / 2, 452);
  ctx.textAlign = 'left';
}

// ---------- screenshot staging (?shot=cover|village|lake|shrine) ----------
function stageShot(name) {
  const p = state.player;
  state.banner = null; state.toast = null;
  if (name === 'title') {
    p.x = 2620; p.y = 2280; p.dir = 1;
    state.quest = 0; state.dayT = 0.60; state.lit = true; state.mode = 'title';
  } else if (name === 'cover') {
    p.x = 4250; p.y = 3180; state.mount = 'horse'; state.horse.gallop = 1.2;
    state.quest = 2; state.shardCount = 5; state.dayT = 0.6; state.lit = true;
    state.discovered = new Set(['village', 'windmill', 'harbor', 'lighthouse']);
  } else if (name === 'village') {
    p.x = 2310; p.y = 2190; state.quest = 0; state.dayT = 0.34;
  } else if (name === 'lake') {
    p.x = 4180; p.y = 2980; state.mount = 'boat'; state.quest = 2; state.shardCount = 5;
    state.dayT = 0.585; state.lit = true; state.discovered = new Set(['village', 'harbor', 'lighthouse', 'grove']);
  } else if (name === 'shrine') {
    p.x = 880; p.y = 990; state.quest = 4; state.lit = true; state.dayT = 0.68;
    state.discovered = new Set(LANDMARKS.map((l) => l.id));
  }
  if (state.mount === 'horse') { state.horse.x = p.x; state.horse.y = p.y; }
  if (state.mount === 'boat') { state.boat.x = p.x; state.boat.y = p.y; }
  state.t = 12.5;
}
if (SHOT) stageShot(SHOT);

// fit canvas to window while keeping 1280x800 logical size
function fit() {
  const s = Math.min(innerWidth / VW, innerHeight / VH);
  canvas.style.width = `${Math.floor(VW * s)}px`;
  canvas.style.height = `${Math.floor(VH * s)}px`;
}
addEventListener('resize', fit); fit();

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!SHOT) update(dt); else state.t += dt * 0.25;
  draw();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
