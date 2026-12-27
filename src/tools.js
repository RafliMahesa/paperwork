// Every tool beyond the basics. Receives the engine's helpers and returns more commands.
import * as mupdf from "mupdf";
import { makeLayout } from "./layout.js";
import { readDocx } from "./docx-in.js";
import { readXlsx, layoutXlsx } from "./xlsx-in.js";
import { readPptx } from "./pptx-in.js";
import { makeStructure } from "./structure.js";
import { toDocx, toXlsx, toPptx, toMarkdown, toText } from "./office-out.js";
import { toPdf, pathOf } from "./shapes.js";
import { strFromU8 } from "fflate";

const { Matrix, PDFDocument, ColorSpace, Device, DrawDevice, Pixmap, Image } = mupdf;
const RGB = ColorSpace.DeviceRGB, GRAY = ColorSpace.DeviceGray;

// The page list sits at the end of most PDFs, so a cut-off file loses it while the pages are still there. Rebuild it from them.
function salvage(d) {
  const kids = d.newArray(), node = d.addObject({ Type: "Pages" }); let c = 0;
  for (let i = 1, m = d.countObjects(); i < m; i++) try {
    const o = d.newIndirect(i), r = o.resolve(); if (!r.isDictionary() || !r.get("Type").isName() || r.get("Type").asName() !== "Page") continue;
    if (r.get("MediaBox").isNull()) { let box = null; try { box = r.getInheritable("MediaBox"); } catch { /* parent lost */ } r.put("MediaBox", box && box.isArray() ? box : [0, 0, 595, 842]); }
    if (r.get("Resources").isNull()) { let res = null; try { res = r.getInheritable("Resources"); } catch { /* parent lost */ } r.put("Resources", res && !res.isNull() ? res : {}); }
    r.put("Parent", node); kids.push(o); c++;
  } catch { /* unreadable object */ }
  if (!c) return 0;
  node.put("Kids", kids); node.put("Count", c); d.getTrailer().put("Root", d.addObject({ Type: "Catalog", Pages: node })); return c;
}

