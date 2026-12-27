// The PDF editor. Things you add (text, pictures, drawings) stay movable objects on top of the page until you save.
// Existing text is changed by the engine itself, so what you replace is really gone from the file.
import { h, icon as ikon, btn as tombol, ibtn as tombolIkon, say as pesan, stem, run as mesin, busy as sibuk, openPdf as bukaPdf, openImage as bacaGambar, shut, drawPage as gambarHalaman, dialog, dropZone, kindOf, fontBytes as hurufUi, swatches as warna, count } from "./kit.js";
import { TEXT, pathOf, toSvg } from "./shapes.js";
import { frame, result, land, discard } from "./tools-ui.js";

const NS = "http://www.w3.org/2000/svg";
const s = (tag, attrs) => { const e = document.createElementNS(NS, tag); for (const k in attrs) if (attrs[k] !== undefined && attrs[k] !== null) e.setAttribute(k, attrs[k]); return e; };
const FAMILI = { sans: "Arial", serif: "Times", carlito: "Calibri", mono: "Courier", script: "Handwriting" };
const STABILO = ["#ffe14a", "#a6f0b4", "#ffc2dc", "#aee3ff"], TINTA = ["#17171a", "#1f4fff", "#e5321f", "#0c8a50", "#ffffff"];
const EDIT = [["pilih", "Select", "pick"], ["ubah", "Edit text", "retype"], ["teks", "Add text", "text"], ["gambar", "Image", "image"], ["ttd", "Signature", "sign"], ["stabilo", "Highlight", "marker"], ["pena", "Draw", "pen"], ["bentuk", "Shape", "shape"], ["hapus", "Erase", "erase"]];
const SIGN = [["pilih", "Move", "pick"], ["ttd", "Signature", "sign"], ["paraf", "Initials", "initials"], ["nama", "Name", "text"], ["tanggal", "Date", "date"], ["gambar", "Stamp", "image"], ["centang", "Tick", "check"], ["silang", "Cross", "close"]];
const BANTU = {
  pilih: "Click something you added to move or resize it.",
  ubah: "Click any line of text to change it.",
  teks: "Click where the text should go.", stabilo: "Drag across the text.", pena: "Draw right on the page.", bentuk: "Drag to draw a shape.",
  hapus: "Drag over what should go. Text and pictures inside the box are really removed from the file.",
};

let hurufSiap;
async function pasangHuruf() {
  return (hurufSiap ??= Promise.all(Object.entries(hurufUi).map(async ([k, b]) => {
    if (typeof FontFace === "undefined") return;
    const [fam, st] = k.split("-");
    const f = new FontFace("pw-" + fam, b, { weight: st.includes("b") ? "700" : "400", style: st.includes("i") ? "italic" : "normal" });
    document.fonts.add(await f.load());
  })).catch((e) => console.warn("preview fonts", e)));
}

