// render.js — all canvas painting for Lantern Vale: terrain tiles, roads,
// landmarks, characters, the minimap with its route line, and the HUD.
import { WORLD, LAKE, PEAK, DESERT, FOREST, LANDMARKS, ROADS, RIVER, BRIDGE, biomeAt, BIOME_COLORS } from './world.js';

const TILE = 120;

export function drawGround(ctx, cam, vw, vh, t) {
  const x0 = Math.max(0, Math.floor(cam.x / TILE) * TILE);
  const y0 = Math.max(0, Math.floor(cam.y / TILE) * TILE);
  for (let y = y0; y < cam.y + vh + TILE; y += TILE) {
    for (let x = x0; x < cam.x + vw + TILE; x += TILE) {
      const b = biomeAt(x + TILE / 2, y + TILE / 2);
      const cols = BIOME_COLORS[b];
      const pick = Math.abs(((x / TILE) * 73856093) ^ ((y / TILE) * 19349663)) % 3;
      ctx.fillStyle = cols[pick];
      ctx.fillRect(x - cam.x, y - cam.y, TILE + 1, TILE + 1);
      if (b === 'lake' || b === 'river') {
        ctx.strokeStyle = 'rgba(255,255,255,0.18)';
        ctx.lineWidth = 2;
        const wob = Math.sin(t * 1.6 + (x + y) * 0.01) * 8;
        ctx.beginPath();
        ctx.moveTo(x - cam.x + 14 + wob, y - cam.y + TILE * 0.55);
        ctx.quadraticCurveTo(x - cam.x + TILE / 2, y - cam.y + TILE * 0.4, x - cam.x + TILE - 14 + wob, y - cam.y + TILE * 0.55);
        ctx.stroke();
      }
    }
  }
  // soft biome washes so regions read as places, not checkerboards
  const wash = (x, y, rx, ry, color) => {
    const g = ctx.createRadialGradient(x - cam.x, y - cam.y, 40, x - cam.x, y - cam.y, Math.max(rx, ry));
    g.addColorStop(0, color); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.save(); ctx.translate(x - cam.x, y - cam.y); ctx.scale(1, ry / rx); ctx.translate(-(x - cam.x), -(y - cam.y));
    ctx.beginPath(); ctx.arc(x - cam.x, y - cam.y, rx, 0, Math.PI * 2); ctx.fill(); ctx.restore();
  };
  wash(FOREST.x, FOREST.y, FOREST.rx, FOREST.ry, 'rgba(30,80,40,0.20)');
  wash(DESERT.x, DESERT.y, DESERT.rx, DESERT.ry, 'rgba(255,220,150,0.22)');
  wash(PEAK.x, PEAK.y, PEAK.r, PEAK.r, 'rgba(255,255,255,0.28)');
  wash(LAKE.x, LAKE.y, LAKE.rx + 90, LAKE.ry + 90, 'rgba(240,220,170,0.35)'); // sandy shore
  wash(LAKE.x, LAKE.y, LAKE.rx, LAKE.ry, 'rgba(50,110,175,0.30)');
}

export function drawRoadsAndRiver(ctx, cam) {
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  // river banks then water
  for (const [w, style] of [[132, '#c9b183'], [112, '#4b8cc2'], [70, '#5a99c9']]) {
    ctx.strokeStyle = style; ctx.lineWidth = w;
    ctx.beginPath();
    RIVER.forEach(([x, y], i) => (i ? ctx.lineTo(x - cam.x, y - cam.y) : ctx.moveTo(x - cam.x, y - cam.y)));
    ctx.stroke();
  }
  // dirt roads with a lighter centre
  for (const [w, style] of [[58, '#b99a68'], [44, '#cdb083'], [10, 'rgba(255,244,214,0.5)']]) {
    ctx.strokeStyle = style; ctx.lineWidth = w;
    if (w === 10) ctx.setLineDash([26, 30]); else ctx.setLineDash([]);
    for (const road of ROADS) {
      ctx.beginPath();
      road.forEach(([x, y], i) => (i ? ctx.lineTo(x - cam.x, y - cam.y) : ctx.moveTo(x - cam.x, y - cam.y)));
      ctx.stroke();
    }
  }
  ctx.setLineDash([]);
  // wooden bridge over the river
  const bx = BRIDGE.x - cam.x, by = BRIDGE.y - cam.y;
  ctx.save(); ctx.translate(bx, by); ctx.rotate(-0.62);
  ctx.fillStyle = '#8c5a3b'; ctx.fillRect(-150, -34, 300, 68);
  ctx.fillStyle = '#a06a44';
  for (let i = -140; i < 150; i += 28) ctx.fillRect(i, -34, 20, 68);
  ctx.fillStyle = '#6e452a'; ctx.fillRect(-150, -44, 300, 10); ctx.fillRect(-150, 34, 300, 10);
  ctx.restore();
}

