// Picture maths on plain RGBA pixels: { data, w, h }. No browser needed, so it runs in the worker, in the page and in tests.
export const make = (w, h, data) => ({ w, h, data: data || new Uint8ClampedArray(w * h * 4) });
const lim = (v, a, b) => (v < a ? a : v > b ? b : v);
export function hasAlpha(im) { const d = im.data; for (let i = 3; i < d.length; i += 4) if (d[i] !== 255) return true; return false; }
export const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

/* ---------- size ---------- */

function weights(from, to) {          // Lanczos, widened when shrinking so nothing flickers
  const k = to / from, f = Math.max(1, 1 / k), r = 3 * f, n = Math.ceil(r * 2) + 1, idx = new Int32Array(to), len = new Int32Array(to), w = new Float32Array(to * n);
  const L = (x) => { x = Math.abs(x); if (x < 1e-6) return 1; if (x >= 3) return 0; const p = Math.PI * x; return 3 * Math.sin(p) * Math.sin(p / 3) / (p * p); };
  for (let i = 0; i < to; i++) {
    const c = (i + 0.5) / k - 0.5, a = Math.max(0, Math.ceil(c - r)), b = Math.min(from - 1, Math.floor(c + r)); let s = 0;
    idx[i] = a; len[i] = b - a + 1; for (let j = a; j <= b; j++) s += w[i * n + j - a] = L((j - c) / f);
    for (let j = 0; j < len[i]; j++) w[i * n + j] /= s;
  }
  return { idx, len, w, n };
}
export function resize(im, W, H) {
  W = Math.max(1, Math.round(W)); H = Math.max(1, Math.round(H)); if (W === im.w && H === im.h) return im;
  const { w, h, data: s } = im, al = hasAlpha(im), X = weights(w, W), Y = weights(h, H), t = new Float32Array(W * h * 4), out = make(W, H), o = out.data;
  for (let y = 0; y < h; y++) for (let x = 0; x < W; x++) {
    let r = 0, g = 0, b = 0, a = 0, p = (y * w + X.idx[x]) * 4, q = x * X.n;
    if (al) for (let j = X.len[x]; j--; p += 4) { const A = s[p + 3] * X.w[q++]; r += s[p] * A; g += s[p + 1] * A; b += s[p + 2] * A; a += A; }
    else { for (let j = X.len[x]; j--; p += 4) { const k = X.w[q++]; r += s[p] * k; g += s[p + 1] * k; b += s[p + 2] * k; } a = 255; }
    const z = (y * W + x) * 4; t[z] = r; t[z + 1] = g; t[z + 2] = b; t[z + 3] = a;
  }
  const row = new Float32Array(W * 4);
  for (let y = 0; y < H; y++) {
    row.fill(0); const q = y * Y.n; for (let j = 0; j < Y.len[y]; j++) { const k = Y.w[q + j], p = (Y.idx[y] + j) * W * 4; for (let i = 0; i < row.length; i++) row[i] += t[p + i] * k; }
    const z = y * W * 4; if (al) for (let i = 0; i < row.length; i += 4) { const A = row[i + 3]; if (A > 0.4) { o[z + i] = row[i] / A; o[z + i + 1] = row[i + 1] / A; o[z + i + 2] = row[i + 2] / A; o[z + i + 3] = A; } }
    else for (let i = 0; i < row.length; i += 4) { o[z + i] = row[i]; o[z + i + 1] = row[i + 1]; o[z + i + 2] = row[i + 2]; o[z + i + 3] = 255; }
  }
  return out;
}
export function fitIn(im, max) { const k = max / Math.max(im.w, im.h); return k >= 1 ? im : resize(im, im.w * k, im.h * k); }

/* ---------- crop, turn, straighten ---------- */

