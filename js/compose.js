"use strict";
// Rendering: compose(ctx, N, state, assets) draws the whole profile picture on an N×N canvas.
// Layer order: outside fill → ring/gap → background (clipped to the shape) → subject (clipped to the
// shape, or to shape ∪ top half when it pops out). Sizes in the UI are "px at 1024", scaled by N/1024.
const TAU = Math.PI * 2;

function rng(seed) {
  let s = (seed * 2654435761) >>> 0 || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}
function makeCanvas(w, h) { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; }
// Scratch canvases reused between frames, keyed by purpose + size.
const POOL = new Map();
function scratch(name, w, h = w) {
  let c = POOL.get(name);
  if (!c) { c = makeCanvas(w, h); POOL.set(name, c); }
  if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
  const x = c.getContext("2d");
  x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; x.globalCompositeOperation = "source-over";
  x.shadowColor = "transparent"; x.shadowBlur = 0; x.shadowOffsetX = 0; x.shadowOffsetY = 0; x.filter = "none";
  x.clearRect(0, 0, w, h);
  return c;
}
function hexRgb(h) { const n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
function rgba(h, a) { const [r, g, b] = hexRgb(h); return `rgba(${r},${g},${b},${a})`; }
function mix(a, b, t) { const A = hexRgb(a), B = hexRgb(b); return `rgb(${A.map((v, i) => Math.round(v + (B[i] - v) * t)).join(",")})`; }

// ---------- shapes ----------
function polar(ctx, cx, cy, r, f, steps = 180) {
  const pts = [];
  let max = 0;
  for (let i = 0; i < steps; i++) { const t = (i / steps) * TAU; const v = f(t); pts.push([t, v]); max = Math.max(max, v); }
  pts.forEach(([t, v], i) => { const rr = (v / max) * r; const x = cx + Math.cos(t - Math.PI / 2) * rr, y = cy + Math.sin(t - Math.PI / 2) * rr; i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
}
function shapePath(ctx, kind, cx, cy, d, seed = 1) {
  const r = d / 2;
  ctx.beginPath();
  switch (kind) {
    case "square": ctx.rect(cx - r, cy - r, d, d); break;
    case "rounded": {
      const k = d * 0.2, x = cx - r, y = cy - r;
      ctx.moveTo(x + k, y); ctx.arcTo(x + d, y, x + d, y + d, k); ctx.arcTo(x + d, y + d, x, y + d, k);
      ctx.arcTo(x, y + d, x, y, k); ctx.arcTo(x, y, x + d, y, k); break;
    }
    case "squircle": polar(ctx, cx, cy, r, (t) => { const c = Math.abs(Math.cos(t)), s = Math.abs(Math.sin(t)); return Math.pow(Math.pow(c, 5) + Math.pow(s, 5), -1 / 5); }, 240); break;
    case "arch": ctx.moveTo(cx - r, cy + r); ctx.lineTo(cx - r, cy); ctx.arc(cx, cy, r, Math.PI, 0); ctx.lineTo(cx + r, cy + r); break;
    case "hexagon": for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU - Math.PI / 2; const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r; i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); } break;
    case "scallop": polar(ctx, cx, cy, r, (t) => 0.9 + 0.1 * Math.abs(Math.cos(t * 7)), 336); break;
    case "blob": {
      const R = rng(seed + 101), h = [2, 3, 4, 5].map((k) => [k, (0.09 / k) * 2 * (0.4 + R()), R() * TAU]);
      polar(ctx, cx, cy, r, (t) => 1 + h.reduce((s, [k, a, p]) => s + a * Math.cos(k * t + p), 0), 200); break;
    }
    default: ctx.arc(cx, cy, r, 0, TAU);
  }
  ctx.closePath();
}

// Frame geometry for size N: outer diameter, centre and inner (content) diameter.
function frameBox(N, S) {
  const d = (N * S.frame) / 100, cx = N / 2;
  const cy = S.popout ? N - d / 2 - (N - d) * 0.12 : N / 2;
  const u = N / 1024, ring = S.ringW * u * 0.5, gap = ring > 0 ? S.gapW * u * 0.5 : 0;
  return { d, cx, cy, ring, gap, inner: Math.max(d * 0.1, d - 2 * (ring + gap)) };
}

// ---------- backgrounds ----------
function bgColors(S) { return S.use3 ? [S.c1, S.c2, S.c3] : [S.c1, S.c2]; }
function stops(g, cols) { cols.forEach((c, i) => g.addColorStop(i / (cols.length - 1), c)); return g; }

function drawBackground(ctx, N, S, A) {
  const cols = bgColors(S), a = (S.angle * Math.PI) / 180;
  switch (S.bgType) {
    case "none": return;
    case "solid": ctx.fillStyle = S.c1; break;
    case "linear": {
      const L = (N / 2) * (Math.abs(Math.cos(a)) + Math.abs(Math.sin(a)));
      ctx.fillStyle = stops(ctx.createLinearGradient(N / 2 - Math.sin(a) * L, N / 2 + Math.cos(a) * L, N / 2 + Math.sin(a) * L, N / 2 - Math.cos(a) * L), cols);
      break;
    }
    case "radial": ctx.fillStyle = stops(ctx.createRadialGradient(N * 0.5, N * 0.4, 0, N * 0.5, N * 0.45, N * 0.75), cols); break;
    case "conic":
      if (ctx.createConicGradient) ctx.fillStyle = stops(ctx.createConicGradient(a, N / 2, N / 2), [...cols, cols[0]]);
      else ctx.fillStyle = stops(ctx.createLinearGradient(0, 0, N, N), cols);
      break;
    case "mesh": ctx.drawImage(meshTile(S), 0, 0, N, N); return;
    case "pattern": ctx.fillStyle = S.c1; ctx.fillRect(0, 0, N, N); drawPattern(ctx, N, S); return;
    case "tiles": drawTiles(ctx, N, S); return;
    case "art": // rendered asynchronously by the art worker; until then, the base colour
      if (A && A.artBmp) { ctx.imageSmoothingQuality = "high"; ctx.drawImage(A.artBmp, 0, 0, N, N); } else { ctx.fillStyle = S.c1; ctx.fillRect(0, 0, N, N); }
      return;
    case "photo": case "image": drawPhotoBg(ctx, N, S, A); return;
  }
  ctx.fillRect(0, 0, N, N);
}

// Soft colour field: blobs on a tiny canvas, smoothed by upscaling.
function meshTile(S) {
  const c = scratch("mesh", 40), x = c.getContext("2d"), R = rng(S.seed), cols = bgColors(S);
  x.fillStyle = cols[0]; x.fillRect(0, 0, 40, 40);
  for (let i = 0; i < 7; i++) {
    const col = cols[1 + (i % (cols.length - 1))] || cols[0], px = R() * 40, py = R() * 40, r = 10 + R() * 18;
    const g = x.createRadialGradient(px, py, 0, px, py, r); g.addColorStop(0, rgba(col, 0.9)); g.addColorStop(1, rgba(col, 0));
    x.fillStyle = g; x.fillRect(0, 0, 40, 40);
  }
  const big = scratch("mesh2", 160); const bx = big.getContext("2d");
  bx.imageSmoothingQuality = "high"; bx.drawImage(c, 0, 0, 160, 160);
  return big;
}

function drawPhotoBg(ctx, N, S, A) {
  const src = S.bgType === "image" ? A.bgImage : A.photo;
  if (!src) { ctx.fillStyle = S.c1; ctx.fillRect(0, 0, N, N); return; }
  // Blur by drawing small and scaling up (works in every browser, unlike ctx.filter).
  const k = Math.max(1, 1 + S.bgBlur * 0.6), w = Math.max(8, Math.round(N / k));
  const t = scratch("pbg", w), tx = t.getContext("2d");
  tx.imageSmoothingQuality = "high";
  if (S.bgType === "photo") { tx.scale(w / N, w / N); subjectTransform(tx, N, S, A); tx.drawImage(src, 0, 0); }
  else { const s = Math.max(w / src.width, w / src.height); tx.drawImage(src, (w - src.width * s) / 2, (w - src.height * s) / 2, src.width * s, src.height * s); }
  ctx.save(); ctx.imageSmoothingQuality = "high";
  if (S.bgType === "photo") { ctx.fillStyle = S.c1; ctx.fillRect(0, 0, N, N); }
  ctx.drawImage(t, 0, 0, N, N);
  if (S.bgDim) { ctx.fillStyle = S.bgDim > 0 ? `rgba(0,0,0,${S.bgDim / 100})` : `rgba(255,255,255,${-S.bgDim / 100})`; ctx.fillRect(0, 0, N, N); }
  ctx.restore();
}

function drawPattern(ctx, N, S) {
  const p = (N * S.patScale) / 100, w = S.patWeight / 100, col = S.c2, R = rng(S.seed);
  ctx.save();
  ctx.globalAlpha = S.patAlpha / 100; ctx.fillStyle = col; ctx.strokeStyle = col;
  const rotated = (fn) => { ctx.translate(N / 2, N / 2); ctx.rotate((S.angle * Math.PI) / 180); ctx.translate(-N, -N); fn(N * 2); };
  if (TAPIZ_PATTERNS.has(S.pattern)) { tapizPattern(ctx, S.pattern, N, p, p * (0.06 + 0.3 * w)); ctx.restore(); return; }
  switch (S.pattern) {
    case "dots": for (let y = 0, row = 0; y < N + p; y += p * 0.866, row++) for (let x = (row % 2) * p / 2; x < N + p; x += p) { ctx.beginPath(); ctx.arc(x, y, p * 0.42 * w, 0, TAU); ctx.fill(); } break;
    case "halftone": for (let y = 0, row = 0; y < N + p; y += p * 0.6, row++) for (let x = (row % 2) * p * 0.35; x < N + p; x += p * 0.7) {
      const r = p * 0.38 * Math.max(0.04, Math.min(1, (y / N) * (0.4 + w * 1.2))); ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); } break;
    case "stripes": rotated((M) => { for (let x = 0; x < M; x += p) ctx.fillRect(x, 0, p * w * 0.9, M); }); break;
    case "grid": { const lw = Math.max(1, p * w * 0.18); for (let x = 0; x < N + p; x += p) ctx.fillRect(x - lw / 2, 0, lw, N); for (let y = 0; y < N + p; y += p) ctx.fillRect(0, y - lw / 2, N, lw); break; }
    case "checker": rotated((M) => { for (let y = 0, i = 0; y < M; y += p, i++) for (let x = (i % 2) * p; x < M; x += p * 2) ctx.fillRect(x, y, p, p); }); break;
    case "rays": {
      const n = Math.max(6, Math.round(240 / S.patScale)), a0 = (S.angle * Math.PI) / 180, half = (Math.PI / n) * (0.25 + w * 0.75);
      for (let i = 0; i < n; i++) { const a = a0 + (i / n) * TAU; ctx.beginPath(); ctx.moveTo(N / 2, N / 2); ctx.arc(N / 2, N / 2, N, a - half / 2, a + half / 2); ctx.fill(); }
      break;
    }
    case "rings": ctx.lineWidth = p * w * 0.5; for (let r = p / 2; r < N; r += p) { ctx.beginPath(); ctx.arc(N / 2, N / 2, r, 0, TAU); ctx.stroke(); } break;
    case "waves": ctx.lineWidth = p * w * 0.3; ctx.lineCap = "round"; for (let y = -p; y < N + p; y += p * 0.7) { ctx.beginPath(); for (let x = 0; x <= N; x += 4) { const yy = y + Math.sin((x / p) * Math.PI) * p * 0.22; x ? ctx.lineTo(x, yy) : ctx.moveTo(x, yy); } ctx.stroke(); } break;
    case "zigzag": ctx.lineWidth = p * w * 0.3; ctx.lineJoin = "round"; for (let y = -p; y < N + p; y += p * 0.7) { ctx.beginPath(); for (let x = 0, i = 0; x <= N + p; x += p / 2, i++) ctx.lineTo(x, y + (i % 2 ? p * 0.25 : 0)); ctx.stroke(); } break;
    case "plus": { const a = p * 0.32, t = Math.max(1, p * w * 0.16); for (let y = p / 2, row = 0; y < N + p; y += p, row++) for (let x = p / 2 + (row % 2) * p / 2; x < N + p; x += p) { ctx.fillRect(x - a / 2, y - t / 2, a, t); ctx.fillRect(x - t / 2, y - a / 2, t, a); } break; }
    case "confetti": {
      const n = Math.round((N * N) / (p * p) * 0.9), cols = S.use3 ? [S.c2, S.c3] : [S.c2];
      for (let i = 0; i < n; i++) {
        ctx.fillStyle = ctx.strokeStyle = cols[i % cols.length];
        const x = R() * N, y = R() * N, s = p * (0.15 + R() * 0.25) * (0.5 + w), kind = R();
        ctx.save(); ctx.translate(x, y); ctx.rotate(R() * TAU);
        if (kind < 0.35) { ctx.beginPath(); ctx.arc(0, 0, s / 2, 0, TAU); ctx.fill(); }
        else if (kind < 0.65) ctx.fillRect(-s / 2, -s / 5, s, s / 2.5);
        else { ctx.lineWidth = s / 4; ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(-s, 0); ctx.quadraticCurveTo(-s / 2, -s / 2, 0, 0); ctx.quadraticCurveTo(s / 2, s / 2, s, 0); ctx.stroke(); }
        ctx.restore();
      }
      break;
    }
  }
  ctx.restore();
}

