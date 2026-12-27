// The picture tools. The pixel work happens in img.js and ai.js; these are the screens.
import { h, icon, btn, say, oops, sizeOf, stem, count, run, busy, picker, field, select, number, choice, check, swatches, uid, toFile, readText, Fault, openPdf, shut } from "./kit.js";
import { frame, batch, pasteHtml, hexColour } from "./tools-ui.js";
import { board, boxes, s } from "./board.js";
import { htmlBlocks } from "./html-in.js";
import { pix, openPic, picture, show, read, cutout, faces, enlarge, letters, fontCss, wordPixels, FACES } from "./image-kit.js";
import * as P from "./pixels.js";

const open = async (file, text) => { const it = await openPic(file, text); it.art = picture(P.fitIn(it.pre, 480)); return it; };
const TYPES = [["keep", "Same as the original"], ["jpg", "JPG"], ["png", "PNG"], ["webp", "WebP"]];
const typeField = (o) => field("Save as", select(TYPES, "keep", (v) => { o.type = v; }));
const name = (it, tail, ext) => `${stem(it.name)}${tail ? "-" + tail : ""}.${ext}`;
const outOf = (it, type, more) => ({ type: type === "keep" && it.type === "other" ? (it.alpha ? "png" : "jpg") : type, quality: 90, ...more });
const px = (r) => `${r.w} × ${r.h} px.`;
const pics = (o) => batch({ kind: "image", open, ...o });
const make = (it, ops, type, more) => pix("make", { bytes: it.bytes, ops, out: outOf(it, type, more) });
const done = (it, tail, r, note) => ({ bytes: r.bytes, was: it.size, ext: r.ext, name: name(it, tail, r.ext), note });

/* ---------- size ---------- */

const imgresize = pics({ verb: "Resize", options({ items }) {
  const o = { by: "px", w: 0, h: 0, lock: true, percent: 50, only: false, type: "keep", side: "w" }, one = () => items[0], W = number("", 1, 20000, (v) => { o.w = +v; o.side = "w"; pair(); }), H = number("", 1, 20000, (v) => { o.h = +v; o.side = "h"; pair(); });
  const pair = () => { if (!o.lock || !one()) return; if (o.side === "w") { o.h = o.w ? Math.max(1, Math.round(o.w * one().h / one().w)) : 0; H.value = o.h || ""; } else { o.w = o.h ? Math.max(1, Math.round(o.h * one().w / one().h)) : 0; W.value = o.w || ""; } };
  const pc = number(50, 1, 800, (v) => { o.percent = +v; tell(); }), told = h("p", { role: "status" }), tell = () => { const i = one(); told.textContent = i && o.percent > 0 ? `${i.name}: ${i.w} × ${i.h} becomes ${Math.round(i.w * o.percent / 100)} × ${Math.round(i.h * o.percent / 100)} px.` : ""; };
  const panes = { px: h("div.field", null, h("div.row.two", null, field("Width, px", W), field("Height, px", H)), check("Keep the proportions", true, (v) => { o.lock = v; pair(); }), h("div.field", null, h("b", null, "Common sizes"), h("div.row", null, [[1080, 1080], [1080, 1350], [1920, 1080], [1280, 720], [800, 600]].map(([a, b]) => btn(`${a} × ${b}`, null, () => { o.box = [a, b]; o.lock = true; const i = one(), k = Math.min(a / i.w, b / i.h); o.w = Math.round(i.w * k); o.h = Math.round(i.h * k); o.side = i.w / i.h > a / b ? "w" : "h"; W.value = o.w; H.value = o.h; }, ".plain"))), h("small", null, "The picture is fitted inside, never stretched."))), pc: h("div.field", null, choice("Quick picks", [[25, "25%"], [50, "50%"], [75, "75%"], [200, "200%"]], 50, (v) => { o.percent = v; pc.value = v; tell(); }, ".inline"), field("Percent of the original", pc), told) };
  const tab = (v) => { o.by = v; for (const k in panes) panes[k].hidden = k !== v; tell(); }; tab("px");
  return { nodes: [choice("Resize by", [["px", "Pixels"], ["pc", "Percent"]], "px", tab, ".inline"), panes.px, panes.pc, check("Leave smaller pictures as they are", false, (v) => { o.only = v; }), typeField(o)],
    update() { if (!o.w && !o.h && one()) { o.w = one().w; W.value = o.w; pair(); } tell(); },
    args() { if (o.by === "pc") return o.percent >= 1 && o.percent <= 800 ? { op: { op: "resize", percent: o.percent }, type: o.type } : oops("Type a percentage between 1 and 800.", { at: pc }); if (!(o.w > 0 && o.h > 0)) return oops("Type the size you want.", { at: o.w > 0 ? H : W }); const op = !o.lock ? { w: o.w, h: o.h } : o.side === "w" ? { w: o.w } : { h: o.h }; if (Math.max(o.w, o.h) > 16000) return oops("The longest side can be 16,000 px at most.", { at: o.w > o.h ? W : H }); return { op: { op: "resize", ...op, only: o.only }, type: o.type }; } };
}, each: async (it, a) => { const r = await make(it, [a.op], a.type); return done(it, `${r.w}x${r.h}`, r, px(r)); } });

