// Bentuk yang dipakai bersama oleh editor (SVG) dan mesin (PDF), supaya hasilnya sama persis.
export const TEXT = { base: 0.95, line: 1.25 };   // garis dasar dan jarak baris, kali ukuran huruf
const K = 0.5523;

export function arrowHead(o) {
  const a = Math.atan2(o.y2 - o.y1, o.x2 - o.x1), L = 6 + o.width * 3;
  const p = (t) => [o.x2 - L * Math.cos(a + t), o.y2 - L * Math.sin(a + t)];
  return [p(0.45), [o.x2, o.y2], p(-0.45)];
}

// daftar perintah: M x y, L x y, C x1 y1 x2 y2 x y, Z
export function pathOf(o) {
  if (o.t === "rect" || o.t === "hl") return [["M", o.x, o.y], ["L", o.x + o.w, o.y], ["L", o.x + o.w, o.y + o.h], ["L", o.x, o.y + o.h], ["Z"]];
  if (o.t === "ellipse") {
    const rx = o.w / 2, ry = o.h / 2, cx = o.x + rx, cy = o.y + ry, a = rx * K, b = ry * K;
    return [["M", cx + rx, cy], ["C", cx + rx, cy + b, cx + a, cy + ry, cx, cy + ry], ["C", cx - a, cy + ry, cx - rx, cy + b, cx - rx, cy],
      ["C", cx - rx, cy - b, cx - a, cy - ry, cx, cy - ry], ["C", cx + a, cy - ry, cx + rx, cy - b, cx + rx, cy], ["Z"]];
  }
  if (o.t === "line" || o.t === "arrow") {
    const p = [["M", o.x1, o.y1], ["L", o.x2, o.y2]];
    if (o.t === "arrow") { const h = arrowHead(o); p.push(["M", ...h[0]], ["L", ...h[1]], ["L", ...h[2]]); }
    return p;
  }
  if (o.t === "pen") return o.strokes.flatMap(smooth);
  return [];
}

// coretan dihaluskan lewat titik tengah antar titik
function smooth(q) {
  if (q.length < 3) return [["M", ...q[0]], ["L", ...(q[1] || [q[0][0] + 0.01, q[0][1]])]];
  const out = [["M", ...q[0]]];
  let [px, py] = q[0];
  for (let i = 1; i < q.length - 1; i++) {
    const c = q[i], e = i === q.length - 2 ? q[i + 1] : [(c[0] + q[i + 1][0]) / 2, (c[1] + q[i + 1][1]) / 2];
    out.push(["C", px + (c[0] - px) * 2 / 3, py + (c[1] - py) * 2 / 3, e[0] + (c[0] - e[0]) * 2 / 3, e[1] + (c[1] - e[1]) * 2 / 3, e[0], e[1]]);
    [px, py] = e;
  }
  return out;
}

const r = (v) => +(+v).toFixed(3);
export const toSvg = (cmds) => cmds.map(([c, ...a]) => c + a.map(r).join(" ")).join(" ");
const OP = { M: "m", L: "l", C: "c", Z: "h" };
export const toPdf = (cmds) => cmds.map(([c, ...a]) => [...a.map((v) => (+v).toFixed(3)), OP[c]].join(" ")).join(" ");
