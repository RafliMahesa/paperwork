// The page's side of the picture tools: loading the engines, opening files, drawing on canvases.
import { h, own, start, txt, run, wake, Fault, cancelled, hooks, fontBytes, paint } from "./kit.js";

const S = () => window.SIZES || {};
const loader = (names, onload) => { const got = {}, all = names.reduce((a, n) => a + (S()[n] || 0), 0) || 1; return Promise.all(names.map((n) => own(n, (b) => { got[n] = b; onload?.(Math.min(0.99, Object.values(got).reduce((a, v) => a + v, 0) / all)); }))); };
const failed = (what) => (e) => { console.error(e); throw new Fault({ code: "load", message: `${what} didn't load. Check your connection and try again.` }); };

let engine, heif;
export async function pix(method, args, move) {
  engine ??= (async () => { const [code, codecs] = await loader(["img.js", "codecs.bin"]); return start(txt(code), "__img", { codecs }); })().catch((e) => { engine = null; return failed("The picture engine")(e); });
  return (await engine)(method, args, move);
}

/* ---------- small neural networks ---------- */

let parts; const brains = [], nets = {};
const NET = { cutout: "cutout.bin", faces: "faces.bin", upscale: "upscale.bin" };
let onstep = () => {};
async function brain(i, net, onload) {
  parts ??= loader(["ai.js", "ort.wasm"], (k) => onload?.(k * 0.75)).catch((e) => { parts = null; return failed("This tool")(e); });
  const [code, wasm] = await parts; nets[net] ??= loader([NET[net]], (k) => onload?.(0.75 + k * 0.25)).then((x) => x[0]).catch((e) => { nets[net] = null; return failed("This tool")(e); }); const bytes = await nets[net];
  brains[i] ??= { go: start(txt(code), "__ai", { wasm }, (v) => onstep(v)), has: {} }; const go = await brains[i].go; await (brains[i].has[net] ??= go("net", { name: net, bytes })); return go;
}
const pct = (text, label) => (k) => text?.(`${label} ${Math.round(k * 100)}%`);
export async function cutout(p, text) { const go = await brain(0, "cutout", pct(text, "Loading the background remover")); text?.("Finding the subject"); const m = await go("cutout", p); return pix("refine", { ...p, ...m }); }
export async function faces(p, text) { const go = await brain(0, "faces", pct(text, "Loading the face finder")); text?.("Looking for faces"); return (await go("faces", p)).boxes; }
// Enlarges in strips. Several strips run side by side when the device has the cores for it.
export async function enlarge(p, text) {
  const n = typeof Worker === "undefined" ? 1 : Math.max(1, Math.min(4, Math.floor((navigator.hardwareConcurrency || 2) / 2))), T = 144, rows = []; for (let y = 0; y < p.h; y += T) rows.push([y, Math.min(p.h, y + T)]);
  const load = pct(text, "Loading the enlarger"), first = await brain(0, "upscale", load), go = [first, ...await Promise.all([...Array(Math.min(n, rows.length) - 1)].map((_, i) => brain(i + 1, "upscale", load)))], out = { w: p.w * 4, h: p.h * 4, data: new Uint8ClampedArray(p.w * p.h * 64) }; let done = 0, at = 0;
  onstep = (v) => { done += v; if (!text?.stopped?.()) text?.(`Adding detail ${Math.min(99, Math.round(done / (p.w * p.h) * 100))}%`); }; text?.("Adding detail 0%");
  try { await Promise.all(go.map(async (f) => { while (at < rows.length) { if (text?.stopped?.()) throw cancelled(); const r = rows[at++], q = await f("enlarge", { ...p, rows: r }); out.data.set(q.data, r[0] * 4 * out.w * 4); } })); } finally { onstep = () => {}; }
  return out;
}

/* ---------- opening pictures ---------- */

