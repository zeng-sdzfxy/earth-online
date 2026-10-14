import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { createAnatomy } from "./anatomy.ts";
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
    const uniforms = { time: { value: 0 }, scanY: { value: 0 } };
    const material = new THREE.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: true,
      side: THREE.FrontSide,
      vertexShader: `varying vec3 vNormal;varying vec3 vPosition;varying vec3 vView;void main(){vNormal=normalize(normalMatrix*normal);vPosition=(modelMatrix*vec4(position,1.0)).xyz;vec4 mv=modelViewMatrix*vec4(position,1.0);vView=normalize(-mv.xyz);gl_Position=projectionMatrix*mv;}`,
      fragmentShader: `uniform float time;uniform float scanY;varying vec3 vNormal;varying vec3 vPosition;varying vec3 vView;void main(){float rim=pow(1.0-abs(dot(normalize(vNormal),normalize(vView))),2.4);float light=max(dot(normalize(vNormal),normalize(vec3(-.7,1.0,1.0))),0.0);float lines=smoothstep(.76,.95,sin(vPosition.y*155.0-time*1.2));float scan=exp(-pow((vPosition.y-scanY)*15.0,2.0));vec3 color=vec3(.07,.28,.39)+light*vec3(.08,.32,.40)+rim*vec3(.38,.78,.95)+scan*vec3(.45,.65,.70)+lines*.08;gl_FragColor=vec4(color,.88+rim*.12);}`,
    });
    const body = createAnatomy(material);
    scene.add(body);
    // Sparse orbiting motes keep the outline clear, instead of covering it with wireframe edges.
    const particleGeometry = new THREE.BufferGeometry();
    const positions = new Float32Array(90 * 3);
    for (let i = 0; i < 90; i++) {
      const angle = i * 2.39996;
      positions[i * 3] = Math.cos(angle) * (0.65 + (i % 7) * 0.055);
      positions[i * 3 + 1] = (i / 89) * 3.25 - 1.55;
      positions[i * 3 + 2] = Math.sin(angle) * (0.65 + (i % 7) * 0.055);
    }
    particleGeometry.setAttribute(
      "position",
      new THREE.BufferAttribute(positions, 3),
    );
    const motes = new THREE.Points(
      particleGeometry,
      new THREE.PointsMaterial({
        color: 0x8be7ff,
        size: 0.012,
        transparent: true,
        opacity: 0.6,
      }),
    );
    scene.add(motes);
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
      uniforms.time.value = clock.elapsedTime;
      uniforms.scanY.value = matchMedia("(prefers-reduced-motion: reduce)")
        .matches
        ? 0.2
        : Math.sin(clock.elapsedTime * 0.8) * 1.5;
      motes.rotation.y = matchMedia("(prefers-reduced-motion: reduce)").matches
        ? 0
        : clock.elapsedTime * 0.09;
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
          object instanceof THREE.Line ||
          object instanceof THREE.Points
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
