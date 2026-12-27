// Picture engine: opens, changes and saves image files. Runs in a worker; same calling convention as worker.js.
import * as P from "./pixels.js";
import { zlibSync, unzlibSync } from "fflate";
import jpgDec, { init as jpgDecInit } from "@jsquash/jpeg/decode.js"; import jpgEnc, { init as jpgEncInit } from "@jsquash/jpeg/encode.js";
import webpDec, { init as webpDecInit } from "@jsquash/webp/decode.js"; import webpEnc, { init as webpEncInit } from "@jsquash/webp/encode.js";
import pngDec, { init as pngDecInit } from "@jsquash/png/decode.js";
import { GIFEncoder, quantize } from "gifenc"; import { GifReader } from "omggif"; import heifFactory from "libheif-bundle";

const bad = (code, message, detail) => Object.assign(new Error(message), { code, detail });
let heif;
async function boot({ codecs }) {
  if (typeof ImageData === "undefined") globalThis.ImageData = class { constructor(d, w, h) { this.data = d; this.width = w; this.height = h; } };
  const n = new DataView(codecs.buffer, codecs.byteOffset).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(codecs.subarray(4, 4 + n))), m = {};
  for (const k in head) m[k] = await WebAssembly.compile(codecs.slice(4 + n + head[k][0], 4 + n + head[k][0] + head[k][1]));
  await Promise.all([jpgDecInit(m.jpgDec), jpgEncInit(m.jpgEnc), webpDecInit(m.webpDec), webpEncInit(m.webpEnc), pngDecInit(m.pngDec)]);
}

/* ---------- colour profiles: everything becomes sRGB ---------- */

function toSRGB(im, icc) {
  try {
    const v = new DataView(icc.buffer, icc.byteOffset, icc.byteLength), tag = {}, s4 = (o) => String.fromCharCode(icc[o], icc[o + 1], icc[o + 2], icc[o + 3]); if (s4(16) !== "RGB ") return im;
    for (let i = 0, n = v.getUint32(128); i < n; i++) tag[s4(132 + i * 12)] = v.getUint32(136 + i * 12); if (!tag.rXYZ || !tag.rTRC) return im;
    const s15 = (o) => v.getInt32(o) / 65536, col = ["rXYZ", "gXYZ", "bXYZ"].map((k) => [s15(tag[k] + 8), s15(tag[k] + 12), s15(tag[k] + 16)]);
    const curve = (o) => { if (s4(o) === "curv") { const n = v.getUint32(o + 8); if (!n) return (x) => x; if (n === 1) { const g = v.getUint16(o + 12) / 256; return (x) => Math.pow(x, g); } return (x) => { const p = x * (n - 1), i = Math.min(n - 2, p | 0); return (v.getUint16(o + 12 + i * 2) * (1 - p + i) + v.getUint16(o + 14 + i * 2) * (p - i)) / 65535; }; } const t = v.getUint16(o + 8), [g, a = 1, b = 0, c = 0, d = 0, e = 0, f = 0] = [...Array([1, 3, 4, 5, 7][t])].map((_, i) => s15(o + 12 + i * 4)); return (x) => t === 0 ? Math.pow(x, g) : t < 3 ? (x >= -b / a ? Math.pow(a * x + b, g) + (t === 2 ? c : 0) : t === 2 ? c : 0) : x >= d ? Math.pow(a * x + b, g) + e : c * x + f; };
    const inv = [[3.1341359, -1.6172206, -0.4906607], [-0.9787684, 1.9161415, 0.0334540], [0.0719450, -0.2289914, 1.4052427]], M = inv.map((r) => col.map((c) => r[0] * c[0] + r[1] * c[1] + r[2] * c[2]));
    const same = M.every((r, i) => r.every((x, j) => Math.abs(x - (i === j ? 1 : 0)) < 0.02)); if (same) return im;
    const L = ["rTRC", "gTRC", "bTRC"].map((k) => { const f = curve(tag[k]); return Float32Array.from({ length: 256 }, (_, i) => f(i / 255)); }), E = Uint8ClampedArray.from({ length: 4096 }, (_, i) => { const x = i / 4095; return 255 * (x <= 0.0031308 ? 12.92 * x : 1.055 * Math.pow(x, 1 / 2.4) - 0.055); }), d = im.data;
    for (let i = 0; i < d.length; i += 4) { const r = L[0][d[i]], g = L[1][d[i + 1]], b = L[2][d[i + 2]]; for (let k = 0; k < 3; k++) { const x = M[k][0] * r + M[k][1] * g + M[k][2] * b; d[i + k] = E[x <= 0 ? 0 : x >= 1 ? 4095 : x * 4095 + 0.5 | 0]; } }
  } catch { /* a broken profile is ignored */ }
  return im;
}
const join = (l) => { const o = new Uint8Array(l.reduce((a, x) => a + x.length, 0)); let p = 0; for (const x of l) { o.set(x, p); p += x.length; } return o; };
const ascii = (u, o, n) => String.fromCharCode(...u.subarray(o, o + n));