export function crop(im, x, y, w, h) {
  x = lim(Math.round(x), 0, im.w - 1); y = lim(Math.round(y), 0, im.h - 1); w = lim(Math.round(w), 1, im.w - x); h = lim(Math.round(h), 1, im.h - y);
  const o = make(w, h); for (let i = 0; i < h; i++) o.data.set(im.data.subarray(((y + i) * im.w + x) * 4, ((y + i) * im.w + x + w) * 4), i * w * 4); return o;
}
export function turn(im, deg, mirror) {      // quarter turns clockwise, then an optional mirror ("h" or "v")
  deg = ((Math.round(deg / 90) * 90) % 360 + 360) % 360; if (!deg && !mirror) return im;
  const { w, h } = im, s = new Uint32Array(im.data.buffer, im.data.byteOffset, w * h), W = deg % 180 ? h : w, H = deg % 180 ? w : h, o = make(W, H), d = new Uint32Array(o.data.buffer);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const X = mirror === "h" ? W - 1 - x : x, Y = mirror === "v" ? H - 1 - y : y;
    d[y * W + x] = s[deg === 0 ? Y * w + X : deg === 90 ? (h - 1 - X) * w + Y : deg === 180 ? (h - 1 - Y) * w + w - 1 - X : X * w + w - 1 - Y];
  }
  return o;
}
export function exif(im, n) { return n === 2 ? turn(im, 0, "h") : n === 3 ? turn(im, 180) : n === 4 ? turn(im, 0, "v") : n === 5 ? turn(im, 90, "h") : n === 6 ? turn(im, 90) : n === 7 ? turn(im, 270, "h") : n === 8 ? turn(im, 270) : im; }
export function straighten(im, deg) {        // small tilt; zooms in just enough that no empty corner shows
  if (Math.abs(deg) < 0.05) return im;
  const { w, h, data: s } = im, a = deg * Math.PI / 180, c = Math.cos(a), n = Math.sin(a), z = 1 / Math.max(c + Math.abs(n) * h / w, c + Math.abs(n) * w / h), o = make(w, h), d = o.data, al = hasAlpha(im);
  for (let y = 0, p = 0; y < h; y++) for (let x = 0; x < w; x++, p += 4) {
    const u = (x + 0.5 - w / 2) * z, v = (y + 0.5 - h / 2) * z, X = lim(u * c + v * n + w / 2 - 0.5, 0, w - 1.001), Y = lim(-u * n + v * c + h / 2 - 0.5, 0, h - 1.001), x0 = X | 0, y0 = Y | 0, fx = X - x0, fy = Y - y0, i = (y0 * w + x0) * 4, j = i + (h > 1 ? w * 4 : 0), e = w > 1 ? 4 : 0;
    const A = (1 - fx) * (1 - fy), B = fx * (1 - fy), C = (1 - fx) * fy, D = fx * fy;
    for (let k = 0; k < 3; k++) d[p + k] = s[i + k] * A + s[i + e + k] * B + s[j + k] * C + s[j + e + k] * D;
    d[p + 3] = al ? s[i + 3] * A + s[i + e + 3] * B + s[j + 3] * C + s[j + e + 3] * D : 255;
  }
  return o;
}

/* ---------- finding a sheet of paper ---------- */

