// render.js — all canvas painting for Lantern Vale: terrain tiles, roads,
// landmarks, characters, the minimap with its route line, and the HUD.
import { WORLD, LAKE, PEAK, DESERT, FOREST, LANDMARKS, ROADS, RIVER, BRIDGE, biomeAt, BIOME_COLORS } from './world.js';

// ---- organic pre-rendered terrain -------------------------------------
// The whole vale is painted once into an offscreen canvas at 1/3 scale with
// noise-warped, alpha-blended biome fields, then blitted with smoothing.
// That removes the old 120px rectangular tile seams entirely: lake shores,
// forest and desert edges all melt into each other like a storybook map.
const TS = 1 / 3;
let terrainCanvas = null;

function hash2(ix, iy) {
  let h = (ix * 374761393 + iy * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}
function vnoise(x, y) {
  const ix = Math.floor(x), iy = Math.floor(y);
  const fx = x - ix, fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy), b = hash2(ix + 1, iy), c = hash2(ix, iy + 1), d = hash2(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}
function fbm(x, y) {
  return vnoise(x, y) * 0.55 + vnoise(x * 2.1 + 13.7, y * 2.1 + 7.3) * 0.3 + vnoise(x * 4.3 + 31.1, y * 4.3 + 17.9) * 0.15;
}
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const sstep = (a, b, v) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const mixc = (c1, c2, t) => [c1[0] + (c2[0] - c1[0]) * t, c1[1] + (c2[1] - c1[1]) * t, c1[2] + (c2[2] - c1[2]) * t];

function buildTerrain() {
  const W = Math.ceil(WORLD.w * TS), H = Math.ceil(WORLD.h * TS);
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d');
  const img = g.createImageData(W, H);
  const data = img.data;
  const MEADOW_A = [106, 168, 78], MEADOW_B = [138, 190, 96];
  const FOREST_A = [58, 112, 62], FOREST_B = [82, 138, 72];
  const DESERT_A = [226, 190, 122], DESERT_B = [240, 210, 150];
  const SNOW_A = [232, 240, 248], SNOW_B = [250, 252, 255];
  const SAND = [238, 220, 172];
  const LAKE_SHALLOW = [96, 166, 205], LAKE_DEEP = [38, 102, 168];
  for (let py = 0; py < H; py++) {
    const wy = (py + 0.5) / TS;
    for (let px = 0; px < W; px++) {
      const wx = (px + 0.5) / TS;
      const warp = (fbm(wx * 0.0016, wy * 0.0016) - 0.5) * 2;       // -1..1
      const warp2 = (fbm(wx * 0.0016 + 40, wy * 0.0016 + 40) - 0.5) * 2;
      const grain = fbm(wx * 0.008, wy * 0.008);
      const patch = fbm(wx * 0.0009 + 90, wy * 0.0009 + 90);
      // meadow base with broad sunlit patches
      let col = mixc(MEADOW_A, MEADOW_B, clamp01(patch * 0.85 + grain * 0.35));
      // forest floor
      const fd = Math.hypot((wx + warp * 110 - FOREST.x) / FOREST.rx, (wy + warp2 * 110 - FOREST.y) / FOREST.ry);
      const fa = sstep(1.06, 0.8, fd);
      if (fa > 0) col = mixc(col, mixc(FOREST_A, FOREST_B, grain), fa * 0.92);
      // desert with dune striping
      const dd = Math.hypot((wx + warp2 * 120 - DESERT.x) / DESERT.rx, (wy + warp * 120 - DESERT.y) / DESERT.ry);
      const da = sstep(1.05, 0.82, dd);
      if (da > 0) {
        const dune = 0.5 + 0.5 * Math.sin((wx * 0.55 + wy) * 0.045 + warp * 3);
        col = mixc(col, mixc(DESERT_A, DESERT_B, dune * 0.6 + grain * 0.4), da * 0.95);
      }
      // snow peak
      const sd = Math.hypot(wx + warp * 90 - PEAK.x, wy + warp2 * 90 - PEAK.y) / PEAK.r;
      const sa = sstep(1.04, 0.78, sd);
      if (sa > 0) col = mixc(col, mixc(SNOW_A, SNOW_B, grain), sa * 0.96);
      // lake: sandy shore ring, then depth-graded water with a wobbly edge
      const ld = Math.hypot((wx - LAKE.x) / LAKE.rx, (wy - LAKE.y) / LAKE.ry) + warp * 0.045;
      const shore = sstep(1.10, 1.025, ld) * (1 - sstep(1.015, 0.965, ld));
      if (shore > 0) col = mixc(col, SAND, shore * 0.9);
      const la = sstep(1.03, 0.955, ld);
      if (la > 0) {
        const depth = clamp01(1 - ld);
        const water = mixc(LAKE_SHALLOW, LAKE_DEEP, Math.pow(depth, 0.55));
        col = mixc(col, mixc(water, [140, 205, 230], Math.max(0, grain - 0.62) * 0.9), la);
      }
      const i = (py * W + px) * 4;
      data[i] = col[0]; data[i + 1] = col[1]; data[i + 2] = col[2]; data[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  return cv;
}

export function drawGround(ctx, cam, vw, vh, t) {
  if (!terrainCanvas) terrainCanvas = buildTerrain();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'medium';
  ctx.drawImage(terrainCanvas, cam.x * TS, cam.y * TS, vw * TS, vh * TS, 0, 0, vw, vh);

  // crisp deterministic ground detail over the soft base: tufts, petals,
  // pebbles, sand ripples, snow sparkle, lake glints. Hash-grid, view only.
  const CELL = 52;
  const gx0 = Math.floor(cam.x / CELL), gy0 = Math.floor(cam.y / CELL);
  const gx1 = Math.floor((cam.x + vw) / CELL), gy1 = Math.floor((cam.y + vh) / CELL);
  ctx.lineCap = 'round';
  for (let gy = gy0; gy <= gy1; gy++) {
    for (let gx = gx0; gx <= gx1; gx++) {
      const h1 = hash2(gx, gy), h2 = hash2(gx + 999, gy - 555), h3 = hash2(gx - 321, gy + 777);
      if (h1 < 0.52) continue;
      const wx = gx * CELL + h2 * CELL, wy = gy * CELL + h3 * CELL;
      const x = wx - cam.x, y = wy - cam.y;
      const b = biomeAt(wx, wy);
      if (b === 'lake') {
        if (h2 < 0.45) continue;
        const tw = 0.5 + 0.5 * Math.sin(t * 2.2 + h1 * 20);
        ctx.strokeStyle = `rgba(255,255,255,${0.06 + tw * 0.13})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x - 13, y);
        ctx.quadraticCurveTo(x, y - 5 - tw * 3, x + 13, y);
        ctx.stroke();
      } else if (b === 'desert') {
        ctx.strokeStyle = 'rgba(196,158,92,0.55)'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(x - 14, y);
        ctx.quadraticCurveTo(x, y - 6, x + 14, y); ctx.stroke();
        if (h2 > 0.8) { ctx.fillStyle = 'rgba(160,128,84,0.7)'; ctx.beginPath(); ctx.arc(x + 8, y + 6, 2.4, 0, Math.PI * 2); ctx.fill(); }
      } else if (b === 'snow') {
        if (h2 > 0.55) {
          ctx.fillStyle = `rgba(255,255,255,${0.5 + 0.4 * Math.sin(t * 3 + h1 * 30)})`;
          ctx.beginPath(); ctx.arc(x, y, 2.2, 0, Math.PI * 2); ctx.fill();
        }
      } else if (b !== 'river') {
        // grass blades
        const sway = Math.sin(t * 2 + wx * 0.02) * 2;
        ctx.strokeStyle = b === 'forest' ? 'rgba(46,94,52,0.55)' : 'rgba(84,140,62,0.5)';
        ctx.lineWidth = 2;
        for (let i = -1; i <= 1; i++) {
          ctx.beginPath(); ctx.moveTo(x + i * 4, y);
          ctx.quadraticCurveTo(x + i * 5, y - 5, x + i * 6 + sway, y - 9 - h3 * 4); ctx.stroke();
        }
        if (h2 > 0.86 && b === 'meadow') { // tiny wildflower dot cluster
          const cols = ['#e86a92', '#f2c14e', '#ffffff', '#b388eb'];
          ctx.fillStyle = cols[Math.floor(h3 * 4) % 4];
          for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(x + (i - 1) * 7, y - 4 + (i % 2) * 5, 2.8, 0, Math.PI * 2); ctx.fill(); }
        }
      }
    }
  }
}

// Smooth Catmull-Rom path through polyline points (screen space).
function smoothPath(ctx, pts, cam) {
  const P = pts.map(([x, y]) => [x - cam.x, y - cam.y]);
  ctx.beginPath();
  ctx.moveTo(P[0][0], P[0][1]);
  for (let i = 0; i < P.length - 1; i++) {
    const p0 = P[Math.max(0, i - 1)], p1 = P[i], p2 = P[i + 1], p3 = P[Math.min(P.length - 1, i + 2)];
    ctx.bezierCurveTo(
      p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6,
      p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6,
      p2[0], p2[1]);
  }
}

export function drawRoadsAndRiver(ctx, cam, t = 0) {
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  // river: soft sandy banks melting into graded water, animated sparkle
  for (const [w, style] of [[150, 'rgba(233,214,170,0.55)'], [130, '#d9c08e'], [112, '#4b8cc2'], [76, '#5f9fd2'], [38, 'rgba(140,200,235,0.55)']]) {
    ctx.strokeStyle = style; ctx.lineWidth = w; ctx.setLineDash([]);
    smoothPath(ctx, RIVER, cam); ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.28)'; ctx.lineWidth = 2.4;
  ctx.setLineDash([10, 64]); ctx.lineDashOffset = -t * 46;
  smoothPath(ctx, RIVER, cam); ctx.stroke();
  ctx.setLineDash([]); ctx.lineDashOffset = 0;
  // dirt roads: feathered edge, warm body, dashed pale centre
  for (const [w, style] of [[72, 'rgba(185,154,104,0.35)'], [56, '#b99a68'], [44, '#cdb083']]) {
    ctx.strokeStyle = style; ctx.lineWidth = w;
    for (const road of ROADS) { smoothPath(ctx, road, cam); ctx.stroke(); }
  }
  ctx.strokeStyle = 'rgba(255,244,214,0.55)'; ctx.lineWidth = 9; ctx.setLineDash([24, 32]);
  for (const road of ROADS) { smoothPath(ctx, road, cam); ctx.stroke(); }
  ctx.setLineDash([]);
  // wooden bridge over the river
  const bx = BRIDGE.x - cam.x, by = BRIDGE.y - cam.y;
  ctx.save(); ctx.translate(bx, by); ctx.rotate(-0.62);
  ctx.fillStyle = 'rgba(20,30,20,0.28)'; ctx.beginPath(); ctx.ellipse(6, 14, 158, 40, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#8c5a3b'; ctx.fillRect(-150, -34, 300, 68);
  ctx.fillStyle = '#a06a44';
  for (let i = -140; i < 150; i += 28) ctx.fillRect(i, -34, 20, 68);
  ctx.fillStyle = 'rgba(255,230,190,0.25)'; ctx.fillRect(-150, -34, 300, 8);
  ctx.fillStyle = '#6e452a'; ctx.fillRect(-150, -44, 300, 10); ctx.fillRect(-150, 34, 300, 10);
  ctx.fillStyle = '#5c3a1e';
  for (const px of [-138, -46, 46, 138]) { ctx.fillRect(px - 5, -50, 10, 16); ctx.fillRect(px - 5, 34, 10, 16); }
  ctx.restore();
}

function shadow(ctx, x, y, rx, ry) {
  const g = ctx.createRadialGradient(x, y, 2, x, y, rx);
  g.addColorStop(0, 'rgba(18,32,20,0.34)');
  g.addColorStop(0.7, 'rgba(18,32,20,0.18)');
  g.addColorStop(1, 'rgba(18,32,20,0)');
  ctx.save(); ctx.translate(x, y); ctx.scale(1, ry / rx); ctx.translate(-x, -y);
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(x, y, rx, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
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
    ctx.fillStyle = 'rgba(30,70,34,0.35)';
    ctx.beginPath(); ctx.ellipse(x, y - 40 * s, 34 * s, 13 * s, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,220,0.20)';
    ctx.beginPath(); ctx.arc(x - 13 * s, y - 74 * s, 10 * s, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,220,0.12)';
    ctx.beginPath(); ctx.arc(x + 16 * s, y - 60 * s, 7 * s, 0, Math.PI * 2); ctx.fill();
    if (item.hue > 0.7) { // apple tree
      ctx.fillStyle = '#d64545';
      for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.arc(x + Math.sin(i * 2.4) * 26 * s, y - (46 + (i % 3) * 14) * s, 4 * s, 0, Math.PI * 2); ctx.fill(); }
    }
  }
}

export function drawHouse(ctx, h, cam, night, t = 0) {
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
  ctx.strokeStyle = 'rgba(0,0,0,0.16)'; ctx.lineWidth = 2;
  for (let i = 1; i <= 3; i++) {
    const yy = y - h.h / 2 - 52 + i * 15, ww = (h.w / 2 + 14) * (i * 15 / 58);
    ctx.beginPath(); ctx.moveTo(x - ww, yy); ctx.lineTo(x + ww, yy); ctx.stroke();
  }
  // chimney with drifting smoke
  ctx.fillStyle = '#9a6a52'; ctx.fillRect(x + h.w / 4, y - h.h / 2 - 58, 16, 30);
  ctx.fillStyle = '#7d5340'; ctx.fillRect(x + h.w / 4 - 3, y - h.h / 2 - 62, 22, 7);
  for (let i = 0; i < 3; i++) {
    const ph = (t * 0.35 + i / 3 + (h.x % 7) / 7) % 1;
    ctx.fillStyle = `rgba(255,255,255,${0.34 * (1 - ph)})`;
    ctx.beginPath();
    ctx.arc(x + h.w / 4 + 8 + ph * 26, y - h.h / 2 - 68 - ph * 44, 6 + ph * 11, 0, Math.PI * 2);
    ctx.fill();
  }
  if (night > 0.15) { // warm window light spilling out
    const g = ctx.createRadialGradient(x, y, 8, x, y, h.w * 0.95);
    g.addColorStop(0, `rgba(255,205,110,${0.30 * night})`); g.addColorStop(1, 'rgba(255,205,110,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, h.w * 0.95, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = '#6e452a'; ctx.fillRect(x - 13, y + h.h / 2 - 44, 26, 44);
  ctx.fillStyle = '#e8b13c'; ctx.beginPath(); ctx.arc(x + 7, y + h.h / 2 - 22, 3, 0, Math.PI * 2); ctx.fill();
  for (const dx of [-h.w / 3, h.w / 3]) {
    ctx.fillStyle = night > 0.4 ? '#ffd97a' : '#bfe0f2';
    ctx.fillRect(x + dx - 11, y - 8, 22, 24);
    ctx.strokeStyle = '#6e452a'; ctx.strokeRect(x + dx - 11, y - 8, 22, 24);
    ctx.beginPath(); ctx.moveTo(x + dx, y - 8); ctx.lineTo(x + dx, y + 16); ctx.stroke();
    ctx.fillStyle = '#8c5a3b'; ctx.fillRect(x + dx - 14, y + 17, 28, 7); // flower box
    ctx.fillStyle = '#e86a92';
    for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.arc(x + dx + i * 9, y + 15, 3.4, 0, Math.PI * 2); ctx.fill(); }
  }
  // stepping-stone path to the door
  ctx.fillStyle = 'rgba(210,198,170,0.85)';
  for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.ellipse(x + (i % 2 ? 7 : -7), y + h.h / 2 + 14 + i * 17, 13, 6, 0, 0, Math.PI * 2); ctx.fill(); }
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

// Minimap: parchment chart of the vale — wobbly terrain shapes, smooth river
// and roads, icon medallions for landmarks, animated gold route, player arrow.
export function drawMinimap(ctx, state, questTarget) {
  const mw = 252, mh = 182, mx = 1280 - mw - 18, my = 18;
  ctx.save();
  // panel with a label strip inside it (never text floating over the world)
  ctx.fillStyle = 'rgba(16,24,43,0.86)';
  ctx.beginPath(); ctx.roundRect(mx - 8, my - 8, mw + 16, mh + 44, 14); ctx.fill();
  ctx.strokeStyle = 'rgba(240,220,170,0.7)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.beginPath(); ctx.roundRect(mx, my, mw, mh, 9); ctx.clip();
  const sx = mw / WORLD.w, sy = mh / WORLD.h;
  const X = (wx) => mx + wx * sx, Y = (wy) => my + wy * sy;
  ctx.fillStyle = '#79ab5c'; ctx.fillRect(mx, my, mw, mh);
  const blob = (x, y, rx, ry, c, seed) => {
    ctx.fillStyle = c; ctx.beginPath();
    for (let i = 0; i <= 28; i++) {
      const a = (i / 28) * Math.PI * 2;
      const wob = 1 + 0.055 * Math.sin(a * 3 + seed) + 0.035 * Math.sin(a * 7 + seed * 2);
      const px = X(x) + Math.cos(a) * rx * sx * wob, py = Y(y) + Math.sin(a) * ry * sy * wob;
      i ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
    }
    ctx.closePath(); ctx.fill();
  };
  blob(FOREST.x, FOREST.y, FOREST.rx, FOREST.ry, '#4c7c45', 1.7);
  blob(DESERT.x, DESERT.y, DESERT.rx, DESERT.ry, '#e2bf7d', 4.1);
  blob(PEAK.x, PEAK.y, PEAK.r, PEAK.r, '#edf2f6', 2.3);
  blob(LAKE.x, LAKE.y, LAKE.rx + 60, LAKE.ry + 60, '#eedcae', 5.9); // shore
  blob(LAKE.x, LAKE.y, LAKE.rx, LAKE.ry, '#407fb6', 5.9);
  const miniPath = (pts) => {
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i ? ctx.lineTo(X(x), Y(y)) : ctx.moveTo(X(x), Y(y))));
  };
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.strokeStyle = '#4b8cc2'; ctx.lineWidth = 3.4; miniPath(RIVER); ctx.stroke();
  ctx.strokeStyle = 'rgba(120,90,55,0.65)'; ctx.lineWidth = 2.6;
  for (const road of ROADS) { miniPath(road); ctx.stroke(); }
  ctx.strokeStyle = 'rgba(246,232,200,0.95)'; ctx.lineWidth = 1.5;
  for (const road of ROADS) { miniPath(road); ctx.stroke(); }
  if (questTarget) {
    // route: white casing + animated gold dashes
    for (const [w, style] of [[4.6, 'rgba(255,255,255,0.85)'], [2.6, '#f2b63c']]) {
      ctx.strokeStyle = style; ctx.lineWidth = w;
      ctx.setLineDash([7, 6]); ctx.lineDashOffset = -state.t * 22;
      ctx.beginPath();
      ctx.moveTo(X(state.player.x), Y(state.player.y));
      ctx.lineTo(X(questTarget.x), Y(questTarget.y));
      ctx.stroke();
    }
    ctx.setLineDash([]); ctx.lineDashOffset = 0;
    const tx = X(questTarget.x), ty = Y(questTarget.y);
    const pulse = 8 + Math.sin(state.t * 5) * 2.5;
    ctx.strokeStyle = 'rgba(242,182,60,0.8)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(tx, ty, pulse, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#ffd97a'; ctx.strokeStyle = '#8c5a1e'; ctx.lineWidth = 1.6;
    ctx.save(); ctx.translate(tx, ty); ctx.rotate(Math.PI / 4);
    ctx.fillRect(-4.5, -4.5, 9, 9); ctx.strokeRect(-4.5, -4.5, 9, 9); ctx.restore();
  }
  // landmark medallions
  ctx.font = '10px Georgia'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (const lm of LANDMARKS) {
    const lx = X(lm.x), ly = Y(lm.y);
    ctx.fillStyle = 'rgba(22,32,54,0.88)';
    ctx.beginPath(); ctx.arc(lx, ly, 8, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(240,220,170,0.9)'; ctx.lineWidth = 1.3; ctx.stroke();
    ctx.fillStyle = '#fff7e0'; ctx.fillText(lm.icon, lx, ly + 0.5);
  }
  ctx.textBaseline = 'alphabetic';
  // player arrow (points the way the rider faces)
  const px = X(state.player.x), py = Y(state.player.y);
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.beginPath(); ctx.arc(px, py, 8.5, 0, Math.PI * 2); ctx.fill();
  ctx.save(); ctx.translate(px, py); ctx.rotate(state.player.dir > 0 ? 0 : Math.PI);
  ctx.fillStyle = '#d64545'; ctx.strokeStyle = '#7d1f2d'; ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.moveTo(7, 0); ctx.lineTo(-5, -5); ctx.lineTo(-2.4, 0); ctx.lineTo(-5, 5); ctx.closePath();
  ctx.fill(); ctx.stroke(); ctx.restore();
  ctx.restore();
  ctx.fillStyle = 'rgba(255,247,224,0.95)'; ctx.font = 'bold 13px Georgia'; ctx.textAlign = 'center';
  ctx.fillText('✦  L A N T E R N   V A L E  ✦', mx + mw / 2, my + mh + 27);
  ctx.textAlign = 'left';
}

// Drifting cloud shadows and birds give the vale sky and motion.
export function drawSky(ctx, cam, t, night) {
  ctx.save();
  for (let i = 0; i < 7; i++) {
    const cx = ((i * 1730 + t * 26) % (WORLD.w + 900)) - 450 - cam.x * 0.92;
    const cy = ((i * 977) % 3200) - cam.y * 0.92;
    if (cx < -420 || cx > 1700 || cy < -260 || cy > 1060) continue;
    ctx.fillStyle = `rgba(30,45,35,${0.055 - night * 0.03})`;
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

// Ambient life: drifting petals/leaves by day, fireflies after dark.
export function drawAmbient(ctx, t, night) {
  ctx.save();
  if (night > 0.12) {
    for (let i = 0; i < 42; i++) {
      const h1 = hash2(i, 4242), h2 = hash2(i, 777);
      const x = ((h1 * 1400 + Math.sin(t * 0.4 + i * 1.7) * 46 + t * 7) % 1360) - 40;
      const y = 60 + h2 * 680 + Math.sin(t * 1.3 + i * 2.3) * 22;
      const tw = 0.35 + 0.65 * Math.abs(Math.sin(t * 1.8 + i * 2.9));
      const g = ctx.createRadialGradient(x, y, 0.5, x, y, 11);
      g.addColorStop(0, `rgba(255,240,150,${0.85 * tw * night})`);
      g.addColorStop(1, 'rgba(255,240,150,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, 11, 0, Math.PI * 2); ctx.fill();
    }
  }
  if (night < 0.75) {
    const a = 0.34 * (1 - night);
    for (let i = 0; i < 26; i++) {
      const h1 = hash2(i, 1313), h2 = hash2(i, 2626);
      const x = ((h1 * 1500 + t * (16 + (i % 5) * 5)) % 1400) - 60;
      const y = 40 + h2 * 700 + Math.sin(t * 1.6 + i * 2.1) * 26;
      ctx.save(); ctx.translate(x, y); ctx.rotate(t * 1.4 + i);
      ctx.fillStyle = i % 3 ? `rgba(255,214,224,${a})` : `rgba(190,225,160,${a})`;
      ctx.beginPath(); ctx.ellipse(0, 0, 5.5, 3, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
  }
  ctx.restore();
}

// Soft storybook vignette + warm light from the top of the frame.
let vignetteCache = null, vignetteKey = '';
export function drawVignette(ctx, vw, vh, night) {
  const key = `${vw}x${vh}:${Math.round(night * 8)}`;
  if (key !== vignetteKey) {
    vignetteKey = key;
    vignetteCache = document.createElement('canvas');
    vignetteCache.width = vw; vignetteCache.height = vh;
    const c = vignetteCache.getContext('2d');
    const g = c.createRadialGradient(vw / 2, vh * 0.46, vh * 0.42, vw / 2, vh * 0.52, vh * 0.98);
    g.addColorStop(0, 'rgba(10,16,30,0)');
    g.addColorStop(1, `rgba(10,16,30,${0.26 + night * 0.16})`);
    c.fillStyle = g; c.fillRect(0, 0, vw, vh);
    if (night < 0.6) {
      const warm = c.createLinearGradient(0, 0, 0, vh * 0.55);
      warm.addColorStop(0, `rgba(255,226,160,${0.10 * (1 - night)})`);
      warm.addColorStop(1, 'rgba(255,226,160,0)');
      c.fillStyle = warm; c.fillRect(0, 0, vw, vh * 0.55);
    }
  }
  ctx.drawImage(vignetteCache, 0, 0);
}

export function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(16,24,43,0.78)';
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 12); ctx.fill();
  ctx.strokeStyle = 'rgba(240,220,170,0.55)'; ctx.lineWidth = 1.6; ctx.stroke();
}
