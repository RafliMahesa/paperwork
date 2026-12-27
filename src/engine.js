// PDF engine: opening, drawing, editing and saving all happen here.
// Runs in a Web Worker, never touches the page and never uses the network.
import * as mupdf from "mupdf";
import { zipSync } from "fflate";
import { moreTools } from "./tools.js";
import { TEXT, pathOf, toPdf } from "./shapes.js";

const { Matrix, PDFDocument, Document, Font, Image, Buffer: PBuffer, ColorSpace, Device } = mupdf;
const zipFiles = (files) => { const o = {}; for (const f of files) { let n = f.name, i = 1; while (n in o) n = f.name.replace(/(\.\w+)?$/, ` (${++i})$1`); o[n] = [f.bytes, { level: 0 }]; } return zipSync(o); };
const docs = new Map();
const fontFiles = {};      // "sans-r" -> Uint8Array
const fontCache = {};
let nextId = 1;

export class Pesan extends Error {
  constructor(code, message, extra) { super(message); this.code = code; Object.assign(this, extra); }
}

const n = (v) => { const s = (+v).toFixed(4).replace(/\.?0+$/, ""); return s === "-0" || s === "" ? "0" : s; };
const mat = (m) => m.map(n).join(" ");
const hexColor = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255);
const toRGB = (c) => c.length === 1 ? [c[0], c[0], c[0]] : c.length === 4
  ? [0, 1, 2].map((i) => (1 - c[i]) * (1 - c[3])) : c.slice(0, 3);
const SAVE = { garbage: "deduplicate", compress: "yes", "compress-images": "yes", "compress-fonts": "yes", encrypt: "none" };
const save = (doc, extra) => { if (doc._cjk) doc.subsetFonts(); return doc.saveToBuffer({ ...SAVE, ...extra }).asUint8Array().slice(); };

/* ---------- open and passwords ---------- */

function openPdf(bytes) {
  let d;
  try { d = Document.openDocument(new PBuffer(bytes), "application/pdf"); }
  catch { throw new Pesan("rusak", "This file can't be read as a PDF."); }
  const pdf = d.asPDF();
  if (!pdf) throw new Pesan("rusak", "This file is not a PDF.");
  return pdf;
}

function describe(id) {
  const rec = docs.get(id), d = rec.doc;
  // Order matters: needsPassword() tries an empty password and wipes a key that already works.
  if (!rec.unlocked && d.needsPassword()) return { id, needs: "user" };
  // An owner can forbid changes. That is respected until their password is typed.
  if (rec.encrypted && !d.hasPermission("edit") && !rec.owner) return { id, needs: "owner" };
  const count = d.countPages();
  if (!count) throw new Pesan("kosong", "This PDF has no pages.");
  const pages = [];
  for (let i = 0; i < count; i++) {
    const b = d.loadPage(i).getBounds();
    pages.push({ w: b[2] - b[0], h: b[3] - b[1] });
  }
  return { id, needs: null, encrypted: rec.encrypted, pages };
}

function rec(id) {
  const r = docs.get(id);
  if (!r) throw new Pesan("hilang", "This file was closed. Choose it again.");
  return r;
}

// Fresh unlocked copy that is safe to change, edits so far included.
const copyOf = (id) => openPdf(rec(id).doc.saveToBuffer({ encrypt: "none" }).asUint8Array().slice());

/* ---------- fonts ---------- */

function ourFont(key) {
  if (key === "cjk") return (fontCache.cjk ??= new Font("zh-Hans"));
  if (!fontCache[key]) {
    if (!fontFiles[key]) throw new Pesan("huruf", "Font " + key + " did not load.");
    fontCache[key] = new Font(key, fontFiles[key]);
  }
  return fontCache[key];
}
const styleKey = (family, bold, italic) => family === "script" ? "script-r" : `${family}-${bold ? "b" : ""}${italic ? "i" : ""}${!bold && !italic ? "r" : ""}`;

// Pecah teks jadi potongan huruf, pakai huruf cadangan untuk simbol yang tidak ada.
function shape(text, key) {
  const runs = [], missing = [];
  for (const ch of text) {
    const cp = ch.codePointAt(0);
    let k = key, gid = ourFont(k).encodeCharacter(cp);
    if (gid <= 0) { k = "cadangan-r"; gid = ourFont(k).encodeCharacter(cp); }
    if (gid <= 0) { k = "cjk"; gid = ourFont(k).encodeCharacter(cp); }
    if (gid <= 0) { missing.push(ch); k = key; gid = ourFont(k).encodeCharacter(63); }
    const adv = ourFont(k).advanceGlyph(gid);
    const last = runs[runs.length - 1];
    if (last && last.key === k) { last.gids.push(gid); last.width += adv; }
    else runs.push({ key: k, gids: [gid], width: adv });
  }
  return { runs, width: runs.reduce((a, r) => a + r.width, 0), missing };
}

/* ---------- drawing on a page ---------- */