/* ---------- opening ---------- */

export function sniff(u) {
  if (u[0] === 0xff && u[1] === 0xd8) return "jpg"; if (u[0] === 0x89 && u[1] === 0x50) return "png"; if (ascii(u, 0, 3) === "GIF") return "gif";
  if (ascii(u, 0, 4) === "RIFF" && ascii(u, 8, 4) === "WEBP") return "webp"; if (ascii(u, 4, 4) === "ftyp") return /hei[cxms]|hev[cmsx]|mif1|msf1/.test(ascii(u, 8, 24)) && !/avi[fs]/.test(ascii(u, 8, 24)) ? "heic" : "other"; return "other";
}
function jpegInfo(u) {
  const o = { turn: 1, icc: [], parts: 3 }; let p = 2;
  while (p < u.length - 8) {
    if (u[p] !== 0xff) { p++; continue; } const m = u[p + 1]; if (m === 0xff) { p++; continue; } if (m === 0xda || m === 0xd9) break; if (m === 1 || (m >= 0xd0 && m <= 0xd7)) { p += 2; continue; }
    const n = u[p + 2] << 8 | u[p + 3], a = p + 4;
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) { o.h = u[a + 1] << 8 | u[a + 2]; o.w = u[a + 3] << 8 | u[a + 4]; o.parts = u[a + 5]; }
    if (m === 0xe1 && ascii(u, a, 4) === "Exif") o.turn = tiffTurn(u.subarray(a + 6, a + n - 2)) || 1;
    if (m === 0xe2 && ascii(u, a, 11) === "ICC_PROFILE") o.icc[u[a + 12]] = u.subarray(a + 14, a + n - 2);
    p += 2 + n;
  }
  o.icc = o.icc.filter(Boolean); o.icc = o.icc.length ? join(o.icc).slice() : null; return o;
}
function tiffTurn(t) { try { const v = new DataView(t.buffer, t.byteOffset, t.byteLength), le = t[0] === 0x49, i = v.getUint32(4, le); for (let k = 0, n = v.getUint16(i, le); k < n; k++) { const e = i + 2 + k * 12; if (v.getUint16(e, le) === 0x112) return v.getUint16(e + 8, le); } } catch { /* none */ } return 1; }
function pngChunks(u, want) { const v = new DataView(u.buffer, u.byteOffset, u.byteLength); for (let p = 8; p < u.length - 12;) { const n = v.getUint32(p), t = ascii(u, p + 4, 4); if (t === want) return u.subarray(p + 8, p + 8 + n); if (t === "IDAT" || t === "IEND") break; p += 12 + n; } return null; }
function riff(u, want) { const v = new DataView(u.buffer, u.byteOffset, u.byteLength); for (let p = 12; p < u.length - 8;) { const n = v.getUint32(p + 4, true); if (ascii(u, p, 4) === want) return u.subarray(p + 8, p + 8 + n); p += 8 + n + (n & 1); } return null; }
const wrap = (d) => P.make(d.width, d.height, d.data instanceof Uint8ClampedArray ? d.data : new Uint8ClampedArray(d.data.buffer, d.data.byteOffset, d.data.byteLength));
const full = (u) => (u.byteOffset || u.byteLength !== u.buffer.byteLength ? u.slice() : u).buffer;

