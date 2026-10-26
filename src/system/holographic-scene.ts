import * as THREE from "three";
import type { BodyRegion } from "./host-panel.ts";

/** Low-poly T-pose. Every surface shares scan and region uniforms. */
export function createHolographicScene(scene: THREE.Scene) {
  const uniforms = {
    time: { value: 0 },
    scanY: { value: 1.6 },
    scanning: { value: 0 },
    region: { value: 0 },
    pulse: { value: 0 },
    weakHead: { value: 0 },
    strongChest: { value: 0 },
    strongLimbs: { value: 0 },
    chromatic: { value: 1 },
  };
  const material = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: `varying vec3 p; varying vec3 n; varying vec3 eye;
      void main(){p=(modelMatrix*vec4(position,1.)).xyz;n=normalize(normalMatrix*normal);vec4 mv=modelViewMatrix*vec4(position,1.);eye=normalize(-mv.xyz);gl_Position=projectionMatrix*mv;}`,
    fragmentShader: `uniform float time,scanY,scanning,region,pulse,weakHead,strongChest,strongLimbs,chromatic;
      varying vec3 p,n,eye;
      void main(){
        float rim=pow(1.-abs(dot(normalize(n),normalize(eye))),2.);
        float head=step(1.,p.y);float limbs=max(step(.36,abs(p.x)),1.-step(-.28,p.y));
        float chest=step(.35,p.y)*(1.-step(1.,p.y))*(1.-step(.36,abs(p.x)));
        float chosen=region<1.5?head:region<2.5?chest:region<3.5?limbs:1.-max(head,limbs);
        float lit=mix(1.,mix(.05,1.,step(scanY,p.y)),scanning);
        float band=exp(-pow((p.y-scanY)*24.,2.))*scanning;
        float flow=pow(max(0.,sin(p.y*12.-time*2.)),12.);
        vec3 color=vec3(.045,.52,.68)+rim*vec3(.15,.55,.65);
        color+=vec3(.05,.45,.5)*flow*(chest*strongChest+limbs*strongLimbs);
        color=mix(color,vec3(.85,.08,.12),head*weakHead*(.35+.12*sin(time*2.)));
        color+=band*.8+chosen*pulse*vec3(.1,.8,1.);
        color+=chromatic*rim*vec3(.1,0.,.17)*(sin(p.y*35.+time)*.5+.5);
        float breath=.92+.08*sin(time*1.3);float flicker=1.-chromatic*.045*step(.997,sin(time*.9));
        gl_FragColor=vec4(color,lit*(.12+rim*.36)*breath*flicker+band*.25+chosen*pulse*.25);
      }`,
  });
  const wire = material.clone();
  wire.uniforms = uniforms;
  wire.wireframe = true;
  const body = new THREE.Group();
  scene.add(body);
  const surface = (
    geometry: THREE.BufferGeometry,
    position: THREE.Vector3,
    rotation?: THREE.Quaternion,
  ) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.copy(position);
    if (rotation) mesh.quaternion.copy(rotation);
    body.add(mesh);
    const lines = new THREE.Mesh(geometry, wire);
    lines.position.copy(position);
    if (rotation) lines.quaternion.copy(rotation);
    body.add(lines);
  };
  const bonePoints: THREE.Vector3[] = [];
  const segment = (a: number[], b: number[], r1: number, r2 = r1) => {
    const from = new THREE.Vector3(...(a as [number, number, number])),
      to = new THREE.Vector3(...(b as [number, number, number]));
    const direction = to.clone().sub(from);
    surface(
      new THREE.CylinderGeometry(r2, r1, direction.length(), 8, 3, true),
      from.clone().add(to).multiplyScalar(0.5),
      new THREE.Quaternion().setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        direction.clone().normalize(),
      ),
    );
    bonePoints.push(from, to);
  };
  surface(new THREE.IcosahedronGeometry(0.19, 1), new THREE.Vector3(0, 1.3, 0));
  segment([0, 0.89, 0], [0, 1.13, 0], 0.075);
  surface(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.18, -0.23),
        new THREE.Vector2(0.22, 0.02),
        new THREE.Vector2(0.16, 0.29),
        new THREE.Vector2(0.28, 0.67),
        new THREE.Vector2(0.23, 0.88),
      ],
      10,
    ),
    new THREE.Vector3(),
  );
  bonePoints.push(new THREE.Vector3(0, -0.2, 0), new THREE.Vector3(0, 0.96, 0));
  for (const side of [-1, 1]) {
    segment([side * 0.23, 0.8, 0], [side * 0.72, 0.8, 0], 0.1, 0.075);
    segment([side * 0.72, 0.8, 0], [side * 1.15, 0.8, 0], 0.075, 0.045);
    surface(
      new THREE.BoxGeometry(0.18, 0.075, 0.12, 2, 1, 2),
      new THREE.Vector3(side * 1.23, 0.8, 0),
    );
    segment([side * 0.125, -0.16, 0], [side * 0.17, -0.8, 0], 0.125, 0.085);
    segment([side * 0.17, -0.8, 0], [side * 0.17, -1.4, 0], 0.08, 0.045);
    surface(
      new THREE.BoxGeometry(0.13, 0.08, 0.26, 1, 1, 2),
      new THREE.Vector3(side * 0.17, -1.44, 0.06),
    );
    bonePoints.push(
      new THREE.Vector3(side * 0.22, 0.7, 0),
      new THREE.Vector3(0, 0.5, 0),
    );
  }
  const skeleton = new THREE.LineSegments(
    new THREE.BufferGeometry().setFromPoints(bonePoints),
    new THREE.LineBasicMaterial({
      color: 0xb2f8ff,
      transparent: true,
      opacity: 0.22,
    }),
  );
  body.add(skeleton);
  const base = new THREE.Group();
  base.position.y = -1.52;
  scene.add(base);
  for (const [i, radius] of [0.48, 0.7, 0.94, 1.13].entries()) {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(radius, 0.004 + i * 0.001, 4, 100),
      new THREE.MeshBasicMaterial({
        color: i % 2 ? 0xb07bff : 0x22e0ff,
        transparent: true,
        opacity: 0.3,
        blending: THREE.AdditiveBlending,
      }),
    );
    ring.rotation.x = Math.PI / 2;
    base.add(ring);
  }
  const marks: THREE.Vector3[] = [];
  for (let i = 0; i < 64; i++) {
    const angle = (i / 64) * Math.PI * 2,
      inner = i % 4 === 0 ? 0.94 : 1.04;
    marks.push(
      new THREE.Vector3(Math.cos(angle) * inner, 0, Math.sin(angle) * inner),
      new THREE.Vector3(Math.cos(angle) * 1.12, 0, Math.sin(angle) * 1.12),
    );
  }
  base.add(
    new THREE.LineSegments(
      new THREE.BufferGeometry().setFromPoints(marks),
      new THREE.LineBasicMaterial({
        color: 0x22e0ff,
        transparent: true,
        opacity: 0.35,
      }),
    ),
  );
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const context = canvas.getContext("2d");
  if (context) {
    context.fillStyle = "#efffff";
    context.font = "42px Consolas";
    context.textAlign = "center";
    context.fillText("01", 64, 78);
  }
  const texture = new THREE.CanvasTexture(canvas);
  const runeCanvas = document.createElement("canvas");
  runeCanvas.width = 128;
  runeCanvas.height = 128;
  const runeContext = runeCanvas.getContext("2d");
  if (runeContext) {
    runeContext.strokeStyle = "#efffff";
    runeContext.lineWidth = 6;
    runeContext.beginPath();
    runeContext.moveTo(64, 18);
    runeContext.lineTo(64, 110);
    runeContext.moveTo(64, 25);
    runeContext.lineTo(95, 48);
    runeContext.lineTo(64, 70);
    runeContext.moveTo(64, 50);
    runeContext.lineTo(34, 72);
    runeContext.stroke();
  }
  const runeTexture = new THREE.CanvasTexture(runeCanvas);
  // Rune and binary glyphs share one small canvas, no external textures or network.
  for (let i = 0; i < 16; i++) {
    const glyph = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: i % 2 ? runeTexture : texture,
        color: i % 2 ? 0xb07bff : 0x22e0ff,
        transparent: true,
        opacity: 0.45,
      }),
    );
    const angle = (i / 16) * Math.PI * 2;
    glyph.position.set(Math.cos(angle) * 0.83, 0.015, Math.sin(angle) * 0.83);
    glyph.scale.set(0.14, 0.14, 1);
    base.add(glyph);
  }
  const particleGeometry = new THREE.BufferGeometry();
  const particles = new Float32Array(72 * 3);
  particleGeometry.setAttribute(
    "position",
    new THREE.BufferAttribute(particles, 3),
  );
  const motes = new THREE.Points(
    particleGeometry,
    new THREE.PointsMaterial({
      map: texture,
      color: 0xffffff,
      size: 0.09,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  scene.add(motes);
  const scan = new THREE.Mesh(
    new THREE.TorusGeometry(1.32, 0.012, 6, 100),
    new THREE.MeshBasicMaterial({
      color: 0x22e0ff,
      transparent: true,
      opacity: 0.8,
      blending: THREE.AdditiveBlending,
    }),
  );
  scan.rotation.x = Math.PI / 2;
  scene.add(scan);
  const ripple = new THREE.Mesh(
    new THREE.TorusGeometry(1, 0.006, 4, 100),
    new THREE.MeshBasicMaterial({
      color: 0x22e0ff,
      transparent: true,
      opacity: 0,
    }),
  );
  ripple.rotation.x = Math.PI / 2;
  ripple.position.y = -1.51;
  scene.add(ripple);
  return {
    update(
      time: number,
      height: number,
      scanning: boolean,
      elapsed: number,
      effects: boolean,
      region: BodyRegion,
      pulse: number,
      weakHead: boolean,
      strongChest: boolean,
      strongLimbs: boolean,
    ) {
      uniforms.time.value = time;
      uniforms.scanY.value = height;
      uniforms.scanning.value = Number(scanning);
      uniforms.region.value = { head: 1, chest: 2, limbs: 3, torso: 4 }[region];
      uniforms.pulse.value = pulse;
      uniforms.weakHead.value = Number(weakHead);
      uniforms.strongChest.value = Number(strongChest);
      uniforms.strongLimbs.value = Number(strongLimbs);
      uniforms.chromatic.value = Number(effects);
      scan.visible = scanning;
      scan.position.y = height;
      base.rotation.y = -time * 0.09;
      motes.visible = effects && scanning;
      for (let i = 0; i < 72; i++) {
        const a = i * 2.39996,
          t = (time * 0.3 + i / 72) % 1;
        particles[i * 3] = Math.cos(a) * (0.18 + (i % 5) * 0.09);
        particles[i * 3 + 1] = height + t * 0.8;
        particles[i * 3 + 2] = Math.sin(a) * 0.22;
      }
      particleGeometry.attributes.position.needsUpdate = true;
      const wave = Math.max(0, (elapsed - 4000) / 1000);
      ripple.visible = effects && wave > 0 && wave < 1;
      ripple.scale.setScalar(0.45 + wave * 1.7);
      (ripple.material as THREE.MeshBasicMaterial).opacity = (1 - wave) * 0.65;
      skeleton.visible = !scanning || height < 0.5;
    },
    dispose() {
      texture.dispose();
      runeTexture.dispose();
      const geometries = new Set<THREE.BufferGeometry>(),
        materials = new Set<THREE.Material>();
      scene.traverse((object) => {
        if (
          object instanceof THREE.Mesh ||
          object instanceof THREE.Points ||
          object instanceof THREE.Line ||
          object instanceof THREE.Sprite
        ) {
          if ("geometry" in object)
            geometries.add(object.geometry as THREE.BufferGeometry);
          for (const m of Array.isArray(object.material)
            ? object.material
            : [object.material])
            materials.add(m);
        }
      });
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}
