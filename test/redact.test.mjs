// Redaction must take the text out of the file itself, whichever way the page is turned and wherever the text lives.
import test from "node:test"; import assert from "node:assert/strict"; import fs from "node:fs";
import * as mupdf from "mupdf";
import { handle } from "../src/engine.js";

const fonts = Object.fromEntries(fs.readdirSync("fonts").filter((f) => f.endsWith(".ttf")).map((f) => [f.slice(0, -4), new Uint8Array(fs.readFileSync("fonts/" + f))]));
await handle("fonts", fonts);

const SECRET = "3174012345678901", bytesOf = (d) => d.saveToBuffer("").asUint8Array().slice();
function pdf(rotate) {
  const d = new mupdf.PDFDocument(), font = d.addSimpleFont(new mupdf.Font("Helvetica"), "Latin");
  d.insertPage(-1, d.addPage([0, 0, 595, 842], rotate, { Font: { F1: font } }, `BT /F1 20 Tf 72 700 Td (NIK ${SECRET}) Tj ET BT /F1 14 Tf 72 660 Td (Stays here) Tj ET`));
  return bytesOf(d);
}
// every string and stream of the file, unpacked
function raw(bytes) {
  const d = mupdf.Document.openDocument(new mupdf.Buffer(bytes), "application/pdf").asPDF(); let s = "";
  for (let i = 1; i < d.countObjects(); i++) { const o = d.newIndirect(i); try { s += o.resolve().toString(true, true); if (o.isStream()) s += o.readStream().asString(); } catch { /* free object */ } }
  return s + d.loadPage(0).toStructuredText("").asText();
}
async function redact(bytes, text) {
  const d = await handle("open", { bytes }), f = await handle("find", { id: d.id, text });
  assert.ok(f.count > 0, "the text is found");
  return (await handle("redact", { id: d.id, boxes: f.hits })).bytes;
}

for (const rotate of [0, 90, 180, 270]) test(`page turned ${rotate}: nothing of the text is left`, async () => {
  const text = mupdf.Document.openDocument(new mupdf.Buffer(await redact(pdf(rotate), SECRET)), "application/pdf").loadPage(0).toStructuredText("").asText();
  assert.doesNotMatch(text, /\d/); assert.match(text, /NIK/); assert.match(text, /Stays here/);
});

test("a filled form field is found and removed, value included", async () => {
  const blank = await handle("open", { bytes: pdf(0) });
  const made = await handle("fillForm", { id: blank.id, values: {}, add: { 0: [{ type: "text", name: "nama", box: [72, 300, 300, 324] }] } });
  const form = await handle("open", { bytes: made.bytes }), filled = (await handle("fillForm", { id: form.id, values: { 0: { 0: "Budi Santoso" } } })).bytes;
  assert.match(raw(filled), /Budi Santoso/);
  assert.doesNotMatch(raw(await redact(filled, "Budi Santoso")), /Budi|Santoso/);
});

test("Erase in the editor removes a form answer under the box", async () => {
  const blank = await handle("open", { bytes: pdf(0) }), box = [72, 300, 300, 324];
  const made = await handle("fillForm", { id: blank.id, values: {}, add: { 0: [{ type: "text", name: "nama", box }] } }), form = await handle("open", { bytes: made.bytes });
  const d = await handle("open", { bytes: (await handle("fillForm", { id: form.id, values: { 0: { 0: "Budi Santoso" } } })).bytes });
  await handle("erase", { id: d.id, page: 0, box: [70, 298, 302, 326] });
  assert.doesNotMatch(raw((await handle("burn", { id: d.id, items: {}, images: {} })).bytes), /Budi|Santoso/);
});

test("title, author and other document details go too", async () => {
  const d = mupdf.Document.openDocument(new mupdf.Buffer(pdf(0)), "application/pdf").asPDF(); d.setMetaData("info:Author", "Budi Santoso"); d.setMetaData("info:Title", "Gaji Budi");
  assert.doesNotMatch(raw(await redact(bytesOf(d), SECRET)), /Budi/);
});
