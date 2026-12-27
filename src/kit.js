// Shared pieces: elements, engines, dialogs, opening and saving files.
export const $ = (s, r = document) => r.querySelector(s);

// h("div.class", {onclick, ...}, ...children). Text always goes in as text, never as HTML.
export function h(tag, props, ...kids) {
  const [t, ...cls] = tag.split("."), e = document.createElement(t || "div");
  if (cls.length) e.className = cls.join(" ");
  for (const [k, v] of Object.entries(props || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else if (k === "style" && typeof v === "object") for (const p in v) e.style.setProperty(p, v[p]);
    else if (k in e && k !== "list" && k !== "form" && typeof v !== "string") e[k] = v;
    else e.setAttribute(k, v === true ? "" : v);
  }
  e.append(...kids.flat(9).filter((k) => k !== null && k !== undefined && k !== false));
  return e;
}

const IC = {
  back: "M15 4 7 12l8 8", next: "M9 4l8 8-8 8", up: "M4 15l8-8 8 8", down: "M4 9l8 8 8-8", plus: "M12 4v16M4 12h16", minus: "M4 12h16", close: "M5 5l14 14M19 5 5 19", trash: "M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13", undo: "M8 4 3 9l5 5M3 9h11a6 6 0 0 1 0 12h-3", redo: "M16 4l5 5-5 5M21 9H10a6 6 0 0 0 0 12h3",
  turn: "M20 4v6h-6M20 10a8.500 8.500 0 1 0 .5 5", turnl: "M4 4v6h6M4 10a8.500 8.500 0 1 1-.5 5", save: "M12 3v12M6 10l6 6 6-6M4 21h16", copy: "M8 8h12v12H8zM4 16V4h12", search: "M10.500 4a6.500 6.500 0 1 0 0 13 6.500 6.500 0 0 0 0-13zM15.500 15.500 21 21", check: "M4 12.500l5.500 5.500L20 6.500", sort: "M7 4v16M3 16l4 4 4-4M13 6h8M13 12h6M13 18h4",
  pick: "M5 3l14 8-6 2-3 7z", retype: "M4 7V4h12v3M10 4v13M7 17h6M17 11v10M15 11h4M15 21h4", text: "M5 7V4h14v3M12 4v16M9 20h6", marker: "M4 21h16M8 16 15 4l5 3-7 12H8z", pen: "M3 17c3-10 6-10 6-3s4 5 5 0 3-5 6-3", sign: "M3 21h18M4 15c3-11 7-13 7-7s-5 9-3 9 4-5 5-5 0 3 2 3 3-1 5-2", shape: "M4 4h10v10H4zM16 10a5.500 5.500 0 1 1-6 6", erase: "M9 21h11M4 15 14 4l7 7-9 9H9z", image: "M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4",
  open: "M3 6h6l2 3h10v10H3z",
  crop: "M7 2v15h15M2 7h15v15", sliders: "M4 7h9M19 7h1M4 17h1M11 17h9M16 4v6M8 14v6", filter: "M9 4a6 6 0 1 0 0 12 6 6 0 0 0 0-12zM15 8a6 6 0 1 1 0 12 6 6 0 0 1 0-12z", sticker: "M4 4h16v10l-6 6H4zM14 20v-6h6M8 9h1M14 9h1", frame: "M3 3h18v18H3zM7.500 7.500h9v9h-9z", front: "M4 4h11v11H4zM9 20h11V9",
  rect: "M4 6h16v12H4z", ellipse: "M12 5c5 0 9 3 9 7s-4 7-9 7-9-3-9-7 4-7 9-7z", line: "M4 20 20 4", arrow: "M4 20 20 4M10 4h10v10", field: "M3 7h18v10H3zM7 10v4", tick: "M4 4h16v16H4zM8 12l3 3 5-6", drop: "M3 7h18v10H3zM14 11l2 2 2-2", date: "M4 6h16v14H4zM4 10h16M8 3v5M16 3v5", initials: "M4 19V5M4 12h7M11 5v14M16 5v14M14 5h5M14 19h5",
};
export function icon(name) {
  const s = document.createElementNS("http://www.w3.org/2000/svg", "svg"), p = document.createElementNS(s.namespaceURI, "path");
  s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("class", "ic"); s.setAttribute("aria-hidden", "true");
  p.setAttribute("d", IC[name] || ""); s.append(p);
  return s;
}
export const btn = (label, ico, onclick, cls = "") => h("button" + cls, { type: "button", onclick }, ico && icon(ico), h("span", null, label));
export const ibtn = (label, ico, onclick, cls = "") => h("button.ib" + cls, { type: "button", onclick, "aria-label": label, title: label }, icon(ico));

let sayT;
export function say(text, ms = 4500) {
  const el = $("#say");
  el.textContent = text; el.className = "on";
  clearTimeout(sayT); sayT = setTimeout(() => { el.className = ""; }, Math.max(ms, text.length * 65));
}
// A problem stays on screen next to the button that caused it. Where there's no such place, it falls back to the toast.
export function oops(text, { act, at } = {}) {
  const el = $(".oops", [...document.querySelectorAll("[data-oops]")].find((e) => e.getClientRects().length) || h("i"));
  if (at) { at.focus(); at.setAttribute("aria-invalid", "true"); at.addEventListener("input", () => at.removeAttribute("aria-invalid"), { once: true }); }
  if (!el || $(".veil")) return say(text, 7000);
  el.replaceChildren(h("span", null, text), act || ""); el.hidden = false;
}
export const oopsBox = () => h("div.oops", { role: "alert", hidden: true });
export const calm = (r) => { for (const e of r.querySelectorAll(".oops")) e.hidden = true; };

export const sizeOf = (b) => b > 1048576 ? (b / 1048576).toFixed(1) + " MB" : b >= 1024 ? Math.round(b / 1024) + " KB" : count(b, "byte");
export const stem = (n) => n.replace(/\.[a-z0-9]{2,5}$/i, "");
export const count = (n, one, many = one + "s") => `${n} ${n === 1 ? one : many}`;
export const PDF = "application/pdf,.pdf";

/* ---------- loading our own files ---------- */

const b64 = async (s) => {
  try { return new Uint8Array(await (await fetch("data:application/octet-stream;base64," + s)).arrayBuffer()); }
  catch { const t = atob(s), u = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) u[i] = t.charCodeAt(i); return u; }
};
async function gunzip(u8) {
  if (typeof DecompressionStream === "undefined") throw new Error("browser too old");
  return new Uint8Array(await new Response(new Blob([u8]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer());
}
export async function own(name, seen = () => {}) {
  const el = document.querySelector(`script[data-file="${name}"]`);
  if (el) { const u = await gunzip(await b64(el.textContent.trim())); el.remove(); seen(u.length); return u; }
  const res = await fetch(name);
  if (!res.ok) throw new Error(name + ": " + res.status);
  const rd = res.body?.getReader?.();
  if (!rd) return new Uint8Array(await res.arrayBuffer());
  const parts = []; let n = 0;
  for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); n += value.length; seen(n); }
  const out = new Uint8Array(n); let p = 0;
  for (const c of parts) { out.set(c, p); p += c.length; }
  return out;
}
export const art = (name) => window.ART?.[name] || `art/${name}.webp`;

