// The tools: pick files -> set options -> run -> download.
import { h, icon, btn, ibtn, say, oops, oopsBox, calm, why, cure, cancelled, sizeOf, stem, count, run, busy, openPdf, openImage, shut, picker, dropZone, thumb, save, parsePages, writePages, field, select, number, choice, check, swatches, uid, art, NOUN, extOf, toFile, readText, paint, dialog, Fault } from "./kit.js";
import { board, boxes, s } from "./board.js";
import { htmlBlocks } from "./html-in.js";
import { read as pixelsOf } from "./image-kit.js";
import { paperCorners } from "./pixels.js";

/* ---------- the frame every tool shares ---------- */

const LOCKED = "The original was locked. This copy isn't. Use Protect PDF if it should be.";

// A new screen starts at its heading, for the keyboard and for screen readers.
export const land = (el) => { const t = [...el.querySelectorAll("h1")].find((e) => e.getClientRects().length); if (t) { t.tabIndex = -1; t.focus({ preventScroll: true }); } };

// Asked before unsaved work is thrown away.
export const discard = (name) => dialog("Discard your changes?", (done) => [h("p", null, `The changes to ${name} haven't been downloaded yet.`), h("div.acts", null, h("button.plain", { type: "button", onclick: () => done(null), "data-focus": true }, "Keep editing"), h("button.go", { type: "button", onclick: () => done(true) }, "Discard"))]);

export function frame(app, key, { kind = "pdf", multiple = false, note, extra, onfiles, local = true }) {
  const T = app.tool(key), pk = picker({ kind, multiple, onfiles: (f) => onfiles(f), id: "file-" + key }), it = multiple ? "them" : "it";
  const back = () => h("a.back", { href: "#home", "aria-label": "All tools", title: "All tools" }, icon("back"), h("span", null, "All tools"));
  const start = h("div.start", null, back(),
    h("div.start-in", null,
      h("div.start-text", { "data-oops": true }, h("h1", null, T.name), h("p", null, T.about),
        h("div.start-do", null, h("label.go.huge", null, pk.inp, h("span", null, `Choose ${NOUN[kind][multiple ? 1 : 0]}`)), h("p.or", null, `or drop ${it} here${kind === "image" ? `, or paste ${it}` : ""}`)),
        oopsBox(), note && h("p.fine", null, note), local && h("p.fine", null, "Your files stay on this device."), extra),
      h("img.start-art", { src: art(key), alt: "", width: 640, height: 640 })));
  dropZone(start, pk.take);
  const stage = h("div.stage"), side = h("aside.side"), bench = h("div.bench", { hidden: true }, stage, side), end = h("div.end", { hidden: true });
  dropZone(bench, pk.take);
  side.addEventListener("input", () => calm(side));
  stage.addEventListener("pointerdown", () => calm(side));
  side.addEventListener("keydown", (e) => { if (e.key === "Enter" && e.target.autocomplete === "new-password") f.go.click(); });
  const el = h("div.tool", null, start, bench, end), parts = { start, bench, end };
  const f = { el, start, stage, side, picker: pk, T,
    show(w) { const was = el.dataset.at; for (const k in parts) parts[k].hidden = k !== w; el.dataset.at = w; app.at?.(key, w); calm(el); if (was && was !== w) { window.scrollTo?.(0, 0); land(parts[w]); } },
    panel(options, verb, go, o = {}) { side.replaceChildren(h("div.side-top", null, back(), h("h1", null, T.name)), h("div.opts", null, options), h("div.side-go", { "data-oops": true }, oopsBox(), o.above, f.go = h("button.go.big", { type: "button", onclick: () => { calm(side); go(); } }, h("span", null, verb)))); f.show("bench"); },
    done(r) { end.replaceChildren(result(app, key, { ...r, again: () => f.show("bench"), fresh: () => f.fresh() })); f.show("end"); },
    // the open file, with a way to swap it without starting again
    which: (name, about) => h("div.which", null, h("div", null, h("b", null, name), h("small", null, about)), btn("Change file", null, () => pk.inp.click(), ".link")),
  };
  f.fresh = () => { f.reset?.(); f.show("start"); };
  return f;
}