let NOISE = null;
function drawGrain(ctx, N, amount) {
  if (!amount) return;
  if (!NOISE) {
    NOISE = makeCanvas(256, 256); const x = NOISE.getContext("2d"), d = x.createImageData(256, 256);
    for (let i = 0; i < d.data.length; i += 4) { const v = Math.random() * 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; }
    x.putImageData(d, 0, 0);
  }
  ctx.save(); ctx.globalCompositeOperation = "overlay"; ctx.globalAlpha = amount / 180;
  const s = Math.max(1, N / 1024); ctx.scale(s, s); ctx.fillStyle = ctx.createPattern(NOISE, "repeat"); ctx.fillRect(0, 0, N / s, N / s);
  ctx.restore();
}

// ---------- ring ----------
function ringFill(ctx, S, b) {
  if (S.ringStyle === "solid") return S.ring1;
  if (S.ringStyle === "grad") { const r = b.d / 2; return stops(ctx.createLinearGradient(b.cx - r, b.cy + r, b.cx + r, b.cy - r), [S.ring1, S.ring2]); }
  const cols = ["#feda75", "#fa7e1e", "#d62976", "#962fbf", "#4f5bd5", "#feda75"];
  if (ctx.createConicGradient) return stops(ctx.createConicGradient(Math.PI * 0.75, b.cx, b.cy), cols);
  return stops(ctx.createLinearGradient(b.cx - b.d / 2, b.cy + b.d / 2, b.cx + b.d / 2, b.cy - b.d / 2), cols.slice(0, 5));
}
function drawRing(ctx, S, b) {
  if (b.ring <= 0) return;
  // Even-odd fill of the outer + inner outlines gives the band.
  const band = (outer, inner, fill) => {
    const p = new Path2D(); tracePath(p, S, b.cx, b.cy, outer); tracePath(p, S, b.cx, b.cy, inner);
    ctx.fillStyle = fill; ctx.fill(p, "evenodd");
  };
  band(b.d, b.d - 2 * b.ring, ringFill(ctx, S, b));
  if (b.gap > 0 && !S.gapClear) band(b.d - 2 * b.ring, b.inner, S.gapColor);
}
// Path2D version of shapePath (Path2D supports the same calls).
function tracePath(p, S, cx, cy, d) {
  const proxy = { beginPath() {}, closePath: () => p.closePath(), moveTo: (...a) => p.moveTo(...a), lineTo: (...a) => p.lineTo(...a),
    arc: (...a) => p.arc(...a), arcTo: (...a) => p.arcTo(...a), rect: (...a) => p.rect(...a) };
  shapePath(proxy, S.shape, cx, cy, d, S.seed);
}

