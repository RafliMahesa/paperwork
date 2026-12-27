// One page at a time, with a layer on top for boxes, fields and marks. Used by crop, redact, forms, compare and previews.
import { h, ibtn, btn, busy, drawPage } from "./kit.js";
const NS = "http://www.w3.org/2000/svg";
export const s = (tag, a, ...kids) => { const e = document.createElementNS(NS, tag); for (const k in a) if (a[k] !== undefined && a[k] !== null && a[k] !== false) e.setAttribute(k, a[k]); e.append(...kids.filter(Boolean)); return e; };

export function board(doc, { onpage, paintWith, tall, mini } = {}) {
  let page = 0, zoom = 1, fit = true, turn = 0;
  const canvas = h("canvas", { role: "img", "aria-label": "Page 1" }), layer = s("svg", { class: "layer", role: "group", "aria-label": "Marks on the page" }), extra = h("div.over"), sheet = h("div.sheet", null, canvas, layer, extra), room = h("div.room", null, sheet);
  const no = h("input", { type: "number", min: 1, max: doc.pages.length, value: "1", inputmode: "numeric", "aria-label": "Page", onchange: () => go(Math.round(+no.value) - 1) });
  const bar = h("div.pager", null, ibtn("Previous page", "back", () => go(page - 1)), h("label", null, no, h("span", null, `/ ${doc.pages.length}`)), ibtn("Next page", "next", () => go(page + 1)), h("span.gap"),
    ibtn("Zoom out", "minus", () => setZoom(zoom / 1.25)), btn("Fit", null, () => { fit = true; lay(); paint(); }, ".plain"), ibtn("Zoom in", "plus", () => setZoom(zoom * 1.25)));
  const P = () => doc.pages[page];
  function lay() {
    if (fit) { const w = (room.clientWidth || Math.min(900, window.innerWidth || 900)) - 32, all = window.innerHeight || 800;
      // on a phone the options below stay in view
      const hh = tall ? 1e9 : window.innerWidth < 820 ? all * (mini ? 0.34 : 0.5) : Math.max(420, all - 190);
      zoom = Math.max(0.15, Math.min(2, w / P().w, hh / P().h)); }
    sheet.style.width = P().w * zoom + "px"; sheet.style.height = P().h * zoom + "px";
    layer.setAttribute("viewBox", `0 0 ${P().w} ${P().h}`);
    api.onlay?.();
  }
  async function paint() {
    const t = ++turn, tmp = document.createElement("canvas"), k = zoom * Math.min(2.5, window.devicePixelRatio || 1);
    await (paintWith ? paintWith(tmp, page, k) : drawPage(tmp, doc.id, page, k, 9e6));
    if (t !== turn) return;
    canvas.width = tmp.width; canvas.height = tmp.height; canvas.getContext("2d").drawImage(tmp, 0, 0);
  }
  let wait;
  function setZoom(z) { fit = false; zoom = Math.max(0.15, Math.min(5, z)); lay(); clearTimeout(wait); wait = setTimeout(paint, 180); }
  async function go(n, force) { n = Math.max(0, Math.min(doc.pages.length - 1, n || 0)); no.value = n + 1; if (n === page && !force) return; page = n; canvas.width = canvas.width; canvas.setAttribute("aria-label", `Page ${n + 1}`); lay(); onpage?.(page); await busy("Opening the page", paint); }
  const at = (e) => { const r = sheet.getBoundingClientRect(); return [Math.max(0, Math.min(P().w, (e.clientX - r.left) / zoom)), Math.max(0, Math.min(P().h, (e.clientY - r.top) / zoom))]; };
  let last = 0;
  if (typeof ResizeObserver !== "undefined") new ResizeObserver(() => { if (fit && room.clientWidth && Math.abs(room.clientWidth - last) > 2) { last = room.clientWidth; const z = zoom; lay(); if (Math.abs(z - zoom) > 0.005) { clearTimeout(wait); wait = setTimeout(paint, 120); } } }).observe(room);
  if (doc.pages.length === 1) bar.classList.add("one");
  const api = { el: h("div.board", null, bar, room), layer, extra, room, at, go, paint, lay, get page() { return page; }, get zoom() { return zoom; }, get size() { return P(); }, open: () => go(0, true) };
  return api;
}

