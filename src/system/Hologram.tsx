import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { Pause, Play, RotateCcw } from "lucide-react";

export default function Hologram() {
  const mount = useRef<HTMLDivElement>(null),
    controlsRef = useRef<OrbitControls | null>(null);
  const [fallback, setFallback] = useState(false);
  const [rotating, setRotating] = useState(
    !matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  useEffect(() => {
    if (controlsRef.current) controlsRef.current.autoRotate = rotating;
  }, [rotating]);
  useEffect(() => {
    const node = mount.current!;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      setFallback(true);
      return;
    }
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 100);
    camera.position.set(0, 0.15, 6.5);
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.7));
    renderer.setClearColor(0x000000, 0);
    renderer.domElement.setAttribute("aria-label", "可拖动旋转的全息宿主人体");
    renderer.domElement.setAttribute("role", "img");
    node.appendChild(renderer.domElement);
    const controls = new OrbitControls(camera, renderer.domElement);
    controlsRef.current = controls;
    controls.enablePan = false;
    controls.enableDamping = true;
    controls.autoRotate = !matchMedia("(prefers-reduced-motion: reduce)")
      .matches;
    // OrbitControls uses 60 / speed seconds per revolution.
    controls.autoRotateSpeed = 12;
    controls.minDistance = 4.5;
    controls.maxDistance = 8;
    controls.minPolarAngle = 0.9;
    controls.maxPolarAngle = 2.1;
    controls.target.set(0, 0, 0);
    const body = new THREE.Group();
    scene.add(body);
    const material = new THREE.MeshBasicMaterial({
      color: 0x64dcca,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
    });
    const lineMaterial = new THREE.LineBasicMaterial({
      color: 0x94f1e7,
      transparent: true,
      opacity: 0.62,
    });
    function mesh(
      geometry: THREE.BufferGeometry,
      position: THREE.Vector3,
      scale?: THREE.Vector3,
    ) {
      const part = new THREE.Mesh(geometry, material);
      part.position.copy(position);
      if (scale) part.scale.copy(scale);
      body.add(part);
      const edges = new THREE.LineSegments(
        new THREE.EdgesGeometry(geometry, 25),
        lineMaterial,
      );
      part.add(edges);
      return part;
    }
    function joint(x: number, y: number, z: number, r = 0.08) {
      return mesh(
        new THREE.SphereGeometry(r, 18, 12),
        new THREE.Vector3(x, y, z),
      );
    }
    function limb(a: THREE.Vector3, b: THREE.Vector3, r1: number, r2: number) {
      const part = mesh(
        new THREE.CylinderGeometry(r1, r2, a.distanceTo(b), 12),
        a.clone().add(b).multiplyScalar(0.5),
      );
      part.quaternion.setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        b.clone().sub(a).normalize(),
      );
      return part;
    }
    mesh(
      new THREE.LatheGeometry(
        [
          new THREE.Vector2(0.18, -0.24),
          new THREE.Vector2(0.29, -0.05),
          new THREE.Vector2(0.27, 0.2),
          new THREE.Vector2(0.22, 0.4),
          new THREE.Vector2(0.34, 0.67),
          new THREE.Vector2(0.37, 0.86),
          new THREE.Vector2(0.25, 0.99),
        ],
        24,
      ),
      new THREE.Vector3(),
    );
    mesh(
      new THREE.CylinderGeometry(0.1, 0.12, 0.19, 12),
      new THREE.Vector3(0, 1.08, 0),
    );
    mesh(
      new THREE.SphereGeometry(0.235, 24, 20),
      new THREE.Vector3(0, 1.36, 0),
      new THREE.Vector3(0.87, 1.15, 0.88),
    );
    for (const sign of [-1, 1]) {
      const shoulder = new THREE.Vector3(sign * 0.38, 0.86, 0),
        elbow = new THREE.Vector3(sign * 0.53, 0.3, 0.02),
        hand = new THREE.Vector3(sign * 0.58, -0.2, 0.04);
      joint(shoulder.x, shoulder.y, 0, 0.12);
      limb(shoulder, elbow, 0.09, 0.12);
      joint(elbow.x, elbow.y, elbow.z, 0.075);
      limb(elbow, hand, 0.06, 0.09);
      mesh(
        new THREE.SphereGeometry(0.07, 16, 12),
        hand,
        new THREE.Vector3(0.75, 1.45, 0.7),
      );
      const hip = new THREE.Vector3(sign * 0.16, -0.18, 0),
        knee = new THREE.Vector3(sign * 0.17, -0.83, 0.02),
        ankle = new THREE.Vector3(sign * 0.18, -1.4, 0);
      limb(hip, knee, 0.105, 0.155);
      joint(knee.x, knee.y, knee.z, 0.095);
      limb(knee, ankle, 0.065, 0.1);
      mesh(
        new THREE.SphereGeometry(0.09, 16, 12),
        new THREE.Vector3(sign * 0.18, -1.47, 0.09),
        new THREE.Vector3(1, 0.6, 1.8),
      );
      const eye = new THREE.Mesh(
        new THREE.SphereGeometry(0.018, 8, 8),
        new THREE.MeshBasicMaterial({ color: 0xd0fff7 }),
      );
      eye.position.set(sign * 0.074, 1.38, 0.196);
      body.add(eye);
    }
    const spine = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(0, -0.15, 0.245),
        new THREE.Vector3(0, 0.65, 0.25),
        new THREE.Vector3(0, 0.92, 0.18),
      ]),
      new THREE.LineBasicMaterial({ color: 0xc0fff1 }),
    );
    body.add(spine);
    for (const radius of [0.62, 0.87, 1.08]) {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(radius, 0.006, 6, 80),
        new THREE.MeshBasicMaterial({
          color: 0x66b3be,
          transparent: true,
          opacity: 0.4,
        }),
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.y = -1.53;
      scene.add(ring);
    }
    const scan = new THREE.Mesh(
      new THREE.TorusGeometry(0.55, 0.006, 6, 60),
      new THREE.MeshBasicMaterial({
        color: 0x97f4e1,
        transparent: true,
        opacity: 0.35,
      }),
    );
    scan.rotation.x = Math.PI / 2;
    scene.add(scan);
    const resize = () => {
      const rect = node.getBoundingClientRect();
      renderer.setSize(rect.width, rect.height);
      camera.aspect = rect.width / Math.max(1, rect.height);
      camera.updateProjectionMatrix();
    };
    const observer = new ResizeObserver(resize);
    observer.observe(node);
    resize();
    let frame = 0;
    const clock = new THREE.Clock();
    function animate() {
      frame = requestAnimationFrame(animate);
      const delta = Math.min(clock.getDelta(), 0.1);
      controls.update(delta);
      scan.position.y = matchMedia("(prefers-reduced-motion: reduce)").matches
        ? 0.2
        : Math.sin(clock.elapsedTime * 0.55) * 1.15;
      renderer.render(scene, camera);
    }
    animate();
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      controls.dispose();
      controlsRef.current = null;
      scene.traverse((object) => {
        if (
          object instanceof THREE.Mesh ||
          object instanceof THREE.LineSegments ||
          object instanceof THREE.Line
        ) {
          object.geometry.dispose();
          const mats = Array.isArray(object.material)
            ? object.material
            : [object.material];
          mats.forEach((m) => m.dispose());
        }
      });
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, []);
  return (
    <div className="hologram">
      <div className="hologram-caption">
        HOST / BIOMETRIC AVATAR <span>360°</span>
      </div>
      <div ref={mount} className="hologram-canvas" />
      {fallback && (
        <svg
          className="hologram-fallback"
          viewBox="0 0 180 320"
          role="img"
          aria-label="全息人体二维兼容视图"
        >
          <circle cx="90" cy="40" r="22" />
          <path d="M78 65L52 82L40 158L55 169L67 120L69 193L61 281L76 284L90 209L104 284L119 281L111 193L113 120L125 169L140 158L128 82L102 65Z" />
          <path d="M90 67V194M68 99H112M71 144H109" />
        </svg>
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
          onClick={() => controlsRef.current?.reset()}
          disabled={fallback}
        >
          <RotateCcw size={16} />
        </button>
      </div>
      <small>
        {fallback
          ? "当前设备使用兼容视图，数值与流程完整可用"
          : "5 秒一圈 · 拖动旋转 · 滚轮缩放"}
      </small>
    </div>
  );
}
