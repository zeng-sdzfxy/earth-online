import { useEffect, useRef } from "react";
import "./home-cinematic.css";

const TAU = Math.PI * 2;
const sparks = Array.from({ length: 30 }, (_, index) => ({
  seed: (index * 0.618034) % 1,
  lane: (index * 0.381966) % 1,
  size: 0.7 + ((index * 0.78313) % 1) * 1.8,
}));
const traffic = [
  { altitude: 0.72, spread: 0.28, speed: 0.29, start: 0.06 },
  { altitude: 0.58, spread: 0.38, speed: 0.23, start: 0.49 },
  { altitude: 0.91, spread: 0.54, speed: 0.17, start: 0.66 },
  { altitude: 0.42, spread: 0.47, speed: 0.24, start: 0.83 },
];

function sceneLights(
  context: CanvasRenderingContext2D,
  width: number,
  height: number,
  time: number,
  variant: string,
  driftX: number,
  driftY: number,
) {
  context.clearRect(0, 0, width, height);
  const compact = width < 650;
  const x = width * (compact ? 0.71 : 0.745) + driftX * 4;
  const y = height * (compact ? 0.31 : 0.36) + driftY * 2;
  const radius = Math.min(width, height) * (compact ? 0.16 : 0.155);
  const gold = variant === "dawn";
  const primary = gold
    ? "#f5ce8b"
    : variant === "signal"
      ? "#bdf9ca"
      : "#a5efff";
  const secondary = gold ? "#ffae67" : "#55b7f0";
  context.lineCap = "round";
  context.strokeStyle = primary;

  for (const lane of traffic) {
    const end = (time * lane.speed + lane.start) % 1;
    const start = Math.max(0, end - 0.18 - end * 0.075);
    const point = (depth: number) => {
      const f = depth ** 1.65;
      return [
        x + f * width * lane.spread,
        y +
          f * (height * lane.altitude - y) -
          Math.sin(depth * Math.PI) * (5 + lane.spread * 18),
      ] as const;
    };
    context.beginPath();
    context.moveTo(...point(start));
    for (let step = 1; step <= 7; step += 1)
      context.lineTo(...point(start + ((end - start) * step) / 7));
    context.strokeStyle = secondary;
    context.globalAlpha = 0.19 + end * 0.24;
    context.lineWidth = 3.2 + end * 3.8;
    context.stroke();
    context.strokeStyle = primary;
    context.lineWidth = 0.85 + end * 1.55;
    context.globalAlpha = 0.37 + end * 0.35;
    context.stroke();
  }

  const opening = (time * 0.45) % 1;
  context.strokeStyle = primary;
  for (let ring = 0; ring < 3; ring += 1) {
    const spread = (opening + ring / 3) % 1;
    context.beginPath();
    context.ellipse(
      x,
      y,
      radius * (0.21 + spread * 1.05),
      radius * (0.077 + spread * 0.39),
      -0.14,
      0.17,
      TAU - 0.33,
    );
    context.globalAlpha = (1 - spread) ** 1.6 * 0.47;
    context.lineWidth = 0.7 + (1 - spread) * 0.8;
    context.stroke();
  }

  context.beginPath();
  context.moveTo(x, y - radius * (1.05 + Math.sin(time * 1.25) * 0.07));
  context.lineTo(x, y + radius * 0.65);
  context.lineWidth = 0.8;
  context.globalAlpha = 0.38;
  context.stroke();

  const lens = context.createRadialGradient(x, y, 0, x, y, radius * 0.43);
  lens.addColorStop(0, primary);
  lens.addColorStop(0.08, secondary);
  lens.addColorStop(1, "transparent");
  context.fillStyle = lens;
  context.globalAlpha = 0.5 + Math.sin(time * 1.65) * 0.21;
  context.fillRect(x - radius, y - radius, radius * 2, radius * 2);

  context.fillStyle = primary;
  for (const dot of sparks) {
    const phase = (dot.seed + time * (0.064 + dot.lane * 0.038)) % 1;
    const positionX = width * (0.28 + phase * 0.78) + driftX * 2 * dot.size;
    const positionY =
      height * (0.1 + dot.lane * 0.76) -
      Math.sin(phase * 3.3 + dot.seed * TAU) * height * 0.09 +
      driftY * dot.size;
    context.globalAlpha = Math.sin(phase * Math.PI) * (0.2 + dot.lane * 0.45);
    context.fillRect(
      positionX,
      positionY,
      dot.size * (1 + phase * 2.7),
      dot.size * 0.63,
    );
  }
  context.globalAlpha = 1;
}