// ---------- subject ----------
// A: { photo, cut, bbox:{x,y,w,h} } — cut is the processed cut-out at photo resolution.
function subjectK(N, S, A) { return (N * 0.9 * (S.scale / 100)) / Math.max(A.bbox.h, A.bbox.w * 0.85); }
function subjectTransform(ctx, N, S, A) {
  const k = subjectK(N, S, A), cx = A.bbox.x + A.bbox.w / 2, cy = A.bbox.y + A.bbox.h / 2;
  ctx.translate(S.x * N, S.y * N); ctx.rotate((S.rot * Math.PI) / 180); ctx.scale(S.flip ? -k : k, k); ctx.translate(-cx, -cy);
}
// Canvas point → photo pixel (for the retouch brush).
function toPhoto(N, S, A, px, py) {
  const k = subjectK(N, S, A), a = (-S.rot * Math.PI) / 180;
  let dx = px - S.x * N, dy = py - S.y * N;
  const rx = dx * Math.cos(a) - dy * Math.sin(a), ry = dx * Math.sin(a) + dy * Math.cos(a);
  return { x: (S.flip ? -rx : rx) / k + A.bbox.x + A.bbox.w / 2, y: ry / k + A.bbox.y + A.bbox.h / 2, k };
}

// Outline: a tinted copy of `silSrc` stamped in a circle around itself, with `src` drawn on top.
function silhouetteRing(src, silSrc, N, width, color, name) {
  const sil = scratch(name + "s", N), sx = sil.getContext("2d");
  sx.drawImage(silSrc, 0, 0); sx.globalCompositeOperation = "source-in"; sx.fillStyle = color; sx.fillRect(0, 0, N, N);
  const out = scratch(name, N), ox = out.getContext("2d");
  const dirs = Math.min(64, Math.max(16, Math.round(width * 1.6)));
  for (const r of width > 6 ? [width, width * 0.55] : [width])
    for (let i = 0; i < dirs; i++) { const a = (i / dirs) * TAU; ox.drawImage(sil, Math.cos(a) * r, Math.sin(a) * r); }
  ox.drawImage(sil, 0, 0); ox.drawImage(src, 0, 0);
  return out;
}
// Hard-edged version of the cut-out so loose, half-transparent hair doesn't sprout outline scribbles.
function solidOf(c) {
  const w = c.width, h = c.height, o = makeCanvas(w, h), id = c.getContext("2d").getImageData(0, 0, w, h), p = id.data;
  for (let i = 3; i < p.length; i += 4) { const a = p[i]; p[i] = a < 90 ? 0 : a > 140 ? 255 : (a - 90) * 5.1; p[i - 1] = p[i - 2] = p[i - 3] = 255; }
  o.getContext("2d").putImageData(id, 0, 0);
  return o;
}

function subjectLayer(N, S, A, effects) {
  let L = scratch("subj", N); const lx = L.getContext("2d");
  lx.imageSmoothingQuality = "high"; subjectTransform(lx, N, S, A); lx.drawImage(A.cut, 0, 0);
  if (!effects) return L;
  const u = N / 1024;
  if (S.outlineW > 0) {
    if (!A.cut.solid) A.cut.solid = solidOf(A.cut);
    const sol = scratch("solid", N), sx = sol.getContext("2d");
    sx.imageSmoothingQuality = "high"; subjectTransform(sx, N, S, A); sx.drawImage(A.cut.solid, 0, 0);
    L = silhouetteRing(L, sol, N, S.outlineW * u, S.outlineColor, "ol1");
    if (S.outline2W > 0) L = silhouetteRing(L, L, N, S.outline2W * u, S.outline2Color, "ol2");
  }
  if (S.shadow > 0 || S.glow > 0) {
    const T = scratch("shad", N), tx = T.getContext("2d");
    if (S.glow > 0) {
      tx.shadowColor = S.glowColor; tx.shadowBlur = S.glow * 0.6 * u;
      tx.drawImage(L, 0, 0); if (S.glow > 40) tx.drawImage(L, 0, 0);
    }
    if (S.shadow > 0) {
      tx.shadowColor = rgba(S.shadowColor, Math.min(0.85, 0.15 + S.shadow / 120));
      tx.shadowBlur = (8 + S.shadow * 0.7) * u; tx.shadowOffsetY = S.shadowY * u;
    } else { tx.shadowColor = "transparent"; }
    tx.drawImage(L, 0, 0);
    L = T;
  }
  return L;
}