export function result(app, key, { name, bytes, note, big, left, again, fresh, view, also, saved, back = "Change options" }) {
  const ext = extOf(name), inp = h("input", { type: "text", value: stem(name), id: uid() });
  const final = () => (inp.value.trim().replace(/[\\/:*?"<>|]+/g, "-") || "file") + "." + ext;
  const isPic = /^(jpg|png|webp|gif)$/.test(ext), next = (ext === "pdf" || isPic) && h("section.next", null, h("h2", null, "Keep going with this file"), h("div.next-list", null, app.next(key, isPic).map((k) => { const t = app.tool(k); return h("button.mini", { type: "button", style: { "--c": t.color }, onclick: () => app.open(k, [toFile(final(), bytes)]) }, h("img", { src: art(k), alt: "", width: 120, height: 120, loading: "lazy" }), h("b", null, t.name)); })));
  if (isPic && !view) view = h("img.outcome", { src: URL.createObjectURL(toFile(name, bytes)), alt: "The finished picture" });
  return h("div.done", null,
    h("div.done-main", null,
      h("div.done-head", null, h("h1", null, big || "Done"), note && h("p", null, note)),
      left?.length > 0 && h("div.left", { role: "alert" }, h("b", null, `${count(left.length, "file")} left out`), h("ul", null, left.map(([n, e]) => h("li", null, h("b", null, n), h("span", null, why(e)), cure(e))))),
      h("div.done-file", null, h("div.name", null, h("label", { for: inp.id }, "File name"), h("span", null, inp, h("i", null, "." + ext))), h("small", null, sizeOf(bytes.length))),
      h("div.acts", null, h("button.go.huge", { type: "button", onclick: () => { save(final(), bytes); saved?.(); } }, icon("save"), h("span", null, "Download")), also, btn(back, null, again, ".plain"), btn("Start over", null, fresh, ".plain")),
      view),
    next);
}

const meta = (d) => `${count(d.pages.length, "page")}, ${sizeOf(d.size)}`;
const nice = (n, tail, ext) => `${stem(n)}${tail ? "-" + tail : ""}.${ext}`;
function movable(node, i, move, st) {       // drag to reorder, mouse only; arrows cover touch and keyboard
  node.draggable = true;
  node.addEventListener("dragstart", (e) => { st.from = i; e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", ""); node.classList.add("lift"); });
  node.addEventListener("dragend", () => { st.from = null; node.classList.remove("lift"); });
  node.addEventListener("dragover", (e) => { if (st.from !== null && st.from !== undefined) { e.preventDefault(); node.classList.add("aim"); } });
  node.addEventListener("dragleave", () => node.classList.remove("aim"));
  node.addEventListener("drop", (e) => { node.classList.remove("aim"); if (st.from !== null && st.from !== undefined) { e.preventDefault(); e.stopPropagation(); const a = st.from; st.from = null; move(a, i); } });
  return node;
}
const swap = (l, a, b) => { if (b < 0 || b >= l.length || a === b) return false; l.splice(b, 0, ...l.splice(a, 1)); return true; };
// Redrawing a list would drop the keyboard's place. It goes back to the same button, on the item that moved to `to`.
export function keepFocus(box, redraw, to) {
  const e = document.activeElement, row = box.contains(e) ? [...box.children].findIndex((c) => c.contains(e)) : -1, name = e?.getAttribute("aria-label");
  redraw(); if (row < 0) return;
  const all = [...(box.children[Math.min(to ?? row, box.children.length - 1)]?.querySelectorAll("button, input") || [])].filter((x) => !x.disabled);
  (all.find((x) => x.getAttribute("aria-label") === name) || all[0])?.focus();
}
const arrows = (i, n, move) => [["Move back", "back", -1], ["Move forward", "next", 1]].map(([t, ic, d]) => { const b = ibtn(t, ic, () => move(i, i + d)); b.disabled = i + d < 0 || i + d >= n; return b; });

/* ---------- several files, one after another ---------- */

const RAW = { word: "W", excel: "X", ppt: "P", html: "</>", pdf: "PDF" };
export function batch({ kind = "pdf", raw, options, verb, each, tail = "", ext = "pdf", note, extra, order, joined, multiple = true, look, after, open, min = 1 }) {
  return (app, key) => {
    let items = [], opt, st = {};
    const f = frame(app, key, { kind, multiple, note, extra: extra?.(take), onfiles: take });
    f.reset = () => { items.forEach(drop); items = []; opt = null; };
    const drop = (i) => { if (i.doc) shut(i.doc); if (i.url) URL.revokeObjectURL(i.url); };
    const move = (a, b) => { if (swap(items, a, b)) keepFocus(grid, draw, b); };
    const grid = h("div.cards");
    async function read(file, text) {
      if (open) return open(file, text); const it = { file, name: file.name, size: file.size };
      if (kind === "image") return { ...it, ...(await openImage(file)) };
      if (raw || kind !== "pdf") return { ...it, bytes: new Uint8Array(await file.arrayBuffer()) };
      const doc = await openPdf(file); return { ...it, doc, art: thumb(doc, 0, 420) };
    }
    async function take(files) {
      const lost = [];
      await busy(`Opening ${files[0].name}`, async (text) => {
        for (const file of files) {
          text(`Opening ${file.name}`); let it; try { it = await read(file, text); } catch (e) { if (!e.cancelled) { console.error(e); lost.push(e); } continue; }
          if (text.stopped()) { drop(it); throw cancelled(); } items.push(it);
        }
      }, { stop: true });
      if (items.length) {
        if (!opt) { opt = options ? options({ items, redraw: () => keepFocus(grid, draw) }) : { nodes: [] }; f.stage.replaceChildren(grid); f.panel(opt.nodes, verb, go, { above: opt.above }); }
        draw(); f.show("bench");
      }
      if (lost.length) oops(lost.map(why).join(" "), { act: lost.length === 1 && cure(lost[0]) });
    }
    function draw() {
      grid.classList.toggle("solo", items.length === 1 && !order);
      grid.replaceChildren(...items.map((it, i) => {
        const pic = h("div.pic", null, it.art ? it.art : it.url ? h("img", { src: it.url, alt: "" }) : h("span.badge", { "data-k": kind }, RAW[kind]));
        look?.(pic, it, opt);
        const c = h("figure.card", null, pic, h("figcaption", null, h("b", { title: it.name }, it.name), h("small", null, it.doc ? meta(it.doc) : it.pre ? `${it.w} × ${it.h} px, ${sizeOf(it.size)}` : sizeOf(it.size))),
          h("div.card-do", null, order && items.length > 1 && arrows(i, items.length, move), ibtn("Remove " + it.name, "close", () => { drop(it); items.splice(i, 1); items.length ? keepFocus(grid, draw) : f.fresh(); })));
        return order ? movable(c, i, move, st) : c;
      }), multiple && h("label.card.more", null, morePick.inp, icon("plus"), h("b", null, "Add more")));
      opt?.update?.(items);
    }
    const morePick = picker({ kind, multiple, onfiles: take, id: "more-" + key });
    async function go() {
      const a = opt.args ? opt.args(items) : {}, many = items.length > 1; if (!a) return; if (items.length < min) return oops(`Add at least ${min} files.`);
      const done = await busy(many ? `File 1 of ${items.length}` : "Working", async (text) => {
        const base = joined && joined(a, items, text);
        if (base) { const r = base.run ? await base.run() : await run(base.method, base.with); return { name: base.name, bytes: r.bytes, note: base.note?.(r), ...(after?.([r]) || {}) }; }
        const out = [], notes = new Set(), rs = [], left = []; let n = 0; const tell = many ? Object.assign((t) => text(`${t} (file ${n} of ${items.length})`), { stopped: text.stopped }) : text;
        for (const it of items) {
          if (many) text(`File ${++n} of ${items.length}`); let r;
          // one bad file doesn't stop the others; it's listed with the result
          try { r = await each(it, a, tell); } catch (e) { if (e.code === "scan") e.fix = ["ocr", [it.file]]; if (!many || !e.code) throw e; left.push([it.name, e]); continue; }
          rs.push(r); const x = r.ext || (typeof ext === "function" ? ext(a) : ext); out.push({ name: r.name || nice(it.name, typeof tail === "function" ? tail(a) : tail, x), bytes: r.bytes, note: r.note }); if (r.warn) notes.add(r.warn); if (it.doc?.encrypted && x === "pdf" && !/^(protect|unlock)$/.test(key)) notes.add(LOCKED);
        }
        if (!out.length) throw new Fault({ ...left[0][1], message: `None of these files could be done. ${left[0][0]}: ${left[0][1].message}` });
        const extraR = after?.(rs) || {};
        if (out.length === 1) return { name: out[0].name, bytes: out[0].bytes, left, note: [out[0].note, ...notes].filter(Boolean).join(" "), ...extraR };
        const seen = {}, files = out.map((o) => { let k = o.name, q = 1; while (seen[k]) k = o.name.replace(/(\.\w+)$/, ` (${++q})$1`); seen[k] = 1; return { name: k, bytes: o.bytes }; }), z = await run("zip", { files }); return { name: `${key}-files.zip`, bytes: z.bytes, left, note: [`${files.length} files in one ZIP.`, ...notes].join(" "), ...extraR };
      }, { stop: true });
      if (done) f.done(done);
    }
    f.show("start");
    return { el: f.el, take, drop: f.picker.take, hand: (l) => { f.reset(); return take(l); } };
  };
}

/* ---------- one PDF ---------- */

export function single({ build, verb, note, multiple }) {
  return (app, key) => {
    let doc = null;
    const f = frame(app, key, { multiple, note, onfiles: take });
    f.reset = () => { if (doc) shut(doc); doc = null; };
    async function take(files) {
      const d = await busy(`Opening ${files[0].name}`, async () => {
        if (files.length === 1) return openPdf(files[0]);
        const ds = []; for (const x of files) ds.push(await openPdf(x)); const m = await run("merge", { ids: ds.map((q) => q.id) }); ds.forEach(shut); return openPdf(toFile(stem(files[0].name) + "-combined.pdf", m.bytes));
      }, { stop: true });
      if (!d) return; if (doc) shut(doc); doc = d;
      const t = build(doc, f, app);
      f.stage.replaceChildren(...[t.stage].flat());
      f.panel([f.which(doc.name, meta(doc)), t.options], verb, async () => {
        const a = await t.args(); if (!a) return;
        const done = await busy(a.busy || "Working", async (text) => {
          const r = a.run ? await a.run(text) : await run(a.method, { id: doc.id, ...a.with });
          if (!r) return; const x = typeof a.name === "function" ? a.name(r) : a.name;
          return { name: x, bytes: r.bytes, note: [a.note?.(r), doc.encrypted && extOf(x) === "pdf" && LOCKED].filter(Boolean).join(" ") };
        }, { stop: true });
        if (done) f.done(done);
      });
      t.shown?.();
    }
    f.show("start");
    return { el: f.el, take, drop: f.picker.take };
  };
}

// Pick pages by clicking them or typing "1-3, 5"; both always agree.
function pagePick(doc, all, changed) {
  const set = new Set(all ? doc.pages.map((_, i) => i) : []); let order = [...set], last = 0;
  const flip = (i, e) => { const on = !set.has(i), from = e.shiftKey ? last : i; for (let k = Math.min(from, i); k <= Math.max(from, i); k++) on ? set.add(k) : set.delete(k); last = i; order = [...set].sort((a, b) => a - b); inp.value = writePages(set); sync(); };
  const inp = h("input", { type: "text", placeholder: "1-3, 5", value: writePages(set), autocomplete: "off" }), bad = h("p.bad", { role: "alert", hidden: true });
  const cells = doc.pages.map((_, i) => h("button.pg", { type: "button", "aria-pressed": String(set.has(i)), onclick: (e) => flip(i, e) }, h("span.pic", null, thumb(doc, i)), h("span.no", null, i + 1)));
  const sync = () => { cells.forEach((b, i) => b.setAttribute("aria-pressed", String(set.has(i)))); bad.hidden = true; changed?.(order); };
  inp.addEventListener("input", () => { const o = parsePages(inp.value, doc.pages.length); if (o.error) { bad.textContent = o.error; bad.hidden = false; return; } set.clear(); o.pages.forEach((p) => set.add(p)); order = o.pages; sync(); });
  const every = (v) => { set.clear(); if (v) doc.pages.forEach((_, i) => set.add(i)); order = [...set]; inp.value = writePages(set); sync(); };
  return { input: h("div", null, field("Pages", inp, ["Pick pages, or type their numbers.", h("span.drop-hint", null, " Shift and click picks a range.")]), bad, h("div.links", null, btn("Select all", null, () => every(true), ".link"), btn("Clear", null, () => every(false), ".link"))),
    grid: h("div.pages", null, cells), cells,
    get() { const o = parsePages(inp.value, doc.pages.length); if (o.error) return oops(o.error, { at: inp }); if (!order.length) return oops("Choose at least one page.", { at: inp }); return order; } };
}
const allOf = (doc) => doc.pages.map((_, i) => i);

/* ---------- organize ---------- */

const merge = batch({ verb: "Merge PDFs", order: true,
  options: ({ items, redraw }) => { const told = h("p", { role: "status" }); return { nodes: [told, h("p", null, "They're joined in this order. Use the arrows to move a file", h("span.drop-hint", null, ", or drag it"), "."), btn("Sort A to Z", "sort", () => { items.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true })); redraw(); }, ".plain")],
    update(l) { told.textContent = `${count(l.length, "file")}, ${count(l.reduce((n, i) => n + i.doc.pages.length, 0), "page")}.`; },
    args: (l) => l.length > 1 ? {} : oops("Add at least one more PDF.") }; },
  joined: (_, l) => ({ method: "merge", with: { ids: l.map((i) => i.doc.id) }, name: "merged.pdf", note: (r) => `${l.length} files, ${count(r.pages, "page")}.` }) });

const split = single({ verb: "Split PDF", build(doc) {
  const n = doc.pages.length, name = stem(doc.name), pp = pagePick(doc, false); let mode = "pick";
  const ranges = h("input", { type: "text", placeholder: "1-3, 4-8", value: n > 1 ? `1-${Math.ceil(n / 2)}, ${Math.ceil(n / 2) + 1}${Math.ceil(n / 2) + 1 < n ? "-" + n : ""}` : "1", autocomplete: "off", oninput: () => tint() }), every = number(Math.min(2, n), 1, n, () => tint());
  const fR = field("Ranges", ranges, "Each range becomes its own file."), fE = field("Pages per file", every);
  const groups = () => {
    if (mode === "range") { const g = []; for (const part of ranges.value.split(/[,;]+/).filter((x) => x.trim())) { const o = parsePages(part.trim(), n); if (o.error) return { error: o.error }; g.push(o.pages); } return g.length ? { g } : { error: "Type at least one range." }; }
    const k = mode === "each" ? 1 : Math.floor(+every.value); if (!(k >= 1)) return { error: "Type how many pages go in each file." };
    const g = []; for (let i = 0; i < n; i += k) g.push(Array.from({ length: Math.min(k, n - i) }, (_, j) => i + j)); return { g };
  };
  const tint = () => { const g = mode === "pick" ? null : groups().g; pp.cells.forEach((c, i) => { const k = g ? g.findIndex((x) => x.includes(i)) : -1; c.dataset.group = k >= 0 ? String(k % 5) : ""; c.classList.toggle("off", !!g && k < 0); }); };
  const set = (v) => { mode = v; pp.input.hidden = v !== "pick"; fR.hidden = v !== "range"; fE.hidden = v !== "every"; pp.grid.classList.toggle("groups", v !== "pick"); tint(); };
  const options = [choice("How", [["pick", "Take pages out", "One new PDF with the pages you choose"], ["range", "Split by ranges", "One file per range"], ["every", "Split every few pages"], ["each", "One file per page"]], mode, set), pp.input, fR, fE]; set("pick");
  return { stage: pp.grid, options, args() {
    if (mode === "pick") { const p = pp.get(); return p && { method: "extract", with: { pages: p }, name: `${name}-pages-${writePages(p, true).replace(/, /g, "_")}`.slice(0, 80) + ".pdf", note: (r) => `${count(r.pages, "page")}.` }; }
    const o = groups(); if (o.error) return oops(o.error, { at: mode === "range" ? ranges : every });
    const names = o.g.map((g, i) => `${name}-${mode === "range" ? i + 1 + "-p" : ""}${String(g[0] + 1).padStart(String(n).length, "0")}${g.length > 1 ? "-" + (g[g.length - 1] + 1) : ""}.pdf`);
    if (o.g.length === 1) return { method: "extract", with: { pages: o.g[0] }, name: names[0], note: (r) => `${count(r.pages, "page")}.` };
    return { method: "split", with: { groups: o.g, names }, name: `${name}-split.zip`, note: (r) => `${r.count} PDFs in one ZIP.` };
  } };
} });

const organize = single({ multiple: true, verb: "Save this order", build(doc) {
  let list = doc.pages.map((_, i) => ({ page: i, rot: 0 })), past = [], st = {};
  const pics = doc.pages.map((_, i) => thumb(doc, i)), grid = h("div.pages.org"), info = h("p", { role: "status" });
  const undo = btn("Undo", "undo", () => { if (past.length) { list = past.pop(); draw(); } }, ".plain"), reset = btn("Reset", null, () => { change(() => { list = doc.pages.map((_, i) => ({ page: i, rot: 0 })); }); }, ".plain");
  const change = (fn, to) => { past.push(list.map((o) => ({ ...o }))); fn(); keepFocus(grid, draw, to); };
  const move = (a, b) => { if (a !== b && b >= 0 && b < list.length) change(() => swap(list, a, b), b); };
  function draw() {
    undo.disabled = reset.disabled = !past.length; info.textContent = list.length === doc.pages.length ? "Every page is kept." : `${list.length} of ${count(doc.pages.length, "page")} kept.`;
    grid.replaceChildren(...list.map((o, i) => {
      const t = pics[o.page], p = doc.pages[o.page], side = o.rot % 180 !== 0; t.style.transform = o.rot ? `rotate(${o.rot}deg)${side ? ` scale(${Math.min(p.w / p.h, p.h / p.w)})` : ""}` : "";
      const no = h("input", { type: "number", min: 1, max: list.length, value: String(i + 1), inputmode: "numeric", "aria-label": `Position of original page ${o.page + 1}`, onchange: () => move(i, Math.min(list.length, Math.max(1, +no.value || i + 1)) - 1) });
      return movable(h("figure.pg", null, h("div.pic", null, t), h("figcaption", null, no, i !== o.page && h("small", null, `was ${o.page + 1}`)),
        h("div.pg-do", null, arrows(i, list.length, move), ibtn("Rotate", "turn", () => change(() => { o.rot = (o.rot + 90) % 360; })), ibtn("Delete page", "trash", () => list.length > 1 ? change(() => list.splice(i, 1)) : say("Keep at least one page.")))), i, move, st);
    }));
  }
  draw();
  return { stage: grid, options: [info, h("p", null, "Use the arrows, or type a new position", h("span.drop-hint", null, ". You can also drag pages"), "."), h("div.row", null, undo, reset), btn("Rotate all", "turn", () => change(() => list.forEach((o) => { o.rot = (o.rot + 90) % 360; })), ".plain")],
    args: () => ({ method: "arrange", with: { order: list }, name: `${stem(doc.name)}-organized.pdf`, note: (r) => `${count(r.pages, "page")}.` }) };
} });

const rotate = batch({ verb: "Rotate PDF", tail: "rotated",
  options: ({ items, redraw }) => {
    const o = { angle: 0, only: "" }, tell = h("p", { role: "status" }), turn = (a) => { o.angle = (o.angle + a + 360) % 360; redraw(); };
    const hit = () => items.flatMap((i) => i.doc.pages).filter((p) => !o.only || (p.w > p.h) === (o.only === "landscape")).length;
    return { state: o, nodes: [h("div.row.two", null, btn("Left", "turnl", () => turn(-90), ".plain.tall"), btn("Right", "turn", () => turn(90), ".plain.tall")), tell, choice("Which pages", [["", "All pages"], ["portrait", "Only portrait"], ["landscape", "Only landscape"]], "", (v) => { o.only = v; redraw(); })],
      update() { const n = hit(), all = items.reduce((t, i) => t + i.doc.pages.length, 0); tell.textContent = !n ? `No ${o.only} pages here.` : !o.angle ? "No turn yet." : `${n === all ? (all > 1 ? "Every page" : "The page") : `${n} of ${count(all, "page")}`} ${o.angle === 270 ? "turned 90° left" : o.angle === 180 ? "turned upside down" : "turned 90° right"}.`; },
      args: () => !o.angle ? oops("Choose left or right first.") : hit() ? o : oops(`There are no ${o.only} pages to turn.`) };
  },
  look(pic, it, opt) { const a = opt?.state?.angle || 0, p = it.doc.pages[0], land = p.w > p.h, on = !(opt?.state?.only === "portrait" && land || opt?.state?.only === "landscape" && !land); it.art.style.transform = a && on ? `rotate(${a}deg)${a % 180 ? ` scale(${Math.min(p.w / p.h, p.h / p.w)})` : ""}` : ""; },
  each: (it, a) => run("rotate", { id: it.doc.id, angle: a.angle, only: a.only }) });

/* ---------- optimize ---------- */

const compress = batch({ verb: "Compress PDF", tail: "compressed",
  options: () => { const o = { level: "recommended", gray: false }; return { nodes: [choice("Level", [["extreme", "Smallest file", "Pictures get noticeably softer"], ["recommended", "Balanced", "Good quality, much smaller"], ["less", "Best quality", "Pictures stay sharp"]], o.level, (v) => { o.level = v; }), check("Turn pictures grey", false, (v) => { o.gray = v; })], args: () => o }; },
  async each(it, a) { const r = await run("compress", { id: it.doc.id, ...a }); if (r.bytes.length >= it.size * 0.98) return { bytes: it.doc.encrypted ? r.bytes : new Uint8Array(await it.file.arrayBuffer()), was: it.size, now: it.size, note: "This file is already about as small as it gets." }; return { ...r, was: it.size, now: r.bytes.length }; },
  after(rs) { const a = rs.reduce((t, r) => t + r.was, 0), b = rs.reduce((t, r) => t + r.now, 0); return b < a ? { big: `${Math.round((1 - b / a) * 100)}% smaller`, note: `From ${sizeOf(a)} to ${sizeOf(b)}.${rs.length > 1 ? ` ${rs.length} files in one ZIP.` : ""}` } : { big: "No change" }; } });

const repair = batch({ raw: true, verb: "Repair PDF", tail: "repaired", options: () => ({ nodes: [h("p", null, "Rebuilds the file and keeps every page that can still be read.")] }),
  async each(it) { const r = await run("repair", { bytes: it.bytes }); return { ...r, note: r.lost.length ? `Saved ${count(r.pages, "page")}. ${r.lost.length > 1 ? "Pages" : "Page"} ${writePages(r.lost.map((p) => p - 1))} couldn't be recovered.` : r.repaired ? `The file was damaged. All ${count(r.pages, "page")} came back.` : `No damage found. ${count(r.pages, "page")}.` }; } });

const ocr = batch({ verb: "Read the text", tail: "text", ext: (a) => a.out,
  options: () => { const o = { eng: true, ind: true, only: true, out: "pdf" }; return { nodes: [h("fieldset", null, h("legend", null, "Languages in the scan"), check("English", true, (v) => { o.eng = v; }), check("Indonesian", true, (v) => { o.ind = v; })), choice("Save as", [["pdf", "Searchable PDF", "Looks the same, text can be selected"], ["txt", "Plain text"]], "pdf", (v) => { o.out = v; }), check("Skip pages that already have text", true, (v) => { o.only = v; })], args: () => o.eng || o.ind ? { ...o } : oops("Choose at least one language.") }; },
  async each(it, a, text) {
    const list = [a.ind && "ind", a.eng && "eng"].filter(Boolean), has = await run("hasText", { id: it.doc.id }), n = it.doc.pages.length, pages = {}, out = []; let words = 0, low = 0, done = 0;
    const todo = allOf(it.doc).filter((p) => !(a.only && has[p])), w0 = (t) => text?.(t);
    for (const p of allOf(it.doc)) {
      if (!todo.includes(p)) { if (a.out === "txt") out[p] = (await run("text", { id: it.doc.id, page: p })).text || ""; continue; }
      w0(`Reading page ${p + 1} of ${n}`);
      const g = await run("pagePng", { id: it.doc.id, page: p, dpi: 230 }), ws = await readText({ png: g.bytes, dpi: g.scale * 72 }, list, (k) => w0(`Loading the text reader ${Math.min(99, Math.round(k * 100))}%`));
      pages[p] = ws; words += ws.length; low += ws.filter((q) => q.conf < 60).length; done++;
      const lines = []; let last = null; for (const q of ws) { if (q.line !== last && String(q.line) !== String(last)) { lines.push([]); last = q.line; } lines[lines.length - 1].push(q.t); } out[p] = lines.map((l) => l.join(" ")).join("\n");
    }
    if (!done) { if (a.out === "txt") return { bytes: new TextEncoder().encode(out.join("\n\n")), note: "Every page already had text." }; throw new Fault({ code: "none", message: "Every page here already has text. Untick “Skip pages that already have text” to read them anyway." }); }
    const note = words ? `${count(words, "word")} read on ${count(done, "page")}.${low > words * 0.15 ? " Some were hard to read, so check the result." : ""}` : "No readable text was found.";
    return a.out === "txt" ? { bytes: new TextEncoder().encode(out.join("\n\n")), note } : { ...(await run("addText", { id: it.doc.id, pages })), note };
  } });

/* ---------- to PDF ---------- */

const pagesNote = (r) => ({ ...r, note: `${count(r.pages, "page")}.`, warn: r.missing?.length ? `Some symbols (${r.missing.slice(0, 5).join(" ")}) had no matching font.` : "" });
const office = (kind, method, verb, options, note) => batch({ kind, raw: true, verb, note, options: options || (() => ({ nodes: [h("p", null, "If the document uses a font we don't have, the closest match takes its place.")] })), each: async (it, a) => pagesNote(await run(method, { bytes: it.bytes, ...a, ...(kind === "excel" && /\.csv$/i.test(it.name) ? { csv: true } : {}) })) });
const word2pdf = office("word", "word2pdf", "Convert to PDF");
const ppt2pdf = office("ppt", "ppt2pdf", "Convert to PDF");
const excel2pdf = office("excel", "excel2pdf", "Convert to PDF", () => { const o = { orientation: "auto", fit: "auto", grid: false }; return { nodes: [choice("Paper", [["auto", "Automatic"], ["portrait", "Portrait"], ["landscape", "Landscape"]], "auto", (v) => { o.orientation = v; }, ".inline"), choice("Wide sheets", [["auto", "Split over pages", "Keeps text readable"], ["width", "Fit on one page wide"]], "auto", (v) => { o.fit = v; }), check("Show grid lines", false, (v) => { o.grid = v; })], args: () => o }; });

const jpg2pdf = batch({ kind: "image", verb: "Convert to PDF", order: true,
  options: () => { const o = { size: "A4", margin: 20, one: "yes" }; return { nodes: [choice("Page size", [["A4", "A4"], ["fit", "Same as image"]], "A4", (v) => { o.size = v; }, ".inline"), choice("Margin", [[0, "None"], [20, "Small"], [48, "Wide"]], 20, (v) => { o.margin = v; }, ".inline"), choice("Files", [["yes", "All in one PDF"], ["no", "One PDF each"]], "yes", (v) => { o.one = v; })], args: () => ({ ...o }) }; },
  joined: (a, l) => a.one === "yes" && { method: "imagesToPdf", with: { images: l.map((g) => g.bytes), size: a.size, margin: a.margin }, name: (l.length === 1 ? stem(l[0].name) : "images") + ".pdf", note: (r) => `${count(r.pages, "page")}.` },
  each: (it, a) => run("imagesToPdf", { images: [it.bytes], size: a.size, margin: a.margin }) });

const hex = (v) => { try { const c = document.createElement("canvas").getContext("2d"); if (!c) return null; c.fillStyle = "#010203"; c.fillStyle = v; const x = c.fillStyle; return /^#[0-9a-f]{6}$/i.test(x) && x !== "#010203" ? x : null; } catch { return null; } };
export const pasteHtml = (take) => btn("Paste HTML or Markdown instead", "copy", async () => { const t = await dialog("Paste HTML or Markdown", (end, form) => { const ta = h("textarea", { rows: 12, "data-focus": true, "aria-label": "HTML or Markdown", spellcheck: "false" }); form.addEventListener("submit", () => ta.value.trim() ? end(ta.value) : oops("Paste something first.", { at: ta })); return [ta, h("div.acts", null, h("button.plain", { type: "button", onclick: () => end(null) }, "Cancel"), h("button.go", { type: "submit" }, "Use this"))]; }, ".wide"); if (t) take([new File([t], /<(!doctype|html|body|div|p|h\d|table|ul|ol|span|br)\b/i.test(t) ? "pasted.html" : "pasted.md", { type: "text/plain" })]); }, ".plain");
export const hexColour = hex;
const html2pdf = batch({ kind: "html", raw: true, verb: "Convert to PDF",
  note: "Works with saved .html pages, Markdown and text files. It can't fetch a web address, so save the page first.",
  extra: pasteHtml,
  options: () => { const o = { paper: "a4", size: 11, margin: 56, font: "carlito" }; return { nodes: [choice("Paper", [["a4", "A4"], ["letter", "Letter"]], "a4", (v) => { o.paper = v; }, ".inline"), choice("Text size", [[9.5, "Small"], [11, "Normal"], [13, "Large"]], 11, (v) => { o.size = v; }, ".inline"), choice("Margin", [[28, "Narrow"], [56, "Normal"], [84, "Wide"]], 56, (v) => { o.margin = v; }, ".inline"), field("Font", select([["carlito", "Calibri style"], ["sans", "Arial style"], ["serif", "Times style"]], "carlito", (v) => { o.font = v; }))], args: () => o }; },
  async each(it, a) {
    const t = new TextDecoder().decode(it.bytes);
    if (/\.(md|markdown)$/i.test(it.name)) return pagesNote(await run("md2pdf", { text: t, ...a }));
    if (/\.txt$/i.test(it.name)) return pagesNote(await run("blocks2pdf", { blocks: t.split(/\r?\n/).map((x) => ({ type: "p", runs: [{ text: x || " " }] })), ...a }));
    const b = htmlBlocks(t, hex); if (!b.blocks.length) throw new Fault({ code: "none", message: "There's no text to convert in this file." });
    const r = pagesNote(await run("blocks2pdf", { blocks: b.blocks, title: b.title, ...a })); if (b.lost) r.warn = `${count(b.lost, "picture")} from the web left out.`; return r;
  } });

/* scan: photos with four draggable corners */
const FULL = [[0, 0], [1, 0], [1, 1], [0, 1]], whole = (c) => c.every((p, i) => p[0] === FULL[i][0] && p[1] === FULL[i][1]);
const outline = (c, W, H) => { const d = `M${c.map((p) => `${p[0] * W} ${p[1] * H}`).join("L")}z`; return [s("path", { d: `M0 0H${W}V${H}H0z${d}`, "fill-rule": "evenodd", class: "shade" }), s("path", { d, class: "edge" })]; };
async function findPaper(it) {
  const im = new Image(); im.src = it.url; await im.decode(); const k = Math.min(1, 320 / Math.max(it.w, it.h)), c = h("canvas"); c.width = Math.round(it.w * k); c.height = Math.round(it.h * k);
  c.getContext("2d", { willReadFrequently: true }).drawImage(im, 0, 0, c.width, c.height); return paperCorners(pixelsOf(c));
}
async function cornersDialog(it) {
  let c = (it.corners || FULL).map((p) => [...p]), d = null;
  return dialog("Match the corners of the paper", (end, form) => {
    const k = Math.min(1, 640 / it.w, (window.innerWidth - 80) / it.w, Math.max(240, window.innerHeight * 0.6) / it.h), W = it.w * k, H = it.h * k, svg = s("svg", { class: "corners", role: "group", "aria-label": "Corners of the paper", viewBox: `0 0 ${W} ${H}` });
    const draw = () => svg.replaceChildren(...outline(c, W, H), ...c.map((p, i) => s("circle", { cx: p[0] * W, cy: p[1] * H, r: 13, tabindex: 0, role: "button", "aria-label": `${["Top left", "Top right", "Bottom right", "Bottom left"][i]} corner. Arrow keys move it.`, "data-i": i })));
    const at = (e) => { const r = svg.getBoundingClientRect(); return [Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)), Math.max(0, Math.min(1, (e.clientY - r.top) / r.height))]; };
    svg.addEventListener("pointerdown", (e) => { e.preventDefault(); svg.setPointerCapture?.(e.pointerId); const p = at(e); d = c.reduce((b, q, i) => { const m = Math.hypot((q[0] - p[0]) * W, (q[1] - p[1]) * H); return m < b[0] ? [m, i] : b; }, [1e9, 0])[1]; c[d] = p; draw(); });
    svg.addEventListener("pointermove", (e) => { if (d !== null) { c[d] = at(e); draw(); } });
    for (const t of ["pointerup", "pointercancel"]) svg.addEventListener(t, () => { d = null; });
    svg.addEventListener("keydown", (e) => { const i = e.target.dataset?.i, v = { ArrowLeft: [-0.01, 0], ArrowRight: [0.01, 0], ArrowUp: [0, -0.01], ArrowDown: [0, 0.01] }[e.key]; if (i && v) { e.preventDefault(); c[i] = c[i].map((q, j) => Math.max(0, Math.min(1, q + v[j]))); draw(); svg.querySelector(`[data-i="${i}"]`).focus(); } });
    form.addEventListener("submit", () => end(c)); draw();
    return [h("div.photo", { style: { width: W + "px", "aspect-ratio": `${W} / ${H}` } }, h("img", { src: it.url, alt: "" }), svg), h("div.acts", null, btn("Whole photo", null, () => { c = FULL.map((p) => [...p]); draw(); }, ".plain"), h("span.gap"), h("button.plain", { type: "button", onclick: () => end(null) }, "Cancel"), h("button.go", { type: "submit", "data-focus": true }, "Done"))];
  }, ".wide");
}
const scan2pdf = batch({ kind: "image", verb: "Make the PDF", order: true,
  note: "On a phone, choosing images also offers the camera.",
  open: async (file) => { const it = { file, ...(await openImage(file)) }; it.corners = await findPaper(it).catch((e) => { console.warn(e); return null; }); return it; },
  options: ({ redraw }) => { const o = { look: "color", size: "A4" }; return { redraw, nodes: [h("p", null, "The edges of the paper are found for you. If a photo looks wrong, fix its corners."), choice("Clean up", [["color", "Colour", "Removes shadows, keeps colour"], ["gray", "Grey"], ["bw", "Black and white", "Best for plain text"], ["photo", "Leave as it is"]], "color", (v) => { o.look = v; }), choice("Page size", [["A4", "A4"], ["fit", "Same as paper"]], "A4", (v) => { o.size = v; }, ".inline")], args: () => o }; },
  look(pic, it, opt) {
    if (it.corners) pic.replaceChildren(s("svg", { class: "found", viewBox: `0 0 ${it.w} ${it.h}`, role: "img", "aria-label": "The part that is kept" }, s("image", { href: it.url, width: it.w, height: it.h }), ...outline(it.corners, it.w, it.h)));
    pic.append(btn(it.corners ? "Fix corners" : "Set corners", "crop", async () => { const c = await cornersDialog(it); if (c) { it.corners = whole(c) ? null : c; opt.redraw(); } }, ".chip"));
  },
  joined: (a, l) => ({ method: "scan", with: { size: a.size, shots: l.map((i) => ({ bytes: i.bytes, corners: i.corners || undefined, look: a.look })) }, name: "scan.pdf", note: (r) => `${count(r.pages, "page")}.` }) });

/* ---------- from PDF ---------- */

const pdf2word = batch({ verb: "Convert to Word", ext: "docx", options: () => ({ nodes: [h("p", null, "Text, tables and pictures become editable. Complicated layouts can shift, so give the result a quick look.")] }), each: (it) => run("pdf2word", { id: it.doc.id }) });
const pdf2ppt = batch({ verb: "Convert to PowerPoint", ext: "pptx", options: () => ({ nodes: [h("p", null, "Each page becomes a slide. The text is editable, and drawings stay as a picture behind it.")] }), each: (it) => run("pdf2ppt", { id: it.doc.id }) });
const pdf2excel = batch({ verb: "Convert to Excel", ext: "xlsx", options: () => { const o = { mode: "tables" }; return { nodes: [choice("What to export", [["tables", "Tables only", "One sheet per table"], ["pages", "Everything", "One sheet per page"], ["one", "Everything on one sheet"]], "tables", (v) => { o.mode = v; })], args: () => o }; }, each: async (it, a) => { const r = await run("pdf2excel", { id: it.doc.id, ...a }); return { ...r, note: a.mode === "tables" ? `${count(r.tables, "table")} found.` : "" }; } });
const pdf2md = batch({ verb: "Convert", ext: (a) => a.plain ? "txt" : "md", options: () => { const o = { plain: false }; return { nodes: [choice("Format", [[false, "Markdown", "Keeps headings, lists and tables"], [true, "Plain text"]], false, (v) => { o.plain = v; })], args: () => o }; }, each: (it, a) => run("pdf2md", { id: it.doc.id, plain: a.plain }) });
const pdf2jpg = single({ verb: "Make images", build(doc) {
  const pp = pagePick(doc, true), name = stem(doc.name); let mode = "pages", dpi = 150; const q = choice("Quality", [[100, "Light"], [150, "Normal"], [300, "Sharp"]], 150, (v) => { dpi = v; }, ".inline");
  return { stage: pp.grid, options: [choice("What to save", [["pages", "Pages as JPG"], ["pictures", "Pictures inside the PDF"]], mode, (v) => { mode = v; pp.input.hidden = q.hidden = v !== "pages"; pp.grid.classList.toggle("dim", v !== "pages"); }), pp.input, q], args() {
    if (mode === "pictures") return { method: "pictures", with: {}, name: (r) => r.count === 1 ? `${name}-${r.name}` : `${name}-pictures.zip`, note: (r) => r.count === 1 ? "1 picture." : `${r.count} pictures in one ZIP.` };
    const p = pp.get(); if (!p) return null; const names = p.map((i) => `${name}-${String(i + 1).padStart(String(doc.pages.length).length, "0")}.jpg`);
    return { busy: "Making images", method: "toJpg", with: { pages: p, dpi, names }, name: p.length === 1 ? names[0] : `${name}-jpg.zip`, note: (r) => [p.length === 1 ? "1 image." : `${p.length} images in one ZIP.`, r.reduced && "The pages are huge, so sharpness was lowered a little."].filter(Boolean).join(" ") };
  } };
} });

/* ---------- edit ---------- */

// Live preview: the engine applies the tool to the page on screen.
function live(doc, tool, options) {
  const b = board(doc, { mini: true, paintWith: async (c, page, k) => { const p = doc.pages[page], max = Math.sqrt(6e6 / (p.w * p.h)); paint(c, await run("preview", { id: doc.id, page, tool, options: options(), scale: Math.min(k, max) })); } }); let t; b.el.classList.add("preview");
  return { b, soon: () => { clearTimeout(t); t = setTimeout(() => b.paint().catch((e) => console.warn(e)), 160); } };
}
const watermark = single({ verb: "Add watermark", build(doc) {
  const o = { text: "DRAFT", layout: "diagonal", alpha: 0.2, color: "#6b7080", scale: 1, font: "sans" }, v = live(doc, "watermark", () => ({ ...o, text: o.text.trim() || " " })), set = (k) => (x) => { o[k] = x; v.soon(); };
  const t = h("input", { type: "text", value: o.text, maxlength: 60, oninput: () => set("text")(t.value) });
  return { stage: v.b.el, shown: () => v.b.open(), options: [field("Text", t), choice("Layout", [["diagonal", "Diagonal"], ["flat", "Straight"], ["tile", "Repeat"]], o.layout, set("layout"), ".inline"), choice("Size", [[0.6, "Small"], [1, "Medium"], [1.35, "Large"]], 1, set("scale"), ".inline"), choice("Strength", [[0.1, "Light"], [0.2, "Medium"], [0.4, "Strong"]], 0.2, set("alpha"), ".inline"), field("Font", select([["sans", "Arial style"], ["serif", "Times style"], ["carlito", "Calibri style"]], "sans", set("font"))), swatches("Colour", o.color, set("color"))],
    args: () => o.text.trim() ? { method: "watermark", with: { ...o, text: o.text.trim(), pages: allOf(doc) }, name: `${stem(doc.name)}-watermark.pdf`, note: (r) => r.missing.length ? `These symbols aren't supported: ${r.missing.join(" ")}` : `${count(r.pages, "page")}.` } : oops("Type the watermark text first.", { at: t }) };
} });
const pagenum = single({ verb: "Add page numbers", build(doc) {
  const o = { format: "{n}", pos: "bottom-center", color: "#17171a", size: 11, font: "sans", from: 1, start: 1 }, v = live(doc, "pagenum", () => ({ ...o })), set = (k) => (x) => { o[k] = x; v.soon(); };
  const spot = h("div.spots", { role: "radiogroup", "aria-label": "Position" }), nm = uid(); for (const y of ["top", "bottom"]) for (const x of ["left", "center", "right"]) { const i = h("input.sr", { type: "radio", name: nm, "aria-label": `${y} ${x}`, onchange: () => set("pos")(`${y}-${x}`) }); i.checked = o.pos === `${y}-${x}`; spot.append(h("label", { title: `${y} ${x}` }, i, h("span"))); }
  const from = number(1, 1, doc.pages.length, (x) => +x >= 1 && set("from")(+x)), start = number(1, 0, 99999, (x) => x !== "" && set("start")(+x));
  return { stage: v.b.el, shown: () => v.b.open(), options: [h("div.field", null, h("b", null, "Position"), spot), field("Style", select([["{n}", "1"], ["- {n} -", "- 1 -"], ["Page {n}", "Page 1"], ["{n} / {total}", "1 / 10"], ["Page {n} of {total}", "Page 1 of 10"]], o.format, set("format"))), h("div.row.two", null, field("First page to number", from), field("Start at", start)), h("div.row.two", null, field("Font", select([["sans", "Arial style"], ["serif", "Times style"], ["carlito", "Calibri style"]], "sans", set("font"))), field("Size", select([[9, "Small"], [11, "Medium"], [14, "Large"]], 11, (x) => set("size")(+x)))), swatches("Colour", o.color, set("color"))],
    args() { if (!(o.from >= 1 && o.from <= doc.pages.length)) return oops(`The first page must be between 1 and ${doc.pages.length}.`, { at: from }); return { method: "number", with: { ...o, margin: 28, pages: allOf(doc).slice(o.from - 1) }, name: `${stem(doc.name)}-numbered.pdf`, note: (r) => `${count(r.pages, "page")}.` }; } };
} });

const crop = single({ verb: "Crop PDF", build(doc) {
  const b = board(doc, { onpage: show }), per = {}, MM = 25.4 / 72; let all = null, scope = "all";
  const cur = () => scope === "all" ? all : per[b.page], tell = h("p", { role: "status" }), m = ["Left, mm", "Top, mm", "Right, mm", "Bottom, mm"].map((t, i) => { const inp = number(0, 0, 2000, (v) => { const S = b.size, x = cur() ? [...cur().box] : [0, 0, S.w, S.h], q = Math.max(0, +v || 0) / MM; x[i] = i < 2 ? q : (i === 2 ? S.w : S.h) - q; if (x[2] - x[0] > 20 && x[3] - x[1] > 20) { put(x); bx.draw(); sync(); } }); return [t, inp]; });
  const list = []; const put = (x) => { const o = list[0] || {}; o.box = x; o.label = "Crop area"; list[0] = o; if (scope === "all") all = { box: x, w: b.size.w, h: b.size.h }; else per[b.page] = { box: x }; };
  const render = (o) => { const S = b.size, x = o.box; return [s("path", { class: "shade", "fill-rule": "evenodd", d: `M0 0H${S.w}V${S.h}H0zM${x[0]} ${x[1]}H${x[2]}V${x[3]}H${x[0]}z` }), s("rect", { class: "edge", x: x[0], y: x[1], width: x[2] - x[0], height: x[3] - x[1] })]; };
  const bx = boxes(b, { min: 20, make: () => { list.length = 0; return {}; }, render, changed: () => { if (list.length) { put(list[list.length - 1].box); list.length = 1; sync(); } else { if (scope === "all") all = null; else delete per[b.page]; sync(); } } });
  function sync() { const S = b.size, x = cur()?.box || [0, 0, S.w, S.h]; [x[0], x[1], S.w - x[2], S.h - x[3]].forEach((v, i) => { if (document.activeElement !== m[i][1]) m[i][1].value = String(Math.round(v * MM)); }); tell.textContent = cur() ? `Keeps ${Math.round((x[2] - x[0]) * MM)} × ${Math.round((x[3] - x[1]) * MM)} mm.` : "Drag on the page to mark what to keep, or type how much to cut from each side."; }
  function show() { list.length = 0; const c = scope === "all" ? all && scaled(all, b.size) : per[b.page]; if (c) list.push({ box: [...c.box], label: "Crop area" }); bx.use(list); sync(); }
  const scaled = (a, S) => ({ box: [Math.min(a.box[0], S.w - 20), Math.min(a.box[1], S.h - 20), Math.max(40, S.w - (a.w - a.box[2])), Math.max(40, S.h - (a.h - a.box[3]))] });
  return { stage: b.el, shown: () => b.open(), options: [tell, h("div.row.two", null, m.slice(0, 2).map(([t, i]) => field(t, i))), h("div.row.two", null, m.slice(2).map(([t, i]) => field(t, i))), choice("Apply to", [["all", "Every page"], ["one", "Pages I crop one by one"]], "all", (v) => { scope = v; show(); }), btn("Clear", null, () => { if (scope === "all") all = null; else delete per[b.page]; show(); }, ".plain")],
    args() { const bs = {}; if (scope === "all") { if (all) doc.pages.forEach((p, i) => { bs[i] = scaled(all, p).box; }); } else for (const k in per) bs[k] = per[k].box; if (!Object.keys(bs).length) return oops("Drag on the page to mark what to keep first."); return { method: "crop", with: { boxes: bs }, name: `${stem(doc.name)}-cropped.pdf`, note: () => `${count(Object.keys(bs).length, "page")} cropped.` }; } };
} });

const redact = single({ verb: "Redact PDF", build(doc) {
  const marks = {}, b = board(doc, { onpage: show }), tell = h("p", { role: "status" }), total = () => Object.values(marks).reduce((a, l) => a + l.length, 0);
  const bx = boxes(b, { min: 4, make: () => ({ label: "Redaction" }), render: (o) => [s("rect", { class: "ink", x: o.box[0], y: o.box[1], width: o.box[2] - o.box[0], height: o.box[3] - o.box[1] })], changed: sync });
  function show() { bx.use(marks[b.page] ??= []); sync(); }
  function sync() { const n = total(); const on = Object.keys(marks).filter((p) => marks[p].length).map(Number); tell.textContent = n ? `${count(n, "area")} marked on ${on.length > 1 ? "pages" : "page"} ${writePages(on)}.` : "Drag over anything that should be removed for good."; rm.disabled = !bx.pick; none.disabled = !n; }
  const q = h("input", { type: "search", placeholder: "Name, number, phrase" }), rm = btn("Unmark selected", null, () => bx.pick && bx.drop(bx.pick), ".plain"), none = btn("Unmark all", null, () => { for (const p in marks) marks[p] = []; show(); }, ".plain");
  const find = async () => { const t = q.value.trim(); if (!t) return oops("Type what to look for.", { at: q }); await busy("Searching", async () => { const r = await run("find", { id: doc.id, text: t }); if (!r.count) return oops(`No matches for “${t}”. Text in scanned pages can't be found, so mark that by hand.`); for (const p in r.hits) { const l = marks[p] ??= []; for (const x of r.hits[p]) if (!l.some((o) => o.box.every((v, i) => Math.abs(v - x[i]) < 1))) l.push({ box: x, label: "Redaction" }); } const first = Math.min(...Object.keys(r.hits).map(Number)); if (!r.hits[b.page]) await b.go(first); else show(); say(`${count(r.count, "match", "matches")} marked.`); sync(); }); };
  q.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); find(); } });
  return { stage: b.el, shown: () => b.open(), options: [tell, field("Find and mark text", q), btn("Mark all matches", "search", find, ".plain"), h("div.row.two", null, rm, none), h("p.warnbox", null, "What you mark is deleted from the file, not just covered. It can't be brought back from the new copy.")],
    args() { if (!total()) return oops("Mark at least one area first."); const o = {}; for (const p in marks) if (marks[p].length) o[p] = marks[p].map((x) => x.box); return { method: "redact", with: { boxes: o }, name: `${stem(doc.name)}-redacted.pdf`, note: (r) => `${count(total(), "area")} removed, along with the title and author details.${r.fields ? " Form fields are now normal page content." : ""} Check the new copy before you send it.` }; } };
} });

