// GOV-03/14: one standard for every business logo. Empty margins are cut, and the shape decides the frame:
// a wide logo gets a wide frame, a full round logo fills a circle, anything else sits in a rounded square.
export type LogoShape = "wide" | "round" | "square";
export type LogoFit = { url: string; shape: LogoShape; ratio: number; /** Colour behind the logo. */ plate: string; /** Longest side of the real logo, without margins. */ pixels: number; empty: boolean };
export const DARK_PLATE = "#123f29";
type Pixels = { data: Uint8ClampedArray; width: number; height: number };
export type LogoReading = { x: number; y: number; w: number; h: number; shape: LogoShape; plate: string; empty: boolean };

/** Pure reading of the pixels, so the rules can be tested without a browser. */
export function readLogo({ data, width: W, height: H }: Pixels): LogoReading {
  const at = (x: number, y: number) => { const i = (y * W + x) * 4; return [data[i], data[i + 1], data[i + 2], data[i + 3]]; };
  const near = (a: number[], b: number[]) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) < 42;
  const corners = [at(0, 0), at(W - 1, 0), at(0, H - 1), at(W - 1, H - 1)], clear = corners.filter((c) => c[3] < 40).length >= 2;
  // The colour behind an opaque logo is the one most corners share; with no such colour the picture fills its whole area.
  const back = clear ? null : corners.find((c) => corners.filter((o) => near(c, o)).length >= 3) || null;
  const blank = (x: number, y: number) => { const p = at(x, y); return p[3] < 40 || Boolean(back && near(p, back)); };
  let x0 = W, y0 = H, x1 = -1, y1 = -1, light = 0, inked = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (!blank(x, y)) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); const p = at(x, y); inked++; if (0.3 * p[0] + 0.59 * p[1] + 0.11 * p[2] > 205) light++; }
  if (x1 < x0) return { x: 0, y: 0, w: W, h: H, shape: "square", plate: "#ffffff", empty: true };
  const w = x1 - x0 + 1, h = y1 - y0 + 1, ratio = w / h;
  let inside = 0, filled = 0, outside = 0, left = 0;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const d = Math.hypot((x - x0 + 0.5) / w - 0.5, (y - y0 + 0.5) / h - 0.5) * 2, b = blank(x, y); if (d < 0.94) { inside++; if (!b) filled++; } else if (d > 1.08) { outside++; if (b) left++; } }
  const round = ratio > 0.88 && ratio < 1.14 && filled / inside > 0.88 && left / Math.max(1, outside) > 0.85;
  // White or very light artwork on a clear background would vanish on white.
  const plate = back ? `rgb(${back.slice(0, 3).join(",")})` : clear && light / inked > 0.8 ? DARK_PLATE : "#ffffff";
  return { x: x0, y: y0, w, h, shape: ratio >= 1.5 ? "wide" : round ? "round" : "square", plate, empty: false };
}