// ---------- main ----------
// opts.retouch: show the removed parts as a ghost and skip effects/clipping so the brush can reach everything.
function compose(ctx, N, S, A, opts = {}) {
  ctx.save(); ctx.clearRect(0, 0, N, N);
  const b = frameBox(N, S);
  if (S.outside === "color" || opts.opaque) { ctx.fillStyle = S.outsideColor; ctx.fillRect(0, 0, N, N); }
  drawRing(ctx, S, b);
  if (b.gap > 0 && S.gapClear && S.outside === "color") {
    ctx.save(); const p = new Path2D(); tracePath(p, S, b.cx, b.cy, b.d - 2 * b.ring); ctx.clip(p);
    ctx.clearRect(0, 0, N, N); if (opts.opaque) { ctx.fillStyle = S.outsideColor; ctx.fillRect(0, 0, N, N); } ctx.restore();
  }
  ctx.save(); shapePath(ctx, S.shape, b.cx, b.cy, b.inner, S.seed); ctx.clip();
  drawBackground(ctx, N, S, A); drawGrain(ctx, N, S.grain);
  ctx.restore();
  if (A.cut) {
    if (opts.retouch) {
      ctx.save(); ctx.globalAlpha = 0.28; subjectTransform(ctx, N, S, A); ctx.drawImage(A.photo, 0, 0); ctx.restore();
      ctx.drawImage(subjectLayer(N, S, A, false), 0, 0);
    } else {
      const L = subjectLayer(N, S, A, true);
      const M = scratch("clip", N), mx = M.getContext("2d");
      mx.fillStyle = "#000"; shapePath(mx, S.shape, b.cx, b.cy, b.inner, S.seed); mx.fill();
      if (S.popout) mx.fillRect(0, 0, N, b.cy);
      mx.globalCompositeOperation = "source-in"; mx.drawImage(L, 0, 0);
      ctx.drawImage(M, 0, 0);
    }
  }
  ctx.restore();
}

// ---------- cut-out processing (photo resolution) ----------
function boxBlurAlpha(a, w, h, r) {
  if (r < 1) return a;
  const tmp = new Float32Array(w * h), out = new Uint8ClampedArray(w * h), d = 2 * r + 1;
  for (let y = 0; y < h; y++) {
    let s = 0; const o = y * w;
    for (let i = -r; i <= r; i++) s += a[o + Math.min(w - 1, Math.max(0, i))];
    for (let x = 0; x < w; x++) { tmp[o + x] = s / d; s += a[o + Math.min(w - 1, x + r + 1)] - a[o + Math.max(0, x - r)]; }
  }
  for (let x = 0; x < w; x++) {
    let s = 0;
    for (let i = -r; i <= r; i++) s += tmp[Math.min(h - 1, Math.max(0, i)) * w + x];
    for (let y = 0; y < h; y++) { out[y * w + x] = s / d; s += tmp[Math.min(h - 1, y + r + 1) * w + x] - tmp[Math.max(0, y - r) * w + x]; }
  }
  return out;
}
// Feather blurs the edge; choke > 0 eats into the subject, < 0 grows it (blur + shifted threshold).
function refineMask(mask, feather, choke) {
  const w = mask.width, h = mask.height, s = Math.max(w, h) / 1000;
  const id = mask.getContext("2d").getImageData(0, 0, w, h), px = id.data;
  let a = new Uint8ClampedArray(w * h);
  for (let i = 0; i < a.length; i++) a[i] = px[i * 4 + 3];
  const r = Math.round((feather + Math.abs(choke)) * s);
  a = boxBlurAlpha(boxBlurAlpha(a, w, h, Math.ceil(r / 2)), w, h, Math.floor(r / 2));
  if (choke) {
    const th = choke > 0 ? 0.5 + 0.4 * Math.min(1, choke / 5) : 0.5 - 0.4 * Math.min(1, -choke / 5);
    const sw = feather > 0 ? 0.22 : 0.05, lo = Math.max(0, th - sw), hi = Math.min(1, th + sw);
    for (let i = 0; i < a.length; i++) { const t = Math.min(1, Math.max(0, (a[i] / 255 - lo) / (hi - lo))); a[i] = t * t * (3 - 2 * t) * 255; }
  }
  const out = makeCanvas(w, h), ox = out.getContext("2d"), od = ox.createImageData(w, h);
  for (let i = 0; i < a.length; i++) { const j = i * 4; od.data[j] = od.data[j + 1] = od.data[j + 2] = 255; od.data[j + 3] = a[i]; }
  ox.putImageData(od, 0, 0);
  return out;
}
function buildCut(photo, mask, S, fast) {
  const w = photo.width, h = photo.height, out = makeCanvas(w, h), x = out.getContext("2d");
  x.drawImage(photo, 0, 0);
  if (mask) {
    const m = !fast && (S.feather || S.choke) ? refineMask(mask, S.feather, S.choke) : mask;
    x.globalCompositeOperation = "destination-in"; x.drawImage(m, 0, 0); x.globalCompositeOperation = "source-over";
  }
  const toned = S.tone !== "color" || S.bright !== 100 || S.contrast !== 100 || S.sat !== 100;
  if (!toned) return out;
  const id = x.getImageData(0, 0, w, h), p = id.data, br = S.bright / 100, ct = S.contrast / 100, sat = S.sat / 100;
  const d1 = hexRgb(S.duo1), d2 = hexRgb(S.duo2);
  for (let i = 0; i < p.length; i += 4) {
    if (!p[i + 3]) continue;
    let r = p[i] * br, g = p[i + 1] * br, bl = p[i + 2] * br;
    r = (r - 128) * ct + 128; g = (g - 128) * ct + 128; bl = (bl - 128) * ct + 128;
    const l = 0.2126 * r + 0.7152 * g + 0.0722 * bl;
    if (S.tone === "gray") { r = g = bl = l; }
    else if (S.tone === "duo") { const t = Math.min(1, Math.max(0, l / 255)); r = d1[0] + (d2[0] - d1[0]) * t; g = d1[1] + (d2[1] - d1[1]) * t; bl = d1[2] + (d2[2] - d1[2]) * t; }
    else if (sat !== 1) { r = l + (r - l) * sat; g = l + (g - l) * sat; bl = l + (bl - l) * sat; }
    p[i] = r; p[i + 1] = g; p[i + 2] = bl;
  }
  x.putImageData(id, 0, 0);
  return out;
}
function maskBBox(mask) {
  const w = mask.width, h = mask.height, d = mask.getContext("2d").getImageData(0, 0, w, h).data;
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 100) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < 0) return { x: 0, y: 0, w, h, bottom: true };
  return { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1, bottom: y1 >= h - 3 };
}