const forms = single({ verb: "Save form", build(doc) {
  const vals = {}, adds = {}, cache = {}, b = board(doc, { onpage: show }); let adding = null, flat = false; b.layer.classList.add("soft");
  const tell = h("p", { role: "status" }), panel = h("div.fieldset"), kinds = [["text", "Text box", "field", [160, 20]], ["checkbox", "Checkbox", "tick", [14, 14]], ["dropdown", "Dropdown", "drop", [140, 20]]];
  const bx = boxes(b, { min: 8, make: () => adding && { type: adding, name: "", options: ["Option 1", "Option 2"], label: adding, tap: (x) => { const z = kinds.find((k) => k[0] === adding)[3]; return [x[0], x[1], x[0] + z[0], x[1] + z[1]]; } }, render: (o) => [s("rect", { class: "newfield", x: o.box[0], y: o.box[1], width: o.box[2] - o.box[0], height: o.box[3] - o.box[1] })], changed: (w) => { if (w === "move" && adding) pickKind(null); side(); } });
  const tools = h("div.row.three", null, kinds.map(([k, n, i]) => { const x = btn(n, i, () => pickKind(adding === k ? null : k), ".plain.stack"); x.dataset.k = k; return x; }));
  function pickKind(k) { adding = k; for (const x of tools.children) x.setAttribute("aria-pressed", String(x.dataset.k === k)); b.layer.classList.toggle("adding", !!k); if (k) { bx.pick = null; tell.textContent = "Click or drag on the page to place it."; } else count0(); }
  const count0 = () => { const f = cache[b.page]?.length || 0; tell.textContent = f ? `${count(f, "field")} on this page. Fill them right on the page.` : "No fields on this page. Add some below."; };
  async function show() { const p = b.page; bx.use(adds[p] ??= []); if (!cache[p]) cache[p] = await busy("Reading the form", () => run("fields", { id: doc.id, page: p })) || []; if (p === b.page) { overlay(); if (!adding) count0(); side(); } }
  function overlay() {
    const v = vals[b.page] ??= {};
    b.extra.replaceChildren(...cache[b.page].map((f) => {
      const z = b.zoom, x = f.box, st = { left: x[0] * z + "px", top: x[1] * z + "px", width: (x[2] - x[0]) * z + "px", height: (x[3] - x[1]) * z + "px", "font-size": Math.max(8, Math.min(14 * z, (x[3] - x[1]) * z * (f.multi ? 0.3 : 0.62))) + "px" }, now = v[f.i] ?? f.value, a = { "aria-label": f.name || f.type, disabled: f.ro, style: st };
      if (f.type === "text") return h(f.multi ? "textarea" : "input", { ...a, type: f.multi ? undefined : "text", maxlength: f.max || undefined, value: f.multi ? undefined : now || "", oninput: (e) => { v[f.i] = e.target.value; } }, f.multi ? now || "" : null);
      if (f.type === "check" || f.type === "radio") { const c = h("input", { ...a, type: f.type === "radio" ? "radio" : "checkbox", onchange: () => { if (f.type === "radio" && c.checked) for (const g of cache[b.page]) if (g !== f && g.type === "radio" && g.name === f.name) v[g.i] = false; v[f.i] = c.checked; if (f.type === "radio") overlay(); } }); c.checked = !!now; return c; }
      if (f.type === "choice") return h("select", { ...a, onchange: (e) => { v[f.i] = e.target.value; } }, [...new Set(["", now || "", ...(f.options || [])])].map((t) => h("option", { value: t, selected: t === (now || "") }, t)));
      return null;
    }).filter(Boolean));
  }
  function side() {
    const o = bx.pick; if (!o) return panel.replaceChildren(); const nm = h("input", { type: "text", value: o.name, placeholder: "Full name", oninput: () => { o.name = nm.value; } }), op = h("textarea", { rows: 4, oninput: () => { o.options = op.value.split("\n").map((t) => t.trim()).filter(Boolean); } }, o.options.join("\n"));
    panel.replaceChildren(field("Field name", nm), o.type === "dropdown" ? field("Choices, one per line", op) : "", btn("Remove this field", "trash", () => bx.drop(o), ".plain"));
  }
  const lay = b.onlay; const wrap = () => { lay(); if (cache[b.page]) overlay(); }; Object.defineProperty(b, "onlay", { get: () => wrap, set() {}, configurable: true });
  return { stage: b.el, shown: () => b.open(), options: [tell, h("div.field", null, h("b", null, "Add a field"), tools), panel, check("Lock the answers in", false, (v) => { flat = v; }), h("small.hint", null, "Locked answers become normal page text and can't be edited later.")],
    args() { const add = {}; for (const p in adds) if (adds[p].length) add[p] = adds[p].map(({ type, name, options, box }) => ({ type, name, options, box })); const n = Object.values(add).flat().length, filled = Object.values(vals).reduce((a, v) => a + Object.keys(v).length, 0); if (!n && !filled && !flat) return oops("Fill in a field or add one first."); return { method: "fillForm", with: { values: vals, add, flatten: flat }, name: `${stem(doc.name)}-form.pdf`, note: () => [filled && `${count(filled, "answer")} saved.`, n && `${count(n, "new field")}.`].filter(Boolean).join(" ") }; } };
} });

