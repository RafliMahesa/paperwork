// The photo editor. Every change is kept as a setting, so nothing is lost until the picture is saved.
import { h, icon, btn, ibtn, say, stem, busy, dialog, dropZone, select, choice, swatches, picker } from "./kit.js";
import { frame, result, land, discard } from "./tools-ui.js";
import { boxes, s } from "./board.js";
import { SHAPES, sheetOf, wrapWords } from "./image-ui.js";
import { pix, openPic, picture, show, read, letters, fontCss, FACES } from "./image-kit.js";
import * as P from "./pixels.js";

const U = 1000;            // things on the picture are placed on a sheet 1000 units wide
const TOOLS = [["pick", "Select", "pick"], ["crop", "Crop", "crop"], ["adjust", "Adjust", "sliders"], ["looks", "Filters", "filter"], ["text", "Text", "text"], ["draw", "Draw", "pen"], ["shape", "Shapes", "shape"], ["sticker", "Stickers", "sticker"], ["image", "Picture", "image"], ["frame", "Frame", "frame"]];
const SLIDE = [["brightness", "Brightness"], ["contrast", "Contrast"], ["saturation", "Colour"], ["warmth", "Warmth"], ["shadows", "Shadows"], ["highlights", "Highlights"], ["sharpen", "Sharpen", 0], ["blur", "Blur", 0], ["vignette", "Dark edges", 0], ["grain", "Grain", 0], ["fade", "Fade", 0]];
const LOOK = [["none", "Original"], ["vivid", "Vivid"], ["warm", "Warm"], ["cool", "Cool"], ["film", "Film"], ["soft", "Soft"], ["dusk", "Dusk"], ["bleach", "Bleach"], ["sepia", "Sepia"], ["mono", "Mono"], ["noir", "Noir"]];
const FRAMES = [["none", "None"], ["thin", "Thin"], ["wide", "Wide"], ["instant", "Instant photo"], ["round", "Rounded"]];
const COLS = ["#ffffff", "#17171a", "#e5321f", "#ff8a1f", "#ffe14a", "#0c8a50", "#1f4fff", "#ffc2dc"];
const EMOJI = [..."😀😂😍🥳😎🤔😭😡👍👏🙏💪❤️🔥✨🎉⭐✅❌❓💯☀️🌈🌸🍕☕🎂🎈🏆🚀📌💡".match(/\p{Extended_Pictographic}\uFE0F?/gu)];
const star = (n, r) => [...Array(n * 2)].map((_, i) => { const a = Math.PI * i / n - Math.PI / 2, q = i % 2 ? r : 1; return [Math.cos(a) * q, Math.sin(a) * q]; });
const SHAPE = { star: star(5, 0.45), burst: star(14, 0.78), heart: null, bubble: null };

/* ---------- drawing: the same code paints the preview and the saved picture ---------- */