const toBlob = (c, type = "image/png") => new Promise((ok) => c.toBlob(ok, type));
export const bytesOf = async (b) => new Uint8Array(await b.arrayBuffer());
const isSvg = (file, u) => /svg/.test(file.type) || /\.svg$/i.test(file.name) || /^\s*(<\?xml[^>]*>\s*)?(<!--[\s\S]*?-->\s*)?(<!DOCTYPE svg[^>]*>\s*)?<svg/i.test(new TextDecoder().decode(u.subarray(0, 600)));
async function browserPng(file, u) {
  let src, w, h0;
  if (isSvg(file, u)) {
    const doc = new DOMParser().parseFromString(new TextDecoder().decode(u), "image/svg+xml").documentElement; if (doc.nodeName !== "svg") throw new Error("svg"); const vb = (doc.getAttribute("viewBox") || "").trim().split(/[\s,]+/).map(Number); w = parseFloat(doc.getAttribute("width")); h0 = parseFloat(doc.getAttribute("height")); if (/%/.test(doc.getAttribute("width") || "%") || !(w > 0)) { w = vb[2] || 300; } if (/%/.test(doc.getAttribute("height") || "%") || !(h0 > 0)) { h0 = vb[3] ? w * vb[3] / vb[2] : w; }
    const k = Math.max(1, 1600 / Math.max(w, h0)); if (!(vb.length === 4)) doc.setAttribute("viewBox", `0 0 ${w} ${h0}`); w = Math.round(w * k); h0 = Math.round(h0 * k); doc.setAttribute("width", w); doc.setAttribute("height", h0);
    src = new Image(); src.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(new XMLSerializer().serializeToString(doc)); await src.decode();
  } else { src = await createImageBitmap(file); w = src.width; h0 = src.height; }
  const c = h("canvas"); c.width = w; c.height = h0; c.getContext("2d").drawImage(src, 0, 0, w, h0); src.close?.(); return bytesOf(await toBlob(c));
}
// Gives back bytes the picture engine can open, whatever the camera or program made.
export async function plain(file, text) {
  const u = await bytesOf(file), sick = () => new Fault({ code: "image", message: `${file.name} can't be read. Save it as JPG or PNG and try again.` });
  const t = isSvg(file, u) ? "svg" : (await pix("sniff", { bytes: u })).type;
  if (t === "heic" && !heif) { heif = loader(["heif.wasm"], pct(text, "Loading the HEIC reader")).then(([wasm]) => pix("heif", { wasm })).catch((e) => { heif = null; return failed("The HEIC reader")(e); }); } if (t === "heic") await heif;
  if (t !== "svg" && t !== "other") try { return { bytes: u, look: await pix("look", { bytes: u }) }; } catch (e) { if (e.code === "memory") throw e; }
  for (const f of [() => browserPng(file, u), async () => (await run("imagePng", { bytes: u.slice() })).bytes, async () => (await pix("raw", { bytes: u }))?.bytes]) {
    try { const b = await f(); if (b) return { bytes: b, look: await pix("look", { bytes: b }), from: t, svg: t === "svg" ? new TextDecoder().decode(u) : null }; } catch (e) { if (e.code === "memory") throw e; }
  }
  throw sick();
}
hooks.plain = async (file) => { const p = await plain(file); return (await pix("make", { bytes: p.bytes, out: { type: "png" } })).bytes; };
export async function openPic(file, text) {
  const p = await plain(file, text), l = p.look; return { file, name: file.name, size: file.size, bytes: p.bytes, svg: p.svg, type: p.from ? "other" : l.type, w: l.w, h: l.h, frames: l.frames, alpha: l.alpha, pre: { data: l.data, w: l.pw, h: l.ph } };
}
export const show = (canvas, im) => { paint(canvas, im); return canvas; };
export const picture = (im) => show(h("canvas", { role: "img", "aria-label": "Preview" }), im);
export const read = (c) => { const d = c.getContext("2d", { willReadFrequently: true }).getImageData(0, 0, c.width, c.height); return { data: d.data, w: d.width, h: d.height }; };

/* ---------- letters ---------- */

export const FACES = { sans: "Arial style", serif: "Times style", carlito: "Calibri style", mono: "Typewriter", script: "Handwriting", meme: "Poster" };
let faced;
export const letters = () => (faced ??= (async () => {
  if (typeof FontFace === "undefined") return; await wake();
  await Promise.all(Object.entries(fontBytes).map(async ([k, b]) => { const [f, st = "r"] = k.split("-"); try { document.fonts.add(await new FontFace("pi-" + f, b, { weight: st.includes("b") ? "700" : "400", style: st.includes("i") ? "italic" : "normal" }).load()); } catch (e) { console.warn("font", k, e); } }));
  await document.fonts.load?.("40px Poster", "A").catch(() => {});
})().catch((e) => { faced = null; throw e; }));
export const fontCss = (o, px) => `${o.italic && !/script|meme/.test(o.font) ? "italic " : ""}${o.bold && !/script|meme/.test(o.font) ? 700 : 400} ${px}px ${o.font === "meme" ? "Poster, Impact" : "pi-" + o.font}, pi-cadangan, sans-serif`;
// Text as see-through pixels, cut close to the letters.
export async function wordPixels({ text, font = "sans", bold = true, italic = false, color = "#ffffff", shade = false }, px = 220) {
  await letters(); const lines = text.split("\n"), c = h("canvas"), x = c.getContext("2d"), css = fontCss({ font, bold, italic }, px); x.font = css; const w = Math.max(...lines.map((l) => x.measureText(l).width)), pad = px * 0.14, k = Math.min(1, 3000 / (w + pad * 2));
  c.width = Math.max(1, Math.ceil((w + pad * 2) * k)); c.height = Math.max(1, Math.ceil((lines.length * px * 1.15 + pad) * k)); x.scale(k, k); x.font = css; x.textBaseline = "alphabetic"; x.textAlign = "center"; x.fillStyle = color; if (shade) { x.shadowColor = color === "#ffffff" ? "#000000aa" : "#ffffffaa"; x.shadowBlur = px * 0.06 * k; }
  lines.forEach((l, i) => x.fillText(l, w / 2 + pad, pad / 2 + px * (0.9 + i * 1.15))); return read(c);
}