async function decode(u, { all = false } = {}) {       // { frames: [{w, h, data, delay}], type }
  const t = sniff(u); let im;
  try {
    if (t === "jpg") { const i = jpegInfo(u); if (i.parts === 4) throw bad("other", "cmyk"); if (i.w * i.h > 1.2e8) throw bad("memory", "This picture is too big for this device."); im = wrap(await jpgDec(full(u))); if (i.icc) toSRGB(im, i.icc); im = P.exif(im, i.turn); }
    else if (t === "png") { im = wrap(await pngDec(full(u))); const c = pngChunks(u, "iCCP"); if (c) toSRGB(im, unzlibSync(c.subarray(c.indexOf(0) + 2)).slice()); const e = pngChunks(u, "eXIf"); if (e) im = P.exif(im, tiffTurn(e)); }
    else if (t === "webp") { if (riff(u, "ANIM")) throw bad("other", "animated webp"); im = wrap(await webpDec(full(u))); const c = riff(u, "ICCP"), e = riff(u, "EXIF"); if (c) toSRGB(im, c.slice()); if (e) im = P.exif(im, tiffTurn(ascii(e, 0, 4) === "Exif" ? e.subarray(6) : e)); }
    else if (t === "gif") return { type: t, ...gifFrames(u, all) };
    else if (t === "heic") im = await heicFrame(u);
    else throw bad("other", "unknown");
  } catch (e) { if (e.code) throw e; throw bad("broken", "This picture is damaged and can't be read.", String(e)); }
  return { type: t, frames: [im], count: 1 };
}
function gifFrames(u, all) {
  const g = new GifReader(u), W = g.width, H = g.height, n = g.numFrames(), out = []; let c = new Uint8ClampedArray(W * H * 4);
  for (let i = 0; i < (all ? n : 1); i++) { const f = g.frameInfo(i), keep = f.disposal === 3 ? c.slice() : null; g.decodeAndBlitFrameRGBA(i, c); out.push(Object.assign(P.make(W, H, c.slice()), { delay: (f.delay || 10) * 10 })); if (f.disposal === 2) for (let y = f.y; y < f.y + f.height; y++) c.fill(0, (y * W + f.x) * 4, (y * W + f.x + f.width) * 4); if (keep) c = keep; }
  return { frames: out, count: n, loop: g.loopCount() };
}
async function heicFrame(u) {
  if (!heif) throw bad("needs-heif", "needs-heif"); const l = new heif.HeifDecoder().decode(u); if (!l?.length) throw new Error("heic"); const q = l.find((x) => x.is_primary?.()) || l[0], w = q.get_width(), h = q.get_height(), im = P.make(w, h);
  const ok = await new Promise((r) => q.display({ data: im.data, width: w, height: h }, r)); if (!ok) throw new Error("heic pixels"); l.forEach((x) => x.free?.());
  const i = find(u, "colrprof"); if (i > 0) { const n = new DataView(u.buffer, u.byteOffset).getUint32(i - 4); toSRGB(im, u.slice(i + 8, i - 4 + n)); } return im;
}
function find(u, s) { const b = [...s].map((c) => c.charCodeAt(0)), m = Math.min(u.length, 4e6); o: for (let i = 4; i < m; i++) { if (u[i] !== b[0]) continue; for (let j = 1; j < b.length; j++) if (u[i + j] !== b[j]) continue o; return i; } return -1; }
// Camera RAW files carry a finished JPEG inside. The biggest one is used.
function rawPreview(u) {
  let best = null; for (let i = 0; i < u.length - 4; i++) if (u[i] === 0xff && u[i + 1] === 0xd8 && u[i + 2] === 0xff && u[i + 3] !== 0) { const s = u.subarray(i), f = jpegInfo(s); if (f.w > 300 && f.parts === 3 && (!best || f.w * f.h > best.a)) best = { a: f.w * f.h, i }; }
  if (!best) return null; let e = best.i + 2; while (e < u.length - 1 && !(u[e] === 0xff && u[e + 1] === 0xd9 && !(u[e + 2] === 0xff && u[e + 3] >= 0xd0 && u[e + 3] <= 0xd7))) { if (u[e] === 0xff && u[e + 1] >= 0xe0 && u[e + 1] <= 0xef) e += 2 + (u[e + 2] << 8 | u[e + 3]); else e++; } return { bytes: u.slice(best.i, e + 2), turn: tiffTurn(u) };
}

/* ---------- saving ---------- */