// Semua koordinat di sini mengikuti tampilan halaman: kiri atas = 0,0, satuan pt,
// jadi halaman yang diputar atau dipotong tetap benar.
class Painter {
  constructor(doc, index) {
    this.doc = doc;
    this.page = doc.loadPage(index);
    this.b = this.page.getBounds();
    this.w = this.b[2] - this.b[0];
    this.h = this.b[3] - this.b[1];
    this.inv = Matrix.invert(this.page.getTransform());
    this.out = [];
    this.res = { Font: {}, XObject: {}, ExtGState: {}, Shading: {} };
    doc._mjFonts ??= {};
    doc._mjSeq ??= 0;
  }
  // matriks tampilan (y ke bawah) -> ruang PDF
  m(a) { return Matrix.concat(Matrix.concat(a, Matrix.translate(this.b[0], this.b[1])), this.inv); }
  name(kind, ref) {
    for (const k in this.res[kind]) if (this.res[kind][k] === ref) return k;
    // PDF yang pernah diedit di sini sudah punya nama Mj…; jangan sampai menimpanya
    const res = this.page.getObject().getInheritable("Resources"), dict = res && res.isDictionary() ? res.get(kind) : null;
    let k;
    do k = "Mj" + kind[0] + (++this.doc._mjSeq); while (dict && dict.isDictionary() && !dict.get(k).isNull());
    this.res[kind][k] = ref;
    return k;
  }
  fontRef(key) { if (key === "cjk") this.doc._cjk = true; return (this.doc._mjFonts[key] ??= this.doc.addFont(ourFont(key))); }
  gs(alpha, blend) {
    if (alpha >= 1 && !blend) return "";
    const o = this.doc.addObject({ Type: "ExtGState", ca: alpha, CA: alpha, ...(blend ? { BM: blend } : {}) });
    return `/${this.name("ExtGState", o)} gs\n`;
  }
  // teks dari titik garis dasar (x,y), miring sebesar angle derajat
  text(str, x, y, size, key, color, { angle = 0, alpha = 1 } = {}) {
    const s = shape(str, key);
    const base = Matrix.concat(Matrix.concat([size, 0, 0, -size, 0, 0], Matrix.rotate(angle)), Matrix.translate(x, y));
    const m = this.m(base);
    let o = `q\n${this.gs(alpha)}${color.map(n).join(" ")} rg\nBT\n`, dx = 0;
    for (const r of s.runs) {
      const f = this.name("Font", this.fontRef(r.key));
      o += `/${f} 1 Tf\n${mat(Matrix.concat(Matrix.translate(dx, 0), m))} Tm\n<${r.gids.map((g) => g.toString(16).padStart(4, "0")).join("")}> Tj\n`;
      dx += r.width;
    }
    this.out.push(o + "ET\nQ\n");
    return s;
  }
  image(img, orient, x, y, w, h, alpha = 1) {
    const ref = this.name("XObject", img);
    // foto HP sering disimpan miring + catatan arah (EXIF); arahkan tegak di sini
    const O = { 1: [1, 0, 0, 1, 0, 0], 2: [-1, 0, 0, 1, 1, 0], 3: [-1, 0, 0, -1, 1, 1], 4: [1, 0, 0, -1, 0, 1],
      5: [0, -1, -1, 0, 1, 1], 6: [0, -1, 1, 0, 0, 1], 7: [0, 1, 1, 0, 0, 0], 8: [0, 1, -1, 0, 1, 0] }[orient || 1];
    const m = this.m(Matrix.concat(O, [w, 0, 0, -h, x, y + h]));
    this.out.push(`q\n${this.gs(alpha)}${mat(m)} cm\n/${ref} Do\nQ\n`);
  }
  shape(o) {
    const st = o.stroke && o.width > 0, fl = o.fill;
    let p = `q\n${mat(this.m(Matrix.identity))} cm\n${this.gs(o.alpha ?? 1, o.blend)}`;
    if (st) p += `${hexColor(o.stroke).map(n).join(" ")} RG ${n(o.width)} w 1 J 1 j\n`;
    if (fl) p += `${hexColor(fl).map(n).join(" ")} rg\n`;
    const op = st && fl ? "B" : fl ? "f" : "S";
    this.out.push(p + o.path + `\n${op}\nQ\n`);
  }
  raw(s) { this.out.push(s); }
  finish() {
    if (!this.out.length) return;
    const d = this.doc, pg = this.page.getObject();
    let res = pg.getInheritable("Resources");
    if (!res || res.isNull()) { res = d.newDictionary(); pg.put("Resources", res); }
    for (const kind in this.res) {
      const names = Object.keys(this.res[kind]);
      if (!names.length) continue;
      let dict = res.get(kind);
      if (dict.isNull()) { dict = d.newDictionary(); res.put(kind, dict); dict = res.get(kind); }
      for (const k of names) dict.put(k, this.res[kind][k]);
    }
    const old = pg.get("Contents"), arr = d.newArray();
    arr.push(d.addStream("q\n", {}));
    if (old.isArray()) for (let i = 0; i < old.length; i++) arr.push(old.get(i));
    else if (!old.isNull()) arr.push(old);
    arr.push(d.addStream("\nQ\n" + this.out.join(""), {}));
    pg.put("Contents", arr);
    this.page.update();
  }
}

/* ---------- images ---------- */

function exifOrientation(b) {
  if (b[0] !== 0xff || b[1] !== 0xd8) return 1;
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let p = 2;
  while (p + 4 < b.length && b[p] === 0xff) {
    const mk = b[p + 1], len = v.getUint16(p + 2);
    if (mk === 0xe1 && v.getUint32(p + 4) === 0x45786966) {
      const t = p + 10, le = v.getUint16(t) === 0x4949;
      const ifd = t + v.getUint32(t + 4, le), cnt = v.getUint16(ifd, le);
      for (let i = 0; i < cnt; i++) {
        const e = ifd + 2 + i * 12;
        if (e + 10 > b.length) break;
        if (v.getUint16(e, le) === 0x112) { const o = v.getUint16(e + 8, le); return o >= 1 && o <= 8 ? o : 1; }
      }
      return 1;
    }
    if (mk === 0xda) break;
    p += 2 + len;
  }
  return 1;
}

function loadImage(bytes) {
  let img;
  try { img = new Image(new PBuffer(bytes)); if (!img.getWidth()) throw 0; }
  catch { throw new Pesan("gambar", "This image can't be read. Save it as JPG or PNG and try again."); }
  let orient = 1;
  try { orient = exifOrientation(bytes); } catch { /* EXIF rusak: anggap tegak */ }
  const sw = orient >= 5;
  return { img, orient, w: sw ? img.getHeight() : img.getWidth(), h: sw ? img.getWidth() : img.getHeight() };
}

/* ---------- reading page text ---------- */

