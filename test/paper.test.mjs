// Finding the sheet of paper in a photo. A wrong guess would cut content away, so doubtful photos must give null.
import test from "node:test"; import assert from "node:assert/strict";
import { make, paperCorners } from "../src/pixels.js";

const W = 320, H = 240, inside = (q, x, y) => q.every(([ax, ay], i) => { const [bx, by] = q[(i + 1) % 4]; return (bx - ax) * (y - ay) - (by - ay) * (x - ax) >= 0; });
function photo(quad, { desk = [92, 70, 52], paper = [240, 238, 232], shade = 0, text = true } = {}) {
  const im = make(W, H); let seed = 9; const noise = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff * 16 - 8;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const on = quad && inside(quad, x, y), ink = on && text && y % 14 < 3 && x % 9 < 6 && inside(quad, x - 25, y - 18) && inside(quad, x + 25, y + 18), c = ink ? [40, 40, 44] : on ? paper : desk, k = 1 - shade * (1 - x / W), i = (y * W + x) * 4;
    for (let j = 0; j < 3; j++) im.data[i + j] = c[j] * k + noise(); im.data[i + 3] = 255;
  }
  return im;
}
const close = (got, want) => { assert.ok(got, "paper found"); got.forEach(([x, y], i) => assert.ok(Math.hypot(x * W - want[i][0], y * H - want[i][1]) < 7, `corner ${i}: ${Math.round(x * W)},${Math.round(y * H)} instead of ${want[i]}`)); };

const TILTED = [[70, 30], [250, 52], [232, 212], [52, 190]], NARROW = [[110, 25], [205, 25], [270, 215], [45, 215]], STRAIGHT = [[60, 40], [260, 40], [260, 200], [60, 200]];
for (const [name, quad, o] of [["tilted", TILTED], ["photographed at an angle", NARROW], ["straight", STRAIGHT], ["in shadow on one side", TILTED, { shade: 0.4 }], ["on a grey desk", STRAIGHT, { desk: [120, 122, 125] }]]) test("paper " + name, () => close(paperCorners(photo(quad, o)), quad));

test("no paper, or the paper fills the photo: leave the photo whole", () => {
  assert.equal(paperCorners(photo(null)), null);
  assert.equal(paperCorners(photo([[-5, -5], [W + 5, -5], [W + 5, H + 5], [-5, H + 5]])), null);
});
test("a bright round thing isn't paper", () => {
  const im = photo(null); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (Math.hypot(x - 160, y - 120) < 80) im.data.fill(235, (y * W + x) * 4, (y * W + x) * 4 + 3);
  assert.equal(paperCorners(im), null);
});
