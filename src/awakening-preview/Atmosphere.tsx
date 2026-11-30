import { useEffect, useRef, useState } from "react";
import {
  BufferGeometry,
  Float32BufferAttribute,
  LineSegments,
  PerspectiveCamera,
  Points,
  Scene,
  ShaderMaterial,
  WebGLRenderer,
} from "three";

const rainVertex = `
  uniform float uTime;
  uniform float uAspect;
  attribute float aTip;
  attribute float aSeed;
  varying float vLight;

  void main() {
    float proximity = (position.z + 4.0) / 7.0;
    float phase = fract(aSeed + uTime * mix(0.16, 0.50, proximity));
    float wind = phase * 0.13;
    float depth = (7.0 - position.z) * 0.3639702;
    float x = (position.x + wind - aTip * 0.012) * depth * uAspect;
    float y = (1.25 - phase * 2.5 + aTip * mix(0.024, 0.062, proximity)) * depth;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(x, y, position.z, 1.0);
    vLight = mix(0.065, 0.28, proximity) * (1.0 - aTip * 0.92);
  }
`;

const rainFragment = `
  varying float vLight;
  void main() {
    gl_FragColor = vec4(0.54, 0.79, 0.98, vLight);
  }
`;

const beaconVertex = `
  uniform float uTime;
  uniform float uAspect;
  uniform float uPixelRatio;
  attribute float aSeed;
  varying float vLight;

  void main() {
    float rhythm = uTime * (0.8 + aSeed) + aSeed * 42.0;
    float depth = (7.0 - position.z) * 0.3639702;
    float x = (position.x + sin(rhythm) * 0.014) * depth * uAspect;
    float y = (position.y + cos(rhythm * 0.44) * 0.026) * depth;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(x, y, position.z, 1.0);
    gl_PointSize = mix(2.0, 7.0, aSeed) * uPixelRatio;
    vLight = mix(0.03, 0.25, pow(0.5 + 0.5 * sin(rhythm), 4.0));
  }
`;

const beaconFragment = `
  varying float vLight;
  void main() {
    float halo = 1.0 - smoothstep(0.0, 0.5, distance(gl_PointCoord, vec2(0.5)));
    gl_FragColor = vec4(0.29, 0.91, 1.0, halo * halo * vLight);
  }
`;

function makeAtmosphere(pixelRatio: number) {
  const scene = new Scene();
  const camera = new PerspectiveCamera(40, 1, 0.1, 30);
  camera.position.z = 7;
  const uniforms = {
    uTime: { value: 0 },
    uAspect: { value: 1 },
    uPixelRatio: { value: pixelRatio },
  };

  const rainPositions: number[] = [];
  const rainTips: number[] = [];
  const rainSeeds: number[] = [];
  for (let index = 0; index < 240; index += 1) {
    const x = Math.random() * 2.4 - 1.25;
    const z = Math.random() * 7 - 4;
    const seed = Math.random();
    rainPositions.push(x, 0, z, x, 0, z);
    rainTips.push(0, 1);
    rainSeeds.push(seed, seed);
  }
  const rainGeometry = new BufferGeometry()
    .setAttribute("position", new Float32BufferAttribute(rainPositions, 3))
    .setAttribute("aTip", new Float32BufferAttribute(rainTips, 1))
    .setAttribute("aSeed", new Float32BufferAttribute(rainSeeds, 1));
  const rainMaterial = new ShaderMaterial({
    uniforms,
    vertexShader: rainVertex,
    fragmentShader: rainFragment,
    transparent: true,
    depthWrite: false,
  });
  const rain = new LineSegments(rainGeometry, rainMaterial);
  rain.frustumCulled = false;
  scene.add(rain);

  const beaconPositions: number[] = [];
  const beaconSeeds: number[] = [];
  for (let index = 0; index < 40; index += 1) {
    const direction = index % 2 === 0 ? -1 : 1;
    beaconPositions.push(
      direction * (0.24 + Math.random() * 0.78),
      Math.random() * 0.62 - 0.31,
      Math.random() * 6 - 4,
    );
    beaconSeeds.push(Math.random());
  }
  const beaconGeometry = new BufferGeometry()
    .setAttribute("position", new Float32BufferAttribute(beaconPositions, 3))
    .setAttribute("aSeed", new Float32BufferAttribute(beaconSeeds, 1));
  const beaconMaterial = new ShaderMaterial({
    uniforms,
    vertexShader: beaconVertex,
    fragmentShader: beaconFragment,
    transparent: true,
    depthWrite: false,
  });
  const beacons = new Points(beaconGeometry, beaconMaterial);
  beacons.frustumCulled = false;
  scene.add(beacons);

  return {
    scene,
    camera,
    uniforms,
    dispose() {
      rainGeometry.dispose();
      rainMaterial.dispose();
      beaconGeometry.dispose();
      beaconMaterial.dispose();
    },
  };
}