const LEVEL = { light: { quality: 85, colours: 0 }, normal: { quality: 74, colours: 256 }, strong: { quality: 52, colours: 96 } };
const thinSvg = (t) => t.replace(/<!--[\s\S]*?-->/g, "").replace(/<(metadata|sodipodi:namedview)[\s\S]*?<\/\1>|<sodipodi:namedview[^>]*\/>/g, "").replace(/\s(inkscape|sodipodi):[\w-]+="[^"]*"/g, "").replace(/(\d+\.\d{3})\d+/g, "$1").replace(/>\s+</g, "><").replace(/\s{2,}/g, " ").trim();
const imgcompress = pics({ verb: "Compress", note: "Also takes out hidden details such as where a photo was taken.", options() {
  const o = { level: "normal", by: "level", kb: 200, type: "keep" }, kb = number(200, 5, 50000, (v) => { o.kb = +v; }), lv = choice("How much", [["light", "Light", "Looks the same, saves a little"], ["normal", "Balanced", "Hard to tell apart, much smaller"], ["strong", "Smallest", "You may notice it when zooming in"]], "normal", (v) => { o.level = v; }), sz = field("Largest size, KB", kb, "Handy for upload forms. The picture shrinks a little if it has to."); sz.hidden = true;
  return { nodes: [choice("Goal", [["level", "Quality"], ["size", "File size"]], "level", (v) => { o.by = v; lv.hidden = v !== "level"; sz.hidden = v !== "size"; }, ".inline"), lv, sz, typeField(o)], args: () => o.by === "size" && !(o.kb >= 5) ? oops("Type a size of at least 5 KB.", { at: kb }) : { ...o } };
}, async each(it, a) {
  if (it.svg && a.type === "keep" && a.by === "level") { const b = new TextEncoder().encode(thinSvg(it.svg)), r = b.length < it.size ? b : new TextEncoder().encode(it.svg); return { bytes: r, was: it.size, ext: "svg", name: name(it, "small", "svg"), note: saved(it.size, r.length) }; }
  const L = LEVEL[a.level], r = a.by === "size" ? await make(it, [], a.type === "keep" && it.type === "png" && !it.alpha ? "jpg" : a.type, { under: a.kb * 1024 - 200, quality: 88 }) : await make(it, [], a.type, { quality: L.quality, colours: L.colours || undefined, smaller: true });
  return done(it, "small", r, [r.same ? "This one was already as small as it gets, so it's unchanged." : saved(it.size, r.bytes.length), r.note].filter(Boolean).join(" "));
}, after(rs) { const a = rs.reduce((t, r) => t + r.was, 0), b = rs.reduce((t, r) => t + r.bytes.length, 0); return b < a ? { big: `${Math.round((1 - b / a) * 100)}% smaller`, ...(rs.length > 1 && { note: `From ${sizeOf(a)} to ${sizeOf(b)}. ${rs.length} files in one ZIP.` }) } : { big: "No change" }; } });
const saved = (a, b) => b < a ? `From ${sizeOf(a)} to ${sizeOf(b)}.` : `${sizeOf(b)}.`;

/* ---------- format ---------- */

const imgconvert = pics({ verb: "Convert", note: "Opens JPG, PNG, WebP, HEIC, GIF, TIFF, SVG, PSD, BMP, AVIF and most camera RAW files.", options() {
  const o = { type: "jpg", quality: 90, back: "#ffffff" }, q = choice("Quality", [[75, "Small file"], [90, "Good"], [97, "Best"]], 90, (v) => { o.quality = v; }, ".inline"), b = swatches("See-through parts become", "#ffffff", (c) => { o.back = c; }, ["#ffffff", "#17171a", "#ffe14a", "#aee3ff"]);
  return { nodes: [choice("Convert to", [["jpg", "JPG", "Photos, works everywhere"], ["png", "PNG", "Screenshots, logos, see-through parts"], ["webp", "WebP", "Small files for websites"], ["gif", "GIF", "Up to 256 colours"]], "jpg", (v) => { o.type = v; q.hidden = v === "png" || v === "gif"; b.hidden = v !== "jpg"; }), q, b], args: () => ({ ...o }) };
}, each: async (it, a) => { const r = await pix("make", { bytes: it.bytes, out: { type: a.type, quality: a.quality, back: a.back } }); return done(it, "", r, [px(r), it.frames > 1 && a.type !== "gif" && "Only the first frame of the animation was kept."].filter(Boolean).join(" ")); } });

const gif = pics({ verb: "Make the GIF", order: true, min: 2, options({ items }) {
  const o = { delay: 500, size: 640, fit: "contain", loop: 0, back: "#ffffff" }; void items;
  return { nodes: [choice("Speed", [[1200, "Slow"], [500, "Normal"], [180, "Fast"]], 500, (v) => { o.delay = v; }, ".inline"), choice("Width", [[320, "320 px"], [480, "480 px"], [640, "640 px"], [960, "960 px"]], 640, (v) => { o.size = v; }, ".inline"), choice("Pictures of different shapes", [["contain", "Show all of it", "Adds space around it"], ["cover", "Fill the frame", "Cuts the edges"]], "contain", (v) => { o.fit = v; }), swatches("Space around", "#ffffff", (c) => { o.back = c; }, ["#ffffff", "#17171a", "#ffe14a", "#ffc2dc", "#aee3ff"]), choice("Play", [[0, "Again and again"], [-1, "Once"]], 0, (v) => { o.loop = v; }, ".inline")], args: () => ({ ...o }) };
}, joined: (a, l) => ({ name: "animation.gif", note: (r) => `${count(l.length, "picture")}, ${r.w} × ${r.h} px.`, async run() { const w = Math.min(a.size, Math.max(...l.map((i) => i.w))), hh = Math.max(2, Math.round(w * l[0].h / l[0].w)), shots = []; for (const i of l) shots.push(await pix("pixels", { bytes: i.bytes, max: Math.max(w, hh) * (a.fit === "cover" ? 2 : 1) })); return pix("gif", { shots, w, h: hh, delay: a.delay, loop: a.loop, back: a.back, fit: a.fit }); } }) });