function shadow(ctx, x, y, rx, ry) {
  ctx.fillStyle = 'rgba(20,30,20,0.25)';
  ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
}

export function drawDecor(ctx, item, cam, t) {
  const x = item.x - cam.x, y = item.y - cam.y, s = item.s;
  if (item.kind === 'grass') {
    ctx.strokeStyle = item.biome === 'desert' ? '#c9a95e' : item.biome === 'snow' ? '#c7d6e2' : '#5d9448';
    ctx.lineWidth = 2;
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath(); ctx.moveTo(x + i * 5 * s, y);
      ctx.quadraticCurveTo(x + i * 7 * s, y - 10 * s, x + i * 9 * s + Math.sin(t * 2 + item.x) * 2, y - 16 * s); ctx.stroke();
    }
  } else if (item.kind === 'flower') {
    const cols = ['#e86a92', '#f2c14e', '#ffffff', '#b388eb'];
    ctx.fillStyle = cols[Math.floor(item.hue * 4)];
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      ctx.beginPath(); ctx.arc(x + Math.cos(a) * 5 * s, y + Math.sin(a) * 5 * s, 4.4 * s, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = '#f7d154'; ctx.beginPath(); ctx.arc(x, y, 3.4 * s, 0, Math.PI * 2); ctx.fill();
  } else if (item.kind === 'rock') {
    shadow(ctx, x, y + 4 * s, 20 * s, 7 * s);
    ctx.fillStyle = item.biome === 'snow' ? '#aebfcc' : '#8d9299';
    ctx.beginPath();
    ctx.moveTo(x - 20 * s, y + 6 * s); ctx.lineTo(x - 10 * s, y - 14 * s); ctx.lineTo(x + 8 * s, y - 20 * s);
    ctx.lineTo(x + 20 * s, y + 4 * s); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath(); ctx.moveTo(x - 10 * s, y - 14 * s); ctx.lineTo(x + 8 * s, y - 20 * s); ctx.lineTo(x + 4 * s, y - 4 * s); ctx.closePath(); ctx.fill();
  } else if (item.kind === 'cactus') {
    shadow(ctx, x, y + 6 * s, 16 * s, 6 * s);
    ctx.fillStyle = '#4d8a5a';
    const rr = (a, b, w, h, r) => { ctx.beginPath(); ctx.roundRect(a, b, w, h, r); ctx.fill(); };
    rr(x - 8 * s, y - 52 * s, 16 * s, 58 * s, 8 * s);
    rr(x - 24 * s, y - 38 * s, 12 * s, 26 * s, 6 * s); rr(x + 12 * s, y - 46 * s, 12 * s, 30 * s, 6 * s);
    ctx.fillStyle = '#e86a92'; ctx.beginPath(); ctx.arc(x, y - 56 * s, 5 * s, 0, Math.PI * 2); ctx.fill();
  } else if (item.kind === 'mushroom') {
    ctx.fillStyle = '#f2e3c2'; ctx.fillRect(x - 3 * s, y - 10 * s, 6 * s, 12 * s);
    ctx.fillStyle = '#c24b4b';
    ctx.beginPath(); ctx.arc(x, y - 10 * s, 12 * s, Math.PI, 0); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(x - 5 * s, y - 16 * s, 2.4 * s, 0, Math.PI * 2); ctx.arc(x + 5 * s, y - 14 * s, 2 * s, 0, Math.PI * 2); ctx.fill();
  } else if (item.kind === 'pine') {
    shadow(ctx, x, y + 6 * s, 26 * s, 9 * s);
    ctx.fillStyle = '#6e452a'; ctx.fillRect(x - 4 * s, y - 16 * s, 8 * s, 20 * s);
    const greens = ['#2e5d3a', '#35704a', '#3f8557'];
    for (let i = 0; i < 3; i++) {
      const w = (44 - i * 11) * s, top = y - (34 + i * 26) * s;
      ctx.fillStyle = greens[i];
      ctx.beginPath(); ctx.moveTo(x - w, top + 34 * s); ctx.lineTo(x, top); ctx.lineTo(x + w, top + 34 * s); ctx.closePath(); ctx.fill();
      if (item.biome === 'snow') { ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.beginPath(); ctx.moveTo(x - w * 0.4, top + 14 * s); ctx.lineTo(x, top); ctx.lineTo(x + w * 0.4, top + 14 * s); ctx.closePath(); ctx.fill(); }
    }
  } else if (item.kind === 'tree') {
    shadow(ctx, x, y + 8 * s, 34 * s, 11 * s);
    ctx.fillStyle = '#7a4f2e'; ctx.fillRect(x - 5 * s, y - 26 * s, 10 * s, 32 * s);
    const greens = ['#4d8a3f', '#5da34c', '#6fb85a'];
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = greens[i];
      ctx.beginPath();
      ctx.arc(x + (i - 1) * 20 * s, y - (52 + (i === 1 ? 14 : 0)) * s, (30 - Math.abs(i - 1) * 5) * s, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,255,220,0.35)';
    ctx.beginPath(); ctx.arc(x - 12 * s, y - 72 * s, 12 * s, 0, Math.PI * 2); ctx.fill();
    if (item.hue > 0.7) { // apple tree
      ctx.fillStyle = '#d64545';
      for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.arc(x + Math.sin(i * 2.4) * 26 * s, y - (46 + (i % 3) * 14) * s, 4 * s, 0, Math.PI * 2); ctx.fill(); }
    }
  }
}

