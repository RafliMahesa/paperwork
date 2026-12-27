// Turns an HTML file into simple blocks for the PDF maker. Nothing in the file runs, and nothing is fetched.
const BLOCK = /^(ADDRESS|ARTICLE|ASIDE|BLOCKQUOTE|BODY|CENTER|DD|DETAILS|DIV|DL|DT|FIELDSET|FIGCAPTION|FIGURE|FOOTER|FORM|H[1-6]|HEADER|HR|LI|MAIN|NAV|OL|P|PRE|SECTION|SUMMARY|TABLE|UL|CAPTION)$/;
const SKIP = /^(SCRIPT|STYLE|TEMPLATE|NOSCRIPT|HEAD|IFRAME|OBJECT|EMBED|SVG|CANVAS|VIDEO|AUDIO|SELECT|BUTTON|LINK|META|TITLE|INPUT|TEXTAREA)$/i;

export function htmlBlocks(src, toHex) {
  const doc = new DOMParser().parseFromString(src, "text/html"), out = [], lost = { pictures: 0 };
  // rules from <style>, applied with the parser's own matching
  const css = new Map(), rank = new Map();
  for (const st of doc.querySelectorAll("style")) for (const m of st.textContent.replace(/\/\*[\s\S]*?\*\//g, "").replace(/@media[^{]*print[^{]*\{/g, "{").matchAll(/([^{}@]+)\{([^{}]*)\}/g)) {
    for (const sel of m[1].split(",")) { let els; try { els = doc.querySelectorAll(sel.trim()); } catch { continue; } const w = (sel.match(/#/g) || []).length * 100 + (sel.match(/[.[:]/g) || []).length * 10 + 1; for (const e of els) for (const d of m[2].split(";")) { const k = d.indexOf(":"); if (k < 0) continue; const p = d.slice(0, k).trim().toLowerCase(), v = d.slice(k + 1).replace(/!important/i, "").trim(), o = css.get(e) || {}, r = rank.get(e) || {}; if ((r[p] || 0) <= w) { o[p] = v; r[p] = w; } css.set(e, o); rank.set(e, r); } }
  }
  const style = (e) => { const o = { ...(css.get(e) || {}) }; for (const d of (e.getAttribute("style") || "").split(";")) { const k = d.indexOf(":"); if (k > 0) o[d.slice(0, k).trim().toLowerCase()] = d.slice(k + 1).trim(); } return o; };
  const px = (v, em = 11) => { const m = String(v || "").match(/^([\d.]+)(px|pt|em|rem|%)?$/); return m ? +m[1] * ({ px: 0.75, pt: 1, em, rem: 11, "%": em / 100 }[m[2]] || 0.75) : null; };

  function inherit(e, c) {
    const s = style(e), t = e.tagName, n = { ...c };
    if (/^(B|STRONG|TH)$/.test(t) || /^(bold|bolder|[6-9]00)$/.test(s["font-weight"] || "")) n.bold = true; else if (/^(normal|[1-5]00)$/.test(s["font-weight"] || "")) n.bold = false;
    if (/^(I|EM|CITE|VAR)$/.test(t) || /italic|oblique/.test(s["font-style"] || "")) n.italic = true;
    if (/^(U|INS)$/.test(t) || /underline/.test(s["text-decoration"] || s["text-decoration-line"] || "")) n.underline = true;
    if (/^(S|DEL|STRIKE)$/.test(t) || /line-through/.test(s["text-decoration"] || "")) n.strike = true;
    if (/^(CODE|KBD|SAMP|TT)$/.test(t) || /mono|courier|consol/i.test(s["font-family"] || "")) n.font = "mono"; else if (/georgia|times|\bserif/i.test((s["font-family"] || "").replace(/sans-serif/gi, ""))) n.font = "serif";
    const col = s.color || (t === "FONT" && e.getAttribute("color")); if (col) { const x = toHex(col); if (x && x !== "#ffffff") n.color = x; }
    const z = px(s["font-size"], c.size || 11); if (z) n.size = Math.max(5, Math.min(72, z));
    if (t === "SMALL" || t === "SUP" || t === "SUB") n.size = (c.size || 11) * 0.82;
    if (t === "A" && /^(https?|mailto):/i.test(e.getAttribute("href") || "")) { n.link = e.getAttribute("href"); n.underline = true; if (!col) n.color = "#1f4fff"; }
    const al = s["text-align"] || e.getAttribute("align"); if (/^(center|right|justify|left)$/.test(al || "")) n.align = al; if (t === "CENTER") n.align = "center";
    return n;
  }
  const hidden = (e) => { const s = style(e); return s.display === "none" || s.visibility === "hidden" || e.hidden; };
  const runOf = (text, c) => { const r = { text }; for (const k of ["bold", "italic", "underline", "strike", "font", "color", "size", "link"]) if (c[k] !== undefined) r[k] = c[k]; return r; };

  function walk(e, c, ctx) {
    let cur = null;
    const flush = () => { if (!cur) return; while (cur.runs.length && !cur.runs.at(-1).br && !cur.runs.at(-1).image && !cur.runs.at(-1).text.trim()) cur.runs.pop(); if (cur.runs.length) { const l = cur.runs.at(-1); if (l.text) l.text = l.text.replace(/\s+$/, ""); ctx.out.push({ type: ctx.type || "p", level: ctx.level, mark: ctx.mark, align: c.align, runs: cur.runs }); if (ctx.type === "li") { ctx.type = "p"; ctx.left = 18 + (ctx.level || 0) * 18; } else if (ctx.left) ctx.out.at(-1).left = ctx.left; } cur = null; };
    const text = (t, k) => { t = t.replace(/[ \t\r\n\f]+/g, " "); cur ??= { runs: [] }; const l = cur.runs.at(-1); if (!l || l.br || / $/.test(l.text || "")) t = t.replace(/^ /, ""); if (t) cur.runs.push(runOf(t, k)); };
    const kids = (node, k) => {
      for (const n of node.childNodes) {
        if (n.nodeType === 3) { text(n.nodeValue, k); continue; }
        if (n.nodeType !== 1 || SKIP.test(n.tagName) || hidden(n)) continue;
        const t = n.tagName;
        if (t === "BR") { cur ??= { runs: [] }; cur.runs.push({ br: "line" }); continue; }
        if (t === "IMG") { const m = (n.getAttribute("src") || "").match(/^data:image\/(png|jpe?g);base64,(.+)$/is); if (!m) { lost.pictures++; continue; } flush(); try { const b = atob(m[2].replace(/\s/g, "")), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); ctx.out.push({ type: "img", key: "img" + ctx.out.length + "_" + out.length, bytes: u, w: px(n.getAttribute("width")) || px(style(n).width) || undefined, align: k.align }); } catch { lost.pictures++; } continue; }
        const inline = !BLOCK.test(t) && !/^(TR|TD|TH|TBODY|THEAD|TFOOT)$/.test(t) && !/block|flex|grid/.test(style(n).display || "");
        if (inline) { kids(n, inherit(n, k)); continue; }
        flush(); block(n, inherit(n, k));
      }
    };
    kids(e, c); flush();
    function block(n, k) {
      const t = n.tagName;
      if (t === "HR") return void ctx.out.push({ type: "hr" });
      if (t === "PRE") return void ctx.out.push({ type: "pre", runs: [{ text: n.textContent.replace(/^\n|\n\s*$/g, "") }] });
      if (t === "TABLE") return table(n, k);
      if (/^H[1-6]$/.test(t)) return walk(n, { ...k, size: undefined }, { out: ctx.out, type: t.toLowerCase() });
      if (t === "BLOCKQUOTE") return walk(n, k, { out: ctx.out, type: "quote" });
      if (t === "UL" || t === "OL") { let i = +(n.getAttribute("start") || 1); for (const li of n.children) if (li.tagName === "LI" && !hidden(li)) walk(li, inherit(li, k), { out: ctx.out, type: "li", level: (ctx.li ?? -1) + 1, li: (ctx.li ?? -1) + 1, mark: t === "OL" ? `${i++}.` : null }); return; }
      walk(n, k, { out: ctx.out, li: ctx.li, left: ctx.left, type: ctx.type === "quote" ? "quote" : undefined });
    }
    function table(n, k) {
      const rows = []; for (const tr of n.querySelectorAll("tr")) { if (tr.closest("table") !== n) continue; const r = []; for (const td of tr.children) if (/^T[DH]$/.test(td.tagName)) { const o = [], q = inherit(td, inherit(tr, k)); walk(td, q, { out: o }); const runs = o.flatMap((b, i) => [...(i ? [{ br: "line" }] : []), ...(b.runs || [])]); r.push({ runs, head: td.tagName === "TH", span: Math.max(1, +(td.getAttribute("colspan") || 1)), align: q.align }); } if (r.length) rows.push(r); }
      const cap = n.querySelector("caption"); if (cap && cap.closest("table") === n) walk(cap, { ...k, bold: true }, { out: ctx.out });
      // a one-cell table is only layout
      if (rows.length && rows.every((r) => r.length === 1)) { for (const td of n.querySelectorAll("td,th")) if (td.closest("table") === n) walk(td, inherit(td, k), { out: ctx.out }); } else if (rows.length) ctx.out.push({ type: "table", rows });
    }
  }
  if (doc.body) walk(doc.body, inherit(doc.body, {}), { out });
  return { blocks: out, title: doc.title.trim(), lost: lost.pictures };
}
