// A small page-layout engine: paragraphs, lists, tables, images -> positioned drawing ops.
// Used for Word, HTML, Markdown and for text boxes on slides. Units are points, y goes down.
//
// para  = { type:"p", runs, align, before, after, line, left, right, first, marker, tabs, shade, keep, breakBefore, rule }
// run   = { text, font, size, bold, italic, underline, strike, color, bg, link, rise, image:{key,w,h}, br:"line"|"page", tab, field }
// table = { type:"t", cols, rows:[{ min, header, cells:[{ span, vspan, blocks, shade, borders, valign, pad }] }], left, align }
export function makeLayout(measure) {
  // measure(text, fontKey) -> width at size 1
  const keyOf = (r) => `${r.font || "sans"}-${r.bold ? "b" : ""}${r.italic ? "i" : ""}${!r.bold && !r.italic ? "r" : ""}`;
  const DESC = 0.22, ASC = 0.93;

  // split runs into unbreakable pieces
  function pieces(runs) {
    const out = [];
    for (const r of runs) {
      if (r.image) { out.push({ r, w: r.image.w, h: r.image.h, img: true }); continue; }
      if (r.br) { out.push({ r, br: r.br }); continue; }
      if (r.tab) { out.push({ r, tab: true, w: 0, h: r.size }); continue; }
      const key = keyOf(r), size = r.size * (r.rise ? 0.65 : 1);
      const text = r.caps ? r.text.toUpperCase() : r.text;
      for (const t of text.match(/[\u2e80-\u9fff\uac00-\ud7af\uff00-\uffef]|[ \u00a0]*[^\s\u00a0\u2e80-\u9fff\uac00-\ud7af\uff00-\uffef-]*-?|\s+/g) || []) {
        if (!t) continue;
        const m = t.match(/^(\s*)([\s\S]*)$/), sp = m[1].replace(/[\n\r\t]/g, " ");
        if (sp) out.push({ r, key, size, text: sp, w: measure(sp, key) * size, space: true });
        if (m[2]) out.push({ r, key, size, text: m[2], w: measure(m[2], key) * size });
      }
    }
    return out;
  }

  // break into lines; returns [{ items:[{...piece, x}], w, asc, desc, pageBreak }]
  function lines(p, width) {
    const ps = pieces(p.runs), out = [];
    const left = p.left || 0, right = p.right || 0;
    let first = p.first || 0;
    if (p.marker?.text && p.marker.x === undefined) {   // text starts at the hanging indent, or after a wide number
      const end = first + measure(p.marker.text, keyOf(p.marker)) * p.marker.size + 3;
      first = end <= 0 ? 0 : first < 0 ? end : Math.ceil(end / 9) * 9;
    }
    let cur = [], x = 0, firstLine = true, ext = 0;
    const avail = () => Math.max(20, ext, width - left - right - (firstLine ? first : 0));
    const flush = (end, pageBreak) => {
      while (cur.length && cur[cur.length - 1].space) { const s = cur.pop(); x -= s.w; }
      let asc = 0, desc = 0;
      const base = p.size || 11;
      for (const q of cur) { if (q.img) asc = Math.max(asc, q.h); else if (q.size) { const s = q.r.size; asc = Math.max(asc, s * ASC); desc = Math.max(desc, s * DESC); } }
      if (!cur.length || (!asc && !desc)) { asc = Math.max(asc, base * ASC); desc = base * DESC; }
      out.push({ items: cur, w: x, asc, desc, last: end, pageBreak, off: left + (firstLine ? first : 0), avail: avail() });
      cur = []; x = 0; firstLine = false; ext = 0;
    };
    const tabTo = () => {
      const at = left + (firstLine ? first : 0) + x, stops = p.tabs || [];
      const t = stops.find((s) => s.pos > at + 0.5);
      if (t) return { x: t.pos - left - (firstLine ? first : 0), align: t.align };
      const d = p.defTab || 36; let n = (Math.floor((at + 0.5) / d) + 1) * d;
      if (first < 0 && firstLine && at < left) n = Math.min(n, left);
      return { x: n - left - (firstLine ? first : 0), align: "left" };
    };
    for (let i = 0; i < ps.length; i++) {
      const q = ps[i];
      if (q.br) { flush(true, q.br === "page"); continue; }
      if (q.tab) {
        const t = tabTo();
        if (t.align !== "left") {     // right / center / decimal: look ahead at the text up to the next tab
          let w = 0; for (let k = i + 1; k < ps.length && !ps[k].tab && !ps[k].br; k++) w += ps[k].w;
          if (t.align === "right") ext = Math.max(ext, t.x + 0.5);
          t.x = Math.max(x, t.x - (t.align === "center" ? w / 2 : w));
        }
        cur.push({ ...q, x, w: t.x - x }); x = Math.max(x, t.x); continue;
      }
      if (q.img && q.w > avail()) { q.h *= avail() / q.w; q.w = avail(); }
      if (x + q.w > avail() + 0.05 && cur.length && !q.space) {
        // keep glued pieces (no space between) together when possible
        let k = cur.length; while (k > 0 && !cur[k - 1].space && !cur[k - 1].img && !cur[k - 1].tab && !/-$/.test(cur[k - 1].text || "") && !/[\u2e80-\u9fff\uac00-\ud7af\uff00-\uffef]/.test(q.text + cur[k - 1].text)) k--;
        const carry = k > 0 ? cur.splice(k) : [];
        x -= carry.reduce((a, c) => a + c.w, 0);
        flush(false);
        for (const c of carry) { cur.push({ ...c, x }); x += c.w; }
      }
      if (q.space && !cur.length && !firstLine) continue;
      if (q.w > avail() && q.text && q.text.length > 1) {      // very long word: cut it
        let s = "";
        for (const ch of q.text) {
          const w = measure(s + ch, q.key) * q.size;
          if (x + w > avail() && s) { cur.push({ ...q, text: s, w: measure(s, q.key) * q.size, x }); x += measure(s, q.key) * q.size; flush(false); s = ""; }
          s += ch;
        }
        const w = measure(s, q.key) * q.size; cur.push({ ...q, text: s, w, x }); x += w; continue;
      }
      cur.push({ ...q, x }); x += q.w;
    }
    flush(true);
    if (out.length > 1 && !out[out.length - 1].items.length && out[out.length - 2].pageBreak) out[out.length - 1].ghost = true;
    return out;
  }

  const lineHeight = (p, l) => {
    const natural = l.asc + l.desc, img = l.items.some((i) => i.img);
    if (p.line?.exact && !img) return p.line.exact;
    if (p.line?.min) return Math.max(p.line.min, natural);
    return natural * (img && l.items.length === 1 ? 1 : (p.line?.mult ?? 1.05));
  };

  // draw one line at x,y ; returns ops
  function drawLine(p, l, x, y, h, width) {
    const ops = [], slack = l.avail - l.w;
    const spaces = l.items.filter((i) => i.space).length, tabbed = l.items.some((i) => i.tab);
    const just = p.align === "justify" && !l.last && spaces && slack > 0 && !tabbed ? slack / spaces : 0;
    const shift = tabbed ? 0 : p.align === "center" ? slack / 2 : p.align === "right" ? slack : 0;
    const natural = l.asc + l.desc, baseY = y + (h - natural) * (p.line?.exact ? 0.8 : 1) + l.asc;
    let add = 0, prev = null;
    for (const q of l.items) {
      const qx = x + l.off + shift + q.x + add;
      if (q.space) add += just;
      if (q.img) { ops.push({ k: "img", key: q.r.image.key, x: qx, y: baseY - q.h, w: q.w, h: q.h, link: q.r.link }); prev = null; continue; }
      if (q.tab) { if (q.r.leader && q.w > 6) ops.push({ k: "t", x: qx + 2, y: baseY, text: ".".repeat(Math.floor((q.w - 4) / (measure(".", keyOf(q.r)) * q.r.size))), key: keyOf(q.r), size: q.r.size, color: q.r.color || "#000000" }); prev = null; continue; }
      const w = q.w + (q.space ? just : 0), by = baseY - (q.r.rise || 0) * q.r.size * 0.35;
      if (q.r.bg) ops.push({ k: "rect", x: qx, y: baseY - q.r.size * 0.9, w, h: q.r.size * 1.15, fill: q.r.bg });
      const style = q.key + q.size + (q.r.color || "") + by;
      if (prev && prev.style === style && !just) prev.op.text += q.text;
      else if (!q.space || q.r.underline || q.r.strike) { const op = { k: "t", x: qx, y: by, text: q.text, key: q.key, size: q.size, color: q.r.color || "#000000" }; ops.push(op); prev = { style, op }; }
      else prev = null;
      if (just && q.space) prev = null;
      if (q.r.underline) ops.push({ k: "rect", x: qx, y: baseY + q.size * 0.1, w, h: Math.max(0.4, q.size * 0.055), fill: q.r.color || "#000000" });
      if (q.r.strike) ops.push({ k: "rect", x: qx, y: baseY - q.size * 0.28, w, h: Math.max(0.4, q.size * 0.055), fill: q.r.color || "#000000" });
      if (q.r.link) ops.push({ k: "link", x: qx, y: baseY - q.size, w, h: q.size * 1.25, uri: q.r.link });
    }
    return ops;
  }

  function marker(p, l, x, y, h) {
    const m = p.marker; if (!m || !m.text) return [];
    const w = measure(m.text, keyOf(m)) * m.size, base = y + (h - l.asc - l.desc) + l.asc;
    const mx = x + (m.x ?? (p.left || 0) + (p.first || 0));
    return [{ k: "t", x: mx - (m.align === "right" ? w : 0), y: base, text: m.text, key: keyOf(m), size: m.size, color: m.color || "#000000" }];
  }

  // lay blocks in a box of given width without page breaks (cells, headers, slides)
  function flow(blocks, width) {
    const ops = []; let y = 0, prevAfter = 0;
    blocks.forEach((b, i) => {
      if (b.type === "t") { const t = table(b, width); for (const r of t.rows) { ops.push(...shift(r.ops, 0, y)); y += r.h; } prevAfter = 0; return; }
      if (b.type !== "p") return;
      const gap = i ? Math.max(b.before || 0, prevAfter) : b.before || 0; y += gap;
      const ls = lines(b, width), y0 = y;
      const body = [];
      ls.forEach((l, k) => { if (l.ghost) return; const h = lineHeight(b, l); if (!k) body.push(...marker(b, l, 0, y, h)); body.push(...drawLine(b, l, 0, y, h, width)); y += h; });
      if (b.shade) ops.push({ k: "rect", x: b.left || 0, y: y0, w: width - (b.left || 0) - (b.right || 0), h: y - y0, fill: b.shade });
      ops.push(...body);
      if (b.rule) ops.push({ k: "rect", x: b.left || 0, y: y + 1, w: width - (b.left || 0) - (b.right || 0), h: b.rule.w, fill: b.rule.c });
      prevAfter = b.after || 0;
    });
    return { ops, h: y + prevAfter * 0 };
  }
  const shift = (ops, dx, dy) => ops.map((o) => ({ ...o, x: o.x + dx, y: o.y + dy }));

  // table -> rows with height and ops; vertical merges span rows
  function table(t, width) {
    const total = t.cols.reduce((a, b) => a + b, 0) || 1, room = width - (t.left || 0);
    const k = total > room ? room / total : 1, cols = t.cols.map((c) => c * k);
    const x0 = (t.left || 0) + (t.align === "center" ? (room - total * k) / 2 : t.align === "right" ? room - total * k : 0);
    const xs = [0]; for (const c of cols) xs.push(xs[xs.length - 1] + c);
    const rows = t.rows.map((r) => {
      let c = 0; const cells = [];
      for (const cell of r.cells) {
        const span = Math.min(cell.span || 1, cols.length - c) || 1, x = xs[c] ?? 0, w = (xs[c + span] ?? xs[xs.length - 1]) - x, pad = cell.pad || [0, 5.4, 0, 5.4];
        const f = cell.merged ? { ops: [], h: 0 } : flow(cell.blocks, Math.max(8, w - pad[1] - pad[3]));
        cells.push({ cell, x, w, pad, f, need: f.h + pad[0] + pad[2], col: c, span }); c += span;
      }
      return { cells, h: Math.max(r.min || 0, ...cells.filter((c) => (c.cell.vspan || 1) === 1 && !c.cell.merged).map((c) => c.need), 0), exact: r.exact, header: r.header, vspan: Math.max(1, ...cells.map((c) => c.cell.vspan || 1)) };
    });
    rows.forEach((r, i) => { if (r.exact) r.h = r.exact; for (const c of r.cells) { const v = c.cell.vspan || 1; if (v > 1) { const have = rows.slice(i, i + v).reduce((a, q) => a + q.h, 0); if (c.need > have) rows[Math.min(rows.length, i + v) - 1].h += c.need - have; } } });
    rows.forEach((r, i) => {
      r.ops = [];
      for (const c of r.cells) {
        const v = c.cell.vspan || 1, h = rows.slice(i, i + v).reduce((a, q) => a + q.h, 0), x = x0 + c.x;
        if (c.cell.merged) continue;
        if (c.cell.shade) r.ops.push({ k: "rect", x, y: 0, w: c.w, h, fill: c.cell.shade });
        const dy = c.cell.valign === "center" ? (h - c.need) / 2 : c.cell.valign === "bottom" ? h - c.need : 0;
        r.ops.push(...shift(c.f.ops, x + c.pad[3], c.pad[0] + Math.max(0, dy)));
        c.edge = { x, h };
      }
      for (const c of r.cells) if (c.edge) {
        const b = c.cell.borders || {}, { x, h } = c.edge, L = (o, q) => o && o.w > 0 && r.ops.push({ k: "rect", ...q, fill: o.c });
        L(b.t, { x: x - (b.t?.w || 0) / 2, y: -(b.t?.w || 0) / 2, w: c.w + (b.t?.w || 0), h: b.t?.w });
        L(b.b, { x: x - (b.b?.w || 0) / 2, y: h - (b.b?.w || 0) / 2, w: c.w + (b.b?.w || 0), h: b.b?.w });
        L(b.l, { x: x - (b.l?.w || 0) / 2, y: 0, w: b.l?.w, h }); L(b.r, { x: x + c.w - (b.r?.w || 0) / 2, y: 0, w: b.r?.w, h });
      }
    });
    return { rows };
  }

  // whole document -> pages
  function pages(doc) {
    const out = []; let pg = doc.page, page, y, prevAfter = 0, top;
    const bottom = () => pg.h - page.foot;
    const fieldRuns = (blocks, n) => blocks.map((b) => b.type === "p" ? { ...b, runs: b.runs.map((r) => r.field ? { ...r, text: r.field === "PAGE" ? String(n) : "\u0001TOTAL" } : r) } : b.type === "t" ? { ...b, rows: b.rows.map((r) => ({ ...r, cells: r.cells.map((c) => ({ ...c, blocks: fieldRuns(c.blocks || [], n) })) })) } : b);
    const start = () => {
      page = { w: pg.w, h: pg.h, ops: [], pg, foot: pg.mb }; out.push(page); prevAfter = 0;
      const n = out.length + ((doc.firstNumber || 1) - 1), firstP = page.pg.titlePg && page.pg._n === undefined;
      pg._n = (pg._n || 0) + 1;
      const head = firstP ? pg.firstHeader : pg.header, foot = firstP ? pg.firstFooter : pg.footer, W = pg.w - pg.ml - pg.mr;
      page.n = n; top = pg.mt;
      if (head?.length) { const f = flow(fieldRuns(head, n), W); page.ops.push(...shift(f.ops, pg.ml, pg.hd ?? 36)); top = Math.max(top, (pg.hd ?? 36) + f.h + 4); }
      if (foot?.length) { const f = flow(fieldRuns(foot, n), W); page.foot = Math.max(pg.mb, (pg.fd ?? 36) + f.h + 4); page.ops.push(...shift(f.ops, pg.ml, pg.h - (pg.fd ?? 36) - f.h)); }
      y = top;
    };
    start();
    const W = () => pg.w - pg.ml - pg.mr, put = (ops) => page.ops.push(...ops);
    const bl = doc.blocks;
    for (let i = 0; i < bl.length; i++) {
      const b = bl[i];
      if (b.type === "section") { pg = b.page; if (b.continuous) { page.pg = pg; continue; } if (y > top + 0.5 || out.length > 1 || i) start(); else { out.pop(); start(); } continue; }
      if (b.type === "t") {
        const t = table(b, W()), heads = []; for (const r of t.rows) { if (!r.header) break; heads.push(r); }
        y += prevAfter; prevAfter = 0;
        for (let k = 0; k < t.rows.length; k++) {
          const group = t.rows.slice(k, k + t.rows[k].vspan), need = Math.min(group.reduce((a, r) => a + r.h, 0), bottom() - top);
          if (y + need > bottom() + 0.5 && y > top + 0.5) { start(); if (k >= heads.length) for (const h of heads) { put(shift(h.ops, pg.ml, y)); y += h.h; } }
          put(shift(t.rows[k].ops, pg.ml, y)); y += t.rows[k].h;
        }
        continue;
      }
      if (b.breakBefore && y > top + 0.5) start();
      const ls = lines(b, W()), hs = ls.map((l) => lineHeight(b, l));
      const total = hs.reduce((a, c) => a + c, 0);
      if (y > top + 0.5) y += Math.max(prevAfter, b.before || 0);
      // headings stay with the next paragraph
      if (b.keep && bl[i + 1]) { const nx = bl[i + 1], nh = nx.type === "p" ? lineHeight(nx, lines(nx, W())[0]) * 2 : 30; if (y + total + nh > bottom() && y > top + 0.5) start(); }
      let y0 = y, body = [];
      const close = () => { if (b.shade && y > y0) put([{ k: "rect", x: pg.ml + (b.left || 0) - 2, y: y0, w: W() - (b.left || 0) - (b.right || 0) + 4, h: y - y0, fill: b.shade }]); put(body); body = []; y0 = y; };
      ls.forEach((l, k) => {
        if (l.ghost) return;
        const widow = ls.length > 2 && (k === 0 || k === ls.length - 2) ? hs[k + 1] : 0;
        if (y + hs[k] + widow > bottom() + 0.5 && y > top + 0.5 && hs[k] < bottom() - top) { close(); start(); y0 = y; }
        if (!k) body.push(...marker(b, l, pg.ml, y, hs[k]));
        body.push(...drawLine(b, l, pg.ml, y, hs[k], W())); y += hs[k];
        if (l.pageBreak) { close(); start(); y0 = y; }
      });
      close();
      if (b.rule) { put([{ k: "rect", x: pg.ml + (b.left || 0), y: y + 1, w: W() - (b.left || 0) - (b.right || 0), h: b.rule.w, fill: b.rule.c }]); y += b.rule.w + 1; }
      prevAfter = b.after || 0;
    }
    for (const p of out) for (const o of p.ops) if (o.k === "t" && o.text.includes("\u0001TOTAL")) o.text = o.text.replaceAll("\u0001TOTAL", String(out.length));
    return out;
  }
  return { pages, flow, shift, table };
}