/* ---------- engines ---------- */

export class Fault extends Error { constructor(e) { super(e.message); Object.assign(this, e); } }
export const cancelled = () => Object.assign(new Error("cancelled"), { cancelled: true });

function inWorker(code, onprogress) {
  const url = URL.createObjectURL(new Blob([code], { type: "text/javascript" })), w = new Worker(url), wait = new Map();
  let id = 0;
  w.onmessage = ({ data }) => { if (data.progress) return onprogress?.(data.progress); const t = wait.get(data.id); wait.delete(data.id); data.error ? t.no(new Fault(data.error)) : t.ok(data.result); };
  w.onerror = (e) => { e.preventDefault?.(); for (const t of wait.values()) t.no(new Fault({ code: "worker", message: "The tool stopped, most likely because this device ran out of memory. Reload the page and try a smaller file." })); wait.clear(); };
  return (method, args, move = []) => new Promise((ok, no) => { wait.set(++id, { ok, no }); w.postMessage({ id, method, args }, move); });
}
function inPage(code, name) {
  const s = document.createElement("script"); s.textContent = code; document.head.append(s);
  const m = globalThis[name];
  return async (method, args) => { await new Promise((r) => setTimeout(r, 0)); return method === "boot" ? m.boot(args) : m.handle(method, args); };
}
export async function start(code, name, boot, onprogress) {
  try { const send = inWorker(code, onprogress); await send("boot", boot); return send; }
  catch (e) { console.warn("worker refused, running in the page", e); const send = inPage(code, name); await send("boot", boot); return send; }
}

