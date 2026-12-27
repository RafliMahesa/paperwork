// Home page, moving between tools, and handing files from one tool to the next.
import { $, h, icon, art, wake, say, dropZone, kindOf, count } from "./kit.js";
import { TOOLS } from "./tools-ui.js";
import { makeEditor } from "./editor.js";
import { workflow, summarize, translate } from "./smart.js";
import { IMAGE_TOOLS } from "./image-ui.js";
import { photo } from "./photo.js";

const GROUPS = [
  ["edit", "Edit", "#8fd0ff", ["edit", "sign", "watermark", "pagenum", "crop", "forms"]],
  ["organize", "Organize", "#ffafd0", ["merge", "split", "organize", "rotate"]],
  ["to", "Convert to PDF", "#ffd23f", ["word2pdf", "excel2pdf", "ppt2pdf", "jpg2pdf", "html2pdf", "scan2pdf"]],
  ["from", "Convert from PDF", "#a4e2ae", ["pdf2word", "pdf2excel", "pdf2ppt", "pdf2jpg", "pdf2md"]],
  ["shrink", "Shrink and fix", "#ffa577", ["compress", "ocr", "repair"]],
  ["secure", "Security", "#c5b8ff", ["protect", "unlock", "redact", "compare"]],
  ["pics", "Edit images", "#cfe95c", ["imgedit", "imgresize", "imgcrop", "imgrotate", "imgmark", "meme"]],
  ["fix", "Fix images", "#f0cf9c", ["removebg", "upscale", "blurface"]],
  ["files", "Convert images", "#a3b6ff", ["imgcompress", "imgconvert", "gif", "html2img", "img2txt"]],
  ["auto", "Automate", "#7fdfd2", ["workflow", "summarize", "translate"]],
];
const T = {     // name, line on the tile, longer line on the tool page, words people search for, file kind
  edit: ["Edit PDF", "Change text, add pictures, draw", "Change the text that's already there, add new text and pictures, highlight, draw, or erase.", "annotate write type modify highlight text image shape erase"],
  sign: ["Sign PDF", "Draw, type, or use a photo", "Add your signature, initials, name and date.", "signature initials esign fill"],
  watermark: ["Watermark", "Stamp text across the pages", "Put see-through text over every page.", "stamp draft confidential text"],
  pagenum: ["Page numbers", "Pick the spot and the style", "Add page numbers where you want them.", "numbering footer header paginate"],
  crop: ["Crop PDF", "Cut margins, keep what matters", "Trim every page, or just the ones you choose.", "trim margins cut size"],
  forms: ["PDF forms", "Fill them in or make your own", "Fill in a form, or add text boxes, checkboxes and dropdowns.", "fillable field checkbox fill form"],
  merge: ["Merge PDF", "Several files into one", "Join PDFs in the order you want.", "combine join add together"],
  split: ["Split PDF", "Take pages out or cut it up", "Take out the pages you need, or cut one PDF into several.", "extract separate pages divide"],
  organize: ["Organize pages", "Reorder, rotate, delete", "Move, rotate and delete pages. Add more PDFs to mix them together.", "sort order delete remove rearrange pages"],
  rotate: ["Rotate PDF", "Turn pages the right way up", "Turn all pages, or only the portrait or landscape ones.", "turn landscape portrait orientation"],
  word2pdf: ["Word to PDF", "DOCX files", "Turn Word documents into PDFs.", "doc docx convert document", "word"],
  excel2pdf: ["Excel to PDF", "XLSX and CSV files", "Turn spreadsheets into PDFs that are easy to read.", "xls xlsx csv spreadsheet convert", "excel"],
  ppt2pdf: ["PowerPoint to PDF", "PPTX files", "Turn slides into a PDF.", "ppt pptx slides presentation convert", "ppt"],
  jpg2pdf: ["JPG to PDF", "Photos and pictures", "Turn JPG, PNG and phone photos into a PDF.", "image photo png heic picture convert", "image"],
  html2pdf: ["HTML to PDF", "Web pages and Markdown", "Turn a saved web page, Markdown or text file into a PDF.", "web page markdown txt convert html", "html"],
  scan2pdf: ["Scan to PDF", "Photos of paper, cleaned up", "Straighten photos of paper and remove the shadows.", "camera scanner document phone photo", "image"],
  pdf2word: ["PDF to Word", "Editable DOCX", "Get the text, tables and pictures as an editable Word file.", "doc docx convert editable"],
  pdf2excel: ["PDF to Excel", "Tables into sheets", "Pull tables out of a PDF into a spreadsheet.", "xls xlsx table data convert"],
  pdf2ppt: ["PDF to PowerPoint", "Pages into slides", "Turn each page into a slide with editable text.", "ppt pptx slides presentation convert"],
  pdf2jpg: ["PDF to JPG", "Pages or pictures as images", "Save pages as images, or take out the pictures inside.", "image png picture extract photo convert"],
  pdf2md: ["PDF to Markdown", "Clean text for notes and AI", "Get the text with its headings, lists and tables.", "text md txt extract copy convert notes"],
  compress: ["Compress PDF", "Make the file smaller", "Shrink big PDFs so they're easy to send.", "reduce size smaller optimize shrink"],
  ocr: ["OCR PDF", "Read text in scans", "Make scanned pages searchable, in English and Indonesian.", "scan recognize text searchable read"],
  repair: ["Repair PDF", "Rescue a broken file", "Try to save a PDF that won't open.", "fix damaged corrupt broken recover"],
  protect: ["Protect PDF", "Add a password", "Lock a PDF so it only opens with a password.", "encrypt lock password secure"],
  unlock: ["Unlock PDF", "Remove a password you know", "Save a copy that opens without its password.", "decrypt remove password open"],
  redact: ["Redact PDF", "Remove private details for good", "Delete names, numbers or anything private from the file itself.", "black out censor remove private hide sensitive"],
  compare: ["Compare PDF", "See what changed", "Put two versions side by side and see every text change.", "difference versions changes diff"],
  imgedit: ["Photo editor", "Text, filters, stickers, drawing", "Adjust the light, add text, stickers, shapes and frames, or draw on it.", "edit image picture photo filter effect sticker text draw brightness", "image"],
  imgresize: ["Resize image", "By pixels or percent", "Change the size of one picture, or a whole batch.", "resize image picture photo dimensions scale pixels smaller bigger", "image"],
  imgcrop: ["Crop image", "Any shape, or ID photo sizes", "Keep the part that matters.", "crop image picture photo cut trim square passport pas foto", "image"],
  imgrotate: ["Rotate image", "Turn or flip, many at once", "Turn pictures the right way up, or flip them.", "rotate image flip mirror turn picture photo", "image"],
  imgmark: ["Watermark image", "Your name or logo on top", "Put text or a logo on your pictures.", "watermark image stamp logo copyright picture photo", "image"],
  meme: ["Meme maker", "Your picture, your words", "Add big text to any picture.", "meme generator caption funny image picture", "image"],
  removebg: ["Remove background", "Cut out people and things", "Cut out the subject, then keep it see-through or put something new behind it.", "remove background cutout transparent image erase bg pas foto", "image"],
  upscale: ["Enlarge image", "Bigger, with sharper detail", "Make small pictures two or four times bigger.", "upscale enlarge bigger image quality enhance resolution hd", "image"],
  blurface: ["Blur faces", "Hide faces and number plates", "Faces are found for you. Drag over anything else you want hidden.", "blur face privacy censor hide license plate pixelate image", "image"],
  imgcompress: ["Compress image", "Smaller files, same look", "Shrink pictures, or get them under a size you choose.", "compress image reduce size smaller kb jpg png picture photo optimize", "image"],
  imgconvert: ["Convert image", "HEIC, PNG, JPG, WebP and more", "Change the format of one picture, or a whole batch.", "convert image jpg png webp gif heic tiff svg psd raw format picture photo", "image"],
  gif: ["GIF maker", "Pictures into an animation", "Put pictures in order and play them as a GIF.", "gif maker animated animation image pictures", "image"],
  html2img: ["HTML to image", "Pages as PNG or JPG", "Turn a saved web page, Markdown or text file into an image.", "html to image png jpg web page screenshot markdown", "html"],
  img2txt: ["Image to text", "Copy the words out of a photo", "Read the text in photos and screenshots, in English and Indonesian.", "ocr image to text read extract copy picture photo screenshot", "image"],
  workflow: ["Workflow", "Run several tools in one go", "Line up the steps you always do, then run them on any PDF.", "automate batch steps recipe"],
  summarize: ["Summarize PDF", "The main points, by Claude", "Claude reads the PDF and writes down the main points.", "ai summary claude key points"],
  translate: ["Translate PDF", "Into 10 languages, by Claude", "Claude translates the text into a clean new document.", "ai language english indonesian claude"],
};
const BUILD = { ...TOOLS, ...IMAGE_TOOLS, imgedit: photo, edit: makeEditor, sign: makeEditor, workflow, summarize, translate };
const info = {};
for (const [g, , color, keys] of GROUPS) for (const k of keys) { const [name, line, about, words, kind = "pdf"] = T[k]; info[k] = { key: k, name, line, about, words, kind, color, group: g }; }

