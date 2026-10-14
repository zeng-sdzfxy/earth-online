import * as THREE from "three";
import { MarchingCubes } from "three/addons/objects/MarchingCubes.js";
// A continuous implicit surface joins anatomical masses without visible primitive seams.
export function createAnatomy(material: THREE.Material) {
  const forms: number[][] = [
    [0, 0.58, 0, 0.31, 0.48, 0.155],
    [0, 0.17, 0, 0.225, 0.3, 0.14],
    [0, -0.12, 0, 0.27, 0.235, 0.17],
    [0, 0.96, 0, 0.105, 0.19, 0.1],
    [0, 1.3, 0, 0.155, 0.21, 0.16],
    [0, 1.17, 0.035, 0.125, 0.115, 0.125],
    [0, 1.29, 0.145, 0.032, 0.06, 0.055],
  ];
  const limbs: number[][] = [];
  for (const side of [-1, 1]) {
    forms.push(
      [side * 0.265, 0.78, 0, 0.14, 0.15, 0.135],
      [side * 0.13, 0.65, 0.035, 0.155, 0.23, 0.13],
    );
    limbs.push(
      [side * 0.33, 0.79, 0, side * 0.47, 0.25, 0.025, 0.09],
      [side * 0.47, 0.25, 0.025, side * 0.51, -0.22, 0.045, 0.064],
    );
    forms.push([side * 0.51, -0.26, 0.045, 0.057, 0.105, 0.035]);
    for (let finger = 0; finger < 4; finger++) {
      const x = side * (0.478 + finger * 0.021);
      limbs.push([
        x,
        -0.3,
        0.045,
        x + side * 0.01,
        -0.39 + Math.abs(finger - 1.5) * 0.011,
        0.047,
        0.009,
      ]);
    }
    limbs.push([
      side * 0.475,
      -0.235,
      0.04,
      side * 0.445,
      -0.295,
      0.065,
      0.016,
    ]);
    forms.push(
      [side * 0.15, -0.4, 0, 0.135, 0.36, 0.14],
      [side * 0.17, -0.97, 0.015, 0.084, 0.24, 0.09],
      [side * 0.17, -1.33, 0, 0.058, 0.22, 0.066],
    );
    limbs.push(
      [side * 0.15, -0.24, 0, side * 0.17, -0.82, 0.02, 0.095],
      [side * 0.17, -0.82, 0.02, side * 0.17, -1.47, 0, 0.051],
    );
    forms.push([side * 0.17, -1.48, 0.075, 0.069, 0.055, 0.15]);
  }
  const size = 64,
    sx = 0.78,
    sy = 1.68,
    sz = 0.78;
  const surface = new MarchingCubes(size, material, false, false, 120000);
  surface.isolation = 0;
  surface.scale.set(sx, sy, sz);
  const smooth = (a: number, b: number) => {
    const h = Math.max(0.045 - Math.abs(a - b), 0) / 0.045;
    return Math.min(a, b) - h * h * 0.045 * 0.25;
  };
  for (let z = 1; z < size - 1; z++)
    for (let y = 1; y < size - 1; y++)
      for (let x = 1; x < size - 1; x++) {
        const px = ((x / size) * 2 - 1) * sx,
          py = ((y / size) * 2 - 1) * sy,
          pz = ((z / size) * 2 - 1) * sz;
        let d = 10;
        for (const [cx, cy, cz, rx, ry, rz] of forms) {
          const dx = px - cx,
            dy = py - cy,
            dz = pz - cz;
          const k0 = Math.sqrt(
            (dx / rx) ** 2 + (dy / ry) ** 2 + (dz / rz) ** 2,
          );
          const k1 = Math.sqrt(
            (dx / (rx * rx)) ** 2 +
              (dy / (ry * ry)) ** 2 +
              (dz / (rz * rz)) ** 2,
          );
          const value =
            k1 > 1e-8 ? (k0 * (k0 - 1)) / k1 : -Math.min(rx, ry, rz);
          d = smooth(d, value);
        }
        for (const [ax, ay, az, bx, by, bz, r] of limbs) {
          const vx = bx - ax,
            vy = by - ay,
            vz = bz - az;
          const t = Math.max(
            0,
            Math.min(
              1,
              ((px - ax) * vx + (py - ay) * vy + (pz - az) * vz) /
                (vx * vx + vy * vy + vz * vz),
            ),
          );
          d = smooth(
            d,
            Math.hypot(px - ax - vx * t, py - ay - vy * t, pz - az - vz * t) -
              r,
          );
        }
        surface.field[z * size * size + y * size + x] = -d;
      }
  surface.update();
  return surface;
}