// ---------- cleaning the model's mask (once, right after the cut-out) ----------
function smooth01(lo, hi, v) { const t = Math.min(1, Math.max(0, (v - lo) / (hi - lo))); return t * t * (3 - 2 * t); }
function blurF(src, w, h, r) {
  if (r < 1) return src;
  const tmp = new Float32Array(w * h), out = new Float32Array(w * h), d = 2 * r + 1;
  for (let y = 0; y < h; y++) {
    const o = y * w; let s = 0;
    for (let i = -r; i <= r; i++) s += src[o + Math.min(w - 1, Math.max(0, i))];
    for (let x = 0; x < w; x++) { tmp[o + x] = s / d; s += src[o + Math.min(w - 1, x + r + 1)] - src[o + Math.max(0, x - r)]; }
  }
  for (let x = 0; x < w; x++) {
    let s = 0;
    for (let i = -r; i <= r; i++) s += tmp[Math.min(h - 1, Math.max(0, i)) * w + x];
    for (let y = 0; y < h; y++) { out[y * w + x] = s / d; s += tmp[Math.min(h - 1, y + r + 1) * w + x] - tmp[Math.max(0, y - r) * w + x]; }
  }
  return out;
}
const blur2 = (a, w, h, r) => blurF(blurF(a, w, h, r), w, h, r);

// Normalised blur: average of `vals` (arrays) where weight wt is 1, spread over radius r. Returns [...avgs, coverage].
function spreadAvg(vals, wt, w, h, r) {
  const n = w * h, cov = blur2(wt, w, h, r);
  return [...vals.map((v) => { const f = new Float32Array(n); for (let i = 0; i < n; i++) f[i] = v[i] * wt[i]; return blur2(f, w, h, r); }), cov];
}

// Post-process the model's mask once, right after the cut-out. Returns { mask, fg }:
// 1) Levels: low-confidence body parts (an arm, a shoulder) become solid, faint haze disappears.
// 2) Islands: blobs not connected to a sizeable part of the subject (leftover background) are dropped.
// 3) Edge keying: near the edge, pixels that look like the local background colour lose opacity (the light halo).
// 4) Colour: mixed edge pixels are "unmixed" from that background colour, or repainted from the subject's interior.
function refineCutout(photo, mask, opts = {}) {
  const w = photo.width, h = photo.height, n = w * h, sc = Math.max(w, h) / 1000;
  const pd = photo.getContext("2d").getImageData(0, 0, w, h), p = pd.data;
  const md = mask.getContext("2d").getImageData(0, 0, w, h), m = md.data;
  const a = new Float32Array(n), a0 = new Float32Array(n);
  for (let i = 0; i < n; i++) { a0[i] = m[i * 4 + 3] / 255; a[i] = smooth01(0.1, 0.6, a0[i]); }

  // islands (4-connected, alpha ≥ 0.16)
  const label = new Int32Array(n), sizes = [0], stack = new Int32Array(n), on = (i) => a[i] >= 0.16 && !label[i];
  for (let s0 = 0; s0 < n; s0++) {
    if (!on(s0)) continue;
    const L = sizes.length; let top = 0, size = 0;
    stack[top++] = s0; label[s0] = L;
    while (top) {
      const i = stack[--top], x = i % w; size++;
      if (x > 0 && on(i - 1)) { label[i - 1] = L; stack[top++] = i - 1; }
      if (x < w - 1 && on(i + 1)) { label[i + 1] = L; stack[top++] = i + 1; }
      if (i >= w && on(i - w)) { label[i - w] = L; stack[top++] = i - w; }
      if (i < n - w && on(i + w)) { label[i + w] = L; stack[top++] = i + w; }
    }
    sizes.push(size);
  }
  const keepMin = Math.max(Math.max(...sizes) * 0.03, n * 0.0004), kept = new Float32Array(n);
  for (let i = 0; i < n; i++) kept[i] = label[i] && sizes[label[i]] >= keepMin ? 1 : 0;
  const nearKept = blurF(kept, w, h, Math.max(2, Math.round(2.5 * sc)));
  for (let i = 0; i < n; i++) if (!kept[i] && (label[i] || nearKept[i] <= 0)) a[i] = 0;
  // Guided filter (He et al.): re-fit the soft edge to the photo's own edges, so the mask follows
  // strands of hair and shoulders instead of the model's coarser outline. Only the edge band changes.
  if (opts.guided !== false) {
    const r = Math.max(2, Math.round(3 * sc)), eps = 0.0006, I = new Float32Array(n), II = new Float32Array(n), IP = new Float32Array(n);
    for (let i = 0; i < n; i++) { const j = i * 4; I[i] = (0.299 * p[j] + 0.587 * p[j + 1] + 0.114 * p[j + 2]) / 255; II[i] = I[i] * I[i]; IP[i] = I[i] * a[i]; }
    const mI = blurF(I, w, h, r), mP = blurF(a, w, h, r), mII = blurF(II, w, h, r), mIP = blurF(IP, w, h, r);
    const ca = new Float32Array(n), cb = new Float32Array(n);
    for (let i = 0; i < n; i++) { const v = mII[i] - mI[i] * mI[i], cov = mIP[i] - mI[i] * mP[i]; ca[i] = cov / (v + eps); cb[i] = mP[i] - ca[i] * mI[i]; }
    const mA = blurF(ca, w, h, r), mB = blurF(cb, w, h, r), band = blurF(a, w, h, r * 2);
    for (let i = 0; i < n; i++) if (band[i] > 0.01 && band[i] < 0.99) a[i] = Math.min(1, Math.max(0, mA[i] * I[i] + mB[i]));
  }
  // Where the model had some belief, close to the kept subject, a pixel that clearly isn't background may be raised.
  const zone = blurF(kept, w, h, Math.max(4, Math.round(12 * sc)));
  const canRaise = new Uint8Array(n);
  for (let i = 0; i < n; i++) canRaise[i] = a0[i] > 0.02 && zone[i] > 0 && !(label[i] && !kept[i]) ? 1 : 0;

  // local background colour (from pixels clearly away from the subject) and its spread
  const R = new Float32Array(n), G = new Float32Array(n), B = new Float32Array(n), L2 = new Float32Array(n);
  for (let i = 0; i < n; i++) { const j = i * 4; R[i] = p[j]; G[i] = p[j + 1]; B[i] = p[j + 2]; const l = 0.3 * R[i] + 0.59 * G[i] + 0.11 * B[i]; L2[i] = l * l; }
  const near = blur2(a, w, h, Math.max(1, Math.round(4 * sc)));
  const wb = new Float32Array(n), wf = new Float32Array(n);
  for (let i = 0; i < n; i++) { wb[i] = near[i] < 0.01 && a0[i] < 0.02 ? 1 : 0; wf[i] = near[i] > 0.985 ? 1 : 0; }
  const rb = Math.max(4, Math.round(18 * sc)), rf = Math.max(2, Math.round(5 * sc));
  const B1 = spreadAvg([R, G, B, L2], wb, w, h, rb), B2 = spreadAvg([R, G, B, L2], wb, w, h, rb * 4);
  const F1 = spreadAvg([R, G, B], wf, w, h, rf), F2 = spreadAvg([R, G, B], wf, w, h, rf * 5);

  const edge = blur2(a, w, h, Math.max(1, Math.round(2 * sc)));
  for (let i = 0; i < n; i++) {
    let al = a[i];
    const j = i * 4;
    if (al >= 0.995 && edge[i] >= 0.995) { m[j + 3] = 255; continue; }
    if (al <= 0.004 && !canRaise[i]) {
      // Just outside the subject: give it the subject's colour so feathering doesn't bring the old background back.
      m[j + 3] = 0;
      if (near[i] > 0.002) { const Fs = F1[3][i] > 0.02 ? F1 : F2[3][i] > 1e-4 ? F2 : null; if (Fs) for (let c = 0; c < 3; c++) p[j + c] = Fs[c][i] / Fs[3][i]; }
      continue;
    }
    const I = [p[j], p[j + 1], p[j + 2]];
    const Bs = B1[4][i] > 0.02 ? B1 : B2[4][i] > 1e-4 ? B2 : null;
    let bg = null;
    if (Bs) {
      const c = Bs[4][i]; bg = [Bs[0][i] / c, Bs[1][i] / c, Bs[2][i] / c];
      const lm = 0.3 * bg[0] + 0.59 * bg[1] + 0.11 * bg[2], std = Math.sqrt(Math.max(0, Bs[3][i] / c - lm * lm));
      const d = Math.hypot(I[0] - bg[0], I[1] - bg[1], I[2] - bg[2]), lo = 8 + 1.5 * std;
      const key = smooth01(lo, lo + 35, d), trust = 1 - smooth01(18, 40, std);
      al -= trust * Math.max(0, al - key);
      if (canRaise[i]) al += trust * Math.max(0, key * smooth01(0.02, 0.2, a0[i]) - al);
    }
    const Fs = F1[3][i] > 0.02 ? F1 : F2[3][i] > 1e-4 ? F2 : null;
    const fl = Fs ? [Fs[0][i] / Fs[3][i], Fs[1][i] / Fs[3][i], Fs[2][i] / Fs[3][i]] : I;
    const mixT = smooth01(0.2, 0.65, al);
    for (let c = 0; c < 3; c++) {
      const un = bg ? Math.min(255, Math.max(0, (I[c] - (1 - al) * bg[c]) / Math.max(al, 0.05))) : I[c] * 0.5 + fl[c] * 0.5;
      p[j + c] = fl[c] + (un - fl[c]) * mixT;
    }
    m[i * 4 + 3] = al < 0.03 ? 0 : al * 255;
  }
  for (let i = 0; i < n; i++) m[i * 4] = m[i * 4 + 1] = m[i * 4 + 2] = 255;
  mask.getContext("2d").putImageData(md, 0, 0);
  const fg = makeCanvas(w, h); fg.getContext("2d").putImageData(pd, 0, 0);
  return { mask, fg };
}