const html2img = batch({ kind: "html", raw: true, verb: "Make the image", note: "Works with saved .html pages, Markdown and text files. It can't fetch a web address, so save the page first.", extra: pasteHtml,
  options: () => { const o = { type: "png", join: "one", sharp: 150 }; return { nodes: [choice("Format", [["png", "PNG"], ["jpg", "JPG"]], "png", (v) => { o.type = v; }, ".inline"), choice("Long pages", [["one", "One tall image"], ["many", "One image per page"]], "one", (v) => { o.join = v; }), choice("Sharpness", [[110, "Normal"], [150, "Sharp"], [220, "Very sharp"]], 150, (v) => { o.sharp = v; }, ".inline")], args: () => o }; },
  async each(it, a) {
    const t = new TextDecoder().decode(it.bytes), base = { paper: "a4", size: 11, margin: 44, font: "carlito" }; let r;
    if (/\.(md|markdown)$/i.test(it.name)) r = await run("md2pdf", { text: t, ...base }); else { const b = /\.txt$/i.test(it.name) ? { blocks: t.split(/\r?\n/).map((x) => ({ type: "p", runs: [{ text: x || " " }] })) } : htmlBlocks(t, hexColour); if (!b.blocks.length) throw new Fault({ code: "none", message: "There's nothing to show in this file." }); r = await run("blocks2pdf", { blocks: b.blocks, title: b.title, ...base }); }
    const doc = await openPdf(toFile("page.pdf", r.bytes)), k = a.sharp / 72, sheets = []; try { for (let i = 0; i < doc.pages.length; i++) sheets.push(await run("render", { id: doc.id, page: i, scale: k, maxPixels: 4e7 })); } finally { shut(doc); }
    if (a.join === "many" && sheets.length > 1) { const files = []; for (const [i, x] of sheets.entries()) { const q = await pix("make", { pixels: solid(x), out: { type: a.type, quality: 90 } }); files.push({ name: `${stem(it.name)}-${i + 1}.${q.ext}`, bytes: q.bytes }); } return { ...(await run("zip", { files })), ext: "zip", name: `${stem(it.name)}-images.zip`, note: `${files.length} images in one ZIP.` }; }
    const cut = sheets.map((x, i) => trimEnds(solid(x), sheets.length > 1 ? (i > 0 ? 44 * k * 0.75 : 0) : 0, i === sheets.length - 1 ? 44 * k : 44 * k * 0.75)), W = cut[0].w, H = cut.reduce((n, x) => n + x.h, 0); if (W * H > 1.1e8) throw new Fault({ code: "big", message: "This page is too long for one image. Pick “One image per page”." }); const all = P.make(W, H); let y = 0; for (const c of cut) { all.data.set(c.data.subarray(0, W * c.h * 4), y * W * 4); y += c.h; }
    const q = await pix("make", { pixels: all, out: { type: a.type, quality: 90 } }); return { bytes: q.bytes, ext: q.ext, name: name(it, "", q.ext), note: px(q) };
  } });
const solid = (x) => ({ w: x.w, h: x.h, data: x.data instanceof Uint8ClampedArray ? x.data : new Uint8ClampedArray(x.data.buffer, x.data.byteOffset, x.data.byteLength) });
function trimEnds(im, top, room) { let last = im.h - 1; const d = im.data, n = im.w * 4; o: for (; last > top + 10; last--) for (let i = last * n; i < last * n + n; i += 4) if (d[i] < 250 || d[i + 1] < 250 || d[i + 2] < 250) break o; return P.crop(im, 0, top, im.w, Math.min(im.h, last + 1 + room) - top); }

const img2txt = pics({ verb: "Get the text", options: () => { const o = { eng: true, ind: true }; return { nodes: [h("fieldset", null, h("legend", null, "Languages in the picture"), check("English", true, (v) => { o.eng = v; }), check("Indonesian", true, (v) => { o.ind = v; })), h("p", null, "Sharp, straight photos give the best result.")], args: () => o.eng || o.ind ? { ...o } : oops("Choose at least one language.") }; },
  async each(it, a, text) {
    const list = [a.ind && "ind", a.eng && "eng"].filter(Boolean), long = Math.max(it.w, it.h), ops = long < 1500 ? [{ op: "resize", percent: Math.min(300, 180000 / long) }] : long > 3600 ? [{ op: "resize", percent: 360000 / long }] : [], g = await pix("make", { bytes: it.bytes, ops: [...ops, { op: "flatten", color: "#ffffff" }], out: { type: "png" } });
    const ws = await readText({ png: g.bytes, dpi: 200 }, list, (k) => text?.(`Loading the text reader ${Math.min(99, Math.round(k * 100))}%`)); if (!ws.length) return { bytes: new Uint8Array(0), ext: "txt", name: name(it, "", "txt"), note: "No readable text was found.", text: "" };
    const lines = []; let last = null, box = null; for (const q of ws) { if (String(q.line) !== last) { if (box && q.line[1] - box[3] > (box[3] - box[1]) * 0.9) lines.push([]); lines.push([]); last = String(q.line); box = q.line; } lines[lines.length - 1].push(q.t); } const t = lines.map((l) => l.join(" ")).join("\n"), low = ws.filter((q) => q.conf < 60).length;
    return { bytes: new TextEncoder().encode(t), ext: "txt", name: name(it, "", "txt"), note: `${count(ws.length, "word")} read.${low > ws.length * 0.15 ? " Some were hard to read, so check the result." : ""}`, text: t };
  }, after(rs) { const t = rs.map((r) => r.text).filter(Boolean).join("\n\n"); if (!t) return {}; const ta = h("textarea.answer", { rows: Math.min(18, t.split("\n").length + 2), readonly: true, "aria-label": "Text from the picture" }); ta.value = t; return { view: ta, also: btn("Copy text", "copy", async () => { try { await navigator.clipboard.writeText(t); say("Copied."); } catch { ta.select(); say("Press Ctrl+C or Cmd+C to copy the selected text."); } }, ".plain") }; } });