export default function Atmosphere() {
  const mount = useRef<HTMLDivElement>(null);
  const [reducedMotion, setReducedMotion] = useState(
    () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  );

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReducedMotion(media.matches);
    media.addEventListener("change", update);
    update();
    return () => media.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    const node = mount.current;
    if (!node || reducedMotion) return;

    const canvas = document.createElement("canvas");
    let renderer: WebGLRenderer;
    try {
      const context = canvas.getContext("webgl2", {
        alpha: true,
        antialias: false,
        powerPreference: "low-power",
      });
      if (!context) return;
      renderer = new WebGLRenderer({ canvas, context, alpha: true });
    } catch {
      return;
    }

    const pixelRatio = Math.min(window.devicePixelRatio, 1.5);
    renderer.setPixelRatio(pixelRatio);
    renderer.setClearColor(0x000000, 0);
    canvas.style.cssText = "width:100%;height:100%;display:block";
    node.appendChild(canvas);

    const { camera, scene, uniforms, dispose } = makeAtmosphere(pixelRatio);
    let visible = false;
    let lost = false;
    let hasSize = false;
    let frame: number | undefined;
    let lastRender: number | undefined;

    function animate(now: number) {
      frame = requestAnimationFrame(animate);
      if (lastRender !== undefined && now - lastRender < 31) return;
      if (lastRender !== undefined)
        uniforms.uTime.value += Math.min((now - lastRender) / 1000, 0.06);
      lastRender = now;
      renderer.render(scene, camera);
    }

    function syncLoop() {
      const active = visible && !document.hidden && !lost && hasSize;
      if (active && frame === undefined) {
        frame = requestAnimationFrame(animate);
      } else if (!active && frame !== undefined) {
        cancelAnimationFrame(frame);
        frame = undefined;
        lastRender = undefined;
      }
    }

    const resize = () => {
      const { width, height } = node.getBoundingClientRect();
      hasSize = width > 0 && height > 0;
      if (hasSize) {
        renderer.setSize(width, height, false);
        camera.aspect = width / height;
        camera.updateProjectionMatrix();
        uniforms.uAspect.value = camera.aspect;
      }
      syncLoop();
    };

    function loseContext(event: Event) {
      event.preventDefault();
      lost = true;
      canvas.style.visibility = "hidden";
      syncLoop();
    }

    function restoreContext() {
      lost = false;
      canvas.style.visibility = "";
      resize();
    }

    const intersection = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      syncLoop();
    });
    const dimensions = new ResizeObserver(resize);
    intersection.observe(node);
    dimensions.observe(node);
    canvas.addEventListener("webglcontextlost", loseContext);
    canvas.addEventListener("webglcontextrestored", restoreContext);
    document.addEventListener("visibilitychange", syncLoop);
    resize();

    return () => {
      if (frame !== undefined) cancelAnimationFrame(frame);
      intersection.disconnect();
      dimensions.disconnect();
      document.removeEventListener("visibilitychange", syncLoop);
      canvas.removeEventListener("webglcontextlost", loseContext);
      canvas.removeEventListener("webglcontextrestored", restoreContext);
      dispose();
      renderer.dispose();
      canvas.remove();
    };
  }, [reducedMotion]);

  return (
    <div
      ref={mount}
      aria-hidden="true"
      className="preview-atmosphere"
      style={{
        position: "absolute",
        inset: 0,
        overflow: "hidden",
        pointerEvents: "none",
      }}
    />
  );
}