export function moreTools({ api, docs, rec, copyOf, openPdf, save, Painter, shape, ourFont, styleKey, loadImage, pageLines, redact, hexColor, n, mat, zipFiles, Pesan }) {
  const memo = new Map();
  const measure = (t, key) => { const k = key + "\0" + t; let w = memo.get(k); if (w === undefined) { w = shape(t, key).width; if (memo.size > 60000) memo.clear(); memo.set(k, w); } return w; };
  const L = makeLayout(measure), S = makeStructure({ pageLines, mupdf });
  const allPages = (id) => Array.from({ length: rec(id).doc.countPages() }, (_, i) => i);
  // Form answers and comments sit on top of the page. Made part of it first, they can be searched and really removed.
  const flat = (id) => { const d = copyOf(id); d.bake(true, true); return d; };

  /* ---------- drawing ops -> pages ---------- */
  function geometry(o) {
    const { x, y, w, h } = o, m = Math.min(w, h), a = Number.isFinite(o.adj) ? o.adj / 100000 : null;
    const P = (pts) => [...pts.map(([px, py], i) => [i ? "L" : "M", x + (o.fh ? 1 - px : px) * w, y + (o.fv ? 1 - py : py) * h]), ["Z"]];
    if (o.path) return o.path;
    switch (o.geom) {
      case "ellipse": case "flowChartConnector": return pathOf({ t: "ellipse", x, y, w, h });
      case "roundRect": case "flowChartAlternateProcess": case "round2SameRect": case "wedgeRoundRectCallout": { const r = m * Math.min(0.5, o.geom === "wedgeRoundRectCallout" ? 0.16 : a ?? 0.16667), k = r * 0.4477; return [["M", x + r, y], ["L", x + w - r, y], ["C", x + w - k, y, x + w, y + k, x + w, y + r], ["L", x + w, y + h - r], ["C", x + w, y + h - k, x + w - k, y + h, x + w - r, y + h], ["L", x + r, y + h], ["C", x + k, y + h, x, y + h - k, x, y + h - r], ["L", x, y + r], ["C", x, y + k, x + k, y, x + r, y], ["Z"]]; }
      case "triangle": case "flowChartExtract": return P([[a ?? 0.5, 0], [1, 1], [0, 1]]);
      case "rtTriangle": return P([[0, 0], [1, 1], [0, 1]]);
      case "diamond": case "flowChartDecision": return P([[0.5, 0], [1, 0.5], [0.5, 1], [0, 0.5]]);
      case "parallelogram": case "flowChartInputOutput": { const d = (a ?? 0.25) * m / w; return P([[d, 0], [1, 0], [1 - d, 1], [0, 1]]); }
      case "trapezoid": { const d = (a ?? 0.25) * m / w; return P([[d, 0], [1 - d, 0], [1, 1], [0, 1]]); }
      case "hexagon": { const d = (a ?? 0.25) * m / w; return P([[d, 0], [1 - d, 0], [1, 0.5], [1 - d, 1], [d, 1], [0, 0.5]]); }
      case "pentagon": return P([[0.5, 0], [1, 0.38], [0.81, 1], [0.19, 1], [0, 0.38]]);
      case "octagon": return P([[0.29, 0], [0.71, 0], [1, 0.29], [1, 0.71], [0.71, 1], [0.29, 1], [0, 0.71], [0, 0.29]]);
      case "rightArrow": case "leftArrow": { const d = Math.min(1, m * 0.5 / w), q = [[0, 0.25], [1 - d, 0.25], [1 - d, 0], [1, 0.5], [1 - d, 1], [1 - d, 0.75], [0, 0.75]]; return P(o.geom === "leftArrow" ? q.map(([u, v]) => [1 - u, v]) : q); }
      case "upArrow": case "downArrow": { const d = Math.min(1, m * 0.5 / h), q = [[0.25, 0], [0.75, 0], [0.75, 1 - d], [1, 1 - d], [0.5, 1], [0, 1 - d], [0.25, 1 - d]]; return P(o.geom === "upArrow" ? q.map(([u, v]) => [u, 1 - v]) : q); }
      case "homePlate": { const d = (a ?? 0.5) * m / w; return P([[0, 0], [1 - d, 0], [1, 0.5], [1 - d, 1], [0, 1]]); }
      case "chevron": { const d = (a ?? 0.5) * m / w; return P([[0, 0], [1 - d, 0], [1, 0.5], [1 - d, 1], [0, 1], [d, 0.5]]); }
      case "star5": return P(Array.from({ length: 10 }, (_, i) => { const r = i % 2 ? 0.2 : 0.5, t = -Math.PI / 2 + i * Math.PI / 5; return [0.5 + r * Math.cos(t), 0.5 + r * Math.sin(t)]; }));
      case "plus": case "mathPlus": { const d = 0.25; return P([[d, 0], [1 - d, 0], [1 - d, d], [1, d], [1, 1 - d], [1 - d, 1 - d], [1 - d, 1], [d, 1], [d, 1 - d], [0, 1 - d], [0, d], [d, d]]); }
      default: return pathOf({ t: "rect", x, y, w, h });
    }
  }
  function paint(doc, pages, images = {}) {
    const refs = {}, missing = new Set(), links = [];
    const img = (k) => (refs[k] ??= (() => { try { const i = loadImage(images[k]); return { ref: doc.addImage(i.img), orient: i.orient }; } catch { return { bad: true }; } })());
    for (const p of pages) {
      doc.insertPage(-1, doc.addPage([0, 0, p.w, p.h], 0, {}, "")); const at = doc.countPages() - 1, pt = new Painter(doc, at), I = pt.m(Matrix.identity);
      for (const o of p.ops) {
        if (o.rot) { const [d, cx, cy] = o.rot, R = Matrix.concat(Matrix.concat(Matrix.translate(-cx, -cy), Matrix.rotate(d)), Matrix.translate(cx, cy)); pt.raw(`q\n${mat(Matrix.concat(Matrix.concat(Matrix.invert(I), R), I))} cm\n`); }
        if (o.k === "t") { if (o.text.trim()) pt.text(o.text, o.x, o.y, o.size, o.key, hexColor(o.color)).missing.forEach((c) => missing.add(c)); }
        else if (o.k === "rect") { if (o.w > 0 && o.h > 0 && o.fill) pt.shape({ fill: o.fill, path: toPdf(pathOf({ t: "rect", ...o })) }); }
        else if (o.k === "img") {
          const r = img(o.key); if (r.bad) continue; const c = o.crop && o.crop.some((v) => v) ? o.crop : null;
          if (c || o.clip === "ellipse" || o.clip === "roundRect") pt.raw(`q\n${mat(I)} cm\n${toPdf(geometry({ ...o, geom: o.clip || "rect", adj: NaN }))} W n\n${mat(Matrix.invert(I))} cm\n`);
          if (c) { const W = o.w / (1 - c[0] - c[2] || 1), H = o.h / (1 - c[1] - c[3] || 1); pt.image(r.ref, r.orient, o.x - W * c[0], o.y - H * c[1], W, H); } else pt.image(r.ref, r.orient, o.x, o.y, o.w, o.h);
          if (c || o.clip === "ellipse" || o.clip === "roundRect") pt.raw("Q\n");
        } else if (o.k === "line") { pt.shape({ stroke: o.color, width: o.width, path: toPdf(pathOf({ t: o.arrow ? "arrow" : "line", ...o })) }); }
        else if (o.k === "shape") pt.shape({ fill: o.fill, stroke: o.stroke, width: o.width, alpha: o.alpha, path: toPdf(geometry(o)) });
        else if (o.k === "grad") {
          const t = o.ang * Math.PI / 180, cx = o.x + o.w / 2, cy = o.y + o.h / 2, r = Math.abs(o.w / 2 * Math.cos(t)) + Math.abs(o.h / 2 * Math.sin(t));
          const sh = doc.addObject({ ShadingType: 2, ColorSpace: "DeviceRGB", Coords: [cx - r * Math.cos(t), cy - r * Math.sin(t), cx + r * Math.cos(t), cy + r * Math.sin(t)], Extend: [true, true], Function: { FunctionType: 2, Domain: [0, 1], C0: hexColor(o.from), C1: hexColor(o.to), N: 1 } });
          pt.raw(`q\n${mat(I)} cm\n${[o.x, o.y, o.w, o.h].map(n).join(" ")} re W n\n/${pt.name("Shading", sh)} sh\nQ\n`);
        } else if (o.k === "link") links.push({ at, box: [o.x, o.y, o.x + o.w, o.y + o.h], uri: o.uri });
        if (o.rot) pt.raw("Q\n");
      }
      pt.finish();
    }
    for (const l of links) doc.loadPage(l.at).createLink(l.box, l.uri);
    return [...missing];
  }
  function finishNew(pages, images) {
    if (!pages.length) throw new Pesan("empty", "There's nothing to convert in this file.");
    const doc = new PDFDocument(), missing = paint(doc, pages, images); return { bytes: save(doc), pages: pages.length, missing };
  }

  /* ---------- simple blocks (HTML, Markdown, AI answers) ---------- */
  // blocks come from the page as plain data: { type:"h1".."h6"|"p"|"li"|"pre"|"quote"|"hr"|"table"|"img", runs, ... }
  function simpleDoc({ blocks, title, size = 11, font = "carlito", paper = "a4", margin = 56 }) {
    const [w, h] = paper === "letter" ? [612, 792] : [595.3, 841.9], out = [], images = {};
    const run = (r, d) => ({ font, color: "#111111", ...d, ...r, size: r.size || d?.size || size, link: r.link && /^(https?|mailto):/i.test(r.link) ? r.link : undefined });
    for (const b of blocks) {
      const m = b.type.match(/^h([1-6])$/);
      if (m) { const s = size * [2, 1.55, 1.28, 1.12, 1, 0.95][m[1] - 1]; out.push({ type: "p", keep: true, before: s * 0.9, after: s * 0.35, align: b.align, line: { mult: 1.1 }, size: s, runs: b.runs.map((r) => run({ ...r, size: undefined }, { size: s, bold: true })) }); }
      else if (b.type === "pre") out.push({ type: "p", before: 6, after: 8, left: 8, right: 8, shade: "#f1f2f5", size: size * 0.88, runs: b.runs.flatMap((r) => r.text.replace(/\t/g, "    ").split("\n").flatMap((t, i) => [...(i ? [{ br: "line", size: size * 0.88 }] : []), run({ ...r, text: t || " " }, { font: "mono", size: size * 0.88 })])) });
      else if (b.type === "hr") out.push({ type: "p", before: 4, after: 8, size: 3, runs: [], rule: { w: 0.75, c: "#b8bcc6" } });
      else if (b.type === "img") { images[b.key] = b.bytes; let i; try { i = loadImage(b.bytes); } catch { continue; } const W = Math.min(b.w || i.w * 0.75, w - margin * 2), H = W * i.h / i.w, k = Math.min(1, (h - margin * 2 - 10) / H); out.push({ type: "p", before: 4, after: 6, align: b.align, runs: [{ image: { key: b.key, w: W * k, h: H * k }, size }] }); }
      else if (b.type === "table") {
        const C = Math.max(1, ...b.rows.map((r) => r.reduce((a, c) => a + (c.span || 1), 0))), need = Array(C).fill(20);
        for (const r of b.rows) { let c = 0; for (const x of r) { if ((x.span || 1) === 1) need[c] = Math.max(need[c], Math.min(240, x.runs.reduce((a, q) => a + measure(q.text || "", styleKey(font, q.bold || x.head)) * size, 0) + 13)); c += x.span || 1; } }
        const tot = need.reduce((a, q) => a + q, 0), room = w - margin * 2, k = tot > room ? room / tot : 1, line = { w: 0.6, c: "#b8bcc6" };
        out.push({ type: "p", runs: [], size: 4, line: { exact: 4 } }, { type: "t", cols: need.map((q) => q * k), rows: b.rows.map((r, ri) => ({ header: ri === 0 && r.every((x) => x.head), cells: r.map((x) => ({ span: x.span || 1, pad: [3.5, 6, 3.5, 6], shade: x.head ? "#f1f2f5" : undefined, borders: { t: line, b: line, l: line, r: line }, valign: "center", blocks: [{ type: "p", align: x.align, size, runs: x.runs.map((q) => run(q, { bold: x.head })) }] })) })) }, { type: "p", runs: [], size: 6, line: { exact: 8 } });
      } else { const lv = b.level || 0, left = (b.type === "li" ? 18 + lv * 18 : b.type === "quote" ? 18 : b.left || 0); out.push({ type: "p", before: b.type === "li" ? 1 : 0, after: b.type === "li" ? 3 : size * 0.7, left, align: b.align, line: { mult: 1.18 }, size, runs: b.runs.map((r) => r.br ? { ...r, size } : run(r, b.type === "quote" ? { italic: true, color: "#4b5060" } : {})), marker: b.type === "li" ? { text: b.mark || "•", font: b.mark ? font : "sans", size, x: left - (b.mark ? 5 : 12), align: b.mark ? "right" : "left", color: "#111111" } : undefined }); }
    }
    return { doc: { page: { w, h, mt: margin, mr: margin, mb: margin, ml: margin }, blocks: out }, images, title };
  }
  function mdBlocks(src) {
    const out = [], ls = src.replace(/\r\n?/g, "\n").split("\n"); let i = 0;
    const inline = (t) => { const rs = []; const re = /(\*\*\*|___)(.+?)\1|(\*\*|__)(.+?)\3|(?<![\w*])([*_])(?!\s)(.+?)(?<!\s)\5(?![\w*])|`([^`]+)`|\[([^\]]+)\]\(([^)\s]+)[^)]*\)|~~(.+?)~~|<br\s*\/?>|\\([\\`*_[\]<>#|.-])/g; let k = 0, m; while ((m = re.exec(t))) { if (m.index > k) rs.push({ text: t.slice(k, m.index) }); if (m[2]) rs.push({ text: m[2], bold: true, italic: true }); else if (m[4]) rs.push({ text: m[4], bold: true }); else if (m[6]) rs.push({ text: m[6], italic: true }); else if (m[7]) rs.push({ text: m[7], font: "mono" }); else if (m[8]) rs.push({ text: m[8], link: m[9], underline: true, color: "#1f4fff" }); else if (m[10]) rs.push({ text: m[10], strike: true }); else if (m[11]) rs.push({ text: m[11] }); else rs.push({ br: "line" }); k = re.lastIndex; } if (k < t.length) rs.push({ text: t.slice(k) }); return rs; };
    const cells = (l) => l.trim().replace(/^\||\|$/g, "").split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, "|"));
    while (i < ls.length) {
      const l = ls[i]; let m;
      if (!l.trim()) { i++; continue; }
      if ((m = l.match(/^\s*(```|~~~)/))) { const b = []; i++; while (i < ls.length && !ls[i].trim().startsWith(m[1])) b.push(ls[i++]); i++; out.push({ type: "pre", runs: [{ text: b.join("\n") }] }); continue; }
      if ((m = l.match(/^(#{1,6})\s+(.*?)\s*#*$/))) { out.push({ type: "h" + m[1].length, runs: inline(m[2]) }); i++; continue; }
      if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(l)) { out.push({ type: "hr" }); i++; continue; }
      if (l.includes("|") && /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/.test(ls[i + 1] || "")) { const al = cells(ls[i + 1]).map((c) => /^:.*:$/.test(c) ? "center" : /:$/.test(c) ? "right" : "left"), rows = [cells(l).map((c, k) => ({ runs: inline(c), head: true, align: al[k] }))]; i += 2; while (i < ls.length && ls[i].includes("|") && ls[i].trim()) rows.push(cells(ls[i++]).map((c, k) => ({ runs: inline(c), align: al[k] }))); out.push({ type: "table", rows }); continue; }
      if ((m = l.match(/^(\s*)([-*+]|\d+[.)])\s+(.*)$/))) { let t = m[3]; i++; while (i < ls.length && ls[i].trim() && !/^\s*([-*+]|\d+[.)])\s+/.test(ls[i]) && /^\s+/.test(ls[i])) t += " " + ls[i++].trim(); out.push({ type: "li", level: Math.min(5, Math.floor(m[1].replace(/\t/g, "  ").length / 2)), mark: /\d/.test(m[2]) ? m[2] : null, runs: inline(t) }); continue; }
      if (/^\s*>/.test(l)) { const b = []; while (i < ls.length && /^\s*>/.test(ls[i])) b.push(ls[i++].replace(/^\s*>\s?/, "")); out.push({ type: "quote", runs: inline(b.join(" ")) }); continue; }
      const b = [l.trim()]; i++; while (i < ls.length && ls[i].trim() && !/^\s*(#{1,6}\s|```|>|[-*+]\s|\d+[.)]\s)/.test(ls[i]) && !(ls[i].includes("|") && /-/.test(ls[i + 1] || ""))) b.push(ls[i++].trim()); out.push({ type: "p", runs: inline(b.join(" ")) });
    }
    return out;
  }

  /* ---------- reading for export ---------- */
  const structure = (id, pages, o) => { const d = copyOf(id); d.bake(true, true); return pages.map((p) => { S.upright(d, p); const r = S.read(d, p, o); const bare = S.noText(d, p).toPixmap(Matrix.identity, RGB, false, true), px = bare.getPixels(), st = bare.getStride(), at = (x, y) => { const i = Math.max(0, Math.min(bare.getHeight() - 1, Math.floor(y))) * st + Math.max(0, Math.min(bare.getWidth() - 1, Math.floor(x))) * 3; return [px[i], px[i + 1], px[i + 2]]; };
    // the colour behind a box, when it is one flat colour
    const behind = (b) => { const pts = [at(b[0] + 2, b[1] + 2), at(b[2] - 2, b[1] + 2), at(b[0] + 2, b[3] - 2), at(b[2] - 2, b[3] - 2), at((b[0] + b[2]) / 2, (b[1] + b[3]) / 2)], c = pts[4]; if (c.every((v) => v > 250) || pts.filter((q) => q.every((v, k) => Math.abs(v - c[k]) < 7)).length < 4) return undefined; return "#" + c.map((v) => v.toString(16).padStart(2, "0")).join(""); };
    for (const it of r.items) if (it.kind === "p") it.bg = behind(it.box); else if (it.kind === "t") for (const c of it.cells) c.bg = behind(c.box); bare.destroy();
    r.art = () => { const q = S.noText(d, p), k = Math.min(2, 2400 / Math.max(r.W, r.H)), pm = q.toPixmap(Matrix.scale(k, k), RGB, false, true), j = pm.asJPEG(86, false).slice(); pm.destroy(); return j; }; return r; }); };
  const scanned = (ps) => ps.length && ps.every((p) => p.scan && !p.items.some((i) => i.kind === "p"));
  const needText = (ps) => { if (scanned(ps)) throw new Pesan("scan", "These pages are scans, so there is no text to read yet. Run OCR PDF first, then convert the result."); return ps; };

  /* ---------- compress ---------- */
  function shrink(doc, { dpi, quality, gray }) {
    // how large is each picture actually drawn?
    const used = new Map(), count = doc.countPages();
    for (let i = 0; i < count; i++) doc.loadPage(i).toStructuredText("preserve-images").walk({ onImageBlock(b, m, img) { const k = img.getWidth() + "x" + img.getHeight(), w = Math.hypot(m[0], m[1]), h = Math.hypot(m[2], m[3]), o = used.get(k); if (!o || w * h > o[0] * o[1]) used.set(k, [w, h]); } });
    let changed = 0;
    for (let x = 1; x < doc.countObjects(); x++) {
      const o = doc.newIndirect(x); let st; try { st = o.isStream() && o.get("Subtype").isName() && o.get("Subtype").asName() === "Image"; } catch { continue; } if (!st) continue;
      const mask = o.get("ImageMask"); if (mask.isBoolean() && mask.asBoolean()) continue;
      const W = o.get("Width").asNumber(), H = o.get("Height").asNumber(), was = o.readRawStream().getLength(); if (was < 4000 || W * H < 2500) continue;
      const flt = o.get("Filter"), fname = flt.isName() ? flt.asName() : flt.isArray() && flt.length ? flt.get(flt.length - 1).asName() : ""; if (/JBIG2|CCITT/.test(fname)) continue;
      const bpc = o.get("BitsPerComponent"); if (bpc.isNumber() && bpc.asNumber() === 1) continue;
      const soft = isSMask(doc, x); if (soft) continue;
      let img; try { img = doc.loadImage(o); } catch { continue; }
      const d = used.get(W + "x" + H), k = d ? Math.min(1, dpi / 72 * d[0] / W, dpi / 72 * d[1] / H) : Math.min(1, dpi * 11 / Math.max(W, H)), w = Math.max(1, Math.round(W * k)), h = Math.max(1, Math.round(H * k));
      try {
        const cs = img.getNumberOfComponents() === 1 || gray ? GRAY : RGB, pm = new Pixmap(cs, [0, 0, w, h], false); pm.clear(255);
        const base = stripMask(doc, o, img), dev = new DrawDevice(Matrix.identity, pm); dev.fillImage(base, [w, 0, 0, h, 0, 0], 1); dev.close();
        const jpg = pm.asJPEG(quality, false).slice(); pm.destroy(); if (jpg.length > was * 0.92 && !gray) continue;
        o.writeRawStream(jpg); o.put("Filter", doc.newName("DCTDecode")); o.delete("DecodeParms"); o.delete("Decode"); o.put("Width", w); o.put("Height", h); o.put("BitsPerComponent", 8); o.put("ColorSpace", doc.newName(cs === GRAY ? "DeviceGray" : "DeviceRGB")); changed++;
      } catch (e) { console.warn("picture skipped", String(e)); }
    }
    return changed;
  }
  const smasks = new WeakMap();
  function isSMask(doc, num) { let s = smasks.get(doc); if (!s) { s = new Set(); for (let x = 1; x < doc.countObjects(); x++) { const o = doc.newIndirect(x); try { for (const k of ["SMask", "Mask"]) { const m = o.isStream() || o.isDictionary() ? o.get(k) : null; if (m && m.isIndirect() && m.isStream()) s.add(m.asIndirect()); } } catch { /* damaged object */ } } smasks.set(doc, s); } return s.has(num); }
  // picture without its transparency, so the mask keeps working separately
  function stripMask(doc, o, img) { const m = o.get("SMask"), q = o.get("Mask"); if (m.isNull() && q.isNull()) return img; const t = doc.addStream("", {}); o.forEach((v, k) => { if (k !== "SMask" && k !== "Mask" && k !== "Length") t.put(k, v); }); t.writeRawStream(o.readRawStream()); return doc.loadImage(t); }

  /* ---------- helpers for forms, crop, compare ---------- */
  const TYPE = { text: "text", checkbox: "check", radiobutton: "radio", combobox: "choice", listbox: "choice", button: "button", signature: "signature" };
  const cropTo = (doc, i, box) => { const pt = new Painter(doc, i), I = pt.m(Matrix.identity), a = [box[0] * I[0] + box[1] * I[2] + I[4], box[0] * I[1] + box[1] * I[3] + I[5]], b = [box[2] * I[0] + box[3] * I[2] + I[4], box[2] * I[1] + box[3] * I[3] + I[5]], pg = pt.page.getObject(), r = [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])]; pg.put("CropBox", r); for (const k of ["TrimBox", "BleedBox", "ArtBox"]) if (!pg.get(k).isNull()) pg.put(k, r); };
  const words = (doc, i) => { const out = []; for (const l of pageLines(doc, i).lines) { let w = null; for (const c of l.chars) { if (!c.c.trim()) { w = null; continue; } const b = [Math.min(c.q[0], c.q[4]), Math.min(c.q[1], c.q[3]), Math.max(c.q[2], c.q[6]), Math.max(c.q[5], c.q[7])]; if (!w) out.push(w = { t: "", b: [...b], p: i }); w.t += c.c; w.b = [Math.min(w.b[0], b[0]), Math.min(w.b[1], b[1]), Math.max(w.b[2], b[2]), Math.max(w.b[3], b[3])]; } } const o = doc.loadPage(i).getBounds(); for (const w of out) w.b = [w.b[0] - o[0], w.b[1] - o[1], w.b[2] - o[0], w.b[3] - o[1]]; return out; };
  // Myers diff on words
  function diff(a, b) {
    let s = 0; while (s < a.length && s < b.length && a[s] === b[s]) s++; let e = 0; while (e < a.length - s && e < b.length - s && a[a.length - 1 - e] === b[b.length - 1 - e]) e++;
    const A = a.slice(s, a.length - e), B = b.slice(s, b.length - e), N = A.length, M = B.length, del = [], ins = [], max = Math.min(N + M, 6000), V = new Int32Array(2 * max + 2), tr = []; let found = -1;
    if (N && M) outer: for (let d = 0; d <= max; d++) { tr.push(V.slice(max - d - 1 < 0 ? 0 : max - d - 1, max + d + 2)); for (let k = -d; k <= d; k += 2) { let x = k === -d || (k !== d && V[max + k - 1] < V[max + k + 1]) ? V[max + k + 1] : V[max + k - 1] + 1, y = x - k; while (x < N && y < M && A[x] === B[y]) { x++; y++; } V[max + k] = x; if (x >= N && y >= M) { found = d; break outer; } } }
    if (found < 0) { for (let i = 0; i < N; i++) del.push(s + i); for (let i = 0; i < M; i++) ins.push(s + i); return { del, ins, rough: N > 0 && M > 0 }; }
    let x = N, y = M; for (let d = found; d > 0; d--) { const v = tr[d], o = max - d - 1 < 0 ? 0 : max - d - 1, g = (k) => v[max + k - o], k = x - y, pk = k === -d || (k !== d && g(k - 1) < g(k + 1)) ? k + 1 : k - 1, px = g(pk), py = px - pk; while (x > px && y > py) { x--; y--; } if (x === px) { ins.push(s + py); y = py; } else { del.push(s + px); x = px; } }
    return { del: del.reverse(), ins: ins.reverse() };
  }

  /* ---------- operations usable in a workflow: (doc, options) change the document in place or return a new one ---------- */
  const viaApi = (name, map) => (doc, o) => { const id = -1; docs.set(id, { doc }); try { return openPdf(api[name]({ id, ...map(doc, o) }).bytes); } finally { docs.delete(id); } };
  const every = (doc) => Array.from({ length: doc.countPages() }, (_, i) => i);
  const LEVELS = { extreme: { dpi: 72, quality: 45 }, recommended: { dpi: 130, quality: 65 }, less: { dpi: 200, quality: 82 } };
  const steps = {
    compress: (doc, o) => { shrink(doc, { ...LEVELS[o.level || "recommended"], gray: o.gray }); return doc; },
    rotate: (doc, o) => { for (const i of every(doc)) { const p = doc.loadPage(i), pg = p.getObject(), c = pg.getInheritable("Rotate"), b = p.getBounds(), land = b[2] - b[0] > b[3] - b[1]; if (o.only === "portrait" && land || o.only === "landscape" && !land) continue; pg.put("Rotate", (((c && c.isNumber() ? c.asNumber() : 0) + +o.angle) % 360 + 360) % 360); } return doc; },
    pagenum: viaApi("number", (doc, o) => ({ format: o.format || "{n}", start: +(o.start ?? 1), pos: o.pos || "bottom-center", size: +(o.size || 11), color: o.color || "#17171a", font: o.font || "sans", margin: 28, pages: every(doc).slice((+o.from || 1) - 1) })),
    watermark: viaApi("watermark", (doc, o) => ({ text: o.text || "DRAFT", layout: o.layout || "diagonal", alpha: +(o.alpha || 0.2), color: o.color || "#6b7080", scale: +(o.scale || 1), font: o.font || "sans", pages: every(doc) })),
    protect: (doc) => doc, repair: (doc) => doc,
    flatten: (doc) => { doc.bake(true, true); return doc; },
    crop: (doc, o) => { for (const i of every(doc)) { const b = doc.loadPage(i).getBounds(), m = +(o.margin || 28); cropTo(doc, i, [m, m, b[2] - b[0] - m, b[3] - b[1] - m]); } return doc; },
  };

  return {
    /* to PDF */
    word2pdf({ bytes }) { const d = readDocx(bytes); if (!d) throw new Pesan("type", old(bytes) ? "This is an old .doc file. Open it in Word and save it as .docx first." : "This file can't be read as a Word document."); return finishNew(L.pages(d), d.images); },
    excel2pdf({ bytes, orientation, fit, grid, csv }) { let b; if (csv) b = fromCsv(strFromU8(bytes)); else b = readXlsx(bytes); if (!b) throw new Pesan("type", old(bytes) ? "This is an old .xls file. Open it in Excel and save it as .xlsx first." : "This file can't be read as an Excel workbook."); return finishNew(layoutXlsx(b, measure, { orientation, fit, grid: grid || csv })); },
    ppt2pdf({ bytes }) { const d = readPptx(bytes, L); if (!d) throw new Pesan("type", old(bytes) ? "This is an old .ppt file. Open it in PowerPoint and save it as .pptx first." : "This file can't be read as a PowerPoint file."); return finishNew(d.pages, d.images); },
    blocks2pdf(o) { const s = simpleDoc(o); return finishNew(L.pages(s.doc), s.images); },
    md2pdf({ text, ...o }) { const s = simpleDoc({ ...o, blocks: mdBlocks(text) }); return finishNew(L.pages(s.doc), s.images); },

    /* from PDF */
    pdf2word({ id, pages }) { return { bytes: toDocx(needText(structure(id, pages || allPages(id)))) }; },
    pdf2excel({ id, pages, mode }) { const ps = needText(structure(id, pages || allPages(id), { pics: false })), b = toXlsx(ps, mode); if (!b) throw new Pesan("none", "No tables were found in this PDF. Choose \u201cEverything\u201d to export all the text instead."); return { bytes: b, tables: ps.reduce((a, p) => a + p.items.filter((i) => i.kind === "t").length, 0) }; },
    pdf2ppt({ id, pages }) { return { bytes: toPptx(structure(id, pages || allPages(id), { tables: false, pics: false })) }; },
    pdf2md({ id, pages, plain }) { const ps = needText(structure(id, pages || allPages(id), { pics: false })), t = plain ? toText(ps) : toMarkdown(ps); return { text: t, bytes: new TextEncoder().encode(t) }; },
    text({ id, page, limit = 1e9 }) { if (page !== undefined) return { text: rec(id).doc.loadPage(page).toStructuredText("").asText().trim() }; let s = ""; const d = rec(id).doc, c = d.countPages(); let i = 0; for (; i < c && s.length < limit; i++) s += `\n\n[Page ${i + 1}]\n` + d.loadPage(i).toStructuredText("").asText(); return { text: s.trim(), read: i, pages: c }; },
    pictures({ id }) { const doc = rec(id).doc, files = [], seen = new Set(); for (let x = 1; x < doc.countObjects(); x++) { const o = doc.newIndirect(x); try { if (!o.isStream() || !o.get("Subtype").isName() || o.get("Subtype").asName() !== "Image" || isSMask(doc, x)) continue; const m = o.get("ImageMask"); if (m.isBoolean() && m.asBoolean()) continue; const w = o.get("Width").asNumber(), h = o.get("Height").asNumber(); if (w < 24 || h < 24) continue; const raw = o.readRawStream().asUint8Array().slice(), key = raw.length + ":" + w + h + raw[raw.length >> 1]; if (seen.has(key)) continue; seen.add(key); const f = o.get("Filter"), cs = o.get("ColorSpace"), plain = cs.isName() && cs.asName() !== "DeviceCMYK"; if (f.isName() && f.asName() === "DCTDecode" && plain) files.push({ name: `image-${files.length + 1}.jpg`, bytes: raw }); else { const pm = doc.loadImage(o).toPixmap(); const r = pm.getColorSpace() && pm.getColorSpace().getNumberOfComponents() === 4 ? pm.convertToColorSpace(RGB) : pm; files.push({ name: `image-${files.length + 1}.png`, bytes: r.asPNG().slice() }); } } catch (e) { console.warn("picture skipped", String(e)); } } if (!files.length) throw new Pesan("none", "There are no pictures inside this PDF."); return files.length === 1 ? { bytes: files[0].bytes, name: files[0].name, count: 1 } : { bytes: zipFiles(files), count: files.length }; },

    /* change */
    compress({ id, level, gray }) { const d = copyOf(id), before = rec(id).size || 0, c = shrink(d, { ...LEVELS[level], gray }); return { bytes: save(d, { objstms: "yes" }), pictures: c, before }; },
    rotate({ id, angle, only }) { return { bytes: save(steps.rotate(copyOf(id), { angle, only })) }; },
    repair({ bytes }) {
      const d = openPdf(bytes);
      if (d.needsPassword()) throw new Pesan("locked", "This PDF is locked. Use Unlock PDF first.");
      const was = d.wasRepaired(); let c = 0;
      try { c = d.countPages(); } catch { /* no page tree left */ }
      if (!c) c = salvage(d);
      const out = new PDFDocument(), bad = [], map = out.newGraftMap();
      for (let i = 0; i < c; i++) try { d.loadPage(i).toStructuredText(""); map.graftPage(-1, d, i); } catch { bad.push(i + 1); }
      if (!out.countPages()) throw new Pesan("broken", "This file is too damaged to recover any page.");
      let b; try { b = bad.length ? save(out) : save(openPdf(d.saveToBuffer({ encrypt: "none" }).asUint8Array().slice())); } catch { b = save(out); }
      return { bytes: b, pages: c - bad.length, lost: bad, repaired: was || d.wasRepaired() };
    },
    crop({ id, boxes }) { const d = copyOf(id); for (const p of Object.keys(boxes)) cropTo(d, +p, boxes[p]); return { bytes: save(d) }; },
    find({ id, text }) {
      const d = flat(id), out = {}; let c = 0;
      for (const i of allPages(id)) {
        const o = d.loadPage(i).getBounds(), hits = d.loadPage(i).search(text, ""); if (!hits.length) continue; c += hits.length;
        out[i] = hits.flat().map((q) => {
          const xs = [q[0], q[2], q[4], q[6]], ys = [q[1], q[3], q[5], q[7]], x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
          // Trimmed above and below the letters to spare the next lines. On a turned page that is left and right.
          const up = Math.abs(q[3] - q[1]) > Math.abs(q[2] - q[0]), a = up ? (x1 - x0) * 0.12 : 0, b = up ? 0 : (y1 - y0) * 0.12;
          return [x0 + a - o[0], y0 + b - o[1], x1 - a - o[0], y1 - b - o[1]];
        });
      }
      return { hits: out, count: c };
    },
    redact({ id, boxes }) { const d = flat(id); for (const p of Object.keys(boxes)) { const i = +p, o = d.loadPage(i).getBounds(), bs = boxes[p]; if (!bs.length) continue; redact(d, i, bs.map((b) => [b[0] + o[0], b[1] + o[1], b[2] + o[0], b[1] + o[1], b[0] + o[0], b[3] + o[1], b[2] + o[0], b[3] + o[1]]), 2, 1); const pt = new Painter(d, i); for (const b of bs) pt.shape({ fill: "#000000", path: toPdf(pathOf({ t: "rect", x: b[0], y: b[1], w: b[2] - b[0], h: b[3] - b[1] })) }); pt.finish(); } const t = d.getTrailer(); t.delete("Info"); t.get("Root").delete("Metadata"); return { bytes: save(d), fields: api.countFields({ id }) }; },

    /* forms */
    fields({ id, page }) { const p = rec(id).doc.loadPage(page), o = p.getBounds(); return p.getWidgets().map((w, i) => { const b = w.getBounds(), t = TYPE[w.getFieldType()] || "other"; let on = false; if (t === "check" || t === "radio") { const v = w.getObject().get("AS"); on = v.isName() && v.asName() !== "Off"; } return { i, type: t, name: w.getLabel?.() || w.getName?.() || "", value: t === "check" || t === "radio" ? on : w.getValue(), options: t === "choice" ? w.getOptions() : undefined, multi: t === "text" && w.isMultiline(), max: t === "text" ? w.getMaxLen() : 0, ro: w.isReadOnly(), box: [b[0] - o[0], b[1] - o[1], b[2] - o[0], b[3] - o[1]] }; }); },
    countFields({ id }) { let c = 0; for (const i of allPages(id)) c += rec(id).doc.loadPage(i).getWidgets().length; return c; },
    fillForm({ id, values, add = {}, flatten }) {
      const d = copyOf(id);
      for (const p of Object.keys(values)) { const ws = d.loadPage(+p).getWidgets(); for (const k of Object.keys(values[p])) { const w = ws[k], v = values[p][k]; if (!w) continue; const t = TYPE[w.getFieldType()]; if (t === "text") w.setTextValue(String(v)); else if (t === "choice") w.setChoiceValue(String(v)); else if (t === "check" || t === "radio") { const a = w.getObject().get("AS"), on = a.isName() && a.asName() !== "Off"; if (on !== !!v) w.toggle(); } w.update(); } }
      let no = 0; const list = Object.keys(add).flatMap((p) => add[p].map((f) => [+p, f]));
      if (list.length) {
        const root = d.getTrailer().get("Root"); let form = root.get("AcroForm"); if (form.isNull()) { root.put("AcroForm", d.addObject({})); form = root.get("AcroForm"); } if (form.get("Fields").isNull()) form.put("Fields", d.newArray());
        const helv = d.addSimpleFont(new mupdf.Font("Helvetica"), "Latin"); if (form.get("DR").isNull()) form.put("DR", {}); if (form.get("DR").get("Font").isNull()) form.get("DR").put("Font", {}); form.get("DR").get("Font").put("Helv", helv); if (form.get("DA").isNull()) form.put("DA", d.newString("/Helv 0 Tf 0 g"));
        const taken = new Set(); form.get("Fields").forEach((f) => { try { taken.add(f.get("T").asString()); } catch { /* unnamed */ } });
        for (const [p, f] of list) {
          const pt = new Painter(d, p), I = pt.m(Matrix.identity), q = (x, y) => [x * I[0] + y * I[2] + I[4], x * I[1] + y * I[3] + I[5]], a = q(f.box[0], f.box[1]), b = q(f.box[2], f.box[3]), R = [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])], w = R[2] - R[0], h = R[3] - R[1];
          let nm = f.name || `${f.type} ${++no}`; while (taken.has(nm)) nm = `${f.name || f.type} ${++no}`; taken.add(nm);
          const o = d.addObject({ Type: "Annot", Subtype: "Widget", F: 4 }); o.put("Rect", R); o.put("T", d.newString(nm)); o.put("P", pt.page.getObject()); const rot = pt.page.getObject().getInheritable("Rotate"); o.put("MK", { BC: [0.55, 0.57, 0.63], BG: [0.96, 0.97, 1], ...(rot && rot.isNumber() && rot.asNumber() ? { R: rot.asNumber() } : {}) }); o.put("BS", { W: 0.75, S: "S" });
          if (f.type === "checkbox") { o.put("FT", "Btn"); o.put("V", "Off"); o.put("AS", "Off"); const box = `q 0.96 0.97 1 rg 0.55 0.57 0.63 RG 0.75 w 0.4 0.4 ${n(w - 0.8)} ${n(h - 0.8)} re B Q\n`, X = (s) => d.addStream(s, { Type: "XObject", Subtype: "Form", BBox: [0, 0, w, h] }); const ap = d.newDictionary(), N = d.newDictionary(); N.put("Off", X(box)); N.put("Yes", X(`${box}q 0.09 0.09 0.1 RG ${n(Math.min(w, h) * 0.12)} w 1 J 1 j ${n(w * 0.22)} ${n(h * 0.52)} m ${n(w * 0.42)} ${n(h * 0.28)} l ${n(w * 0.78)} ${n(h * 0.74)} l S Q`)); ap.put("N", N); o.put("AP", ap); }
          else { o.put("DA", d.newString(`/Helv ${h < 26 || f.type === "dropdown" ? n(Math.max(6, Math.min(12, h * 0.6))) : 11} Tf 0 g`)); if (f.type === "dropdown") { o.put("FT", "Ch"); o.put("Ff", 1 << 17); const op = d.newArray(); (f.options || []).forEach((t) => op.push(d.newString(t))); o.put("Opt", op); o.put("V", d.newString("")); } else { o.put("FT", "Tx"); if (h > 34) o.put("Ff", 1 << 12); o.put("V", d.newString("")); } }
          const pg = pt.page.getObject(); if (pg.get("Annots").isNull()) pg.put("Annots", d.newArray()); pg.get("Annots").push(o); form.get("Fields").push(o);
        }
        const e = openPdf(d.saveToBuffer({ encrypt: "none" }).asUint8Array().slice()); for (const p of new Set(list.map((l) => l[0]))) for (const w of e.loadPage(p).getWidgets()) if (TYPE[w.getFieldType()] !== "check") { try { w.requestSynthesis?.(); w.update(); } catch (x) { console.warn(String(x)); } } if (flatten) e.bake(true, true); return { bytes: save(e) };
      }
      if (flatten) d.bake(true, true); return { bytes: save(d) };
    },

    /* compare */
    compare({ a, b }) { const da = flat(a), db = flat(b), A = allPages(a).flatMap((i) => words(da, i)), B = allPages(b).flatMap((i) => words(db, i)), r = diff(A.map((w) => w.t), B.map((w) => w.t)); const pick = (ws, ix) => { const o = {}; for (const i of ix) (o[ws[i].p] ??= []).push(ws[i].b); return o; }; const seq = []; { let i = 0, j = 0, x = 0, y = 0; while (x < r.del.length || y < r.ins.length) { const g = { was: [], now: [] }; const di = r.del[x] ?? 1e9, ii = r.ins[y] ?? 1e9; if (di - i <= ii - j) { j += di - i; i = di; } else { i += ii - j; j = ii; } g.pa = A[Math.min(i, A.length - 1)]?.p ?? 0; g.pb = B[Math.min(j, B.length - 1)]?.p ?? 0; while (r.del[x] === i) { g.was.push(A[i].t); i++; x++; } while (r.ins[y] === j) { g.now.push(B[j].t); j++; y++; } seq.push(g); } } return { gone: pick(A, r.del), added: pick(B, r.ins), changes: seq.map((g) => ({ was: g.was.join(" "), now: g.now.join(" "), pa: g.pa, pb: g.pb })), wordsA: A.length, wordsB: B.length }; },

    /* scans and OCR */
    pagePng({ id, page, dpi = 220 }) { const p = rec(id).doc.loadPage(page), b = p.getBounds(), s = Math.min(dpi / 72, 5200 / Math.max(b[2] - b[0], b[3] - b[1])), pm = p.toPixmap(Matrix.scale(s, s), GRAY, false, true), r = { bytes: pm.asPNG().slice(), scale: s }; pm.destroy(); return r; },
    hasText({ id }) { return allPages(id).map((i) => { const r = pageLines(rec(id).doc, i); return r.lines.length > 0 || r.hidden; }); },
    addText({ id, pages }) { const d = copyOf(id); for (const p of Object.keys(pages)) { const pt = new Painter(d, +p); let s = "q\nBT\n3 Tr\n", any = false; for (const w of pages[p]) { const h = w.b[3] - w.b[1], sh = shape(w.t, "sans-r"); if (!sh.width || h < 1) continue; const size = Math.max(2, (w.line ? w.line[3] - w.line[1] : h) * 0.86), by = w.base ?? w.b[3] - h * 0.12, sx = (w.b[2] - w.b[0]) / (sh.width * size); let dx = 0; for (const r of sh.runs) { const m = pt.m([size * sx, 0, 0, -size, w.b[0] + dx * size * sx, by]); s += `/${pt.name("Font", pt.fontRef(r.key))} 1 Tf ${mat(m)} Tm <${r.gids.map((g) => g.toString(16).padStart(4, "0")).join("")}> Tj\n`; dx += r.width; any = true; } } if (any) pt.raw(s + "ET\nQ\n"); pt.finish(); } return { bytes: save(d) }; },
    scan({ shots, size }) {
      const out = shots.map(({ bytes, corners, look }) => {
        const im = loadImage(bytes), k = Math.min(1, 2600 / Math.max(im.w, im.h)), w = Math.round(im.w * k), h = Math.round(im.h * k); let pm = new Pixmap(RGB, [0, 0, w, h], false); pm.clear(255);
        const O = { 1: [1, 0, 0, 1, 0, 0], 2: [-1, 0, 0, 1, 1, 0], 3: [-1, 0, 0, -1, 1, 1], 4: [1, 0, 0, -1, 0, 1], 5: [0, 1, 1, 0, 0, 0], 6: [0, 1, -1, 0, 1, 0], 7: [0, -1, -1, 0, 1, 1], 8: [0, -1, 1, 0, 0, 1] }[im.orient] || [1, 0, 0, 1, 0, 0], dev = new DrawDevice(Matrix.identity, pm); dev.fillImage(im.img, Matrix.concat(O, Matrix.scale(w, h)), 1); dev.close();
        if (corners) { const c = corners.map(([x, y]) => [x * w, y * h]), D = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), W = Math.round(Math.max(D(c[0], c[1]), D(c[3], c[2]))), H = Math.round(Math.max(D(c[1], c[2]), D(c[0], c[3]))); if (W > 20 && H > 20) pm = pm.warp(c, W, H); }
        if (look && look !== "photo") pm = clean(pm, look); return { jpg: pm.asJPEG(look === "bw" ? 70 : 85, false).slice() };
      });
      return api.imagesToPdf({ images: out.map((o) => o.jpg), size, margin: 0 });
    },

    // one page with a tool applied, for the live preview
    preview({ id, page, tool, options = {}, scale }) {
      const src = rec(id).doc, one = new PDFDocument(); one.graftPage(-1, src, page);
      let o = { ...options };
      if (tool === "pagenum") { const from = +(o.from || 1), start = +(o.start ?? 1); if (page + 1 < from) tool = ""; o = { ...o, from: 1, start: start + page - (from - 1), format: String(o.format || "{n}").replace("{total}", start + src.countPages() - from) }; }
      docs.set(-2, { doc: tool ? steps[tool](one, o) : one }); try { return api.render({ id: -2, page: 0, scale }); } finally { docs.delete(-2); }
    },
    zip({ files }) { return { bytes: zipFiles(files) }; },

    /* workflow */
    workflow({ id, list }) { let d = copyOf(id); for (const st of list) { if (!steps[st.tool]) throw new Pesan("step", "Unknown step: " + st.tool); d = steps[st.tool](d, st.options || {}); d = openPdf(d.saveToBuffer({ encrypt: "none" }).asUint8Array().slice()); } const lock = list.findLast?.((s) => s.tool === "protect") ?? [...list].reverse().find((s) => s.tool === "protect"); const pw = lock?.options?.password; if (lock && !pw) throw new Pesan("password", "The Protect step needs a password."); return { bytes: save(d, pw ? { encrypt: "aes-256", "user-password": pw, "owner-password": pw } : {}) }; },
  };

  // even out paper shadows, then raise contrast
  function clean(pm, look) {
    let s = pm.getPixels(); const w = pm.getWidth(), h = pm.getHeight(), st = pm.getStride(), c = pm.getNumberOfComponents(), g = 32, gw = Math.ceil(w / g), gh = Math.ceil(h / g), bg = new Float32Array(gw * gh);
    const Y = (i) => c === 1 ? s[i] : s[i] * 0.3 + s[i + 1] * 0.59 + s[i + 2] * 0.11;
    for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) { const v = []; for (let b = y * g; b < Math.min(h, y * g + g); b += 3) for (let a = x * g; a < Math.min(w, x * g + g); a += 3) v.push(Y(b * st + a * c)); v.sort((p, q) => p - q); bg[y * gw + x] = v[Math.floor(v.length * 0.85)] || 255; }
    const sm = bg.map((_, i) => { const x = i % gw, y = (i / gw) | 0; let t = 0, k = 0; for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) { const X = x + a, Z = y + b; if (X >= 0 && X < gw && Z >= 0 && Z < gh) { t += Math.max(bg[Z * gw + X], 60); k++; } } return t / k; });
    const at = (x, y) => { const X = Math.max(0, Math.min(gw - 1.001, x / g - 0.5)), Z = Math.max(0, Math.min(gh - 1.001, y / g - 0.5)), a = X | 0, b = Z | 0, p = X - a, q = Z - b, a1 = Math.min(gw - 1, a + 1), b1 = Math.min(gh - 1, b + 1); return (sm[b * gw + a] * (1 - p) + sm[b * gw + a1] * p) * (1 - q) + (sm[b1 * gw + a] * (1 - p) + sm[b1 * gw + a1] * p) * q; };
    const curve = (v) => { v = (v - 0.28) / 0.62; return Math.max(0, Math.min(1, v)); };
    const o = new Pixmap(look === "color" ? RGB : GRAY, [0, 0, w, h], false), d = o.getPixels(), ds = o.getStride(); s = pm.getPixels();   // a new pixmap can move the engine's memory
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * st + x * c, b = at(x, y); if (look === "color") for (let k = 0; k < 3; k++) d[y * ds + x * 3 + k] = curve(s[i + (c === 1 ? 0 : k)] / b) * 255; else { const v = Y(i) / b; d[y * ds + x] = look === "bw" ? (v < 0.76 ? 0 : 255) : curve(v) * 255; } }
    return o;
  }
  function old(b) { return b[0] === 0xd0 && b[1] === 0xcf; }
  function fromCsv(t) {
    t = t.replace(/^\ufeff/, ""); const f = t.slice(0, 3000).split("\n")[0], sep = [",", ";", "\t", "|"].sort((a, b) => f.split(b).length - f.split(a).length)[0], rows = []; let row = [], q = "", inQ = false;
    for (let i = 0; i < t.length; i++) { const c = t[i]; if (inQ) { if (c === '"') { if (t[i + 1] === '"') { q += '"'; i++; } else inQ = false; } else q += c; } else if (c === '"' && !q) inQ = true; else if (c === sep) { row.push(q); q = ""; } else if (c === "\n") { row.push(q.replace(/\r$/, "")); rows.push(row); row = []; q = ""; } else q += c; } if (q || row.length) { row.push(q); rows.push(row); }
    const st = (b) => ({ font: { font: "carlito", size: 11, color: "#000000", bold: b }, border: {}, v: "center" }), C = Math.max(0, ...rows.map((r) => r.length)); if (!C) return { sheets: [] };
    return { sheets: [{ name: "CSV", maxC: C, maxR: rows.length, defH: 15, merges: [], grid: true, cw: Array.from({ length: C }, (_, c) => Math.min(260, Math.max(36, ...rows.slice(0, 400).map((r) => measure(r[c] || "", "carlito-r") * 11 + 10)))), rows: rows.map((r, i) => ({ cells: Object.fromEntries(r.map((x, c) => [c, { text: x, num: i > 0 && /^-?[\d.,]+%?$/.test(x), st: { ...st(i === 0), wrap: true } }])) })) }] };
  }
}
