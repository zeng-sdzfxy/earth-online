import { buildRig, deformRig } from "./motion-model.js";
export class PetMesh {
  constructor(container) {
    this.canvas = document.createElement("canvas");
    this.canvas.className = "character-surface";
    this.canvas.setAttribute("aria-hidden", "true");
    this.gl = this.canvas.getContext("webgl", {
      alpha: true,
      premultipliedAlpha: true,
      preserveDrawingBuffer: true,
      antialias: true,
    });
    if (!this.gl) throw Error("Mesh unavailable");
    const gl = this.gl;
    this.rig = buildRig();
    this.textures = new Map();
    this.frames = 0;
    this.view = { state: "idle", animate: false };
    const shader = (type, text) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, text);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS))
        throw Error("Mesh shader failed");
      return s;
    };
    this.program = gl.createProgram();
    gl.attachShader(
      this.program,
      shader(
        gl.VERTEX_SHADER,
        "attribute vec2 a_position;attribute vec2 a_uv;uniform vec2 u_fit;varying vec2 v_uv;void main(){v_uv=a_uv;gl_Position=vec4((a_position.x-.5)*2.*u_fit.x,(.5-a_position.y)*2.*u_fit.y,0.,1.);}",
      ),
    );
    gl.attachShader(
      this.program,
      shader(
        gl.FRAGMENT_SHADER,
        "precision mediump float;varying vec2 v_uv;uniform sampler2D u_texture;void main(){gl_FragColor=texture2D(u_texture,v_uv);}",
      ),
    );
    gl.linkProgram(this.program);
    if (!gl.getProgramParameter(this.program, gl.LINK_STATUS))
      throw Error("Mesh link failed");
    gl.useProgram(this.program);
    this.positions = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.positions);
    gl.bufferData(gl.ARRAY_BUFFER, this.rig.base, gl.DYNAMIC_DRAW);
    const pos = gl.getAttribLocation(this.program, "a_position");
    gl.enableVertexAttribArray(pos);
    gl.vertexAttribPointer(pos, 2, gl.FLOAT, false, 0, 0);
    const uv = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, uv);
    gl.bufferData(gl.ARRAY_BUFFER, this.rig.base, gl.STATIC_DRAW);
    const u = gl.getAttribLocation(this.program, "a_uv");
    gl.enableVertexAttribArray(u);
    gl.vertexAttribPointer(u, 2, gl.FLOAT, false, 0, 0);
    const index = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, index);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, this.rig.indices, gl.STATIC_DRAW);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.clearColor(0, 0, 0, 0);
    container.append(this.canvas);
    container.dataset.renderer = "mesh";
    this.canvas.addEventListener("webglcontextlost", (event) => {
      event.preventDefault();
      cancelAnimationFrame(this.raf);
      container.dataset.renderer = "image";
      this.failed = true;
    });
    this.observer = new ResizeObserver(() => this.draw(performance.now()));
    this.observer.observe(this.canvas);
  }
  setFrame(key, image) {
    const gl = this.gl;
    if (this.failed) return;
    if (!this.textures.has(key)) {
      const texture = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        image,
      );
      this.textures.set(key, texture);
    }
    this.frame = key;
    this.image = image;
    this.draw(performance.now());
  }
  setView(view) {
    this.view = view;
    cancelAnimationFrame(this.raf);
    this.draw(performance.now());
    if (view.animate && !this.failed)
      this.raf = requestAnimationFrame((t) => this.loop(t));
  }
  loop(time) {
    if (!this.view.animate || this.failed) return;
    if (!this.last || time - this.last >= 33) {
      this.draw(time);
      this.last = time;
    }
    this.raf = requestAnimationFrame((t) => this.loop(t));
  }
  draw(time) {
    if (!this.image || this.failed) return;
    const gl = this.gl,
      rect = this.canvas.getBoundingClientRect(),
      ratio = Math.min(devicePixelRatio || 1, 2);
    const width = Math.max(1, Math.round(rect.width * ratio)),
      height = Math.max(1, Math.round(rect.height * ratio));
    if (this.canvas.width !== width || this.canvas.height !== height) {
      this.canvas.width = width;
      this.canvas.height = height;
    }
    gl.viewport(0, 0, width, height);
    gl.useProgram(this.program);
    const fit =
      0.9 *
      Math.min(
        width / this.image.naturalWidth,
        height / this.image.naturalHeight,
      );
    gl.uniform2f(
      gl.getUniformLocation(this.program, "u_fit"),
      (fit * this.image.naturalWidth) / width,
      (fit * this.image.naturalHeight) / height,
    );
    gl.bindBuffer(gl.ARRAY_BUFFER, this.positions);
    gl.bufferSubData(
      gl.ARRAY_BUFFER,
      0,
      deformRig(this.rig, time / 1000, this.view.state, this.view.animate),
    );
    gl.bindTexture(gl.TEXTURE_2D, this.textures.get(this.frame));
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawElements(
      gl.TRIANGLES,
      this.rig.indices.length,
      gl.UNSIGNED_SHORT,
      0,
    );
    this.canvas.dataset.frames = String(++this.frames);
  }
}