export function makeEditor(app, key) {
  const teken = key === "sign", ALAT = teken ? SIGN : EDIT, F = frame(app, key, { onfiles: terima });
  const el = F.el, kerja = h("div.kerja", { hidden: true }), akhir = h("div.end", { hidden: true });
  el.append(kerja, akhir);
  const layar = (w) => { const dulu = el.dataset.at; F.start.hidden = w !== "start"; kerja.hidden = w !== "work"; akhir.hidden = w !== "end"; el.dataset.at = w === "work" ? "bench" : w; app.at(key, el.dataset.at); window.scrollTo?.(0, 0); if (dulu && dulu !== el.dataset.at) land(el); };

  let doc = null, hal = 0, zoom = 1, pas = true, alat = teken ? "pilih" : "ubah", terpilih = null, items = {}, images = {}, riwayat = [], ulangan = [], baris = {}, nomor = 0, giliran = 0, kotor = false, antre = Promise.resolve();
  const gaya = { tinta: "#17171a", tebal: 2, stabilo: STABILO[0], bentuk: "rect", isi: null, font: "sans", size: 14, bold: false, italic: false };

  /* ---- kerangka layar ---- */
  const namaEl = h("b"), halEl = h("input", { type: "number", min: 1, inputmode: "numeric", id: "ed-hal", "aria-label": "Page", onchange: () => keHalaman(Math.round(+halEl.value) - 1) }), totalEl = h("span");
  const bBatal = tombolIkon("Undo", "undo", () => mundur()), bUlang = tombolIkon("Redo", "redo", () => maju());
  const kanvas = h("canvas", { role: "img", "aria-label": "The page" }), svg = s("svg", { class: "lapisan", role: "group", "aria-label": "Text and things on the page" }), bingkai = h("div.pegang", { hidden: true }), kertas = h("div.halaman", null, kanvas, svg, bingkai), panggung = h("div.panggung", { tabindex: 0, role: "region", "aria-label": "Page view" }, kertas);
  const bar = h("div.alat-bar", { role: "toolbar", "aria-label": "Tools" }, ALAT.map(([k, n, i]) => h("button", { type: "button", "data-alat": k, "aria-pressed": "false", onclick: () => ganti(k) }, ikon(i), h("span", null, n))));
  const sifat = h("div.sifat"), bantu = h("p.bantu", { role: "status" });
  const inpGambar = h("input.sr", { type: "file", accept: "image/*", id: "ed-gambar", tabindex: "-1", onchange: () => { const f = inpGambar.files[0]; inpGambar.value = ""; if (f) tambahGambar(f); } });
  kerja.append(
    h("div.ed-atas", null, h("a.ib", { href: "#home", "aria-label": "All tools", title: "All tools" }, ikon("back")), h("h1.sr", null, F.T.name), namaEl, tombolIkon("Open another file", "open", () => F.picker.inp.click()), h("span.gap"), bBatal, bUlang, tombol(teken ? "Finish" : "Save PDF", null, () => selesai(), ".go")),
    bar, h("div.ed-sifat", null, sifat, bantu), panggung,
    h("div.ed-bawah", null, tombolIkon("Previous page", "back", () => keHalaman(hal - 1)), h("label", null, halEl, totalEl), tombolIkon("Next page", "next", () => keHalaman(hal + 1)), h("span.gap"),
      tombolIkon("Zoom out", "minus", () => aturZoom(zoom / 1.25)), tombol("Fit", null, () => { pas = true; tata(); lukisDasar(); }, ".plain"), tombolIkon("Zoom in", "plus", () => aturZoom(zoom * 1.25))), inpGambar);

  /* ---- file ---- */
  async function terima([file]) {
    if (berubah() && !await discard(doc.name)) return;
    const d = await sibuk(`Opening ${file.name}`, async () => { const x = await bukaPdf(file); await pasangHuruf(); return x; }, { stop: true });
    if (!d) return; kotor = false;
    if (doc) shut(doc);
    doc = d; hal = 0; items = {}; images = {}; riwayat = []; ulangan = []; baris = {}; terpilih = null; pas = true;
    namaEl.textContent = namaEl.title = doc.name; totalEl.textContent = `/ ${doc.pages.length}`; halEl.max = doc.pages.length;
    layar("work");
    ganti(teken ? "pilih" : "ubah"); await muat(); if (teken) tandaTangan("ttd");
  }
  async function tutup() { if (berubah() && !await discard(doc.name)) return; shut(doc); doc = null; kotor = false; layar("start"); }
  // a picture dropped or pasted on an open page goes onto that page
  const jatuh = (l) => { const g = l.find((f) => kindOf(f) === "image"); if (!kerja.hidden && g) tambahGambar(g); else F.picker.take(l); };
  dropZone(kerja, jatuh);

  /* ---- halaman ---- */
  const P = () => doc.pages[hal], daftar = () => (items[hal] ??= []);
  function tata() {
    if (!doc) return;
    if (pas) { const w = panggung.clientWidth || window.innerWidth || 800; zoom = Math.max(0.2, Math.min(1.5, (w - 24) / P().w)); }
    kertas.style.width = P().w * zoom + "px"; kertas.style.height = P().h * zoom + "px";
    svg.setAttribute("viewBox", `0 0 ${P().w} ${P().h}`);
    pegang();
  }
  let tundaZoom;
  function aturZoom(z) { pas = false; zoom = Math.max(0.2, Math.min(5, z)); tata(); clearTimeout(tundaZoom); tundaZoom = setTimeout(lukisDasar, 200); }
  async function lukisDasar() {
    const g = ++giliran, tmp = document.createElement("canvas");
    await gambarHalaman(tmp, doc.id, hal, zoom * Math.min(3, window.devicePixelRatio || 1), 9e6);
    if (g !== giliran) return;       // sudah pindah halaman atau zoom lagi
    kanvas.width = tmp.width; kanvas.height = tmp.height; kanvas.getContext("2d").drawImage(tmp, 0, 0);
  }
  async function muat() {
    halEl.value = hal + 1; pilih(null); tata(); lukis();
    await sibuk("Opening the page", () => lukisDasar());
    if (alat === "ubah" || alat === "stabilo") await muatBaris();
  }
  async function muatBaris() {
    const p = hal;
    baris[p] ??= await sibuk("Reading the text", () => mesin("lines", { id: doc.id, page: p }));
    if (p === hal) lukis();
    const b = baris[hal];
    if (alat === "ubah" && b) bantu.textContent = b.scan ? "This page is a scan, so its text is a picture. Use Erase, then Add text." : b.lines.length ? BANTU.ubah : "There's no text on this page.";
  }
  function keHalaman(n) { if (!doc) return; n = Math.max(0, Math.min(doc.pages.length - 1, n || 0)); if (n === hal) { halEl.value = hal + 1; return; } hal = n; kanvas.width = kanvas.width; panggung.scrollTop = 0; return muat(); }

  /* ---- riwayat ---- */
  const potret = () => JSON.stringify(daftar());
  function catat(sebelum) { if (sebelum !== potret()) { kotor = true; riwayat.push({ hal, sebelum, sesudah: potret() }); ulangan = []; tombolRiwayat(); } }
  const berubah = () => kotor && riwayat.length > 0;      // not after everything was undone, or once it's downloaded
  function tombolRiwayat() { bBatal.disabled = !riwayat.length; bUlang.disabled = !ulangan.length; }
  const mundur = () => langkah(riwayat, ulangan, "undo", "sebelum"), maju = () => langkah(ulangan, riwayat, "redo", "sesudah");
  // satu per satu, supaya ketukan cepat tidak saling mendahului
  const langkah = (dari, ke, cmd, sisi) => (antre = antre.then(async () => {
    const e = dari.pop(); if (!e) return;
    kotor = true; ke.push(e); tombolRiwayat(); terpilih = null;
    const pindah = e.hal !== hal; hal = e.hal;
    if (e.mesin) { await sibuk(cmd === "undo" ? "Undoing" : "Redoing", () => mesin(cmd, { id: doc.id })); baris = {}; await muat(); }
    else { items[hal] = JSON.parse(e[sisi]); pindah ? await muat() : (pilih(null), lukis()); }
  }).catch((e) => console.error(e)));

  /* ---- melukis tempelan ---- */
  const lebarTeks = (o) => {
    const c = lebarTeks.c ??= document.createElement("canvas").getContext("2d");
    c.font = `${o.italic && o.font !== "script" ? "italic " : ""}${o.bold && o.font !== "script" ? 700 : 400} 100px pw-${o.font}, pw-cadangan`;
    return Math.max(...o.text.split("\n").map((t) => c.measureText(t).width)) * o.size / 100;
  };
  function kotak(o) {
    if (o.t === "text") return { x: o.x, y: o.y, w: Math.max(8, lebarTeks(o)), h: o.text.split("\n").length * o.size * TEXT.line };
    if (o.t === "line" || o.t === "arrow") return { x: Math.min(o.x1, o.x2), y: Math.min(o.y1, o.y2), w: Math.abs(o.x2 - o.x1), h: Math.abs(o.y2 - o.y1) };
    if (o.t === "pen") { const p = o.strokes.flat(), xs = p.map((q) => q[0]), ys = p.map((q) => q[1]), x = Math.min(...xs), y = Math.min(...ys); return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y }; }
    return { x: o.x, y: o.y, w: o.w, h: o.h };
  }
  function buatSvg(o) {
    if (o.t === "text") {
      const g = s("text", { "font-family": `pw-${o.font}, pw-cadangan, sans-serif`, "font-size": o.size, "font-weight": o.bold && o.font !== "script" ? 700 : 400, "font-style": o.italic && o.font !== "script" ? "italic" : "normal", fill: o.color });
      g.style.whiteSpace = "pre"; g.style.fontKerning = "none"; g.style.fontVariantLigatures = "none";
      o.text.split("\n").forEach((t, i) => { const l = s("tspan", { x: o.x, y: o.y + o.size * (TEXT.base + i * TEXT.line) }); l.textContent = t; g.append(l); });
      return g;
    }
    if (o.t === "image") return s("image", { href: images[o.img].url, x: o.x, y: o.y, width: o.w, height: o.h, preserveAspectRatio: "none" });
    const hl = o.t === "hl";
    const e = s("path", { d: toSvg(pathOf(o)), fill: hl ? o.color : o.fill || "none", stroke: hl ? null : o.color, "stroke-width": hl ? null : o.width, "stroke-linecap": "round", "stroke-linejoin": "round" });
    if (hl) e.setAttribute("fill-opacity", 0.5);    // di PDF jadinya tembus seperti stabilo asli
    return e;
  }
  function lukis() {
    const kids = [];
    if (alat === "ubah") for (const l of baris[hal]?.lines || []) {
      const [x0, y0, x1, y1] = l.box, r = s("rect", { class: "tulisan", x: x0 - 1, y: y0, width: x1 - x0 + 2, height: y1 - y0, rx: 1.5, tabindex: 0, role: "button", "aria-label": "Edit: " + l.text });
      r.addEventListener("click", () => ubahBaris(l));
      r.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); ubahBaris(l); } });
      kids.push(r);
    }
    for (const o of daftar()) {
      const e = buatSvg(o), b = kotak(o), m = Math.max(6 / zoom, 3);
      const kena = s("rect", { class: o.t === "text" ? "kena teks" : "kena", x: b.x - m, y: b.y - m, width: b.w + m * 2, height: b.h + m * 2 });
      kena.addEventListener("click", (ev) => { if (alat === "pilih") { ev.stopPropagation(); pilih(o); } else if (alat === "ubah") tulis(o); });
      kena.addEventListener("dblclick", () => { if (o.t === "text") tulis(o); });
      kids.push(e, kena);
    }
    svg.replaceChildren(...kids);
    svg.dataset.alat = alat;
    pegang();
  }

  /* ---- memilih, menggeser, mengubah ukuran ---- */
  function pilih(o) { terpilih = o; pegang(); tampilSifat(); }
  function pegang() {
    const o = terpilih;
    bingkai.hidden = !o;
    if (!o) return;
    const b = kotak(o), m = 5, garis = o.t === "line" || o.t === "arrow";
    Object.assign(bingkai.style, { left: b.x * zoom - m + "px", top: b.y * zoom - m + "px", width: b.w * zoom + m * 2 + "px", height: b.h * zoom + m * 2 + "px" });
    if (bingkai.dataset.untuk !== o.id || garis) {
      const titik = garis ? [["1", o.x1, o.y1], ["2", o.x2, o.y2]].map(([n, x, y]) => h("i", { "data-ujung": n, style: { left: (x - b.x) * zoom + m + "px", top: (y - b.y) * zoom + m + "px" } })) : [h("i.sudut", { "data-ujung": "br" })];
      if (!seret) bingkai.replaceChildren(...titik); else [...bingkai.children].forEach((c, i) => { c.style.left = titik[i].style.left; c.style.top = titik[i].style.top; });
      bingkai.dataset.untuk = o.id;
    }
  }
  function geser(o, a, dx, dy) {
    if (o.t === "line" || o.t === "arrow") { o.x1 = a.x1 + dx; o.x2 = a.x2 + dx; o.y1 = a.y1 + dy; o.y2 = a.y2 + dy; }
    else if (o.t === "pen") o.strokes = a.strokes.map((k) => k.map(([x, y]) => [x + dx, y + dy]));
    else { o.x = a.x + dx; o.y = a.y + dy; }
  }
  function skala(o, a, b, dx, dy) {
    const kx = Math.max(0.05, (b.w + dx) / (b.w || 1)), ky = Math.max(0.05, (b.h + dy) / (b.h || 1)), k = Math.max(kx, ky);
    if (o.t === "text") o.size = Math.round(Math.max(4, Math.min(300, a.size * k)) * 2) / 2;
    else if (o.t === "image") { o.w = Math.max(8, a.w * k); o.h = o.w * a.h / a.w; }
    else if (o.t === "pen") o.strokes = a.strokes.map((q) => q.map(([x, y]) => [b.x + (x - b.x) * k, b.y + (y - b.y) * k]));
    else { o.w = Math.max(4, b.w + dx); o.h = Math.max(4, b.h + dy); }
  }
  let seret = null;
  bingkai.addEventListener("pointerdown", (e) => {
    if (!terpilih || e.button) return;
    e.preventDefault(); e.stopPropagation();
    seret = { id: e.pointerId, x: e.clientX, y: e.clientY, a: JSON.parse(JSON.stringify(terpilih)), b: kotak(terpilih), ujung: e.target.dataset?.ujung, sebelum: potret() };
    bingkai.setPointerCapture?.(e.pointerId);
  });
  bingkai.addEventListener("pointermove", (e) => {
    if (!seret || e.pointerId !== seret.id) return;
    const dx = (e.clientX - seret.x) / zoom, dy = (e.clientY - seret.y) / zoom, o = terpilih, a = seret.a;
    if (seret.ujung === "br") skala(o, a, seret.b, dx, dy);
    else if (seret.ujung) { o["x" + seret.ujung] = a["x" + seret.ujung] + dx; o["y" + seret.ujung] = a["y" + seret.ujung] + dy; }
    else geser(o, a, dx, dy);
    lukis();
  });
  const lepas = (e) => { if (!seret || e.pointerId !== seret.id) return; const t = seret; seret = null; catat(t.sebelum); pegang(); tampilSifat(); };
  bingkai.addEventListener("pointerup", lepas);
  bingkai.addEventListener("pointercancel", lepas);
  bingkai.addEventListener("dblclick", () => { if (terpilih?.t === "text") tulis(terpilih); });

  /* ---- menggambar di halaman ---- */
  const titik = (e) => { const r = kertas.getBoundingClientRect(); return [Math.max(0, Math.min(P().w, (e.clientX - r.left) / zoom)), Math.max(0, Math.min(P().h, (e.clientY - r.top) / zoom))]; };
  let coret = null;
  const tambah = (o) => { o.id = "o" + (++nomor); daftar().push(o); return o; };
  svg.addEventListener("click", (e) => {
    if (alat === "teks") { const [x, y] = titik(e); tulis(null, x, Math.max(0, y - gaya.size * 0.6)); }
    else if (alat === "pilih") pilih(null);
  });
  svg.addEventListener("pointerdown", (e) => {
    if (e.button || coret || !["stabilo", "pena", "bentuk", "hapus"].includes(alat)) return;
    e.preventDefault(); svg.setPointerCapture?.(e.pointerId);
    const [x, y] = titik(e);
    let o;
    if (alat === "pena") o = { t: "pen", strokes: [[[x, y]]], color: gaya.tinta, width: gaya.tebal };
    else if (alat === "stabilo") o = { t: "hl", x, y, w: 0, h: 0, color: gaya.stabilo };
    else if (alat === "hapus") o = { t: "rect", x, y, w: 0, h: 0, color: "#e5321f", width: 1 / zoom, fill: "#e5321f33" };
    else if (gaya.bentuk === "line" || gaya.bentuk === "arrow") o = { t: gaya.bentuk, x1: x, y1: y, x2: x, y2: y, color: gaya.tinta, width: gaya.tebal };
    else o = { t: gaya.bentuk, x, y, w: 0, h: 0, color: gaya.tinta, width: gaya.tebal, fill: gaya.isi };
    coret = { id: e.pointerId, x, y, o, el: buatSvg(o) };
    svg.append(coret.el);
  });
  svg.addEventListener("pointermove", (e) => {
    if (!coret || e.pointerId !== coret.id) return;
    const o = coret.o;
    for (const ev of e.getCoalescedEvents?.().length && o.t === "pen" ? e.getCoalescedEvents() : [e]) {
      const [x, y] = titik(ev);
      if (o.t === "pen") { const q = o.strokes[0], l = q[q.length - 1]; if (Math.hypot(x - l[0], y - l[1]) * zoom > 1.5) q.push([x, y]); }
      else if ("x1" in o) { o.x2 = x; o.y2 = y; }
      else { o.x = Math.min(x, coret.x); o.y = Math.min(y, coret.y); o.w = Math.abs(x - coret.x); o.h = Math.abs(y - coret.y); }
    }
    const n = buatSvg(o); coret.el.replaceWith(n); coret.el = n;
  });
  const angkat = (batal) => async (e) => {
    if (!coret || e.pointerId !== coret.id) return;
    const { o, el: g } = coret; coret = null; g.remove();
    if (batal) return;
    if (o.t === "hl") rapatStabilo(o);
    const b = kotak(o), kecil = Math.max(b.w, b.h) * zoom < 5;
    if (kecil && o.t !== "pen") return;
    if (alat === "hapus") return hapusArea([b.x, b.y, b.x + b.w, b.y + b.h]);
    const sb = potret(); tambah(o); catat(sb); lukis();
    if (o.t !== "pen" && o.t !== "hl") { ganti("pilih"); pilih(o); }
  };
  svg.addEventListener("pointerup", angkat(false));
  svg.addEventListener("pointercancel", angkat(true));
  // stabilo menempel ke tinggi baris yang dilewati
  function rapatStabilo(o) {
    const kena = (baris[hal]?.lines || []).filter((l) => l.flat && l.box[0] < o.x + o.w && l.box[2] > o.x && l.box[1] < o.y + o.h && l.box[3] > o.y);
    if (!kena.length || o.h > (kena[0].box[3] - kena[0].box[1]) * 1.8) return;
    const m = (o.y + o.h / 2), l = kena.sort((a, b) => Math.abs((a.box[1] + a.box[3]) / 2 - m) - Math.abs((b.box[1] + b.box[3]) / 2 - m))[0];
    o.y = l.box[1]; o.h = l.box[3] - l.box[1];
  }

  /* ---- teks ---- */
  async function tulis(o, x, y) {
    const baru = !o;
    const t = await dialog(baru ? "Add text" : "Change the text", (tutup, form) => {
      const ta = h("textarea", { rows: 3, id: "ed-teks", "aria-label": "Text", "data-focus": true }); ta.value = o?.text || "";
      form.addEventListener("submit", () => tutup(ta.value));
      return [ta, h("div.acts", null, h("button.plain", { type: "button", onclick: () => tutup(null) }, "Cancel"), h("button.go", { type: "submit" }, baru ? "Add" : "Change"))];
    });
    if (t === null) return;
    const teks = t.replace(/\t/g, "    ").replace(/\s+$/, ""), sb = potret();
    if (!teks) { if (o) hapusItem(o); return; }
    const kurang = await mesin("unsupported", { text: teks, font: o?.font || gaya.font });
    if (kurang.length) return pesan(`${kurang.join(" ")} can't be written with this font. Try without it.`);
    if (o) o.text = teks;
    else o = tambah({ t: "text", x, y, text: teks, font: gaya.font, size: gaya.size, bold: gaya.bold, italic: gaya.italic, color: gaya.tinta });
    const w = kotak(o).w;
    if (baru && o.x + w > P().w - 6) o.x = Math.max(4, P().w - 6 - w);
    catat(sb); ganti("pilih"); pilih(o);
  }

  function ubahBaris(l) {
    return dialog("Edit this line", (tutup, form) => {
      const ta = h("textarea", { rows: Math.min(5, 1 + Math.ceil(l.text.length / 45)), id: "ed-baris", "aria-label": "New text", "data-focus": true }); ta.value = l.text;
      form.addEventListener("submit", () => tutup(ta.value));
      ta.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); tutup(ta.value); } });
      return [ta, h("small.hint", null, "Only this line changes. The text below it stays where it is."),
        h("div.acts", null, h("button.plain", { type: "button", onclick: () => tutup("") }, "Delete line"), h("span.gap"), h("button.plain", { type: "button", onclick: () => tutup(null) }, "Cancel"), h("button.go", { type: "submit" }, "Change"))];
    }).then((t) => t === null || t === l.text ? null : gantiBaris(l, t));
  }
  const gantiBaris = (l, text) => lewatMesin("Changing the text", "replace", { line: l.i, old: l.text, text }, (r) => {
    if (r.swapped) pesan(`This PDF doesn't include every letter of ${r.swapped}, so a similar font was used.`);
    else if (r.tight) pesan("The new text is longer than its space, so the letters were tightened. Check how it looks.");
  });
  const hapusArea = (box) => lewatMesin("Erasing", "erase", { box }, () => {});
  const lewatMesin = (label, cmd, args, lalu, di = hal) => (antre = antre.then(() => sibuk(label, async () => {
    const r = await mesin(cmd, { id: doc.id, page: di, ...args });
    if (r?.same) return; kotor = true;
    riwayat.push({ hal: di, mesin: true }); ulangan = []; tombolRiwayat();
    delete baris[di];
    await lukisDasar();
    if (alat === "ubah") await muatBaris();
    lalu(r || {});
  })));

  // the middle of the part of the page on screen, a little lower for each thing already there
  function tengah() {
    const b = kertas.getBoundingClientRect(), v = panggung.getBoundingClientRect(), vis = (Math.max(b.top, v.top, 0) + Math.min(b.bottom, v.bottom, window.innerHeight)) / 2, y = (vis - b.top) / zoom, n = daftar().filter((o) => o.t !== "hl").length % 6;
    return { cx: P().w / 2, cy: Math.max(50, Math.min(P().h - 50, (y > 0 && y < P().h ? y : P().h / 2) + n * 38)) };
  }
  /* ---- gambar dan tanda tangan ---- */
  async function tambahGambar(file) {
    const g = await sibuk("Opening the image", () => bacaGambar(file));
    if (!g) return;
    const k = "g" + (++nomor); images[k] = g;
    const w = Math.min(P().w * 0.45, P().h * 0.45 * g.w / g.h, g.w * 0.75), t = w * g.h / g.w, sb = potret();
    const o = tambah({ t: "image", img: k, x: (P().w - w) / 2, y: Math.max(0, Math.min(P().h - t, tengah().cy - t / 2)), w, h: t });
    catat(sb); ganti("pilih"); pilih(o);
  }
  // signature: draw it, type it, or use a photo of it
  const lama = {};
  async function tandaTangan(jenis) {
    const paraf = jenis === "paraf", judul = paraf ? "Your initials" : "Your signature";
    const r = await dialog(judul, (tutup, form) => {
      let mode = "draw", strokes = [], kini = null, ink = "#17171a", foto = null;
      const pad = s("svg", { class: "pad", viewBox: "0 0 600 240", role: "img", "aria-label": "Drawing area" });
      const segar = () => pad.replaceChildren(s("path", { d: "M40 190H560", class: "base" }), s("path", { d: toSvg(pathOf({ t: "pen", strokes })), fill: "none", stroke: ink, "stroke-width": 5, "stroke-linecap": "round", "stroke-linejoin": "round" }));
      const pt = (e) => { const b = pad.getBoundingClientRect(); return [(e.clientX - b.left) / b.width * 600, (e.clientY - b.top) / b.height * 240]; };
      pad.addEventListener("pointerdown", (e) => { e.preventDefault(); pad.setPointerCapture?.(e.pointerId); kini = [pt(e)]; strokes.push(kini); segar(); });
      pad.addEventListener("pointermove", (e) => { if (kini) for (const ev of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) { const p = pt(ev), l = kini[kini.length - 1]; if (Math.hypot(p[0] - l[0], p[1] - l[1]) > 2) { kini.push(p); segar(); } } });
      for (const t of ["pointerup", "pointercancel"]) pad.addEventListener(t, () => { kini = null; });
      const ketik = h("input.tulisan-tangan", { type: "text", maxlength: 40, placeholder: paraf ? "R.A." : "Type your name", "aria-label": judul, style: { "font-family": "pw-script, cursive" } });
      const pic = h("div.fotottd", null, h("p", null, "Use a photo or scan of your signature on white paper.")), up = h("input.sr", { type: "file", accept: "image/*", onchange: async () => { const f = up.files[0]; up.value = ""; if (f) { foto = await sibuk("Cleaning up the photo", () => bersihkan(f)); if (foto) pic.replaceChildren(h("img", { src: foto.url, alt: "" })); } } });
      const panes = { draw: h("div", null, pad, h("div.links", null, tombol("Clear", null, () => { strokes = []; segar(); }, ".link"))), type: h("div", null, ketik), photo: h("div", null, pic, h("label.plain", null, up, h("span", null, "Choose photo"))) };
      const tab = h("div.tabs", { role: "tablist" }, [["draw", "Draw"], ["type", "Type"], ["photo", "Photo"]].map(([k, n]) => h("button", { type: "button", role: "tab", "data-k": k, onclick: () => pilihTab(k) }, n)));
      const pilihTab = (k) => { mode = k; for (const x in panes) panes[x].hidden = x !== k; for (const b of tab.children) b.setAttribute("aria-selected", String(b.dataset.k === k)); dots.hidden = k === "photo"; if (k === "type") ketik.focus(); };
      const dots = warna("Ink", ink, (c) => { ink = c; ketik.style.color = c; segar(); }, ["#17171a", "#1f4fff", "#e5321f"]);
      pilihTab("draw"); segar();
      form.addEventListener("submit", () => {
        if (mode === "draw") return strokes.length ? tutup({ strokes, ink }) : pesan("Draw something first.");
        if (mode === "type") return ketik.value.trim() ? tutup({ text: ketik.value.trim(), ink }) : pesan("Type something first.");
        foto ? tutup({ foto }) : pesan("Choose a photo first.");
      });
      return [tab, panes.draw, panes.type, panes.photo, dots, h("div.acts", null, lama[jenis] && h("button.plain", { type: "button", onclick: () => tutup(lama[jenis]) }, "Use the last one"), h("span.gap"), h("button.plain", { type: "button", onclick: () => tutup(null) }, "Cancel"), h("button.go", { type: "submit", "data-focus": true }, "Place it"))];
    }, ".wide");
    if (!r) return;
    lama[jenis] = r;
    const lebar = paraf ? 80 : 170, { cx, cy } = tengah(), sb = potret(); let o;
    if (r.strokes) {
      const p = r.strokes.flat(), x0 = Math.min(...p.map((q) => q[0])), y0 = Math.min(...p.map((q) => q[1])), w = Math.max(...p.map((q) => q[0])) - x0 || 1, t = Math.max(...p.map((q) => q[1])) - y0 || 1, k = Math.min(lebar / w, 80 / t, P().w * 0.4 / w), ox = cx - w * k / 2, oy = cy - t * k / 2;
      o = tambah({ t: "pen", strokes: r.strokes.map((q) => q.map(([x, y]) => [ox + (x - x0) * k, oy + (y - y0) * k])), color: r.ink, width: 1.6 });
    } else if (r.text) {
      const kurang = await mesin("unsupported", { text: r.text, font: "script" }); if (kurang.length) return pesan(`${kurang.join(" ")} can't be written in this handwriting. Draw it instead.`);
      o = tambah({ t: "text", x: 0, y: 0, text: r.text, font: "script", size: paraf ? 28 : 36, bold: false, italic: false, color: r.ink }); const b = kotak(o); if (b.w > P().w * 0.6) o.size = Math.round(o.size * P().w * 0.6 / b.w); const c = kotak(o); o.x = cx - c.w / 2; o.y = cy - c.h / 2;
    } else { const k = "g" + (++nomor); images[k] = r.foto; const w = Math.min(lebar, 90 * r.foto.w / r.foto.h), t = w * r.foto.h / r.foto.w; o = tambah({ t: "image", img: k, x: cx - w / 2, y: cy - t / 2, w, h: t }); }
    catat(sb); ganti("pilih"); pilih(o);
  }
  // white paper becomes see-through, ink stays
  async function bersihkan(file) {
    const g = await bacaGambar(file), im = new Image(); im.src = g.url; await im.decode(); const k = Math.min(1, 1200 / Math.max(g.w, g.h)), c = document.createElement("canvas"); c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k);
    const x = c.getContext("2d", { willReadFrequently: true }); x.drawImage(im, 0, 0, c.width, c.height); const d = x.getImageData(0, 0, c.width, c.height), q = d.data, hist = new Uint32Array(256); for (let i = 0; i < q.length; i += 4) hist[(q[i] * 3 + q[i + 1] * 6 + q[i + 2]) / 10 | 0]++;
    let n = 0, paper = 255; while (paper > 60 && n < q.length / 4 * 0.5) n += hist[paper--];   // the paper is the lighter half
    const hi = paper * 0.9, lo = paper * 0.62; let x0 = 1e9, y0 = 1e9, x1 = 0, y1 = 0;
    for (let i = 0; i < q.length; i += 4) { const v = (q[i] * 3 + q[i + 1] * 6 + q[i + 2]) / 10, a = Math.max(0, Math.min(1, (hi - v) / (hi - lo))); q[i + 3] = a * 255; if (a > 0.5) { const p = i / 4, X = p % c.width, Y = (p / c.width) | 0; x0 = Math.min(x0, X); x1 = Math.max(x1, X); y0 = Math.min(y0, Y); y1 = Math.max(y1, Y); } }
    if (x1 <= x0) throw Object.assign(new Error("No ink was found in that photo. Try one with better light."), { code: "none" });
    x.putImageData(d, 0, 0); const w = x1 - x0 + 9, t = y1 - y0 + 9, e = document.createElement("canvas"); e.width = w; e.height = t; e.getContext("2d").drawImage(c, x0 - 4, y0 - 4, w, t, 0, 0, w, t);
    const b = await new Promise((res) => e.toBlob(res, "image/png")); URL.revokeObjectURL(g.url); return bacaGambar(new File([b], "signature.png", { type: "image/png" }));
  }
  // quick stamps for signing
  async function cap(a) {
    let teks = null;
    if (a === "tanggal") teks = new Date().toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" });
    else if (a === "nama") teks = await dialog("Your name", (tutup, form) => { const i = h("input", { type: "text", maxlength: 80, value: lama.nama || "", "data-focus": true, "aria-label": "Your name" }); form.addEventListener("submit", () => i.value.trim() ? tutup(lama.nama = i.value.trim()) : pesan("Type your name first.")); return [i, h("div.acts", null, h("button.plain", { type: "button", onclick: () => tutup(null) }, "Cancel"), h("button.go", { type: "submit" }, "Place it"))]; });
    const sb = potret(), { cx: x, cy: y } = tengah(); let o;
    if (a === "centang") o = tambah({ t: "pen", strokes: [[[x - 6, y], [x - 1.5, y + 5], [x + 7, y - 6]]], color: "#17171a", width: 2 });
    else if (a === "silang") o = tambah({ t: "pen", strokes: [[[x - 5, y - 5], [x + 5, y + 5]], [[x + 5, y - 5], [x - 5, y + 5]]], color: "#17171a", width: 2 });
    else if (teks) { o = tambah({ t: "text", x, y, text: teks, font: "sans", size: 12, bold: false, italic: false, color: "#17171a" }); o.x -= kotak(o).w / 2; }
    if (o) { catat(sb); ganti("pilih"); pilih(o); }
  }

  /* ---- bilah sifat ---- */
  const hapusItem = (o) => { const sb = potret(); items[hal] = daftar().filter((x) => x !== o); catat(sb); pilih(null); lukis(); };
  function salinItem(o) { const sb = potret(), n = JSON.parse(JSON.stringify(o)); geser(n, JSON.parse(JSON.stringify(o)), 14, 14); tambah(n); catat(sb); lukis(); pilih(n); }
  function set(o, k, v) { if (o) { const sb = potret(); o[k] = v; catat(sb); lukis(); tampilSifat(); } }
  const pakai = (label, opsi, val, fn) => h("label.kecil-pilih", null, h("span" + (label === "Font" ? ".sr" : ""), null, label), h("select", { "aria-label": label, onchange: (e) => fn(e.target.value) }, opsi.map(([v, t]) => h("option", { value: String(v), selected: String(v) === String(val) }, t))));
  function tampilSifat() {
    const o = terpilih, t = o ? o.t : { teks: "text", stabilo: "hl", pena: "pen", bentuk: gaya.bentuk }[alat], k = [];
    const nilai = (a, g) => o ? o[a] : gaya[g];
    const simpanGaya = (a, g) => (v) => { gaya[g] = v; if (o) set(o, a, v); else tampilSifat(); };
    if (o) k.push(h("div.group", null, tombolIkon("Delete", "trash", () => hapusItem(o)), tombolIkon("Duplicate", "copy", () => salinItem(o))), o.t === "text" && tombol("Change text", "retype", () => tulis(o), ".plain"));
    if (alat === "bentuk" && !o) k.push(h("div.group", null, [["rect", "Box"], ["ellipse", "Circle"], ["line", "Line"], ["arrow", "Arrow"]].map(([b, n]) => h("button.ib", { type: "button", "aria-label": n, title: n, "aria-pressed": String(gaya.bentuk === b), onclick: () => { gaya.bentuk = b; tampilSifat(); } }, ikon(b)))));
    if (t === "text") {
      const uk = [...new Set([8, 10, 11, 12, 14, 18, 24, 36, 48, 72, nilai("size", "size")])].sort((a, b) => a - b);
      k.push(pakai("Font", Object.entries(FAMILI), nilai("font", "font"), simpanGaya("font", "font")), pakai("Size", uk.map((v) => [v, String(v)]), nilai("size", "size"), (v) => simpanGaya("size", "size")(+v)),
        h("div.group", null, h("button.ib.b", { type: "button", "aria-label": "Bold", "aria-pressed": String(!!nilai("bold", "bold")), onclick: () => simpanGaya("bold", "bold")(!nilai("bold", "bold")) }, "B"), h("button.ib.i", { type: "button", "aria-label": "Italic", "aria-pressed": String(!!nilai("italic", "italic")), onclick: () => simpanGaya("italic", "italic")(!nilai("italic", "italic")) }, "I")));
    }
    if (t === "hl") k.push(warna("Colour", nilai("color", "stabilo"), simpanGaya("color", "stabilo"), STABILO));
    else if (t && t !== "image") k.push(warna(t === "text" ? "Colour" : "Line", nilai("color", "tinta"), simpanGaya("color", "tinta"), TINTA));
    if (["pen", "rect", "ellipse", "line", "arrow"].includes(t)) k.push(pakai("Thickness", [...new Set([1, 1.6, 2, 3, 5, 8, 12, nilai("width", "tebal")])].sort((a, b) => a - b).filter((v) => v !== 1.6 || nilai("width", "tebal") === 1.6).map((v) => [v, String(v)]), nilai("width", "tebal"), (v) => simpanGaya("width", "tebal")(+v)));
    if (t === "rect" || t === "ellipse") k.push(pakai("Fill", [["", "None"], ["#ffffff", "White"], ["#ffe14a", "Yellow"], ["#cfe0ff", "Light blue"], ["#17171a", "Black"]], nilai("fill", "isi") || "", (v) => { simpanGaya("fill", "isi")(v || null); if (v) pesan("A filled shape only covers what's below it. To really remove something, use Erase or Redact PDF.", 7000); }));
    sifat.replaceChildren(...k.filter(Boolean));
    if (!(alat === "ubah" && baris[hal])) bantu.textContent = o ? "" : BANTU[alat] || "";
  }
  function ganti(a) {
    if (a === "gambar") return inpGambar.click();
    if (a === "ttd" || a === "paraf") return tandaTangan(a);
    if (["nama", "tanggal", "centang", "silang"].includes(a)) return cap(a);
    alat = a;
    if (a !== "pilih") terpilih = null;
    for (const b of bar.children) b.setAttribute("aria-pressed", String(b.dataset.alat === a));
    tampilSifat(); lukis(); tombolRiwayat();
    if ((a === "ubah" || a === "stabilo") && doc) return muatBaris();
  }

  document.addEventListener("keydown", (e) => {
    if (kerja.hidden || !el.isConnected || el.closest("[hidden]") || document.querySelector(".veil")) return;
    const ctrl = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
    if (ctrl && k === "s") { e.preventDefault(); return selesai(); }
    if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
    if (ctrl && k === "z") { e.preventDefault(); e.shiftKey ? maju() : mundur(); }
    else if (ctrl && k === "y") { e.preventDefault(); maju(); }
    else if (terpilih && (k === "delete" || k === "backspace")) { e.preventDefault(); hapusItem(terpilih); }
    else if (terpilih && k.startsWith("arrow")) { e.preventDefault(); const sb = potret(), d = e.shiftKey ? 10 : 1; geser(terpilih, JSON.parse(JSON.stringify(terpilih)), k === "arrowleft" ? -d : k === "arrowright" ? d : 0, k === "arrowup" ? -d : k === "arrowdown" ? d : 0); catat(sb); lukis(); }
    else if (k === "escape") pilih(null);
  });

  /* ---- simpan ---- */
  async function selesai() {
    await antre;
    if (teken && !Object.values(items).flat().length) return pesan("Add your signature first.");
    if (!riwayat.length) return pesan("Nothing has changed yet.");
    const o = await sibuk("Saving the PDF", () => { const pakaiImg = {}; for (const x of Object.values(items).flat()) if (x.t === "image") pakaiImg[x.img] = images[x.img].bytes; return mesin("burn", { id: doc.id, items, images: pakaiImg }); }, { stop: true });
    if (!o) return;
    akhir.replaceChildren(result(app, key, { name: `${stem(doc.name)}-${teken ? "signed" : "edited"}.pdf`, bytes: o.bytes, note: [`${count(doc.pages.length, "page")}.`, teken && "This is a drawn signature, not a certificate-based one.", doc.encrypted && "The original was locked. This copy isn't."].filter(Boolean).join(" "), back: "Keep editing", again: () => { layar("work"); tata(); }, fresh: tutup, saved: () => { kotor = false; } }));
    layar("end");
  }

  let lebarTerakhir = 0;
  const ukur = () => { if (doc && !kerja.hidden && pas && panggung.clientWidth && panggung.clientWidth !== lebarTerakhir) { lebarTerakhir = panggung.clientWidth; const z = zoom; tata(); lukis(); if (Math.abs(z - zoom) > 0.01) { clearTimeout(tundaZoom); tundaZoom = setTimeout(lukisDasar, 200); } } };
  if (typeof ResizeObserver !== "undefined") new ResizeObserver(ukur).observe(panggung);
  tombolRiwayat();
  layar("start");
  return { el, take: terima, drop: jatuh, shown: ukur, dirty: berubah };
}