export const fontBytes = {};       // also used to preview text in the editor
let send, ready, loading = "";
const showLoading = (t) => { loading = t; $("#engine").textContent = t; const e = $("#busy small"); if (e) e.textContent = t; };
export const txt = (u) => new TextDecoder().decode(u);
export function wake() {
  return (ready ??= (async () => {
    const got = {}, S = window.SIZES || {}, names = ["engine.js", "mupdf.wasm", "fonts.json"], total = names.reduce((a, n) => a + (S[n] || 0), 0) || 1;
    try {
      const [code, wasm, fonts] = await Promise.all(names.map((n) => own(n, (b) => { got[n] = b; showLoading(`Loading the PDF tools, ${Math.min(99, Math.round(Object.values(got).reduce((a, v) => a + v, 0) / total * 100))}%`); })));
      const f = JSON.parse(txt(fonts));
      for (const k in f) fontBytes[k] = await b64(f[k]);
      send = await start(txt(code), "__engine", { wasm, fonts: fontBytes });
      showLoading("");
    } catch (e) {
      console.error(e); ready = null; showLoading("");
      throw new Fault({ code: "load", message: typeof DecompressionStream === "undefined" && document.querySelector("script[data-file]") ? "This browser is too old for the app. Update it and try again." : "The PDF engine didn't load. Check your connection and reload the page." });
    }
  })());
}
export async function run(method, args, move) { await wake(); return send(method, args, move); }

// The text reader is big, so it only loads when OCR is used.
let reader; const langs = new Set();
export async function readText(args, list, onload) {
  reader ??= (async () => {
    const S = window.SIZES || {}, [code, wasm] = [await own("ocr.js"), await own("ocr.wasm", (b) => onload?.(b / (S["ocr.wasm"] || b)))];
    return start(txt(code), "__ocr", { wasm });
  })().catch((e) => { reader = null; console.error(e); throw new Fault({ code: "ocr", message: "The text reader didn't load. Check your connection and try again." }); });
  const go = await reader;
  for (const l of list) if (!langs.has(l)) { const S = window.SIZES || {}, n = `ocr-${l}.bin`; await go("lang", { name: l, data: await own(n, (b) => onload?.(b / (S[n] || b))) }); langs.add(l); }
  return go("read", { ...args, langs: list.join("+") });
}

// What went wrong, in words people can act on.
export function why(e) {
  if (/memory|OOM|out of bounds|allocation/i.test((e.detail || "") + e.message)) return "This file is too big for this device's memory. Try a computer, or a smaller file.";
  return e.code ? e.message : "Something went wrong. Try again.";
}
const CURE = { repair: "Open in Repair PDF", ocr: "Open in OCR PDF" };
export const cure = (e) => e.fix && hooks.open && btn(CURE[e.fix[0]], null, () => hooks.open(...e.fix), ".link");

// While something covers the page, nothing behind it can be reached with Tab or a screen reader.
let covers = 0;
const cover = (n) => { covers += n; for (const e of document.querySelectorAll(".skip, .top, main")) e.inert = covers > 0; const b = $("#busy"); if (b) b.inert = !!$(".veil"); };

// Runs work behind a busy sign and gives back its result, or nothing when it failed or was cancelled.
let busyN = 0, halt = () => {};
export async function busy(label, fn, { stop = false } = {}) {
  let el = $("#busy"), off = false;
  if (!el) document.body.append(el = h("div", { id: "busy", hidden: true }, h("i"), h("b", { role: "status" }), h("small"), h("button.plain", { type: "button", onclick: () => halt() }, "Cancel")));
  const was = document.activeElement, before = halt, stopped = new Promise((_, no) => { halt = () => { off = true; no(cancelled()); }; }); stopped.catch(() => {});
  const text = Object.assign((t) => { if (off) throw cancelled(); $("b", el).textContent = t; }, { stopped: () => off });
  busyN++; cover(1); text(label); $("small", el).textContent = loading; $("button", el).hidden = !stop; el.hidden = false;
  try { return await Promise.race([fn(text), stopped]); }
  catch (e) {
    if (e?.cancelled) return undefined;
    console.error(e); oops(why(e), { act: cure(e) });
    return undefined;
  } finally { halt = before; cover(-1); if (!--busyN) el.hidden = true; if (document.activeElement === document.body && was?.isConnected) was.focus({ preventScroll: true }); }
}