/* ---------- turn and mark ---------- */

const imgrotate = pics({ verb: "Save", options({ items, redraw }) {
  const o = { only: "", type: "keep" }, all = (f) => { items.filter((i) => !o.only || (o.only === "wide" ? i.w > i.h : i.h > i.w)).forEach(f); redraw(); }, by = (d) => (i) => { i.deg = ((i.deg || 0) + (i.flip ? -d : d) + 360) % 360; };
  const which = choice("Which pictures", [["", "All pictures"], ["wide", "Only wide ones"], ["tall", "Only tall ones"]], "", (v) => { o.only = v; });
  return { redraw, by, nodes: [h("div.row.two", null, btn("Left", "turnl", () => all(by(-90)), ".plain.tall"), btn("Right", "turn", () => all(by(90)), ".plain.tall"), btn("Flip sideways", null, () => all((i) => { i.flip = !i.flip; }), ".plain"), btn("Flip upside down", null, () => all((i) => { i.flip = !i.flip; i.deg = ((i.deg || 0) + 180) % 360; }), ".plain")), btn("Reset", null, () => { items.forEach((i) => { i.deg = 0; i.flip = false; }); redraw(); }, ".link"), which, typeField(o)], update(l) { which.hidden = l.length < 2; }, args: () => items.some((i) => i.deg || i.flip) || o.type !== "keep" ? { ...o } : oops("Turn or flip at least one picture first.") };
}, look(pic, it, opt) { const c = it.art, wide = (it.deg || 0) % 180 ? Math.min(1, it.h / it.w, it.w / it.h) : 1; c.style.transform = `${it.flip ? "scaleX(-1) " : ""}rotate(${it.deg || 0}deg) scale(${Math.max(0.62, wide)})`; pic.append(h("button.chip", { type: "button", "aria-label": "Turn " + it.name + " right", onclick: () => { opt.by(90)(it); opt.redraw(); } }, icon("turn"), h("span", null, "Turn"))); },
each: async (it, a) => { const r = await make(it, it.deg || it.flip ? [{ op: "turn", deg: it.deg || 0 }, ...(it.flip ? [{ op: "turn", mirror: "h" }] : [])] : [], a.type, { quality: 93 }); return done(it, it.deg || it.flip ? "turned" : "", r, px(r)); } });

const SPOTS = ["top-left", "top", "top-right", "left", "center", "right", "bottom-left", "bottom", "bottom-right"], SPOT = { top: "top-center", bottom: "bottom-center", left: "center-left", right: "center-right" };
const spots = (val, on) => { const nm = uid(), g = h("div.spots.nine", { role: "radiogroup", "aria-label": "Position" }); for (const p of SPOTS) { const i = h("input.sr", { type: "radio", name: nm, "aria-label": p.replace("-", " "), onchange: () => on(SPOT[p] || p) }); i.checked = (SPOT[p] || p) === val; g.append(h("label", { title: p.replace("-", " ") }, i, h("span"))); } return h("div.field", null, h("b", null, "Position"), g); };
const imgmark = pics({ verb: "Add watermark", options({ items, redraw }) {
  const o = { kind: "text", text: "© Your name", font: "sans", color: "#ffffff", pos: "bottom-right", alpha: 0.6, scale: 0.3, tile: false, type: "keep" }; let stampPx = null, logo = null, t, turnN = 0;
  const cook = async () => { const n = ++turnN, st = o.kind === "logo" ? logo : o.text.trim() ? await wordPixels({ text: o.text.trim(), font: o.font, color: o.color, shade: true }) : null; if (n !== turnN) return; stampPx = st; redraw(); }, soon = () => { clearTimeout(t); t = setTimeout(() => cook().catch((e) => console.warn(e)), 160); }, set = (k) => (v) => { o[k] = v; soon(); };
  const words = h("input", { type: "text", maxlength: 80, value: o.text, oninput: () => set("text")(words.value) }), pk = picker({ kind: "image", id: "logo-file", onfiles: async ([f]) => { await busy("Opening the logo", async () => { const p = await openPic(f); logo = P.fitIn(await pix("pixels", { bytes: p.bytes }), 1600); held.replaceChildren(picture(P.fitIn(logo, 240))); }); soon(); } }), held = h("div.logo");
  const A = h("div.field", null, field("Text", words), field("Font", select(Object.entries(FACES), "sans", set("font"))), swatches("Colour", "#ffffff", set("color"), ["#ffffff", "#17171a", "#ffe14a", "#e5321f", "#1f4fff"])), B = h("div.field", null, held, h("label.plain", null, pk.inp, h("span", null, "Choose a logo")), h("small", null, "A PNG with a see-through background looks best.")); B.hidden = true;
  const where = spots(o.pos, set("pos")); setTimeout(soon, 0);
  return { get op() { return stampPx && { op: "stamp", stamp: stampPx, pos: o.pos, alpha: o.alpha, scale: o.tile ? o.scale * 0.8 : o.scale, tile: o.tile, angle: o.tile ? -30 : 0 }; }, nodes: [choice("Watermark", [["text", "Text"], ["logo", "Logo"]], "text", (v) => { A.hidden = v !== "text"; B.hidden = v === "text"; set("kind")(v); }, ".inline"), A, B, check("Repeat over the whole picture", false, (v) => { where.hidden = v; set("tile")(v); }), where, choice("Size", [[0.18, "Small"], [0.3, "Medium"], [0.55, "Large"]], 0.3, set("scale"), ".inline"), choice("Strength", [[0.3, "Light"], [0.6, "Medium"], [1, "Solid"]], 0.6, set("alpha"), ".inline"), typeField(o)],
    args() { if (!stampPx) return oops(o.kind === "logo" ? "Choose a logo first." : "Type the watermark text first.", { at: o.kind === "text" && words }); return { op: this.op, type: o.type }; } };
}, look(pic, it, opt) { const op = opt?.op; it.small ??= P.fitIn(it.pre, 480); show(it.art, op ? P.stamp(it.small, op.stamp, op) : it.small); }, each: async (it, a) => { const r = await make(it, [a.op], a.type, { quality: 92 }); return done(it, "marked", r, px(r)); } });

