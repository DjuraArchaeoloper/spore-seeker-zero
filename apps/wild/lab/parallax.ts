import { imagePlane, type Draw } from "./motion";
import { motionFor, motionForm, type Specimen } from "./studies";

const vertex = `
precision mediump float;
attribute vec2 grid;
uniform vec2 fit;
uniform float time;
uniform float phase;
uniform float form;
uniform float extent;
varying vec2 samplePosition;
varying float foldLight;

void main() {
  samplePosition = grid;
  vec2 p = vec2(grid.x - 0.5, 0.5 - grid.y);
  float wave = sin(2.5 * time + phase - grid.x * 6.9 + grid.y * 2.4);
  float transverse = 0.48 + pow(abs(p.x) * 1.8, 1.35);
  float vertical = form == 1.0 ? 1.0 : 0.0;
  float low = form == 2.0 ? 0.6 : 1.0;
  p.y += wave * transverse * .074 * low;
  p.x *= 1.0 + sin(time * 1.85 - grid.y * 5.1 + phase) * (.056 + vertical * .11) * extent;
  p.x += sin(time * 1.13 + grid.y * 5.1 + phase) * (.031 + .024 * vertical);
  float turn = sin(time * .83 + phase) * .11;
  vec2 bent = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * p;
  bent.y += sin(time * .61 + phase) * .025;
  gl_Position = vec4(bent * fit * 2.0, 0.0, 1.0);
  foldLight = wave;
}
`;

const fragment = `
precision mediump float;
uniform sampler2D creature;
uniform vec2 texel;
uniform float time;
uniform float phase;
varying vec2 samplePosition;
varying float foldLight;

void main() {
  vec2 uv = samplePosition;
  vec4 source = texture2D(creature, uv);
  if (source.a < .005) discard;
  float edge = length(vec2(
    texture2D(creature, uv + vec2(texel.x * 2.1, 0.0)).a - texture2D(creature, uv - vec2(texel.x * 2.1, 0.0)).a,
    texture2D(creature, uv + vec2(0.0, texel.y * 2.1)).a - texture2D(creature, uv - vec2(0.0, texel.y * 2.1)).a
  ));
  vec2 refraction = vec2(foldLight, sin(time * 1.4 + uv.y * 8.0)) * texel * (1.8 + edge * 2.3);
  vec3 split = vec3(
    texture2D(creature, uv - refraction).r,
    source.g,
    texture2D(creature, uv + refraction).b
  );
  float band = sin(uv.x * 23.0 + uv.y * 17.0 + time * 2.2 + phase + foldLight * 1.9);
  vec3 prism = 0.5 + 0.5 * cos(band * 3.5 + vec3(0.0, 2.1, 4.2) + time);
  float falloff = pow(max(0.0, band), 3.0) * (0.10 + edge * 0.28);
  vec3 light = mix(source.rgb, split, 0.30 + 0.32 * edge) + prism * falloff;
  gl_FragColor = vec4(light, source.a);
}
`;

function shader(gl: WebGLRenderingContext, kind: number, source: string) {
  const result = gl.createShader(kind);
  if (!result) return null;
  gl.shaderSource(result, source);
  gl.compileShader(result);
  if (gl.getShaderParameter(result, gl.COMPILE_STATUS)) return result;
  gl.deleteShader(result);
  return null;
}

function topology(steps: number) {
  const points: number[] = [];
  for (let y = 0; y < steps; y++) {
    for (let x = 0; x < steps; x++) {
      const a = x / steps;
      const b = y / steps;
      const c = (x + 1) / steps;
      const d = (y + 1) / steps;
      points.push(a, b, c, b, a, d, a, d, c, b, c, d);
    }
  }
  return new Float32Array(points);
}

export function parallaxMotion(canvas: HTMLCanvasElement, image: HTMLImageElement, specimen: Specimen) {
  const gl = canvas.getContext("webgl", {
    alpha: true, antialias: true, premultipliedAlpha: false, powerPreference: "low-power",
  });
  if (!gl) return null;
  const vs = shader(gl, gl.VERTEX_SHADER, vertex);
  const fs = shader(gl, gl.FRAGMENT_SHADER, fragment);
  const program = gl.createProgram();
  const buffer = gl.createBuffer();
  const texture = gl.createTexture();

  function dispose() {
    gl!.deleteShader(vs);
    gl!.deleteShader(fs);
    gl!.deleteProgram(program);
    gl!.deleteBuffer(buffer);
    gl!.deleteTexture(texture);
  }
  if (!vs || !fs || !program || !buffer || !texture) {
    dispose();
    return null;
  }
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    dispose();
    return null;
  }

  const mesh = topology(32);
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, mesh, gl.STATIC_DRAW);
  const grid = gl.getAttribLocation(program, "grid");
  gl.enableVertexAttribArray(grid);
  gl.vertexAttribPointer(grid, 2, gl.FLOAT, false, 0, 0);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
  gl.clearColor(0, 0, 0, 0);

  const { cadence, phase, breadth } = motionFor(specimen);
  gl.uniform1i(gl.getUniformLocation(program, "creature"), 0);
  gl.uniform1f(gl.getUniformLocation(program, "form"), motionForm(specimen));
  gl.uniform1f(gl.getUniformLocation(program, "phase"), phase);
  gl.uniform1f(gl.getUniformLocation(program, "extent"), breadth);
  gl.uniform2f(gl.getUniformLocation(program, "texel"), 1 / image.width, 1 / image.height);
  const fit = gl.getUniformLocation(program, "fit");
  const time = gl.getUniformLocation(program, "time");
  let oldWidth = -1;
  let oldHeight = -1;

  const draw: Draw = (seconds, size) => {
    const { width, height } = size;
    if (canvas.width !== oldWidth || canvas.height !== oldHeight) {
      gl.viewport(0, 0, canvas.width, canvas.height);
      const side = imagePlane(size).side * .95;
      gl.uniform2f(fit, side / width, side / height);
      oldWidth = canvas.width;
      oldHeight = canvas.height;
    }
    gl.uniform1f(time, seconds * cadence);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLES, 0, mesh.length / 2);
  };
  return { draw, dispose };
}
