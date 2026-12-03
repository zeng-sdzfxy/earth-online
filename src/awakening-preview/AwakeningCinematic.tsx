import { useEffect, useRef, type CSSProperties } from "react";
import type { TalentGrade, TrialMode } from "./catalog.ts";
import "./awakening-cinematic.css";

type Phase = "scan" | "reveal" | "result";
type Point = readonly [number, number];
type Drawing = {
  ctx: CanvasRenderingContext2D;
  radius: number;
  t: number;
  color: string;
  opacity: number;
};
type Shape = (drawing: Drawing) => void;

const TAU = Math.PI * 2;
const easeOut = (value: number) => 1 - (1 - Math.min(1, value)) ** 3;

function trace(
  ctx: CanvasRenderingContext2D,
  points: readonly Point[],
  closed = false,
) {
  ctx.beginPath();
  points.forEach(([x, y], index) =>
    index === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y),
  );
  if (closed) ctx.closePath();
  ctx.stroke();
}

function orbit(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  tilt: number,
  start = 0,
  end = TAU,
) {
  ctx.beginPath();
  ctx.ellipse(0, 0, width, height, tilt, start, end);
  ctx.stroke();
}

function polygon(
  ctx: CanvasRenderingContext2D,
  sides: number,
  radius: number,
  rotation: number,
) {
  trace(
    ctx,
    Array.from({ length: sides }, (_, index) => {
      const angle = (index / sides) * TAU + rotation;
      return [Math.cos(angle) * radius, Math.sin(angle) * radius];
    }),
    true,
  );
}