// Corners of the sheet in shares of the photo, clockwise from top left, or null when it isn't clearly there.
export function paperCorners(im) {
  const g = fitIn(im, 320), { w, h, data: d } = g, n = w * h, v = new Uint8Array(n), hist = new Uint32Array(256);
  for (let i = 0; i < n; i++) hist[v[i] = Math.min(d[i * 4], d[i * 4 + 1], d[i * 4 + 2])]++;        // paper is bright in every colour, wood isn't
  let sum = 0, low = 0, lowN = 0, best = 0, cut = 0; for (let i = 0; i < 256; i++) sum += i * hist[i];
  for (let i = 0; i < 255; i++) { lowN += hist[i]; low += i * hist[i]; if (!lowN || lowN === n) continue; const m = low / lowN - (sum - low) / (n - lowN), q = lowN * (n - lowN) * m * m; if (q > best) { best = q; cut = i; } }
  const seen = new Uint8Array(n), todo = new Int32Array(n); let sheet = null;
  for (let s = 0; s < n; s++) {
    if (seen[s] || v[s] <= cut) continue; let a = 0, z = 1; todo[0] = s; seen[s] = 1; const c = [[1e9], [-1e9], [-1e9], [1e9]];
    while (a < z) {
      const i = todo[a++], x = i % w, y = (i / w) | 0; if (x + y < c[0][0]) c[0] = [x + y, x, y]; if (x - y > c[1][0]) c[1] = [x - y, x, y]; if (x + y > c[2][0]) c[2] = [x + y, x, y]; if (x - y < c[3][0]) c[3] = [x - y, x, y];
      for (const [q, ok] of [[i - 1, x > 0], [i + 1, x < w - 1], [i - w, y > 0], [i + w, y < h - 1]]) if (ok && !seen[q] && v[q] > cut) { seen[q] = 1; todo[z++] = q; }
    }
    if (!sheet || z > sheet.size) sheet = { size: z, c: c.map((q) => [q[1], q[2]]), px: todo.slice(0, z) };
  }
  if (!sheet) return null;
  const c = sheet.c, area = Math.abs(c.reduce((t, p, i) => { const q = c[(i + 1) % 4]; return t + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;
  const out = sheet.px.reduce((t, i) => t + (c.some(([ax, ay], k) => { const [bx, by] = c[(k + 1) % 4], l = Math.hypot(bx - ax, by - ay) || 1; return ((bx - ax) * (((i / w) | 0) - ay) - (by - ay) * (i % w - ax)) / l < -2.5; }) ? 1 : 0), 0);
  if (area < n * 0.12 || area > n * 0.94 || out > sheet.size * 0.03 || sheet.size < area * 0.6) return null;
  return c.map(([x, y]) => [x / (w - 1), y / (h - 1)]);
}

/* ---------- blur and mosaic ---------- */

function boxPass(s, d, w, h, r, ch) {        // one direction, then transposed by the caller
  const n = 2 * r + 1;
  for (let y = 0; y < h; y++) for (let c = 0; c < ch; c++) {
    const at = (x) => s[(y * w + lim(x, 0, w - 1)) * ch + c]; let sum = 0; for (let i = -r; i <= r; i++) sum += at(i);
    for (let x = 0; x < w; x++) { d[(x * h + y) * ch + c] = sum / n; sum += at(x + r + 1) - at(x - r); }
  }
}
export function smooth(src, w, h, radius, ch = 4) {   // three box blurs look like a soft Gaussian
  const r = Math.max(1, Math.round(radius / 1.7)); let a = Float32Array.from(src), b = new Float32Array(a.length);
  for (let i = 0; i < 3; i++) { boxPass(a, b, w, h, Math.min(r, w), ch); boxPass(b, a, h, w, Math.min(r, h), ch); }
  return a;
}
export function blur(im, radius) {
  if (radius < 0.5) return im; const al = hasAlpha(im); let s = im.data;
  if (al) { s = Float32Array.from(s); for (let i = 0; i < s.length; i += 4) { const a = s[i + 3] / 255; s[i] *= a; s[i + 1] *= a; s[i + 2] *= a; } }
  const f = smooth(s, im.w, im.h, radius), o = make(im.w, im.h), d = o.data;
  if (al) for (let i = 0; i < d.length; i += 4) { const a = f[i + 3] / 255 || 1; d[i] = f[i] / a; d[i + 1] = f[i + 1] / a; d[i + 2] = f[i + 2] / a; d[i + 3] = f[i + 3]; } else d.set(f);
  return o;
}
export function mosaic(im, size) {
  const { w, h, data: s } = im, o = make(w, h), d = o.data; size = Math.max(2, Math.round(size));
  for (let y = 0; y < h; y += size) for (let x = 0; x < w; x += size) {
    let r = 0, g = 0, b = 0, a = 0, n = 0; const X = Math.min(w, x + size), Y = Math.min(h, y + size);
    for (let j = y; j < Y; j++) for (let i = x; i < X; i++) { const p = (j * w + i) * 4; r += s[p]; g += s[p + 1]; b += s[p + 2]; a += s[p + 3]; n++; }
    for (let j = y; j < Y; j++) for (let i = x; i < X; i++) { const p = (j * w + i) * 4; d[p] = r / n; d[p + 1] = g / n; d[p + 2] = b / n; d[p + 3] = a / n; }
  }
  return o;
}
// Hides areas: boxes are [x0, y0, x1, y1] in shares of the picture (0 to 1).
export function hide(im, boxes, { mode = "blur", strength = 1, round = false } = {}) {
  const o = make(im.w, im.h, new Uint8ClampedArray(im.data));
  for (const b of boxes) {
    const x = Math.floor(lim(b[0], 0, 1) * im.w), y = Math.floor(lim(b[1], 0, 1) * im.h), w = Math.ceil(lim(b[2], 0, 1) * im.w) - x, h = Math.ceil(lim(b[3], 0, 1) * im.h) - y; if (w < 1 || h < 1) continue;
    const c = crop(o, x, y, w, h), m = Math.max(w, h); let q;
    if (mode === "solid") { q = make(w, h); for (let i = 0; i < q.data.length; i += 4) { q.data[i] = q.data[i + 1] = q.data[i + 2] = 20; q.data[i + 3] = 255; } }
    else { q = mosaic(c, Math.max(4, m / (mode === "pixel" ? 9 / strength : 14 / strength))); if (mode === "blur") q = blur(q, Math.max(3, m * 0.09 * strength)); }   // blocks first, so a blur can't be undone
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { if (round) { const u = (i + 0.5) / w * 2 - 1, v = (j + 0.5) / h * 2 - 1; if (u * u + v * v > 1) continue; } const p = ((y + j) * im.w + x + i) * 4, z = (j * w + i) * 4; for (let k = 0; k < 4; k++) o.data[p + k] = q.data[z + k]; }
  }
  return o;
}

/* ---------- light and colour ---------- */

// Every value runs from -100 to 100, or 0 to 100 for blur, sharpen, fade, vignette and grain.
export const LOOKS = {
  none: {}, vivid: { saturation: 38, contrast: 16, brightness: 3 }, warm: { warmth: 34, saturation: 8, brightness: 3 }, cool: { warmth: -34, contrast: 6 }, film: { contrast: -10, fade: 26, warmth: 12, saturation: -14, grain: 22 },
  mono: { saturation: -100, contrast: 8 }, noir: { saturation: -100, contrast: 46, vignette: 45 }, sepia: { saturation: -100, tone: [1.09, 0.98, 0.78], contrast: 4 }, soft: { contrast: -18, brightness: 9, saturation: -8 }, dusk: { tone: [1.08, 0.93, 1.08], contrast: 10, vignette: 30 }, bleach: { saturation: -48, contrast: 34, brightness: 5 },
};
export function mix(look, amount, own) { const o = {}, a = amount / 100; for (const [k, v] of Object.entries(LOOKS[look] || {})) o[k] = Array.isArray(v) ? v.map((x) => 1 + (x - 1) * a) : v * a; for (const k in own) if (own[k]) o[k] = typeof own[k] === "number" ? lim((o[k] || 0) + own[k], -100, 100) : own[k]; return o; }
export function adjust(im, a) {
  const { brightness = 0, contrast = 0, saturation = 0, warmth = 0, fade = 0, shadows = 0, highlights = 0, vignette = 0, grain = 0, sharpen = 0, tone } = a; let o = im;
  if (a.blur) o = blur(o, a.blur / 100 * Math.max(im.w, im.h) * 0.02);
  if (sharpen) { const b = blur(o, Math.max(1, Math.max(im.w, im.h) / 1100)), d = make(im.w, im.h), k = sharpen / 100 * 1.6; for (let i = 0; i < d.data.length; i++) d.data[i] = (i & 3) === 3 ? o.data[i] : o.data[i] + (o.data[i] - b.data[i]) * k; o = d; }
  const colour = brightness || contrast || saturation || warmth || fade || shadows || highlights || tone; if (!colour && !vignette && !grain) return o;
  const d = o === im ? make(im.w, im.h, new Uint8ClampedArray(im.data)) : o, p = d.data, T = [0, 1, 2].map((c) => {
    const l = new Float32Array(256), wm = warmth / 100, g = [1 + wm * 0.17, 1 + wm * 0.02, 1 - wm * 0.2][c] * (tone ? tone[c] : 1), k = contrast >= 0 ? 1 + contrast / 100 * 1.1 : 1 + contrast / 100 * 0.7;
    for (let i = 0; i < 256; i++) { let v = i / 255; v = Math.pow(v, Math.pow(2, -brightness / 100 * 1.15)); v += shadows / 100 * 0.38 * v * Math.pow(1 - v, 3) * 3.2 + highlights / 100 * 0.38 * (1 - v) * Math.pow(v, 3) * 3.2; v = (v - 0.5) * k + 0.5; v *= g; v = v * (1 - fade / 100 * 0.3) + fade / 100 * 0.15; l[i] = lim(v, 0, 1) * 255; }
    return l;
  }), s = saturation >= 0 ? 1 + saturation / 100 * 1.1 : 1 + saturation / 100, { w, h } = d;
  let seed = 7; const V = vignette / 100 * 0.85, G = grain / 100 * 46;
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) {
    let r = p[i], g = p[i + 1], b = p[i + 2]; if (s !== 1) { const m = r * 0.299 + g * 0.587 + b * 0.114; r = lim(m + (r - m) * s, 0, 255); g = lim(m + (g - m) * s, 0, 255); b = lim(m + (b - m) * s, 0, 255); }
    if (colour) { r = T[0][r | 0]; g = T[1][g | 0]; b = T[2][b | 0]; }
    if (V) { const u = (x / w - 0.5) * 2, v = (y / h - 0.5) * 2, q = lim((u * u + v * v - 0.35) / 1.65, 0, 1), k = 1 - V * q * (2 - q) ; r *= k; g *= k; b *= k; }
    if (G) { seed = (seed * 1103515245 + 12345) & 0x7fffffff; const n = (seed / 0x7fffffff - 0.5) * G; r += n; g += n; b += n; }
    p[i] = r; p[i + 1] = g; p[i + 2] = b;
  }
  return d;
}

/* ---------- layers ---------- */

export function flatten(im, hex = "#ffffff") { if (!hasAlpha(im)) return im; const c = rgb(hex), o = make(im.w, im.h), s = im.data, d = o.data; for (let i = 0; i < d.length; i += 4) { const a = s[i + 3] / 255; d[i] = s[i] * a + c[0] * (1 - a); d[i + 1] = s[i + 1] * a + c[1] * (1 - a); d[i + 2] = s[i + 2] * a + c[2] * (1 - a); d[i + 3] = 255; } return o; }
export function over(im, top, x = 0, y = 0, alpha = 1) {       // changes im
  x = Math.round(x); y = Math.round(y); const s = top.data, d = im.data;
  for (let j = Math.max(0, -y); j < top.h && y + j < im.h; j++) for (let i = Math.max(0, -x); i < top.w && x + i < im.w; i++) {
    const p = (j * top.w + i) * 4, a = s[p + 3] / 255 * alpha; if (!a) continue; const q = ((y + j) * im.w + x + i) * 4, b = d[q + 3] / 255 * (1 - a), t = a + b;
    d[q] = (s[p] * a + d[q] * b) / t; d[q + 1] = (s[p + 1] * a + d[q + 1] * b) / t; d[q + 2] = (s[p + 2] * a + d[q + 2] * b) / t; d[q + 3] = t * 255;
  }
  return im;
}
export function border(im, { size, color = "#ffffff", bottom = size, round = 0 }) {      // sizes in shares of the short side
  const m = Math.min(im.w, im.h), s = Math.round(size * m), b = Math.round(bottom * m), c = rgb(color), o = make(im.w + s * 2, im.h + s + b); for (let i = 0; i < o.data.length; i += 4) { o.data[i] = c[0]; o.data[i + 1] = c[1]; o.data[i + 2] = c[2]; o.data[i + 3] = 255; }
  over(o, round ? corners(im, round) : im, s, s); return o;
}
export function corners(im, share) {
  const r = share * Math.min(im.w, im.h), o = make(im.w, im.h, new Uint8ClampedArray(im.data)); if (r < 1) return o;
  for (let y = 0; y < Math.ceil(r); y++) for (let x = 0; x < Math.ceil(r); x++) { const k = lim(r - Math.hypot(r - x - 0.5, r - y - 0.5) + 0.5, 0, 1); if (k < 1) for (const [X, Y] of [[x, y], [im.w - 1 - x, y], [x, im.h - 1 - y], [im.w - 1 - x, im.h - 1 - y]]) o.data[(Y * im.w + X) * 4 + 3] = im.data[(Y * im.w + X) * 4 + 3] * k; }
  return o;
}
// A stamp (text or logo already drawn as pixels) in one of nine spots, or repeated over everything.
export function stamp(im, st, { pos = "bottom-right", alpha = 0.5, scale = 0.3, angle = 0, tile = false }) {
  const o = make(im.w, im.h, new Uint8ClampedArray(im.data)); let k = scale * im.w / st.w; if (st.h * k > im.h * 0.9) k = im.h * 0.9 / st.h; let s = resize(st, Math.max(2, st.w * k), Math.max(2, st.h * k));
  if (angle) s = spin(s, angle); const gap = Math.min(im.w, im.h) * 0.035;
  if (tile) { const dx = s.w * 1.25 + gap, dy = s.h * 1.35 + gap; for (let y = -dy / 2, r = 0; y < im.h; y += dy, r++) for (let x = r % 2 ? -dx / 2 : 0; x < im.w; x += dx) over(o, s, x, y, alpha); return o; }
  const [v, hz = "center"] = pos === "center" ? ["center"] : pos.split("-"), x = hz === "left" ? gap : hz === "right" ? im.w - s.w - gap : (im.w - s.w) / 2, y = v === "top" ? gap : v === "bottom" ? im.h - s.h - gap : (im.h - s.h) / 2;
  return over(o, s, x, y, alpha);
}
export function spin(im, deg) {              // free turn on a see-through canvas that grows to fit
  const a = deg * Math.PI / 180, c = Math.cos(a), n = Math.sin(a), W = Math.ceil(Math.abs(im.w * c) + Math.abs(im.h * n)), H = Math.ceil(Math.abs(im.w * n) + Math.abs(im.h * c)), o = make(W, H), s = im.data, d = o.data;
  for (let y = 0, p = 0; y < H; y++) for (let x = 0; x < W; x++, p += 4) {
    const u = x + 0.5 - W / 2, v = y + 0.5 - H / 2, X = u * c + v * n + im.w / 2 - 0.5, Y = -u * n + v * c + im.h / 2 - 0.5, x0 = Math.floor(X), y0 = Math.floor(Y), fx = X - x0, fy = Y - y0; let r = 0, g = 0, b = 0, A = 0;
    for (const [i, j, k] of [[x0, y0, (1 - fx) * (1 - fy)], [x0 + 1, y0, fx * (1 - fy)], [x0, y0 + 1, (1 - fx) * fy], [x0 + 1, y0 + 1, fx * fy]]) if (i >= 0 && j >= 0 && i < im.w && j < im.h) { const q = (j * im.w + i) * 4, z = s[q + 3] * k; r += s[q] * z; g += s[q + 1] * z; b += s[q + 2] * z; A += z; }
    if (A > 0.4) { d[p] = r / A; d[p + 1] = g / A; d[p + 2] = b / A; d[p + 3] = A; }
  }
  return o;
}

/* ---------- cutting out the background ---------- */

// Fits a small mask to the edges of the real picture (guided filter), so hair and corners follow the photo.
export function refine(im, mask, mw, mh) {
  const g = fitIn(im, 900), { w, h } = g, n = w * h, I = new Float32Array(n), P = new Float32Array(n), m = make(mw, mh); for (let i = 0; i < mw * mh; i++) { m.data[i * 4] = m.data[i * 4 + 1] = m.data[i * 4 + 2] = lim(mask[i], 0, 1) * 255; m.data[i * 4 + 3] = 255; }
  const u = resize(m, w, h).data; for (let i = 0; i < n; i++) { const q = i * 4; I[i] = (g.data[q] * 0.3 + g.data[q + 1] * 0.55 + g.data[q + 2] * 0.15) / 255; P[i] = u[q] / 255; }
  const r = Math.max(3, Math.round(Math.max(w, h) / 130)), mean = (a) => smooth(a, w, h, r, 1), mul = (a, b) => a.map((v, i) => v * b[i]), mI = mean(I), mP = mean(P), cII = mean(mul(I, I)), cIP = mean(mul(I, P)), a = new Float32Array(n), b = new Float32Array(n);
  for (let i = 0; i < n; i++) { a[i] = (cIP[i] - mI[i] * mP[i]) / (cII[i] - mI[i] * mI[i] + 6e-4); b[i] = mP[i] - a[i] * mI[i]; }
  const A = mean(a), B = mean(b), out = make(w, h); for (let i = 0; i < n; i++) { const v = lim(A[i] * I[i] + B[i], 0, 1), t = lim((v - 0.12) / 0.76, 0, 1), q = i * 4; out.data[q] = out.data[q + 1] = out.data[q + 2] = t * t * (3 - 2 * t) * 255; out.data[q + 3] = 255; }
  return out;
}
// Puts a mask (grey picture of any size) on a photo, with the old background's colour taken out of soft edges.
export function cut(im, mask, back) {
  const m = resize(mask, im.w, im.h).data, o = make(im.w, im.h, new Uint8ClampedArray(im.data)), d = o.data, n = im.w * im.h, sm = fitIn(im, 700), k = resize(mask, sm.w, sm.h).data, pre = new Float32Array(sm.w * sm.h * 4);
  for (let i = 0; i < sm.w * sm.h; i++) { const q = i * 4, a = k[q] > 235 ? 1 : 0; pre[q] = sm.data[q] * a; pre[q + 1] = sm.data[q + 1] * a; pre[q + 2] = sm.data[q + 2] * a; pre[q + 3] = a * 255; }
  const f = smooth(pre, sm.w, sm.h, 6), sx = sm.w / im.w, sy = sm.h / im.h, c = back && back !== "blur" ? rgb(back) : null, B = back === "blur" ? blur(im, Math.max(im.w, im.h) * 0.018).data : null;
  for (let i = 0; i < n; i++) {
    const q = i * 4, a = m[q] / 255; if (a > 0 && a < 0.96) { const x = Math.min(sm.w - 1, (i % im.w) * sx | 0), y = Math.min(sm.h - 1, (i / im.w | 0) * sy | 0), z = (y * sm.w + x) * 4, A = f[z + 3] / 255; if (A > 0.03) { const t = (1 - a) * 0.9; for (let j = 0; j < 3; j++) d[q + j] = d[q + j] * (1 - t) + f[z + j] / A * t; } }
    if (c || B) { for (let j = 0; j < 3; j++) d[q + j] = d[q + j] * a + (c ? c[j] : B[q + j]) * (1 - a); d[q + 3] = 255; } else d[q + 3] = im.data[q + 3] * a;
  }
  return o;
}