/* ---------- one picture on a board ---------- */

export function onePic({ build, verb, note, auto }) {
  return (app, key) => {
    const f = frame(app, key, { kind: "image", note, onfiles: take });
    async function take([file]) {
      const got = await busy(`Opening ${file.name}`, async (text) => { const p = await openPic(file, text); return { p, first: auto && await auto(p, text) }; }, { stop: true }); if (!got) return; const { p, first } = got;
      const t = build(p, f, first), o = { type: "keep" }; f.stage.replaceChildren(...[t.stage].flat());
      f.panel([f.which(p.name, `${p.w} × ${p.h} px, ${sizeOf(p.size)}`), t.options, t.type !== false && typeField(o)], verb, async () => {
        const a = await t.args(); if (!a) return;
        const r = await busy("Working", (text) => a.run ? a.run(text, o.type) : make(p, a.ops, o.type, { quality: 92 }), { stop: true });
        if (r) f.done({ name: name(p, a.tail, r.ext), bytes: r.bytes, note: [px(r), a.note].filter(Boolean).join(" ") });
      });
      t.shown?.();
    }
    f.show("start"); return { el: f.el, take, drop: f.picker.take };
  };
}
// board() thinks in pages; a picture is a page of one, measured in preview pixels.
export const sheetOf = (im, opt) => { const b = board({ pages: [{ w: im.w, h: im.h }] }, { ...opt, paintWith: async (c) => { show(c, opt?.live ? await opt.live() : im); } }); b.el.querySelector("canvas").setAttribute("aria-label", "Preview"); if (P.hasAlpha(im) || opt?.clear) b.el.classList.add("clear"); return b; };

export const SHAPES = [[0, "Free"], [1, "Square, 1:1"], [4 / 5, "Portrait, 4:5"], [9 / 16, "Story, 9:16"], [16 / 9, "Wide, 16:9"], [4 / 3, "4:3"], [3 / 2, "3:2"], [3 / 4, "ID photo, 3 × 4 cm"], [2 / 3, "ID photo, 2 × 3 or 4 × 6 cm"]];
const imgcrop = onePic({ verb: "Crop", build(it) {
  const im = it.pre, k = it.w / im.w, b = sheetOf(im), list = [{ box: [im.w * 0.08, im.h * 0.08, im.w * 0.92, im.h * 0.92], label: "Crop area" }]; let ratio = 0;
  const M = ["Left", "Top", "Width", "Height"].map((t, i) => [t, number(0, 0, 20000, (v) => { const x = list[0]?.box; if (!x || v === "") return; const q = Math.max(0, +v / k), n = [x[0], x[1], x[2] - x[0], x[3] - x[1]]; n[i] = q; if (ratio && i === 2) n[3] = n[2] / ratio; if (ratio && i === 3) n[2] = n[3] * ratio; if (n[2] < 2 || n[3] < 2 || n[0] + n[2] > im.w + 1 || n[1] + n[3] > im.h + 1) return; list[0].box = [n[0], n[1], Math.min(im.w, n[0] + n[2]), Math.min(im.h, n[1] + n[3])]; bx.draw(); sync(); })]);
  const render = (o) => { const x = o.box, w = (x[2] - x[0]) / 3, q = (x[3] - x[1]) / 3; return [s("path", { class: "shade", "fill-rule": "evenodd", d: `M0 0H${im.w}V${im.h}H0zM${x[0]} ${x[1]}H${x[2]}V${x[3]}H${x[0]}z` }), s("path", { class: "thirds", d: [1, 2].map((i) => `M${x[0] + w * i} ${x[1]}V${x[3]}M${x[0]} ${x[1] + q * i}H${x[2]}`).join("") }), s("rect", { class: "edge", x: x[0], y: x[1], width: x[2] - x[0], height: x[3] - x[1] })]; };
  const bx = boxes(b, { min: 8, ratio: () => ratio, make: () => { list.length = 0; return { label: "Crop area" }; }, render, changed: () => { if (list.length > 1) list.splice(0, list.length - 1); sync(); } });
  const sync = () => { const x = list[0]?.box || [0, 0, 0, 0];[x[0], x[1], x[2] - x[0], x[3] - x[1]].forEach((v, i) => { if (document.activeElement !== M[i][1]) M[i][1].value = String(Math.round(v * k)); }); };
  const shape = (v) => { ratio = +v; if (!ratio) return; const w = Math.min(im.w, im.h * ratio) * 0.92, hh = w / ratio, x = list[0]?.box, cx = x ? (x[0] + x[2]) / 2 : im.w / 2, cy = x ? (x[1] + x[3]) / 2 : im.h / 2, X = Math.max(0, Math.min(im.w - w, cx - w / 2)), Y = Math.max(0, Math.min(im.h - hh, cy - hh / 2)); list.length = 0; list.push({ box: [X, Y, X + w, Y + hh], label: "Crop area" }); bx.use(list); bx.pick = list[0]; sync(); };
  return { stage: b.el, shown: async () => { await b.open(); bx.use(list); bx.pick = list[0]; sync(); }, options: [h("p", null, "Drag the box or its corners. Drag outside it to start a new one."), field("Shape", select(SHAPES, 0, shape)), h("div.row.two", null, M.map(([t, i]) => field(t + ", px", i)))], args() { const x = list[0]?.box; return x && x[2] - x[0] > 1 ? { tail: "cropped", ops: [{ op: "cropTo", x: x[0] / im.w, y: x[1] / im.h, w: (x[2] - x[0]) / im.w, h: (x[3] - x[1]) / im.h }] } : oops("Drag on the picture to mark what to keep."); } };
} });

