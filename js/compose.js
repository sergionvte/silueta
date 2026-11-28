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
function refineCutout(photo, mask) {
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
    if ((al <= 0.004 && !canRaise[i]) || (al >= 0.995 && edge[i] >= 0.995)) { m[i * 4 + 3] = al * 255; continue; }
    const j = i * 4, I = [p[j], p[j + 1], p[j + 2]];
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