export function drawHouse(ctx, h, cam, night) {
  const x = h.x - cam.x, y = h.y - cam.y;
  shadow(ctx, x, y + h.h / 2, h.w * 0.62, 16);
  ctx.fillStyle = h.wall; ctx.fillRect(x - h.w / 2, y - h.h / 2, h.w, h.h);
  ctx.strokeStyle = 'rgba(90,60,30,0.35)'; ctx.lineWidth = 2; ctx.strokeRect(x - h.w / 2, y - h.h / 2, h.w, h.h);
  ctx.fillStyle = h.roof;
  ctx.beginPath();
  ctx.moveTo(x - h.w / 2 - 14, y - h.h / 2 + 6); ctx.lineTo(x, y - h.h / 2 - 52); ctx.lineTo(x + h.w / 2 + 14, y - h.h / 2 + 6);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.beginPath(); ctx.moveTo(x, y - h.h / 2 - 52); ctx.lineTo(x + h.w / 2 + 14, y - h.h / 2 + 6); ctx.lineTo(x, y - h.h / 2 + 6); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#6e452a'; ctx.fillRect(x - 13, y + h.h / 2 - 44, 26, 44);
  ctx.fillStyle = '#e8b13c'; ctx.beginPath(); ctx.arc(x + 7, y + h.h / 2 - 22, 3, 0, Math.PI * 2); ctx.fill();
  for (const dx of [-h.w / 3, h.w / 3]) {
    ctx.fillStyle = night > 0.4 ? '#ffd97a' : '#bfe0f2';
    ctx.fillRect(x + dx - 11, y - 8, 22, 24);
    ctx.strokeStyle = '#6e452a'; ctx.strokeRect(x + dx - 11, y - 8, 22, 24);
    ctx.beginPath(); ctx.moveTo(x + dx, y - 8); ctx.lineTo(x + dx, y + 16); ctx.stroke();
  }
}