/* ---------- dialogs ---------- */

export function dialog(title, build, cls = "") {
  return new Promise((ok) => {
    const before = document.activeElement;
    const end = (v) => { if (!veil.isConnected) return; veil.remove(); cover(-1); document.removeEventListener("keydown", esc, true); before?.focus?.(); ok(v); };
    const esc = (e) => { if (e.key === "Escape") { e.stopPropagation(); end(null); } };
    const box = h("form.dialog" + cls, { role: "dialog", "aria-modal": "true", "aria-label": title, onsubmit: (e) => e.preventDefault() }, h("h2", null, title));
    const veil = h("div.veil", { onpointerdown: (e) => { if (e.target === veil) end(null); } }, box);
    box.append(...[build(end, box)].flat().filter(Boolean));
    document.body.append(veil); cover(1);
    document.addEventListener("keydown", esc, true);
    (box.querySelector("[data-focus]") || box.querySelector("input,textarea,button"))?.focus();
  });
}

function askPassword(name, needs, wrong) {
  const owner = needs === "owner";
  return dialog(owner ? "Changes are restricted" : "This PDF is locked", (end, form) => {
    const inp = h("input", { type: "password", id: "pw-open", autocomplete: "off", "data-focus": true });
    form.addEventListener("submit", () => inp.value && end(inp.value));
    return [
      h("p", null, owner ? `${name} can't be changed without its owner password.` : `Type the password to open ${name}.`),
      h("label.field", null, owner ? "Owner password" : "Password", inp),
      wrong && h("p.bad", { role: "alert" }, "That password doesn't match."),
      h("div.acts", null, h("button.plain", { type: "button", onclick: () => end(null) }, "Cancel"), h("button.go", { type: "submit" }, "Open")),
    ];
  });
}

/* ---------- opening files ---------- */

export async function openPdf(file) {
  if (!file.size) throw new Fault({ code: "empty", message: `${file.name} is empty (0 KB). Export or download it again.` });
  const bytes = new Uint8Array(await file.arrayBuffer());
  let d = await run("open", { bytes }, [bytes.buffer]).catch((e) => { throw e.code === "rusak" ? new Fault({ code: "broken", message: `${file.name} can't be read as a PDF. It may be damaged.`, fix: ["repair", [file]] }) : e; }), wrong = false;
  while (d.needs) {
    const pw = await askPassword(file.name, d.needs, wrong);
    if (pw === null) { await run("close", { id: d.id }); throw cancelled(); }
    const was = d.needs;
    d = await run("auth", { id: d.id, password: pw });
    wrong = d.needs === was;
  }
  return { ...d, name: file.name, size: file.size };
}
export const shut = (d) => d && run("close", { id: d.id }).catch(() => {});

export const hooks = {};           // image-kit.js and app.js fill this in
export async function openImage(file) {
  let blob = file;
  const head = new Uint8Array(await file.slice(0, 4).arrayBuffer()), jpg = head[0] === 0xff && head[1] === 0xd8, png = head[0] === 0x89 && head[1] === 0x50;
  if (!jpg && !png) blob = new Blob([await hooks.plain(file)], { type: "image/png" });      // WebP, HEIC, TIFF and others
  const bytes = new Uint8Array(await blob.arrayBuffer()), i = await run("imageInfo", { bytes });
  return { name: file.name, size: file.size, bytes, w: i.w, h: i.h, url: URL.createObjectURL(new Blob([bytes], { type: jpg ? "image/jpeg" : "image/png" })) };
}

