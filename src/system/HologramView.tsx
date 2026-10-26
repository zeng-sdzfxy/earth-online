import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { Pause, Play, RotateCcw, ScanLine } from "lucide-react";
import { createHolographicScene } from "./holographic-scene.ts";
import { scanFrame, type BodyRegion } from "./host-panel.ts";

export interface HologramProps {
  region?: BodyRegion;
  pulseKey?: number;
  scanKey?: number;
  weakHead?: boolean;
  strongChest?: boolean;
  strongLimbs?: boolean;
}
export default function HologramView(props: HologramProps) {
  const mount = useRef<HTMLDivElement>(null);
  const controls = useRef<OrbitControls | null>(null);
  const latest = useRef(props);
  latest.current = props;
  const reduced = useRef(
    matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  const [rotating, setRotating] = useState(!reduced.current);
  const [effects, setEffects] = useState(!reduced.current);
  const [fallback, setFallback] = useState(false);
  const [phase, setPhase] = useState("intro");
  const [run, setRun] = useState(0);
  const animation = useRef({
    start: performance.now(),
    pulse: 0,
    id: crypto.randomUUID(),
  });
  useEffect(() => {
    animation.current = {
      ...animation.current,
      start: performance.now(),
      id: crypto.randomUUID(),
    };
  }, [props.scanKey, run]);
  useEffect(() => {
    animation.current.pulse = performance.now();
  }, [props.pulseKey]);
  useEffect(() => {
    if (controls.current) controls.current.autoRotate = rotating;
  }, [rotating]);
  const effectsRef = useRef(effects);
  effectsRef.current = effects;
  useEffect(() => {
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    const change = () => {
      reduced.current = media.matches;
      if (media.matches) {
        setRotating(false);
        setEffects(false);
      }
    };
    media.addEventListener("change", change);
    return () => media.removeEventListener("change", change);
  }, []);
  useEffect(() => {
    const node = mount.current!;
    let renderer: THREE.WebGLRenderer | undefined;
    let disposeScene = () => {};
    let frame = 0,
      phaseNow = "",
      emitted = "",
      last = 0;
    let scene: THREE.Scene,
      camera: THREE.PerspectiveCamera,
      view: ReturnType<typeof createHolographicScene>;
    const contextLost = (event: Event) => {
      event.preventDefault();
      setFallback(true);
    };
    try {
      renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
      renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
      renderer.domElement.setAttribute("role", "img");
      renderer.domElement.setAttribute(
        "aria-label",
        "T站姿全息人体，可拖动旋转与滚轮缩放",
      );
      renderer.domElement.addEventListener("webglcontextlost", contextLost);
      node.appendChild(renderer.domElement);
      scene = new THREE.Scene();
      camera = new THREE.PerspectiveCamera(36, 1, 0.1, 50);
      camera.position.set(0, 0.15, 6.4);
      const orbit = new OrbitControls(camera, renderer.domElement);
      controls.current = orbit;
      orbit.enablePan = false;
      orbit.enableDamping = true;
      orbit.autoRotate = !reduced.current;
      orbit.autoRotateSpeed = 0.7;
      orbit.minDistance = 4.7;
      orbit.maxDistance = 8;
      orbit.minPolarAngle = 0.9;
      orbit.maxPolarAngle = 2.1;
      orbit.saveState();
      view = createHolographicScene(scene);
      disposeScene = () => {
        orbit.dispose();
        view.dispose();
      };
    } catch {
      setFallback(true);
      renderer?.dispose();
      renderer?.domElement.remove();
      renderer = undefined;
    }
    const resize = () => {
      if (!renderer) return;
      const r = node.getBoundingClientRect();
      renderer.setSize(r.width, r.height);
      camera.aspect = r.width / Math.max(1, r.height);
      camera.updateProjectionMatrix();
    };
    const observer = new ResizeObserver(resize);
    observer.observe(node);
    resize();
    const animate = (now: number) => {
      frame = requestAnimationFrame(animate);
      if (document.hidden || now - last < 33) return;
      const delta = Math.min((now - last) / 1000, 0.1);
      last = now;
      const elapsed = now - animation.current.start;
      const scan = scanFrame(elapsed, reduced.current);
      if (phaseNow !== scan.phase) {
        phaseNow = scan.phase;
        setPhase(scan.phase);
      }
      if (scan.progress === 1 && emitted !== animation.current.id) {
        emitted = animation.current.id;
        window.dispatchEvent(
          new CustomEvent("earth-online:scan-complete", {
            detail: { id: emitted },
          }),
        );
      }
      if (renderer && !renderer.getContext().isContextLost()) {
        const p = latest.current;
        const pulse = reduced.current
          ? 0
          : Math.max(0, 1 - (now - animation.current.pulse) / 700);
        view.update(
          reduced.current ? 0 : now / 1000,
          scan.height,
          scan.phase === "scanning",
          elapsed,
          effectsRef.current && !reduced.current,
          p.region ?? "head",
          pulse,
          !!p.weakHead,
          !!p.strongChest,
          !!p.strongLimbs,
        );
        controls.current?.update(delta);
        renderer.render(scene, camera);
      }
    };
    frame = requestAnimationFrame(animate);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      disposeScene();
      controls.current = null;
      if (renderer) {
        renderer.domElement.removeEventListener(
          "webglcontextlost",
          contextLost,
        );
        renderer.dispose();
        renderer.domElement.remove();
      }
    };
  }, []);
  return (
    <div className={`hologram hologram-v2 scan-phase-${phase}`}>
      <div className="hologram-caption">
        LIFE SOURCE / 生命本源 <span>LIVE</span>
      </div>
      <div ref={mount} className="hologram-canvas" />
      {fallback && (
        <svg
          className="hologram-fallback"
          viewBox="0 0 260 320"
          role="img"
          aria-label="T站姿人体二维兼容视图"
        >
          <circle cx="130" cy="40" r="20" />
          <path d="M118 65L20 70V87L107 90L110 185L99 285H119L130 200L141 285H161L150 185L153 90L240 87V70L142 65ZM130 65V190M108 110H152M111 160H149" />
          <ellipse cx="130" cy="300" rx="80" ry="10" />
        </svg>
      )}
      {props.weakHead && (
        <span className="body-annotation weakness">资质短板，待打磨</span>
      )}
      {props.strongChest && (
        <span className="body-annotation gift">优质天赋 ⭐</span>
      )}
      <div className="scan-status" role="status">
        {phase === "scanning"
          ? "【检测到】正在读取宿主生命轨迹…"
          : phase === "complete"
            ? "【叮！宿主信息录入完毕】"
            : "全息投影已连接 · 游戏化人体示意"}
      </div>
      {phase === "intro" && (
        <div className="scan-intro" role="status">
          <ScanLine size={32} />
          <span>【叮！启动深度生命扫描……】</span>
        </div>
      )}
      <div className="hologram-controls">
        <button
          className="subtle-button"
          onClick={() => setRotating((v) => !v)}
          disabled={fallback}
        >
          {rotating ? <Pause size={14} /> : <Play size={14} />}{" "}
          {rotating ? "暂停自转" : "开始自转"}
        </button>
        <button
          className="icon-button"
          aria-label="复位人体视角"
          disabled={fallback}
          onClick={() => controls.current?.reset()}
        >
          <RotateCcw size={16} />
        </button>
        <button className="subtle-button" onClick={() => setRun((v) => v + 1)}>
          <ScanLine size={14} />
          重新扫描
        </button>
      </div>
      <label className="hologram-effects">
        <input
          type="checkbox"
          checked={effects}
          onChange={(e) => setEffects(e.target.checked)}
        />
        粒子与色散特效
      </label>
      <small>
        {fallback
          ? "当前设备使用兼容视图，数值与流程完整可用"
          : "缓慢自转 · 拖动旋转 · 滚轮缩放 · 扫描不改变真实数据"}
      </small>
    </div>
  );
}