const bodies: Record<TrialMode, Shape> = {
  restore({ ctx, radius: r, t }) {
    for (let ring = 0; ring < 5; ring += 1) {
      ctx.globalAlpha = 0.2 + ring * 0.13;
      orbit(ctx, r * (1.05 - ring * 0.13), r * 0.29, t * 0.34 + ring * 0.7);
    }
    ctx.globalAlpha = 0.94;
    trace(ctx, [
      [-0.77 * r, 0.04 * r],
      [-0.36 * r, 0.04 * r],
      [-0.19 * r, -0.38 * r],
      [0.02 * r, 0.35 * r],
      [0.18 * r, -0.14 * r],
      [0.32 * r, 0.04 * r],
      [0.77 * r, 0.04 * r],
    ]);
  },
  strike({ ctx, radius: r, t }) {
    for (let branch = 0; branch < 5; branch += 1) {
      ctx.save();
      ctx.rotate((branch * TAU) / 5 + t * 0.24);
      ctx.globalAlpha = 0.88 - branch * 0.12;
      trace(ctx, [
        [-0.2 * r, 0.07 * r],
        [0.26 * r, -0.15 * r],
        [0.22 * r, 0.09 * r],
        [0.67 * r, -0.17 * r],
        [0.63 * r, 0.02 * r],
        [1.53 * r, -0.31 * r],
      ]);
      ctx.restore();
    }
  },
  element({ ctx, radius: r, t }) {
    for (let arm = 0; arm < 4; arm += 1) {
      ctx.save();
      ctx.rotate((arm * TAU) / 4 + t * 0.47);
      ctx.beginPath();
      ctx.moveTo(r * 1.24, 0);
      ctx.bezierCurveTo(0, -r * 0.83, -r * 0.91, r * 0.42, 0, 0);
      ctx.bezierCurveTo(
        r * 0.4,
        -r * 0.14,
        r * 0.29,
        r * 0.45,
        r * 0.08,
        r * 0.22,
      );
      ctx.stroke();
      ctx.restore();
    }
  },
  bind({ ctx, radius: r, t }) {
    for (let index = 0; index < 9; index += 1) {
      ctx.beginPath();
      ctx.moveTo(-r * 1.42, (index - 4) * r * 0.18);
      ctx.bezierCurveTo(
        -0.44 * r,
        Math.sin(t * 1.7 + index) * r * 0.98,
        r * 0.38,
        Math.cos(t * 1.4 + index) * r * 0.98,
        r * 1.42,
        (4 - index) * r * 0.18,
      );
      ctx.globalAlpha = 0.36 + index * 0.06;
      ctx.stroke();
    }
    orbit(ctx, 0.36 * r, 0.67 * r, t * 0.21);
  },
  guard({ ctx, radius: r, t }) {
    polygon(ctx, 6, r, t * 0.1 + Math.PI / 2);
    for (let row = -1; row <= 1; row += 1) {
      for (let column = -1; column <= 1; column += 1) {
        ctx.save();
        ctx.translate(
          column * r * 0.46 + Math.abs(row) * r * 0.12,
          row * r * 0.39,
        );
        ctx.globalAlpha = 0.32 + 0.33 * Math.cos(t * 1.4 - column + row) ** 2;
        polygon(ctx, 6, r * 0.27, Math.PI / 6);
        ctx.restore();
      }
    }
  },
  reveal({ ctx, radius: r, t }) {
    for (let index = 0; index < 6; index += 1) {
      const angle = t * 0.57 + (index / 6) * TAU;
      orbit(ctx, r * 0.97, r * 0.56, 0, angle, angle + 0.53);
      const x = 0.86 * r * Math.cos(angle);
      const y = 0.48 * r * Math.sin(angle);
      trace(ctx, [
        [x - r * 0.07, y],
        [x + r * 0.07, y],
      ]);
      trace(ctx, [
        [x, y - r * 0.07],
        [x, y + r * 0.07],
      ]);
    }
    polygon(ctx, 4, r * 0.27, Math.PI / 2);
  },
  shift({ ctx, radius: r, t }) {
    for (let index = 0; index < 4; index += 1) {
      const angle = (index * Math.PI) / 2 + t * 0.31;
      orbit(ctx, r * 0.93, r * 0.33, angle, 0, Math.PI * 1.52);
    }
    polygon(ctx, 4, r * 0.55, t * 0.6);
    polygon(ctx, 4, r * 0.23, -t * 0.5);
  },
  resonate({ ctx, radius: r, t }) {
    for (let index = 0; index < 5; index += 1) {
      const pulse = (t * 0.35 + index * 0.2) % 1;
      ctx.globalAlpha = 0.74 * (1 - pulse);
      orbit(ctx, r * (0.15 + pulse), r * (0.08 + pulse * 0.64), index * 0.3);
    }
    for (let index = 0; index < 3; index += 1) {
      ctx.save();
      ctx.translate((index - 1) * 0.48 * r, Math.sin(t * 2 + index) * 0.13 * r);
      ctx.globalAlpha = 0.8;
      polygon(ctx, 4, r * 0.2, 0);
      ctx.restore();
    }
  },
  summon({ ctx, radius: r, t }) {
    const spread = (0.84 + 0.12 * Math.sin(t * 2.7)) * r;
    for (const direction of [-1, 1]) {
      ctx.save();
      ctx.scale(direction, 1);
      trace(ctx, [
        [0, -0.04 * r],
        [-0.22 * spread, -0.31 * r],
        [-0.72 * spread, -0.47 * r],
        [-1.36 * spread, -0.64 * r],
        [-1.13 * spread, -0.23 * r],
        [-0.66 * spread, -0.05 * r],
        [-0.96 * spread, 0.09 * r],
        [-0.37 * spread, 0.17 * r],
        [-0.18 * spread, 0.36 * r],
        [0, 0.6 * r],
      ]);
      ctx.globalAlpha = 0.36;
      trace(ctx, [
        [-1.05 * spread, -0.34 * r],
        [-0.58 * spread, -0.16 * r],
        [-0.27 * spread, 0.08 * r],
      ]);
      ctx.restore();
    }
    orbit(ctx, r * 0.46, r * 0.21, 0, 0, Math.PI);
  },
  build({ ctx, radius: r, t }) {
    for (let layer = 0; layer < 4; layer += 1) {
      ctx.save();
      ctx.translate(
        0,
        (layer - 1.5) * 0.22 * r + Math.sin(t + layer) * r * 0.06,
      );
      ctx.scale(1, 0.43);
      polygon(ctx, 4, r * (0.47 + layer * 0.15), Math.PI / 2);
      ctx.restore();
    }
    trace(ctx, [
      [0, -r * 0.73],
      [0, r * 0.7],
    ]);
  },
  transform({ ctx, radius: r, t }) {
    for (let index = 0; index < 3; index += 1) {
      ctx.save();
      ctx.translate((index - 1) * r * 0.44, 0);
      ctx.scale(0.58 + 0.42 * Math.cos(t + index) ** 2, 1);
      ctx.globalAlpha = index === 1 ? 0.95 : 0.36;
      polygon(ctx, 6, r * 0.67, Math.PI / 6);
      polygon(ctx, 3, r * 0.38, -Math.PI / 2);
      ctx.restore();
    }
  },
  rewind({ ctx, radius: r, t }) {
    orbit(ctx, r, r, 0, 0.12, TAU * 0.91);
    orbit(ctx, r * 0.76, r * 0.76, 0, -t * 0.9, Math.PI * 1.24 - t * 0.9);
    ctx.save();
    ctx.rotate(-t * 0.64);
    trace(ctx, [
      [0, -r * 0.73],
      [0, 0],
      [r * 0.48, r * 0.21],
    ]);
    trace(ctx, [
      [-r * 0.14, -r * 0.58],
      [0, -r * 0.73],
      [r * 0.14, -r * 0.58],
    ]);
    ctx.restore();
  },
};

