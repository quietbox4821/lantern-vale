// main.js — Lantern Vale game state and loop. An original open-world adventure:
// cross a whole vale on foot, on horseback (Biscuit) and by boat, follow the
// five-task story chain, and relight the shrine. Keyboard + mouse, offline.
import { WORLD, LANDMARKS, biomeAt, scatterDecor, villageHouses } from './world.js';
import { QUESTS, NPCS, SHARDS } from './quests.js';
import {
  drawGround, drawRoadsAndRiver, drawDecor, drawHouse, drawLandmark,
  drawPerson, drawHorse, drawBoat, drawSlime, drawShard, drawMinimap, panel, drawSky,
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
  drawRoadsAndRiver(ctx, cam);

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
  for (const h of houses) drawables.push({ y: h.y + h.h / 2, fn: () => drawHouse(ctx, h, cam, night) });
  for (const lm of LANDMARKS)
    if (lm.id !== 'village') drawables.push({ y: lm.y + 90, fn: () => drawLandmark(ctx, lm, cam, state.t, state.lit) });
  drawables.push({ y: 2130, fn: () => drawLandmark(ctx, LANDMARKS[0], cam, state.t, state.lit) });
  for (const s of state.shards) if (!s.taken)
    drawables.push({ y: s.y, fn: () => drawShard(ctx, s.x - cam.x, s.y - cam.y, state.t) });
  for (const n of npcs) drawables.push({
    y: n.y,
    fn: () => {
      drawPerson(ctx, n.x - cam.x, n.y - cam.y, { color: n.color, hat: n.hat, walk: Math.sin(state.t * 1.4 + n.walk) * 0.4 });
      ctx.font = 'bold 15px Georgia'; ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(16,24,43,0.65)';
      const w = ctx.measureText(n.name).width + 16;
      ctx.beginPath(); ctx.roundRect(n.x - cam.x - w / 2, n.y - cam.y - 112, w, 24, 8); ctx.fill();
      ctx.fillStyle = '#fff7e0'; ctx.fillText(n.name, n.x - cam.x, n.y - cam.y - 95);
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
          const a = -1.9 + (0.32 - p.swing) / 0.32 * 2.6;
          ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 6; ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.arc(p.x - cam.x, p.y - cam.y - 34, 74, p.dir > 0 ? a : Math.PI - a - 0.9, (p.dir > 0 ? a : Math.PI - a - 0.9) + 0.9);
          ctx.stroke();
        }
      }
    },
  });
  drawables.sort((a, b) => a.y - b.y);
  for (const d of drawables) d.fn();

  for (const pt of state.particles) {
    ctx.globalAlpha = Math.max(0, pt.life);
    ctx.fillStyle = pt.color;
    ctx.beginPath(); ctx.arc(pt.x - cam.x, pt.y - cam.y, pt.r, 0, Math.PI * 2); ctx.fill();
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
      ctx.beginPath(); ctx.roundRect(lm.x - cam.x - w / 2, lm.y - cam.y - 238, w, 32, 10); ctx.fill();
      ctx.fillStyle = '#fff7e0'; ctx.fillText(lm.name, lm.x - cam.x, lm.y - cam.y - 216);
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
  panel(ctx, 18, 128, 392, target ? 104 : 82);
  ctx.fillStyle = '#ffd97a'; ctx.font = 'bold 15px Georgia';
  ctx.fillText(`TASK · ${q.title.toUpperCase()}`, 36, 156);
  ctx.fillStyle = '#fff7e0'; ctx.font = '17px Georgia';
  wrapText(q.text, 36, 182, 356, 22);
  if (target) {
    const d = Math.round(Math.hypot(target.x - p.x, target.y - p.y) / 10);
    ctx.fillStyle = '#bfe0f2'; ctx.font = '15px Georgia';
    ctx.fillText(`➤ ${target.name || target.where || 'Star shard'} · ${d} m`, 36, 220);
  }

  drawMinimap(ctx, state, target);

  // compass strip: N/E/S/W ticks plus a gold diamond toward the task
  panel(ctx, VW / 2 - 190, 18, 380, 40);
  ctx.font = 'bold 16px Georgia'; ctx.textAlign = 'center';
  const dirs = [['W', -150], ['N', 0], ['E', 150]];
  for (const [label, off] of dirs) {
    ctx.fillStyle = label === 'N' ? '#e86a6a' : 'rgba(255,247,224,0.85)';
    ctx.fillText(label, VW / 2 + off, 45);
  }
  if (target) {
    const ang = Math.atan2(target.x - p.x, -(target.y - p.y));
    const cx = VW / 2 + Math.sin(ang) * 150;
    ctx.fillStyle = '#ffd97a';
    ctx.save(); ctx.translate(cx, 38); ctx.rotate(Math.PI / 4); ctx.fillRect(-6, -6, 12, 12); ctx.restore();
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
    panel(ctx, VW / 2 - w / 2, 26, w, 46);
    ctx.fillStyle = '#fff7e0'; ctx.textAlign = 'center';
    ctx.fillText(state.toast.text, VW / 2, 56);
    ctx.textAlign = 'left';
  }
  if (state.banner && state.t < state.banner.until) {
    const a = Math.min(1, (state.banner.until - state.t) / 0.8);
    ctx.globalAlpha = a;
    ctx.textAlign = 'center';
    ctx.font = 'bold 46px Georgia';
    ctx.fillStyle = 'rgba(16,24,43,0.55)';
    ctx.fillText(state.banner.title, VW / 2 + 3, 150 + 3);
    ctx.fillStyle = '#fff7e0';
    ctx.fillText(state.banner.title, VW / 2, 150);
    ctx.font = '20px Georgia'; ctx.fillStyle = '#ffd97a';
    ctx.fillText(state.banner.sub, VW / 2, 186);
    ctx.globalAlpha = 1; ctx.textAlign = 'left';
  }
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
  const g = ctx.createLinearGradient(0, 0, 0, VH);
  g.addColorStop(0, 'rgba(16,24,58,0.25)'); g.addColorStop(0.75, 'rgba(16,24,58,0.72)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, VW, VH);
  ctx.textAlign = 'center';
  ctx.font = 'bold 92px Georgia';
  ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fillText('Lantern Vale', VW / 2 + 4, 300 + 4);
  ctx.fillStyle = '#fff7e0'; ctx.fillText('Lantern Vale', VW / 2, 300);
  ctx.font = 'italic 25px Georgia'; ctx.fillStyle = '#ffd97a';
  ctx.fillText('An open-world adventure across meadow, pinewood, desert and snow', VW / 2, 348);
  ctx.font = '20px Georgia'; ctx.fillStyle = '#e8eef4';
  ctx.fillText('Gather the five star shards · ride Biscuit · sail the lake · relight the shrine', VW / 2, 402);
  const pulse = 0.75 + Math.sin(state.t * 3.4) * 0.25;
  ctx.globalAlpha = pulse;
  ctx.font = 'bold 28px Georgia'; ctx.fillStyle = '#ffffff';
  ctx.fillText('Click or press Enter to begin', VW / 2, 492);
  ctx.globalAlpha = 1;
  ctx.font = '17px Georgia'; ctx.fillStyle = 'rgba(255,247,224,0.85)';
  ctx.fillText('WASD move · Shift sprint · E talk / ride / sail · Space swing · follow the gold route on the map', VW / 2, 560);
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
  if (name === 'cover') {
    p.x = 4250; p.y = 3180; state.mount = 'horse'; state.horse.gallop = 1.2;
    state.quest = 2; state.shardCount = 5; state.dayT = 0.6; state.lit = true;
    state.discovered = new Set(['village', 'windmill', 'harbor', 'lighthouse']);
  } else if (name === 'village') {
    p.x = 2310; p.y = 2190; state.quest = 0; state.dayT = 0.34;
  } else if (name === 'lake') {
    p.x = 4180; p.y = 2980; state.mount = 'boat'; state.quest = 2; state.shardCount = 5;
    state.dayT = 0.42; state.discovered = new Set(['village', 'harbor', 'lighthouse', 'grove']);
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
