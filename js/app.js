"use strict";
// Interface: state ↔ inputs, photo loading and cut-out, drag/pinch, retouch brush, quick styles and export.
(() => {
  const $ = (id) => document.getElementById(id);
  const MAX_PHOTO = 1600;
  const SAVED_KEYS = STYLE_KEYS.concat(["cutMode", "model", "cleanEdges", "exportSize", "fmt"]);
  const CUT_KEYS = new Set(["feather", "choke", "tone", "duo1", "duo2", "bright", "contrast", "sat"]);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const isTouch = matchMedia("(pointer: coarse)").matches;

  const S = loadState();
  const A = { photo: null, cut: null, bbox: null, bgImage: null };
  let autoMask = null, rawMask = null, refined = null, mask = null, placeholder = true, worker = null, small = null;
  let undoStack = [], retouch = false, tab = "photo", cursor = null;
  const cv = $("preview"), ctx = cv.getContext("2d");
  let PN = 1024;

  function loadState() {
    const o = { ...DEFAULTS };
    try {
      const s = JSON.parse(localStorage.getItem("silueta-style") || "null");
      if (s) for (const k of SAVED_KEYS) if (k in s && typeof s[k] === typeof DEFAULTS[k]) o[k] = s[k];
      if (!Array.isArray(o.inks) || !o.inks.length || o.inks.some((c) => !/^#[0-9a-f]{6}$/i.test(c))) o.inks = DEFAULTS.inks.slice();
    } catch (e) {}
    return o;
  }
  let saveT = 0;
  function saveState() {
    clearTimeout(saveT);
    saveT = setTimeout(() => {
      try { localStorage.setItem("silueta-style", JSON.stringify(Object.fromEntries(SAVED_KEYS.map((k) => [k, S[k]])))); } catch (e) {}
    }, 300);
  }
  function setStatus(msg) { $("status").textContent = msg || ""; }
  function busy(on, text) { $("busy").hidden = !on; if (text) $("busyText").textContent = text; }

  // ---------- art backgrounds (Tapiz's designs, rendered in workers) ----------
  // One worker for the preview and exports, one for thumbnails, so a grid of thumbnails never
  // holds up the preview. Results are cached by design + colours + size.
  function artPool(url) {
    const w = new Worker(url), wait = new Map(); let seq = 0;
    w.onmessage = ({ data }) => { const p = wait.get(data.id); if (!p) return; wait.delete(data.id); data.bmp ? p.res(data.bmp) : p.rej(new Error(data.error)); };
    return (N, st) => new Promise((res, rej) => { const id = ++seq; wait.set(id, { res, rej }); w.postMessage({ id, N, st }); });
  }
  const artMain = artPool("js/art-worker.js?v=8"), artThumbs = artPool("js/art-worker.js?v=8");
  const artCache = new Map();
  const lumOf = (h) => { const [r, g, b] = hexRgb(h); return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255; };
  function tapizSt(P, id) {
    const custom = [P.c1, ...P.inks];
    return { style: ART_ABSTRACT.has(id) ? "abstract" : "gradient", abstract: id, gradient: id, palette: "custom", custom, layers: custom.length,
      theme: lumOf(P.c1) < 0.5 ? "dark" : "light", base: P.c1, size: P.artScale, seed: P.seed, grain: 0, dp: {}, panX: 0, panY: 0 };
  }
  // A promise for the design's bitmap at N×N; `.bmp` is set on it once it is ready.
  function artBitmap(P, N, id = P.art, pool = artMain) {
    const key = JSON.stringify([id, N, P.c1, P.inks, P.artScale, P.seed]);
    let p = artCache.get(key);
    if (!p) {
      p = pool(N, tapizSt(P, id));
      p.then((b) => { p.bmp = b; }, () => artCache.delete(key));
      artCache.set(key, p);
      if (artCache.size > 80) artCache.delete(artCache.keys().next().value);
    }
    return p;
  }
  // Preview: show the newest ready bitmap; ask for one design at a time so slider drags don't pile up.
  let artBusy = false;
  function previewArt() {
    const p = artBitmap(S, Math.min(PN, 1000));
    if (p.bmp) { A.artBmp = p.bmp; return; }
    if (artBusy) return;
    artBusy = true;
    p.then((b) => { A.artBmp = b; }, () => {}).finally(() => { artBusy = false; draw(); scheduleThumbs(); });
  }

  // ---------- rendering ----------
  let raf = 0;
  function draw() { if (!raf) raf = requestAnimationFrame(() => { raf = 0; render(); }); }
  function render() {
    if (!A.cut) return;
    if (S.bgType === "art") previewArt();
    compose(ctx, PN, S, A, { retouch });
    if (retouch && cursor) {
      const r = (+$("brushSize").value / 2) * (PN / cv.clientWidth);
      ctx.save(); ctx.lineWidth = Math.max(1, PN / 600);
      ctx.strokeStyle = "rgba(0,0,0,.7)"; ctx.beginPath(); ctx.arc(cursor.x, cursor.y, r + ctx.lineWidth, 0, TAU); ctx.stroke();
      ctx.strokeStyle = "#fff"; ctx.beginPath(); ctx.arc(cursor.x, cursor.y, r, 0, TAU); ctx.stroke(); ctx.restore();
    }
    if (tab === "export") for (const id of ["pv56", "pv128", "pv64", "pv40", "pvSq"]) {
      const c = $(id), x = c.getContext("2d"); x.clearRect(0, 0, c.width, c.height); x.imageSmoothingQuality = "high"; x.drawImage(cv, 0, 0, c.width, c.height);
    }
  }
  new ResizeObserver(() => {
    const n = clamp(Math.round(cv.clientWidth * Math.min(2, devicePixelRatio || 1)), 400, 1400);
    if (n !== PN || cv.width !== n) { PN = n; cv.width = cv.height = n; render(); }
  }).observe($("wrap"));

  function rebuildCut(fast) {
    if (!A.photo) return;
    const auto = S.cutMode === "auto" && !placeholder;
    A.cut = buildCut(auto && A.fg ? A.fg : A.photo, auto ? mask : null, S, fast);
    if (!fast) { small = null; scheduleThumbs(); }
    draw();
  }
  let cutT = 0;
  function queueCut(heavy) { clearTimeout(cutT); cutT = setTimeout(() => rebuildCut(false), heavy ? 140 : 30); }

  // ---------- subject placement ----------
  function bboxFor() {
    if (S.cutMode === "none" && !placeholder) return { x: 0, y: 0, w: A.photo.width, h: A.photo.height, bottom: true, whole: true };
    return maskBBox(placeholder || !mask ? A.photo : mask);
  }
  // Scale/position that fits the subject in the frame: portraits sit on the bottom edge, objects are centred.
  function fitted(P, bb) {
    const b = frameBox(1, P), m = Math.max(bb.h, bb.w * 0.85), hr = bb.h / m, wr = bb.w / m;
    let scale, y;
    if (bb.whole) { scale = (100 * b.inner) / (0.9 * Math.min(hr, wr)); y = b.cy; }
    else {
      let h = b.inner * (P.popout ? 1.1 : bb.bottom ? 0.86 : 0.78);
      if (!bb.bottom && (h * wr) / hr > b.inner * 0.95) h = (b.inner * 0.95 * hr) / wr;
      scale = (100 * h) / (0.9 * hr);
      y = bb.bottom ? b.cy + b.inner / 2 - h / 2 : b.cy;
    }
    return { scale: clamp(Math.round(scale), 20, 250), x: 0.5, y, rot: 0 };
  }
  function fit() { if (A.bbox) { Object.assign(S, fitted(S, A.bbox)); syncInputs(); draw(); scheduleThumbs(); } }

  // ---------- photo loading ----------
  async function readImage(file) {
    try { return await createImageBitmap(file); } catch (e) {
      return await new Promise((res, rej) => { const img = new Image(); img.onload = () => res(img); img.onerror = rej; img.src = URL.createObjectURL(file); });
    }
  }
  function toCanvas(img, max) {
    const w = img.naturalWidth || img.width, h = img.naturalHeight || img.height, s = Math.min(1, max / Math.max(w, h));
    const c = makeCanvas(Math.max(1, Math.round(w * s)), Math.max(1, Math.round(h * s)));
    const x = c.getContext("2d"); x.imageSmoothingQuality = "high"; x.drawImage(img, 0, 0, c.width, c.height);
    return c;
  }
  function hasTransparency(c) {
    const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
    let n = 0; for (let i = 3; i < d.length; i += 16) if (d[i] < 250) n++;
    return n > d.length / 16 / 200;
  }
  function cloneCanvas(c) { const o = makeCanvas(c.width, c.height); o.getContext("2d").drawImage(c, 0, 0); return o; }

  async function loadPhoto(file) {
    if (!file || !/^image\//.test(file.type || "image/")) return;
    let img;
    try { img = await readImage(file); } catch (e) { setStatus(t("readFail")); return; }
    if (retouch) exitRetouch();
    A.photo = toCanvas(img, MAX_PHOTO); A.fg = null; placeholder = false; autoMask = rawMask = refined = mask = null; undoStack = [];
    $("drop").hidden = true;
    if (hasTransparency(A.photo)) {
      autoMask = cloneCanvas(A.photo); mask = cloneCanvas(autoMask);
      if (S.cutMode !== "auto") { S.cutMode = "auto"; }
      setStatus(t("cutAlpha"));
    } else if (S.cutMode === "auto") {
      // Show the whole photo under the spinner while the model works.
      A.bbox = { x: 0, y: 0, w: A.photo.width, h: A.photo.height, bottom: true, whole: true };
      Object.assign(S, fitted(S, A.bbox)); A.cut = A.photo; draw();
      await segment();
    }
    newSubject();
  }
  function newSubject() {
    A.bbox = bboxFor();
    Object.assign(S, fitted(S, A.bbox));
    const canTouch = !placeholder && S.cutMode === "auto";
    for (const id of ["retouch", "retouch2"]) $(id).disabled = !canTouch;
    $("maskReset").disabled = !canTouch || !autoMask;
    rebuildCut(false); syncInputs();
  }

  async function segment() {
    busy(true, t("loadingLib"));
    let phase = "lib", t0 = 0;
    const tick = setInterval(() => { if (phase === "cut") busy(true, t("cutting", Math.round((performance.now() - t0) / 1000))); }, 500);
    try {
      const blob = await new Promise((r) => A.photo.toBlob(r, "image/jpeg", 0.95));
      worker = worker || new Worker("js/cutout-worker.js?v=8", { type: "module" });
      const out = await new Promise((resolve, reject) => {
        worker.onerror = (e) => { worker.terminate(); worker = null; reject(e.message || "worker"); };
        worker.onmessage = ({ data }) => {
          if (data.progress) {
            const [key, cur, total] = data.progress;
            if (/fetch/.test(key) && total && cur < total) { phase = "fetch"; busy(true, t("downloading", Math.round((cur / total) * 100))); }
            else if (phase !== "cut") { phase = "cut"; t0 = performance.now(); busy(true, t("cutting", 0)); }
          } else if (data.out) resolve(data.out);
          else reject(new Error(data.error));
        };
        worker.postMessage({ blob, model: S.model });
      });
      const fg = await readImage(out), m = makeCanvas(A.photo.width, A.photo.height);
      m.getContext("2d").drawImage(fg, 0, 0, m.width, m.height);
      const bb = maskBBox(m);
      if (bb.w === m.width && bb.h === m.height && !bb.x && !bb.y && bb.bottom && !hasTransparency(m)) { autoMask = rawMask = refined = mask = null; setStatus(t("noSubject")); }
      else {
        phase = "clean"; busy(true, t("cleaning"));
        await new Promise((r) => setTimeout(r, 30));
        rawMask = m; refined = refineCutout(A.photo, cloneCanvas(m)); useCleanMask(false);
        setStatus(t("cutDone"));
      }
    } catch (e) {
      console.error(e); autoMask = rawMask = refined = mask = null; setStatus(t("cutFail"));
    } finally { clearInterval(tick); busy(false); }
  }

  // Switch between the model's raw mask and the cleaned one (edges keyed against the background, colours unmixed).
  function useCleanMask(rebuild) {
    if (!rawMask) return;
    if (mask && rebuild) pushUndo();
    autoMask = S.cleanEdges ? refined.mask : rawMask;
    A.fg = S.cleanEdges ? refined.fg : null;
    mask = cloneCanvas(autoMask);
    if (rebuild) rebuildCut(false);
  }

  function placeholderPhoto() {
    const c = makeCanvas(800, 1000), x = c.getContext("2d"), g = x.createLinearGradient(0, 200, 0, 1000);
    g.addColorStop(0, "#efe6df"); g.addColorStop(1, "#b9a89b"); x.fillStyle = g;
    x.beginPath(); x.ellipse(400, 360, 165, 200, 0, 0, TAU); x.fill();
    x.fillRect(335, 500, 130, 160);
    x.beginPath(); x.moveTo(40, 1000); x.bezierCurveTo(50, 760, 200, 640, 400, 640); x.bezierCurveTo(600, 640, 750, 760, 760, 1000); x.closePath(); x.fill();
    return c;
  }

  // ---------- pointer: drag / pinch / brush ----------
  const pointers = new Map();
  let pinch = null, last = null;
  const toCanvasPt = (e) => { const r = cv.getBoundingClientRect(); return { x: ((e.clientX - r.left) / r.width) * PN, y: ((e.clientY - r.top) / r.height) * PN }; };
  function ensureMask() { if (!mask) { mask = makeCanvas(A.photo.width, A.photo.height); const x = mask.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, mask.width, mask.height); } }
  function stamp(p) {
    const q = toPhoto(PN, S, A, p.x, p.y), r = ((+$("brushSize").value / 2) * (PN / cv.clientWidth)) / q.k, hard = +$("brushHard").value / 100;
    const m = mask.getContext("2d"), g = m.createRadialGradient(q.x, q.y, r * hard * 0.98, q.x, q.y, r);
    g.addColorStop(0, "#fff"); g.addColorStop(1, "rgba(255,255,255,0)");
    m.globalCompositeOperation = document.querySelector('input[name="brush"]:checked').value === "erase" ? "destination-out" : "source-over";
    m.fillStyle = g; m.beginPath(); m.arc(q.x, q.y, r, 0, TAU); m.fill(); m.globalCompositeOperation = "source-over";
  }
  function strokeTo(p) {
    const step = Math.max(1, (+$("brushSize").value / 2) * (PN / cv.clientWidth) * 0.25);
    const dx = p.x - last.x, dy = p.y - last.y, n = Math.max(1, Math.ceil(Math.hypot(dx, dy) / step));
    for (let i = 1; i <= n; i++) stamp({ x: last.x + (dx * i) / n, y: last.y + (dy * i) / n });
    last = p; rebuildCut(true);
  }
  cv.addEventListener("pointerdown", (e) => {
    if (!A.cut) return;
    cv.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, toCanvasPt(e));
    if (pointers.size === 2) { const [a, b] = [...pointers.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), scale: S.scale }; last = null; return; }
    if (retouch) { pushUndo(); last = toCanvasPt(e); stamp(last); rebuildCut(true); }
    else last = toCanvasPt(e);
  });
  cv.addEventListener("pointermove", (e) => {
    const p = toCanvasPt(e);
    if (retouch) { cursor = p; if (!pointers.size) draw(); }
    if (!pointers.has(e.pointerId)) return;
    pointers.set(e.pointerId, p);
    if (pinch && pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      S.scale = clamp(pinch.scale * (Math.hypot(a.x - b.x, a.y - b.y) / pinch.d), 20, 250); syncOne("scale"); draw(); return;
    }
    if (!last) return;
    if (retouch) strokeTo(p);
    else { S.x += (p.x - last.x) / PN; S.y += (p.y - last.y) / PN; last = p; draw(); }
  });
  const up = (e) => {
    if (!pointers.delete(e.pointerId)) return;
    if (pointers.size < 2) pinch = null;
    if (!pointers.size) { if (retouch && last) rebuildCut(false); last = null; saveState(); scheduleThumbs(); }
  };
  cv.addEventListener("pointerup", up); cv.addEventListener("pointercancel", up);
  cv.addEventListener("pointerleave", () => { if (retouch) { cursor = null; draw(); } });
  cv.addEventListener("wheel", (e) => {
    if (!A.cut) return;
    e.preventDefault();
    S.scale = clamp(S.scale * Math.exp(-e.deltaY * 0.0015), 20, 250); syncOne("scale"); draw(); scheduleThumbs();
  }, { passive: false });

  function pushUndo() { undoStack.push(mask.getContext("2d").getImageData(0, 0, mask.width, mask.height)); if (undoStack.length > 25) undoStack.shift(); }
  function undo() { const d = undoStack.pop(); if (d) { mask.getContext("2d").putImageData(d, 0, 0); rebuildCut(false); } }
  function enterRetouch() {
    if (placeholder || S.cutMode !== "auto") return;
    ensureMask(); retouch = true;
    $("barMain").hidden = true; $("barRetouch").hidden = false; $("wrap").classList.add("is-retouch");
    $("stageHint").textContent = t("hintBrush"); setStatus(t("retouchOn"));
    rebuildCut(true);
  }
  function exitRetouch() {
    retouch = false; cursor = null;
    $("barMain").hidden = false; $("barRetouch").hidden = true; $("wrap").classList.remove("is-retouch");
    $("stageHint").textContent = t("hintMove"); setStatus("");
    rebuildCut(false);
  }

  // ---------- inputs ----------
  const FMT = {
    frame: (v) => v + "%", scale: (v) => Math.round(v) + "%", rot: (v) => v + "°", angle: (v) => v + "°",
    bright: (v) => v + "%", contrast: (v) => v + "%", sat: (v) => v + "%", patScale: (v) => v + "%",
    choke: (v) => (v > 0 ? "+" : "") + v,
  };
  // Range sliders paint their filled part from --p (see styles.css).
  function fillRange(el) { el.style.setProperty("--p", `${((el.value - el.min) / (el.max - el.min)) * 100}%`); }
  document.querySelectorAll('input[type="range"]').forEach((el) => { fillRange(el); el.addEventListener("input", () => fillRange(el)); });
  function syncOne(k) {
    document.querySelectorAll(`[data-k="${k}"]`).forEach((el) => {
      const v = S[k];
      if (el.type === "radio") el.checked = String(v) === el.value;
      else if (el.type === "checkbox") el.checked = !!v;
      else { el.value = v; if (el.type === "range") fillRange(el); }
      const out = $(el.id + "Out"); if (out) out.textContent = (FMT[k] || String)(v);
    });
  }
  function syncInputs() {
    Object.keys(DEFAULTS).forEach(syncOne);
    document.querySelectorAll(".choice input[type=radio]").forEach((i) => { i.checked = S[i.name] === i.value; });
    const pat = S.bgType === "pattern", flat = S.bgType === "solid" || S.bgType === "tiles";
    $("c1Label").textContent = pat || flat ? t("base") : t("color1");
    $("c2Label").textContent = pat ? t("patColor") : t("color2");
    $("save").textContent = t("save", S.fmt.toUpperCase());
    buildInks();
    applyVisibility();
  }
  function applyVisibility() {
    document.querySelectorAll("[data-tab], [data-show]").forEach((el) => {
      if (el.matches("[role=tab]")) return;
      let hide = el.dataset.tab ? el.dataset.tab !== tab : false;
      if (!hide && el.dataset.show) {
        const [, k, op, val] = el.dataset.show.match(/^(\w+)(=|>)(.*)$/);
        hide = op === ">" ? !(+S[k] > +val) : !val.split(" ").includes(String(S[k]));
      }
      el.hidden = hide;
    });
  }
  async function set(k, v) {
    S[k] = v; syncOne(k);
    if (k === "cutMode" && A.photo && !placeholder) {
      if (retouch) exitRetouch();
      if (v === "auto" && !autoMask) await segment();
      newSubject();
    } else if (k === "model" && !placeholder && S.cutMode === "auto" && A.photo && $("busy").hidden) {
      await segment(); newSubject();
    } else if (k === "cleanEdges") useCleanMask(true);
    else if (CUT_KEYS.has(k)) queueCut(k === "feather" || k === "choke");
    if (k === "popout") fit();
    if (k === "bgType" || k === "fmt") syncInputs(); else applyVisibility();
    draw(); saveState(); scheduleThumbs();
  }
  $("panel").addEventListener("input", (e) => {
    const el = e.target, k = el.dataset.k;
    if (!k || el.type === "radio" && !el.checked) return;
    set(k, el.type === "checkbox" ? el.checked : el.type === "range" ? +el.value : el.value);
  });

  // ---------- grids: backgrounds, patterns, shapes, presets, palettes ----------
  const thumbJobs = { bg: [], photo: [], frame: [] };
  function buildChoices(container, list, key, group, drawThumb) {
    list.forEach(([id, name]) => {
      const lab = document.createElement("label"); lab.className = "choice";
      lab.innerHTML = `<input type="radio" name="${key}" value="${id}"><canvas width="144" height="144"></canvas><span></span>`;
      lab.querySelector("span").textContent = tn(id, name);
      const input = lab.querySelector("input");
      input.addEventListener("change", () => input.checked && set(key, id));
      container.append(lab);
      thumbJobs[group].push(() => drawThumb(lab.querySelector("canvas"), id));
    });
  }
  const thumbBg = (P) => (c) => { const x = c.getContext("2d"); x.clearRect(0, 0, c.width, c.height); drawBackground(x, c.width, P, A); drawGrain(x, c.width, P.grain); };
  buildChoices($("bgTypes"), BG_TYPES, "bgType", "bg", (c, id) => thumbBg({ ...S, bgType: id })(c));
  buildChoices($("patterns"), PATTERNS, "pattern", "bg", (c, id) => thumbBg({ ...S, bgType: "pattern", pattern: id, patScale: Math.max(S.patScale, 7), patAlpha: Math.max(S.patAlpha, 45) })(c));
  buildChoices($("artGrid"), ART, "art", "bg", (c, id) => {
    artBitmap({ ...S }, c.width, id, artThumbs).then((b) => { const x = c.getContext("2d"); x.clearRect(0, 0, c.width, c.height); x.drawImage(b, 0, 0); }, () => {});
  });
  buildChoices($("tileGrid"), TILES, "tile", "bg", (c, id) => thumbBg({ ...S, bgType: "tiles", tile: id, tiles: Math.min(S.tiles, 4), grain: 0 })(c));
  buildChoices($("shapes"), SHAPE_LIST, "shape", "frame", (c, id) => {
    const x = c.getContext("2d"), n = c.width; x.clearRect(0, 0, n, n);
    const g = x.createLinearGradient(0, 0, n, n); g.addColorStop(0, S.c1); g.addColorStop(1, S.c2);
    x.fillStyle = g; shapePath(x, id, n / 2, n / 2, n * 0.8, S.seed); x.fill();
  });
  function presetState(p) {
    const P = { ...S };
    for (const k of STYLE_KEYS) P[k] = DEFAULTS[k];
    Object.assign(P, p[2]);
    if (P.frame !== S.frame || P.popout !== S.popout) Object.assign(P, fitted(P, A.bbox));
    return P;
  }
  function smallAssets() {
    if (small) return small;
    const s = Math.min(1, 320 / Math.max(A.photo.width, A.photo.height));
    const sc = (src) => { const c = makeCanvas(Math.max(1, Math.round(src.width * s)), Math.max(1, Math.round(src.height * s))); c.getContext("2d").drawImage(src, 0, 0, c.width, c.height); return c; };
    const b = A.bbox;
    small = { photo: sc(S.cutMode === "auto" && A.fg ? A.fg : A.photo), mask: S.cutMode === "auto" && mask && !placeholder ? sc(mask) : null, bbox: { ...b, x: b.x * s, y: b.y * s, w: b.w * s, h: b.h * s }, bgImage: A.bgImage };
    return small;
  }
  PRESETS.forEach((p) => {
    const lab = document.createElement("div"); lab.className = "choice";
    lab.innerHTML = `<button type="button"><canvas width="184" height="184"></canvas></button><span></span>`;
    lab.querySelector("span").textContent = tn(p[0], p[1]);
    lab.querySelector("button").setAttribute("aria-label", tn(p[0], p[1]));
    lab.querySelector("button").addEventListener("click", () => applyPreset(p));
    $("presets").append(lab);
    thumbJobs.photo.push(() => {
      if (!A.bbox) return;
      const c = lab.querySelector("canvas"), P = presetState(p), sa = smallAssets();
      const As = { photo: sa.photo, bbox: sa.bbox, bgImage: sa.bgImage, cut: buildCut(sa.photo, sa.mask, P, true) };
      if (P.bgType !== "art") { compose(c.getContext("2d"), c.width, P, As); return; }
      artBitmap(P, c.width, P.art, artThumbs).then((b) => compose(c.getContext("2d"), c.width, P, { ...As, artBmp: b }), () => {});
    });
  });
  function applyPreset(p) {
    const P = presetState(p);
    for (const k of STYLE_KEYS.concat(["scale", "x", "y", "rot"])) S[k] = P[k];
    rebuildCut(false); syncInputs(); draw(); saveState();
    setStatus(t("presetApplied", tn(p[0], p[1])));
  }
  const palTurn = {};
  PALETTES.forEach(([id, name, cols]) => {
    const b = document.createElement("button"); b.type = "button"; b.className = "pal";
    b.innerHTML = `<span class="strip">${cols.map((c) => `<i style="background:${c}"></i>`).join("")}</span><span></span>`;
    b.lastChild.textContent = tn(id, name);
    b.addEventListener("click", () => {
      const n = (palTurn[id] = (palTurn[id] ?? -1) + 1), L = cols.length;
      const i1 = (1 + n * 2) % L, i2 = (L - 2 + n * 3) % L, i3 = (Math.floor(L / 2) + n) % L;
      Object.assign(S, { c1: cols[i1], c2: cols[i2 === i1 ? (i2 + 1) % L : i2], c3: cols[i3] });
      // Tile colours: the rest of the palette, starting at a different colour on each tap.
      const rest = cols.filter((c, k) => k !== i1);
      S.inks = rest.map((c, k) => rest[(k + n) % rest.length]).slice(0, 8);
      ["c1", "c2", "c3"].forEach(syncOne); buildInks(); draw(); saveState(); scheduleThumbs();
    });
    $("palettes").append(b);
  });
  // Tile colours editor: one colour input per ink, 1–8 inks.
  function buildInks() {
    const box = $("inks"); box.textContent = "";
    S.inks.forEach((c, i) => {
      const inp = document.createElement("input"); inp.type = "color"; inp.value = c; inp.setAttribute("aria-label", t("ink", i + 1));
      inp.addEventListener("input", () => { S.inks = S.inks.map((v, j) => (j === i ? inp.value : v)); draw(); saveState(); scheduleThumbs(); });
      box.append(inp);
    });
    $("inkAdd").disabled = S.inks.length >= 8; $("inkRemove").disabled = S.inks.length <= 1;
  }
  const inksChanged = () => { buildInks(); draw(); saveState(); scheduleThumbs(); };
  $("inkAdd").addEventListener("click", () => {
    const h = Math.floor(Math.random() * 360), s = 0.55 + Math.random() * 0.3, l = 0.45 + Math.random() * 0.2;
    const f = (n) => { const k = (n + h / 30) % 12, a = s * Math.min(l, 1 - l); return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, "0"); };
    S.inks = [...S.inks, `#${f(0)}${f(8)}${f(4)}`]; inksChanged();
  });
  $("inkRemove").addEventListener("click", () => { S.inks = S.inks.slice(0, -1); inksChanged(); });
  let thumbT = 0;
  function scheduleThumbs() {
    clearTimeout(thumbT);
    thumbT = setTimeout(() => (thumbJobs[tab] || []).forEach((f) => f()), 220);
  }

  // ---------- tabs ----------
  function setTab(name) {
    tab = name;
    document.querySelectorAll("[role=tab]").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.tab === name)));
    try { localStorage.setItem("silueta-tab", name); } catch (e) {}
    applyVisibility(); scheduleThumbs(); draw();
  }
  document.querySelectorAll("[role=tab]").forEach((b) => b.addEventListener("click", () => setTab(b.dataset.tab)));

  // ---------- buttons ----------
  const onFile = (e) => { loadPhoto(e.target.files[0]); e.target.value = ""; };
  $("file").addEventListener("change", onFile); $("file2").addEventListener("change", onFile);
  const wrap = $("wrap");
  wrap.addEventListener("dragover", (e) => { e.preventDefault(); wrap.classList.add("is-over"); });
  wrap.addEventListener("dragleave", () => wrap.classList.remove("is-over"));
  wrap.addEventListener("drop", (e) => { e.preventDefault(); wrap.classList.remove("is-over"); loadPhoto(e.dataTransfer.files[0]); });
  document.addEventListener("paste", (e) => { const f = [...(e.clipboardData?.files || [])].find((f) => f.type.startsWith("image/")); if (f) loadPhoto(f); });
  $("retouch").addEventListener("click", enterRetouch); $("retouch2").addEventListener("click", enterRetouch);
  $("retouchDone").addEventListener("click", exitRetouch);
  $("undo").addEventListener("click", undo);
  $("brushSize").addEventListener("input", (e) => { $("brushSizeOut").textContent = e.target.value; });
  $("brushHard").addEventListener("input", (e) => { $("brushHardOut").textContent = e.target.value; });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !$("sheet").hidden) closeSheet();
    else if (retouch && e.key === "Escape") exitRetouch();
    else if (retouch && (e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") { e.preventDefault(); undo(); }
  });
  $("maskReset").addEventListener("click", () => { if (!autoMask) return; ensureMask(); pushUndo(); mask = cloneCanvas(autoMask); rebuildCut(false); setStatus(t("maskReset")); });
  $("guide").addEventListener("change", (e) => { $("guideEl").hidden = !e.target.checked; });
  $("fit").addEventListener("click", fit); $("fit2").addEventListener("click", fit);
  $("center").addEventListener("click", () => { S.x = 0.5; S.y = frameBox(1, S).cy; draw(); });
  const reseed = () => { S.seed = 1 + Math.floor(Math.random() * 99999); draw(); saveState(); scheduleThumbs(); };
  $("reseed").addEventListener("click", reseed); $("reseed2").addEventListener("click", reseed);
  $("colorReset").addEventListener("click", () => { for (const k of ["tone", "bright", "contrast", "sat"]) S[k] = DEFAULTS[k]; rebuildCut(false); syncInputs(); saveState(); });
  $("bgFile").addEventListener("change", async (e) => {
    const f = e.target.files[0]; e.target.value = ""; if (!f) return;
    try { A.bgImage = toCanvas(await readImage(f), 1600); small = null; $("bgFileHint").textContent = t("bgFile"); set("bgType", "image"); }
    catch (err) { setStatus(t("readFail")); }
  });
  $("random").addEventListener("click", () => {
    const P0 = pick(PALETTES), cols = P0[2].slice(), sh = cols.sort(() => Math.random() - 0.5), dark = [...cols].sort((a, b) => lum(a) - lum(b));
    const R = Math.random;
    const popout = R() < 0.25;
    Object.assign(S, {
      inks: sh.slice(1, 7), tile: pick(TILES)[0], tiles: 3 + Math.floor(R() * 6), art: pick(ART)[0], artScale: 16 + Math.round(R() * 20),
      bgType: pick(["solid", "linear", "radial", "mesh", "pattern", "pattern", "tiles", "tiles", "art", "art", "art"].concat(placeholder ? [] : ["photo"])),
      c1: sh[0], c2: sh[1], c3: sh[2] || sh[0], use3: R() < 0.5, angle: Math.floor(R() * 360),
      pattern: pick(PATTERNS)[0], patScale: 5 + Math.round(R() * 11), patWeight: 25 + Math.round(R() * 50), patAlpha: 25 + Math.round(R() * 55),
      shape: pick(["circle", "circle", "squircle", "rounded", "arch", "hexagon", "scallop", "blob"]),
      popout, frame: popout ? 80 + Math.round(R() * 8) : pick([100, 100, 94]),
      ringW: R() < 0.3 ? 20 + Math.round(R() * 40) : 0, ringStyle: pick(["solid", "grad", "rainbow"]), ring1: pick(["#ffffff", sh[1]]), ring2: sh[2] || sh[0],
      gapW: R() < 0.5 ? 0 : 10 + Math.round(R() * 20), gapColor: "#ffffff",
      outlineW: pick([0, 0, 8, 14, 22]), outlineColor: pick(["#ffffff", "#ffffff", sh[1]]), outline2W: R() < 0.2 ? 8 : 0, outline2Color: dark[0],
      shadow: pick([0, 20, 35, 50]), shadowY: 12, glow: R() < 0.15 ? 50 : 0, glowColor: sh[1],
      tone: R() < 0.12 ? "gray" : R() < 0.14 ? "duo" : "color", duo1: dark[0], duo2: dark[dark.length - 1], bright: 100, contrast: 100, sat: 100,
      grain: R() < 0.3 ? 20 + Math.round(R() * 20) : 0, seed: 1 + Math.floor(R() * 99999),
    });
    Object.assign(S, fitted(S, A.bbox));
    rebuildCut(false); syncInputs(); draw(); saveState();
  });
  function lum(h) { const [r, g, b] = hexRgb(h); return 0.2126 * r + 0.7152 * g + 0.0722 * b; }

  // ---------- export ----------
  $("save").addEventListener("click", async () => {
    const n = +S.exportSize, btn = $("save");
    btn.disabled = true; setStatus(t("generating", n));
    await new Promise((r) => setTimeout(r, 30));
    try {
      const c = makeCanvas(n, n);
      const As = S.bgType === "art" ? { ...A, artBmp: await artBitmap(S, n) } : A;
      compose(c.getContext("2d"), n, S, As, { opaque: S.fmt === "jpg" });
      const type = S.fmt === "jpg" ? "image/jpeg" : "image/png";
      const blob = await new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("toBlob"))), type, 0.93));
      await deliver(blob, `silueta-${n}.${S.fmt}`, type);
    } catch (e) { console.error(e); setStatus(t("failed")); }
    finally { btn.disabled = false; }
  });
  async function deliver(blob, name, type) {
    if (isTouch && navigator.canShare) {
      const file = new File([blob], name, { type });
      if (navigator.canShare({ files: [file] })) {
        try { await navigator.share({ files: [file] }); setStatus(t("shared")); return; }
        catch (e) { if (e.name === "AbortError") { setStatus(t("cancelled")); return; } }
      }
    }
    if (!isTouch) {
      const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name;
      document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      setStatus(t("downloaded", name)); return;
    }
    openSheet(blob);
  }
  let sheetUrl = null;
  function openSheet(blob) {
    if (sheetUrl) URL.revokeObjectURL(sheetUrl);
    sheetUrl = URL.createObjectURL(blob); $("sheetImg").src = sheetUrl; $("sheet").hidden = false;
    setStatus(t("sheetReady")); $("sheetClose").focus();
  }
  function closeSheet() { $("sheet").hidden = true; }
  $("sheetClose").addEventListener("click", closeSheet);
  $("sheet").addEventListener("click", (e) => { if (e.target.id === "sheet") closeSheet(); });

  // ---------- start ----------
  translatePage();
  A.photo = placeholderPhoto();
  newSubject();
  let saved = "photo"; try { saved = localStorage.getItem("silueta-tab") || "photo"; } catch (e) {}
  setTab(document.querySelector(`[role=tab][data-tab="${saved}"]`) ? saved : "photo");
  setStatus(t("placeholder"));
})();
