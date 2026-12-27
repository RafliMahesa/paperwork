// Engine entry point. Runs in a Web Worker, or in the page if the browser refuses workers.
import factory from "mupdf-wasm";

let engine;
export async function boot({ wasm, fonts }) {
  globalThis.__libmupdf = await factory({ wasmBinary: wasm, locateFile: (f) => f });
  engine = await import("./engine.js");
  await engine.handle("fonts", fonts);
}
export const handle = (m, a) => engine.handle(m, a);

function buffers(v, out = []) {
  if (v instanceof ArrayBuffer) out.push(v);
  else if (ArrayBuffer.isView(v)) out.push(v.buffer);
  else if (v && typeof v === "object") Object.values(v).forEach((x) => buffers(x, out));
  return out;
}

if (typeof WorkerGlobalScope !== "undefined" && self instanceof WorkerGlobalScope) {
  self.onmessage = async ({ data: { id, method, args } }) => {
    try {
      const result = method === "boot" ? await boot(args) : await handle(method, args);
      self.postMessage({ id, result }, buffers(result));
    } catch (e) {
      self.postMessage({ id, error: { code: e.code || "gagal", message: e.code ? e.message : "The PDF engine could not run in this browser.", detail: e.detail || String(e) } });
    }
  };
} else globalThis.__engine = { boot, handle };