const blurface = onePic({ verb: "Save picture", auto: async (it, text) => ({ found: await faces(it.pre, text).catch((e) => { console.warn(e); return null; }) }), build(it, f, { found }) {
  const im = it.pre, o = { mode: "blur", round: true, strength: 1 }, list = (found || []).map((b) => ({ box: [b[0] * im.w, b[1] * im.h, b[2] * im.w, b[3] * im.h], label: "Hidden area" })), share = () => list.map(({ box: x }) => [x[0] / im.w, x[1] / im.h, x[2] / im.w, x[3] / im.h]);
  const b = sheetOf(im, { live: () => list.length ? P.hide(im, share(), o) : im }), tell = h("p", { role: "status" }), rm = btn("Remove this area", "trash", () => bx.pick && bx.drop(bx.pick), ".plain"); let t; const again = () => { clearTimeout(t); t = setTimeout(() => b.paint(), 60); };
  const bx = boxes(b, { min: 6, make: () => ({ label: "Hidden area" }), render: (q) => { const x = q.box, w = x[2] - x[0], hh = x[3] - x[1]; return [o.round ? s("ellipse", { class: "edge faint", cx: x[0] + w / 2, cy: x[1] + hh / 2, rx: w / 2, ry: hh / 2 }) : s("rect", { class: "edge faint", x: x[0], y: x[1], width: w, height: hh })]; }, changed: () => { sync(); again(); } });
  const sync = () => { tell.textContent = found === null ? "The face finder couldn't run here. Drag over each face yourself." : list.length ? `${count(list.length, "area")} hidden. Drag on the picture to add more, like a number plate.` : "No faces were found. Drag over anything you want to hide."; rm.disabled = !bx.pick; }, set = (k) => (v) => { o[k] = v; bx.draw(); again(); };
  return { stage: b.el, shown: async () => { await b.open(); bx.use(list); sync(); }, options: [tell, choice("Style", [["blur", "Blur"], ["pixel", "Blocks"], ["solid", "Black"]], "blur", set("mode"), ".inline"), choice("Shape", [[true, "Round"], [false, "Square"]], true, set("round"), ".inline"), choice("Strength", [[0.7, "Light"], [1, "Medium"], [1.6, "Strong"]], 1, set("strength"), ".inline"), rm, h("p.warnbox", null, "Check every face before you share the picture. Small or turned faces can be missed.")], args: () => list.length ? { tail: "hidden", ops: [{ op: "hide", boxes: share(), ...o }], note: `${count(list.length, "area")} hidden.` } : oops("Mark at least one area first.") };
} });

