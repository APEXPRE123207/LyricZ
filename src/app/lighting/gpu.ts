import { lightingEffects } from "../catalogue";
import type { Lighting } from "./model";
const vertex = `#version 300 es
void main(){
 vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
 gl_Position=vec4(p*2.-1.,0.,1.);
}`;
const fragment = `#version 300 es
precision highp float;
uniform vec2 size;
uniform vec4 edges,shape,sound,flow;
uniform vec3 colors[3];
uniform int style;
uniform float alpha, spectrum[8],pulse;
out vec4 pixel;
const float tau=6.2831853;
vec3 ramp(float u){
 float k=min(2.99999,fract(u)*3.);
 int i=int(k);
 vec3 a=colors[i],b=colors[(i+1)%3];return sqrt(mix(a*a,b*b,smoothstep(0.,1.,fract(k))));
}
void main(){
 vec2 p=vec2(gl_FragCoord.x,size.y-gl_FragCoord.y);
 vec2 nearSide=min(p,size-p);
 float d=min(nearSide.x,nearSide.y);
 if(d>shape.y+shape.x*3.+2.)discard;
 float w=size.x,h=size.y;
 float maskX=p.x<w*.5?edges.w:edges.y;
 float maskY=p.y<h*.5?edges.x:edges.z;
 float corner=1.+shape.z*min(w,h)*.09;
 // Round the inner contour while keeping coverage right to the panel corners.
 float radius=shape.z*min(shape.y*.25,shape.x*4.);
 vec2 inside=max(vec2(radius)-nearSide,vec2(0.));
 if(max(nearSide.x,nearSide.y)<radius)d=max(0.,radius-length(inside));
 float mask=mix(maskX,maskY,smoothstep(-corner,corner,nearSide.x-nearSide.y));
 if(mask<=0.)discard;
 // Project to the perimeter of the rectangle along a ray from its centre.
 vec2 q=p/size-.5;
 vec2 edge=(q/max(abs(q.x),abs(q.y))*.5+.5)*size;
 float along=nearSide.x/w<nearSide.y/h?(q.x>0.?w+edge.y:2.*(w+h)-edge.y):(q.y<0.?edge.x:2.*w+h-edge.x);
 float u=along/(2.*(w+h)),x=u*tau;
 float t=flow.x,amount=flow.y,beat=flow.z;
 float wave=.5+.5*sin(x*3.-t+1.2*sin(2.*x+t*.43));
 float shimmer=.5+.5*cos(5.*x+t*.78);
 float field=.16+.84*pow(.68*wave+.32*shimmer,1.35);
 float rim=.55+field*.72;
 float reach=.52+.46*wave;
 float hue=u+.08*sin(x*2.+t*.6)+t*.023;
 float power=.20+field*.93+sound.x*.26+beat*.09;
 float bend=0.;
 if(style==1){
 float bass=min(1.,sound.y*1.55+beat*.65);
 float swell=.5+.5*cos(x*2.-t*.6);
 power=.25+.44*swell+bass*(.34+.44*wave);
 rim=.42+.6*swell+1.45*bass;
 reach=.34+.24*wave+.56*bass;
 hue=u+.1*cos(t+x*2.)+bass*.07;
 }else if(style==2){
 float crest=.5+.5*sin(6.*x-2.*t+2.*sin(3.*x+t*.55));
 bend=shape.x*amount*crest*(1.1+sound.z);
 rim=.36+crest*.65+sound.y;
 reach=.36+.62*crest;
 power=.32+crest*.65+sound.z*.27;
 hue+=.12*crest;
 }else if(style==3){
 float cell=min(7.99999,fract(u)*8.);
 int index=int(cell);
 float energy=mix(spectrum[index],spectrum[(index+1)%8],smoothstep(.0,1.,fract(cell)));
 float ridge=.5+.5*cos(x*24.-t*1.6);
 rim=.45+.52*ridge+energy*1.8;
 power=.26+energy*.83+wave*.24;
 reach=.22+.76*energy+.15*ridge;
 hue=u+.025*sin(t+x*8.);
 }else if(style==4){
 float phase=x-t*1.36;
 float arc=pow(max(0.,cos(phase)),9.-6.*sound.x);
 float trail=pow(max(0.,cos(phase+.68)),3.);
 float satellite=pow(max(0.,-cos(phase)),18.);
 power=.045+arc+.36*trail+.78*satellite;
 reach=.18+.82*max(arc,satellite);
 rim=.22+arc+satellite*.55;
 hue=u-t*.15+trail*.08;
 }else if(style==5){
 float layer=sin(x*4.+t*.82+1.3*cos(x*3.-t*.52));
 float curtain=.5+.5*sin(x*9.+t*1.12+layer*2.+d*.055);
 hue=u+.16*layer+.085*curtain+t*.04;
 power=.42+.31*curtain+.16*layer+sound.w*.46;
 rim=.42+.44*curtain+.22*layer;
 reach=.58+.28*curtain+.14*layer+sound.z*.18;
 }else if(style==6){
 float age=flow.w;
 float distanceToOrigin=abs(fract(u+.375)-.5);
 float front=distanceToOrigin-age*.48;
 float ring=exp(-abs(front)*29.)*exp(-age*1.25)*pulse;
 float echo=exp(-abs(front+.1)*36.)*.34*pulse*exp(-age*1.25);
 power=.15+.19*wave+1.3*(ring+echo);
 reach=.28+.75*ring;
 rim=.47+ring*2.;
 hue=u+.16*ring;
 }else if(style==7){
 power=.62+.09*wave+.18*sound.x;
 rim=.26+.06*shimmer;
 reach=.12;
 hue=u+t*.006;

 }
 float width=max(.65,shape.x*rim);
 float depth=max(0.,d-bend);
 float line=1.-smoothstep(width*.15,width*1.45+1.,depth);
 float falloff=depth/max(1.,shape.y*reach);float halo=exp(-3.2*falloff)*(1.+.18*shimmer);
 float light=((style==7?.86:.64)*line+halo*.64*shape.w)*power;
 float fade=1.-smoothstep(.76,1.,d/max(2.,shape.y+shape.x*3.));
 float a=clamp(light*mask*alpha*fade,0.,.90);
 vec3 tint=ramp(hue+.055*falloff*sin(x*3.+t));tint=mix(tint,vec3(1.),.13*line*min(1.,power));
 pixel=vec4(tint*a,a);
}`;
export type Paint = {
  settings: Lighting;
  edges: number[];
  colors: number[];
  levels: number[];
  time: number;
  alpha: number;
  scale: number;
  ripple: number;
  pulse: number;
};
export function gpu(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext("webgl2", {
    alpha: true,
    antialias: false,
    depth: false,
    stencil: false,
    powerPreference: "low-power",
  });
  if (!gl) return;
  const program = gl.createProgram();
  if (!program) return;
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ] as const) {
    const shader = gl.createShader(type);
    if (!shader) {
      gl.deleteProgram(program);
      return;
    }
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.warn(gl.getProgramInfoLog(program));
    gl.deleteProgram(program);
    return;
  }
  gl.useProgram(program);
  const uniform = (name: string) => gl.getUniformLocation(program, name);
  const locations = Object.fromEntries(
    [
      "size",
      "edges",
      "shape",
      "sound",
      "flow",
      "style",
      "alpha",
      "colors",
      "spectrum",
      "pulse",
    ].map((name) => [name, uniform(name)]),
  );
  return {
    dispose: () => gl.deleteProgram(program),
    draw({
      settings: v,
      edges,
      colors,
      levels,
      time,
      alpha,
      scale,
      ripple,
      pulse,
    }: Paint) {
      const { width: w, height: h } = canvas;
      gl.viewport(0, 0, w, h);
      gl.uniform2f(locations.size, w, h);
      gl.uniform4fv(locations.edges, edges);
      gl.uniform4f(
        locations.shape,
        v.thickness * scale,
        v.glow * scale,
        v.corner / 100,
        v.intensity / 100,
      );
      gl.uniform4f(locations.sound, levels[0], levels[1], levels[2], levels[3]);
      gl.uniform4f(locations.flow, time, v.amount / 100, levels[4], ripple);
      gl.uniform1fv(locations.spectrum, levels, 6, 8);
      gl.uniform1f(locations.pulse, pulse);
      gl.uniform3fv(locations.colors, colors);
      gl.uniform1i(locations.style, lightingEffects.indexOf(v.effect));
      gl.uniform1f(locations.alpha, alpha);
      gl.clear(gl.COLOR_BUFFER_BIT);
      // Shade four disjoint strips. The middle stays transparent.
      const b = Math.min(
        Math.ceil((v.glow + v.thickness * 3) * scale + 2),
        Math.floor(Math.min(w, h) * 0.4),
      );
      gl.enable(gl.SCISSOR_TEST);
      function strip(x: number, y: number, width: number, height: number) {
        gl!.scissor(x, y, width, height);
        gl!.drawArrays(gl!.TRIANGLES, 0, 3);
      }
      strip(0, 0, w, b);
      strip(0, h - b, w, b);
      strip(0, b, b, h - 2 * b);
      strip(w - b, b, b, h - 2 * b);
      gl.disable(gl.SCISSOR_TEST);
    },
  };
}
