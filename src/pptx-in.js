// PowerPoint (.pptx) -> drawn pages. Text, pictures, basic shapes, tables, theme colours and layouts.
import { Pack, mapFont, readTheme, drawColor, isPic, mix } from "./office.js";
const E = 12700;

export function readPptx(bytes, L) {
  const pk = new Pack(bytes); if (!pk.ok || !pk.f["ppt/presentation.xml"]) return null;
  const pres = pk.xml("ppt/presentation.xml"), rl = pk.rels("ppt/presentation.xml"), sz = pres.find("sldSz"), W = +sz.a.cx / E, H = +sz.a.cy / E, images = {}, pages = [];
  const defT = pres.find("defaultTextStyle");
  let no = 0;
  for (const id of pres.find("sldIdLst")?.all("sldId") || []) {
    no++; const sp = rl[id.a["r:id"]]?.target, sx = sp && pk.xml(sp)?.one("sld"); if (!sx || sx.a.show === "0") continue;
    const sr = pk.rels(sp), lp = Object.values(sr).find((r) => r.type === "slideLayout")?.target, lx = lp && pk.xml(lp)?.one("sldLayout"), lr = lp ? pk.rels(lp) : {}, mp = Object.values(lr).find((r) => r.type === "slideMaster")?.target, mx = mp && pk.xml(mp)?.one("sldMaster"), mr = mp ? pk.rels(mp) : {};
    const theme = readTheme(pk, Object.values(mr).find((r) => r.type === "theme")?.target), map = { ...(mx?.one("clrMap")?.a || {}) }; const ov = (sx.one("clrMapOvr") || lx?.one("clrMapOvr"))?.one("overrideClrMapping"); if (ov) Object.assign(map, ov.a);
    const col = (e) => drawColor(e, theme, map), ops = [], phOf = (s) => s.find("ph");
    const styles = mx?.one("txStyles");
    const fill = (pr, rels, dir) => { if (!pr) return undefined; if (pr.one("noFill")) return null; const s = pr.one("solidFill"); if (s) return col(s); const g = pr.one("gradFill"); if (g) { const st = g.deep("gs").map((q) => col(q)).filter(Boolean); if (st.length) return { c: "#" + mix(st[0].c.slice(1), st[st.length - 1].c.slice(1), 0.5), alpha: st[0].alpha, from: st[0].c, to: st[st.length - 1].c, ang: +(g.one("lin")?.a.ang || 0) / 60000 }; } const b = pr.one("blipFill"); if (b) return { img: b.find("blip")?.at("embed") }; return undefined; };
    const pic = (key, x, y, w, h, crop, clip) => ops.push({ k: "img", key, x, y, w, h, crop, clip });
    const useImg = (rid, rels) => { const t = rels[rid]?.target, b = t && pk.bytes(t); if (!isPic(b)) return null; images[t] = b; return t; };
    // background: slide, layout, then master
    for (const [x, rels] of [[sx, sr], [lx, lr], [mx, mr]]) { const bg = x?.one("cSld")?.one("bg"); if (!bg) continue; const f = bg.one("bgPr") ? fill(bg.one("bgPr")) : col(bg.one("bgRef")); if (f?.img) { const k = useImg(f.img, rels); if (k) pic(k, 0, 0, W, H); } else if (f?.c) ops.push(f.from ? { k: "grad", x: 0, y: 0, w: W, h: H, from: f.from, to: f.to, ang: f.ang } : { k: "rect", x: 0, y: 0, w: W, h: H, fill: f.c }); break; }
    const findPh = (tree, ph) => { if (!tree || !ph) return null; const ty = ph.a.type || "body", ix = ph.a.idx; const all = tree.deep("sp").filter((s) => phOf(s)); return all.find((s) => ix !== undefined && phOf(s).a.idx === ix && (phOf(s).a.type || "body") === ty) || all.find((s) => ix !== undefined && phOf(s).a.idx === ix && tree === lx) || all.find((s) => { const t = phOf(s).a.type || "body"; return t === ty || (ty === "ctrTitle" && t === "title") || (ty === "subTitle" && t === "body") || (ty === "obj" && t === "body"); }); };
    const pr1 = (e, r, p) => { if (!e) return; if (e.a.algn) p.align = { ctr: "center", r: "right", just: "justify", l: "left" }[e.a.algn] || "left"; if (e.a.marL !== undefined) p.left = +e.a.marL / E; if (e.a.indent !== undefined) p.first = +e.a.indent / E;
      const sp1 = (n) => { const q = e.one(n); if (!q) return undefined; return q.one("spcPts") ? { pt: +q.one("spcPts").a.val / 100 } : { pc: +q.one("spcPct").a.val.replace("%", "") / 100000 }; }; const b = sp1("spcBef"), a = sp1("spcAft"), l = sp1("lnSpc"); if (b) p.bef = b; if (a) p.aft = a; if (l) p.ln = l;
      if (e.one("buNone")) p.bu = null; else if (e.one("buChar")) p.bu = { ch: e.one("buChar").a.char, sym: /wing|symbol|webd/i.test(e.one("buFont")?.a.typeface || "") }; else if (e.one("buAutoNum")) p.bu = { auto: e.one("buAutoNum").a.type, start: +(e.one("buAutoNum").a.startAt || 1) }; if (e.one("buClr")) p.buC = col(e.one("buClr"))?.c;
      rp(e.one("defRPr"), r); };
    const rp = (e, r) => { if (!e) return r; if (e.a.sz) r.size = +e.a.sz / 100; if (e.a.b !== undefined) r.bold = e.a.b === "1" || e.a.b === "true"; if (e.a.i !== undefined) r.italic = e.a.i === "1" || e.a.i === "true"; if (e.a.u !== undefined) r.underline = e.a.u !== "none"; if (e.a.strike !== undefined) r.strike = e.a.strike !== "noStrike"; if (e.a.cap !== undefined) r.caps = e.a.cap === "all"; if (e.a.baseline) r.rise = +e.a.baseline > 0 ? 1 : +e.a.baseline < 0 ? -0.4 : 0;
      const f = e.one("solidFill") || e.one("gradFill")?.find("gs"); if (f) { const c = col(f); if (c) r.color = c.c; } const lt = e.one("latin")?.a.typeface; if (lt) { const n = /^\+mj/.test(lt) ? theme.fonts.major : /^\+mn/.test(lt) ? theme.fonts.minor : lt; r.font = mapFont(n); } const h = e.one("hlinkClick"); if (h) { const t = sr[h.at("id")]; if (t?.ext && /^https?:/i.test(t.target)) r.link = t.target; r.underline = true; const c = theme.col.hlink; if (c && !f) r.color = "#" + c.toLowerCase(); } return r; };
    // text body -> blocks, applying master / layout / shape list styles in order
    function text(tx, chain, kind, base) {
      const counters = {}, bp = tx.one("bodyPr"), scale = +(bp?.one("normAutofit")?.a.fontScale || 100000) / 100000, out = [], lnRed = +(bp?.one("normAutofit")?.a.lnSpcReduction || 0) / 100000;
      for (const p of tx.all("p")) {
        const pp = p.one("pPr"), lvl = +(pp?.a.lvl || 0), P = {}, R = { font: mapFont(theme.fonts.minor), size: 18, color: "#" + (theme.col[map.tx1 || "dk1"] || "000000").toLowerCase(), ...base };
        const ln = `lvl${lvl + 1}pPr`; pr1(defT?.one(ln), R, P); pr1(styles?.one(kind)?.one(ln), R, P); if (base?.color) R.color = base.color; for (const c of chain) pr1(c?.one("txBody")?.one("lstStyle")?.one(ln), R, P); pr1(tx.one("lstStyle")?.one(ln), R, P); pr1(pp, R, P);
        const rs = []; for (const k of p.kids) { if (k.name === "r") rs.push({ ...rp(k.one("rPr"), { ...R }), text: k.one("t")?.text || "" }); else if (k.name === "br") rs.push({ ...rp(k.one("rPr"), { ...R }), br: "line" }); else if (k.name === "fld") rs.push({ ...rp(k.one("rPr"), { ...R }), text: k.a.type === "slidenum" ? String(no) : k.one("t")?.text || "" }); }
        const er = rp(p.one("endParaRPr"), { ...R }); rs.forEach((r) => { r.size = r.size * scale; }); const s0 = rs[0]?.size || er.size * scale, sp = (v) => !v ? 0 : v.pt !== undefined ? v.pt * scale : v.pc * s0 * 1.2;
        const b = { type: "p", runs: rs, size: s0, align: P.align || "left", left: P.left || 0, first: P.first || 0, before: out.length ? sp(P.bef) : 0, after: sp(P.aft), line: P.ln?.pt ? { exact: P.ln.pt } : { mult: ((P.ln?.pc ?? 1) - lnRed) * 1.04 } };
        if (P.bu && rs.some((r) => r.text)) { let t; if (P.bu.auto) { counters[lvl] = (counters[lvl] ?? P.bu.start - 1) + 1; for (const q in counters) if (+q > lvl) delete counters[q]; const n = counters[lvl], a = P.bu.auto, v = /alphaLc/.test(a) ? String.fromCharCode(96 + n) : /alphaUc/.test(a) ? String.fromCharCode(64 + n) : String(n); t = /ParenR/.test(a) ? v + ")" : /ParenBoth/.test(a) ? `(${v})` : v + "."; } else t = P.bu.sym ? "•" : P.bu.ch; b.marker = { ...rs[0], underline: false, bold: P.bu.auto ? rs[0].bold : false, text: t, color: P.buC || rs[0].color, font: P.bu.auto ? rs[0].font : "sans" }; } else if (!P.bu) { if (b.first < 0) { b.left += 0; b.first = Math.max(b.first, -b.left); } }
        out.push(b);
      }
      return out;
    }
    const xf = (e) => e && { x: +e.one("off").a.x / E, y: +e.one("off").a.y / E, w: +e.one("ext").a.cx / E, h: +e.one("ext").a.cy / E, rot: +(e.a.rot || 0) / 60000, fh: e.a.flipH === "1", fv: e.a.flipV === "1" };
    function tree(node, rels, T, skipPh) {
      for (const s of node.kids) {
        if (s.name === "grpSp") { const g = s.one("grpSpPr")?.one("xfrm"); let T2 = T; if (g?.one("chOff")) { const o = xf(g), cx = +g.one("chOff").a.x / E, cy = +g.one("chOff").a.y / E, cw = +g.one("chExt").a.cx / E || 1, ch = +g.one("chExt").a.cy / E || 1, kx = o.w / cw, ky = o.h / ch; T2 = (b) => T({ ...b, x: o.x + (b.x - cx) * kx, y: o.y + (b.y - cy) * ky, w: b.w * kx, h: b.h * ky }); } tree(s, rels, T2, skipPh); continue; }
        if (s.name === "AlternateContent") { tree(s.one("Fallback") || s.one("Choice") || s, rels, T, skipPh); continue; }
        const nv = s.kids.find((k) => /^nv/.test(k.name || "")); if (nv?.find("cNvPr")?.a.hidden === "1") continue;
        const ph = phOf(s); if (skipPh && ph) continue;
        const inh = ph ? [findPh(mx, ph), findPh(lx, ph)].filter(Boolean) : [];
        const get = (f) => { let v = f(s); if (v !== undefined) return v; for (const i of [...inh].reverse()) { v = f(i); if (v !== undefined) return v; } return undefined; };
        const X = get((q) => { const e = (q.one("spPr") || q)?.one("xfrm"); return e ? xf(e) : undefined; }); if (!X) continue;
        const b = T(X), rot = X.rot;
        const mark = ops.length;
        if (s.name === "graphicFrame") {
          const t = s.find("tbl"); if (!t) continue; const cols = t.one("tblGrid").all("gridCol").map((c) => +c.a.w / E), k = b.w / (cols.reduce((a, c) => a + c, 0) || 1), trs = t.all("tr"), first = t.one("tblPr")?.a.firstRow === "1", band = t.one("tblPr")?.a.bandRow === "1", ac = theme.col.accent1 || "4472C4";
          const line = (e) => { if (!e || e.one("noFill")) return e ? null : undefined; const c = col(e.one("solidFill")); return { w: (+e.a.w || 12700) / E, c: c?.c || "#000000" }; };
          const tb = { type: "t", cols: cols.map((c) => c * k), rows: trs.map((tr, ri) => ({ min: +tr.a.h / E, cells: tr.all("tc").filter((c) => c.a.hMerge !== "1").map((c) => { const p = c.one("tcPr"), f = fill(p), hd = first && ri === 0, m = (n, d) => p?.a[n] !== undefined ? +p.a[n] / E : d, wh = { w: 0.75, c: "#ffffff" }, L = (n) => { const v = line(p?.one(n)); return v === undefined ? wh : v; }; return { span: +(c.a.gridSpan || 1), vspan: +(c.a.rowSpan || 1), merged: c.a.vMerge === "1", shade: f ? f.c : f === null ? undefined : hd ? "#" + ac.toLowerCase() : band ? "#" + mix("FFFFFF", ac, ri % 2 === (first ? 1 : 0) ? 0.35 : 0.15) : undefined, valign: { ctr: "center", b: "bottom" }[p?.a.anchor], pad: [m("marT", 3.6), m("marR", 7.2), m("marB", 3.6), m("marL", 7.2)], borders: { t: L("lnT"), b: L("lnB"), l: L("lnL"), r: L("lnR") }, blocks: text(c.one("txBody"), [], "otherStyle", hd && !f ? { bold: true, color: "#ffffff" } : {}) }; }) })) };
          let y = b.y; for (const r of L.table(tb, b.w + 1).rows) { ops.push(...L.shift(r.ops, b.x, y)); y += r.h; } continue;
        }
        if (s.name === "pic") { const bf = s.one("blipFill"), k = useImg(bf?.find("blip")?.at("embed"), rels), c = bf?.one("srcRect")?.a; if (k) pic(k, b.x, b.y, b.w, b.h, c && [c.l, c.t, c.r, c.b].map((v) => (+v || 0) / 100000), s.find("prstGeom")?.a.prst); }
        else if (s.name === "sp" || s.name === "cxnSp") {
          const pr = s.one("spPr"), st = s.one("style"), geom = get((q) => q.one("spPr")?.one("prstGeom")?.a.prst) || (pr?.one("custGeom") ? "cust" : "rect"); let f = get((q) => fill(q.one("spPr"))); if (f === undefined && st?.one("fillRef") && st.one("fillRef").a.idx !== "0") f = col(st.one("fillRef"));
          const le = get((q) => q.one("spPr")?.one("ln")); let ln = le ? (le.one("noFill") ? null : { c: col(le.one("solidFill"))?.c, w: (+le.a.w || 9525) / E }) : undefined; if ((!ln || !ln.c) && ln !== null && st?.one("lnRef") && st.one("lnRef").a.idx !== "0") ln = { c: col(st.one("lnRef"))?.c || "#000000", w: ln?.w || 0.75 }; if (ln && !ln.c) ln = null;
          if (/line|Connector/i.test(geom)) { if (ln) { const x1 = X.fh ? b.x + b.w : b.x, x2 = X.fh ? b.x : b.x + b.w, y1 = X.fv ? b.y + b.h : b.y, y2 = X.fv ? b.y : b.y + b.h; ops.push({ k: "line", x1, y1, x2, y2, x: x1, y: y1, color: ln.c, width: ln.w, arrow: !!le?.one("tailEnd") && le.one("tailEnd").a.type !== "none" }); } }
          else if (f?.img) { const k = useImg(f.img, rels); if (k) pic(k, b.x, b.y, b.w, b.h); }
          else if (geom !== "cust" ? f || ln : f) { let path; if (geom === "cust") path = custom(pr.one("custGeom"), b, X); ops.push({ k: "shape", geom, x: b.x, y: b.y, w: b.w, h: b.h, fill: f?.c, alpha: f?.alpha ?? 1, stroke: ln?.c, width: ln?.w || 0, adj: +(s.find("avLst")?.one("gd")?.a.fmla?.replace("val ", "") || NaN), path, fh: X.fh, fv: X.fv }); }
          const tx = s.one("txBody");
          if (tx && tx.deep("t").some((t) => t.text)) {
            const ty = ph?.a.type || (ph ? "body" : ""), kind = /itle/.test(ty) && ty !== "subTitle" ? "titleStyle" : ph && !/dt|ftr|sldNum/.test(ty) ? "bodyStyle" : "otherStyle", bpA = (n) => get((q) => q.one("txBody")?.one("bodyPr")?.a[n]), ins = [["tIns", 3.6], ["rIns", 7.2], ["bIns", 3.6], ["lIns", 7.2]].map(([n, d]) => bpA(n) !== undefined ? +bpA(n) / E : d), k = { ellipse: [0.146, 0.146], diamond: [0.25, 0.25], chevron: [0, 0.3], triangle: [0.4, 0.2], hexagon: [0.1, 0.12], homePlate: [0, 0.08], rightArrow: [0.25, 0.05], leftArrow: [0.25, 0.05] }[geom]; if (k) { ins[0] += b.h * k[0]; ins[2] += b.h * k[0]; ins[1] += b.w * k[1]; ins[3] += b.w * k[1]; }
            const fr = st?.one("fontRef"), base = fr && !ph ? { color: col(fr)?.c } : {}; if (base.color === undefined) delete base.color; if (kind === "titleStyle") base.font = mapFont(theme.fonts.major);
            const vert = bpA("vert"), side = vert === "vert" || vert === "vert270", bw = side ? b.h : b.w, bh = side ? b.w : b.h, fl = L.flow(text(tx, inh, kind, base), bpA("wrap") === "none" ? 4000 : Math.max(10, bw - ins[1] - ins[3])), an = bpA("anchor");
            const dy = an === "ctr" ? (bh - ins[0] - ins[2] - fl.h) / 2 : an === "b" ? bh - ins[0] - ins[2] - fl.h : 0, t = L.shift(fl.ops, side ? b.x + b.w / 2 - bw / 2 + ins[3] : b.x + ins[3], side ? b.y + b.h / 2 - bh / 2 + ins[0] + dy : b.y + ins[0] + dy);
            if (side) t.forEach((o) => { o.rot = [vert === "vert" ? 90 : -90, b.x + b.w / 2, b.y + b.h / 2]; }); ops.push(...t);
          }
        }
        if (rot) for (const o of ops.slice(mark)) o.rot = o.rot ? [o.rot[0] + rot, o.rot[1], o.rot[2]] : [rot, b.x + b.w / 2, b.y + b.h / 2];
      }
    }
    function custom(g, b, X) { const p = g.one("pathLst")?.one("path"); if (!p) return null; const w = +p.a.w || X.w * E, h = +p.a.h || X.h * E, pt = (q) => [b.x + (X.fh ? 1 - +q.a.x / w : +q.a.x / w) * b.w, b.y + (X.fv ? 1 - +q.a.y / h : +q.a.y / h) * b.h], out = []; let cur = [b.x, b.y]; for (const c of p.kids) { const q = (c.all?.("pt") || []).map(pt); if (c.name === "moveTo") { out.push(["M", ...q[0]]); cur = q[0]; } else if (c.name === "lnTo") { out.push(["L", ...q[0]]); cur = q[0]; } else if (c.name === "cubicBezTo" && q.length === 3) { out.push(["C", ...q.flat()]); cur = q[2]; } else if (c.name === "quadBezTo" && q.length === 2) { out.push(["C", cur[0] + (q[0][0] - cur[0]) * 2 / 3, cur[1] + (q[0][1] - cur[1]) * 2 / 3, q[1][0] + (q[0][0] - q[1][0]) * 2 / 3, q[1][1] + (q[0][1] - q[1][1]) * 2 / 3, ...q[1]]); cur = q[1]; } else if (c.name === "close") out.push(["Z"]); } return out.some((o) => o.flat().some((v) => Number.isNaN(v))) ? null : out; }
    const I = (b) => b; if (mx && sx.a.showMasterSp !== "0" && lx?.a.showMasterSp !== "0") tree(mx.one("cSld").one("spTree"), mr, I, true); if (lx && sx.a.showMasterSp !== "0") tree(lx.one("cSld").one("spTree"), lr, I, true);
    tree(sx.one("cSld").one("spTree"), sr, I, false); pages.push({ w: W, h: H, ops });
  }
  return { pages, images };
}