const removebg = onePic({ verb: "Save picture", note: "Works best when the subject stands out from what's behind it.", auto: (it, text) => cutout(it.pre, text), build(it, f, mask) {
  const im = it.pre, o = { back: null }, m = P.make(im.w, im.h, new Uint8ClampedArray(P.resize(mask, im.w, im.h).data)); let mode = "", size = 40, past = [], d = null, pic = null;
  const b = sheetOf(im, { clear: true, live: async () => { const c = P.cut(im, m, o.back === "photo" ? null : o.back); return o.back === "photo" && pic ? P.over(cover(pic, im.w, im.h), c) : c; } }), ring = s("circle", { class: "brush", r: 0 }); b.layer.append(ring); b.layer.classList.add("soft"); let t; const again = () => { clearTimeout(t); t = setTimeout(() => b.paint(), 30); };
  const dab = (x, y) => { const r = size / 2 / b.zoom, v = mode === "keep" ? 255 : 0; for (let j = Math.max(0, Math.floor(y - r)); j < Math.min(im.h, y + r); j++) for (let i = Math.max(0, Math.floor(x - r)); i < Math.min(im.w, x + r); i++) { const q = Math.hypot(i - x, j - y) / r; if (q > 1) continue; const z = (j * im.w + i) * 4, a = Math.min(1, (1 - q) * 4); m.data[z] = m.data[z + 1] = m.data[z + 2] = m.data[z] + (v - m.data[z]) * a; } };
  const move = (e) => { const [x, y] = b.at(e); ring.setAttribute("cx", x); ring.setAttribute("cy", y); ring.setAttribute("r", size / 2 / b.zoom); return [x, y]; };
  b.layer.addEventListener("pointerdown", (e) => { if (e.button || !mode) return; e.preventDefault(); b.layer.setPointerCapture?.(e.pointerId); past.push(new Uint8ClampedArray(m.data)); if (past.length > 12) past.shift(); d = move(e); dab(...d); undo.disabled = false; again(); });
  b.layer.addEventListener("pointerleave", () => { if (!d) ring.setAttribute("r", 0); });
  b.layer.addEventListener("pointermove", (e) => { if (!mode) return; const p = move(e); if (!d) return; const n = Math.max(1, Math.ceil(Math.hypot(p[0] - d[0], p[1] - d[1]) / Math.max(1, size / b.zoom / 6))); for (let i = 1; i <= n; i++) dab(d[0] + (p[0] - d[0]) * i / n, d[1] + (p[1] - d[1]) * i / n); d = p; again(); });
  for (const e of ["pointerup", "pointercancel"]) b.layer.addEventListener(e, () => { d = null; });
  const undo = btn("Undo brush", "undo", () => { const x = past.pop(); if (x) m.data.set(x); undo.disabled = !past.length; again(); }, ".plain"); undo.disabled = true;
  const brush = h("div.field", { hidden: true }, choice("Brush", [[18, "Small"], [40, "Medium"], [90, "Large"]], 40, (v) => { size = v; }, ".inline"), h("small", null, "Paint on the picture."), undo);
  const own = picker({ kind: "image", id: "bg-photo", onfiles: async ([x]) => { await busy("Opening the background", async () => { const p = await openPic(x); pic = { ...p.pre, bytes: p.bytes }; o.back = "photo"; }); again(); } }), pickB = h("label.plain", null, own.inp, h("span", null, "Use a photo as background"));
  const colours = swatches("Colour", "", (c) => { o.back = c; again(); }, ["#ffffff", "#17171a", "#e5321f", "#1f4fff", "#ffe14a", "#a6f0b4", "#ffc2dc", "#aee3ff"]); colours.hidden = true;
  return { type: false, stage: b.el, shown: () => b.open(), options: [choice("New background", [["none", "None", "See-through, saved as PNG"], ["color", "A colour", "Red or blue for an ID photo, for example"], ["blur", "Blurred", "Keeps the place, soft behind the subject"]], "none", (v) => { colours.hidden = v !== "color"; o.back = v === "none" ? null : v === "blur" ? "blur" : colours.querySelector("input:checked")?.value || (colours.querySelector("input").checked = true, "#ffffff"); again(); }), colours, pickB, choice("Fix the edges by hand", [["", "Off"], ["erase", "Remove"], ["keep", "Bring back"]], "", (v) => { mode = v; b.layer.classList.toggle("soft", !v); brush.hidden = !v; if (!v) ring.setAttribute("r", 0); }, ".inline"), brush],
    args: () => ({ tail: "cutout", async run() { if (o.back === "photo" && pic) { const a = await pix("pixels", { bytes: it.bytes, ops: [{ op: "cut", mask: m }] }), g = await pix("pixels", { bytes: pic.bytes, max: Math.max(a.w, a.h) * 2 }); return pix("make", { pixels: P.over(cover(g, a.w, a.h), a), out: { type: "jpg", quality: 92 } }); } return make(it, [{ op: "cut", mask: m, back: o.back }], o.back ? "jpg" : "png", { quality: 92 }); } }) };
} });
function cover(im, w, h0) { const k = Math.max(w / im.w, h0 / im.h), r = P.resize(im, Math.ceil(im.w * k), Math.ceil(im.h * k)); return P.flatten(P.crop(r, (r.w - w) / 2, (r.h - h0) / 2, w, h0)); }

/* ---------- enlarge ---------- */

const MAXAI = 2.6e6;
const upscale = pics({ verb: "Enlarge", note: "Made for small or old pictures. It runs on this device, so a big photo can take a few minutes.", options({ items }) {
  const o = { times: 2, how: "ai", type: "keep" }, told = h("p", { role: "status" }), tell = () => { const i = items[0]; told.textContent = i ? `${i.w} × ${i.h} becomes ${i.w * o.times} × ${i.h * o.times} px.${o.how === "ai" && items.some((x) => x.w * x.h > MAXAI) ? " Pictures this big are enlarged with Quick instead." : ""}` : ""; };
  return { nodes: [choice("Size", [[2, "2 times"], [4, "4 times"]], 2, (v) => { o.times = v; tell(); }, ".inline"), choice("Method", [["ai", "Add detail", "Sharpens edges and textures. Slower."], ["quick", "Quick", "Clean and smooth, no new detail"]], "ai", (v) => { o.how = v; tell(); }), told, h("p", null, "Small faces and lettering are guesses, so they can come out a little different."), typeField(o)], update: tell, args: () => ({ ...o }) };
}, async each(it, a, text) {
  if (it.w * it.h * a.times * a.times > 1.2e8) throw new Fault({ code: "big", message: "That would be too big for this device. Try 2 times." }); if (a.how !== "ai" || it.w * it.h > MAXAI) { const r = await make(it, [{ op: "resize", percent: a.times * 100 }, { op: "adjust", with: { sharpen: 22 } }], a.type, { quality: 93 }); return done(it, `${a.times}x`, r, px(r)); }
  const p = await pix("pixels", { bytes: it.bytes }), clear = P.hasAlpha(p), big = await enlarge(clear ? P.flatten(p) : p, text); text?.("Finishing"); if (clear) { const m = await pix("make", { pixels: p, ops: [{ op: "resize", percent: 400 }], out: { type: "png" } }), q = await pix("pixels", { bytes: m.bytes }); for (let i = 3; i < big.data.length; i += 4) big.data[i] = q.data[i]; }
  const t = a.type === "keep" ? (clear ? "png" : it.type === "png" || it.type === "webp" ? it.type : "jpg") : a.type, r = await pix("make", { pixels: big, ops: a.times === 2 ? [{ op: "resize", percent: 50 }] : [], out: { type: t, quality: 93 } }); return done(it, `${a.times}x`, r, px(r));
} });