// Drag on the page to draw a box; drag a box to move it, its corner to resize it.
export function boxes(b, { make, render, changed, min = 6, ratio = () => 0 }) {
  let list = [], pick = null, d = null;
  const draw = () => {
    b.layer.replaceChildren(...list.flatMap((o) => { const g = s("g", { class: "box" + (o === pick ? " on" : "") }); g.append(...render(o)); const x = o.box, k = 7 / b.zoom; const hit = s("rect", { class: "hit", x: x[0], y: x[1], width: x[2] - x[0], height: x[3] - x[1], tabindex: 0, role: "button", "aria-label": o.label || "Box" }); hit._o = o; g.append(hit); if (o === pick) for (const [i, cx, cy] of [["nw", x[0], x[1]], ["ne", x[2], x[1]], ["sw", x[0], x[3]], ["se", x[2], x[3]]]) { const c = s("rect", { class: "grip " + i, x: cx - k, y: cy - k, width: k * 2, height: k * 2 }); c._o = o; c._g = i; g.append(c); } hit.addEventListener("focus", () => { if (pick !== o) { pick = o; changed?.("pick"); } }); return g; }));
  };
  // holds a shape's proportions; the opposite corner stays where it is
  const keep = (x, g, q, S) => { const l = g.includes("w"), t = g[0] === "n", ax = l ? x[2] : x[0], ay = t ? x[3] : x[1], ux = l ? x[0] : x[2], uy = t ? x[1] : x[3], sx = ux < ax ? -1 : 1, sy = uy < ay ? -1 : 1; let w = Math.max(Math.abs(ux - ax), Math.abs(uy - ay) * q); w = Math.min(w, sx > 0 ? S.w - ax : ax, (sy > 0 ? S.h - ay : ay) * q); const X = ax + sx * w, Y = ay + sy * w / q; if (l) x[0] = X; else x[2] = X; if (t) x[1] = Y; else x[3] = Y; };
  const clean = (x) => [Math.min(x[0], x[2]), Math.min(x[1], x[3]), Math.max(x[0], x[2]), Math.max(x[1], x[3])];
  b.layer.addEventListener("pointerdown", (e) => {
    if (e.button || d) return; e.preventDefault(); b.layer.setPointerCapture?.(e.pointerId); const p = b.at(e), t = e.target;
    if (t._o) { pick = t._o; d = { id: e.pointerId, p, o: pick, from: [...pick.box], g: t._g }; draw(); changed?.("pick"); }
    else { const o = make?.(p); if (!o) { pick = null; draw(); changed?.("pick"); return; } o.box = [...p, ...p]; list.push(o); pick = o; d = { id: e.pointerId, p, o, from: [...o.box], g: "se", fresh: true }; draw(); }
  });
  b.layer.addEventListener("pointermove", (e) => {
    if (!d || e.pointerId !== d.id) return; const p = b.at(e), dx = p[0] - d.p[0], dy = p[1] - d.p[1], f = d.from, S = b.size, x = [...f];
    if (!d.g) { const mx = Math.max(-f[0], Math.min(S.w - f[2], dx)), my = Math.max(-f[1], Math.min(S.h - f[3], dy)); x[0] += mx; x[2] += mx; x[1] += my; x[3] += my; }
    else { if (d.g.includes("w")) x[0] += dx; else x[2] += dx; if (d.g[0] === "n") x[1] += dy; else x[3] += dy; const q = ratio(); if (q) keep(x, d.g, q, S); }
    d.o.box = d.fresh ? clean(x) : d.g ? clean(x) : x; draw();
  });
  const up = (e) => { if (!d || e.pointerId !== d.id) return; const o = d.o, fresh = d.fresh, moved = o.box.some((v, i) => Math.abs(v - d.from[i]) > 0.5); d = null; if (fresh && (o.box[2] - o.box[0] < min || o.box[3] - o.box[1] < min)) { if (o.tap) { o.box = o.tap(o.box); } else { list.splice(list.indexOf(o), 1); pick = null; } } draw(); changed?.(moved || fresh ? "move" : "pick"); };
  b.layer.addEventListener("pointerup", up); b.layer.addEventListener("pointercancel", up);
  b.layer.addEventListener("keydown", (e) => { if (!pick) return; const k = e.key; if (k === "Delete" || k === "Backspace") { e.preventDefault(); drop(pick); } else if (k.startsWith("Arrow")) { e.preventDefault(); const m = e.shiftKey ? 10 : 1, dx = k === "ArrowLeft" ? -m : k === "ArrowRight" ? m : 0, dy = k === "ArrowUp" ? -m : k === "ArrowDown" ? m : 0; pick.box = [pick.box[0] + dx, pick.box[1] + dy, pick.box[2] + dx, pick.box[3] + dy]; draw(); changed?.("move"); } });
  const drop = (o) => { const i = list.indexOf(o); if (i >= 0) list.splice(i, 1); if (pick === o) pick = null; draw(); changed?.("drop"); };
  b.onlay = draw;
  return { use(l) { list = l; pick = null; draw(); }, draw, drop, get pick() { return pick; }, set pick(o) { pick = o; draw(); changed?.("pick"); } };
}
