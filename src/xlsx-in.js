// Excel (.xlsx) -> drawn pages. Keeps column widths, number formats, fills, borders and merges.
import { Pack, mapFont, readTheme, tint } from "./office.js";

const BUILTIN = { 1: "0", 2: "0.00", 3: "#,##0", 4: "#,##0.00", 9: "0%", 10: "0.00%", 11: "0.00E+00", 14: "m/d/yyyy", 15: "d-mmm-yy", 16: "d-mmm", 17: "mmm-yy", 18: "h:mm AM/PM", 19: "h:mm:ss AM/PM", 20: "h:mm", 21: "h:mm:ss", 22: "m/d/yyyy h:mm", 37: "#,##0;(#,##0)", 38: "#,##0;(#,##0)", 39: "#,##0.00;(#,##0.00)", 40: "#,##0.00;(#,##0.00)", 41: "#,##0", 42: "$#,##0", 43: "#,##0.00", 44: "$#,##0.00", 45: "mm:ss", 46: "[h]:mm:ss", 49: "@" };
const MON = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"], DAY = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const general = (v) => { if (!isFinite(v)) return String(v); const a = Math.abs(v); if (a && (a >= 1e11 || a < 1e-4)) return v.toExponential(5).replace(/\.?0+e/, "E").replace("e", "E"); return String(+v.toPrecision(11)); };
export function formatNumber(v, f, d1904) {
  if (!f || /^general$/i.test(f) || f === "@") return general(v);
  const id = /\[\$?-?[^\]]*(421|0421|id)/i.test(f);
  const parts = f.split(/;(?=(?:[^"]*"[^"]*")*[^"]*$)/);
  let p = parts[0], x = v;
  if (v < 0 && parts[1] !== undefined) { p = parts[1]; x = -v; } else if (v === 0 && parts[2]) p = parts[2];
  p = p.replace(/\[\$([^\]-]*)[^\]]*\]/g, '"$1"').replace(/\[(?!h|m|s)[^\]]*\]/gi, "").replace(/_./g, "").replace(/\*./g, "");
  const bare = p.replace(/"[^"]*"|\\./g, "");
  if (/[ymdhs]/i.test(bare) && !/[#0]/.test(bare.replace(/0+(?=$)|\.0+/g, ""))) {
    let days = v + (d1904 ? 1462 : 0); const ms = Math.round((days - 25569) * 86400000 + (days < 60 ? 86400000 : 0)), D = new Date(ms), pm = /AM\/PM|A\/P/i.test(p), H = D.getUTCHours(), tot = Math.floor(v * 24);
    let last = "";
    return p.replace(/"([^"]*)"|\\(.)|\[h+\]|AM\/PM|A\/P|y+|m+|d+|h+|s+(\.0+)?/gi, (t, q, e) => {
      if (q !== undefined) return q; if (e !== undefined) return e; const l = t.toLowerCase(), pre = last; last = l[0] === "[" ? "h" : l[0];
      if (l[0] === "[") return tot; if (l === "am/pm" || l === "a/p") return H < 12 ? "AM" : "PM";
      if (l[0] === "y") return l.length > 2 ? D.getUTCFullYear() : String(D.getUTCFullYear()).slice(-2);
      if (l[0] === "d") return l.length > 3 ? DAY[D.getUTCDay()] : l.length === 3 ? DAY[D.getUTCDay()].slice(0, 3) : String(D.getUTCDate()).padStart(l.length, "0");
      if (l[0] === "h") return String(pm ? H % 12 || 12 : H).padStart(l.length, "0"); if (l[0] === "s") return String(D.getUTCSeconds()).padStart(Math.min(2, l.length), "0");
      if (l[0] === "m") { const rest = p.slice(p.indexOf(t) + t.length); if (pre === "h" || (l.length < 3 && /^[^a-z]*s/i.test(rest))) return String(D.getUTCMinutes()).padStart(l.length, "0"); const mo = D.getUTCMonth(); return l.length > 3 ? MON[mo] : l.length === 3 ? MON[mo].slice(0, 3) : String(mo + 1).padStart(l.length, "0"); }
      return t;
    });
  }
  const m = bare.match(/[#0?][#0?,]*(?:\.[#0?]*)?(?:E[+-]0+)?/i); 
  if (!m) return (x < 0 ? "-" : "") + p.replace(/"([^"]*)"|\\(.)/g, (_, a, b) => a ?? b);
  let num = x; if (/%/.test(bare)) num *= 100; const pat = m[0], dec = (pat.split(".")[1] || "").replace(/E.*$/i, ""), scale = /(,+)$/.exec(pat.split(".")[0].replace(/[^,#0?]/g, "")); if (scale) num /= 1000 ** scale[1].length;
  let s;
  if (/E/i.test(pat)) s = num.toExponential(dec.length).replace(/e([+-])(\d)$/, "E$10$2").toUpperCase();
  else {
    const neg = num < 0, minD = (dec.match(/0/g) || []).length; let [i, d = ""] = Math.abs(num).toFixed(dec.length).split("."); while (d.length > minD && d.endsWith("0")) d = d.slice(0, -1);
    const minI = (pat.split(".")[0].match(/0/g) || []).length; i = i.padStart(minI, "0"); if (minI === 0 && i === "0" && d) i = "";
    if (/[#0?],[#0?]/.test(pat)) i = i.replace(/\B(?=(\d{3})+(?!\d))/g, id ? "." : ","); s = (neg ? "-" : "") + i + (d ? (id ? "," : ".") + d : "");
  }
  let done = false;
  return p.replace(/"([^"]*)"|\\(.)|[#0?][#0?,]*(?:\.[#0?]*)?(?:E[+-]0+)?/gi, (t, a, b) => a !== undefined ? a : b !== undefined ? b : done ? "" : (done = true, s));
}
const colNo = (r) => { let n = 0; for (const c of r.match(/^[A-Z]+/)[0]) n = n * 26 + c.charCodeAt(0) - 64; return n - 1; };
const INDEXED = "000000 FFFFFF FF0000 00FF00 0000FF FFFF00 FF00FF 00FFFF 000000 FFFFFF FF0000 00FF00 0000FF FFFF00 FF00FF 00FFFF 800000 008000 000080 808000 800080 008080 C0C0C0 808080 9999FF 993366 FFFFCC CCFFFF 660066 FF8080 0066CC CCCCFF 000080 FF00FF FFFF00 00FFFF 800080 800000 008080 0000FF 00CCFF CCFFFF CCFFCC FFFF99 99CCFF FF99CC CC99FF FFCC99 3366FF 33CCCC 99CC00 FFCC00 FF9900 FF6600 666699 969696 003366 339966 003300 333300 993300 993366 333399 333333".split(" ");

export function readXlsx(bytes) {
  const pk = new Pack(bytes);
  if (!pk.ok || !pk.f["xl/workbook.xml"]) return null;
  const wb = pk.xml("xl/workbook.xml"), rl = pk.rels("xl/workbook.xml"), theme = readTheme(pk, Object.values(rl).find((r) => r.type === "theme")?.target);
  const ss = (pk.xml("xl/sharedStrings.xml")?.one("sst")?.all("si") || []).map((s) => s.one("t") ? s.one("t").text : s.all("r").map((r) => r.one("t")?.text || "").join(""));
  const sx = pk.xml("xl/styles.xml"), TH = ["lt1", "dk1", "lt2", "dk2", "accent1", "accent2", "accent3", "accent4", "accent5", "accent6", "hlink", "folHlink"];
  const color = (e, d) => { if (!e) return d; let h = e.a.rgb ? e.a.rgb.slice(-6) : e.a.theme !== undefined ? theme.col[TH[+e.a.theme]] : e.a.indexed !== undefined ? INDEXED[+e.a.indexed] : null; if (!h) return d; if (e.a.tint) h = tint(h, +e.a.tint); return "#" + h.toLowerCase(); };
  const fmts = { ...BUILTIN }; for (const n of sx?.deep("numFmt") || []) fmts[n.a.numFmtId] = n.a.formatCode;
  const root = sx?.one("styleSheet"), fonts = (root?.one("fonts")?.all("font") || []).map((f) => ({ font: mapFont(f.one("name")?.a.val), size: +(f.one("sz")?.a.val || 11), bold: !!f.one("b") && f.one("b").a.val !== "0", italic: !!f.one("i") && f.one("i").a.val !== "0", underline: !!f.one("u"), strike: !!f.one("strike"), color: color(f.one("color"), "#000000") }));
  const fills = (root?.one("fills")?.all("fill") || []).map((f) => { const p = f.one("patternFill"); if (p && p.a.patternType && p.a.patternType !== "none") return p.a.patternType === "solid" ? color(p.one("fgColor")) : "#d9d9d9"; const g = f.one("gradientFill")?.one("stop"); return g ? color(g.one("color")) : undefined; });
  const WID = { thin: 0.6, medium: 1.3, thick: 2, hair: 0.3, double: 1.2, dotted: 0.5, dashed: 0.6 };
  const borders = (root?.one("borders")?.all("border") || []).map((b) => { const o = {}; for (const [k, n] of [["l", "left"], ["r", "right"], ["t", "top"], ["b", "bottom"]]) { const e = b.one(n); if (e?.a.style) o[k] = { w: WID[e.a.style] || 0.8, c: color(e.one("color"), "#000000") }; } return o; });
  const xfs = (root?.one("cellXfs")?.all("xf") || []).map((x) => ({ font: fonts[+x.a.fontId || 0] || { font: "carlito", size: 11, color: "#000000" }, fill: fills[+x.a.fillId || 0], border: borders[+x.a.borderId || 0] || {}, fmt: fmts[x.a.numFmtId], h: x.one("alignment")?.a.horizontal, v: x.one("alignment")?.a.vertical || "bottom", wrap: x.one("alignment")?.a.wrapText === "1", indent: +(x.one("alignment")?.a.indent || 0) }));
  const d1904 = wb.find("workbookPr")?.a.date1904 === "1", sheets = [];
  const defStyle = xfs[0] || { font: { font: "carlito", size: 11, color: "#000000" }, border: {}, v: "bottom" };
  for (const s of wb.deep("sheet")) {
    if (s.a.state && s.a.state !== "visible") continue;
    const path = rl[s.at("id")]?.target, w = path && pk.xml(path)?.one("worksheet"); if (!w) continue;
    const fp = w.one("sheetFormatPr")?.a || {}, defW = +(fp.defaultColWidth || (+(fp.baseColWidth || 8) + 0.71)), defH = +(fp.defaultRowHeight || 15), widths = {}, hiddenC = {};
    for (const c of w.one("cols")?.all("col") || []) for (let i = +c.a.min - 1; i < Math.min(+c.a.max, 400); i++) { if (c.a.width) widths[i] = +c.a.width; if (c.a.hidden === "1") hiddenC[i] = true; }
    const rows = []; let maxC = 0, maxR = 0, ri = -1;
    for (const r of w.one("sheetData")?.all("row") || []) {
      ri = r.a.r ? +r.a.r - 1 : ri + 1; const cells = {}; let ci = -1, has = false;
      for (const c of r.all("c")) {
        ci = c.a.r ? colNo(c.a.r) : ci + 1; const st = xfs[+c.a.s || 0] || defStyle, raw = c.one("v")?.text, t = c.a.t; let text = "", num = false;
        if (t === "s") text = ss[+raw] ?? ""; else if (t === "inlineStr") text = c.one("is")?.deep("t").map((x) => x.text).join("") || ""; else if (t === "str" || t === "e") text = raw ?? ""; else if (t === "b") text = raw === "1" ? "TRUE" : "FALSE"; else if (t === "d") text = raw ?? ""; else if (raw !== undefined && raw !== "") { num = true; text = formatNumber(+raw, st.fmt, d1904); }
        const visible = text !== "" || (st.fill && st.fill !== "#ffffff") || Object.keys(st.border).length;
        cells[ci] = { text, num, st, bool: t === "b" }; if (visible) { has = true; maxC = Math.max(maxC, ci + 1); }
      }
      rows[ri] = { cells, h: r.a.ht ? +r.a.ht : undefined, hidden: r.a.hidden === "1" }; if (has) maxR = Math.max(maxR, ri + 1);
    }
    const merges = []; for (const m of w.one("mergeCells")?.all("mergeCell") || []) { const [a, b = a] = m.a.ref.split(":"); const g = { c0: colNo(a), r0: +a.match(/\d+/)[0] - 1, c1: colNo(b), r1: +b.match(/\d+/)[0] - 1 }; merges.push(g); if (rows[g.r0]?.cells[g.c0]?.text) { maxC = Math.max(maxC, g.c1 + 1); maxR = Math.max(maxR, g.r1 + 1); } }
    if (!maxR) continue;
    const ps = w.one("pageSetup")?.a || {};
    sheets.push({ name: s.a.name, rows, maxC, maxR, defH, merges, landscape: ps.orientation === "landscape", explicit: !!ps.orientation, grid: w.find("printOptions")?.a.gridLines === "1", cw: Array.from({ length: maxC }, (_, i) => hiddenC[i] ? 0 : ((widths[i] ?? defW) * 7 + 5) * 0.75) });
  }
  return { sheets };
}

export function layoutXlsx(book, measure, opt = {}) {
  const pages = [], key = (f) => `${f.font}-${f.bold ? "b" : ""}${f.italic ? "i" : ""}${!f.bold && !f.italic ? "r" : ""}`;
  for (const sh of book.sheets) {
    // text that runs past the last column needs room too, or it would be cut at the paper's edge
    let past = 0; const cwN = sh.cw.length;
    for (const row of Object.values(sh.rows)) { const cs = Object.keys(row?.cells || {}).map(Number).filter((c) => row.cells[c].text); if (!cs.length) continue; const c = Math.max(...cs), q = row.cells[c]; if (q.num || q.bool || q.st.wrap || /right|center|fill|justify/.test(q.st.h || "") || sh.merges.some((m) => m.c0 === c && m.c1 > c)) continue; let room = 0; for (let i = c; i < cwN; i++) room += sh.cw[i]; past = Math.max(past, measure(String(q.text).split("\n")[0], key(q.st.font)) * q.st.font.size + 5 - room); }
    if (past > 1) sh.cw = [...sh.cw, Math.min(320, past)];
    const total = sh.cw.reduce((a, b) => a + b, 0), M = 36, land = opt.orientation === "landscape" || (opt.orientation !== "portrait" && (sh.explicit ? sh.landscape : total > 540));
    const PW = land ? 841.9 : 595.3, PH = land ? 595.3 : 841.9, room = PW - M * 2;
    let k = Math.min(1, room / total); const groups = [];
    if (k < 0.5 && opt.fit !== "width") { k = Math.min(1, Math.max(0.5, room / Math.max(...sh.cw))); let g = [], w = 0; sh.cw.forEach((c, i) => { if ((w + c) * k > room + 0.1 && g.length) { groups.push(g); g = []; w = 0; } g.push(i); w += c; }); groups.push(g); } else groups.push(sh.cw.map((_, i) => i));
    const wrapLines = (t, w, f, wrap) => { const out = []; for (const part of String(t).split(/\r?\n/)) { if (!wrap) { out.push(part); continue; } let cur = ""; for (const word of part.split(/(?<= )/)) { if (cur && measure((cur + word).trimEnd(), key(f)) * f.size > w) { out.push(cur.trimEnd()); cur = word; } else cur += word; } out.push(cur.trimEnd()); } return out; };
    const mAt = {}; for (const m of sh.merges) for (let r = m.r0; r <= Math.min(m.r1, sh.maxR); r++) for (let c = m.c0; c <= Math.min(m.c1, sh.maxC); c++) mAt[r + "," + c] = m;
    const heights = Array.from({ length: sh.maxR }, (_, r) => { const row = sh.rows[r]; if (row?.hidden) return 0; if (row?.h) return row.h; let h = sh.defH; for (const c in row?.cells || {}) { const q = row.cells[c]; if (!q.text || mAt[r + "," + c]) continue; const n = wrapLines(q.text, (sh.cw[c] || 60) - 5, q.st.font, q.st.wrap).length; h = Math.max(h, n * q.st.font.size * 1.25 + 2); } return h; });
    for (const g of groups) {
      let r = 0;
      while (r < sh.maxR) {
        const pg = { w: PW, h: PH, ops: [], sheet: sh.name }; let used = 0, r1 = r; while (r1 < sh.maxR && (used + heights[r1]) * k <= PH - M * 2) used += heights[r1++]; if (r1 === r) { used = heights[r]; r1++; }
        const xs = {}; let x = M; for (const c of g) { xs[c] = x; x += sh.cw[c] * k; } const right = x; const ys = {}; let y = M; for (let q = r; q < r1; q++) { ys[q] = y; y += heights[q] * k; }
        const lines = [], texts = [];
        for (let q = r; q < r1; q++) if (heights[q]) for (const c of g) if (sh.cw[c]) {
          const m = mAt[q + "," + c]; if (m && (m.r0 !== q || m.c0 !== c) && !(m.r0 < r && q === r && m.c0 === c)) { const b = sh.rows[q]?.cells[c]?.st.border; if (b) { const X = xs[c], Y = ys[q], w = sh.cw[c] * k, h = heights[q] * k; if (b.r && c === m.c1) lines.push([X + w, Y, 0, h, b.r]); if (b.b && q === m.r1) lines.push([X, Y + h, w, 0, b.b]); } continue; }
          const cell = sh.rows[q]?.cells[c], X = xs[c], Y = ys[q]; let w = sh.cw[c] * k, h = heights[q] * k;
          if (m) { w = 0; for (let i = m.c0; i <= m.c1; i++) if (xs[i] !== undefined) w += sh.cw[i] * k; h = 0; for (let i = q; i <= m.r1; i++) if (ys[i] !== undefined) h += heights[i] * k; }
          if ((sh.grid || opt.grid) && c < cwN) lines.push([X, Y, w, 0, { w: 0.4, c: "#c8c8c8" }], [X, Y, 0, h, { w: 0.4, c: "#c8c8c8" }], [X + w, Y, 0, h, { w: 0.4, c: "#c8c8c8" }], [X, Y + h, w, 0, { w: 0.4, c: "#c8c8c8" }]);
          if (!cell) continue; const st = cell.st, b = st.border, f = st.font, s = f.size * k;
          if (st.fill && st.fill !== "#ffffff") pg.ops.push({ k: "rect", x: X, y: Y, w, h, fill: st.fill });
          if (b.l) lines.push([X, Y, 0, h, b.l]); if (b.r) lines.push([X + w, Y, 0, h, b.r]); if (b.t) lines.push([X, Y, w, 0, b.t]); if (b.b) lines.push([X, Y + h, w, 0, b.b]);
          if (!cell.text) continue;
          const pad = 2 * k, al = st.h && st.h !== "general" ? st.h : cell.num ? "right" : cell.bool ? "center" : "left", kf = key(f), wr = st.wrap || al === "justify";
          let ls = wrapLines(cell.text, w / k - 4, f, wr); 
          if (cell.num && !wr && measure(ls[0], kf) * s > w - pad + 0.5) { let n = Math.floor((w - pad * 2) / (measure("#", kf) * s)); const g2 = +cell.text; ls = [isFinite(g2) && /^-?\d+\.\d+$/.test(cell.text) && measure(String(Math.round(g2)), kf) * s < w ? String(+g2.toPrecision(Math.max(1, Math.floor((w - pad * 2) / (measure("0", kf) * s)) - 1))) : "#".repeat(Math.max(1, n))]; }
          const lh = s * 1.22, th = ls.length * lh, y0 = st.v === "top" ? Y + pad * 0.5 : st.v === "center" ? Y + (h - th) / 2 : Y + h - th - pad * 0.3;
          // plain text may run over empty neighbours, but is cut at the next filled cell
          let maxW = w - pad * 2; if (!wr && !cell.num && !m && al === "left") for (let i = g.indexOf(c) + 1; i < g.length && !sh.rows[q]?.cells[g[i]]?.text; i++) { maxW += sh.cw[g[i]] * k; if (i === g.length - 1) maxW += Math.max(0, PW - M - right); } if (!wr && !cell.num && !m && al === "left" && g.indexOf(c) === g.length - 1) maxW += Math.max(0, PW - M - right);
          ls.forEach((t, i) => { let W = measure(t, kf) * s; if (W > maxW + 0.5 && !cell.num) { while (t.length > 1 && W > maxW) { t = t.slice(0, -1); W = measure(t, kf) * s; } } const tx = al === "right" ? X + w - pad - W - (st.indent || 0) * 6 * k : al === "center" || al === "centerContinuous" ? X + (w - W) / 2 : X + pad + (st.indent || 0) * 6 * k; const by = y0 + i * lh + s * 0.95; texts.push({ k: "t", x: tx, y: by, text: t, key: kf, size: s, color: f.color }); if (f.underline) texts.push({ k: "rect", x: tx, y: by + s * 0.1, w: W, h: Math.max(0.3, s * 0.055), fill: f.color }); if (f.strike) texts.push({ k: "rect", x: tx, y: by - s * 0.28, w: W, h: Math.max(0.3, s * 0.055), fill: f.color }); });
        }
        for (const [X, Y, w, h, b] of lines) { const t = Math.max(0.3, b.w * k); pg.ops.push({ k: "rect", x: X - t / 2, y: Y - t / 2, w: w + t, h: h + t, fill: b.c }); }
        pg.ops.push(...texts); pages.push(pg); r = r1;
      }
    }
  }
  return pages;
}
