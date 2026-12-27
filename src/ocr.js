// Reads text in pictures with Tesseract. Same calling convention as worker.js.
import factory from "tesseract-core";

let core, api, now = "";
async function boot({ wasm }) { core = await factory({ wasmBinary: wasm, locateFile: (f) => f, print() {}, printErr() {}, TesseractProgress: (p) => { if (typeof WorkerGlobalScope !== "undefined") self.postMessage({ progress: p }); } }); }
const calls = {
  boot,
  lang({ name, data }) { core.FS.writeFile(`/${name}.traineddata`, new Uint8Array(data)); },
  read({ png, dpi, langs }) {
    if (now !== langs) { api?.End(); api = new core.TessBaseAPI(); if (api.Init(null, langs, 1) !== 0) throw new Error("language data"); now = langs; }
    core.FS.writeFile("/input", png);
    if (api.SetImageFile(1, 0) === 1) throw new Error("picture");
    api.SetSourceResolution?.(dpi);
    api.Recognize(null);
    const k = 72 / dpi, out = []; let line = null, base = 0;
    for (const row of api.GetTSVText(0).split("\n")) {
      const f = row.split("\t"), lv = +f[0], x = f[6] * k, y = f[7] * k, b = [x, y, x + f[8] * k, y + f[9] * k];
      if (lv === 4) { line = b; base = b[3] - (b[3] - b[1]) * 0.2; }
      if (lv === 5 && f[11]?.trim() && +f[10] > 25) out.push({ t: f[11].trim(), b, line, base, conf: +f[10] });
    }
    api.Clear?.();
    return out;
  },
};
if (typeof WorkerGlobalScope !== "undefined" && self instanceof WorkerGlobalScope) {
  self.onmessage = async ({ data: { id, method, args } }) => {
    try { self.postMessage({ id, result: await calls[method](args) }); } catch (e) { self.postMessage({ id, error: { code: "ocr", message: "The text reader could not run in this browser.", detail: String(e) } }); }
  };
} else globalThis.__ocr = { boot, handle: async (m, a) => calls[m](a) };
