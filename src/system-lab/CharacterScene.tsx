import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import heroUrl from "./assets/hero.glb?url";
import { THEMES, type Theme, type Effects, type Ability } from "./state.ts";

export default function CharacterScene({
  theme,
  effects,
  region,
  pulse,
  reset,
}: {
  theme: Theme;
  effects: Effects;
  region: Ability["region"];
  pulse: number;
  reset: number;
}) {
  const mount = useRef<HTMLDivElement>(null);
  const current = useRef({ theme, effects, region, pulse });
  current.current = { theme, effects, region, pulse };
  const controls = useRef<OrbitControls | null>(null);
  const invalidate = useRef<() => void>(() => {});
  const [status, setStatus] = useState("loading");
  useEffect(() => {
    controls.current?.reset();
  }, [reset]);
  useEffect(() => {
    invalidate.current();
  }, [theme, effects, region, pulse, reset]);
  useEffect(() => {
    const node = mount.current!;
    let disposed = false,
      frame = 0,
      loaded = false,
      time = 0,
      previous = 0;
    let lastPulse = -1,
      pulseTime = 0;
    let renderer: THREE.WebGLRenderer;
    const geometries = new Set<THREE.BufferGeometry>();
    const materials = new Set<THREE.Material>();
    const textures = new Set<THREE.Texture>();
    const skeletons = new Set<THREE.Skeleton>();
    const collect = (object: THREE.Object3D) =>
      object.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return;
        geometries.add(o.geometry);
        for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
          materials.add(m);
          for (const value of Object.values(m))
            if (value instanceof THREE.Texture) textures.add(value);
        }
        if (o instanceof THREE.SkinnedMesh) skeletons.add(o.skeleton);
      });
    const release = () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
      skeletons.forEach((s) => s.dispose());
    };
    try {
      renderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: true,
        powerPreference: "low-power",
      });
    } catch {
      setStatus("fallback");
      return;
    }
    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.2;
    renderer.domElement.setAttribute(
      "aria-label",
      "完整骨骼角色三维预览，可左右拖动旋转",
    );
    renderer.domElement.setAttribute("role", "img");
    node.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 50);
    camera.position.set(0, 1.3, 6.2);
    const orbit = new OrbitControls(camera, renderer.domElement);
    controls.current = orbit;
    orbit.target.set(0, 0.1, 0);
    orbit.enableZoom = false;
    orbit.enablePan = false;
    orbit.minPolarAngle = 1.05;
    orbit.maxPolarAngle = 1.8;
    orbit.enableDamping = true;
    orbit.dampingFactor = 0.06;
    orbit.update();
    orbit.saveState();
    renderer.domElement.style.touchAction = "pan-y";
    scene.add(new THREE.AmbientLight(0xc2d7ff, 1.1));
    const key = new THREE.DirectionalLight(0xd1e7ff, 3.4);
    key.position.set(2, 4, 4);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0x96a0ff, 4);
    rim.position.set(-3, 1, -2);
    scene.add(rim);
    const point = new THREE.PointLight(0x7de9ff, 8, 9);
    point.position.set(0, -0.8, 2);
    scene.add(point);
    const holder = new THREE.Group();
    scene.add(holder);
    const uniform = {
      time: { value: 0 },
      accent: { value: new THREE.Color(THEMES.a.accent) },
      scan: { value: -10 },
    };
    const skin = new THREE.MeshStandardMaterial({
      color: 0x6c8fa8,
      metalness: 0.65,
      roughness: 0.31,
      emissive: 0x163c51,
      emissiveIntensity: 0.4,
    });
    skin.onBeforeCompile = (shader) => {
      shader.uniforms.uLabTime = uniform.time;
      shader.uniforms.uLabAccent = uniform.accent;
      shader.uniforms.uLabScan = uniform.scan;
      shader.vertexShader = "varying vec3 vLabPos;\n" + shader.vertexShader;
      shader.vertexShader = shader.vertexShader.replace(
        "#include <project_vertex>",
        "#include <project_vertex>\nvLabPos = (modelMatrix * vec4(transformed, 1.0)).xyz;",
      );
      shader.fragmentShader =
        "varying vec3 vLabPos; uniform float uLabTime; uniform vec3 uLabAccent; uniform float uLabScan;\n" +
        shader.fragmentShader;
      shader.fragmentShader = shader.fragmentShader.replace(
        "#include <emissivemap_fragment>",
        "#include <emissivemap_fragment>\nfloat scan = exp(-100.0 * pow(vLabPos.y - uLabScan, 2.0)); float bands = pow(0.5 + 0.5 * sin(vLabPos.y * 140.0), 18.0) * 0.06; totalEmissiveRadiance += uLabAccent * (scan * 2.0 + bands);",
      );
    };
    materials.add(skin);
    const rings = new THREE.Group();
    rings.position.y = -1.12;
    scene.add(rings);
    const ringMat = new THREE.MeshBasicMaterial({
      color: THEMES.a.accent,
      transparent: true,
      opacity: 0.65,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const secondary = ringMat.clone();
    secondary.opacity = 0.22;
    materials.add(ringMat);
    materials.add(secondary);
    for (const [i, radius] of [0.7, 0.94, 1.15, 1.36].entries()) {
      const geo = new THREE.RingGeometry(
        radius,
        radius + (i === 2 ? 0.02 : 0.007),
        128,
      );
      geometries.add(geo);
      const mesh = new THREE.Mesh(geo, i % 2 ? secondary : ringMat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.y = i * 0.008;
      rings.add(mesh);
    }
    const ticks = new THREE.BufferGeometry();
    const tickPositions: number[] = [];
    for (let i = 0; i < 80; i++) {
      const a = (i / 80) * Math.PI * 2;
      for (const r of [1.04, i % 5 === 0 ? 1.18 : 1.1])
        tickPositions.push(Math.cos(a) * r, 0.035, Math.sin(a) * r);
    }
    ticks.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(tickPositions, 3),
    );
    geometries.add(ticks);
    const tickMat = new THREE.LineBasicMaterial({
      color: THEMES.a.accent,
      transparent: true,
      opacity: 0.65,
    });
    materials.add(tickMat);
    rings.add(new THREE.LineSegments(ticks, tickMat));
    const haloGeo = new THREE.TorusGeometry(1.43, 0.009, 6, 160);
    geometries.add(haloGeo);
    const halo = new THREE.Mesh(haloGeo, secondary);
    halo.position.y = 0.2;
    halo.rotation.y = 0.2;
    scene.add(halo);
    const particlesGeo = new THREE.BufferGeometry();
    const p: number[] = [];
    for (let i = 0; i < 150; i++) {
      const a = i * 2.39996,
        r = 1.2 + (i % 17) / 17;
      p.push(
        Math.cos(a) * r,
        ((i % 37) / 37) * 3.2 - 1.4,
        Math.sin(a) * r - 0.6,
      );
    }
    particlesGeo.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(p, 3),
    );
    geometries.add(particlesGeo);
    const particleMat = new THREE.PointsMaterial({
      color: THEMES.a.accent,
      size: 0.014,
      transparent: true,
      opacity: 0.7,
    });
    materials.add(particleMat);
    const particles = new THREE.Points(particlesGeo, particleMat);
    scene.add(particles);
    const highlightGeo = new THREE.TorusGeometry(0.29, 0.005, 6, 80);
    geometries.add(highlightGeo);
    const highlightMat = new THREE.MeshBasicMaterial({
      color: THEMES.a.accent,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    materials.add(highlightMat);
    const highlight = new THREE.Mesh(highlightGeo, highlightMat);
    highlight.position.z = 0.28;
    scene.add(highlight);
    const loader = new GLTFLoader();
    loader.load(
      heroUrl,
      (gltf) => {
        collect(gltf.scene);
        if (disposed) {
          release();
          return;
        }
        gltf.scene.traverse((obj) => {
          if (obj instanceof THREE.Mesh) obj.material = skin;
        });
        // Pose the actual skinned character into a relaxed A stance, rather than a rigid T.
        gltf.scene.updateMatrixWorld(true);
        for (const name of ["upperarm_l", "upperarm_r"]) {
          const arm = gltf.scene.getObjectByName(name);
          if (!arm?.parent || !arm.children[0]) continue;
          const start = arm.getWorldPosition(new THREE.Vector3());
          const end = arm.children[0].getWorldPosition(new THREE.Vector3());
          const parent = arm.parent.getWorldQuaternion(new THREE.Quaternion());
          const delta = new THREE.Quaternion().setFromAxisAngle(
            new THREE.Vector3(0, 0, 1),
            end.x > start.x ? -0.93 : 0.93,
          );
          const localDelta = parent
            .clone()
            .invert()
            .multiply(delta)
            .multiply(parent);
          arm.quaternion.premultiply(localDelta);
          gltf.scene.updateMatrixWorld(true);
        }
        holder.add(gltf.scene);
        holder.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(gltf.scene),
          size = box.getSize(new THREE.Vector3());
        const scale = 2.55 / size.y;
        gltf.scene.scale.multiplyScalar(scale);
        const center = box.getCenter(new THREE.Vector3()).multiplyScalar(scale);
        gltf.scene.position.sub(center);
        gltf.scene.position.y += 0.17;
        holder.rotation.y = -0.16;
        loaded = true;
        setStatus("ready");
        renderOnce();
      },
      undefined,
      () => {
        if (!disposed) {
          setStatus("fallback");
          cancelAnimationFrame(frame);
        }
      },
    );
    const size = () => {
      if (disposed) return;
      const w = node.clientWidth,
        h = node.clientHeight;
      renderer.setPixelRatio(
        Math.min(
          devicePixelRatio,
          current.current.effects === "full" ? 1.5 : 1,
        ),
      );
      renderer.setSize(w, h);
      camera.aspect = w / Math.max(h, 1);
      camera.updateProjectionMatrix();
      renderer.render(scene, camera);
    };
    const observer = new ResizeObserver(size);
    observer.observe(node);
    size();
    const renderOnce = () => {
      const { theme: t, effects: fx, region: r, pulse: pul } = current.current;
      const color = new THREE.Color(THEMES[t].accent);
      uniform.accent.value.copy(color);
      ringMat.color.copy(color);
      secondary.color.copy(color);
      tickMat.color.copy(color);
      particleMat.color.copy(color);
      highlightMat.color.copy(color);
      point.color.copy(color);
      skin.color.set(t === "c" ? "#9b86b1" : t === "b" ? "#638f91" : "#7f96c3");
      skin.emissive.set(t === "c" ? "#35264a" : "#103342");
      if (pul !== lastPulse) {
        lastPulse = pul;
        pulseTime = time;
      }
      const elapsed = time - pulseTime;
      highlight.position.y = {
        head: 1.15,
        chest: 0.48,
        arms: 0.35,
        legs: -0.65,
      }[r];
      highlight.scale.setScalar(1 + Math.sin(elapsed * 3) * 0.08);
      highlightMat.opacity =
        fx === "static" ? 0.3 : Math.max(0.18, 0.65 - elapsed * 0.1);
      uniform.scan.value = fx === "static" ? -10 : 1.5 - (elapsed % 8) * 0.4;
      uniform.time.value = time;
      particles.visible = fx === "full";
      halo.visible = t !== "b";
      halo.rotation.z = fx === "static" ? 0 : time * 0.04;
      if (fx !== "static") {
        rings.rotation.y = time * 0.08;
        particles.rotation.y = time * 0.025;
      }
      orbit.update();
      renderer.render(scene, camera);
    };
    let dirty = true;
    invalidate.current = () => {
      dirty = true;
    };
    orbit.addEventListener("change", invalidate.current);
    const tick = (timestamp: number) => {
      if (disposed) return;
      frame = requestAnimationFrame(tick);
      const fx = current.current.effects;
      const interval = fx === "full" ? 1000 / 40 : 1000 / 24;
      if (document.hidden || timestamp - previous < interval) return;
      if (fx === "static" && !dirty) return;
      const delta = Math.min((timestamp - previous) / 1000, 0.1);
      previous = timestamp;
      if (fx !== "static") time += delta;
      if (loaded) {
        dirty = false;
        renderOnce();
      }
    };
    frame = requestAnimationFrame(tick);
    const lost = (e: Event) => {
      e.preventDefault();
      cancelAnimationFrame(frame);
      setStatus("fallback");
    };
    renderer.domElement.addEventListener("webglcontextlost", lost);
    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      observer.disconnect();
      orbit.removeEventListener("change", invalidate.current);
      orbit.dispose();
      controls.current = null;
      invalidate.current = () => {};
      renderer.domElement.removeEventListener("webglcontextlost", lost);
      release();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, []);
  return (
    <div className="character-canvas" data-renderer={status}>
      <div ref={mount} className="webgl-mount" hidden={status === "fallback"} />
      {status === "loading" && <div className="scene-loading">角色载入中…</div>}
      {status === "fallback" && (
        <div className="scene-fallback">
          <svg viewBox="0 0 240 340" role="img" aria-label="二维角色兼容视图">
            <defs>
              <linearGradient id="silhouette" x2="1" y2="1">
                <stop stopColor="currentColor" stopOpacity=".6" />
                <stop offset="1" stopColor="currentColor" stopOpacity=".08" />
              </linearGradient>
            </defs>
            <circle cx="120" cy="50" r="25" />
            <path
              d="m98 82-28 22-30 80 18 9 40-63-6 83 8 104h19l3-97 8 97h19l7-104-8-83 40 63 18-9-30-80-28-22Z"
              fill="url(#silhouette)"
            />
            <ellipse cx="122" cy="324" rx="93" ry="12" fill="none" />
            <path d="M24 124h192M24 220h192" strokeDasharray="3 5" />
          </svg>
          <span>二维兼容视图 · 能力与操作完整可用</span>
        </div>
      )}
    </div>
  );
}
