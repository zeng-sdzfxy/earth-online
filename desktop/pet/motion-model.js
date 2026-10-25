const smooth = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const gaussian = (x, y, cx, cy, sx, sy) =>
  Math.exp(-(((x - cx) / sx) ** 2 + ((y - cy) / sy) ** 2));
export function buildRig(columns = 24, rows = 36) {
  const base = new Float32Array((columns + 1) * (rows + 1) * 2),
    weights = [],
    indices = [];
  for (let row = 0; row <= rows; row++)
    for (let col = 0; col <= columns; col++) {
      const i = row * (columns + 1) + col,
        x = col / columns,
        y = row / rows;
      base[i * 2] = x;
      base[i * 2 + 1] = y;
      weights.push({
        root: 1 - smooth(0.87, 0.96, y),
        head: gaussian(x, y, 0.52, 0.14, 0.22, 0.14),
        wing: Math.max(
          gaussian(x, y, 0.17, 0.28, 0.17, 0.1),
          gaussian(x, y, 0.83, 0.28, 0.17, 0.1),
        ),
        hair:
          smooth(0.18, 0.3, Math.abs(x - 0.5)) *
          (1 - smooth(0.75, 0.92, y)) *
          smooth(0.2, 0.4, y),
        tail:
          smooth(0.68, 0.8, y) *
          (1 - smooth(0.93, 1, y)) *
          smooth(0.1, 0.23, Math.abs(x - 0.55)),
        body: gaussian(x, y, 0.5, 0.5, 0.2, 0.23),
      });
      if (row < rows && col < columns) {
        const n = i + columns + 1;
        indices.push(i, n, i + 1, i + 1, n, n + 1);
      }
    }
  return { base, weights, indices: new Uint16Array(indices) };
}
export function deformRig(rig, seconds, state = "idle", enabled = true) {
  const out = new Float32Array(rig.base);
  if (!enabled) return out;
  const slow = Math.sin(seconds * 1.3),
    breath = Math.sin(seconds * 2.1),
    gesture = Math.sin(seconds * 6),
    rest = state === "rest" ? 0.4 : 1;
  for (let i = 0; i < rig.weights.length; i++) {
    const x = rig.base[i * 2],
      y = rig.base[i * 2 + 1],
      w = rig.weights[i];
    let dx = 0.014 * slow * w.root * rest,
      dy = -0.006 * breath * w.body * rest;
    dx += 0.025 * Math.sin(seconds * 1.9 + y * 6) * w.hair * rest;
    dx += (x < 0.5 ? -1 : 1) * 0.037 * Math.sin(seconds * 2.4) * w.wing * rest;
    dy += 0.014 * Math.cos(seconds * 2.4) * w.wing * rest;
    dx += 0.032 * Math.sin(seconds * 1.8 + y * 7) * w.tail * rest;
    const tilt = (state === "tilt" ? 0.17 * gesture : 0.035 * slow) * w.head;
    dx += -(y - 0.15) * tilt;
    dy += (x - 0.52) * tilt;
    if (state === "nod") dy += 0.028 * gesture * w.head;
    if (state === "stretch") {
      dy -= 0.025 * Math.sin(seconds * 3) * w.body;
      dx += (x - 0.5) * 0.06 * Math.sin(seconds * 3) * w.wing;
    }
    if (state === "greet" || state === "happy")
      dy -= 0.011 * Math.abs(gesture) * w.root;
    out[i * 2] += dx;
    out[i * 2 + 1] += dy;
  }
  return out;
}