const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c; } return t; })();
function chunk(t, d) { const o = new Uint8Array(12 + d.length), v = new DataView(o.buffer); v.setUint32(0, d.length); for (let i = 0; i < 4; i++) o[4 + i] = t.charCodeAt(i); o.set(d, 8); let c = ~0; for (let i = 4; i < 8 + d.length; i++) c = CRC[(c ^ o[i]) & 255] ^ (c >>> 8); v.setUint32(8 + d.length, ~c >>> 0); return o; }
function png(im, colours) {
  const { w, h, data: s } = im, head = new Uint8Array(13), v = new DataView(head.buffer), al = P.hasAlpha(im); v.setUint32(0, w); v.setUint32(4, h); head[8] = 8; const out = [Uint8Array.of(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)];
  if (colours) {
    const pal = palette(im, colours, al), ix = dither(im, pal, al), raw = new Uint8Array((w + 1) * h); for (let y = 0; y < h; y++) raw.set(ix.subarray(y * w, y * w + w), y * (w + 1) + 1);
    head[9] = 3; const pl = new Uint8Array(pal.length * 3), tr = new Uint8Array(pal.length); pal.forEach((c, i) => { pl.set(c.slice(0, 3), i * 3); tr[i] = c[3] ?? 255; }); out.push(chunk("IHDR", head), chunk("PLTE", pl)); if (al) out.push(chunk("tRNS", tr)); out.push(chunk("IDAT", zlibSync(raw, { level: 9, mem: 9 })));
  } else {
    const ch = al ? 4 : 3, n = w * ch, raw = new Uint8Array((n + 1) * h), row = new Uint8Array(n), prev = new Uint8Array(n), F = [0, 1, 2, 3, 4].map(() => new Uint8Array(n)); head[9] = al ? 6 : 2;
    for (let y = 0; y < h; y++) {
      if (al) row.set(s.subarray(y * n, y * n + n)); else for (let x = 0, p = y * w * 4, q = 0; x < w; x++, p += 4) { row[q++] = s[p]; row[q++] = s[p + 1]; row[q++] = s[p + 2]; }
      let bi = 0, bs = Infinity; for (const f of [1, 2, 4]) { const t = F[f]; let sum = 0; for (let i = 0; i < n; i++) { const a = i >= ch ? row[i - ch] : 0, b = prev[i]; let q; if (f === 1) q = a; else if (f === 2) q = b; else { const c = i >= ch ? prev[i - ch] : 0, g = a + b - c, pa = Math.abs(g - a), pb = Math.abs(g - b), pc = Math.abs(g - c); q = pa <= pb && pa <= pc ? a : pb <= pc ? b : c; } const z = t[i] = row[i] - q; sum += z > 127 ? 256 - z : z; } if (sum < bs) { bs = sum; bi = f; } }
      raw[y * (n + 1)] = bi; raw.set(F[bi], y * (n + 1) + 1); prev.set(row);
    }
    out.push(chunk("IHDR", head), chunk("IDAT", zlibSync(raw, { level: 6 })));
  }
  out.push(chunk("IEND", new Uint8Array(0))); return join(out);
}
function sample(im, max = 4e5) { const n = im.w * im.h, k = Math.max(1, Math.ceil(n / max)); if (k === 1) return im.data; const o = new Uint8ClampedArray(Math.ceil(n / k) * 4), s = new Uint32Array(im.data.buffer, im.data.byteOffset, n), d = new Uint32Array(o.buffer); for (let i = 0, j = 0; i < n; i += k) d[j++] = s[i]; return o; }
const palette = (im, n, al) => quantize(sample(im), Math.max(2, n), al ? { format: "rgba4444", oneBitAlpha: false } : { format: "rgb565" });
function dither(im, pal, al, soft = 0.75) {          // Floyd-Steinberg, with a small cache of nearest colours
  const { w, h, data: s } = im, out = new Uint8Array(w * h), seen = new Int16Array(1 << 18).fill(-1), n = pal.length; let e0 = new Float32Array((w + 2) * 3), e1 = new Float32Array((w + 2) * 3);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const p = (y * w + x) * 4, a = s[p + 3], q = (x + 1) * 3, c = [0, 1, 2].map((k) => Math.max(0, Math.min(255, s[p + k] + e0[q + k] * soft))), key = (c[0] >> 3) << 13 | (c[1] >> 3) << 8 | (c[2] >> 3) << 3 | (al ? a >> 5 : 7); let b = seen[key];
      if (b < 0) { let m = 1e12; for (let i = 0; i < n; i++) { const t = pal[i], A = al ? (t[3] ?? 255) - a : 0, r = t[0] - c[0], g = t[1] - c[1], z = t[2] - c[2], d = r * r * 0.9 + g * g * 1.4 + z * z * 0.7 + A * A * 2; if (d < m) { m = d; b = i; } } seen[key] = b; }
      out[y * w + x] = b; if (a > 8) for (let k = 0; k < 3; k++) { const r = c[k] - pal[b][k]; e0[q + 3 + k] += r * 7 / 16; e1[q - 3 + k] += r * 3 / 16; e1[q + k] += r * 5 / 16; e1[q + 3 + k] += r / 16; }
    }
    [e0, e1] = [e1, e0]; e1.fill(0);
  }
  return out;
}
function gif(frames, { loop = 0, colours = 256 } = {}) {
  const g = GIFEncoder(); frames.forEach((f, i) => {
    const al = P.hasAlpha(f), n = al ? colours - 1 : colours, base = al ? P.flatten(f, "#ffffff") : f, pal = quantize(sample(base, 2e5), Math.max(2, n), { format: "rgb565" }), ix = dither(base, pal, false, 0.6); let clear = -1;
    if (al) { clear = pal.length; pal.push([0, 0, 0]); for (let j = 0; j < ix.length; j++) if (f.data[j * 4 + 3] < 128) ix[j] = clear; }
    g.writeFrame(ix, f.w, f.h, { palette: pal, delay: f.delay || 0, transparent: al, transparentIndex: al ? clear : 0, dispose: al ? 2 : 1, ...(i === 0 ? { repeat: frames.length > 1 ? loop : -1 } : {}) });
  }); g.finish(); return g.bytes(); }