const debris = Array.from({ length: 78 }, (_, index) => ({
  angle: index * 2.399963,
  phase: (index * 0.173) % 1,
  depth: 0.26 + ((index * 0.487) % 1) * 0.8,
}));

function tunnel(drawing: Drawing, speed: number, quiet: boolean) {
  const { ctx, radius: r, t, color, opacity } = drawing;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 0.85;
  ctx.scale(1, 0.66);
  for (let level = 0; level < 9; level += 1) {
    const depth = (level / 9 + t * speed) % 1;
    const width = r * (0.18 + depth ** 2 * 3.7);
    ctx.globalAlpha = (1 - depth) * opacity * 0.35;
    polygon(ctx, 8, width, t * (quiet ? 0.045 : 0.21) + level * 0.009 + 0.19);
  }
  for (const particle of debris) {
    const depth = (particle.phase + t * speed * particle.depth) % 1;
    const inner = r * (0.09 + depth ** 2 * 4.9);
    const outer = inner + (quiet ? 0.015 : 0.25) * r * depth * particle.depth;
    ctx.globalAlpha = (1 - depth) * (0.24 + 0.37 * depth) * opacity;
    const x = Math.cos(particle.angle);
    const y = Math.sin(particle.angle);
    trace(ctx, [
      [x * inner, y * inner],
      [x * outer, y * outer],
    ]);
  }
  ctx.restore();
}

function eclipse(drawing: Drawing) {
  const { ctx, radius: r, t, opacity } = drawing;
  ctx.save();
  ctx.strokeStyle = "#f8ca85";
  ctx.shadowColor = "#dfa454";
  ctx.shadowBlur = 15;
  ctx.lineWidth = 1.8;
  ctx.globalAlpha = opacity * 0.9;
  orbit(ctx, r * 1.32, r * 1.21, -0.16, 0.24, TAU - 0.3);
  ctx.lineWidth = 0.7;
  ctx.globalAlpha = opacity * 0.5;
  orbit(ctx, r * 1.65, r * 1.45, 0.22, Math.PI * 0.97, TAU + 0.24);
  for (let index = 0; index < 6; index += 1) {
    const angle = (index * TAU) / 6 + t * 0.2;
    const x = Math.cos(angle);
    const y = Math.sin(angle);
    trace(ctx, [
      [x * r * 1.46, y * r * 1.46],
      [x * r * 1.64, y * r * 1.64],
    ]);
  }
  ctx.restore();
}

function drawFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  t: number,
  mode: TrialMode,
  grade: TalentGrade,
  color: string,
  phase: Phase,
) {
  ctx.clearRect(0, 0, width, height);
  ctx.save();
  ctx.translate(width * 0.5, height * (phase === "result" ? 0.39 : 0.46));
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  const radius = Math.min(width, height) * (phase === "result" ? 0.147 : 0.195);
  const drawing = { ctx, radius, t, color, opacity: 1 };

  if (phase === "scan") {
    const travel = easeOut(t / 2.35);
    ctx.rotate(-0.15 + 0.15 * travel);
    tunnel(
      { ...drawing, color: "#70ddff", opacity: 0.42 + travel * 0.43 },
      0.24,
      false,
    );
    ctx.strokeStyle = "#a9efff";
    ctx.globalAlpha = 0.76;
    ctx.lineWidth = 1.1;
    orbit(ctx, radius * 0.93, radius * 0.93, -t * 0.4, 0, TAU * travel);
    orbit(
      ctx,
      radius * 1.12,
      radius * 1.12,
      t * 0.23,
      2.9,
      2.9 + Math.PI * 0.71,
    );
    const line = (0.9 - travel * 1.8) * radius;
    trace(ctx, [
      [-radius * 1.19, line],
      [radius * 1.19, line],
    ]);
    polygon(ctx, 4, radius * 0.49, t * 0.22);
  } else {
    const open = phase === "result" ? 1 : easeOut(t / 1.15);
    const quiet = phase === "result";
    tunnel(
      { ...drawing, opacity: quiet ? 0.44 : 0.91 },
      quiet ? 0.05 : 0.46,
      quiet,
    );
    ctx.scale(0.5 + open * 0.5, 0.5 + open * 0.5);
    if (grade === "S") eclipse({ ...drawing, opacity: open });
    ctx.strokeStyle = color;
    ctx.shadowColor = color;
    ctx.shadowBlur = phase === "result" ? 9 : 18;
    ctx.lineWidth = phase === "result" ? 1.7 : 2.6;
    ctx.globalAlpha = 0.69 + 0.28 * open;
    if (grade === "NONE") {
      orbit(
        ctx,
        radius * 0.84,
        radius * 0.84,
        0.25,
        t * 0.29,
        t * 0.29 + Math.PI * 0.68,
      );
      orbit(
        ctx,
        radius * 0.84,
        radius * 0.84,
        0.25,
        Math.PI + t * 0.29,
        Math.PI * 1.72 + t * 0.29,
      );
      polygon(ctx, 4, radius * 0.42, Math.PI / 2);
    } else {
      bodies[mode]({ ...drawing, radius: radius * (0.48 + 0.52 * open) });
    }
  }
  ctx.restore();
}

export default function AwakeningCinematic({
  mode,
  grade,
  color,
  phase,
}: {
  mode: TrialMode;
  grade: TalentGrade;
  color: string;
  phase: Phase;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const node = canvas.current;
    const ctx = node?.getContext("2d");
    if (!node || !ctx) return;

    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    let frame: number | undefined;
    let width = 1;
    let height = 1;
    let elapsed = 0;
    let last: number | undefined;
    const maxTime = phase === "result" ? 2.8 : 5;

    const render = () =>
      drawFrame(
        ctx,
        width,
        height,
        motion.matches ? 1.9 : elapsed,
        mode,
        grade,
        color,
        phase,
      );

    const tick = (now: number) => {
      const delta = last === undefined ? 32 : now - last;
      if (delta >= 31) {
        last = now;
        elapsed += Math.min(delta / 1000, 0.07);
        render();
      }
      frame = elapsed < maxTime ? requestAnimationFrame(tick) : undefined;
    };
    const sync = () => {
      if (frame !== undefined) cancelAnimationFrame(frame);
      frame = undefined;
      last = undefined;
      render();
      if (!motion.matches && !document.hidden && elapsed < maxTime)
        frame = requestAnimationFrame(tick);
    };
    const resize = () => {
      const bounds = node.getBoundingClientRect();
      width = Math.max(1, bounds.width);
      height = Math.max(1, bounds.height);
      const ratio = Math.min(devicePixelRatio || 1, 1.5);
      node.width = Math.round(width * ratio);
      node.height = Math.round(height * ratio);
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      render();
    };
    const observer = new ResizeObserver(resize);
    observer.observe(node);
    resize();
    sync();
    motion.addEventListener("change", sync);
    document.addEventListener("visibilitychange", sync);
    return () => {
      if (frame !== undefined) cancelAnimationFrame(frame);
      observer.disconnect();
      motion.removeEventListener("change", sync);
      document.removeEventListener("visibilitychange", sync);
    };
  }, [mode, grade, color, phase]);

  return (
    <div
      className="preview-cinematic"
      data-phase={phase}
      data-grade={grade}
      data-mode={mode}
      style={{ "--cinema-color": color } as CSSProperties}
      aria-hidden="true"
    >
      <div className="cinema-city" />
      <div className="cinema-aperture" />
      <canvas ref={canvas} />
      <div className="cinema-vignette" />
      <div className="cinema-matte" />
    </div>
  );
}