function pageLines(doc, index) {
  const page = doc.loadPage(index), b = page.getBounds();
  let seen = 0, hidden = 0;
  const dev = new Device({ fillText() { seen++; }, strokeText() { seen++; }, ignoreText() { hidden++; } });
  page.runPageContents(dev, Matrix.identity);
  dev.close();
  if (!seen) return { lines: [], under: [], scan: hidden > 0 || pageHasImage(doc, index), hidden: hidden > 0 };

  let lines = [];
  const under = [];          // garis mendatar tipis: calon garis bawah tulisan
  const rules = [];          // garis tegak tabel: pemisah antar kolom
  const ruled = (end, ch) => ch.dir[0] > 0.99 && rules.some((v) => v[0] > end - 1 && v[2] < ch.pos + 1 && v[1] < ch.q[1] + ch.size && v[3] > ch.q[1] + ch.size * 0.4);
  let cur = null;
  const flush = () => {
    if (!cur) return;
    // pecah kalau ada jarak lebar (kolom, tabel)
    const vis = cur.chars.filter((c) => c.c.trim());
    const gaps = vis.slice(1).map((c, i) => (c.pos - vis[i].end) / c.size).filter((g) => g > 0.12).sort((a, b) => a - b);
    const limit = gaps.length >= 4 && gaps[gaps.length >> 1] < 1.2 ? Math.max(0.9, gaps[gaps.length >> 1] * 2.2) : 0.9;   // teks rata kiri-kanan spasinya memang lebar
    let seg = [], lastEnd = null;
    const push = () => {
      while (seg.length && !seg[seg.length - 1].c.trim()) seg.pop();
      while (seg.length && !seg[0].c.trim()) seg.shift();
      if (seg.length) lines.push(seg);
      seg = [];
    };
    for (const ch of cur.chars) {
      if (ch.c.trim()) {
        if (lastEnd !== null && (ch.pos - lastEnd > ch.size * limit || ruled(lastEnd, ch))) push();
        lastEnd = ch.end;
      }
      seg.push(ch);
    }
    push();
    cur = null;
  };
  const st = page.toStructuredText("vectors");
  st.walk({ onVector(v, _f, color) {
    if (v[2] - v[0] < 3 && v[3] - v[1] > 4) rules.push(v);
    else if (v[3] - v[1] < 2.5 && v[2] - v[0] > 3) under.push({ v, color: toRGB(color) });
  } });
  st.walk({
    beginLine(_b, wmode, dir) { flush(); cur = { dir, wmode, chars: [] }; },
    onChar(c, o, font, size, q, color) {
      const [ux, uy] = cur.dir;
      const end = q[2] * ux + q[3] * uy;
      cur.chars.push({ c, x: o[0] - b[0], y: o[1] - b[1], pos: o[0] * ux + o[1] * uy, end, dir: cur.dir,
        font: font.getName(), bold: font.isBold(), italic: font.isItalic(), serif: font.isSerif(), mono: font.isMono(),
        size, color: toRGB(color), q });
    },
    endLine: flush,
  });
  flush();
  lines = joinLines(lines, ruled);
  const out = lines.map((chars, i) => {
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const c of chars) for (let k = 0; k < 8; k += 2) {
      x0 = Math.min(x0, c.q[k] - b[0]); x1 = Math.max(x1, c.q[k] - b[0]);
      y0 = Math.min(y0, c.q[k + 1] - b[1]); y1 = Math.max(y1, c.q[k + 1] - b[1]);
    }
    return { i, chars, box: [x0, y0, x1, y1], text: chars.map((c) => c.c).join("") };
  });
  return { lines: out, under, scan: false, hidden: hidden > 0 };
}

// Satu baris bisa tersimpan dalam beberapa potong (misalnya setelah diedit). Satukan lagi.
function joinLines(lines, ruled) {
  const out = [];
  const base = (c) => c.y * c.dir[0] - c.x * c.dir[1];
  const sorted = lines.map((l, k) => ({ l, k })).sort((a, b) => a.l[0].pos - b.l[0].pos);
  const used = new Set();
  for (const { l, k } of sorted) {
    if (used.has(k)) continue;
    const row = [...l]; used.add(k);
    for (let more = true; more;) {
      more = false;
      const e = row[row.length - 1];
      for (const { l: m, k: j } of sorted) {
        if (used.has(j)) continue;
        const f = m[0], gap = (f.pos - e.end) / e.size;
        if (gap < -0.12 || gap > 0.6 || Math.abs(base(f) - base(e)) > 0.15 || Math.abs(f.dir[0] - e.dir[0]) + Math.abs(f.dir[1] - e.dir[1]) > 0.01 || ruled(e.end, f)) continue;
        if (gap > 0.12) {
          const d = e.end - e.pos;
          row.push({ ...e, c: " ", pos: e.end, end: f.pos, x: e.x + d * e.dir[0], y: e.y + d * e.dir[1],
            q: [e.q[2], e.q[3], f.q[0], f.q[1], e.q[6], e.q[7], f.q[4], f.q[5]] });
        }
        row.push(...m); used.add(j); more = true;
        break;
      }
    }
    out.push({ row, k });
  }
  return out.sort((a, b) => a.k - b.k).map((o) => o.row);
}

function pageHasImage(doc, index) {
  let found = false;
  const dev = new Device({ fillImage() { found = true; }, fillImageMask() { found = true; } });
  doc.loadPage(index).runPageContents(dev, Matrix.identity);
  dev.close();
  return found;
}

/* ---------- reusing the PDF's own fonts ---------- */

const WIN = {};
{
  const hi = "\u20ac\0\u201a\u0192\u201e\u2026\u2020\u2021\u02c6\u2030\u0160\u2039\u0152\0\u017d\0\0\u2018\u2019\u201c\u201d\u2022\u2013\u2014\u02dc\u2122\u0161\u203a\u0153\0\u017e\u0178";
  for (let i = 32; i < 127; i++) WIN[String.fromCharCode(i)] = i;
  [...hi].forEach((c, i) => { if (c !== "\0") WIN[c] = 128 + i; });
  for (let i = 161; i < 256; i++) WIN[String.fromCharCode(i)] = i;
}