export function drawLandmark(ctx, lm, cam, t, lit) {
  const x = lm.x - cam.x, y = lm.y - cam.y;
  ctx.save(); ctx.translate(x, y);
  if (lm.id === 'windmill') {
    shadow(ctx, 0, 90, 70, 16);
    ctx.fillStyle = '#e8dcc0'; ctx.beginPath(); ctx.moveTo(-42, 90); ctx.lineTo(-26, -90); ctx.lineTo(26, -90); ctx.lineTo(42, 90); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#b5523c'; ctx.beginPath(); ctx.moveTo(-34, -88); ctx.lineTo(0, -138); ctx.lineTo(34, -88); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#6e452a'; ctx.fillRect(-13, 46, 26, 44);
    ctx.save(); ctx.translate(0, -78); ctx.rotate(t * 0.35);
    ctx.fillStyle = '#f6ecd4'; ctx.strokeStyle = '#8c5a3b'; ctx.lineWidth = 3;
    for (let i = 0; i < 4; i++) { ctx.rotate(Math.PI / 2); ctx.beginPath(); ctx.rect(6, -13, 108, 26); ctx.fill(); ctx.stroke(); }
    ctx.restore();
    ctx.fillStyle = '#5c3a1e'; ctx.beginPath(); ctx.arc(0, -78, 10, 0, Math.PI * 2); ctx.fill();
  } else if (lm.id === 'lighthouse') {
    shadow(ctx, 0, 120, 66, 16);
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = i % 2 ? '#d64545' : '#f6f2e8';
      const wBot = 46 - i * 4, wTop = 42 - i * 4, yBot = 120 - i * 52;
      ctx.beginPath(); ctx.moveTo(-wBot, yBot); ctx.lineTo(-wTop, yBot - 52); ctx.lineTo(wTop, yBot - 52); ctx.lineTo(wBot, yBot); ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = '#31597d'; ctx.fillRect(-30, -168, 60, 30);
    ctx.fillStyle = lit ? '#ffe89a' : '#9fc6e0'; ctx.fillRect(-18, -162, 36, 20);
    ctx.fillStyle = '#22364d'; ctx.beginPath(); ctx.moveTo(-38, -168); ctx.lineTo(0, -205); ctx.lineTo(38, -168); ctx.closePath(); ctx.fill();
    if (lit) {
      const g = ctx.createRadialGradient(0, -152, 4, 0, -152, 260);
      g.addColorStop(0, 'rgba(255,232,154,0.55)'); g.addColorStop(1, 'rgba(255,232,154,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, -152, 260, 0, Math.PI * 2); ctx.fill();
      ctx.save(); ctx.rotate(Math.sin(t * 0.5) * 0.7);
      ctx.fillStyle = 'rgba(255,240,180,0.20)';
      ctx.beginPath(); ctx.moveTo(0, -152); ctx.lineTo(520, -240); ctx.lineTo(520, -64); ctx.closePath(); ctx.fill(); ctx.restore();
    }
  } else if (lm.id === 'shrine') {
    shadow(ctx, 0, 60, 110, 20);
    ctx.fillStyle = '#cfd8e2';
    for (const dx of [-78, -26, 26, 78]) ctx.fillRect(dx - 11, -96, 22, 150);
    ctx.fillRect(-118, -122, 236, 26); ctx.fillRect(-132, 44, 264, 20);
    ctx.beginPath(); ctx.moveTo(-128, -122); ctx.lineTo(0, -178); ctx.lineTo(128, -122); ctx.closePath(); ctx.fillStyle = '#e8eef4'; ctx.fill();
    const pulse = 0.75 + Math.sin(t * 3) * 0.25;
    const g = ctx.createRadialGradient(0, -46, 2, 0, -46, lit ? 190 : 70);
    g.addColorStop(0, lit ? 'rgba(255,214,110,0.95)' : 'rgba(255,214,110,0.35)'); g.addColorStop(1, 'rgba(255,214,110,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, -46, lit ? 190 : 70, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f2c14e';
    ctx.save(); ctx.translate(0, -46); ctx.scale(pulse, pulse);
    ctx.beginPath();
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2, r = i % 2 ? 13 : 30; ctx[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
    ctx.closePath(); ctx.fill(); ctx.restore();
  } else if (lm.id === 'ruin') {
    shadow(ctx, 0, 96, 150, 22);
    ctx.fillStyle = '#9aa1a8';
    ctx.fillRect(-140, -60, 280, 156);
    ctx.fillRect(-168, -150, 74, 246); ctx.fillRect(96, -118, 74, 214);
    ctx.fillStyle = '#7e868f';
    for (let i = 0; i < 6; i++) ctx.fillRect(-140 + i * 48, -84, 30, 26);
    ctx.fillStyle = '#3c434a';
    ctx.beginPath(); ctx.arc(0, 96, 42, Math.PI, 0); ctx.fill(); ctx.fillRect(-42, 54, 84, 42);
    for (const [dx, dy] of [[-131, -96], [133, -70], [-60, -20], [60, -28]]) ctx.fillRect(dx - 10, dy, 20, 34);
    ctx.strokeStyle = '#4d7d46'; ctx.lineWidth = 5;
    for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.moveTo(-150 + i * 70, 96); ctx.quadraticCurveTo(-130 + i * 70, 20, -145 + i * 70, -50 + (i % 3) * 30); ctx.stroke(); }
    ctx.fillStyle = '#b5523c'; ctx.beginPath(); ctx.moveTo(-168, -150); ctx.lineTo(-131, -196); ctx.lineTo(-94, -150); ctx.closePath(); ctx.fill();
  } else if (lm.id === 'harbor') {
    ctx.fillStyle = '#8c5a3b';
    for (let i = 0; i < 7; i++) ctx.fillRect(-20 + i * 4, -10 + i * 26, 150 - i * 8, 18);
    ctx.fillStyle = '#6e452a';
    for (const [dx, dy] of [[0, 0], [110, 60], [60, 150]]) ctx.fillRect(dx, dy, 12, 44);
    ctx.fillStyle = '#d64545'; ctx.beginPath(); ctx.arc(-70, 130, 20, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(-70, 130, 11, 0, Math.PI * 2); ctx.fill();
  } else if (lm.id === 'mine') {
    shadow(ctx, 0, 80, 130, 20);
    ctx.fillStyle = '#8d7a68';
    ctx.beginPath(); ctx.moveTo(-170, 80); ctx.lineTo(-60, -130); ctx.lineTo(60, -160); ctx.lineTo(175, 80); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#6e5d4f';
    ctx.beginPath(); ctx.moveTo(60, -160); ctx.lineTo(175, 80); ctx.lineTo(40, 80); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#2c2118'; ctx.beginPath(); ctx.arc(0, 80, 52, Math.PI, 0); ctx.fill(); ctx.fillRect(-52, 28, 104, 52);
    ctx.strokeStyle = '#8c5a3b'; ctx.lineWidth = 12; ctx.strokeRect(-58, 8, 116, 76);
    const cols = ['#7ee0e8', '#b388eb', '#f28bb4'];
    cols.forEach((c, i) => {
      ctx.fillStyle = c;
      ctx.save(); ctx.translate(-110 + i * 105, 62); ctx.rotate((i - 1) * 0.35);
      ctx.beginPath(); ctx.moveTo(0, -58); ctx.lineTo(17, 0); ctx.lineTo(0, 22); ctx.lineTo(-17, 0); ctx.closePath(); ctx.fill(); ctx.restore();
    });
  } else if (lm.id === 'grove') {
    for (let i = 0; i < 26; i++) {
      const a = i * 2.4, r = 40 + (i % 5) * 34;
      const fx = Math.cos(a) * r, fy = Math.sin(a) * r * 0.7 + Math.sin(t * 2 + i) * 6;
      const g = ctx.createRadialGradient(fx, fy, 1, fx, fy, 20);
      g.addColorStop(0, 'rgba(255,240,150,0.95)'); g.addColorStop(1, 'rgba(255,240,150,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(fx, fy, 20, 0, Math.PI * 2); ctx.fill();
    }
  } else if (lm.id === 'oasis') {
    ctx.fillStyle = '#4b8cc2'; ctx.beginPath(); ctx.ellipse(0, 10, 130, 56, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.beginPath(); ctx.ellipse(-30, -4, 62, 20, -0.2, 0, Math.PI * 2); ctx.fill();
    for (const dx of [-150, 150, -105]) {
      ctx.strokeStyle = '#8c5a3b'; ctx.lineWidth = 11;
      ctx.beginPath(); ctx.moveTo(dx, 40); ctx.quadraticCurveTo(dx + 12, -50, dx + 30, -104); ctx.stroke();
      ctx.strokeStyle = '#4d8a3f'; ctx.lineWidth = 7;
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        ctx.beginPath(); ctx.moveTo(dx + 30, -104);
        ctx.quadraticCurveTo(dx + 30 + Math.cos(a) * 52, -104 + Math.sin(a) * 30 - 22, dx + 30 + Math.cos(a) * 84, -104 + Math.sin(a) * 44 + 16);
        ctx.stroke();
      }
    }
  } else if (lm.id === 'village') {
    // well + lantern posts at the village heart
    shadow(ctx, 0, 26, 52, 13);
    ctx.fillStyle = '#9aa1a8'; ctx.beginPath(); ctx.ellipse(0, 8, 46, 26, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#31597d'; ctx.beginPath(); ctx.ellipse(0, 4, 34, 18, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#8c5a3b'; ctx.fillRect(-48, -72, 9, 72); ctx.fillRect(39, -72, 9, 72);
    ctx.fillStyle = '#b5523c'; ctx.beginPath(); ctx.moveTo(-62, -70); ctx.lineTo(0, -112); ctx.lineTo(62, -70); ctx.closePath(); ctx.fill();
    for (const dx of [-190, 190]) {
      ctx.fillStyle = '#5c3a1e'; ctx.fillRect(dx - 4, -96, 8, 104);
      const g = ctx.createRadialGradient(dx, -108, 2, dx, -108, lit ? 90 : 46);
      g.addColorStop(0, 'rgba(255,214,110,0.9)'); g.addColorStop(1, 'rgba(255,214,110,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(dx, -108, lit ? 90 : 46, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#f2c14e'; ctx.fillRect(dx - 11, -122, 22, 28);
      ctx.strokeStyle = '#5c3a1e'; ctx.lineWidth = 3; ctx.strokeRect(dx - 11, -122, 22, 28);
    }
  }
  ctx.restore();
}

export function drawPerson(ctx, x, y, opts) {
  const { color, hat, dir = 1, walk = 0, scale = 1, lantern = false } = opts;
  ctx.save(); ctx.translate(x, y); ctx.scale(scale * dir, scale);
  shadow(ctx, 0, 4, 20, 7);
  const bob = Math.abs(Math.sin(walk)) * 3;
  const leg = Math.sin(walk) * 9;
  ctx.strokeStyle = '#4a3a2c'; ctx.lineWidth = 7; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(0, -16 - bob); ctx.lineTo(leg, 0); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(0, -16 - bob); ctx.lineTo(-leg, 0); ctx.stroke();
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.roundRect(-13, -46 - bob, 26, 34, 9); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.25)'; ctx.fillRect(-13, -46 - bob, 26, 7);
  ctx.strokeStyle = color; ctx.lineWidth = 7;
  ctx.beginPath(); ctx.moveTo(10, -40 - bob); ctx.lineTo(19, -22 - bob + Math.sin(walk) * 4); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-10, -40 - bob); ctx.lineTo(-19, -22 - bob - Math.sin(walk) * 4); ctx.stroke();
  ctx.fillStyle = '#f2c49b'; ctx.beginPath(); ctx.arc(0, -58 - bob, 13, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = hat;
  ctx.beginPath(); ctx.ellipse(0, -66 - bob, 19, 6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(0, -66 - bob, 11, Math.PI, 0); ctx.fill();
  ctx.fillStyle = '#2c2118';
  ctx.beginPath(); ctx.arc(5, -57 - bob, 1.9, 0, Math.PI * 2); ctx.fill();
  if (lantern) {
    const g = ctx.createRadialGradient(24, -14 - bob, 2, 24, -14 - bob, 74);
    g.addColorStop(0, 'rgba(255,214,110,0.85)'); g.addColorStop(1, 'rgba(255,214,110,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(24, -14 - bob, 74, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f2c14e'; ctx.fillRect(17, -24 - bob, 14, 18);
    ctx.strokeStyle = '#5c3a1e'; ctx.lineWidth = 2.5; ctx.strokeRect(17, -24 - bob, 14, 18);
  }
  ctx.restore();
}

export function drawHorse(ctx, x, y, dir, gallop, rider) {
  ctx.save(); ctx.translate(x, y); ctx.scale(dir, 1);
  shadow(ctx, 0, 8, 52, 12);
  const bob = Math.abs(Math.sin(gallop)) * 5;
  ctx.strokeStyle = '#7a4f2e'; ctx.lineWidth = 9; ctx.lineCap = 'round';
  for (const [hx, ph] of [[-34, 0], [-24, 2.6], [30, 3.4], [40, 0.8]]) {
    const sw = Math.sin(gallop + ph) * 20;
    ctx.beginPath(); ctx.moveTo(hx, -34 - bob); ctx.lineTo(hx + sw, 2); ctx.stroke();
  }
  ctx.fillStyle = '#96633a';
  ctx.beginPath(); ctx.ellipse(0, -48 - bob, 52, 26, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(52, -78 - bob, 26, 15, -0.55, 0, Math.PI * 2); ctx.fill(); // neck+head
  ctx.fillStyle = '#5c3a1e';
  ctx.beginPath(); ctx.ellipse(34, -84 - bob, 22, 9, -0.7, 0, Math.PI * 2); ctx.fill(); // mane
  ctx.beginPath(); ctx.moveTo(-50, -58 - bob); ctx.quadraticCurveTo(-78, -30 - bob, -66, 2); ctx.lineTo(-50, -20 - bob); ctx.closePath(); ctx.fill(); // tail
  ctx.fillStyle = '#2c2118'; ctx.beginPath(); ctx.arc(62, -84 - bob, 3, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#b5523c'; ctx.beginPath(); ctx.roundRect(-20, -78 - bob, 42, 18, 6); ctx.fill(); // saddle blanket
  ctx.fillStyle = '#6e452a'; ctx.beginPath(); ctx.roundRect(-13, -84 - bob, 28, 12, 5); ctx.fill();
  ctx.restore();
  if (rider) drawPerson(ctx, x, y - 62 - Math.abs(Math.sin(gallop)) * 5, { ...rider, dir });
}

export function drawBoat(ctx, x, y, dir, t, rider) {
  ctx.save(); ctx.translate(x, y + Math.sin(t * 2.2) * 3); ctx.scale(dir, 1);
  ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.ellipse(0, 16, 66, 13, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#8c5a3b';
  ctx.beginPath(); ctx.moveTo(-62, -6); ctx.lineTo(62, -6); ctx.lineTo(42, 20); ctx.lineTo(-42, 20); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#a06a44'; ctx.fillRect(-62, -12, 124, 9);
  ctx.fillStyle = '#6e452a'; ctx.fillRect(-3, -86, 6, 76);
  ctx.fillStyle = '#f6ecd4';
  ctx.beginPath(); ctx.moveTo(4, -84); ctx.quadraticCurveTo(52, -52, 4, -18); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#d64545';
  ctx.beginPath(); ctx.moveTo(4, -84); ctx.lineTo(34, -74); ctx.lineTo(4, -64); ctx.closePath(); ctx.fill();
  ctx.restore();
  if (rider) drawPerson(ctx, x - 18 * dir, y - 8, { ...rider, dir, scale: 0.92 });
}

export function drawSlime(ctx, x, y, t, hp, maxHp) {
  const squash = 1 + Math.sin(t * 7 + x * 0.05) * 0.14;
  ctx.save(); ctx.translate(x, y); ctx.scale(squash, 2 - squash > 0 ? 1 / squash : 1);
  shadow(ctx, 0, 6, 28, 8);
  const g = ctx.createRadialGradient(-8, -26, 4, 0, -14, 40);
  g.addColorStop(0, '#8a6fc9'); g.addColorStop(1, '#4c3575');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(0, -6, 30, Math.PI, 0); ctx.quadraticCurveTo(30, 8, 0, 8); ctx.quadraticCurveTo(-30, 8, -30, -6); ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.arc(-10, -20, 6, 0, Math.PI * 2); ctx.arc(11, -20, 6, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#241a38';
  ctx.beginPath(); ctx.arc(-9, -19, 3, 0, Math.PI * 2); ctx.arc(12, -19, 3, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#241a38'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(1, -6, 7, 0.25, Math.PI - 0.25); ctx.stroke();
  ctx.restore();
  if (hp < maxHp) {
    ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fillRect(x - 26, y - 52, 52, 7);
    ctx.fillStyle = '#e86a6a'; ctx.fillRect(x - 25, y - 51, 50 * (hp / maxHp), 5);
  }
}

export function drawShard(ctx, x, y, t) {
  const bob = Math.sin(t * 2.6 + x) * 7;
  const g = ctx.createRadialGradient(x, y + bob, 2, x, y + bob, 64);
  g.addColorStop(0, 'rgba(255,232,154,0.9)'); g.addColorStop(1, 'rgba(255,232,154,0)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y + bob, 64, 0, Math.PI * 2); ctx.fill();
  ctx.save(); ctx.translate(x, y + bob); ctx.rotate(Math.sin(t * 1.8) * 0.35);
  ctx.fillStyle = '#f7d154'; ctx.strokeStyle = '#c9922e'; ctx.lineWidth = 2.5;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2, r = i % 2 ? 11 : 26;
    ctx[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r);
  }
  ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
}

// Minimap: whole vale, landmarks, roads, the dashed route to the quest target.
export function drawMinimap(ctx, state, questTarget) {
  const mw = 252, mh = 182, mx = 1280 - mw - 18, my = 18;
  ctx.save();
  ctx.fillStyle = 'rgba(16,24,43,0.82)';
  ctx.beginPath(); ctx.roundRect(mx - 8, my - 8, mw + 16, mh + 16, 14); ctx.fill();
  ctx.strokeStyle = 'rgba(240,220,170,0.65)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.beginPath(); ctx.roundRect(mx, my, mw, mh, 9); ctx.clip();
  const sx = mw / WORLD.w, sy = mh / WORLD.h;
  ctx.fillStyle = '#6da356'; ctx.fillRect(mx, my, mw, mh);
  const blob = (x, y, rx, ry, c) => { ctx.fillStyle = c; ctx.beginPath(); ctx.ellipse(mx + x * sx, my + y * sy, rx * sx, ry * sy, 0, 0, Math.PI * 2); ctx.fill(); };
  blob(FOREST.x, FOREST.y, FOREST.rx, FOREST.ry, '#47753f');
  blob(DESERT.x, DESERT.y, DESERT.rx, DESERT.ry, '#e0bd78');
  blob(PEAK.x, PEAK.y, PEAK.r, PEAK.r, '#e8eff5');
  blob(LAKE.x, LAKE.y, LAKE.rx, LAKE.ry, '#3f7fb8');
  ctx.strokeStyle = '#4b8cc2'; ctx.lineWidth = 3; ctx.beginPath();
  RIVER.forEach(([x, y], i) => (i ? ctx.lineTo(mx + x * sx, my + y * sy) : ctx.moveTo(mx + x * sx, my + y * sy)));
  ctx.stroke();
  ctx.strokeStyle = 'rgba(230,205,160,0.85)'; ctx.lineWidth = 1.6;
  for (const road of ROADS) {
    ctx.beginPath();
    road.forEach(([x, y], i) => (i ? ctx.lineTo(mx + x * sx, my + y * sy) : ctx.moveTo(mx + x * sx, my + y * sy)));
    ctx.stroke();
  }
  if (questTarget) {
    ctx.strokeStyle = '#ffd97a'; ctx.lineWidth = 2.4; ctx.setLineDash([6, 5]);
    ctx.beginPath();
    ctx.moveTo(mx + state.player.x * sx, my + state.player.y * sy);
    ctx.lineTo(mx + questTarget.x * sx, my + questTarget.y * sy);
    ctx.stroke(); ctx.setLineDash([]);
    const pulse = 5 + Math.sin(state.t * 5) * 2;
    ctx.fillStyle = '#ffd97a';
    ctx.beginPath(); ctx.arc(mx + questTarget.x * sx, my + questTarget.y * sy, pulse, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#8c5a1e'; ctx.lineWidth = 2; ctx.stroke();
  }
  ctx.font = '11px Georgia'; ctx.textAlign = 'center';
  for (const lm of LANDMARKS) {
    ctx.fillStyle = '#fff7e0';
    ctx.fillText(lm.icon, mx + lm.x * sx, my + lm.y * sy + 4);
  }
  // player arrow
  const px = mx + state.player.x * sx, py = my + state.player.y * sy;
  ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#22364d'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(px, py, 5.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#d64545'; ctx.beginPath(); ctx.arc(px, py, 2.6, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  ctx.fillStyle = 'rgba(255,247,224,0.92)'; ctx.font = 'bold 13px Georgia'; ctx.textAlign = 'left';
  ctx.fillText('LANTERN VALE', mx, my + mh + 26);
}

// Drifting cloud shadows and birds give the vale sky and motion.
export function drawSky(ctx, cam, t, night) {
  ctx.save();
  for (let i = 0; i < 7; i++) {
    const cx = ((i * 1730 + t * 26) % (WORLD.w + 900)) - 450 - cam.x * 0.92;
    const cy = ((i * 977) % 3200) - cam.y * 0.92;
    if (cx < -420 || cx > 1700 || cy < -260 || cy > 1060) continue;
    ctx.fillStyle = `rgba(30,45,35,${0.10 - night * 0.05})`;
    for (const [dx, dy, r] of [[0, 0, 150], [120, 26, 110], [-120, 30, 100], [40, -34, 96]]) {
      ctx.beginPath(); ctx.ellipse(cx + dx, cy + dy, r, r * 0.42, 0, 0, Math.PI * 2); ctx.fill();
    }
  }
  if (night < 0.5) {
    ctx.strokeStyle = 'rgba(35,45,60,0.75)'; ctx.lineWidth = 2.6; ctx.lineCap = 'round';
    for (let i = 0; i < 9; i++) {
      const bx = ((i * 613 + t * (46 + i * 5)) % 1500) - 110;
      const by = 90 + ((i * 173) % 300) + Math.sin(t * 2 + i) * 12;
      const flap = Math.sin(t * 9 + i * 1.7) * 7;
      ctx.beginPath();
      ctx.moveTo(bx - 13, by + flap); ctx.quadraticCurveTo(bx - 4, by - 5, bx, by);
      ctx.quadraticCurveTo(bx + 4, by - 5, bx + 13, by + flap);
      ctx.stroke();
    }
  }
  ctx.restore();
}

export function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(16,24,43,0.78)';
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 12); ctx.fill();
  ctx.strokeStyle = 'rgba(240,220,170,0.55)'; ctx.lineWidth = 1.6; ctx.stroke();
}