const KIND = { pdf: /\.pdf$/i, image: /\.(jpe?g|jfif|png|webp|hei[cf]|gif|bmp|avif|svg|tiff?|psd|jp2|dng|cr[23]|nef|arw|raf|orf|rw2)$/i, word: /\.docx?$/i, excel: /\.(xlsx?|xlsm|csv)$/i, ppt: /\.pptx?$/i, html: /\.(html?|md|markdown|txt)$/i };
export const ACCEPT = { pdf: PDF, image: "image/*,.heic,.heif,.svg,.tif,.tiff,.psd,.dng,.cr2,.cr3,.nef,.arw,.raf,.orf,.rw2", word: ".docx,.doc", excel: ".xlsx,.xls,.xlsm,.csv", ppt: ".pptx,.ppt", html: ".html,.htm,.md,.markdown,.txt" };
export const NOUN = { pdf: ["PDF file", "PDF files"], image: ["image", "images"], word: ["Word file", "Word files"], excel: ["Excel file", "Excel files"], ppt: ["PowerPoint file", "PowerPoint files"], html: ["HTML file", "HTML files"] };
export const kindOf = (f) => Object.keys(KIND).find((k) => KIND[k].test(f.name)) || (/pdf$/i.test(f.type) ? "pdf" : f.type?.startsWith("image/") ? "image" : null);

export function picker({ kind, multiple, onfiles, id }) {
  const take = (list) => {
    const ok = list.filter((f) => kindOf(f) === kind), rest = list.length - ok.length, other = list.filter((f) => kindOf(f));
    if (!list.length) return;
    if (!ok.length) return oops(`This tool takes ${NOUN[kind][1]}. ${list[0].name} isn't one.`, { act: other.length && hooks.hold && btn("Find a tool for it", null, () => hooks.hold(other), ".link") });
    onfiles(multiple ? ok : ok.slice(0, 1));
    if (rest) say(`${count(rest, "file")} skipped. This tool takes ${NOUN[kind][1]}.`); else if (!multiple && ok.length > 1) say(`One file at a time here, so only ${ok[0].name} was opened.`);
  };
  const inp = h("input.sr", { type: "file", id, accept: ACCEPT[kind], multiple: !!multiple, onchange: () => { const l = [...inp.files]; inp.value = ""; take(l); } });
  return { inp, take };
}
export function dropZone(el, take) {
  const has = (e) => [...(e.dataTransfer?.types || [])].includes("Files");
  el.addEventListener("dragover", (e) => { if (has(e)) { e.preventDefault(); el.classList.add("over"); } });
  el.addEventListener("dragleave", (e) => { if (!el.contains(e.relatedTarget)) el.classList.remove("over"); });
  el.addEventListener("drop", (e) => { if (!e.dataTransfer?.files.length) return; e.preventDefault(); e.stopPropagation(); el.classList.remove("over"); take([...e.dataTransfer.files]); });
}

/* ---------- page pictures ---------- */

export const paint = (canvas, r) => { canvas.width = r.w; canvas.height = r.h; canvas.getContext("2d").putImageData(new ImageData(r.data, r.w, r.h), 0, 0); };
export async function drawPage(canvas, id, page, scale, maxPixels) { paint(canvas, await run("render", { id, page, scale, maxPixels })); }
// Thumbnails are drawn when they come into view, so long PDFs stay light.
export function thumb(doc, page, px = 300) {
  const p = doc.pages[page], c = h("canvas", { role: "img", "aria-label": `Page ${page + 1}` });
  c.style.aspectRatio = `${p.w} / ${p.h}`;
  const go = () => drawPage(c, doc.id, page, px / Math.max(p.w, p.h), 1.5e6).catch((e) => console.warn(e));
  if (typeof IntersectionObserver === "undefined") go();
  else { const o = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { o.disconnect(); go(); } }, { rootMargin: "300px" }); o.observe(c); }
  return c;
}

/* ---------- saving ---------- */

export const inClaude = !!window.claude?.use;
let downloads = inClaude ? undefined : null;
if (inClaude) window.claude.use("downloads").then((d) => { downloads = d; }, () => { downloads = null; });
const MIME = { pdf: "application/pdf", zip: "application/zip", jpg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif", svg: "image/svg+xml", md: "text/markdown", txt: "text/plain", docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation" };
export const extOf = (n) => (n.match(/\.(\w+)$/)?.[1] || "").toLowerCase();
export const toFile = (name, bytes) => new File([bytes], name, { type: MIME[extOf(name)] || "application/octet-stream" });