{
  const main = $("#main"), home = $("#home"), screens = {};
  let sample = null, held = null;
  const NEXT = ["edit", "compress", "merge", "sign", "protect", "pagenum", "watermark", "organize", "split", "pdf2word", "pdf2jpg"];
  const NEXT_PIC = ["imgedit", "imgresize", "imgcompress", "imgcrop", "imgconvert", "imgmark", "removebg", "jpg2pdf", "imgrotate"];
  const app = {
    tool: (k) => info[k],
    next: (k, pic) => (pic ? NEXT_PIC : NEXT).filter((x) => x !== k).slice(0, 8),
    open(k, files) { const s = screen(k); location.hash = k; show(); if (files?.length) s.hand(files); },
    at(k, where) { for (const t of document.querySelectorAll(`.tile[data-key="${k}"]`)) t.classList.toggle("open", where === "bench" || where === "end"); if (here() === k) document.body.dataset.at = where; },
    claude: async () => sample,
  };
  function screen(k) {
    if (!screens[k]) { const v = BUILD[k](app, k); const el = h("section.screen", { id: "tool-" + k, hidden: true, style: { "--c": info[k].color } }, v.el); main.append(el); screens[k] = { el, hand: v.hand || v.take, shown: v.shown }; }
    return screens[k];
  }
  const here = () => { const k = location.hash.slice(1); return Object.hasOwn(info, k) && !info[k].off ? k : null; };
  function show() {
    const k = here(); home.hidden = !!k; if (k) screen(k);
    for (const x in screens) screens[x].el.hidden = x !== k;
    document.body.dataset.in = k ? "tool" : "home"; document.body.dataset.tool = k || ""; if (k) document.body.dataset.at = $(".tool", screens[k].el)?.dataset.at || "start";
    document.title = k ? `${info[k].name} · Paperwork` : "Paperwork";
    if (k) screens[k].shown?.();
    window.scrollTo?.(0, 0);
  }

  /* ---- tiles: the object turns as the pointer moves across ---- */
  const still = window.matchMedia?.("(prefers-reduced-motion: reduce)"), hover = window.matchMedia?.("(hover: hover) and (pointer: fine)");
  function tile(k) {
    const t = info[k], a = h("a.tile", { href: "#" + k, "data-key": k, style: { "--c": t.color } }, h("span.words", null, h("b", null, t.name), h("small", null, t.line)), h("i.obj", { style: { "background-image": `url("${art(k)}")` } }));
    const o = a.lastChild; let strip = false;
    a.addEventListener("click", (e) => { if (held && !e.ctrlKey && !e.metaKey) { e.preventDefault(); const f = held; release(); app.open(k, f); } });
    a.addEventListener("pointerenter", () => { if (strip || !hover?.matches || still?.matches) return; const im = new Image(); im.onload = () => { o.style.backgroundImage = `url("${im.src}")`; o.classList.add("strip"); strip = true; }; im.src = art(k + "-turn"); }, { once: false });
    a.addEventListener("pointermove", (e) => { if (!strip) return; const r = a.getBoundingClientRect(), f = Math.max(0, Math.min(10, Math.round((e.clientX - r.left) / r.width * 10))); o.style.backgroundPosition = `${f * 10}% 0`; });
    a.addEventListener("pointerleave", () => { if (strip) o.style.backgroundPosition = "50% 0"; });
    return a;
  }
  const shelves = $("#shelves"), jump = $("#jump"), found = $("#found"), box = $("#find");
  function build() {
    const gs = GROUPS.map(([g, n, c, ks]) => [g, n, c, ks.filter((k) => !info[k].off)]).filter((x) => x[3].length);
    shelves.replaceChildren(...gs.map(([g, n, , ks]) => h("section.shelf", { id: "g-" + g, "data-n": ks.length }, h("h2", null, n), h("div.tiles", null, ks.map(tile)))));
    jump.replaceChildren(...gs.map(([g, n, c]) => h("button", { type: "button", style: { "--c": c }, onclick: () => $("#g-" + g).scrollIntoView({ behavior: still?.matches ? "auto" : "smooth", block: "start" }) }, n)));
    if (box.value || held) search();
  }
  function search() {
    const q = box.value.toLowerCase().trim().split(/\s+/).filter(Boolean), on = q.length || held; found.hidden = !on; shelves.hidden = jump.hidden = !!on; if (!on) return;
    const kinds = held && new Set(held.map(kindOf)), hits = Object.values(info).filter((t) => !t.off && (!held || kinds.has(t.kind)) && q.every((w) => `${t.name} ${t.line} ${t.words}`.toLowerCase().includes(w)));
    const rank = (t) => q.length ? (t.name.toLowerCase().startsWith(q[0]) ? 0 : t.name.toLowerCase().includes(q[0]) ? 1 : 2) : 0; hits.sort((a, b) => rank(a) - rank(b));
    const title = held ? h("div.held", null, h("h2", null, held.length === 1 ? held[0].name : count(held.length, "file")), h("p", null, "Pick what to do with it."), h("button.plain", { type: "button", onclick: release }, "Forget this file")) : h("h2", null, hits.length ? count(hits.length, "tool") : "Nothing by that name");
    found.replaceChildren(title, h("div.tiles", { "data-n": Math.min(6, hits.length) }, hits.map((t) => tile(t.key))));
  }
  const release = () => { held = null; box.value = ""; search(); };
  function hold(files) {
    const ok = files.filter((f) => kindOf(f)); if (!ok.length) return say("Paperwork works with PDF, Word, Excel, PowerPoint, HTML, Markdown and image files.");
    const k = kindOf(ok[0]); held = ok.filter((f) => kindOf(f) === k); box.value = ""; search(); found.scrollIntoView?.({ behavior: still?.matches ? "auto" : "smooth", block: "start" });
  }
  box.addEventListener("input", search);
  $("#findform").addEventListener("submit", (e) => { e.preventDefault(); const f = $(".tile", found); if (f && !found.hidden) f.click(); });
  const inp = $("#any"); inp.addEventListener("change", () => { const l = [...inp.files]; inp.value = ""; if (l.length) hold(l); });
  dropZone(home, hold);
  // A file dropped outside a drop area must not replace the page.
  for (const t of ["dragover", "drop"]) window.addEventListener(t, (e) => { if ([...(e.dataTransfer?.types || [])].includes("Files")) e.preventDefault(); });
  document.addEventListener("keydown", (e) => { if (e.key === "/" && !home.hidden && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName)) { e.preventDefault(); box.focus(); } });

  // The Claude tools only show where Claude can be reached.
  const claudeTools = (on) => { info.summarize.off = info.translate.off = !on; build(); show(); };
  claudeTools(false);
  if (window.claude?.use) window.claude.use("sample").then((s) => { sample = s; if (s) claudeTools(true); }, () => {});
  window.addEventListener("hashchange", show);
  wake().catch((e) => say(e.message, 10000));
}
