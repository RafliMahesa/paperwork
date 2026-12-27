// Reads a page as paragraphs, tables and pictures, for exporting to Word, Excel, PowerPoint and Markdown.
export function makeStructure({ pageLines, mupdf }) {
  const { Device, Matrix, ColorSpace } = mupdf;
  const med = (a) => { const s = [...a].sort((x, y) => x - y); return s[s.length >> 1] || 0; };
  const famOf = (c) => { const s = c.font.replace(/^[A-Z]{6}\+/, ""); return s.replace(/[-,]?(Bold|Italic|Oblique|Regular|MT|PSMT|PS|Roman|BoldItalic|BoldMT|ItalicMT)+$/gi, "").replace(/([a-z])([A-Z])/g, "$1 $2") || "Arial"; };

  // runs with the same look
  function runsOf(chars) {
    const out = [];
    for (const c of chars) {
      const st = { face: famOf(c), size: Math.round(c.size * 2) / 2, bold: c.bold || /bold|black|heavy/i.test(c.font), italic: c.italic || /italic|oblique/i.test(c.font), color: "#" + c.color.map((v) => Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16).padStart(2, "0")).join("") }, l = out[out.length - 1];
      if (l && (c.c === " " || (l.face === st.face && l.size === st.size && l.bold === st.bold && l.italic === st.italic && l.color === st.color))) l.text += c.c; else out.push({ ...st, text: c.c });
    }
    return out;
  }

  function lattice(vectors, W, H) {
    // straight rules -> grid cells
    const hs = [], vs = [];
    for (const [x0, y0, x1, y1] of vectors) {
      const w = x1 - x0, h = y1 - y0;
      if (h < 3 && w > 8) hs.push([(y0 + y1) / 2, x0, x1]); else if (w < 3 && h > 6) vs.push([(x0 + x1) / 2, y0, y1]);
      else if (w > 12 && h > 8 && w < W * 0.98 && h < H * 0.9) { hs.push([y0, x0, x1], [y1, x0, x1]); vs.push([x0, y0, y1], [x1, y0, y1]); }
    }
    const merge = (l) => { l.sort((a, b) => a[0] - b[0] || a[1] - b[1]); const o = []; for (const s of l) { const m = o.find((q) => Math.abs(q[0] - s[0]) < 2.5 && s[1] <= q[2] + 3 && s[2] >= q[1] - 3); if (m) { m[1] = Math.min(m[1], s[1]); m[2] = Math.max(m[2], s[2]); } else o.push([...s]); } return o; };
    const H1 = merge(merge(hs)), V1 = merge(merge(vs)), used = new Set(), tables = [];
    for (let i = 0; i < V1.length; i++) {
      if (used.has("v" + i)) continue;
      const vset = new Set([i]), hset = new Set(); let grow = true;
      while (grow) { grow = false; H1.forEach((h, k) => { if (!hset.has(k) && [...vset].some((q) => { const v = V1[q]; return v[0] >= h[1] - 3 && v[0] <= h[2] + 3 && h[0] >= v[1] - 3 && h[0] <= v[2] + 3; })) { hset.add(k); grow = true; } }); V1.forEach((v, k) => { if (!vset.has(k) && [...hset].some((q) => { const h = H1[q]; return v[0] >= h[1] - 3 && v[0] <= h[2] + 3 && h[0] >= v[1] - 3 && h[0] <= v[2] + 3; })) { vset.add(k); grow = true; } }); }
      vset.forEach((k) => used.add("v" + k)); if (hset.size < 2 || vset.size < 2) continue;
      const uniq = (a) => a.sort((x, y) => x - y).filter((v, k, r) => !k || v - r[k - 1] > 4);
      const ys = uniq([...hset].map((k) => H1[k][0])), xs = uniq([...vset].map((k) => V1[k][0])); if (ys.length < 2 || xs.length < 2 || (ys.length === 2 && xs.length === 2)) continue;
      const hasH = (y, a, b) => [...hset].some((k) => { const h = H1[k]; return Math.abs(h[0] - y) < 3 && h[1] <= a + 4 && h[2] >= b - 4; }), hasV = (x, a, b) => [...vset].some((k) => { const v = V1[k]; return Math.abs(v[0] - x) < 3 && v[1] <= a + 4 && v[2] >= b - 4; });
      const R = ys.length - 1, C = xs.length - 1, own = Array.from({ length: R }, () => Array(C).fill(null)), cells = [];
      for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) { if (own[r][c]) continue; let c1 = c; while (c1 + 1 < C && !own[r][c1 + 1] && !hasV(xs[c1 + 1], ys[r], ys[r + 1])) c1++; let r1 = r; while (r1 + 1 < R && !hasH(ys[r1 + 1], xs[c], xs[c1 + 1])) r1++; const cell = { r, c, rs: r1 - r + 1, cs: c1 - c + 1, box: [xs[c], ys[r], xs[c1 + 1], ys[r1 + 1]], lines: [] }; for (let a = r; a <= r1; a++) for (let b = c; b <= c1; b++) own[a][b] = cell; cells.push(cell); }
      tables.push({ xs, ys, R, C, cells, box: [xs[0], ys[0], xs[C], ys[R]], ruled: true });
    }
    return tables;
  }

  // tables without rules: several lines in a row that split into aligned columns
  function streamTables(rows) {
    const out = []; let i = 0;
    while (i < rows.length) {
      if (rows[i].segs.length < 2) { i++; continue; }
      let j = i; while (j + 1 < rows.length && rows[j + 1].y - rows[j].y < rows[j].h * 2.6 && (rows[j + 1].segs.length > 1)) j++;
      const grp = rows.slice(i, j + 1), next = j + 1;
      if (grp.length >= 3) {
        const spans = []; for (const r of grp) for (const s of r.segs) spans.push([s.box[0], s.box[2]]); spans.sort((a, b) => a[0] - b[0]); const cols = []; for (const s of spans) { const l = cols[cols.length - 1]; if (l && s[0] < l[1] - 1) l[1] = Math.max(l[1], s[1]); else cols.push([...s]); }
        const n = grp.reduce((a, r) => a + r.segs.length, 0), avgLen = grp.flatMap((r) => r.segs).reduce((a, s) => a + s.text.length, 0) / n;
        const list = grp.every((r) => /^(\d{1,3}[.)]|[a-z][.)]|[•▪◦●○■–\-*➢✓])$/i.test(r.segs[0].text.trim()));
        if (!list && cols.length >= 2 && n >= grp.length * cols.length * 0.55 && !(cols.length === 2 && avgLen > 38)) {
          const xs = [cols[0][0], ...cols.slice(1).map((c, k) => (c[0] + cols[k][1]) / 2), cols[cols.length - 1][1]], ys = [grp[0].segs[0].box[1], ...grp.slice(1).map((r, k) => (Math.min(...r.segs.map((s) => s.box[1])) + Math.max(...grp[k].segs.map((s) => s.box[3]))) / 2), Math.max(...grp[grp.length - 1].segs.map((s) => s.box[3]))];
          const cells = []; grp.forEach((r, ri) => cols.forEach((c, ci) => cells.push({ r: ri, c: ci, rs: 1, cs: 1, box: [xs[ci], ys[ri], xs[ci + 1], ys[ri + 1]], lines: r.segs.filter((s) => s.box[0] < c[1] && s.box[2] > c[0]) })));
          out.push({ xs, ys, R: grp.length, C: cols.length, cells, box: [xs[0], ys[0], xs[xs.length - 1], ys[ys.length - 1]], ruled: false, lines: grp.flatMap((r) => r.segs) });
        }
      }
      i = next;
    }
    return out;
  }

  function images(doc, index) {
    const page = doc.loadPage(index), b = page.getBounds(), out = [];
    page.toStructuredText("preserve-images").walk({ onImageBlock(box, _m, img) {
      const [x0, y0, x1, y1] = [box[0] - b[0], box[1] - b[1], box[2] - b[0], box[3] - b[1]], w = x1 - x0, h = y1 - y0; if (w < 6 || h < 6) return;
      const W = b[2] - b[0], H = b[3] - b[1], X0 = Math.max(0, x0), Y0 = Math.max(0, y0), X1 = Math.min(W, x1), Y1 = Math.min(H, y1); if (X1 - X0 < 6 || Y1 - Y0 < 6) return;
      out.push({ box: [X0, Y0, X1, Y1], w: X1 - X0, h: Y1 - Y0, px: img.getWidth() });
    } });
    // drawn from the page itself, so masks, crops and rotation come out right
    return out.slice(0, 60).map((o) => {
      const s = Math.min(4, Math.max(1.5, o.px / o.w)), k = Math.min(1, Math.sqrt(6e6 / (o.w * o.h * s * s))) * s;
      o.png = () => { const c = [Math.floor((o.box[0] + b[0]) * k), Math.floor((o.box[1] + b[1]) * k), Math.ceil((o.box[2] + b[0]) * k), Math.ceil((o.box[3] + b[1]) * k)]; const pm = new mupdf.Pixmap(ColorSpace.DeviceRGB, c, false); pm.clear(255); const src = (doc._noText ??= {})[index] ??= noText(doc, index); const dev = new mupdf.DrawDevice(Matrix.scale(k, k), pm); src.run(dev, Matrix.identity); dev.close(); const j = pm.asJPEG(88, false).slice(); pm.destroy(); return j; };
      return o;
    });
  }
  // same page with every letter removed: used behind text boxes and for picture crops
  function noText(doc, index) {
    const copy = new mupdf.PDFDocument(); copy.graftPage(-1, doc, index);
    const p = copy.loadPage(0), b = p.getBounds(), a = p.createAnnotation("Redact"); a.setRect([b[0] - 50, b[1] - 50, b[2] + 50, b[3] + 50]);
    p.applyRedactions(false, 0, 0, 0); const q = copy.loadPage(0); q._keep = copy; return q;
  }

  function read(doc, index, { tables: wantTables = true, pics = true } = {}) {
    const page = doc.loadPage(index), b = page.getBounds(), W = b[2] - b[0], H = b[3] - b[1];
    const r = pageLines(doc, index), vectors = [];
    page.toStructuredText("vectors").walk({ onVector(v) { vectors.push([v[0] - b[0], v[1] - b[1], v[2] - b[0], v[3] - b[1]]); } });
    const links = page.getLinks().filter((l) => l.isExternal()).map((l) => { const x = l.getBounds(); return { box: [x[0] - b[0], x[1] - b[1], x[2] - b[0], x[3] - b[1]], uri: l.getURI() }; });
    for (const l of r.lines) if (/[\uE000-\uF8FF]/.test(l.text)) { for (const c of l.chars) if (c.c >= "\uE000" && c.c <= "\uF8FF") { c.c = "\u2022"; c.font = "Arial"; } l.text = l.chars.map((c) => c.c).join(""); }   // symbol-font bullets
    let segs = r.lines.filter((l) => l.chars[0].dir[0] > 0.99);
    const side = r.lines.filter((l) => l.chars[0].dir[0] <= 0.99);
    const inside = (l, t) => { const cx = (l.box[0] + l.box[2]) / 2, cy = (l.box[1] + l.box[3]) / 2; return cx > t[0] - 2 && cx < t[2] + 2 && cy > t[1] - 2 && cy < t[3] + 2; };
    let tabs = wantTables ? lattice(vectors, W, H) : [];
    for (const t of tabs) { for (const l of segs) if (inside(l, t.box)) { const c = t.cells.find((q) => inside(l, q.box)); if (c) { c.lines.push(l); l.taken = true; } } }
    tabs = tabs.filter((t) => { const full = t.cells.filter((c) => c.lines.length).length; const ok = full >= 2; if (!ok) t.cells.forEach((c) => c.lines.forEach((l) => { l.taken = false; })); return ok; });
    segs = segs.filter((l) => !l.taken);
    // rows for ruleless tables
    if (wantTables) {
      const rows = []; for (const l of [...segs].sort((a, q) => a.chars[0].y - q.chars[0].y)) { const m = rows.find((x) => Math.abs(x.y - l.chars[0].y) < 2.5); if (m) { m.segs.push(l); m.segs.sort((a, q) => a.box[0] - q.box[0]); } else rows.push({ y: l.chars[0].y, h: l.box[3] - l.box[1], segs: [l] }); }
      for (const t of streamTables(rows)) { tabs.push(t); t.lines.forEach((l) => { l.taken = true; }); }
      segs = segs.filter((l) => !l.taken);
    }
    // columns: group lines into reading blocks
    const ps = paragraphs(segs, W, links, null, !wantTables);
    const items = [...ps.map((p) => ({ kind: "p", ...p })), ...tabs.map((t) => ({ kind: "t", ...t, cells: t.cells.map((c) => ({ ...c, paras: paragraphs(c.lines.sort((a, q) => a.box[1] - q.box[1] || a.box[0] - q.box[0]), c.box[2] - c.box[0], links, c.box) })) })), ...(pics ? images(doc, index).filter((m) => !(m.w > W * 0.9 && m.h > H * 0.9 && ps.length > 3)).map((m) => ({ kind: "i", ...m })) : [])];
    return { W, H, items: order(items, W), scan: r.scan, side, links };
  }

  function paragraphs(ls, W, links, box, apart) {
    const out = []; if (!ls.length) return out;
    const L = [...ls].sort((a, b) => a.i - b.i);
    let cur = null;
    const linkFor = (c) => { const x = c.x + 1, y = c.y - 2; return links.find((l) => x > l.box[0] && x < l.box[2] && y > l.box[1] && y < l.box[3])?.uri; };
    for (const l of L) {
      const f = l.chars[0], size = med(l.chars.map((c) => c.size)), bold = l.chars.filter((c) => c.c.trim()).every((c) => c.bold || /bold/i.test(c.font)), bullet = /^([•▪◦●○■–\-*➢✓]|\d{1,3}[.)]|[a-z][.)])\s+\S/i.test(l.text);
      const p = cur && cur.lines[cur.lines.length - 1];
      const gap = p ? f.y - p.chars[0].y : 0, same = p && Math.abs(size - cur.size) < 0.8 && bold === cur.bold;
      const joined = p && same && gap > size * 0.6 && gap < size * 1.75 && !bullet && l.box[0] < p.box[2] && l.box[2] > p.box[0] && !(cur.gap && gap > cur.gap * 1.25) && (Math.abs(l.box[0] - cur.x0) < size * 1.6 || Math.abs(l.box[0] - (cur.tx ?? -99)) < 4 || cur.lines.length === 1 || Math.abs((l.box[0] + l.box[2]) / 2 - (p.box[0] + p.box[2]) / 2) < 4)
        && !(p.box[2] < cur.x1 - size * 4 && cur.lines.length > 1) && !(cur.lines.length === 1 && p.box[2] < l.box[2] - size * 6 && Math.abs((l.box[0] + l.box[2]) / 2 - (p.box[0] + p.box[2]) / 2) > 6);
      const sameRow = p && Math.abs(gap) < 2 && l.box[0] >= p.box[2] - 1;
      if (joined) { cur.lines.push(l); cur.gap = gap; cur.x0 = Math.min(cur.x0, l.box[0]); cur.x1 = Math.max(cur.x1, l.box[2]); }
      else if (sameRow && (!apart || /^([•▪◦●○■–\-*➢✓]|\d{1,3}[.)]|[a-z][.)])$/i.test(cur.lines[0].text.trim()))) { cur.lines.push({ ...l, tab: true }); cur.tx ??= l.box[0]; cur.x1 = l.box[2]; }
      else out.push(cur = { lines: [l], size, bold, bullet, x0: l.box[0], x1: l.box[2] });
    }
    for (const p of out) {
      p.box = [p.x0, Math.min(...p.lines.map((l) => l.box[1])), p.x1, Math.max(...p.lines.map((l) => l.box[3]))];
      const chars = []; p.lines.forEach((l, i) => { if (i) { const e = chars[chars.length - 1]; if (l.tab) chars.push({ ...l.chars[0], c: "\t" }); else if (e?.c === "-" && /[a-z]/.test(chars[chars.length - 2]?.c || "") && /[a-z]/.test(l.chars[0].c)) chars.pop(); else if (e && e.c !== " ") chars.push({ ...e, c: " " }); } chars.push(...l.chars.map((c) => ({ ...c, link: links.length ? linkFor(c) : undefined }))); });
      p.chars = chars; p.text = chars.map((c) => c.c).join("");
      p.runs = []; let k = 0; for (let i = 1; i <= chars.length; i++) if (i === chars.length || chars[i].link !== chars[k].link) { p.runs.push(...runsOf(chars.slice(k, i)).map((r) => ({ ...r, link: chars[k].link }))); k = i; }
      const [l0, r0] = box ? [box[0] + 4, box[2] - 4] : [null, null], lf = p.lines.map((l) => l.box[0]), rt = p.lines.map((l) => l.box[2]), sp = (a) => Math.max(...a) - Math.min(...a), mid = p.lines.map((l) => (l.box[0] + l.box[2]) / 2);
      if (p.lines.length > 1) p.align = sp(lf.slice(1)) < 3 && sp(rt.slice(0, -1)) < 3 && p.lines.length > 2 ? "justify" : sp(lf) > 6 && sp(mid) < 4 ? "center" : sp(lf) > 6 && sp(rt) < 3 ? "right" : "left";
      else if (box) p.align = Math.abs(lf[0] - l0 - (r0 - rt[0])) < 4 && lf[0] - l0 > 6 ? "center" : lf[0] - l0 > 8 && r0 - rt[0] < 6 ? "right" : "left";
      else p.align = Math.abs(p.x0 - (W - p.x1)) < 8 && p.x0 > W * 0.2 ? "center" : p.x0 > W * 0.55 && W - p.x1 < W * 0.14 ? "right" : "left";
    }
    return out;
  }

  // reading order: top to bottom, but finish a column before moving to the next
  function order(items, W) {
    const res = []; let rest = [...items].sort((a, b) => a.box[1] - b.box[1] || a.box[0] - b.box[0]);
    const wide = (i) => i.box[2] - i.box[0] > W * 0.55;
    while (rest.length) {
      let k = 0; while (k < rest.length && !wide(rest[k])) k++;
      const band = rest.slice(0, k);
      if (band.length > 3) {
        const l = band.filter((i) => i.box[2] < W * 0.54), r = band.filter((i) => i.box[0] > W * 0.46);
        if (l.length + r.length === band.length && l.length > 1 && r.length > 1) { l.forEach((i) => { i.col = 0; }); r.forEach((i) => { i.col = 1; }); res.push(...l, ...r); } else res.push(...band);
      } else res.push(...band);
      if (k < rest.length) res.push(rest[k]); rest = rest.slice(k + 1);
    }
    return res;
  }
  // turns a sideways page upright (the page belongs to a working copy)
  function upright(doc, index) {
    const dirs = pageLines(doc, index).lines.map((l) => [l.text.length, l.chars[0].dir]), tally = [0, 0, 0, 0];
    for (const [n, d] of dirs) tally[d[0] > 0.9 ? 0 : d[1] > 0.9 ? 1 : d[0] < -0.9 ? 2 : d[1] < -0.9 ? 3 : 0] += n;
    const k = tally.indexOf(Math.max(...tally)); if (!k || !tally[k]) return;
    const pg = doc.loadPage(index).getObject(), r = pg.getInheritable("Rotate"); pg.put("Rotate", ((r && r.isNumber() ? r.asNumber() : 0) + [0, 270, 180, 90][k] + 360) % 360);
  }
  return { read, noText, med, upright };
}
