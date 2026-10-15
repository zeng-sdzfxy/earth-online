import { useEffect, useRef } from "react";
export default function AwakeningVFX({
  color,
  phase,
  revealed,
}: {
  color: string;
  phase: number;
  revealed: boolean;
}) {
  const canvas = useRef<HTMLCanvasElement>(null),
    state = useRef({ color, phase, revealed });
  state.current = { color, phase, revealed };
  useEffect(() => {
    const node = canvas.current!,
      context = node.getContext("2d");
    if (!context) return;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let frame = 0,
      start = performance.now(),
      burstAt = 0,
      width = 0,
      height = 0;
    const particles = Array.from({ length: 210 }, (_, i) => ({
      angle: i * 2.399963,
      radius: 0.2 + ((i * 37) % 100) / 100,
      speed: 0.25 + (i % 7) * 0.09,
      size: 1 + (i % 3),
    }));
    const resize = () => {
      width = innerWidth;
      height = innerHeight;
      const dpr = Math.min(devicePixelRatio, 1.5);
      node.width = width * dpr;
      node.height = height * dpr;
      node.style.width = width + "px";
      node.style.height = height + "px";
      context.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    addEventListener("resize", resize);
    const draw = (now: number) => {
      const s = state.current,
        t = reduced ? 0 : (now - start) / 1000,
        cx = width / 2,
        cy = height * 0.4;
      context.clearRect(0, 0, width, height);
      context.globalCompositeOperation = "lighter";
      if (s.revealed && !burstAt) burstAt = now;
      const burst = burstAt ? (now - burstAt) / 1000 : 0;
      for (const p of particles) {
        const distance = s.revealed
          ? 70 +
            ((p.radius + burst * p.speed) % 1.3) *
              Math.max(width, height) *
              0.65
          : 30 +
            ((p.radius - t * 0.1 * p.speed + 10) % 1) *
              Math.max(width, height) *
              0.65;
        const angle = p.angle + t * 0.07;
        const x = cx + Math.cos(angle) * distance,
          y = cy + Math.sin(angle) * distance * 0.67;
        context.beginPath();
        context.fillStyle = s.color;
        context.globalAlpha = s.revealed ? 0.4 : 0.15 + s.phase * 0.09;
        context.arc(x, y, p.size * 0.65, 0, Math.PI * 2);
        context.fill();
        if (s.phase > 0 && !reduced) {
          context.beginPath();
          context.strokeStyle = s.color;
          context.lineWidth = 0.7;
          context.moveTo(x, y);
          context.lineTo(
            x + Math.cos(angle) * (s.revealed ? 16 : 8 + s.phase * 8),
            y + Math.sin(angle) * 12,
          );
          context.stroke();
        }
      }
      if (s.phase >= 2 && !reduced) {
        for (let j = 0; j < 6; j++) {
          context.beginPath();
          context.globalAlpha = 0.22;
          context.strokeStyle = s.color;
          context.lineWidth = 1.2;
          const a = (j * Math.PI) / 3 + t * 0.16;
          for (let k = 0; k < 16; k++) {
            const r = 55 + k * 13,
              x = cx + Math.cos(a) * r + Math.sin(k * 2.7 + t * 3) * 6,
              y = cy + Math.sin(a) * r * 0.72 + Math.cos(k * 2.2 + t * 3) * 6;
            k ? context.lineTo(x, y) : context.moveTo(x, y);
          }
          context.stroke();
        }
      }
      if (s.revealed && burst < 2 && !reduced) {
        for (let i = 0; i < 3; i++) {
          context.beginPath();
          context.globalAlpha = Math.max(0, 1 - burst / 2) * 0.22;
          context.strokeStyle = s.color;
          context.lineWidth = 2;
          context.ellipse(
            cx,
            cy,
            Math.max(2, burst * 220 + i * 35),
            Math.max(2, burst * 160 + i * 25),
            0,
            0,
            Math.PI * 2,
          );
          context.stroke();
        }
      }
      context.globalAlpha = 1;
      frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(frame);
      removeEventListener("resize", resize);
    };
  }, []);
  return <canvas ref={canvas} className="awakening-vfx" aria-hidden="true" />;
}
