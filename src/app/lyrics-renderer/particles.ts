import type { Word } from "./wordPath";
// xy stores the destination in clip space, zw the cue interval in seconds.
const vertex = `#version 300 es
layout(location=0) in vec4 point;
uniform vec4 scene;
uniform vec2 motion,bend;
out vec3 dye;
out float light;
uniform vec3 ink;
const float tau=6.2831853;
vec2 polar(float a){return vec2(cos(a),sin(a));}
void main(){
 float i=float(gl_VertexID),t=scene.x;
 float u=fract(i*.618034),v=fract(i*.414214),k=fract(i*.7548777);
 bool rose=motion.y>0.;
 bool fixedDot=gl_VertexID%5<2;
 vec2 home;
 float brightness=1.;
 float size=.82+.38*k;
 if(!rose){
   float band=floor(fract(v+fract(u*17.21)*.749)*-motion.y);
   float a=t*.31+u*tau+band*2.39996;
   float radius=.31+.68*band/max(1.,-motion.y-1.);
   if(k<.135)radius=.055+.209*sqrt(v);
   if(k>.947)radius=.998;
   if(k>.91&&k<.947)radius=.283;
   if(k<.022){a=t*.31+v*.42;radius=.14+u*.1;}
   home=polar(a)*radius;
   float sheen=pow(abs(cos(a-.45)),12.);
   brightness=.49+.4*sheen+.10*sin(3.*a+radius*2.);
   dye=mix(ink,vec3(.86,.93,1.),.12+.66*sheen);
   if(radius<.29){brightness=.94;dye=mix(ink,vec3(1.),.22);}
   if(radius>.99){brightness=.95;size*=1.25;}
 }else{
   float sway=.145*sin(t*1.25)+.075*sin(t*.54);
   if(gl_VertexID%10==0 || gl_VertexID%10==5){
     float y=v;
     float x=.055*sin(y*tau)+sway*y*y;
     home=vec2(x+.022*(u-.5),-1.+1.11*y);
     if(k<.56){
       float side=k<.28?-1.:1.;
       float base=side>0.?.34:.53;
       float leaf=sin(v*3.14159);
       home=vec2(.055*sin(base*tau)+sway*base*base+side*v*.48,-1.+1.11*base+.26*v+(u-.5)*.29*leaf);
     }
     dye=mix(vec3(.06,.45,.29),vec3(.60,1.,.66),u);
     fixedDot=true;brightness=.86;
   }else{
     // Overlapping cups spiral out from a tightly curled bud.
     float petal=floor(k*23.);
     float layer=sqrt((petal+.5)/23.);
     float a=petal*2.39996+sway*.56+.09*sin(t*.9+petal);
     float rim=u>.72?1.:sqrt(u/.72);
     float across=2.*v-1.;
     float reach=layer*(.17+.52*rim*(1.-.51*across*across));
     vec2 axis=polar(a+rim*.47);
     home=axis*reach+vec2(-axis.y,axis.x)*across*layer*(.09+.27*rim);
     home.y*=.84;
     home+=vec2(sway,.34+.024*sin(1.4*t));
     brightness=.25+.64*rim*rim+.11*sin(a);
     dye=mix(vec3(.88,.045,.25),vec3(1.,.62,.73),rim*rim);
     dye=mix(dye,ink,.14);
     size*=1.18;
   }
 }
 float span=max(.015,min(.265*scene.y,(point.w-point.z)*.48));
 float p=clamp((t-point.z)/span,0.,1.);
 // Replenish the grooves and petals after each word has settled.
 float refill=smoothstep(1.,2.5,(t-point.z)/span);
 float lock=fixedDot||refill>0.?0.:smoothstep(.24*v,.68+.32*v,p);
 float arc=lock*(1.-lock);
 vec2 origin=home*scene.zw;
 vec2 delta=(origin-bend)/scene.zw;
 float dist=length(delta);
 origin+=delta/max(.001,dist)*(.34*(1.-smoothstep(.0,.43,dist)))*scene.zw;
 vec2 dst=mix(origin,point.xy,lock);
 dst.y+=arc*(.94*sin(i*1.7)+.33)*scene.w;
 dst.x+=arc*.48*cos(i)*scene.z;
 gl_Position=vec4(dst,0.,1.);
 gl_PointSize=motion.x*mix(size,1.32,lock)*(1.+arc);
 dye=mix(dye,mix(ink,vec3(1.),.84),lock);
 // Hand off to crisp native text after the particles land.
 float underText=smoothstep(.09,.42,abs(home.y-(rose?.33:0.)));
 light=mix(brightness*(.32+.65*underText),1.,lock)*(1.-lock*smoothstep(.73,1.,p));
 if(!fixedDot&&refill>0.)light*=refill;
}`;
const fragment = `#version 300 es
precision mediump float;
in vec3 dye;
in float light;
out vec4 color;
void main(){
float alpha=(1.-smoothstep(.23,.5,distance(gl_PointCoord,vec2(.5))))*light;
color=vec4(dye*alpha,alpha);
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
  gl.bufferData(gl.ARRAY_BUFFER, 20000 * 4 * 4, gl.DYNAMIC_DRAW);
  return {
    program,
    buffer,
    mask: document.createElement("canvas"),
    vertices: new Float32Array(20000 * 4),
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
  score: Word[],
  amount: number,
  rose: boolean,
  speed: number,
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
  if (!box.width || !box.height || !score.length) return;
  ctx.scale(w / box.width, h / box.height);
  ctx.textBaseline = "alphabetic";
  const words =
    canvas.parentElement!.querySelectorAll<HTMLElement>(".mag-word");
  if (words.length !== score.length) return;
  // Fit the complete phrase before sampling glyphs, including narrow overlays.
  const paragraph =
    canvas.parentElement!.querySelector<HTMLElement>(".lyric-current")!;
  paragraph.style.removeProperty("font-size");
  const maxHeight = box.height * (rose ? 0.58 : 0.78);
  if (paragraph.offsetHeight > maxHeight) {
    const font = parseFloat(getComputedStyle(paragraph).fontSize);
    paragraph.style.fontSize =
      Math.max(
        10,
        font * Math.sqrt(maxHeight / paragraph.offsetHeight) * 0.91,
      ) + "px";
  }
  const range = document.createRange();
  words.forEach((word, index) => {
    const css = getComputedStyle(word);
    ctx.font = css.fontWeight + " " + css.fontSize + " " + css.fontFamily;
    ctx.letterSpacing =
      css.letterSpacing === "normal" ? "0px" : css.letterSpacing;
    ctx.direction = css.direction === "rtl" ? "rtl" : "ltr";
    const text = score[index].text;
    range.selectNodeContents(word);
    if (range.getClientRects().length > 1) {
      word.dataset.wrap = "true";
      return;
    }
    delete word.dataset.wrap;
    const rect = range.getBoundingClientRect();
    const metrics = ctx.measureText(text);
    const baseline =
      rect.top -
      box.top +
      (rect.height +
        metrics.fontBoundingBoxAscent -
        metrics.fontBoundingBoxDescent) /
        2;
    ctx.fillStyle = "rgb(" + (index & 255) + "," + ((index >> 8) & 255) + ",0)";
    ctx.fillText(
      text,
      (ctx.direction === "rtl" ? rect.right : rect.left) - box.left,
      baseline,
      rect.width,
    );
  });
  const image = ctx.getImageData(0, 0, w, h).data;
  if (pipeline.hits.length < w * h) pipeline.hits = new Uint32Array(w * h);
  const hits = pipeline.hits;
  let used = 0;
  for (let i = 3; i < image.length; i += 4)
    if (image[i] > 110) hits[used++] = i >> 2;
  if (!used) return;
  const count = Math.min(
    20000,
    Math.max(4200, Math.floor((w * h) ** 0.66 * (1.85 + amount / 52))),
  );
  const data = vertices;
  for (let i = 0; i < count; i++) {
    const pixel = hits[Math.floor(((i * 0.569840291) % 1) * used)] ?? 0;
    data[4 * i] = (((pixel % mask.width) + 0.5) * 2) / mask.width - 1;
    data[4 * i + 1] = 1 - (2 * (Math.floor(pixel / w) + 0.5)) / h;
    const word =
      score[image[pixel * 4] + 256 * image[pixel * 4 + 1]] ?? score[0];
    data[4 * i + 2] = word.start * 0.001;
    data[4 * i + 3] = word.end * 0.001;
  }
  let lastTime = 0,
    request = 0;
  function refresh() {
    if (!request)
      request = requestAnimationFrame(() => {
        request = 0;
        field.draw(lastTime);
      });
  }
  let px = 4,
    py = 4;
  function move(e: PointerEvent) {
    const box = canvas.parentElement!.getBoundingClientRect();
    px = (2 * (e.clientX - box.left)) / box.width - 1;
    py = 1 - (2 * (e.clientY - box.top)) / box.height;
    refresh();
  }
  function reset() {
    px = py = 4;
    refresh();
  }
  const parent = canvas.parentElement!;
  parent.addEventListener("pointermove", move);
  parent.addEventListener("pointerleave", reset);
  const bend = gl.getUniformLocation(program, "bend");

  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferSubData(gl.ARRAY_BUFFER, 0, data, 0, count * 4);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0);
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
  const labels = Array.from(words);
  const field = {
    draw(time: number) {
      lastTime = time;
      for (const [i, label] of labels.entries()) {
        const elapsed = time * 1000 - score[i].start;
        const landing = Math.min(
          26500 / speed,
          (score[i].end - score[i].start) * 0.48,
        );
        const formed = elapsed >= landing * 0.76;
        const active = formed && time * 1000 < score[i].end;
        if (label.hasAttribute("data-sung") !== active)
          label.toggleAttribute("data-sung", active);
        if (label.hasAttribute("data-formed") !== formed)
          label.toggleAttribute("data-formed", formed);
      }
      const radius = Math.min(box.width * 0.92, box.height * 0.98);
      gl.uniform2f(bend, px, py);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform4f(
        scene,
        time,
        100 / speed,
        radius / box.width,
        radius / box.height,
      );
      gl.uniform2f(
        motion,
        Math.max(
          1.65,
          Math.min(6, Math.sqrt(used / count) * 1.31 + radius / 420),
        ),
        rose ? 1 : -Math.round(7 + amount * 0.21),
      );
      gl.drawArrays(gl.POINTS, 0, used ? count : 0);
    },
    dispose() {
      if (request) cancelAnimationFrame(request);
      paragraph.style.removeProperty("font-size");
      parent.removeEventListener("pointermove", move);
      parent.removeEventListener("pointerleave", reset);
    },
  };
  return field;
}
