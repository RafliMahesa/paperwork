// Small XML reader for Office files. Workers have no DOMParser.
const ENT = { lt: "<", gt: ">", amp: "&", quot: '"', apos: "'" };
const dec = (s) => s.includes("&") ? s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e) => e[0] === "#" ? String.fromCodePoint(e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : +e.slice(1)) : ENT[e] ?? m) : s;

export class Node {
  constructor(name, attrs) { this.name = name; this.a = attrs; this.kids = []; }
  // attribute by local name, prefix ignored: at("val") finds w:val
  at(k) { return this.a[k] ?? this.a[Object.keys(this.a).find((x) => x.endsWith(":" + k))]; }
  // first child / all children by local name
  one(...path) { let n = this; for (const p of path) { n = n.kids.find((k) => k.name === p); if (!n) return undefined; } return n; }
  all(name) { return this.kids.filter((k) => k.name === name); }
  deep(name, out = []) { for (const k of this.kids) if (k instanceof Node) { if (k.name === name) out.push(k); k.deep(name, out); } return out; }
  find(name) { for (const k of this.kids) if (k instanceof Node) { if (k.name === name) return k; const r = k.find(name); if (r) return r; } return undefined; }
  get text() { return this.kids.map((k) => k instanceof Node ? k.text : k).join(""); }
}

export function parseXml(src) {
  const root = new Node("#root", {}), stack = [root];
  const re = /<!--[\s\S]*?-->|<!\[CDATA\[([\s\S]*?)\]\]>|<[?!][^>]*>|<\/([^\s>]+)\s*>|<([^\s/>]+)((?:\s+[^\s=/>]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|([^<]+)/g;
  let m;
  while ((m = re.exec(src))) {
    const top = stack[stack.length - 1];
    if (m[1] !== undefined) top.kids.push(m[1]);
    else if (m[2]) { if (stack.length > 1) stack.pop(); }
    else if (m[3]) {
      const attrs = {};
      for (const x of m[4].matchAll(/([^\s=]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) attrs[x[1]] = dec(x[2] ?? x[3]);
      const n = new Node(m[3].replace(/^.*:/, ""), attrs); n.full = m[3];
      top.kids.push(n);
      if (!m[5]) stack.push(n);
    } else if (m[6] !== undefined) top.kids.push(dec(m[6]));
  }
  return root;
}
export const esc = (s) => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