function parseToUnicode(src) {
  const map = new Map();       // huruf -> kode
  const str = (h) => { let s = ""; for (let i = 0; i + 3 < h.length; i += 4) s += String.fromCharCode(parseInt(h.slice(i, i + 4), 16)); return s; };
  const put = (u, code) => { if (u && !map.has(u)) map.set(u, code); };
  for (const m of src.matchAll(/beginbfchar([\s\S]*?)endbfchar/g))
    for (const p of m[1].matchAll(/<([0-9a-f]+)>\s*<([0-9a-f]+)>/gi)) put(str(p[2]), parseInt(p[1], 16));
  for (const m of src.matchAll(/beginbfrange([\s\S]*?)endbfrange/g))
    for (const p of m[1].matchAll(/<([0-9a-f]+)>\s*<([0-9a-f]+)>\s*(?:<([0-9a-f]+)>|\[([^\]]*)\])/gi)) {
      const a = parseInt(p[1], 16), z = Math.min(parseInt(p[2], 16), a + 65535);
      if (p[4] !== undefined) [...p[4].matchAll(/<([0-9a-f]+)>/gi)].forEach((q, i) => { if (a + i <= z) put(str(q[1]), a + i); });
      else {
        const s = str(p[3]), head = s.slice(0, -1), last = s.charCodeAt(s.length - 1);
        for (let c = a; c <= z; c++) put(head + String.fromCharCode(last + c - a), c);
      }
    }
  return map;
}

function findFont(doc, index, name) {
  const seen = new Set();
  const look = (res, depth) => {
    if (!res || !res.isDictionary() || depth > 4) return null;
    let hit = null;
    const fonts = res.get("Font");
    if (fonts.isDictionary()) fonts.forEach((f) => { if (!hit && f.isDictionary() && f.get("BaseFont").isName() && f.get("BaseFont").asName() === name) hit = f; });
    if (hit) return hit;
    const xo = res.get("XObject");
    if (xo.isDictionary()) xo.forEach((x) => {
      if (hit || !x.isIndirect() || seen.has(x.asIndirect())) return;
      seen.add(x.asIndirect());
      const r = x.get("Resources");
      if (r.isDictionary()) hit = look(r, depth + 1);
    });
    return hit;
  };
  return look(doc.loadPage(index).getObject().getInheritable("Resources"), 0);
}

// Kembalikan cara menulis huruf memakai huruf asli PDF, atau null kalau tidak aman.
function originalFont(doc, index, name, usedChars) {
  const f = findFont(doc, index, name);
  if (!f) return null;
  const sub = f.get("Subtype").asName();
  const tu = f.get("ToUnicode");
  const uni = tu.isStream() ? parseToUnicode(tu.readStream().asString()) : null;
  if (sub === "Type0") {
    const enc = f.get("Encoding");
    if (!uni || !enc.isName() || enc.asName() !== "Identity-H") return null;
    const df = f.get("DescendantFonts").get(0), w = new Map(), W = df.get("W");
    const dw = df.get("DW").isNumber() ? df.get("DW").asNumber() : 1000;
    if (W.isArray()) for (let i = 0; i < W.length;) {
      const a = W.get(i).asNumber(), nx = W.get(i + 1);
      if (nx.isArray()) { for (let k = 0; k < nx.length; k++) w.set(a + k, nx.get(k).asNumber()); i += 2; }
      else { const z = nx.asNumber(), v = W.get(i + 2).asNumber(); for (let k = a; k <= z && k - a < 65536; k++) w.set(k, v); i += 3; }
    }
    return { ref: f, code(c) { const k = uni.get(c); return k === undefined ? null : { hex: k.toString(16).padStart(4, "0"), adv: (w.get(k) ?? dw) / 1000 }; } };
  }
  if (sub !== "TrueType" && sub !== "Type1" && sub !== "MMType1") return null;
  const W = f.get("Widths"), first = f.get("FirstChar").isNumber() ? f.get("FirstChar").asNumber() : 0;
  if (!W.isArray()) return null;    // huruf standar tanpa tabel lebar: pakai pengganti yang lebarnya sama
  const fd = f.get("FontDescriptor");
  const embedded = fd.isDictionary() && ["FontFile", "FontFile2", "FontFile3"].some((k) => !fd.get(k).isNull());
  if (!embedded) return null;
  const enc = f.get("Encoding");
  const win = enc.isName() && enc.asName() === "WinAnsiEncoding";
  const subset = /^[A-Z]{6}\+/.test(name);
  return { ref: f, code(c) {
    let k = uni?.get(c);
    if (k === undefined && win && WIN[c] !== undefined && (!subset || usedChars().has(name + "\0" + c))) k = WIN[c];
    if (k === undefined || k > 255) return null;
    const wd = k >= first && k - first < W.length ? W.get(k - first).asNumber() : 0;
    return wd > 0 ? { hex: k.toString(16).padStart(2, "0"), adv: wd / 1000 } : null;
  } };
}

function lookalike(c) {
  const s = c.font.replace(/^[A-Z]{6}\+/, "").toLowerCase();
  const bold = c.bold || /bold|black|heavy|semibd|demi/.test(s), italic = c.italic || /italic|oblique/.test(s);
  let fam;
  if (/calibri|carlito/.test(s)) fam = "carlito";
  else if (c.mono || /courier|mono|consol/.test(s)) fam = "mono";
  else if (/arial|helvet|sans|verdana|tahoma|roboto|inter|segoe|open/.test(s)) fam = "sans";
  else if (c.serif || /times|serif|roman|georgia|garamond|cambria|book/.test(s)) fam = "serif";
  else fam = "sans";
  const same = /arial|helvet|liberation|times|courier|calibri|carlito/.test(s);
  return { key: styleKey(fam, bold, italic), same };
}