async function encode(frames, o) {
  const im = frames[0], img = (x) => ({ data: x.data, width: x.w, height: x.h });
  if (o.type === "jpg") return new Uint8Array(await jpgEnc(img(P.flatten(im, o.back || "#ffffff")), { quality: Math.round(o.quality ?? 88), progressive: true, ...((o.quality ?? 88) >= 90 ? { auto_subsample: false, chroma_subsample: 1 } : {}) }));
  if (o.type === "webp") return new Uint8Array(await webpEnc(img(im), o.lossless ? { lossless: 1, quality: 75, method: 4 } : { quality: Math.round(o.quality ?? 85), method: 4 }));
  if (o.type === "gif") return gif(frames, o);
  return png(im, o.colours);
}

/* ---------- the list of changes ---------- */

const OPS = {
  resize(im, o) { let { w, h } = o; if (o.percent) { w = im.w * o.percent / 100; h = im.h * o.percent / 100; } else if (o.box) { const k = Math.min((o.w || 1e9) / im.w, (o.h || 1e9) / im.h); if (k >= 1 && o.only) return im; w = im.w * k; h = im.h * k; } else { if (!w) w = im.w * h / im.h; if (!h) h = im.h * w / im.w; if (o.only && w >= im.w && h >= im.h) return im; } return P.resize(im, w, h); },
  cropTo: (im, o) => P.crop(im, o.x * im.w, o.y * im.h, o.w * im.w, o.h * im.h), turn: (im, o) => (o.only && (o.only === "wide" ? im.w <= im.h : im.h <= im.w) ? im : P.turn(im, o.deg || 0, o.mirror)), straighten: (im, o) => P.straighten(im, o.deg),
  adjust: (im, o) => P.adjust(im, o.with), hide: (im, o) => P.hide(im, o.boxes, o), stamp: (im, o) => P.stamp(im, o.stamp, o), border: (im, o) => P.border(im, o), corners: (im, o) => P.corners(im, o.share), flatten: (im, o) => P.flatten(im, o.color),
  over: (im, o) => P.over(P.make(im.w, im.h, new Uint8ClampedArray(im.data)), P.resize(o.layer, im.w, im.h)), cut: (im, o) => P.cut(im, o.mask, o.back), room(im, o) { const t = Math.round(o.top * im.h), b = Math.round((o.bottom || 0) * im.h), n = P.flatten(P.make(im.w, im.h + t + b), o.color); return P.over(n, im, 0, t); },
};
const apply = (im, ops = []) => ops.reduce((x, o) => { const y = OPS[o.op](x, o); if (y.w * y.h > 1.3e8) throw bad("memory", "That size is too big for this device. Pick a smaller one."); return y; }, im);
const KEEP = { jpg: "jpg", png: "png", webp: "webp", gif: "gif", heic: "jpg" };

