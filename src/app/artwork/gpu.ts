import { artworkStyles } from "../catalogue";
import { controls, grid, split, reveal, type Art, type Style } from "./model";
import { vertex, fragment } from "./shaders";
import { atlas } from "./source";
export type ImageSource = HTMLCanvasElement | HTMLImageElement;
export type View = {
  value: Art;
  other?: Style;
  divider?: number;
  horizontal?: boolean;
  audio: boolean;
  reduced: boolean;
  id: number | null;
  preview?: boolean;
  pending?: boolean;
};
export function gpu(canvas: HTMLCanvasElement) {
  const g = canvas.getContext("webgl2", { alpha: false, antialias: false })!;
  if (!g) throw Error("WebGL2 unavailable");
  const program = g.createProgram()!;
  for (const [kind, code] of [
    [g.VERTEX_SHADER, vertex],
    [g.FRAGMENT_SHADER, fragment],
  ] as const) {
    const s = g.createShader(kind)!;
    g.shaderSource(s, code);
    g.compileShader(s);
    g.attachShader(program, s);
    g.deleteShader(s);
    if (!g.getShaderParameter(s, g.COMPILE_STATUS))
      throw Error(g.getShaderInfoLog(s) ?? "Shader");
  }
  g.linkProgram(program);
  if (!g.getProgramParameter(program, g.LINK_STATUS))
    throw Error(g.getProgramInfoLog(program) ?? "Link");
  g.useProgram(program);
  // Alpha masks keep the previous glyph or dot visible wherever quads overlap.
  g.blendFunc(g.SRC_ALPHA, g.ONE_MINUS_SRC_ALPHA);
  const uniforms = new Map<string, WebGLUniformLocation | null>();
  const u = (name: string) => {
    if (!uniforms.has(name))
      uniforms.set(name, g.getUniformLocation(program, name));
    return uniforms.get(name)!;
  };
  const tex = [0, 1, 2].map((i) => {
    const obj = g.createTexture()!;
    g.activeTexture(g.TEXTURE0 + i);
    g.bindTexture(g.TEXTURE_2D, obj);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR);
    return obj;
  });
  g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL, true);
  function upload(i: number, img: ImageSource) {
    g.activeTexture(g.TEXTURE0 + i);
    g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, img);
    g.generateMipmap(g.TEXTURE_2D);
  }
  upload(2, atlas());
  g.uniform1i(u("glyph"), 2);
  let current = 0,
    last: ImageSource | undefined;
  g.clearColor(0.023, 0.018, 0.064, 1);
  return {
    draw(
      view: View,
      img: ImageSource,
      time: number,
      b: number[],
      pulse: number,
      age: number,
      fade: number,
      mouse: number[],
      animate: boolean,
    ) {
      if (img !== last) {
        current = 1 - current;
        upload(current, img);
        if (!last) upload(1 - current, img);
        last = img;
      }
      g.uniform1i(u("src"), current);
      g.uniform1i(u("prev"), 1 - current);
      const v = view.value,
        w = canvas.width,
        h = canvas.height;
      g.viewport(0, 0, w, h);
      g.disable(g.SCISSOR_TEST);
      g.clear(g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT);
      g.uniform1f(u("fade"), fade);
      g.uniform1f(u("t"), animate ? time : 0);
      g.uniform1f(u("amount"), animate ? v.intensity / 100 : 0);
      g.uniform1f(u("beat"), animate ? pulse : 0);
      g.uniform1f(u("age"), age);
      if (animate) g.uniform4f(u("band"), b[0], b[1], b[2], b[3]);
      else g.uniform4f(u("band"), 0, 0, 0, 0);
      g.uniform4f(
        u("grade"),
        v.brightness / 100,
        v.contrast / 100,
        v.saturation / 100,
        v.glow / 100,
      );
      const [a, d] = split(
        view.horizontal ? h : w,
        reveal(view.divider ?? 50, w, h, view.horizontal),
      );
      for (const [i, s] of [v.style, view.other].entries()) {
        if (!s) continue;
        if (view.other) {
          g.enable(g.SCISSOR_TEST);
          if (view.horizontal) g.scissor(0, i ? 0 : d, w, i ? d : a);
          else g.scissor(i ? a : 0, 0, i ? d : a, h);
        }
        if (s === "Halftone") {
          g.clearColor(0.981, 0.923, 0.81, 1);
          g.clear(g.COLOR_BUFFER_BIT);
          g.clearColor(0.023, 0.018, 0.064, 1);
        }
        const c = v.styles[s] ?? controls;
        const count =
          s === "Original" || s === "Liquid" ? 1 : grid(s, v, Math.min(w, h));
        if (s === "Point Cloud") g.enable(g.DEPTH_TEST);
        else g.disable(g.DEPTH_TEST);
        if (
          s === "Microdots" ||
          s === "Codestyle" ||
          s === "Headliner" ||
          s === "Halftone" ||
          s === "Point Cloud"
        )
          g.enable(g.BLEND);
        else g.disable(g.BLEND);
        g.uniform1f(u("quant"), c.quantize / 100);
        g.uniform1i(u("style"), artworkStyles.indexOf(s));
        g.uniform1f(u("n"), count);
        g.uniform4f(
          u("shape"),
          count === 1 ? 1 : c.size / 100,
          c.spacing / 100,
          c.depth / 100,
          c.distortion / 100,
        );
        g.uniform4f(
          u("camera"),
          c.parallax / 100,
          c.rotation / 100,
          c.rgb / 100,
          c.breathing / 100,
        );
        g.uniform2f(
          u("mouse"),
          ...((c.pointer ? mouse : [5, 5]) as [number, number]),
        );
        g.uniform1i(
          u("palette"),
          c.palette === "Custom" ? 2 : c.palette === "Monochrome" ? 1 : 0,
        );
        g.uniform3fv(
          u("ink"),
          [1, 3, 5].map((j) => parseInt(c.ink.slice(j, j + 2), 16) / 255),
        );
        g.drawArraysInstanced(g.TRIANGLE_STRIP, 0, 4, count * count);
      }
    },
    dispose() {
      tex.forEach((t) => g.deleteTexture(t));
      g.deleteProgram(program);
    },
  };
}