function usedCharsOf(r) {
  return () => {
    if (r.used) return r.used;
    r.used = new Set();
    const count = Math.min(r.doc.countPages(), 80);
    for (let i = 0; i < count; i++)
      r.doc.loadPage(i).toStructuredText("").walk({ onChar(c, _o, font) { r.used.add(font.getName() + "\0" + c); } });
    return r.used;
  };
}

/* ---------- real removal ---------- */

function redact(doc, index, quads, images, lineArt, text = 0) {
  const page = doc.loadPage(index);
  if (page.getAnnotations().some((a) => a.getType() === "Redact"))
    throw new Pesan("redaksi", "This page has redaction marks that were never applied, so it can't be edited here.");
  const a = page.createAnnotation("Redact");
  a.setQuadPoints(quads);
  page.applyRedactions(false, images, lineArt, text);
}

function keepLinks(doc, index, fn) {
  const before = doc.loadPage(index).getLinks().map((l) => ({ box: l.getBounds(), uri: l.getURI() }));
  fn();
  if (!before.length) return;
  const page = doc.loadPage(index);
  const now = new Set(page.getLinks().map((l) => l.getBounds().map((v) => v.toFixed(0)).join() + l.getURI()));
  for (const l of before) if (!now.has(l.box.map((v) => v.toFixed(0)).join() + l.uri)) page.createLink(l.box, l.uri);
}

// Batalkan = mulai lagi dari salinan awal lalu ulangi semua langkah kecuali yang terakhir.
function step(r, op) {
  r.base ??= r.doc.saveToBuffer({ encrypt: "none" }).asUint8Array().slice();
  r.done ??= []; r.undone ??= [];
  const res = runOp(r, op);
  if (!res?.same) { r.done.push(op); r.undone.length = 0; }
  return res;
}
function runOp(r, op) {
  r.used = null;
  return op.kind === "teks" ? replaceText(r, op.page, op.line, op.old, op.text) : eraseArea(r, op.page, op.box);
}
function eraseArea(r, page, box) {
  const pg = r.doc.loadPage(page), b = pg.getBounds();
  const [x0, y0, x1, y1] = [box[0] + b[0], box[1] + b[1], box[2] + b[0], box[3] + b[1]];
  // A form answer under the box would survive as a field, so it becomes page content first.
  if ([...pg.getWidgets(), ...pg.getAnnotations()].some((w) => { const q = w.getBounds(); return q[0] < x1 && q[2] > x0 && q[1] < y1 && q[3] > y0; })) r.doc.bake(true, true);
  redact(r.doc, page, [[x0, y0, x1, y0, x0, y1, x1, y1]], 2, 1);
}