/* ---------- security ---------- */

const protect = batch({ verb: "Protect PDF", tail: "protected",
  options: () => { const a = h("input", { type: "password", autocomplete: "new-password" }), b = h("input", { type: "password", autocomplete: "new-password" }); return { nodes: [field("Password", a), field("Type it again", b), check("Show password", false, (v) => { a.type = b.type = v ? "text" : "password"; }), h("p.warnbox", null, "Keep it somewhere safe. Without it, the PDF can't be opened.")], args() { if (!a.value) return oops("Type a password first.", { at: a }); if (a.value !== b.value) return oops("The two passwords don't match.", { at: b }); return { password: a.value }; } }; },
  each: async (it, a) => ({ ...(await run("lock", { id: it.doc.id, password: a.password })), note: "Locked with AES-256." }) });
const unlock = batch({ verb: "Unlock PDF", tail: "unlocked", note: "You need to know the password. This doesn't crack locked files.",
  options: () => { const told = h("p", { role: "status" }); return { nodes: [told], update(l) { const n = l.filter((i) => !i.doc.encrypted); told.textContent = !n.length ? "Saves a copy that opens without a password." : `${n.length === 1 ? n[0].name + " isn't" : `${n.length} of these files aren't`} locked, so there's nothing to remove${n.length < l.length ? " there" : ""}.`; } }; }, each: async (it) => { if (!it.doc.encrypted) throw new Fault({ code: "none", message: "This PDF isn't locked, so there's nothing to remove." }); return { ...(await run("unlock", { id: it.doc.id })), note: "Opens without a password now." }; } });

function compare(app, key) {
  let docs = [null, null], bs = [];
  const f = frame(app, key, { multiple: true, note: "Choose both versions. The one saved earlier counts as the old one, and you can swap them.", onfiles: take });
  f.reset = () => { docs.forEach(shut); docs = [null, null]; };
  async function take(files) {
    if (files.length > 2) say("Two files at a time, so the first two are compared.");
    if (files.length > 1) { f.reset(); files = files.slice(0, 2).sort((a, b) => a.lastModified - b.lastModified); }
    for (const file of files) { const d = await busy(`Opening ${file.name}`, () => openPdf(file), { stop: true }); if (!d) continue; const i = docs[0] ? 1 : 0; if (docs[i]) shut(docs[i]); docs[i] = d; }
    if (docs[0]) work();
  }
  async function work() {
    if (!docs[1]) { const pk = picker({ kind: "pdf", onfiles: take, id: "second-" + key }); f.stage.replaceChildren(h("div.cards", null, h("figure.card", null, h("div.pic", null, thumb(docs[0], 0, 420)), h("figcaption", null, h("b", null, docs[0].name), h("small", null, "Old version"))), h("label.card.more", null, pk.inp, icon("plus"), h("b", null, "Add the new version")))); f.panel([h("p", null, "Add the second PDF to see what changed.")], "Compare", () => oops("Add the second PDF first.")); return; }
    const r = await busy("Comparing", () => run("compare", { a: docs[0].id, b: docs[1].id }), { stop: true }); if (!r) return;
    const maps = [["gone", r.gone], ["came", r.added]], n = r.changes.length;
    bs = docs.map((d, k) => { const b = board(d, { tall: true, onpage: (p) => b.layer.replaceChildren(...(maps[k][1][p] || []).map((x) => s("rect", { class: maps[k][0], x: x[0] - 1, y: x[1] - 1, width: x[2] - x[0] + 2, height: x[3] - x[1] + 2, rx: 1 }))) }); return b; });
    f.stage.replaceChildren(h("div.pair", null, docs.map((d, k) => h("section", null, h("h2", null, k ? "New" : "Old", h("small", null, d.name)), bs[k].el))));
    const list = h("ol.changes", null, r.changes.slice(0, 300).map((c, i) => h("li", null, h("button", { type: "button", onclick: () => go(i) }, c.was && h("del", null, c.was.slice(0, 160)), c.now && h("ins", null, c.now.slice(0, 160)), h("small", null, `Page ${c.pb + 1}`)))));
    const go = (i) => { [...list.children].forEach((x, k) => x.firstChild.setAttribute("aria-current", String(k === i))); return Promise.all([bs[0].go(r.changes[i].pa), bs[1].go(r.changes[i].pb)]); };
    f.panel([h("p.count", null, n ? count(n, "change") : "No changes in the text"), n ? list : h("p", null, "Only text is compared. Pictures and layout can still differ."), n > 300 && h("small.hint", null, "Showing the first 300."), btn("Swap old and new", null, () => { docs.reverse(); work(); }, ".plain")], "Compare other files", f.fresh);
    await Promise.all(bs.map((b) => b.open())); if (n) go(0);
  }
  f.show("start");
  return { el: f.el, take, drop: f.picker.take, hand: (l) => { f.reset(); return take(l); } };
}

export const TOOLS = { merge, split, organize, rotate, compress, repair, ocr, word2pdf, ppt2pdf, excel2pdf, jpg2pdf, html2pdf, scan2pdf, pdf2word, pdf2ppt, pdf2excel, pdf2jpg, pdf2md, watermark, pagenum, crop, redact, forms, protect, unlock, compare };