export async function save(name, bytes) {
  const blob = new Blob([bytes], { type: MIME[extOf(name)] || "application/octet-stream" });
  if (!inClaude) {
    const url = URL.createObjectURL(blob), a = h("a", { href: url, download: name });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    return say("Saved to your downloads folder.");
  }
  if (downloads === undefined) return say("Downloads are still getting ready. Try again in a moment.");
  if (!downloads) return say("This view can't save files. Open the page in a browser and download from there.");
  try { await downloads.save({ filename: name, data: blob }); say("File saved."); }
  catch (e) {
    const m = { declined: "Download cancelled.", rate_limited: "Another download is still open. Finish that one first.", too_large: "This file is too big to save from here.", host_unavailable: "This app can't save files yet. Open the page in a browser and download from there." };
    say(m[e?.code] || "The download failed. Try opening this page in a browser.");
  }
}

/* ---------- page ranges like "1-3, 5" ---------- */

export function parsePages(s, total) {
  const out = [];
  for (const b of s.split(/[,;\s]+/).filter(Boolean)) {
    const m = b.match(/^(\d+)(?:-(\d+))?$/);
    if (!m) return { error: `"${b}" isn't a page number.` };
    const a = +m[1], z = +(m[2] ?? m[1]);
    if (!a || !z || a > total || z > total) return { error: `This PDF has ${count(total, "page")}.` };
    for (let i = a; a <= z ? i <= z : i >= z; i += a <= z ? 1 : -1) if (!out.includes(i - 1)) out.push(i - 1);
  }
  return { pages: out };
}
export function writePages(pages, asIs) {
  const p = [...pages], out = [];
  if (!asIs) p.sort((a, b) => a - b);
  for (let i = 0; i < p.length; i++) { const a = p[i]; while (p[i + 1] === p[i] + 1) i++; out.push(a === p[i] ? a + 1 : `${a + 1}-${p[i] + 1}`); }
  return out.join(", ");
}

/* ---------- form pieces ---------- */

let idN = 0;
export const uid = () => "i" + (++idN);
export function field(label, input, note) { input.id ||= uid(); return h("div.field", null, h("label", { for: input.id }, label), input, note && h("small", null, note)); }
export const select = (opts, val, onchange) => h("select", { onchange: (e) => onchange?.(e.target.value) }, opts.map(([v, t]) => h("option", { value: String(v), selected: String(v) === String(val) }, t)));
export const number = (val, min, max, oninput) => h("input", { type: "number", inputmode: "numeric", min, max, value: String(val), oninput: (e) => oninput?.(e.target.value) });
export function choice(label, opts, val, onchange, cls = "") {       // big options: [value, title, note]
  const name = uid();
  return h("fieldset.choice" + cls, null, h("legend", null, label), h("div", null, opts.map(([v, t, n]) => {
    const i = h("input.sr", { type: "radio", name, value: String(v), onchange: () => onchange(v) }); i.checked = v === val;
    return h("label", null, i, h("span", null, h("b", null, t), n && h("small", null, n)));
  })));
}
export function check(label, on, onchange) { const i = h("input", { type: "checkbox", onchange: () => onchange(i.checked) }); i.checked = !!on; return h("label.check", null, i, h("span", null, label)); }
const COL = { "#17171a": "Black", "#6b7080": "Grey", "#1f4fff": "Blue", "#e5321f": "Red", "#0c8a50": "Green", "#ffffff": "White", "#ffe14a": "Yellow", "#a6f0b4": "Mint", "#ffc2dc": "Pink", "#aee3ff": "Sky" };
export const INK = ["#17171a", "#6b7080", "#1f4fff", "#e5321f", "#0c8a50"];
export function swatches(label, val, onchange, list = INK) {
  const name = uid();
  return h("fieldset.choice.dots", null, h("legend", null, label), h("div", null, list.map((c) => { const i = h("input.sr", { type: "radio", name, value: c, "aria-label": COL[c] || c, onchange: () => onchange(c) }); i.checked = c === val; return h("label", { title: COL[c] || c }, i, h("span", { style: { "--c": c } })); })));
}