const load = (src: string) => new Promise<HTMLImageElement>((done, fail) => { const img = new Image(); if (/^https?:/.test(src) && !src.startsWith(location.origin)) img.crossOrigin = "anonymous"; img.onload = () => done(img); img.onerror = () => fail(new Error("The logo could not be opened.")); img.src = src; });
const seen = new Map<string, Promise<LogoFit | null>>();
/** Reads a logo once and remembers the answer. Null means it could not be read; the plain picture is shown then. */
export function fitLogo(src: string): Promise<LogoFit | null> {
  const known = seen.get(src); if (known) return known;
  const job = (async () => {
    try {
      const img = await load(src), IW = img.naturalWidth || 300, IH = img.naturalHeight || 300, k = Math.min(1, 240 / Math.max(IW, IH)), small = document.createElement("canvas");
      small.width = Math.max(1, Math.round(IW * k)); small.height = Math.max(1, Math.round(IH * k));
      const g = small.getContext("2d", { willReadFrequently: true })!; g.drawImage(img, 0, 0, small.width, small.height);
      const r = readLogo(g.getImageData(0, 0, small.width, small.height)), sx = IW / small.width, sy = IH / small.height, w = r.w * sx, h = r.h * sy;
      const s = Math.min(1, 640 / Math.max(w, h)), out = document.createElement("canvas"); out.width = Math.max(1, Math.round(w * s)); out.height = Math.max(1, Math.round(h * s));
      const o = out.getContext("2d")!; o.imageSmoothingQuality = "high"; o.drawImage(img, r.x * sx, r.y * sy, w, h, 0, 0, out.width, out.height);
      return { url: out.toDataURL("image/png"), shape: r.shape, ratio: w / h, plate: r.plate, pixels: Math.round(Math.max(w, h)), empty: r.empty };
    } catch { return null; }
  })();
  seen.set(src, job); return job;
}
/**
 * One-colour version of a logo on a clear background, so logos of many businesses look like one set.
 * Dark parts stay solid and light parts become clear.
 */
export function inkLogo({ data, width: W, height: H }: Pixels, plate: number[] | null, ink: [number, number, number] = [18, 63, 41]): Uint8ClampedArray {
  const out = new Uint8ClampedArray(W * H * 4), light = new Float32Array(W * H), solid = new Float32Array(W * H), marks: number[] = [];
  for (let n = 0; n < W * H; n++) {
    const i = n * 4, far = plate ? Math.abs(data[i] - plate[0]) + Math.abs(data[i + 1] - plate[1]) + Math.abs(data[i + 2] - plate[2]) : 765;
    // Close to the background colour means background; a short slope keeps edges smooth.
    solid[n] = (data[i + 3] / 255) * Math.min(1, Math.max(0, (far - 24) / 60)); light[n] = 0.3 * data[i] + 0.59 * data[i + 1] + 0.11 * data[i + 2];
    if (solid[n] > 0.6) marks.push(light[n]);
  }
  marks.sort((a, b) => a - b);
  const at = (share: number) => marks[Math.floor((marks.length - 1) * share)] ?? 0, low = at(0.05), high = at(0.97), flat = high - low < 70;
  const pale = !flat && at(0.5) > 215; // light artwork with shades, made for a dark background
  for (let n = 0; n < W * H; n++) {
    // Measured against white, so a bright colour such as orange stays strong and only near-white parts open up.
    const t = Math.min(1, Math.max(0, (light[n] - low) / Math.max(1, 245 - low))), s = Math.min(1, Math.max(0, (t - 0.42) / 0.48)), open = s * s * (3 - 2 * s);
    const strength = flat ? 1 : pale ? 0.35 + 0.65 * open : 1 - open;
    out.set([ink[0], ink[1], ink[2], Math.round(255 * solid[n] * strength)], n * 4);
  }
  return out;
}
const inked = new Map<string, Promise<string | null>>();
export function inkUrl(src: string): Promise<string | null> {
  const known = inked.get(src); if (known) return known;
  const job = (async () => {
    try {
      const fit = await fitLogo(src); if (!fit || fit.empty) return null;
      const img = await load(fit.url), c = document.createElement("canvas"); c.width = img.naturalWidth; c.height = img.naturalHeight;
      const g = c.getContext("2d")!; g.drawImage(img, 0, 0); const px = g.getImageData(0, 0, c.width, c.height), rgb = fit.plate.match(/\d+/g);
      px.data.set(inkLogo(px, fit.plate.startsWith("rgb") && rgb ? rgb.map(Number) : null)); g.putImageData(px, 0, 0);
      return c.toDataURL("image/png");
    } catch { return null; }
  })();
  inked.set(src, job); return job;
}
/** Share of the frame that stays empty around the logo. A full round logo has none. */
export const logoPadding = (shape: LogoShape) => (shape === "round" ? 0 : shape === "wide" ? 0.07 : 0.11);
