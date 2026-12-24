// GOV-03/14: the shape and the frame of a logo follow its own pixels, whatever file a business sends.
import assert from "node:assert/strict";
import fs from "node:fs";
import { DARK_PLATE, readLogo } from "../src/app/lib/logoFit.ts";

const make = (W, H, back, ink, inside) => { const data = new Uint8ClampedArray(W * H * 4); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) data.set(inside(x, y) ? ink : back, (y * W + x) * 4); return { data, width: W, height: H }; };
const box = (x0, y0, x1, y1) => (x, y) => x >= x0 && x < x1 && y >= y0 && y < y1, disc = (cx, cy, r) => (x, y) => Math.hypot(x + 0.5 - cx, y + 0.5 - cy) <= r;
const WHITE = [255, 255, 255, 255], CLEAR = [0, 0, 0, 0], BLUE = [20, 50, 120, 255], BLACK = [0, 0, 0, 255];
const wide = readLogo(make(200, 200, WHITE, BLUE, box(10, 80, 190, 115)));
assert.deepEqual([wide.shape, wide.x, wide.y, wide.w, wide.h], ["wide", 10, 80, 180, 35], "a long name inside a square picture is cut to its real size");
assert.equal(readLogo(make(200, 200, WHITE, BLUE, disc(100, 100, 98))).shape, "round");
assert.equal(readLogo(make(200, 200, CLEAR, BLUE, disc(100, 100, 98))).shape, "round");
assert.equal(readLogo(make(200, 200, WHITE, BLUE, box(40, 30, 160, 170))).shape, "square");
assert.equal(readLogo(make(200, 200, CLEAR, WHITE, box(40, 40, 160, 160))).plate, DARK_PLATE, "white artwork gets a dark frame");
assert.equal(readLogo(make(200, 200, CLEAR, BLUE, box(40, 40, 160, 160))).plate, "#ffffff");
assert.equal(readLogo(make(200, 100, BLACK, WHITE, box(40, 20, 160, 80))).plate, "rgb(0,0,0)", "a black background runs into its frame");
assert.equal(readLogo(make(50, 50, WHITE, WHITE, () => false)).empty, true);
assert.match(fs.readFileSync("src/app/lib/upload.ts", "utf8"), /keepClear: logo/, "a clear background is not turned black on upload");
console.log("PASS: wide, round, square, clear, white and dark logos.");