// ---------- ported from Tapiz: lattice patterns and Material tiles ----------
function mulberry32(a) {
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const hash2 = (a, b) => { let h = (a * 374761393 + b * 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
function* lattice(vis, step, origin) {
  const s = (v, o) => o + Math.floor((v - o) / step) * step - step;
  for (let y = s(vis.y0, origin.y); y < vis.y1 + step; y += step)
    for (let x = s(vis.x0, origin.x); x < vis.x1 + step; x += step) yield [x, y];
}
// Tapiz lattice patterns on an N×N square: cell size c, motif radius r. Caller sets fill/stroke style.
function tapizPattern(ctx, id, N, c0, r) {
  const W = N, vis = { x0: 0, y0: 0, x1: N, y1: N };
  const fit = (s) => W / Math.max(1, Math.round(W / s));
  const ph = (s, alt) => { const v = (W / 2 - (alt ? s / 4 : s / 2)) % s; return v < 0 ? v + s : v; };
  const c = fit(c0);
  const circle = (x, y, rr) => { ctx.moveTo(x + rr, y); ctx.arc(x, y, rr, 0, TAU); };
  const diag = (fn) => { for (const [x, y] of lattice(vis, c, { x: ph(c, true), y: c / 4 })) { fn(x, y, 0); fn(x + c / 2, y + c / 2, 1); } };
  const hex = (s, fn) => {
    const dy = (s * Math.sqrt(3)) / 2, p0 = ph(s, true);
    for (let j = -2; j * dy < N + dy * 2; j++) {
      const off = j & 1 ? s / 2 : 0, y = j * dy + dy / 2;
      for (let x = p0 + off + Math.floor((-s * 2 - p0) / s) * s; x < N + s * 2; x += s) fn(x, y, j);
    }
  };
  ctx.beginPath();
  switch (id) {
    case "panal": hex(fit(c / Math.pow(3, 0.25)), (x, y) => circle(x, y, r)); ctx.fill(); break;
    case "rombos": { const d = r * 1.3; diag((x, y) => { ctx.moveTo(x, y - d); ctx.lineTo(x + d, y); ctx.lineTo(x, y + d); ctx.lineTo(x - d, y); ctx.closePath(); }); ctx.fill(); break; }
    case "placa": diag((x, y, alt) => { ctx.moveTo(x, y); ctx.ellipse(x, y, r * 1.9, r * 0.5, alt ? Math.PI / 4 : -Math.PI / 4, 0, TAU); }); ctx.fill(); break;
    case "triangulos": {
      const t = r * 1.55;
      hex(fit(c / Math.pow(3, 0.25)), (x, y, j) => { const up = j & 1 ? -1 : 1; ctx.moveTo(x, y - t * up); ctx.lineTo(x + t * 0.866, y + t * 0.5 * up); ctx.lineTo(x - t * 0.866, y + t * 0.5 * up); ctx.closePath(); });
      ctx.fill(); break;
    }
    case "escamas": {
      const s = fit(c * 0.9), rr = s / 2, p0 = ph(s, true), dy = s * 0.5;
      ctx.lineWidth = Math.max(0.6, r * 0.38);
      for (let j = -2; j * dy < N + s; j++) { const y = j * dy, off = j & 1 ? rr : 0; for (let x = p0 + off + Math.floor((-s * 2 - p0) / s) * s; x < N + s; x += s) { ctx.moveTo(x + rr, y); ctx.arc(x, y, rr, 0, Math.PI); } }
      ctx.stroke(); break;
    }
    case "ladrillo": {
      const bw = fit(c * 1.4), bh = c * 0.7, t = Math.max(0.8, r * 0.38), p0 = ph(bw, true);
      for (let j = -1; j * bh < N + bh; j++) {
        const y = j * bh, off = j & 1 ? bw / 2 : 0; ctx.rect(0, y - t / 2, N, t);
        for (let x = p0 + off + Math.floor((-bw * 2 - p0) / bw) * bw; x < N + bw; x += bw) ctx.rect(x - t / 2, y, t, bh);
      }
      ctx.fill("nonzero"); break;
    }
    case "fibra": {
      const half = fit(c / 2), t = half * Math.min(0.46, 0.12 + r / c), gap = (half - 2 * t) / 3;
      for (const [x, y] of lattice(vis, half, { x: 0, y: 0 })) {
        const i = Math.round(x / half), j = Math.round(y / half);
        if ((i + j) & 1) { ctx.rect(x + 0.5, y + gap, half - 1, t); ctx.rect(x + 0.5, y + 2 * gap + t, half - 1, t); }
        else { ctx.rect(x + gap, y + 0.5, t, half - 1); ctx.rect(x + 2 * gap + t, y + 0.5, t, half - 1); }
      }
      ctx.fill("nonzero"); break;
    }
    case "hexagonos": {
      const s = fit(c * 1.1), R = s / Math.sqrt(3);
      ctx.lineWidth = Math.max(0.6, r * 0.38); ctx.lineJoin = "round";
      hex(s, (x, y) => { for (let i = 0; i < 6; i++) { const a = Math.PI / 6 + (i * Math.PI) / 3, px = x + R * Math.cos(a), py = y + R * Math.sin(a); i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); } ctx.closePath(); });
      ctx.stroke(); break;
    }
    case "destellos": {
      const star = (x, y, a) => { const q = a * 0.1; ctx.moveTo(x, y - a); ctx.quadraticCurveTo(x + q, y - q, x + a, y); ctx.quadraticCurveTo(x + q, y + q, x, y + a); ctx.quadraticCurveTo(x - q, y + q, x - a, y); ctx.quadraticCurveTo(x - q, y - q, x, y - a); ctx.closePath(); };
      const big = Math.min(r * 2.4, c * 0.34); diag((x, y, alt) => star(x, y, alt ? big * 0.45 : big)); ctx.fill(); break;
    }
    case "laberinto": {
      const s = fit(c * 0.75); ctx.lineWidth = Math.max(0.6, r * 0.45); ctx.lineCap = "round";
      for (const [x, y] of lattice(vis, s, { x: 0, y: 0 })) {
        if (hash2(Math.round(x / s), Math.round(y / s)) < 0.5) { ctx.moveTo(x, y); ctx.lineTo(x + s, y + s); } else { ctx.moveTo(x + s, y); ctx.lineTo(x, y + s); }
      }
      ctx.stroke(); break;
    }
    case "meandro": {
      const s = fit(c * 0.9), h = s / 2; ctx.lineWidth = Math.max(0.6, r * 0.42);
      for (const [x, y] of lattice(vis, s, { x: 0, y: 0 })) {
        if (hash2(Math.round(x / s) + 31, Math.round(y / s) - 17) < 0.5) { ctx.moveTo(x + h, y); ctx.arc(x, y, h, 0, Math.PI / 2); ctx.moveTo(x + h, y + s); ctx.arc(x + s, y + s, h, Math.PI, Math.PI * 1.5); }
        else { ctx.moveTo(x + s, y + h); ctx.arc(x + s, y, h, Math.PI / 2, Math.PI); ctx.moveTo(x, y + h); ctx.arc(x, y + s, h, -Math.PI / 2, 0); }
      }
      ctx.stroke(); break;
    }
    case "terrazo": {
      const s = fit(c * 1.1);
      for (const [x, y] of lattice(vis, s, { x: 0, y: 0 })) {
        const i = Math.round(x / s), j = Math.round(y / s);
        for (let m = 0; m < 2; m++) {
          const hh = (q) => hash2(i * 3 + m * 977 + q * 131, j * 5 - m * 613 + q * 71);
          const cx = x + (m ? hh(1) : 0.2 + 0.6 * hh(1)) * s, cy = y + (m ? hh(2) : 0.2 + 0.6 * hh(2)) * s, R = r * (m ? 0.45 + 0.5 * hh(3) : 0.9 + 1.1 * hh(3));
          const n = 4 + Math.floor(hh(4) * 3), rot = hh(5) * TAU;
          for (let v = 0; v < n; v++) { const a = rot + (v / n) * TAU, rr = R * (0.65 + 0.45 * hh(10 + v)); v ? ctx.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr) : ctx.moveTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); }
          ctx.closePath();
        }
      }
      ctx.fill(); break;
    }
  }
}