function replaceText(r, index, lineNo, oldText, text) {
  const { lines, under } = pageLines(r.doc, index), line = lines[lineNo];
  if (!line || line.text !== oldText) throw new Pesan("berubah", "That text has changed. Click it again.");
  text = text.replace(/[\r\n\t]+/g, " ").trimEnd();
  const old = line.chars, oc = old.map((c) => c.c), nc = [...text];
  if (oc.join("") === nc.join("")) return { same: true };
  let p = 0, s = 0;
  while (p < oc.length && p < nc.length && oc[p] === nc[p]) p++;
  while (s < oc.length - p && s < nc.length - p && oc[oc.length - 1 - s] === nc[nc.length - 1 - s]) s++;
  const mid = nc.slice(p, nc.length - s), oldMid = old.slice(p, old.length - s), tail = old.slice(old.length - s);
  const style = oldMid[0] || old[p - 1] || old[0];
  const [ux, uy] = style.dir;
  const startPos = p < old.length ? old[p].pos : old[old.length - 1].end;

  // susun huruf baru: huruf asli kalau semua hurufnya ada, kalau tidak pakai yang mirip
  const fonts = {}, orig = (name) => (name in fonts ? fonts[name] : (fonts[name] = originalFont(r.doc, index, name, usedCharsOf(r))));
  const glyphs = [];
  let missing = [], swapped = null;
  const layout = (chars, st) => {
    const f = orig(st.font), codes = f && chars.map((c) => f.code(c));
    if (f && codes.every((c, i) => c || chars[i] === " ")) {
      const sp = f.code(" ")?.adv ?? 0.25;
      return chars.map((c, i) => ({ c, ref: f.ref, hex: codes[i]?.hex, adv: (codes[i]?.adv ?? sp) * st.size, st }));
    }
    const look = lookalike(st);
    if (!look.same) swapped = st.font.replace(/^[A-Z]{6}\+/, "");
    const res = [];
    for (const c of chars) {
      const sh = shape(c, look.key), g = sh.runs[0];
      missing.push(...sh.missing);
      res.push({ c, key: g.key, hex: g.gids[0].toString(16).padStart(4, "0"), adv: g.width * st.size, st });
    }
    return res;
  };
  let pos = startPos;
  for (const g of layout(mid, style)) { glyphs.push({ ...g, pos }); pos += g.adv; }
  let redrawTail = [];
  if (tail.length) {
    const delta = pos - tail[0].pos;
    if (Math.abs(delta) > 0.02) {
      redrawTail = tail;
      for (let i = 0; i < tail.length;) {       // per gaya yang sama
        let j = i; while (j < tail.length && tail[j].font === tail[i].font && tail[j].size === tail[i].size) j++;
        layout(tail.slice(i, j).map((c) => c.c), tail[i]).forEach((g, k) => {
          // huruf yang sudah pernah dirapatkan tetap serapat itu
          const c = tail[i + k], sx = g.adv > 0 ? (c.end - c.pos) / g.adv : 1;
          glyphs.push({ ...g, st: c, pos: c.pos + delta, sx: sx > 0.5 && sx < 0.97 ? sx : 1 });
        });
        i = j;
      }
    }
  }
  const newEnd = tail.length ? tail[tail.length - 1].end + (redrawTail.length ? pos - tail[0].pos : 0) : pos;
  const oldEnd = old[old.length - 1].end;

  // batas kanan: tulisan di sebelahnya, atau tepi halaman
  let squeeze = 1, tight = false;
  if (ux > 0.99 && newEnd > oldEnd) {
    const W = r.doc.loadPage(index).getBounds(), off = W[0];
    const left = Math.min(...lines.map((l) => l.box[0]));
    let limit = Math.max(off + (W[2] - W[0]) - Math.max(8, Math.min(left, 40)), oldEnd);
    for (const o of lines) if (o !== line && o.box[0] + off >= oldEnd && o.box[1] < line.box[3] - 2 && o.box[3] > line.box[1] + 2)
      limit = Math.min(limit, o.box[0] + off - style.size * 0.3);
    if (newEnd > limit) {
      squeeze = Math.max(0.7, (limit - startPos) / (newEnd - startPos));
      tight = squeeze < 0.9 || startPos + (newEnd - startPos) * squeeze > limit + 0.5;
    }
  }

  if (missing.length) throw new Pesan("simbol", `${[...new Set(missing)].join(" ")} isn't supported yet. Use another character.`);

  // garis bawah ikut bergeser bersama tulisannya
  const moved = [];
  if (ux > 0.99 && (redrawTail.length || mid.length !== oldMid.length)) {
    const off = r.doc.loadPage(index).getBounds(), y = style.y + off[1];
    const midEnd = tail.length ? tail[0].pos : oldEnd, midNew = tail.length ? pos : newEnd;
    const to = (x) => {
      const nx = x <= startPos ? x : x >= midEnd - 0.5 ? x + midNew - midEnd : startPos + (x - startPos) * (midNew - startPos) / (midEnd - startPos || 1);
      return nx <= startPos ? nx : startPos + (nx - startPos) * squeeze;
    };
    for (const g of under) if (g.v[1] > y && g.v[3] < y + style.size * 0.35 && g.v[0] >= old[0].pos - 2 && g.v[2] <= oldEnd + 2 && g.v[2] > startPos + 1)
      moved.push({ ...g, x0: to(g.v[0]) - off[0], x1: to(g.v[2]) - off[0], y0: (g.v[1] + g.v[3]) / 2 - off[1] - style.size * 0.03, h: style.size * 0.06 });
  }

  {
    for (const g of moved) {
      const [a, b, c, d] = [g.v[0] - 0.5, g.v[1] - 0.3, g.v[2] + 0.5, g.v[3] + 0.3];
      keepLinks(r.doc, index, () => redact(r.doc, index, [[a, b, c, b, a, d, c, d]], 0, 1, 1));
    }
    const gone = [...oldMid, ...redrawTail].filter((c) => c.c.trim() || c.end > c.pos);
    if (gone.length) keepLinks(r.doc, index, () => redact(r.doc, index, gone.map(charBand), 0, 0));
    const pt = new Painter(r.doc, index);
    // titik awal di tampilan
    const at = p < old.length ? old[p] : { x: old[old.length - 1].x + (startPos - old[old.length - 1].pos) * ux, y: old[old.length - 1].y + (startPos - old[old.length - 1].pos) * uy };
    let body = "", lastColor = "";
    for (const g of glyphs) {
      if (g.hex === undefined || !g.c.trim() && !g.hex) continue;
      const d = (g.pos - startPos) * squeeze, sz = g.st.size;
      const m = pt.m([sz * ux * squeeze * (g.sx ?? 1), sz * uy * squeeze * (g.sx ?? 1), sz * uy, -sz * ux, at.x + d * ux, at.y + d * uy]);
      const fn = pt.name("Font", g.ref || pt.fontRef(g.key));
      const col = g.st.color.map(n).join(" ") + " rg\n";
      body += (col !== lastColor ? col : "") + `/${fn} 1 Tf ${mat(m)} Tm <${g.hex}> Tj\n`;
      lastColor = col;
    }
    if (body) pt.raw(`q\nBT\n${body}ET\nQ\n`);
    for (const g of moved) if (g.x1 > g.x0) pt.raw(`q\n${mat(pt.m(Matrix.identity))} cm\n${g.color.map(n).join(" ")} rg ${[g.x0, g.y0, g.x1 - g.x0, g.h].map(n).join(" ")} re f\nQ\n`);
    pt.finish();
  }
  return { swapped, tight };
}

// Pita tipis di tengah huruf, supaya baris di atas dan bawahnya tidak ikut terhapus.
function charBand(c) {
  const q = c.q, mix = (a, b, t) => a + (b - a) * t;
  // q = kiri atas, kanan atas, kiri bawah, kanan bawah
  const L = (t) => [mix(q[0], q[4], t), mix(q[1], q[5], t)], R = (t) => [mix(q[2], q[6], t), mix(q[3], q[7], t)];
  const P = (h, t) => [mix(L(t)[0], R(t)[0], h), mix(L(t)[1], R(t)[1], h)];
  return [...P(0.4, 0.45), ...P(0.6, 0.45), ...P(0.4, 0.55), ...P(0.6, 0.55)];
}

/* ---------- objects placed in the editor ---------- */

function drawItem(pt, o, images) {
  const missing = [];
  if (o.t === "text") {
    const key = styleKey(o.font, o.bold, o.italic), col = hexColor(o.color);
    o.text.split("\n").forEach((ln, i) => {
      if (ln) missing.push(...pt.text(ln, o.x, o.y + o.size * (TEXT.base + i * TEXT.line), o.size, key, col).missing);
    });
  } else if (o.t === "image") {
    const im = images(o.img);
    pt.image(im.ref, im.orient, o.x, o.y, o.w, o.h);
  } else if (o.t === "hl") {
    pt.shape({ fill: o.color, blend: "Multiply", path: toPdf(pathOf(o)) });
  } else {
    pt.shape({ stroke: o.color, width: o.width, fill: o.fill, path: toPdf(pathOf(o)) });
  }
  return missing;
}

/* ---------- commands ---------- */