export default function HomeCinematic({
  art,
  variant,
}: {
  art: string;
  variant: string;
}) {
  const layer = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const node = layer.current;
    const drawing = canvas.current;
    if (!node || !drawing) return;
    const context = drawing.getContext("2d");
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    const finePointer = matchMedia("(pointer: fine)");
    const stage = node.parentElement;
    let visible = false;
    let width = 1;
    let height = 1;
    let frame: number | undefined;
    let last: number | undefined;
    let clock = 0;
    let positionX = 0;
    let positionY = 0;
    let targetX = 0;
    let targetY = 0;

    const tick = (now: number) => {
      const delta = last === undefined ? 32 : now - last;
      if (delta >= 30) {
        last = now;
        clock += Math.min(delta / 1000, 0.075);
        positionX += (targetX - positionX) * 0.12;
        positionY += (targetY - positionY) * 0.12;
        node.style.setProperty("--home-drift-x", positionX.toFixed(2) + "px");
        node.style.setProperty("--home-drift-y", positionY.toFixed(2) + "px");
        if (context)
          sceneLights(
            context,
            width,
            height,
            clock,
            variant,
            positionX,
            positionY,
          );
      }
      frame = requestAnimationFrame(tick);
    };

    const sync = () => {
      const active =
        visible &&
        !document.hidden &&
        width > 1 &&
        height > 1 &&
        !motion.matches;
      node.dataset.motion = motion.matches
        ? "reduced"
        : active
          ? "running"
          : "paused";
      if (active && frame === undefined) frame = requestAnimationFrame(tick);
      if (!active && frame !== undefined) {
        cancelAnimationFrame(frame);
        frame = undefined;
        last = undefined;
      }
    };

    const resize = () => {
      const bounds = node.getBoundingClientRect();
      width = Math.max(1, bounds.width);
      height = Math.max(1, bounds.height);
      const ratio = Math.min(devicePixelRatio || 1, 1.45);
      drawing.width = Math.round(width * ratio);
      drawing.height = Math.round(height * ratio);
      context?.setTransform(ratio, 0, 0, ratio, 0, 0);
      sync();
    };

    const steer = (event: PointerEvent) => {
      if (!finePointer.matches || node.dataset.motion !== "running") return;
      const bounds = node.getBoundingClientRect();
      targetX = ((event.clientX - bounds.left) / width - 0.5) * 8;
      targetY = ((event.clientY - bounds.top) / height - 0.5) * 5;
    };

    const center = () => {
      targetX = 0;
      targetY = 0;
    };

    const intersection = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      sync();
    });
    const dimensions = new ResizeObserver(resize);
    intersection.observe(node);
    dimensions.observe(node);
    motion.addEventListener("change", sync);
    document.addEventListener("visibilitychange", sync);
    stage?.addEventListener("pointermove", steer, { passive: true });
    stage?.addEventListener("pointerleave", center);
    resize();

    return () => {
      if (frame !== undefined) cancelAnimationFrame(frame);
      intersection.disconnect();
      dimensions.disconnect();
      motion.removeEventListener("change", sync);
      document.removeEventListener("visibilitychange", sync);
      stage?.removeEventListener("pointermove", steer);
      stage?.removeEventListener("pointerleave", center);
    };
  }, [variant]);

  return (
    <div
      className="home-cinematic"
      ref={layer}
      data-variant={variant}
      data-motion="paused"
      aria-hidden="true"
    >
      <div className="home-parallax">
        <img className="home-camera" src={art} alt="" draggable={false} />
      </div>
      <div className="home-airglow" />
      <div className="home-signal-sweep" />
      <canvas className="home-cinematic-trails" ref={canvas} />
      <div className="home-cinematic-shade" />
    </div>
  );
}