// Inks for the tiles: the user's tile colours (colour 1 is the base underneath).
function tileInks(S) { return Array.isArray(S.inks) && S.inks.length ? S.inks : [S.c2, S.c3]; }
// Tapiz "Material" designs on an N×N square with S.tiles cells across; colour 1 is the base.
function drawTiles(ctx, N, S) {
  const g = N / S.tiles, inks = tileInks(S), rng = mulberry32(S.seed * 9973 + 17), ov = 0.5;
  const cellRng = (i, j) => mulberry32(S.seed * 131 + i * 7919 + j * 104729);
  const pick = (r, not) => { let c, t = 0; do { c = inks[Math.floor(r() * inks.length)]; } while (c === not && ++t < 8); return c; };
  const rrect = (x, y, w, h, rad) => {
    rad = Math.max(0, Math.min(rad, w / 2, h / 2));
    ctx.moveTo(x + rad, y); ctx.arcTo(x + w, y, x + w, y + h, rad); ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad); ctx.arcTo(x, y, x + w, y, rad); ctx.closePath();
  };
  const eachCell = (fn) => {
    for (let j = 0; j < S.tiles; j++) for (let i = 0; i < S.tiles; i++) {
      const x0 = Math.round(i * g), x1 = Math.round((i + 1) * g), y0 = Math.round(j * g), y1 = Math.round((j + 1) * g);
      ctx.save(); ctx.beginPath(); ctx.rect(x0, y0, x1 - x0, y1 - y0); ctx.clip();
      ctx.translate(x0, y0); ctx.scale((x1 - x0) / g, (y1 - y0) / g);
      fn(0, 0, cellRng(i, j), i, j); ctx.restore();
    }
  };
  const clipCell = (x, y) => { ctx.save(); ctx.beginPath(); ctx.rect(x, y, g + ov, g + ov); ctx.clip(); };
  ctx.save();
  ctx.fillStyle = S.c1; ctx.fillRect(0, 0, N, N);
  switch (S.tile) {
    case "pastillas": {
      const h = g * 0.42, gap = h * 0.38, D = N * Math.SQRT2;
      ctx.translate(N / 2, N / 2); ctx.rotate(-Math.PI / 6);
      for (let y = -D / 2 - h, lane = 0; y < D / 2 + h; y += h + gap, lane++) {
        const r = mulberry32(S.seed * 977 + lane * 15485863);
        for (let x = -D / 2 - r() * h * 6; x < D / 2 + h;) { const len = h * (1.5 + r() * 6); ctx.beginPath(); rrect(x, y, len, h, h / 2); ctx.fillStyle = pick(r); ctx.fill(); x += len + gap; }
      }
      break;
    }
    case "bloques": {
      const gap = g * 0.1, minS = g * 0.85;
      const block = (x, y, w, h) => {
        const c = pick(rng);
        ctx.beginPath(); rrect(x + gap / 2, y + gap / 2, w - gap, h - gap, g * 0.22); ctx.fillStyle = c; ctx.fill();
        const m = rng();
        if (m < 0.5) {
          ctx.save(); ctx.beginPath(); rrect(x + gap / 2, y + gap / 2, w - gap, h - gap, g * 0.22); ctx.clip();
          ctx.beginPath(); ctx.fillStyle = pick(rng, c); const s = Math.min(w, h);
          if (m < 0.2) ctx.arc(x + w / 2, y + h / 2, s * 0.28, 0, TAU);
          else if (m < 0.35) { ctx.moveTo(x + w, y + h); ctx.arc(x + w, y + h, s * 0.62, Math.PI, Math.PI * 1.5); }
          else ctx.arc(x + w / 2, y + h, s * 0.42, Math.PI, 0);
          ctx.fill(); ctx.restore();
        }
      };
      const split = (x, y, w, h, depth) => {
        const canV = w >= 2 * minS, canH = h >= 2 * minS;
        if ((!canV && !canH) || (depth > 2 && rng() < 0.22)) { block(x, y, w, h); return; }
        const vert = canV && (!canH || (w > h ? rng() < 0.75 : rng() < 0.25));
        const L = vert ? w : h, a = Math.max(minS, Math.min(L - minS, L * (0.3 + rng() * 0.4)));
        if (vert) { split(x, y, a, h, depth + 1); split(x + a, y, w - a, h, depth + 1); } else { split(x, y, w, a, depth + 1); split(x, y + a, w, h - a, depth + 1); }
      };
      split(-gap / 2, -gap / 2, N + gap, N + gap, 0);
      break;
    }
    case "truchet":
      ctx.lineWidth = g * 0.26; ctx.lineCap = "butt";
      eachCell((x, y, r) => {
        ctx.beginPath();
        if (r() < 0.5) { ctx.moveTo(x + g / 2, y); ctx.arc(x, y, g / 2, 0, Math.PI / 2); ctx.moveTo(x + g / 2, y + g); ctx.arc(x + g, y + g, g / 2, Math.PI, Math.PI * 1.5); }
        else { ctx.moveTo(x + g, y + g / 2); ctx.arc(x + g, y, g / 2, Math.PI / 2, Math.PI); ctx.moveTo(x, y + g / 2); ctx.arc(x, y + g, g / 2, Math.PI * 1.5, TAU); }
        ctx.strokeStyle = pick(r); ctx.stroke();
      });
      break;
    case "dianas":
      eachCell((x, y, r) => {
        const bg = pick(r), a = pick(r, bg), b = pick(r, a);
        ctx.fillStyle = bg; ctx.fillRect(x, y, g + ov, g + ov); clipCell(x, y);
        const half = r() < 0.4, side = Math.floor(r() * 4);
        const cx = half ? [x + g / 2, x + g, x + g / 2, x][side] : x + g / 2, cy = half ? [y, y + g / 2, y + g, y + g / 2][side] : y + g / 2, R = half ? g * 0.48 : g * 0.42;
        for (let q = 0; q < 4; q++) { ctx.beginPath(); ctx.arc(cx, cy, R * (1 - q * 0.26), 0, TAU); ctx.fillStyle = q === 3 ? bg : q % 2 ? b : a; ctx.fill(); }
        ctx.restore();
      });
      break;
    case "tejido": {
      const t = g * 0.34, gap = (g - 2 * t) / 3, inset = g * 0.07;
      eachCell((x, y, r, i, j) => {
        for (const k of [0, 1]) {
          ctx.beginPath(); ctx.fillStyle = pick(r); const o = k ? 2 * gap + t : gap;
          if ((i + j) % 2 === 0) rrect(x + inset, y + o, g - 2 * inset, t, t / 2); else rrect(x + o, y + inset, t, g - 2 * inset, t / 2);
          ctx.fill();
        }
      });
      break;
    }
    case "colcha":
      eachCell((x, y, r) => {
        const a = pick(r), b = pick(r, a);
        ctx.fillStyle = a; ctx.fillRect(x, y, g + ov, g + ov); ctx.beginPath();
        if (r() < 0.5) { ctx.moveTo(x, y); ctx.lineTo(x + g + ov, y); ctx.lineTo(x, y + g + ov); } else { ctx.moveTo(x + g + ov, y); ctx.lineTo(x + g + ov, y + g + ov); ctx.lineTo(x, y); }
        ctx.closePath(); ctx.fillStyle = b; ctx.fill();
        if (r() < 0.25) { ctx.beginPath(); ctx.arc(x + g / 2, y + g / 2, g * 0.15, 0, TAU); ctx.fillStyle = pick(r, b); ctx.fill(); }
      });
      break;
    case "abanicos":
      eachCell((x, y, r) => {
        const bg = pick(r), c1 = pick(r, bg), c2 = pick(r, c1);
        ctx.fillStyle = bg; ctx.fillRect(x, y, g + ov, g + ov); clipCell(x, y);
        const corner = Math.floor(r() * 4), cx = corner % 2 ? x + g : x, cy = corner > 1 ? y + g : y;
        for (let q = 0; q < 4; q++) { ctx.beginPath(); ctx.moveTo(cx, cy); ctx.arc(cx, cy, g * (0.95 - q * 0.22), 0, TAU); ctx.fillStyle = q === 3 ? bg : q % 2 ? c2 : c1; ctx.fill(); }
        ctx.restore();
      });
      break;
    default: // bauhaus
      eachCell((x, y, r) => {
        const bg = pick(r), fg = pick(r, bg), m = Math.floor(r() * 6), rot = Math.floor(r() * 4);
        ctx.fillStyle = bg; ctx.fillRect(x, y, g + ov, g + ov);
        ctx.save(); ctx.translate(x + g / 2, y + g / 2); ctx.rotate((rot * Math.PI) / 2); ctx.translate(-g / 2, -g / 2);
        ctx.beginPath(); ctx.fillStyle = fg;
        if (m === 0) { ctx.moveTo(0, 0); ctx.arc(0, 0, g, 0, Math.PI / 2); }
        else if (m === 1) ctx.arc(g / 2, 0, g / 2, 0, Math.PI);
        else if (m === 2) ctx.arc(g / 2, g / 2, g * 0.36, 0, TAU);
        else if (m === 3) { ctx.moveTo(0, 0); ctx.lineTo(g, 0); ctx.lineTo(0, g); ctx.closePath(); }
        else if (m === 4) { ctx.moveTo(0, 0); ctx.arc(0, 0, g / 2, 0, Math.PI / 2); ctx.moveTo(g, g); ctx.arc(g, g, g / 2, Math.PI, Math.PI * 1.5); }
        else for (let b = 0; b < 3; b++) ctx.rect(-ov, ((2 * b + 1) * g) / 7, g + 2 * ov, g / 7);
        ctx.fill();
        if (m === 2 && r() < 0.5) { ctx.beginPath(); ctx.fillStyle = bg; ctx.arc(g / 2, g / 2, g * 0.15, 0, TAU); ctx.fill(); }
        ctx.restore();
      });
  }
  ctx.restore();
}