const api = {
  fonts(files) { Object.assign(fontFiles, files); },

  open({ bytes }) {
    const doc = openPdf(bytes), id = nextId++;
    const enc = !doc.getTrailer().get("Encrypt").isNull();
    docs.set(id, { doc, encrypted: enc, unlocked: enc && !doc.needsPassword(), owner: false });
    try { return describe(id); } catch (e) { api.close({ id }); throw e; }
  },
  auth({ id, password }) {
    const r = rec(id), a = r.doc.authenticatePassword(password);
    // MuPDF: 1 = tidak perlu sandi, 2 = sandi pembuka, 4 = sandi pemilik
    if (a > 1) { r.unlocked = true; r.good = password; }
    else if (r.unlocked) r.doc.authenticatePassword(r.good ?? "");   // pulihkan kunci setelah salah ketik
    if (a & 4) r.owner = true;
    const d = describe(id);
    if (!a || (d.needs === "owner" && !(a & 4))) return { ...d, wrong: !(a & 2) };
    return d;
  },
  close({ id }) { const r = docs.get(id); if (r) { docs.delete(id); r.doc.destroy(); } },

  render({ id, page, scale, maxPixels = 16e6 }) {
    const pg = rec(id).doc.loadPage(page), b = pg.getBounds();
    const px = (b[2] - b[0]) * (b[3] - b[1]) * scale * scale;
    if (px > maxPixels) scale *= Math.sqrt(maxPixels / px);
    const pm = pg.toPixmap(Matrix.scale(scale, scale), ColorSpace.DeviceRGB, false, true);
    const w = pm.getWidth(), h = pm.getHeight(), st = pm.getStride(), src = pm.getPixels();
    const data = new Uint8ClampedArray(w * h * 4);
    for (let y = 0, d = 0; y < h; y++) for (let x = 0, s = y * st; x < w; x++, s += 3, d += 4) {
      data[d] = src[s]; data[d + 1] = src[s + 1]; data[d + 2] = src[s + 2]; data[d + 3] = 255;
    }
    pm.destroy();
    return { w, h, data };
  },

  /* edit */
  lines({ id, page }) {
    const r = pageLines(rec(id).doc, page);
    return { scan: r.scan, hidden: r.hidden, lines: r.lines.map((l) => ({ i: l.i, box: l.box, text: l.text, size: l.chars[0].size, flat: l.chars[0].dir[0] > 0.99 })) };
  },
  replace({ id, page, line, old, text }) { return step(rec(id), { kind: "teks", page, line, old, text }) ?? {}; },
  erase({ id, page, box }) { step(rec(id), { kind: "area", page, box }); },
  undo({ id }) {
    const r = rec(id), op = r.done?.pop();
    if (!op) return;
    r.undone.push(op);
    r.doc.destroy();
    r.doc = openPdf(r.base.slice());
    for (const o of r.done) runOp(r, o);
  },
  redo({ id }) {
    const r = rec(id), op = r.undone?.pop();
    if (op) { runOp(r, op); r.done.push(op); }
  },
  burn({ id, items, images }) {
    const doc = copyOf(id), cache = {}, missing = new Set();
    const get = (k) => (cache[k] ??= (() => { const im = loadImage(images[k]); return { ref: doc.addImage(im.img), orient: im.orient }; })());
    for (const pg of Object.keys(items)) {
      if (!items[pg].length) continue;
      const pt = new Painter(doc, +pg);
      for (const o of items[pg]) drawItem(pt, o, get).forEach((c) => missing.add(c));
      pt.finish();
    }
    return { bytes: save(doc), missing: [...missing] };
  },
  unsupported({ text, font }) { return [...new Set(shape(text.replace(/\n/g, ""), styleKey(font)).missing)]; },

  /* alat dasar */
  merge({ ids }) {
    const out = new PDFDocument(), jump = [];
    for (const id of ids) {
      const src = copyOf(id);
      src.bake(true, true);      // isian formulir dan catatan ikut jadi isi halaman
      const map = out.newGraftMap(), base = out.countPages(), count = src.countPages();
      for (let i = 0; i < count; i++) {
        map.graftPage(-1, src, i);
        for (const l of src.loadPage(i).getLinks()) {
          const to = l.isExternal() ? l.getURI() : null;
          const dest = to ? -1 : src.resolveLink(l);
          if (to || dest >= 0) jump.push({ at: base + i, box: l.getBounds(), uri: to, dest: base + dest });
        }
      }
    }
    for (const j of jump) out.loadPage(j.at).createLink(j.box, j.uri ?? `#page=${j.dest + 1}`);
    return { bytes: save(out), pages: out.countPages() };
  },
  extract({ id, pages }) {
    const doc = copyOf(id);
    doc.rearrangePages(pages);
    return { bytes: save(doc), pages: pages.length };
  },
  split({ id, groups, names }) {
    const files = groups.map((g, i) => ({ name: names[i], bytes: api.extract({ id, pages: g }).bytes }));
    return { bytes: zipFiles(files), count: files.length };
  },
  arrange({ id, order }) {
    const doc = copyOf(id);
    doc.rearrangePages(order.map((o) => o.page));
    order.forEach((o, i) => {
      if (!o.rot) return;
      const pg = doc.loadPage(i).getObject(), cur = pg.getInheritable("Rotate");
      pg.put("Rotate", (((cur && cur.isNumber() ? cur.asNumber() : 0) + o.rot) % 360 + 360) % 360);
    });
    return { bytes: save(doc), pages: order.length };
  },
  imagePng({ bytes }) {            // TIFF, PSD, BMP, JPEG 2000 and print-colour JPEGs become a normal PNG
    let p = loadImage(bytes).img.toPixmap(); const c = p.getColorSpace(); if (!c || c.getNumberOfComponents() !== 3 || !/RGB/.test(c.getName?.() || "RGB")) p = p.convertToColorSpace(ColorSpace.DeviceRGB, true);
    return { bytes: new Uint8Array(p.asPNG()).slice() };
  },
  imageInfo({ bytes }) { const i = loadImage(bytes); return { w: i.w, h: i.h }; },
  imagesToPdf({ images, size, margin }) {
    const doc = new PDFDocument();
    images.forEach((bytes, i) => {
      const im = loadImage(bytes);
      let W, H;
      if (size === "fit") {
        const k = Math.min(1, 1400 / Math.max(im.w, im.h)) * 0.75;   // 96 dpi, dibatasi
        W = im.w * k + margin * 2; H = im.h * k + margin * 2;
      } else { [W, H] = im.w > im.h ? [841.89, 595.28] : [595.28, 841.89]; }
      doc.insertPage(-1, doc.addPage([0, 0, W, H], 0, {}, ""));
      const s = Math.min((W - margin * 2) / im.w, (H - margin * 2) / im.h), w = im.w * s, h = im.h * s;
      const pt = new Painter(doc, i);
      pt.image(doc.addImage(im.img), im.orient, (W - w) / 2, (H - h) / 2, w, h);
      pt.finish();
    });
    return { bytes: save(doc), pages: images.length };
  },
  toJpg({ id, pages, dpi, names }) {
    const doc = rec(id).doc, files = [];
    let reduced = false;
    pages.forEach((p, i) => {
      const pg = doc.loadPage(p), b = pg.getBounds();
      let s = dpi / 72;
      const px = (b[2] - b[0]) * (b[3] - b[1]) * s * s;
      if (px > 50e6) { s *= Math.sqrt(50e6 / px); reduced = true; }
      const pm = pg.toPixmap(Matrix.scale(s, s), ColorSpace.DeviceRGB, false, true);
      pm.setResolution(Math.round(s * 72), Math.round(s * 72));
      files.push({ name: names[i], bytes: pm.asJPEG(88, false).slice() });
      pm.destroy();
    });
    return files.length === 1 ? { bytes: files[0].bytes, single: true, reduced } : { bytes: zipFiles(files), count: files.length, reduced };
  },
  number({ id, pages, format, start, pos, size, color, font, margin }) {
    const doc = copyOf(id), last = start + pages.length - 1, col = hexColor(color), key = styleKey(font);
    pages.forEach((p, i) => {
      const pt = new Painter(doc, p);
      const t = format.replace(/\{n\}/g, start + i).replace(/\{total\}/g, last);
      const w = shape(t, key).width * size;
      const x = pos.includes("left") ? margin : pos.includes("right") ? pt.w - margin - w : (pt.w - w) / 2;
      const y = pos.includes("top") ? margin + size * 0.75 : pt.h - margin;
      pt.text(t, x, y, size, key, col);
      pt.finish();
    });
    return { bytes: save(doc), pages: doc.countPages() };
  },
  watermark({ id, pages, text, layout, alpha, color, scale, font }) {
    const doc = copyOf(id), col = hexColor(color), key = styleKey(font, true), missing = new Set();
    for (const p of pages) {
      const pt = new Painter(doc, p), unit = shape(text, key).width || 1;
      const put = (cx, cy, size, angle) => {
        const r = angle * Math.PI / 180, w = unit * size, up = size * 0.35;
        // geser supaya titik tengah tulisan jatuh di (cx,cy)
        const x = cx - Math.cos(r) * w / 2 - Math.sin(r) * up, y = cy - Math.sin(r) * w / 2 + Math.cos(r) * up;
        pt.text(text, x, y, size, key, col, { angle, alpha }).missing.forEach((c) => missing.add(c));
      };
      if (layout === "tile") {
        const size = Math.min(pt.w, pt.h) * 0.06 * scale, dx = unit * size + size * 2.5, dy = size * 5;
        const R = Math.hypot(pt.w, pt.h) / 2, a = -30, c = Math.cos(a * Math.PI / 180), s = Math.sin(a * Math.PI / 180);
        let row = 0;
        for (let v = -R; v <= R; v += dy, row++) for (let u = -R - dx + (row % 2) * dx / 2; u <= R + dx; u += dx) {
          const x = pt.w / 2 + u * c - v * s, y = pt.h / 2 + u * s + v * c, reach = dx / 2;
          if (x > -reach && x < pt.w + reach && y > -reach && y < pt.h + reach) put(x, y, size, a);
        }
      } else {
        const diag = layout === "diagonal", angle = diag ? -Math.atan2(pt.h, pt.w) * 180 / Math.PI : 0;
        const room = diag ? Math.hypot(pt.w, pt.h) * 0.62 : pt.w * 0.8;
        put(pt.w / 2, pt.h / 2, Math.min(room / unit, Math.min(pt.w, pt.h) * 0.22) * scale, angle);
      }
      pt.finish();
    }
    return { bytes: save(doc), pages: doc.countPages(), missing: [...missing] };
  },
  lock({ id, password }) {
    const doc = copyOf(id);
    const bytes = save(doc, { encrypt: "aes-256", "user-password": password, "owner-password": password });
    const chk = openPdf(bytes.slice());      // pastikan benar-benar terkunci dan bisa dibuka lagi
    if (!chk.needsPassword() || chk.authenticatePassword(password) < 2) throw new Pesan("kunci", "That password didn't work. Try another one.");
    return { bytes };
  },
  unlock({ id }) {
    if (!rec(id).encrypted) throw new Pesan("tidakterkunci", "This PDF isn't locked.");
    return { bytes: save(copyOf(id)) };   // dua langkah: buka kunci dulu, baru rapikan
  },
};

Object.assign(api, moreTools({ api, docs, rec, copyOf, openPdf, save, Painter, shape, ourFont, styleKey, loadImage, pageLines, redact, keepLinks, hexColor, n, mat, zipFiles, Pesan }));

export async function handle(method, args) {
  if (!Object.hasOwn(api, method)) throw new Error("unknown command: " + method);
  try { return await api[method](args); }
  catch (e) {
    if (e instanceof Pesan) throw e;
    console.error(e);
    throw new Pesan("gagal", "Something went wrong with this file.", { detail: String(e && e.message || e) });
  }
}