export function outline(x, kind, w, hh) {
  const a = w / 2, b = hh / 2; x.beginPath();
  if (kind === "rect") x.rect(-a, -b, w, hh); else if (kind === "ellipse") x.ellipse(0, 0, a, b, 0, 0, Math.PI * 2);
  else if (kind === "heart") { x.moveTo(0, b); x.bezierCurveTo(-a * 0.5, b * 0.5, -a, b * 0.05, -a, -b * 0.42); x.bezierCurveTo(-a, -b * 1.1, -a * 0.2, -b * 1.15, 0, -b * 0.5); x.bezierCurveTo(a * 0.2, -b * 1.15, a, -b * 1.1, a, -b * 0.42); x.bezierCurveTo(a, b * 0.05, a * 0.5, b * 0.5, 0, b); x.closePath(); }
  else if (kind === "bubble") { const r = Math.min(a, b) * 0.35, t = b * 0.6; x.moveTo(-a + r, -b); x.arcTo(a, -b, a, t, r); x.arcTo(a, t, -a, t, r); x.lineTo(-a * 0.15, t); x.lineTo(-a * 0.62, b); x.lineTo(-a * 0.5, t); x.arcTo(-a, t, -a, -b, r); x.arcTo(-a, -b, a, -b, r); x.closePath(); }
  else SHAPE[kind].forEach(([u, v], i) => x[i ? "lineTo" : "moveTo"](u * a, v * b)), x.closePath();
}
function textLines(x, o) { x.font = fontCss(o, o.size); return o.wrap ? wrapWords(x, o.text, o.wrap) : o.text.split("\n"); }
export function measure(o) { const x = measure.x ??= h("canvas").getContext("2d"), l = textLines(x, o); o.w = Math.max(20, ...l.map((t) => x.measureText(t).width)) + (o.plate ? o.size * 0.7 : 0); o.h = l.length * o.size * 1.18 + (o.plate ? o.size * 0.35 : 0); return o; }
export function draw(x, k, list, images) {
  for (const o of list) {
    x.save(); x.scale(k, k); x.translate(o.x, o.y); x.rotate((o.angle || 0) * Math.PI / 180); x.globalAlpha = o.alpha ?? 1; x.lineCap = x.lineJoin = "round";
    if (o.t === "text") {
      const l = textLines(x, o), lh = o.size * 1.18, top = -l.length * lh / 2; if (o.plate) { x.fillStyle = o.plate; x.fillRect(-o.w / 2, -o.h / 2, o.w, o.h); } x.font = fontCss(o, o.size); x.textAlign = "center"; x.textBaseline = "alphabetic";
      l.forEach((t, i) => { const y = top + lh * i + o.size * 0.93; if (o.edge) { x.strokeStyle = o.edge; x.lineWidth = o.size * 0.15; x.strokeText(t, 0, y); } x.fillStyle = o.color; x.fillText(t, 0, y); });
    } else if (o.t === "emoji") { x.font = `${o.h * 0.86}px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(o.text, 0, o.h * 0.04); }
    else if (o.t === "image") x.drawImage(images[o.key], -o.w / 2, -o.h / 2, o.w, o.h);
    else if (o.t === "pen") { const sx = o.w / o.w0, sy = o.h / o.h0; x.strokeStyle = o.color; x.lineWidth = o.width; x.beginPath(); for (const p of o.pts) { p.forEach(([a, b], i) => { if (!i) x.moveTo(a * sx, b * sy); else { const q = p[i - 1]; x.quadraticCurveTo(q[0] * sx, q[1] * sy, (q[0] + a) / 2 * sx, (q[1] + b) / 2 * sy); } }); const e = p[p.length - 1]; x.lineTo(e[0] * sx + 0.01, e[1] * sy); } x.stroke(); }
    else if (o.t === "line") { const a = o.w / 2; x.strokeStyle = o.color; x.lineWidth = o.width; x.beginPath(); x.moveTo(-a, 0); x.lineTo(a, 0); if (o.arrow) { const q = Math.min(a, o.width * 3.4 + 8); x.moveTo(a - q, -q * 0.75); x.lineTo(a, 0); x.lineTo(a - q, q * 0.75); } x.stroke(); }
    else { outline(x, o.kind, o.w, o.h); if (o.fill) { x.fillStyle = o.fill; x.fill(); } if (o.width) { x.strokeStyle = o.color; x.lineWidth = o.width; x.stroke(); } }
    x.restore();
  }
}
const fresh = () => ({ deg: 0, mirror: "", tilt: 0, crop: null, look: "none", amount: 100, adj: {}, frame: "none", tint: "#ffffff", list: [] });
const base = (st) => [...(st.deg || st.mirror ? [{ op: "turn", deg: st.deg, mirror: st.mirror || undefined }] : []), ...(st.tilt ? [{ op: "straighten", deg: st.tilt }] : []), ...(st.crop ? [{ op: "cropTo", ...st.crop }] : [])];
const colour = (st) => P.mix(st.look, st.amount, st.adj);
const edge = (st) => ({ thin: { size: 0.025 }, wide: { size: 0.08 }, instant: { size: 0.055, bottom: 0.2 } })[st.frame];

export function photo(app, key) {
  const f = frame(app, key, { kind: "image", onfiles: take }), work = h("div.kerja", { hidden: true }), end = h("div.end", { hidden: true }), el = f.el; el.append(work, end);
  const screen = (w) => { const was = el.dataset.at; f.start.hidden = w !== "start"; work.hidden = w !== "work"; end.hidden = w !== "end"; el.dataset.at = w === "work" ? "bench" : w; app.at(key, el.dataset.at); window.scrollTo?.(0, 0); if (was && was !== el.dataset.at) land(el); };
  let it = null, st = fresh(), past = [], next = [], tool = "pick", on = null, zoom = 1, fit = true, cut = null, lit = null, dirty = false, pen = { color: "#e5321f", width: 8, kind: "rect", fill: true }, words = { font: "sans", bold: true, italic: false, color: "#ffffff", edge: "", plate: "" }, images = {}, n = 0;
  const title = h("b"), undo = ibtn("Undo", "undo", () => step(past, next)), redo = ibtn("Redo", "redo", () => step(next, past)), bar = h("div.alat-bar", { role: "toolbar", "aria-label": "Tools" }, TOOLS.map(([k, t, i]) => h("button", { type: "button", "data-k": k, "aria-pressed": "false", onclick: () => use(k) }, icon(i), h("span", null, t))));
  const props = h("div.ed-sifat"), under = h("canvas", { role: "img", "aria-label": "The picture" }), top = h("canvas", { "aria-hidden": "true" }), hands = h("div.hands"), sheet = h("div.halaman.clear", null, under, top, hands), room = h("div.panggung", { tabindex: 0, role: "region", "aria-label": "Picture view" }, sheet), pct = h("b");
  const pick = picker({ kind: "image", id: "photo-add", onfiles: async ([x]) => { const p = await busy("Opening the picture", () => openPic(x)); if (!p) return; const k = "p" + ++n; images[k] = { c: picture(p.pre), bytes: p.bytes }; const w = Math.min(420, H() * 0.6 * p.w / p.h); add({ t: "image", key: k, w, h: w * p.h / p.w }); } });
  work.append(h("div.ed-atas", null, h("a.ib", { href: "#home", "aria-label": "All tools", title: "All tools" }, icon("back")), h("h1.sr", null, f.T.name), title, ibtn("Open another file", "open", () => f.picker.inp.click()), h("span.gap"), undo, redo, h("button.go", { type: "button", onclick: finish }, "Save")), bar, props, room, h("div.ed-bawah", null, h("span.gap"), ibtn("Zoom out", "minus", () => scale(zoom / 1.25)), pct, ibtn("Zoom in", "plus", () => scale(zoom * 1.25)), btn("Fit", null, () => { fit = true; lay(); }, ".plain")), pick.inp);
  f.reset = () => { it = null; st = fresh(); past = []; next = []; on = null; images = {}; dirty = false; };
  // a picture dropped or pasted while one is open goes on top of it
  const drop2 = (l) => (work.hidden ? f.picker : pick).take(l); dropZone(work, drop2);

  async function take([file]) {
    if (changed() && !await discard(it.name)) return;
    const p = await busy(`Opening ${file.name}`, async (t) => { await letters(); return openPic(file, t); }, { stop: true }); if (!p) return; f.reset(); it = p; title.textContent = title.title = p.name; screen("work"); fit = true; rebuild(); use("pick");
  }

  /* ---- history: whole settings, small enough to copy ---- */
  const snap = () => JSON.stringify(st), changed = () => dirty && past.length > 0;      // not after everything was undone, or once it's downloaded
  function save(before) { if (before === snap()) return; dirty = true; past.push(before); if (past.length > 80) past.shift(); next = []; marks(); }
  function step(from, to) { const x = from.pop(); if (!x) return; dirty = true; to.push(snap()); st = JSON.parse(x); on = null; rebuild(); marks(); options(); }
  const marks = () => { undo.disabled = !past.length; redo.disabled = !next.length; };
  const change = (fn, all) => { const b = snap(); fn(); save(b); all ? rebuild() : paintTop(); };

  /* ---- painting ---- */
  const H = () => U * cut.h / cut.w;
  function rebuild() { let im = it.pre; if (st.deg || st.mirror) im = P.turn(im, st.deg, st.mirror); if (st.tilt) im = P.straighten(im, st.tilt); if (st.crop) im = P.crop(im, st.crop.x * im.w, st.crop.y * im.h, st.crop.w * im.w, st.crop.h * im.h); cut = im; light(); lay(); }
  function light() { lit = P.adjust(cut, colour(st)); if (st.frame === "round") lit = P.corners(lit, 0.08); show(under, lit); }
  let wait; const relight = () => { clearTimeout(wait); wait = setTimeout(light, 24); };
  const rim = () => { const e = edge(st), m = Math.min(cut.w, cut.h) / cut.w * U; return e ? { s: e.size * m, b: (e.bottom ?? e.size) * m } : { s: 0, b: 0 }; };
  function lay() {
    const r = rim(), W = U + r.s * 2, T = H() + r.s + r.b; if (fit) zoom = Math.max(0.05, Math.min(1.6, (room.clientWidth - 28) / W, Math.max(180, room.clientHeight - 40) / T)); pct.textContent = Math.round(zoom * 100) + "%";
    sheet.style.width = W * zoom + "px"; sheet.style.height = T * zoom + "px"; sheet.style.background = r.s ? st.tint : ""; for (const c of [under, top, hands]) Object.assign(c.style, { left: r.s * zoom + "px", top: r.s * zoom + "px", width: U * zoom + "px", height: H() * zoom + "px" }); paintTop();
  }
  const scale = (z) => { fit = false; zoom = Math.max(0.1, Math.min(4, z)); lay(); };
  function paintTop() { const d = Math.min(2.5, window.devicePixelRatio || 1), k = Math.min(zoom * d, 4); top.width = Math.max(1, Math.round(U * k)); top.height = Math.max(1, Math.round(H() * k)); draw(top.getContext("2d"), k, st.list, pictures()); handles(); }
  const pictures = () => Object.fromEntries(Object.entries(images).map(([k, v]) => [k, v.c]));

  /* ---- things on the picture ---- */
  function add(o) { const m = st.list.length % 5 * 26, b = snap(); Object.assign(o, { x: o.x ?? U / 2 + m, y: o.y ?? H() / 2 + m, angle: o.angle || 0 }); if (o.t === "text") measure(o); st.list.push(o); on = st.list.length - 1; save(b); if (tool !== "draw") use("pick"); else paintTop(); return o; }
  const now = () => st.list[on];
  function handles() {
    const o = now(); hands.replaceChildren(); hands.dataset.tool = tool; if (!o || tool === "draw") return;
    const box = h("div.pegang", { tabindex: 0, role: "group", "aria-label": "Selected item. Arrow keys move it.", style: { left: (o.x - o.w / 2) * zoom + "px", top: (o.y - o.h / 2) * zoom + "px", width: o.w * zoom + "px", height: o.h * zoom + "px", transform: `rotate(${o.angle || 0}deg)` } }, h("i.sudut", { "data-h": "size" }), h("i.putar", { "data-h": "turn" })); hands.append(box);
  }
  const at = (e) => { const r = hands.getBoundingClientRect(); return [(e.clientX - r.left) / zoom, (e.clientY - r.top) / zoom]; };
  const hit = (p) => { for (let i = st.list.length - 1; i >= 0; i--) { const o = st.list[i], a = -(o.angle || 0) * Math.PI / 180, dx = p[0] - o.x, dy = p[1] - o.y, u = dx * Math.cos(a) - dy * Math.sin(a), v = dx * Math.sin(a) + dy * Math.cos(a), m = 12 / zoom; if (Math.abs(u) <= Math.max(o.w / 2, m) && Math.abs(v) <= Math.max(o.h / 2, m)) return i; } return null; };
  let d = null;
  hands.addEventListener("pointerdown", (e) => {
    if (e.button || d) return; const p = at(e), grab = e.target.dataset?.h; e.preventDefault(); hands.setPointerCapture?.(e.pointerId);
    if (tool === "draw") { d = { id: e.pointerId, pts: [p], before: snap() }; ghost(); return; }
    if (!grab) { on = hit(p); options(); paintTop(); } const o = now(); if (o) d = { id: e.pointerId, p, o, was: { ...o }, h: grab, before: snap() };
  });
  const ghost = () => { paintTop(); if (d?.pts) { const k = top.width / U; draw(top.getContext("2d"), k, [strokeOf(d.pts)], {}); } };
  const strokeOf = (pts) => { const X = pts.map((q) => q[0]), Y = pts.map((q) => q[1]), x0 = Math.min(...X), x1 = Math.max(...X), y0 = Math.min(...Y), y1 = Math.max(...Y), x = (x0 + x1) / 2, y = (y0 + y1) / 2, w = Math.max(4, x1 - x0), hh = Math.max(4, y1 - y0); return { t: "pen", x, y, w, h: hh, w0: w, h0: hh, angle: 0, pts: [pts.map((q) => [q[0] - x, q[1] - y])], color: pen.color, width: pen.width, alpha: pen.marker ? 0.45 : 1 }; };
  hands.addEventListener("pointermove", (e) => {
    if (!d || e.pointerId !== d.id) return; const p = at(e);
    if (d.pts) { const l = d.pts[d.pts.length - 1]; if (Math.hypot(p[0] - l[0], p[1] - l[1]) > 1.5 / zoom) { d.pts.push(p); ghost(); } return; }
    const { o, was } = d; if (d.h === "turn") { let a = Math.atan2(p[1] - o.y, p[0] - o.x) * 180 / Math.PI + 90; for (const q of [0, 90, 180, 270, -90]) if (Math.abs(a - q) < 4) a = q; o.angle = Math.round(a); }
    else if (d.h === "size") { const q = Math.max(0.05, Math.hypot(p[0] - o.x, p[1] - o.y) / Math.max(1, Math.hypot(d.p[0] - o.x, d.p[1] - o.y))); if (o.t === "text") { o.size = Math.max(8, was.size * q); if (was.wrap) o.wrap = was.wrap * q; measure(o); } else if (o.t === "line") o.w = Math.max(20, was.w * q); else { o.w = Math.max(12, was.w * q); o.h = Math.max(12, was.h * q); if (e.shiftKey && o.t === "shape") { o.w = Math.max(12, Math.abs(p[0] - o.x) * 2); o.h = Math.max(12, Math.abs(p[1] - o.y) * 2); } } }
    else { o.x = was.x + p[0] - d.p[0]; o.y = was.y + p[1] - d.p[1]; const m = 7 / zoom; if (Math.abs(o.x - U / 2) < m) o.x = U / 2; if (Math.abs(o.y - H() / 2) < m) o.y = H() / 2; } paintTop();
  });
  const up = (e) => { if (!d || e.pointerId !== d.id) return; const q = d; d = null; if (q.pts) { st.list.push(strokeOf(q.pts.length > 1 ? q.pts : [q.pts[0], [q.pts[0][0] + 0.1, q.pts[0][1]]])); on = null; } save(q.before); paintTop(); };
  hands.addEventListener("pointerup", up); hands.addEventListener("pointercancel", up); hands.addEventListener("dblclick", () => now()?.t === "text" && write(now()));
  document.addEventListener("keydown", (e) => {
    if (work.hidden || !el.isConnected || el.closest("[hidden]") || document.querySelector(".veil")) return; const c = e.ctrlKey || e.metaKey, k = e.key.toLowerCase(), o = now();
    if (c && k === "s") { e.preventDefault(); return finish(); } if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
    if (c && k === "z") { e.preventDefault(); e.shiftKey ? step(next, past) : step(past, next); } else if (c && k === "y") { e.preventDefault(); step(next, past); } else if (o && (k === "delete" || k === "backspace")) { e.preventDefault(); drop(); } else if (o && k.startsWith("arrow")) { e.preventDefault(); const m = e.shiftKey ? 20 : 3; change(() => { o.x += k === "arrowleft" ? -m : k === "arrowright" ? m : 0; o.y += k === "arrowup" ? -m : k === "arrowdown" ? m : 0; }); } else if (k === "escape") { on = null; options(); paintTop(); }
  });
  const drop = () => { change(() => { st.list.splice(on, 1); on = null; }); options(); };
  async function write(o) {
    const t = await dialog(o ? "Change the text" : "Add text", (done, form) => { const ta = h("textarea", { rows: 3, maxlength: 400, "data-focus": true, "aria-label": "Text" }); ta.value = o?.text || ""; form.addEventListener("submit", () => ta.value.trim() ? done(ta.value.replace(/\s+$/, "")) : say("Type something first.")); return [ta, h("div.acts", null, h("button.plain", { type: "button", onclick: () => done(null) }, "Cancel"), h("button.go", { type: "submit" }, o ? "Change" : "Add"))]; });
    if (!t) return; if (o) change(() => { o.text = t; measure(o); }); else add({ t: "text", text: t, size: 74, wrap: 860, ...words, edge: words.edge || null, plate: words.plate || null }); options();
  }

  /* ---- crop: its own window, on the whole picture ---- */
  async function cropping() {
    const keep = { deg: st.deg, mirror: st.mirror, tilt: st.tilt, crop: st.crop && { ...st.crop } }, was = snap(), before = cut; let ratio = 0, im, b, bx, list = [], hold = h("div.cropstage"), t;
    const turned = () => { im = P.straighten(P.turn(it.pre, keep.deg, keep.mirror), keep.tilt); }, set = () => { const c = keep.crop || { x: 0, y: 0, w: 1, h: 1 }; list = [{ box: [c.x * im.w, c.y * im.h, (c.x + c.w) * im.w, (c.y + c.h) * im.h], label: "Crop area" }]; };
    const mount = () => { turned(); b = sheetOf(im); set(); bx = boxes(b, { min: 8, ratio: () => ratio, make: () => null, render: (o) => { const x = o.box; return [s("path", { class: "shade", "fill-rule": "evenodd", d: `M0 0H${im.w}V${im.h}H0zM${x[0]} ${x[1]}H${x[2]}V${x[3]}H${x[0]}z` }), s("rect", { class: "edge", x: x[0], y: x[1], width: x[2] - x[0], height: x[3] - x[1] })]; }, changed: (w) => { if (w === "drop") { keep.crop = null; set(); bx.use(list); } const x = list[0].box; keep.crop = { x: x[0] / im.w, y: x[1] / im.h, w: (x[2] - x[0]) / im.w, h: (x[3] - x[1]) / im.h }; } }); hold.replaceChildren(b.el); return b.open().then(() => { bx.use(list); bx.pick = list[0]; }); };
    const shape = (v) => { ratio = +v; if (!ratio) return; const w = Math.min(im.w, im.h * ratio), hh = w / ratio; keep.crop = { x: (im.w - w) / 2 / im.w, y: (im.h - hh) / 2 / im.h, w: w / im.w, h: hh / im.h }; set(); bx.use(list); bx.pick = list[0]; };
    const r = await dialog("Crop and straighten", (done, form) => { form.addEventListener("submit", () => done(true)); setTimeout(mount, 0); const tilt = range(-20, 20, keep.tilt, (v) => { keep.tilt = v; clearTimeout(t); t = setTimeout(mount, 90); }, 0.5); return [hold, h("div.row", null, btn("Left", "turnl", () => { keep.deg = (keep.deg + 270) % 360; keep.crop = null; mount(); }, ".plain"), btn("Right", "turn", () => { keep.deg = (keep.deg + 90) % 360; keep.crop = null; mount(); }, ".plain"), btn("Flip", null, () => { keep.mirror = keep.mirror ? "" : "h"; keep.crop = null; mount(); }, ".plain")), h("div.row.two", null, h("label.field", null, h("b", null, "Shape"), select(SHAPES, 0, shape)), h("label.field", null, h("b", null, "Straighten"), tilt)), h("div.acts", null, btn("Reset", null, () => { Object.assign(keep, { deg: 0, mirror: "", tilt: 0, crop: null }); tilt.querySelector("input").value = 0; mount(); }, ".link"), h("span.gap"), h("button.plain", { type: "button", onclick: () => done(null) }, "Cancel"), h("button.go", { type: "submit" }, "Done"))]; }, ".wide.crops");
    if (!r) return; const c = keep.crop; if (c && c.x < 0.002 && c.y < 0.002 && c.w > 0.996 && c.h > 0.996) keep.crop = null; carry(st, keep, before); Object.assign(st, keep); on = null; save(was); fit = true; rebuild();
  }
  // Things already on the picture stay on the same spot of the photo when it's cropped or turned again.
  function carry(a, b, old) {
    const c0 = a.crop || { x: 0, y: 0, w: 1, h: 1 }, c1 = b.crop || { x: 0, y: 0, w: 1, h: 1 }, turn = ((b.deg - a.deg) % 360 + 360) % 360, W0 = old.w / c0.w, H0 = old.h / c0.h, flip = a.mirror !== b.mirror;
    for (const o of st.list) { let x = c0.x * W0 + o.x / U * old.w, y = c0.y * H0 + o.y / U * old.w, W = W0, HH = H0; if (flip) x = W - x; for (let i = 0; i < turn / 90; i++) { [x, y] = [HH - y, x]; [W, HH] = [HH, W]; } const nw = c1.w * W, k = (old.w / nw); o.x = (x - c1.x * W) / nw * U; o.y = (y - c1.y * HH) / nw * U; o.angle = ((o.angle || 0) + turn) % 360; for (const q of ["w", "h", "w0", "h0", "size", "width", "wrap"]) if (o[q]) o[q] *= k; if (o.pts) o.pts = o.pts.map((p) => p.map((q) => [q[0] * k, q[1] * k])); if (o.t === "text") measure(o); }
  }

  /* ---- the bar that changes with the tool ---- */
  function range(min, max, val, live, stepBy = 1, end0) { const i = h("input", { type: "range", min, max, step: stepBy, oninput: () => { out.textContent = i.value; live(+i.value); }, onchange: () => end0?.() }), out = h("output", null, String(val)); i.value = val; return h("span.range", null, i, out); }
  const mini = (label, opts, val, fn) => h("label.kecil-pilih", null, h("span" + (label === "Font" ? ".sr" : ""), null, label), select(opts, val, fn)), flag = (t, cls, v, fn) => h("button.ib" + cls, { type: "button", "aria-label": t, title: t, "aria-pressed": String(!!v), onclick: fn }, t[0]);
  function options() {
    const o = now(), kids = []; for (const b of bar.children) b.setAttribute("aria-pressed", String(b.dataset.k === tool));
    const live = (fn) => { let b = null; return [(v) => { b ??= snap(); fn(v); relight(); }, () => { if (b) save(b); b = null; }]; };
    if (tool === "adjust") { const g = h("div.sliders"); for (const [k, t, lo = -100] of SLIDE) { const [a, b] = live((v) => { st.adj[k] = v; }); g.append(h("label", null, h("span", null, t), range(lo, 100, st.adj[k] || 0, a, 1, b))); } kids.push(g, btn("Reset", null, () => { change(() => { st.adj = {}; }); light(); options(); }, ".link")); }
    else if (tool === "looks") { const small = P.fitIn(cut, 150), g = h("div.looks", { role: "group", "aria-label": "Filters" }, LOOK.map(([k, t]) => h("button", { type: "button", "aria-pressed": String(st.look === k), onclick: () => { change(() => { st.look = k; }); light(); options(); } }, show(h("canvas"), P.adjust(small, P.mix(k, 100, {}))), h("span", null, t)))); kids.push(g); if (st.look !== "none") { const [a, b] = live((v) => { st.amount = v; }); kids.push(h("label.kecil-pilih", null, h("span", null, "Strength"), range(0, 100, st.amount, a, 1, b))); } }
    else if (tool === "frame") kids.push(mini("Frame", FRAMES, st.frame, (v) => { change(() => { st.frame = v; }); light(); lay(); options(); }), ...(edge(st) ? [swatches("Colour", st.tint, (c) => { change(() => { st.tint = c; }); lay(); }, ["#ffffff", "#17171a", "#ffe14a", "#ffc2dc", "#aee3ff"])] : []));
    else if (tool === "draw") kids.push(swatches("Colour", pen.color, (c) => { pen.color = c; }, COLS), mini("Brush", [[3, "Thin"], [8, "Medium"], [18, "Thick"], [40, "Very thick"]], pen.width, (v) => { pen.width = +v; }), mini("Type", [["", "Pen"], ["y", "Marker"]], pen.marker ? "y" : "", (v) => { pen.marker = !!v; }), h("p.bantu", null, "Draw right on the picture."));
    else if (tool === "shape") kids.push(h("div.group", null, [["rect", "Box", "rect"], ["ellipse", "Circle", "ellipse"], ["line", "Line", "line"], ["arrow", "Arrow", "arrow"], ["star", "Star"], ["burst", "Badge"], ["heart", "Heart"], ["bubble", "Speech bubble"]].map(([k, t, i]) => i ? ibtn(t, i, () => shape(k)) : h("button.ib", { type: "button", "aria-label": t, title: t, onclick: () => shape(k) }, glyph(k)))));
    else if (tool === "sticker") kids.push(h("div.emoji", { role: "group", "aria-label": "Stickers" }, EMOJI.map((c) => h("button", { type: "button", "aria-label": "Add " + c, onclick: () => add({ t: "emoji", text: c, w: 170, h: 170 }) }, c))));
    else if (o) {
      const set = (k, after) => (v) => { change(() => { o[k] = v; if (o.t === "text") { measure(o); if (k in words) words[k] = v || ""; } after?.(); }); options(); };
      kids.push(h("div.group", null, ibtn("Delete", "trash", drop), ibtn("Duplicate", "copy", () => add({ ...JSON.parse(JSON.stringify(o)), x: o.x + 30, y: o.y + 30 })), ibtn("Bring to front", "front", () => { change(() => { st.list.splice(on, 1); st.list.push(o); on = st.list.length - 1; }); })));
      if (o.t === "text") kids.push(btn("Change text", "retype", () => write(o), ".plain"), mini("Font", Object.entries(FACES), o.font, set("font")), h("div.group", null, flag("Bold", ".b", o.bold, () => set("bold")(!o.bold)), flag("Italic", ".i", o.italic, () => set("italic")(!o.italic))), swatches("Colour", o.color, set("color"), COLS), mini("Outline", [["", "None"], ["#17171a", "Black"], ["#ffffff", "White"]], o.edge || "", (v) => set("edge")(v || null)), mini("Behind", [["", "Nothing"], ["#17171a", "Black"], ["#ffffff", "White"], ["#ffe14a", "Yellow"], ["#e5321f", "Red"]], o.plate || "", (v) => set("plate")(v || null)));
      if (o.t === "shape") kids.push(swatches("Colour", o.fill || o.color, (c) => { change(() => { if (o.fill) o.fill = c; o.color = c; }); }, COLS), mini("Style", [["fill", "Filled"], ["line", "Outline"]], o.fill ? "fill" : "line", (v) => { change(() => { o.fill = v === "fill" ? o.color : null; o.width = v === "fill" ? 0 : 9; }); }));
      if (o.t === "line" || o.t === "pen") kids.push(swatches("Colour", o.color, set("color"), COLS), mini("Thickness", [[3, "Thin"], [8, "Medium"], [18, "Thick"]], o.width, (v) => set("width")(+v)));
      kids.push(mini("See-through", [[1, "Solid"], [0.7, "A little"], [0.4, "Half"], [0.18, "Mostly"]], o.alpha ?? 1, (v) => set("alpha")(+v)));
    } else kids.push(h("p.bantu", null, st.list.length ? "Click something you added to move, resize or turn it." : "Pick a tool above to start."));
    const full = /adjust|looks|sticker/.test(tool); props.classList.toggle("full", full); props.replaceChildren(h("div.sifat" + (full ? ".full" : ""), null, kids));
  }
  const glyph = (k) => { const c = h("canvas", { width: 44, height: 44 }), x = c.getContext("2d"); x.translate(22, 22); outline(x, k, 38, 38); x.fillStyle = "#6b7080"; x.fill(); return c; };
  function shape(k) { const c = "#e5321f"; if (k === "line" || k === "arrow") add({ t: "line", arrow: k === "arrow", w: 320, h: 24, color: c, width: 10 }); else add({ t: "shape", kind: k, w: k === "rect" ? 320 : 240, h: k === "rect" ? 200 : 240, color: k === "bubble" ? "#ffffff" : c, fill: k === "bubble" ? "#ffffff" : k === "rect" || k === "ellipse" ? null : c, width: k === "rect" || k === "ellipse" ? 9 : 0 }); }
  function use(k) { if (k === "crop") return cropping(); if (k === "image") return pick.inp.click(); if (k === "text") return write(null); tool = k; if (k !== "pick") on = null; options(); paintTop(); marks(); }

  /* ---- saving ---- */
  async function finish() {
    const r = await dialog("Save picture", (done, form) => { let type = "keep", size = 0; form.addEventListener("submit", () => done({ type, size })); const big = Math.max(it.w, it.h); return [choice("Format", [["keep", it.type === "png" || it.type === "webp" ? it.type.toUpperCase().replace("WEBP", "WebP") + ", like the original" : "JPG"], ["png", "PNG"], ["jpg", "JPG"], ["webp", "WebP"]].filter(([k, t], i, l) => !i || !l[0][1].startsWith(t)), "keep", (v) => { type = v; }), choice("Size", [[0, "Original"], ...[2048, 1080].filter((v) => v < big).map((v) => [v, `${v} px`])], 0, (v) => { size = v; }, ".inline"), h("div.acts", null, h("span.gap"), h("button.plain", { type: "button", onclick: () => done(null) }, "Cancel"), h("button.go", { type: "submit", "data-focus": true }, "Save"))]; });
    if (!r) return;
    const out = await busy("Saving the picture", async () => {
      const a = await pix("pixels", { bytes: it.bytes, ops: base(st), ...(r.size ? { max: r.size } : {}) }), ops = [], with0 = colour(st), k = Math.min(1, Math.sqrt(1.2e7 / (a.w * a.h))), e = edge(st); if (Object.keys(with0).length) ops.push({ op: "adjust", with: with0 }); if (st.frame === "round") ops.push({ op: "corners", share: 0.08 });
      if (st.list.length) { const c = h("canvas"), used = {}; c.width = Math.round(a.w * k); c.height = Math.round(a.h * k); for (const o of st.list) if (o.t === "image" && !used[o.key]) used[o.key] = picture(await pix("pixels", { bytes: images[o.key].bytes, max: 2400 })); draw(c.getContext("2d"), c.width / U, st.list, used); ops.push({ op: "over", layer: read(c) }); }
      if (e) ops.push({ op: "border", ...e, color: st.tint }); const clear = st.frame === "round" || it.alpha, type = r.type === "keep" ? (clear && it.type !== "webp" ? "png" : it.type === "png" || it.type === "webp" ? it.type : "jpg") : r.type;
      return pix("make", { pixels: a, ops, out: { type, quality: 93 } });
    }, { stop: true });
    if (!out) return;
    end.replaceChildren(result(app, key, { name: `${stem(it.name)}-edited.${out.ext}`, bytes: out.bytes, note: `${out.w} × ${out.h} px.`, back: "Keep editing", again: () => { screen("work"); lay(); }, fresh: async () => { if (changed() && !await discard(it.name)) return; f.reset(); screen("start"); }, saved: () => { dirty = false; } })); screen("end");
  }
  let last = ""; const sized = () => { const now0 = room.clientWidth + "x" + room.clientHeight; if (it && !work.hidden && fit && room.clientWidth && now0 !== last) { last = now0; lay(); } }; if (typeof ResizeObserver !== "undefined") new ResizeObserver(sized).observe(room);
  marks(); screen("start");
  return { el, take, drop: drop2, shown: sized, dirty: changed };
}
