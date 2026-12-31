// Cache glyph destinations in clip space. Only uniforms change during playback.
const vertex = `#version 300 es
layout(location=0) in vec3 point;
uniform vec4 scene;
uniform vec2 motion,bend;
out float tint;
void main(){
float i=float(gl_VertexID),r=point.z;
// Keep angular velocity independent of screen resolution.
float a=i*2.399963+scene.x*.46;
float radius=.18+.82*floor(r*motion.y*-1.)/max(1.,-motion.y);
float groove=sin(a*3.-scene.x*2.+radius*8.);
vec2 home=vec2(cos(a),sin(a))*radius*(1.+.012*groove);
if(motion.y>0.){
float petal=abs(cos(3.5*a+.28*sin(scene.x)+.66*r));
float reach=.05+pow(petal,.52)*(.18+.74*r);
float twist=a+.84*r+.15*sin(scene.x+r*4.);
home=reach*vec2(cos(twist),sin(twist));
home*=.95+.05*sin(scene.x*2.2-r*3.);
}
home+=bend*.28*length(home);
// A restrained outer layer keeps the silhouette moving during long cues.
bool satellite = gl_VertexID % 7 == 0;
float mixRate=satellite ? 0. : smoothstep(.24*r,.76+.24*r,scene.y);
float arc=mixRate*(1.-mixRate);
vec2 tangent=vec2(-home.y,home.x);
vec2 dst=mix(home*scene.zw,point.xy,mixRate);
dst+=tangent*scene.zw*arc*(motion.y>0.?1.8:1.35);
gl_Position=vec4(dst,0.,1.);
gl_PointSize=motion.x*(1.+.46*sin(i*31.)+.7*arc);
tint=.52+.42*cos(2.*a+.5*scene.x)+.2*mixRate;
if(satellite)tint*=.65;
}`;
const fragment = `#version 300 es
precision mediump float;
uniform vec3 ink;
in float tint;
out vec4 color;
void main(){
float alpha=smoothstep(0.,.33,.5-distance(gl_PointCoord,vec2(.5)))*(.34+.6*tint);
color=vec4(mix(ink,vec3(1.),tint*.68)*alpha,alpha);
}`;
function compileParticles(gl: WebGL2RenderingContext) {
  const program = gl.createProgram()!;
  for (const [type, code] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, code);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    return;
  }

  const buffer = gl.createBuffer();
  if (!buffer) {
    gl.deleteProgram(program);
    return;
  }
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, 20000 * 3 * 4, gl.DYNAMIC_DRAW);
  return {
    program,
    buffer,
    mask: document.createElement("canvas"),
    vertices: new Float32Array(20000 * 3),
    hits: new Uint32Array(0),
  };
}
// Canvas ownership bounds the cache to the lifetime of each mounted scene.
const cache = new WeakMap<
  HTMLCanvasElement,
  NonNullable<ReturnType<typeof compileParticles>>
>();
export function particles(
  canvas: HTMLCanvasElement,
  line: string,
  amount: number,
  rose: boolean,
) {
  const gl = canvas.getContext("webgl2", { antialias: false, depth: false });
  if (!gl) return;
  let pipeline = cache.get(canvas);
  if (!pipeline || !gl.isProgram(pipeline.program)) {
    pipeline = compileParticles(gl);
    if (!pipeline) return;
    cache.set(canvas, pipeline);
  }
  const { program, buffer, mask, vertices } = pipeline;
  gl.useProgram(program);
  const w = canvas.width,
    h = canvas.height;

  mask.width = w;
  mask.height = h;
  const ctx = mask.getContext("2d")!;
  const box = canvas.getBoundingClientRect();
  ctx.scale(w / box.width, h / box.height);
  ctx.textBaseline = "middle";
  const words = canvas.parentElement!.querySelectorAll<HTMLElement>(".piece");
  for (const word of words) {
    const rect = word.getBoundingClientRect(),
      css = getComputedStyle(word);
    ctx.font = css.fontWeight + " " + css.fontSize + " " + css.fontFamily;
    ctx.letterSpacing = css.letterSpacing;
    ctx.direction = css.direction === "rtl" ? "rtl" : "ltr";
    const text = word.firstChild?.textContent ?? "";
    ctx.fillText(
      text,
      (ctx.direction === "rtl" ? rect.right : rect.left) - box.left,
      rect.top - box.top + rect.height * 0.6,
    );
  }
  if (!words.length) {
    ctx.font = "bold 32px sans-serif";
    ctx.fillText(line, 0, box.height / 2, box.width);
  }
  const image = ctx.getImageData(0, 0, w, h).data;
  if (pipeline.hits.length < w * h) pipeline.hits = new Uint32Array(w * h);
  const hits = pipeline.hits;
  let used = 0;
  for (let i = 3; i < image.length; i += 4)
    if (image[i] > 110) hits[used++] = i >> 2;
  const count = Math.min(
    20000,
    Math.floor((w * h) ** 0.65 * (1 + amount / 90)),
  );
  const data = vertices;
  for (let i = 0; i < count; i++) {
    const pixel = hits[Math.floor(((i * 0.618033989) % 1) * used)] ?? 0;
    data[3 * i] = ((pixel % mask.width) * 2) / mask.width - 1;
    data[3 * i + 1] = 1 - (2 * Math.floor(pixel / w)) / h;
    data[3 * i + 2] = Math.sqrt(i / count);
  }
  let px = 0,
    py = 0;
  function move(e: PointerEvent) {
    const box = canvas.parentElement!.getBoundingClientRect();
    px = (e.clientX - box.left) / box.width - 0.5;
    py = 0.5 - (e.clientY - box.top) / box.height;
  }
  function reset() {
    px = py = 0;
  }
  const parent = canvas.parentElement!;
  if (rose) {
    parent.addEventListener("pointermove", move);
    parent.addEventListener("pointerleave", reset);
  }
  const bend = gl.getUniformLocation(program, "bend");

  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferSubData(gl.ARRAY_BUFFER, 0, data, 0, count * 3);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.viewport(0, 0, w, h);
  const scene = gl.getUniformLocation(program, "scene"),
    motion = gl.getUniformLocation(program, "motion");
  ctx.resetTransform();
  ctx.fillStyle =
    getComputedStyle(canvas).getPropertyValue("--lyric-accent").trim() ||
    "#88ddff";
  ctx.fillRect(0, 0, 1, 1);
  const rgb = ctx.getImageData(0, 0, 1, 1).data;
  gl.uniform3f(
    gl.getUniformLocation(program, "ink"),
    rgb[0] / 255,
    rgb[1] / 255,
    rgb[2] / 255,
  );
  return {
    draw(time: number, p: number) {
      const m = Math.min(1, Math.max(0, (0.46 - Math.abs(0.5 - p)) * 4.3));
      const radius = Math.min(w, h) * 0.93;
      gl.uniform2f(bend, px, py);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform4f(scene, time, m * m * (3 - 2 * m), radius / w, radius / h);
      gl.uniform2f(
        motion,
        Math.max(1.65, radius / 200),
        rose ? 1 : -(12 + amount * 0.42),
      );
      gl.drawArrays(gl.POINTS, 0, used ? count : 0);
    },
    dispose() {
      parent.removeEventListener("pointermove", move);
      parent.removeEventListener("pointerleave", reset);
    },
  };
}
