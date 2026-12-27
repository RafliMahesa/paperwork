// Runs three small neural networks on this device: background removal, face finding, enlarging. Same calling convention as worker.js.
import * as ort from "ort";
import { make, resize, crop } from "./pixels.js";

const nets = {};
async function boot({ wasm }) { ort.env.wasm.numThreads = 1; ort.env.wasm.proxy = false; ort.env.wasm.wasmBinary = wasm; ort.env.logLevel = "error"; }
const tensor = (im, f, bgr) => { const n = im.w * im.h, t = new Float32Array(n * 3), d = im.data; for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) t[c * n + i] = f(d[i * 4 + (bgr ? 2 - c : c)], c); return new ort.Tensor("float32", t, [1, 3, im.h, im.w]); };
const one = async (name, t) => { const s = nets[name]; return s.run({ [s.inputNames[0]]: t }); };
const tell = (v) => { if (typeof WorkerGlobalScope !== "undefined") self.postMessage({ progress: v }); };

const calls = {
  boot,
  async net({ name, bytes }) { nets[name] ??= await ort.InferenceSession.create(bytes, { executionProviders: ["wasm"], graphOptimizationLevel: "all" }); },
  async cutout({ data, w, h }) {             // how much each spot belongs to the subject, 0 to 1
    const im = resize(make(w, h, data), 320, 320), M = [0.485, 0.456, 0.406], S = [0.229, 0.224, 0.225]; let top = 1; for (let i = 0; i < im.data.length; i++) if ((i & 3) !== 3 && im.data[i] > top) top = im.data[i];
    const r = await one("cutout", tensor(im, (v, c) => (v / top - M[c]) / S[c])), m = Float32Array.from(r[nets.cutout.outputNames[0]].data); let a = 1, b = 0; for (const v of m) { if (v < a) a = v; if (v > b) b = v; } for (let i = 0; i < m.length; i++) m[i] = (m[i] - a) / (b - a || 1);
    return { mask: m, mw: 320, mh: 320, sure: b };
  },
  async faces({ data, w, h }) {              // boxes in shares of the picture
    const k = Math.min(1, 1280 / Math.max(w, h)), s = resize(make(w, h, data), w * k, h * k), W = Math.ceil(s.w / 32) * 32, H = Math.ceil(s.h / 32) * 32, p = make(W, H); for (let y = 0; y < s.h; y++) p.data.set(s.data.subarray(y * s.w * 4, (y + 1) * s.w * 4), y * W * 4);
    const r = await one("faces", tensor(p, (v) => v, true)), l = [];
    for (const st of [8, 16, 32]) { const c = r["cls_" + st].data, o = r["obj_" + st].data, b = r["bbox_" + st].data, cols = W / st; for (let i = 0; i < c.length; i++) { const q = Math.sqrt(Math.max(0, Math.min(1, c[i])) * Math.max(0, Math.min(1, o[i]))); if (q < 0.6) continue; const cx = (i % cols + b[i * 4]) * st, cy = ((i / cols | 0) + b[i * 4 + 1]) * st, bw = Math.exp(b[i * 4 + 2]) * st, bh = Math.exp(b[i * 4 + 3]) * st; l.push({ q, b: [cx - bw / 2, cy - bh / 2, cx + bw / 2, cy + bh / 2] }); } }
    l.sort((a, b) => b.q - a.q); const out = [], area = (b) => Math.max(0, b[2] - b[0]) * Math.max(0, b[3] - b[1]);
    for (const f of l) if (!out.some((g) => { const i = area([Math.max(f.b[0], g.b[0]), Math.max(f.b[1], g.b[1]), Math.min(f.b[2], g.b[2]), Math.min(f.b[3], g.b[3])]); return i / (area(f.b) + area(g.b) - i) > 0.3; })) out.push(f);
    return { boxes: out.map(({ b }) => { const x = (b[2] - b[0]) * 0.12, y = (b[3] - b[1]) * 0.12; return [(b[0] - x) / s.w, (b[1] - y * 1.6) / s.h, (b[2] + x) / s.w, (b[3] + y) / s.h].map((v) => Math.max(0, Math.min(1, v))); }) };
  },
  async enlarge({ data, w, h, rows }) {      // one strip of the picture, four times bigger; the page glues the strips
    const im = make(w, h, data), T = 144, P = 10, y0 = rows[0], y1 = rows[1], o = make(w * 4, (y1 - y0) * 4);
    for (let x = 0; x < w; x += T) {
      const xa = Math.max(0, x - P), xb = Math.min(w, x + T + P), ya = Math.max(0, y0 - P), yb = Math.min(h, y1 + P), c = crop(im, xa, ya, xb - xa, yb - ya), r = (await one("upscale", tensor(c, (v) => v / 255))).out, W = c.w * 4, n = W * c.h * 4, d = r.data, tw = (Math.min(w, x + T) - x) * 4;
      for (let y = 0; y < o.h; y++) for (let i = 0; i < tw; i++) { const q = (y + (y0 - ya) * 4) * W + i + (x - xa) * 4, z = (y * o.w + x * 4 + i) * 4; o.data[z] = d[q] * 255; o.data[z + 1] = d[q + n] * 255; o.data[z + 2] = d[q + 2 * n] * 255; o.data[z + 3] = 255; }
      tell((tw / 4) * (y1 - y0));
    }
    return { data: o.data, w: o.w, h: o.h };
  },
};
if (typeof WorkerGlobalScope !== "undefined" && self instanceof WorkerGlobalScope) {
  self.onmessage = async ({ data: { id, method, args } }) => { try { const result = await calls[method](args); self.postMessage({ id, result }, result?.data ? [result.data.buffer] : []); } catch (e) { const mem = /memory|allocation/i.test(String(e)); self.postMessage({ id, error: { code: mem ? "memory" : "ai", message: mem ? "This picture is too big for this device." : "This tool couldn't run in this browser.", detail: String(e) } }); } };
} else globalThis.__ai = { boot, handle: async (m, a) => calls[m](a) };
