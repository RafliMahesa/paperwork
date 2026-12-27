// Word (.docx) -> layout document
import { Pack, mapFont, readTheme, isPic, tint } from "./office.js";
const tw = (v) => (+v || 0) / 20, on = (e) => !!e && !/^(0|false|off|none)$/.test(e.at("val") ?? "1");
const HL = { yellow: "ffff00", green: "00ff00", cyan: "00ffff", magenta: "ff00ff", blue: "0000ff", red: "ff0000", darkBlue: "000080", darkCyan: "008080", darkGreen: "008000", darkMagenta: "800080", darkRed: "800000", darkYellow: "808000", darkGray: "808080", lightGray: "c0c0c0", black: "000000" };
const BUL = { "\uf0b7": "•", "\uf0a7": "▪", "\uf0d8": "➢", "\uf0fc": "✓", "\uf076": "❖", "\uf0a8": "□", o: "◦", "\uf02d": "–" };

export function readDocx(bytes) {
  const pk = new Pack(bytes);
  if (!pk.ok || !pk.f["word/document.xml"]) return null;
  const images = {}, D = "word/document.xml", body = pk.xml(D).find("body"), rels = pk.rels(D);
  const theme = readTheme(pk, Object.values(rels).find((r) => r.type === "theme")?.target || "word/theme/theme1.xml");
  const stylesX = pk.xml("word/styles.xml"), styles = {}, numX = pk.xml("word/numbering.xml");
  let defP = null;
  for (const s of stylesX?.deep("style") || []) { styles[s.at("styleId")] = s; if (s.at("type") === "paragraph" && s.at("default") === "1") defP = s.at("styleId"); }
  const dd = stylesX?.find("docDefaults");
  const color = (e) => { if (!e) return undefined; const tc = e.at("themeColor"), v = e.at("val"); if (v && v !== "auto" && /^[0-9a-f]{6}$/i.test(v)) return "#" + v.toLowerCase(); if (tc) { const h = theme.col[{ text1: "dk1", background1: "lt1", text2: "dk2", background2: "lt2", dark1: "dk1", light1: "lt1", hyperlink: "hlink" }[tc] || tc]; if (h) return "#" + h.toLowerCase(); } return v === "auto" ? "#000000" : undefined; };
  const shade = (e) => { if (!e) return undefined; const f = e.at("fill"); if (f && /^[0-9a-f]{6}$/i.test(f)) return "#" + f.toLowerCase(); return undefined; };

  function rPr(e, r = {}) {
    if (!e) return r; r = { ...r };
    const f = e.one("rFonts");
    if (f) { const th = f.at("asciiTheme") || f.at("hAnsiTheme"), n = th ? theme.fonts[/major/.test(th) ? "major" : "minor"] : f.at("ascii") || f.at("hAnsi"); if (n) { r.font = mapFont(n); r.face = n; } }
    if (e.one("sz")) r.size = +e.one("sz").at("val") / 2;
    for (const [k, n] of [["bold", "b"], ["italic", "i"], ["strike", "strike"], ["caps", "caps"], ["hidden", "vanish"]]) if (e.one(n)) r[k] = on(e.one(n));
    if (e.one("smallCaps")) r.caps = on(e.one("smallCaps"));
    if (e.one("dstrike")) r.strike = on(e.one("dstrike"));
    if (e.one("u")) r.underline = e.one("u").at("val") !== "none";
    const c = color(e.one("color")); if (c) r.color = c;
    if (e.one("highlight")) { const h = HL[e.one("highlight").at("val")]; r.bg = h ? "#" + h : undefined; }
    if (e.one("shd")) { const s = shade(e.one("shd")); if (s && s !== "#ffffff") r.bg = s; }
    const va = e.one("vertAlign")?.at("val"); if (va) r.rise = va === "superscript" ? 1 : va === "subscript" ? -0.4 : 0;
    return r;
  }
  function pPr(e, p = {}) {
    if (!e) return p; p = { ...p };
    const j = e.one("jc")?.at("val"); if (j) p.align = { center: "center", right: "right", end: "right", both: "justify", distribute: "justify" }[j] || "left";
    const s = e.one("spacing");
    if (s) {
      if (s.at("before") !== undefined) p.before = tw(s.at("before")); if (s.at("after") !== undefined) p.after = tw(s.at("after"));
      if (on({ at: () => s.at("beforeAutospacing") ?? "0" })) p.before = 14; if (on({ at: () => s.at("afterAutospacing") ?? "0" })) p.after = 14;
      if (s.at("line")) { const v = +s.at("line"), r = s.at("lineRule"); p.line = r === "exact" ? { exact: v / 20 } : r === "atLeast" ? { min: v / 20 } : { mult: v / 240 * 1.04 }; }
    }
    const i = e.one("ind");
    if (i) { const g = (a, b) => i.at(a) ?? i.at(b); if (g("left", "start") !== undefined) p.left = tw(g("left", "start")); if (g("right", "end") !== undefined) p.right = tw(g("right", "end")); if (i.at("firstLine") !== undefined) p.first = tw(i.at("firstLine")); if (i.at("hanging") !== undefined) p.first = -tw(i.at("hanging")); }
    if (e.one("tabs")) p.tabs = [...(p.tabs || []), ...e.one("tabs").all("tab").filter((t) => t.at("val") !== "clear").map((t) => ({ pos: tw(t.at("pos")), align: { right: "right", end: "right", center: "center", decimal: "right" }[t.at("val")] || "left", leader: t.at("leader") && t.at("leader") !== "none" }))].sort((a, b) => a.pos - b.pos);
    if (e.one("shd")) p.shade = shade(e.one("shd"));
    if (e.one("keepNext")) p.keep = on(e.one("keepNext"));
    if (e.one("pageBreakBefore")) p.breakBefore = on(e.one("pageBreakBefore"));
    if (e.one("contextualSpacing")) p.contextual = on(e.one("contextualSpacing"));
    const bb = e.one("pBdr")?.one("bottom"); if (bb && bb.at("val") !== "nil" && bb.at("val") !== "none") p.rule = { w: Math.max(0.5, (+bb.at("sz") || 4) / 8), c: color(bb) || "#000000" };
    if (e.one("numPr")) { const n = e.one("numPr"); p.num = { id: n.one("numId")?.at("val") ?? p.num?.id, lvl: +(n.one("ilvl")?.at("val") ?? p.num?.lvl ?? 0) }; }
    return p;
  }
  const cache = {};
  function style(id, seen = 0) {
    if (!id || !styles[id] || seen > 12) return { p: pPr(dd?.one("pPrDefault", "pPr"), {}), r: rPr(dd?.one("rPrDefault", "rPr"), { font: "serif", size: 10 }) };
    if (cache[id]) return cache[id];
    const s = styles[id], b = style(s.one("basedOn")?.at("val"), seen + 1);
    return (cache[id] = { p: pPr(s.one("pPr"), b.p), r: rPr(s.one("rPr"), b.r) });
  }
  const rStyle = (id, r, seen = 0) => { const s = styles[id]; if (!s || seen > 12) return r; return rPr(s.one("rPr"), rStyle(s.one("basedOn")?.at("val"), r, seen + 1)); };

  /* numbering */
  const abs = {}, nums = {}, count = {};
  for (const a of numX?.deep("abstractNum") || []) abs[a.at("abstractNumId")] = a;
  for (const n of numX?.deep("num") || []) nums[n.at("numId")] = { a: abs[n.one("abstractNumId")?.at("val")], id: n.one("abstractNumId")?.at("val"), over: n.all("lvlOverride") };
  const roman = (n) => { let s = ""; for (const [v, t] of [[1000, "m"], [900, "cm"], [500, "d"], [400, "cd"], [100, "c"], [90, "xc"], [50, "l"], [40, "xl"], [10, "x"], [9, "ix"], [5, "v"], [4, "iv"], [1, "i"]]) while (n >= v) { s += t; n -= v; } return s; };
  const fmtNum = (n, f) => ({ lowerLetter: () => String.fromCharCode(97 + (n - 1) % 26).repeat(Math.ceil(n / 26)), upperLetter: () => String.fromCharCode(65 + (n - 1) % 26).repeat(Math.ceil(n / 26)), lowerRoman: () => roman(n), upperRoman: () => roman(n).toUpperCase(), decimalZero: () => String(n).padStart(2, "0"), none: () => "" }[f] || (() => String(n)))();
  function numbering(p, r) {
    const n = nums[p.num?.id]; if (!n?.a || p.num.id === "0") return p;
    const L = (l) => n.over.find((o) => +o.at("ilvl") === l)?.one("lvl") || n.a.all("lvl").find((x) => +x.at("ilvl") === l), lv = L(p.num.lvl); if (!lv) return p;
    const c = (count[n.id] ??= []); 
    for (let l = 0; l < p.num.lvl; l++) c[l] ??= +(L(l)?.one("start")?.at("val") ?? 1);
    c[p.num.lvl] = c[p.num.lvl] === undefined ? +(n.over.find((o) => +o.at("ilvl") === p.num.lvl)?.one("startOverride")?.at("val") ?? lv.one("start")?.at("val") ?? 1) : c[p.num.lvl] + 1; c.length = p.num.lvl + 1;
    const f = lv.one("numFmt")?.at("val"), raw = lv.one("lvlText")?.at("val") ?? "";
    const base = pPr(lv.one("pPr"), {}), q = { ...p, left: p.own?.left ?? base.left ?? p.left, first: p.own?.first ?? base.first ?? p.first };
    const mr = rPr(lv.one("rPr"), { ...r, underline: false, bg: undefined });
    const text = f === "bullet" ? BUL[raw] || (/[\ue000-\uf8ff]/.test(raw) ? "•" : raw) : raw.replace(/%(\d)/g, (_, k) => fmtNum(c[k - 1] ?? 1, L(k - 1)?.one("numFmt")?.at("val")));
    return { ...q, marker: { ...mr, text, font: f === "bullet" ? "sans" : mr.font } };
  }

  /* runs */
  const picture = (d, rl) => {
    const blip = d.find("blip"), id = blip?.at("embed"), ext = d.find("extent"); if (!id || !rl[id] || !isPic(pk.bytes(rl[id].target))) return null;
    images[rl[id].target] = pk.bytes(rl[id].target);
    return { key: rl[id].target, w: (+ext?.at("cx") || 0) / 12700 || 200, h: (+ext?.at("cy") || 0) / 12700 || 150 };
  };
  function runs(node, base, rl, out, ctx) {
    for (const k of node.kids) {
      if (!k.name) continue;
      if (k.name === "r") {
        const st = k.one("rPr")?.one("rStyle")?.at("val"), r = rPr(k.one("rPr"), st ? rStyle(st, base) : base);
        if (ctx.link) r.link = ctx.link;
        if (r.hidden) continue;
        for (const c of k.kids) {
          const n = c.name;
          if (n === "fldChar") { const t = c.at("fldCharType"); if (t === "begin") ctx.f.push({ code: "", show: false }); else if (t === "separate") { const f = ctx.f.at(-1); if (f) { f.show = true; const m = f.code.trim().match(/^(PAGE|NUMPAGES)\b/); if (m) { out.push({ ...r, field: m[1], text: "0" }); f.skip = true; } } } else { const f = ctx.f.pop(); if (f && !f.show) { const m = f.code.trim().match(/^(PAGE|NUMPAGES)\b/); if (m) out.push({ ...r, field: m[1], text: "0" }); } } continue; }
          if (n === "instrText") { const f = ctx.f.at(-1); if (f) f.code += c.text; continue; }
          if (ctx.f.some((f) => !f.show || f.skip)) continue;
          if (n === "t") out.push({ ...r, text: c.text });
          else if (n === "tab" || n === "ptab") out.push({ ...r, tab: true });
          else if (n === "br") out.push({ ...r, br: c.at("type") === "page" ? "page" : "line" });
          else if (n === "cr") out.push({ ...r, br: "line" });
          else if (n === "noBreakHyphen") out.push({ ...r, text: "\u2011" });
          else if (n === "sym") out.push({ ...r, font: "sans", text: BUL[String.fromCharCode(parseInt(c.at("char"), 16))] || "•" });
          else if (n === "drawing" || n === "pict" || n === "AlternateContent" || n === "object") {
            const d = n === "AlternateContent" ? c.one("Choice") || c : c;
            const pic = d.find("blip") ? picture(d, rl) : null; if (pic) out.push({ ...r, image: pic });
            for (const tb of d.deep("txbxContent")) ctx.boxes.push(tb);
          }
        }
      } else if (k.name === "hyperlink") { const t = rl[k.at("id")]; runs(k, base, rl, out, { ...ctx, link: t?.ext && /^(https?|mailto):/i.test(t.target) ? t.target : undefined }); }
      else if (k.name === "fldSimple") { const m = (k.at("instr") || "").trim().match(/^(PAGE|NUMPAGES)\b/); if (m) out.push({ ...rPr(k.one("r")?.one("rPr"), base), field: m[1], text: "0" }); else runs(k, base, rl, out, ctx); }
      else if (["ins", "smartTag", "sdt", "sdtContent", "customXml", "moveTo", "dir", "bdo"].includes(k.name)) runs(k, base, rl, out, ctx);
      else if (k.name === "oMath" || k.name === "oMathPara") out.push({ ...base, font: "serif", italic: true, text: k.text });
    }
    return out;
  }
  function para(e, rl, tr) {
    const pp = e.one("pPr"), id = pp?.one("pStyle")?.at("val") || defP, st = style(id);
    const own = pPr(pp, {}); let p = pPr(pp, tr?.p ? { ...st.p, ...tr.p } : st.p); p.own = own; p.style = id;
    const base = tr?.r ? { ...st.r, ...tr.r } : st.r, ctx = { f: [], boxes: [] };
    p = numbering(p, rPr(pp?.one("rPr"), base));
    const rs = runs(e, base, rl, [], ctx), out = [{ ...p, type: "p", runs: rs.map((r) => ({ ...r, color: r.color || "#000000" })), size: rPr(pp?.one("rPr"), base).size }];
    if (p.tabs?.some((t) => t.leader)) out[0].runs.forEach((r) => { if (r.tab) r.leader = true; });
    for (const b of ctx.boxes) out.push(...blocks(b, rl));
    return out;
  }
  const bord = (e, n, d) => { const b = e?.one(n); if (!b) return d; const v = b.at("val"); if (!v || v === "nil" || v === "none") return null; return { w: Math.max(0.35, (+b.at("sz") || 4) / 8), c: color(b) || "#000000" }; };
  function table(e, rl) {
    const tp = e.one("tblPr"), sid = tp?.one("tblStyle")?.at("val"), ts = styles[sid], chain = []; for (let s = ts, i = 0; s && i < 8; i++) { chain.unshift(s); s = styles[s.one("basedOn")?.at("val")]; }
    let B = {}; const grab = (x) => { if (x) for (const k of ["top", "left", "bottom", "right", "insideH", "insideV"]) { const b = bord(x, k) ?? (x.one(k) ? null : undefined); if (b !== undefined) B[k] = b; const alt = { left: "start", right: "end" }[k]; if (alt && x.one(alt)) B[k] = bord(x, alt); } };
    for (const s of chain) grab(s.one("tblPr")?.one("tblBorders")); grab(tp?.one("tblBorders"));
    const cond = (n) => chain.map((s) => s.all("tblStylePr").find((c) => c.at("type") === n)).filter(Boolean).pop();
    const look = tp?.one("tblLook"), lk = (n, bit) => look?.at(n) !== undefined ? look.at(n) === "1" : !!(parseInt(look?.at("val") || "04A0", 16) & bit);
    const mar = chain.map((s) => s.one("tblPr")?.one("tblCellMar")).concat(tp?.one("tblCellMar")).filter(Boolean).pop(), mv = (m, n, a, d) => m?.one(n) || m?.one(a) ? tw((m.one(n) || m.one(a)).at("w")) : d;
    const pad = [mv(mar, "top", "top", 0), mv(mar, "right", "end", 5.4), mv(mar, "bottom", "bottom", 0), mv(mar, "left", "start", 5.4)];
    let cols = (e.one("tblGrid")?.all("gridCol") || []).map((c) => tw(c.at("w"))); const trs = []; for (const k of e.kids) { if (k.name === "tr") trs.push(k); else if (k.name === "sdt") trs.push(...(k.one("sdtContent")?.all("tr") || [])); }
    const cellsOf = (tr) => tr.kids.flatMap((k) => k.name === "tc" ? [k] : k.name === "sdt" ? k.one("sdtContent")?.all("tc") || [] : []);
    const nCol = Math.max(1, ...trs.map((tr) => cellsOf(tr).reduce((a, c) => a + +(c.one("tcPr")?.one("gridSpan")?.at("val") || 1), 0)));
    if (cols.length < nCol || !cols.some((c) => c)) { const first = trs.find((tr) => cellsOf(tr).length === nCol); cols = Array.from({ length: nCol }, (_, i) => tw(first && cellsOf(first)[i]?.one("tcPr")?.one("tcW")?.at("w")) || 460 / nCol); }
    const rows = trs.map((tr, ri) => {
      const rp = tr.one("trPr"), h = rp?.one("trHeight"), hv = tw(h?.at("val")), firstR = ri === 0 && lk("firstRow", 0x20), lastR = ri === trs.length - 1 && lk("lastRow", 0x40), band = !lk("noHBand", 0x200) && (ri - (lk("firstRow", 0x20) ? 1 : 0)) % 2 === 0;
      let col = 0; const cs = cellsOf(tr);
      const cells = cs.map((tc, ci) => {
        const cp = tc.one("tcPr"), span = +(cp?.one("gridSpan")?.at("val") || 1), vm = cp?.one("vMerge");
        const cn = [band && !firstR && !lastR ? cond("band1Horz") : null, col === 0 && lk("firstColumn", 0x80) ? cond("firstCol") : null, lastR ? cond("lastRow") : null, firstR ? cond("firstRow") : null].filter(Boolean);
        let sh = chain.map((s) => shade(s.one("tcPr")?.one("shd"))).filter(Boolean).pop(), r = {}, p = {}; for (const s of chain) { r = rPr(s.one("rPr"), r); p = pPr(s.one("pPr"), p); }
        const cb = {}; for (const c of cn) { sh = shade(c.one("tcPr")?.one("shd")) || sh; r = rPr(c.one("rPr"), r); const q = c.one("tcPr")?.one("tcBorders"); if (q) for (const s of ["top", "bottom", "left", "right"]) if (q.one(s)) cb[s] = bord(q, s); }
        sh = shade(cp?.one("shd")) || sh; const tb = cp?.one("tcBorders"), edge = (s, out, ins, isOut) => { const o = bord(tb, s); if (tb?.one(s)) return o; if (cb[s] !== undefined) return cb[s]; return isOut ? B[out] : B[ins]; };
        const cm = cp?.one("tcMar"), pd = [mv(cm, "top", "top", pad[0]), mv(cm, "right", "end", pad[1]), mv(cm, "bottom", "bottom", pad[2]), mv(cm, "left", "start", pad[3])];
        const cell = { span, vstart: vm && vm.at("val") === "restart", merged: !!vm && vm.at("val") !== "restart", col, shade: sh === "#ffffff" ? undefined : sh, valign: cp?.one("vAlign")?.at("val"), pad: pd, blocks: blocks(tc, rl, { p, r }),
          borders: { t: edge("top", "top", "insideH", ri === 0), b: edge("bottom", "bottom", "insideH", ri === trs.length - 1), l: edge("left", "left", "insideV", ci === 0), r: edge("right", "right", "insideV", ci === cs.length - 1) } };
        col += span; return cell;
      });
      return { cells, min: h?.at("hRule") === "exact" ? 0 : hv, exact: h?.at("hRule") === "exact" ? hv : undefined, header: on(rp?.one("tblHeader")) && ri < 4 };
    });
    rows.forEach((r, i) => r.cells.forEach((c) => { if (c.vstart) { let n = 1; while (rows[i + n]?.cells.some((d) => d.col === c.col && d.merged)) n++; c.vspan = n; const l = rows[i + n - 1].cells.find((d) => d.col === c.col); if (l && n > 1) c.borders.b = l.borders.b; } }));
    const jc = tp?.one("jc")?.at("val");
    return { type: "t", cols, rows, left: tp?.one("tblInd") ? tw(tp.one("tblInd").at("w")) : jc ? 0 : -pad[3], align: jc === "center" ? "center" : jc === "right" || jc === "end" ? "right" : "left" };
  }
  function blocks(node, rl, tr) {
    const out = [];
    for (const k of node.kids) {
      if (k.name === "p") { out.push(...para(k, rl, tr)); const s = k.one("pPr")?.one("sectPr"); if (s) out.push({ type: "_sect", s }); }
      else if (k.name === "tbl") out.push(table(k, rl));
      else if (k.name === "sdt") out.push(...blocks(k.one("sdtContent") || k, rl, tr));
      else if (["ins", "customXml", "smartTag"].includes(k.name)) out.push(...blocks(k, rl, tr));
      else if (k.name === "sectPr") out.push({ type: "_sect", s: k });
    }
    out.forEach((b, i) => { const a = out[i - 1]; if (b.contextual && a?.type === "p" && a.style === b.style) { b.before = 0; a.after = 0; } });
    return out;
  }
  let lastHF = {};
  function page(s) {
    const z = s?.one("pgSz"), m = s?.one("pgMar"), num = (e, k, d) => e?.at(k) !== undefined ? Math.abs(tw(e.at(k))) : d;
    const pg = { w: num(z, "w", 595.3), h: num(z, "h", 841.9), mt: num(m, "top", 72), mr: num(m, "right", 72), mb: num(m, "bottom", 72), ml: num(m, "left", 72), hd: num(m, "header", 36), fd: num(m, "footer", 36), titlePg: on(s?.one("titlePg")) };
    const part = (kind, type) => { const r = s?.all(kind + "Reference").find((x) => (x.at("type") || "default") === type), t = r && rels[r.at("id")]?.target, x = t && pk.xml(t); const k = kind + type; if (x) lastHF[k] = () => blocks(x.kids.find((n) => n.name), pk.rels(t)); return lastHF[k]?.(); };
    pg.header = part("header", "default"); pg.footer = part("footer", "default"); if (pg.titlePg) { pg.firstHeader = part("header", "first"); pg.firstFooter = part("footer", "first"); }
    return pg;
  }
  const raw = blocks(body, rels), secs = raw.filter((b) => b.type === "_sect"), pgs = secs.map((b) => page(b.s)); if (!pgs.length) pgs.push(page(null));
  const out = []; let si = 0;
  for (const b of raw) { if (b.type !== "_sect") { out.push(b); continue; } si++; if (si < pgs.length) out.push({ type: "section", page: pgs[si], continuous: secs[si].s.one("type")?.at("val") === "continuous" }); }
  return { page: pgs[0], blocks: out, images };
}