/* ---------- meme ---------- */

export function wrapWords(x, text, max) { const out = []; for (const line of text.split("\n")) { let cur = ""; for (const w of line.split(/\s+/).filter(Boolean)) { const t = cur ? cur + " " + w : w; if (cur && x.measureText(t).width > max) { out.push(cur); cur = w; } else cur = t; } out.push(cur); } return out; }
const meme = onePic({ verb: "Save meme", build(it) {
  const im = it.pre, o = { style: "classic", top: "", bottom: "", size: 1, color: "#ffffff", caps: true }, c = h("canvas"); let t;
  const layer = (W, H) => {        // draws the words for any size; returns the canvas and how much room a caption needs
    const l = h("canvas"), x = l.getContext("2d"), bar = o.style === "bar", px0 = Math.max(8, W * (bar ? 0.062 : 0.095) * o.size), font = bar ? fontCss({ font: "sans", bold: true }, px0) : fontCss({ font: "meme" }, px0), say0 = (s0) => (o.caps && !bar ? s0.toUpperCase() : s0).trim(); x.font = font; const fit = (s0) => s0 ? wrapWords(x, s0, W * 0.93) : [], a = fit(say0(o.top)), b = fit(say0(o.bottom)), lh = px0 * (bar ? 1.25 : 1.16), room = bar ? { top: a.length ? a.length * lh + px0 : 0, bottom: b.length ? b.length * lh + px0 : 0 } : { top: 0, bottom: 0 };
    l.width = W; l.height = Math.round(H + room.top + room.bottom); x.font = font; x.textAlign = "center"; x.textBaseline = "alphabetic"; x.lineJoin = "round"; const line = (s0, y) => { if (!bar) { x.strokeStyle = o.color === "#17171a" ? "#ffffff" : "#000000"; x.lineWidth = px0 * 0.16; x.strokeText(s0, W / 2, y); } x.fillStyle = bar ? "#17171a" : o.color; x.fillText(s0, W / 2, y); };
    a.forEach((s0, i) => line(s0, px0 * (bar ? 0.5 : 0.2) + lh * i + px0 * 0.95)); b.forEach((s0, i) => line(s0, l.height - (b.length - 1 - i) * lh - px0 * (bar ? 0.72 : 0.32))); return { l, room };
  };
  const draw = () => { const { l, room } = layer(im.w, im.h), x = c.getContext("2d"); c.width = l.width; c.height = l.height; x.fillStyle = "#ffffff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(base, 0, Math.round(room.top)); x.drawImage(l, 0, 0); }, base = picture(im), soon = () => { clearTimeout(t); t = setTimeout(draw, 40); }, set = (k) => (v) => { o[k] = v; soon(); };
  const top = h("textarea", { rows: 2, maxlength: 200, placeholder: "When the PDF", oninput: () => set("top")(top.value) }), bottom = h("textarea", { rows: 2, maxlength: 200, placeholder: "is finally under 200 KB", oninput: () => set("bottom")(bottom.value) }), dots = swatches("Colour", "#ffffff", set("color"), ["#ffffff", "#ffe14a", "#17171a", "#a6f0b4", "#ffc2dc"]), caps = check("All capitals", true, set("caps"));
  return { stage: h("div.showing", null, c), shown: () => letters().then(draw), options: [field("Top text", top), field("Bottom text", bottom), choice("Style", [["classic", "Classic", "Big letters on the picture"], ["bar", "Caption", "Text on a white strip"]], "classic", (v) => { dots.hidden = caps.hidden = v === "bar"; set("style")(v); }), choice("Text size", [[0.7, "Small"], [1, "Medium"], [1.4, "Large"]], 1, set("size"), ".inline"), dots, caps],
    async args() { if (!(o.top + o.bottom).trim()) return oops("Type the top or bottom text first.", { at: top }); await letters(); const k = Math.min(1, Math.sqrt(1.2e7 / (it.w * it.h * 1.5))), W = Math.round(it.w * k), H = Math.round(it.h * k), { l, room } = layer(W, H); return { tail: "meme", ops: [...(room.top || room.bottom ? [{ op: "room", top: room.top / H, bottom: room.bottom / H, color: "#ffffff" }] : []), { op: "over", layer: read(l) }] }; } };
} });

export const IMAGE_TOOLS = { imgresize, imgcompress, imgconvert, gif, html2img, img2txt, imgrotate, imgmark, imgcrop, blurface, removebg, upscale, meme };
