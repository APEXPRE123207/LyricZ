const common = `
precision highp float;
precision highp int;
uniform sampler2D src,prev,glyph;
uniform int style;
uniform float quant,n,t,amount,fade,beat,age;
uniform vec4 band,grade,shape,camera;
uniform vec3 ink;
uniform vec2 mouse;
uniform int palette;
float lum(vec3 c){return dot(c,vec3(.299,.587,.114));}
vec3 sampleArt(vec2 p,float mip){
 vec3 current=textureLod(src,p,mip).rgb;
 if(fade>=1.)return current;
 return mix(textureLod(prev,p,mip).rgb,current,fade);
}
vec3 cover(vec2 p){return sampleArt(p,0.);}
float hash(vec2 p){return fract(52.982*fract(dot(p,vec2(.06711,.005837))));}
mat2 turn(float a){return mat2(cos(a),sin(a),-sin(a),cos(a));}
`;
export const vertex =
  `#version 300 es
` +
  common +
  `
out vec2 local;
flat out vec3 tint;
out vec2 artUV;
flat out vec4 info;
void main(){
 vec2 q=vec2(gl_VertexID%2,gl_VertexID/2)*2.-1.;
 vec2 uv=(vec2(gl_InstanceID%int(n),gl_InstanceID/int(n))+.5)/n;
 vec2 p=2.*uv-1.;float r=hash(uv*109.);
 // Average the cell interior to preserve shapes even at low densities.
 float mip=max(0.,log2(float(textureSize(src,0).x)/n)-.9);
 vec3 c=sampleArt(uv,mip);float l=lum(c);
 float wave=sin(6.*p.x+4.*p.y+2.*sin(p.y*4.+t)-t*1.7);
 float dist=length(p);
 float front=dist-1.85*age;
 float ring=exp(-25.*front*front)*beat;
 float k=amount*(.18+.52*band.x+.7*ring);
 float radius=shape.x;float angle=0.,z=0.;
 local=q;tint=c;info=vec4(l,r,wave,0.);
 if(style==1){
   // Microdots expand in concentric ripples, anchored to the image.
   float tide=sin(12.*dist-2.4*t+.7*wave);
   radius*=(.88+.36*sqrt(l))*1.14*(1.-shape.y*.72)*(1.+amount*(.12*tide+.25*ring));
   p+=amount*p*(tide*(.008+.011*band.y)+.044*ring);
   tint*=1.+amount*max(tide,0.)*(.12+.3*band.w);
   vec2 diff=p-mouse;p+=amount*diff*.62*exp(-15.*dot(diff,diff));
 }else if(style==2){
   vec2 d=vec2(1./n,0.);
   float edge=length(c-sampleArt(uv+d,mip))+length(c-sampleArt(uv+d.yx,mip));
   // A falling code trail changes only the characters it crosses.
   float column=hash(vec2(floor(uv.x*n),1.));
   float trail=fract(uv.y+t*(.12+.14*column)+column*8.);
   float scan=amount*smoothstep(0.,.05,trail)*exp(-6.*trail);
   info.w=clamp(floor(1.+sqrt(l)*12.+edge*3.+scan*(2.+band.w*3.)),1.,15.);
   p.y-=scan*(.3+.6*band.z)/n;
   radius*=1.24;tint*=1.48+scan*(.82+band.w);
 }else if(style==3||style==4){
   vec2 d=vec2(1./n,0.);
   vec2 edge=vec2(lum(sampleArt(uv+d,mip))-lum(sampleArt(uv-d,mip)),lum(sampleArt(uv+d.yx,mip))-lum(sampleArt(uv-d.yx,mip)));
   float contour=atan(edge.y,edge.x+.00001)+1.571;
   if(style==3){
     info.w=floor(mod(floor(uv.x*n)+3.*floor(uv.y*n)+floor(l*5.),16.));
     // Headliner moves in rows, with a crest of enlarged type.
     float accent=amount*smoothstep(.24,.99,sin(5.*p.x+3.*p.y-2.*t));
     angle=.12*contour-.22*accent;
     p.y+=accent*(.48+.56*band.z)/n;
     radius*=.95+.4*l+accent*(.17+.2*band.w);
     tint*=1.4+accent*(.5+.4*band.z);
   }else{
     // Alternating stitches follow contours, catching a travelling thread of light.
     float weave=mod(floor(uv.x*n)+floor(uv.y*n),2.)*2.-1.;
     float silk=amount*smoothstep(.58,1.,sin(5.*p.x-3.*p.y-1.5*t+.23*wave));
     angle=mix(.78*weave,contour,smoothstep(.02,.32,length(edge)))+.14*wave*k;
     radius*=1.48+.14*silk;
     tint*=1.24+.18*r+silk*(.29+.34*band.w);
   }
 }else if(style==5){
   radius=1.;
   // Pixel Art sweeps light in discrete steps without tearing image rows.
   float tick=floor(t*9.)/9.;
   float row=floor(uv.y*n);
   float scan=smoothstep(.75,1.,sin(6.*p.x-3.*p.y-2.*tick));
   float shift=round(amount*(beat*2.+band.y)*sin(row*.61+tick));
   if(shift!=0.)tint=sampleArt(uv+vec2(shift/n,0.),mip);
   if(quant>0.){float steps=2.+floor(22.*(1.-quant));tint=round(tint*steps)/steps;}
   tint*=1.+(.18+.25*band.z)*amount*scan;
 }else if(style==6){
   // Halftone ink blooms along diagonal bands. Keep highlights on paper.
   float inkWave=sin(7.*(p.x-p.y)+.65*wave-t*2.5);
   radius*=1.36*sqrt(max(.03,1.-l))*(1.+inkWave*amount*(.11+.15*band.x)+.22*ring*amount);
 }else if(style==9){
   // Mosaic rocks along a diagonal wave, continuously through zero tilt.
   float phase=4.*p.x+2.5*p.y+.45*r-1.85*t;
   float lift=amount*(smoothstep(-.25,1.,sin(phase))*(.59+.24*band.y)+.38*ring);
   angle=lift*.32*cos(phase);
   radius*=1.11-.19*lift;
   p+=lift*vec2(-.3,.45)/n;
   tint*=1.+lift*(.18+.19*cos(phase));
 }else if(style==7){
   // Point Cloud moves near and far layers in opposite directions.
   float relief=smoothstep(.06,.96,l)-.48;
   z=shape.z*(relief*(1.+amount*(.19*sin(t)+.28*band.y))+.17*wave*k+.25*ring*amount);
   vec2 a=amount*camera.x*(vec2(.38*sin(t*.6),.25*cos(t*.44))+clamp(mouse,-1.,1.)*float(mouse.x<2.));
   vec3 v=vec3(p,z);v.xz=turn(a.x)*v.xz;v.yz=turn(a.y)*v.yz;p=v.xy;z=v.z;
   float f=1./max(.54,1.-z*.32);p*=f*(.94+amount*.035*band.y);radius*=f*(1.04+.44*r);
   tint*=clamp(1.08+.34*z+.22*wave*k,.62,1.56); 
 }
 gl_Position=vec4(p+turn(angle)*q*radius/n,-z*.6,1.);artUV=.5+.5*gl_Position.xy;
}`;
export const fragment =
  `#version 300 es
` +
  common +
  `
in vec2 local;
flat in vec3 tint;
in vec2 artUV;
flat in vec4 info;
out vec4 pixel;
void main(){
 vec2 q=local,uv=q*.5+.5;
 vec3 c=tint;float l=info.x,r=info.y,w=info.z;
 float mask=1.;
 if(style==0){
  // Original follows an elliptical dolly, with a short push on musical attacks.
  vec2 pan=vec2(sin(t*.55),cos(t*.37+.4*sin(t*.21)))+.75*mouse*float(mouse.x<2.);
  float zoom=1.+amount*(.055*camera.x+camera.w*(.061+.061*sin(t))+.05*band.y+.038*beat+.14*camera.y);
  vec2 pos=.5+.5*turn(camera.y*amount*.14*sin(t*.41))*q/zoom+.037*amount*camera.x*pan/(1.+abs(pan));
  vec2 delta=vec2(.012*camera.z*amount*(sin(t)+band.w),0.);
  c=cover(pos);
  if(camera.z>0.){c.r=cover(pos+delta).r;c.b=cover(pos-delta).b;}
 }else if(style==8){
  float d=length(q);float pulse=exp(-28.*pow(abs(d-age*1.6),2.))*beat;
  vec2 a=vec2(sin(t+5.*q.y+sin(4.*q.x-t)),cos(.74*t+4.*q.x+sin(q.y*5.+t)));
  vec2 b=vec2(cos(9.*q.y+a.x+t),sin(11.*q.x+a.y-t));
  // Liquid carries the edges around a calmer centre so faces remain legible.
  vec2 flow=a*(.042+.063*band.y)+b*(.014+.025*band.z)+q*(pulse*.13+.024*sin(d*19.-t*3.));
  flow+=vec2(-q.y,q.x)*sin(5.*d-1.4*t)*(.057+.03*band.y);
  flow*=.38+.62*smoothstep(.08,.82,d);
  // Freeze the refraction pattern in static and reduced-motion modes.
  float refraction=shape.w*(.38+.62*amount);
  c=cover(uv+flow*refraction*(1.-q*q)*(.86+.14*sin(t+a.y*2.)));
  c*=1.+refraction*(.075*b.y+.18*pulse);
 }else if(style==1||style==7){
  float d=length(q);if(d>1.)discard;
  mask=1.-smoothstep(.72,1.,d);
  c*=(style==1?1.1:.96)+.24*(1.-d)+grade.w*(1.-d);
 }else if(style==3){
   vec2 coords=vec2((info.w+uv.x)/16.,uv.y*.5);
   float a=texture(glyph,coords).a;
   mask=smoothstep(.34-.3*l,.62-.28*l,a);
 }else if(style==4){
   float thread=q.y+.05*sin(q.x*6.+r*23.+t*2.)*amount*(1.+band.z);
   float d=length(vec2(q.x,thread*2.4));
   if(d>1.)discard;
   float fibre=sin(30.*thread+q.x*7.+r+.62*sin(q.x*11.));
   c*=.69+.54*sqrt(1.-d*d)+.19*fibre+.21*pow(max(0.,fibre),4.);
 }else if(style==6){
   float d=length(q);
   float aa=clamp(fwidth(d),.018,.55);
   if(d>1.)discard;
   c=palette==1?vec3(.04,.023,.09):palette==2?ink:c*.78;
   mask=1.-smoothstep(1.-aa,1.,d);
 }else if(style==9){
   float edge=max(abs(q.x),abs(q.y));
   c+=smoothstep(.72,1.,edge)*(.11*q.y-.06*q.x);
 }else if(style==2){
  float glyphInk=texture(glyph,vec2((info.w+uv.x)/16.,.5+uv.y*.5)).a;
  mask=smoothstep(.04,.52,glyphInk);
 }
 if(palette>0&&style!=6)c=(palette==1?vec3(1.):ink)*lum(c);
 c=mix(vec3(lum(c)),c,grade.z);
 c=((c-.5)*grade.y+.5)*grade.x*(1.+grade.w*lum(c)*.12+band.x*.15);
 if(grade.w>0.){
   vec3 halo=sampleArt(artUV,4.);
   c+=grade.w*.46*halo*lum(halo);
 }
 pixel=vec4(c,mask);
}`;