const calls = {
  boot, async heif({ wasm }) { heif = await new Promise((ok, no) => { const m = heifFactory({ wasmBinary: wasm, locateFile: (f) => f }); if (m?.then) m.then(ok, no); else if (m.calledRun || m.HeifDecoder) ok(m); else m.onRuntimeInitialized = () => ok(m); }); },
  sniff: ({ bytes }) => ({ type: sniff(bytes) }), raw: ({ bytes }) => rawPreview(bytes),
  async look({ bytes, max = 1400 }) { const d = await decode(bytes), im = d.frames[0], s = P.fitIn(im, max); return { type: d.type, w: im.w, h: im.h, frames: d.count, alpha: P.hasAlpha(s), pw: s.w, ph: s.h, data: s === im ? s.data.slice() : s.data }; },
  async pixels({ bytes, ops, max }) { let im = apply((await decode(bytes)).frames[0], ops); if (max) im = P.fitIn(im, max); return { data: im.data, w: im.w, h: im.h }; },
  async make({ bytes, pixels, ops, out = {} }) {
    const d = pixels ? { type: "png", frames: [pixels] } : await decode(bytes, { all: true }); let type = out.type && out.type !== "keep" ? out.type : KEEP[d.type] || "png"; if (out.type === "keep" && out.alpha && type === "jpg") type = "png";
    const fr = (type === "gif" ? d.frames : d.frames.slice(0, 1)).map((f) => Object.assign(apply(f, ops), { delay: f.delay })); let q = { ...out, type, loop: Math.max(0, d.loop ?? 0) }, note = "";
    let r = await encode(fr, q);
    if (out.under) ({ r, note } = await under(fr, q, out.under, r)); else if (out.smaller && bytes && !ops?.length && r.length >= bytes.length * 0.97 && KEEP[d.type] === type) return { bytes: bytes.slice(), ext: type, w: fr[0].w, h: fr[0].h, same: true, was: bytes.length };
    return { bytes: r, ext: type, w: fr[0].w, h: fr[0].h, note, was: bytes?.length };
  },
  gif({ shots, w, h, delay, loop, back = "#ffffff", fit = "contain" }) {
    const fr = shots.map((s) => { const k = (fit === "cover" ? Math.max : Math.min)(w / s.w, h / s.h), a = P.resize(P.flatten(s, back), s.w * k, s.h * k), c = P.flatten(P.make(w, h), back); P.over(c, a, (w - a.w) / 2, (h - a.h) / 2); return Object.assign(c, { delay }); }); return { bytes: gif(fr, { loop }), ext: "gif", w, h };
  },
  refine: ({ data, w, h, mask, mw, mh }) => P.refine(P.make(w, h, data), mask, mw, mh),
};
// Lowers quality first, then size, until the file fits.
async function under(fr, q, limit, first) {
  if (first.length <= limit) return { r: first, note: "" }; let best = null, k = 1, scaled = fr;
  for (let round = 0; round < 9; round++) {
    if (q.type === "png" || q.type === "gif") { for (const c of [256, 128, 64, 32]) { const r = await encode(scaled, { ...q, colours: c }); if (r.length <= limit) { best = r; break; } } }
    else { let a = 20, b = 92; while (b - a > 3) { const m = (a + b) >> 1, r = await encode(scaled, { ...q, quality: m, lossless: false }); if (r.length <= limit) { best = r; a = m; } else b = m; } if (!best) { const r = await encode(scaled, { ...q, quality: 20, lossless: false }); if (r.length <= limit) best = r; } }
    if (best) break; k *= 0.78; scaled = fr.map((f) => Object.assign(P.resize(f, Math.max(8, f.w * k), Math.max(8, f.h * k)), { delay: f.delay }));
  }
  if (!best) throw bad("under", "This picture can't be made that small. Allow a bigger size."); if (k < 1) { fr[0] = scaled[0]; return { r: best, note: `Made smaller to ${scaled[0].w} × ${scaled[0].h} px to fit.` }; } return { r: best, note: "" };
}

const bufs = (v, o = []) => { if (ArrayBuffer.isView(v)) o.push(v.buffer); else if (v && typeof v === "object") Object.values(v).forEach((x) => bufs(x, o)); return o; };
if (typeof WorkerGlobalScope !== "undefined" && self instanceof WorkerGlobalScope) {
  self.onmessage = async ({ data: { id, method, args } }) => { try { const result = await calls[method](args); self.postMessage({ id, result }, [...new Set(bufs(result))]); } catch (e) { self.postMessage({ id, error: { code: e.code || (/memory|allocation|Array buffer/i.test(String(e)) ? "memory" : "img"), message: e.code ? e.message : /memory|allocation|Array buffer/i.test(String(e)) ? "This picture is too big for this device." : "This picture couldn't be processed.", detail: e.detail || String(e) } }); } };
} else globalThis.__img = { boot, handle: async (m, a) => calls[m](a) };
