// Builds Paperwork: a web folder, a website for Vercel and one offline HTML file.
// Use: node tools/build.mjs <node_modules> <fonts folder> <art folder> [output folder]
import fs from "node:fs"; import path from "node:path"; import { createRequire } from "node:module"; import { gzipSync, gunzipSync } from "node:zlib";
const root = path.resolve(import.meta.dirname, ".."), [nm, fontDir, artDir, outDir = path.join(root, "out")] = process.argv.slice(2).map((p) => path.resolve(p));
const esbuild = createRequire(nm + "/")("esbuild"), src = (f) => path.join(root, "src", f), read = (f) => fs.readFileSync(f), N = (f) => path.join(nm, f);

// mupdf.js waits for its WASM at the top level; here worker.js has already prepared it.
const patch = { name: "patch", setup(b) {
  b.onResolve({ filter: /^mupdf$/ }, () => ({ path: N("mupdf/dist/mupdf.js") }));
  b.onResolve({ filter: /^mupdf-wasm$/ }, () => ({ path: N("mupdf/dist/mupdf-wasm.js") }));
  b.onResolve({ filter: /^fflate$/ }, () => ({ path: N("fflate/esm/browser.js") }));
  b.onResolve({ filter: /^tesseract-core$/ }, () => ({ path: N("tesseract.js-core/tesseract-core-simd-lstm.js") }));
  for (const [k, f] of [["gifenc", "gifenc/dist/gifenc.esm.js"], ["omggif", "omggif/omggif.js"], ["libheif-bundle", "libheif-js/libheif-wasm/libheif.js"], ["wasm-feature-detect", "wasm-feature-detect/dist/esm/index.js"], ["ort", "onnxruntime-web/dist/ort.wasm.bundle.min.mjs"]]) b.onResolve({ filter: new RegExp(`^${k}$`) }, () => ({ path: N(f) }));
  b.onResolve({ filter: /^@jsquash\// }, (a) => ({ path: N(a.path) }));
  b.onLoad({ filter: /dist[\\/]mupdf\.js$/ }, (a) => {
    let s = fs.readFileSync(a.path, "utf8"); const swap = (x, y) => { if (!s.includes(x)) throw new Error("mupdf.js changed: " + x); s = s.replace(x, y); };
    swap('import libmupdf_wasm from "./mupdf-wasm.js";', ""); swap('node_fs = await import("node:fs");', ";"); swap('await libmupdf_wasm(globalThis["$libmupdf_wasm_Module"])', "globalThis.__libmupdf");
    return { contents: s, loader: "js" };
  });
} };
const bundle = async (f, minify, own = {}) => (await esbuild.build({ ...own, entryPoints: [src(f)], bundle: true, write: false, format: "iife", platform: "browser", target: ["chrome111", "safari16.4", "firefox114"], minify, charset: "utf8", external: ["module", "fs", "path", "crypto", "worker_threads", "node:*"], plugins: [patch], logLevel: "error", logOverride: { "empty-import-meta": "silent" } })).outputFiles[0].text;

const here = { define: { "import.meta.url": '"https://local.invalid/"' } };       // these engines get their WASM handed over, never from an address
const [engine, ocr, app, img, ai] = await Promise.all([bundle("worker.js", true), bundle("ocr.js", true), bundle("app.js", false), bundle("img.js", true, here), bundle("ai.js", true, here)]);
// the picture codecs travel as one file: a small index, then the WASM files one after another
const codecs = (() => { const J = "@jsquash/", l = { jpgDec: J + "jpeg/codec/dec/mozjpeg_dec.wasm", jpgEnc: J + "jpeg/codec/enc/mozjpeg_enc.wasm", webpDec: J + "webp/codec/dec/webp_dec.wasm", webpEnc: J + "webp/codec/enc/webp_enc_simd.wasm", pngDec: J + "png/codec/pkg/squoosh_png_bg.wasm" }, at = {}, parts = []; let p = 0; for (const k in l) { const b = read(N(l[k])); at[k] = [p, b.length]; p += b.length; parts.push(b); } const head = Buffer.from(JSON.stringify(at)), n = Buffer.alloc(4); n.writeUInt32LE(head.length); return Buffer.concat([n, head, ...parts]); })();
const net = (f) => read(path.join(root, "models", f + ".onnx"));
const fonts = Object.fromEntries(fs.readdirSync(fontDir).filter((f) => f.endsWith(".ttf")).map((f) => [f.slice(0, -4), read(path.join(fontDir, f)).toString("base64")]));
const css = fs.readFileSync(src("style.css"), "utf8").replace("%FONT%", `data:font/woff2;base64,${read(N("@fontsource-variable/schibsted-grotesk/files/schibsted-grotesk-latin-wght-normal.woff2")).toString("base64")}`).replace("%POSTER%", `data:font/woff2;base64,${read(N("@fontsource/anton/files/anton-latin-400-normal.woff2")).toString("base64")}`);
const data = (l) => gunzipSync(read(N(`@tesseract.js-data/${l}/4.0.0_best_int/${l}.traineddata.gz`)));
const files = { "engine.js": Buffer.from(engine), "mupdf.wasm": read(N("mupdf/dist/mupdf-wasm.wasm")), "fonts.json": Buffer.from(JSON.stringify(fonts)), "ocr.js": Buffer.from(ocr), "ocr.wasm": read(N("tesseract.js-core/tesseract-core-simd-lstm.wasm")), "ocr-eng.bin": data("eng"), "ocr-ind.bin": data("ind"),
  "img.js": Buffer.from(img), "codecs.bin": codecs, "heif.wasm": read(N("libheif-js/libheif-wasm/libheif.wasm")), "ai.js": Buffer.from(ai), "ort.wasm": read(N("onnxruntime-web/dist/ort-wasm-simd-threaded.wasm")), "cutout.bin": net("cutout"), "faces.bin": net("faces"), "upscale.bin": net("upscale") };
const pics = Object.fromEntries(fs.readdirSync(artDir).filter((f) => f.endsWith(".webp")).map((f) => [f.slice(0, -5), read(path.join(artDir, f))]));
const safe = (s) => s.replace(/<\/script/gi, "<\\/script").replace(/<!--/g, "<\\!--"), html = fs.readFileSync(src("index.html"), "utf8"), fill = (o) => html.replace(/%(CSS|APP|DATA|FOOT|HEROMOB|HERO)%/g, (_, k) => o[k]);
const sizes = `<script>window.SIZES=${JSON.stringify(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, v.length])))}</script>`, uri = (k) => `data:image/webp;base64,${pics[k].toString("base64")}`;

fs.mkdirSync(path.join(outDir, "web", "art"), { recursive: true });
// 1) web folder
for (const [k, v] of Object.entries(files)) fs.writeFileSync(path.join(outDir, "web", k), v);
for (const [k, v] of Object.entries(pics)) fs.writeFileSync(path.join(outDir, "web", "art", k + ".webp"), v);
fs.writeFileSync(path.join(outDir, "web", "app.js"), app);
fs.writeFileSync(path.join(outDir, "web", "index.html"), fill({ CSS: css, APP: '<script src="app.js"></script>', DATA: sizes, HERO: "art/hero.webp", HEROMOB: "art/hero-phone.webp", FOOT: "Your files are handled on this device and aren't uploaded. The only exceptions are Summarize PDF and Translate PDF, which send the text to Claude through your own account." }));
// 2) the public website for Vercel: no Claude tools, plus icons, licences and its own source code
const site = path.join(outDir, "vercel"), extra = path.join(root, "vercel"), { zipSync } = createRequire(nm + "/")("fflate");
fs.rmSync(site, { recursive: true, force: true }); fs.cpSync(path.join(outDir, "web"), site, { recursive: true });
for (const f of ["vercel.json", "favicon.png", "apple-touch-icon.png", "licenses.txt", "CARA-DEPLOY.md"]) fs.copyFileSync(path.join(extra, f), path.join(site, f));
fs.writeFileSync(path.join(site, ".vercelignore"), "CARA-DEPLOY.md\n");
const page = fill({ CSS: css, APP: '<script src="app.js"></script>', DATA: sizes, HERO: "art/hero.webp", HEROMOB: "art/hero-phone.webp", FOOT: 'Your files are handled on this device and aren\'t uploaded. Paperwork is free software: <a href="source.zip" download>source code</a>, <a href="licenses.txt">licences</a>.' });
const metaNew = '<meta name="description" content="Edit, merge, split, compress, sign and convert PDFs and images. Everything runs in your browser and your files aren\'t uploaded.">\n<link rel="icon" type="image/png" href="favicon.png">\n<link rel="apple-touch-icon" href="apple-touch-icon.png">';
const swapped = page.replace(/<meta name="claude:search"[^>]*>/, () => metaNew); if (swapped === page) throw new Error("index.html changed: no claude:search line");
fs.writeFileSync(path.join(site, "index.html"), swapped);
const tree = {}, put = (dir, at, ok = () => true) => { for (const e of fs.readdirSync(dir, { withFileTypes: true }).sort((x, y) => (x.name < y.name ? -1 : 1))) { if (e.name.startsWith(".") || e.name === "__pycache__") continue; const p = path.join(dir, e.name); if (e.isDirectory()) put(p, `${at}/${e.name}`, ok); else if (ok(e.name)) tree[`paperwork-source/${at}/${e.name}`] = [read(p), { mtime: new Date(2026, 11, 26) }]; } };
put(path.join(root, "src"), "src"); put(path.join(root, "tools"), "tools"); put(extra, "vercel"); put(path.join(root, "models"), "models"); put(artDir, "art"); put(fontDir, "fonts", (f) => f.endsWith(".ttf"));
tree["paperwork-source/package.json"] = [read(path.join(root, "package.json")), { mtime: new Date(2026, 11, 26) }]; tree["paperwork-source/README.md"] = [read(path.join(extra, "SOURCE.md")), { mtime: new Date(2026, 11, 26) }];
fs.writeFileSync(path.join(site, "source.zip"), zipSync(tree, { level: 9 }));
// 3) one offline file; the turning pictures are kept too
const inline = Object.entries(files).map(([k, v]) => `<script type="text/plain" data-file="${k}">${gzipSync(v, { level: 9 }).toString("base64")}</script>`).join("\n");
const art = `<script>window.ART={${Object.keys(pics).filter((k) => !k.startsWith("hero")).map((k) => `${JSON.stringify(k)}:"${uri(k)}"`).join(",")}}</script>`;
fs.writeFileSync(path.join(outDir, "paperwork.html"), fill({ CSS: css, APP: `<script>\n${safe(app)}</script>`, DATA: `${sizes}\n${art}\n${inline}`, HERO: uri("hero"), HEROMOB: uri("hero-phone"), FOOT: "Everything runs on this device, even without internet. Your files aren't uploaded." }));
for (const f of ["paperwork.html", ...["index.html", "app.js", ...Object.keys(files)].map((x) => "web/" + x)]) console.log(f, (fs.statSync(path.join(outDir, f)).size / 1024).toFixed(0) + " KB");
