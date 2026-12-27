// Shared helpers for Office files: package reading, theme colours, font mapping, images.
import { unzipSync, strFromU8 } from "fflate";
import { parseXml } from "./xml.js";

export class Pack {
  constructor(bytes) {
    try { this.f = unzipSync(bytes); } catch { this.f = null; }
    this.x = {};
  }
  get ok() { return !!this.f; }
  bytes(p) { return this.f[p.replace(/^\//, "")]; }
  xml(p) { p = p.replace(/^\//, ""); if (!(p in this.x)) this.x[p] = this.f[p] ? parseXml(strFromU8(this.f[p])) : null; return this.x[p]; }
  rels(p) {
    const i = p.lastIndexOf("/"), dir = p.slice(0, i + 1), r = this.xml(dir + "_rels/" + p.slice(i + 1) + ".rels"), out = {};
    for (const e of r?.deep("Relationship") || []) out[e.a.Id] = { type: (e.a.Type || "").replace(/^.*\//, ""), ext: e.a.TargetMode === "External", target: e.a.TargetMode === "External" ? e.a.Target : resolve(dir, e.a.Target) };
    return out;
  }
}
function resolve(dir, t) {
  if (t[0] === "/") return t.slice(1);
  const parts = (dir + t).split("/"), out = [];
  for (const p of parts) p === ".." ? out.pop() : p !== "." && out.push(p);
  return out.join("/");
}

export function mapFont(name) {
  const s = (name || "").toLowerCase();
  if (/calibri|carlito|aptos|candara|corbel|segoe ui$/.test(s)) return "carlito";
  if (/courier|consol|mono|lucida c|menlo/.test(s)) return "mono";
  if (/times|cambria|georgia|garamond|serif|roman|book|palatino|minion|baskerville|constantia/.test(s) && !/sans/.test(s)) return "serif";
  return "sans";
}

/* ---- colours ---- */
const hex2 = (v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0");
const rgb = (h) => [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
function toHsl([r, g, b]) { r /= 255; g /= 255; b /= 255; const M = Math.max(r, g, b), m = Math.min(r, g, b), l = (M + m) / 2, d = M - m; if (!d) return [0, 0, l]; const s = d / (1 - Math.abs(2 * l - 1)); const h = M === r ? ((g - b) / d + 6) % 6 : M === g ? (b - r) / d + 2 : (r - g) / d + 4; return [h * 60, s, l]; }
function fromHsl([h, s, l]) { const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = l - c / 2; const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x]; return [r, g, b].map((v) => (v + m) * 255); }
export function lum(hex, mod = 1, off = 0) { const c = toHsl(rgb(hex)); c[2] = Math.max(0, Math.min(1, c[2] * mod + off)); return fromHsl(c).map(hex2).join(""); }
export function tint(hex, t) { const c = toHsl(rgb(hex)); c[2] = t < 0 ? c[2] * (1 + t) : c[2] * (1 - t) + t; return fromHsl(c).map(hex2).join(""); }
// change brightness in linear light, the way Office does
const light = (h, f) => rgb(h).map((c) => { c /= 255; const l = f(c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4); return hex2((l <= 0.0031308 ? l * 12.92 : 1.055 * l ** (1 / 2.4) - 0.055) * 255); }).join("");
export const mix = (a, b, t) => rgb(a).map((v, i) => hex2(v * (1 - t) + rgb(b)[i] * t)).join("");

export function readTheme(pk, path) {
  const t = path && pk.xml(path), col = {}, fonts = {};
  const cs = t?.find("clrScheme");
  if (cs) for (const c of cs.kids) if (c.name) { const v = c.kids.find((k) => k.name); col[c.name] = (v?.at("lastClr") || v?.at("val") || "000000").toUpperCase(); }
  fonts.major = t?.find("majorFont")?.one("latin")?.at("typeface"); fonts.minor = t?.find("minorFont")?.one("latin")?.at("typeface");
  return { col, fonts };
}
const PRESET = { black: "000000", white: "FFFFFF", red: "FF0000", green: "008000", blue: "0000FF", yellow: "FFFF00", gray: "808080", orange: "FFA500", navy: "000080", purple: "800080" };
// <a:solidFill> child -> "#rrggbb" + alpha
export function drawColor(el, theme, map = {}) {
  const c = el?.kids.find((k) => /Clr$/.test(k.name || "")); if (!c) return null;
  let h = c.name === "srgbClr" ? c.at("val") : c.name === "sysClr" ? c.at("lastClr") || "000000" : c.name === "prstClr" ? PRESET[c.at("val")] || "808080" : theme.col[map[c.at("val")] || { tx1: "dk1", bg1: "lt1", tx2: "dk2", bg2: "lt2" }[c.at("val")] || c.at("val")] || "000000";
  let alpha = 1; const v = (n) => c.one(n) ? +c.one(n).at("val") / 100000 : undefined;
  const lm = v("lumMod"), lo = v("lumOff"); if (lm !== undefined || lo !== undefined) h = lum(h, lm ?? 1, lo ?? 0);
  if (v("shade") !== undefined) h = light(h, (x) => x * v("shade")); if (v("tint") !== undefined) h = light(h, (x) => x * v("tint") + 1 - v("tint"));
  if (v("alpha") !== undefined) alpha = v("alpha");
  return { c: "#" + h.toLowerCase(), alpha };
}
export const isPic = (b) => b && ((b[0] === 0xff && b[1] === 0xd8) || (b[0] === 0x89 && b[1] === 0x50) || (b[0] === 0x47 && b[1] === 0x49) || (b[0] === 0x42 && b[1] === 0x4d) || (b[0] === 0x49 && b[1] === 0x49) || (b[0] === 0x4d && b[1] === 0x4d));
