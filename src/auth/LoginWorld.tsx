import { useEffect, useRef, useState } from "react";
import * as THREE from "three";

export default function LoginWorld({ moving }: { moving: boolean }) {
  const mount = useRef<HTMLDivElement>(null);
  const active = useRef(moving);
  const [fallback, setFallback] = useState(false);
  useEffect(() => {
    active.current = moving;
  }, [moving]);
  useEffect(() => {
    const node = mount.current!;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: true,
        powerPreference: "low-power",
      });
    } catch {
      setFallback(true);
      return;
    }
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
    node.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 50);
    camera.position.set(0, 2.6, 7.5);
    camera.lookAt(0, 0, 0);
    const world = new THREE.Group();
    scene.add(world);
    const globe = new THREE.Group();
    world.add(globe);
    globe.add(
      new THREE.Mesh(
        new THREE.SphereGeometry(1.16, 40, 28),
        new THREE.MeshBasicMaterial({
          color: 0x071c29,
          transparent: true,
          opacity: 0.9,
        }),
      ),
    );
    globe.add(
      new THREE.Mesh(
        new THREE.SphereGeometry(1.18, 28, 18),
        new THREE.MeshBasicMaterial({
          color: 0x47dbed,
          wireframe: true,
          transparent: true,
          opacity: 0.2,
        }),
      ),
    );
    // Abstract land-like clusters on the spherical surface, not a geographic map.
    const positions: number[] = [];
    for (let i = 0; i < 3200; i++) {
      const y = 1 - (2 * i) / 3199,
        a = i * 2.399963,
        r = Math.sqrt(1 - y * y);
      if (
        Math.sin(a * 2.1) +
          Math.cos(y * 9 + a * 0.5) +
          Math.sin(a * 4 + y * 5) >
        0.55
      )
        positions.push(
          r * Math.cos(a) * 1.195,
          y * 1.195,
          r * Math.sin(a) * 1.195,
        );
    }
    const dots = new THREE.BufferGeometry();
    dots.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(positions, 3),
    );
    globe.add(
      new THREE.Points(
        dots,
        new THREE.PointsMaterial({
          color: 0x9df7ed,
          size: 0.022,
          transparent: true,
          opacity: 0.85,
        }),
      ),
    );
    const rings: THREE.Mesh[] = [];
    for (let i = 0; i < 4; i++) {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(1.5 + i * 0.22, 0.008, 6, 160),
        new THREE.MeshBasicMaterial({
          color: i % 2 ? 0xdab879 : 0x59cadf,
          transparent: true,
          opacity: i % 2 ? 0.7 : 0.4,
        }),
      );
      ring.rotation.x = Math.PI / 2 + (i === 1 ? 0.45 : 0);
      ring.rotation.y = i === 2 ? -0.35 : 0;
      ring.position.y = -0.45 - i * 0.16;
      world.add(ring);
      rings.push(ring);
    }
    const ticks = new THREE.Group();
    ticks.position.y = -1.05;
    for (let i = 0; i < 64; i++) {
      const a = (i / 64) * Math.PI * 2;
      const tick = new THREE.Mesh(
        new THREE.BoxGeometry(0.012, 0.012, i % 4 === 0 ? 0.16 : 0.065),
        new THREE.MeshBasicMaterial({
          color: i % 4 === 0 ? 0xf0cc8e : 0x386f82,
        }),
      );
      tick.position.set(Math.sin(a) * 2.12, 0, Math.cos(a) * 2.12);
      tick.rotation.y = a;
      ticks.add(tick);
    }
    world.add(ticks);
    const stars: number[] = [];
    for (let i = 0; i < 230; i++)
      stars.push(
        Math.sin(i * 17.3) * 5,
        Math.cos(i * 3.7) * 3,
        Math.sin(i * 7.1) * 3 - 2,
      );
    const starGeometry = new THREE.BufferGeometry();
    starGeometry.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(stars, 3),
    );
    scene.add(
      new THREE.Points(
        starGeometry,
        new THREE.PointsMaterial({
          color: 0x75b9c9,
          size: 0.013,
          transparent: true,
          opacity: 0.65,
        }),
      ),
    );
    const resize = () => {
      const { width, height } = node.getBoundingClientRect();
      renderer.setSize(width, height);
      camera.aspect = width / Math.max(height, 1);
      camera.updateProjectionMatrix();
      renderer.render(scene, camera);
    };
    const observer = new ResizeObserver(resize);
    observer.observe(node);
    resize();
    let frame = 0,
      last = 0,
      phase = 0;
    function draw(time: number) {
      frame = requestAnimationFrame(draw);
      if (time - last < 33) return;
      const dt = Math.min((time - last) / 1000, 0.05);
      last = time;
      if (!document.hidden && active.current) {
        phase += dt;
        globe.rotation.y += dt * 0.12;
        ticks.rotation.y -= dt * 0.045;
        rings[1].rotation.z += dt * 0.08;
        world.position.y = Math.sin(phase * 0.6) * 0.06;
      }
      if (!document.hidden && active.current) renderer.render(scene, camera);
    }
    frame = requestAnimationFrame(draw);
    const lost = (e: Event) => {
      e.preventDefault();
      setFallback(true);
      cancelAnimationFrame(frame);
    };
    renderer.domElement.addEventListener("webglcontextlost", lost);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      renderer.domElement.removeEventListener("webglcontextlost", lost);
      scene.traverse((o) => {
        if (o instanceof THREE.Mesh || o instanceof THREE.Points) {
          o.geometry.dispose();
          const materials = Array.isArray(o.material)
            ? o.material
            : [o.material];
          materials.forEach((m) => m.dispose());
        }
      });
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, []);
  return (
    <div className="login-world" aria-hidden="true">
      <div
        ref={mount}
        className={fallback ? "world-canvas world-hidden" : "world-canvas"}
      />
      {fallback && (
        <div className="world-fallback">
          <span>✧</span>
        </div>
      )}
      <div className="world-coordinate">PERSONAL WORLD / 全息投影</div>
    </div>
  );
}
