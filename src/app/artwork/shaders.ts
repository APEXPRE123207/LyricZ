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
vec3 cover(vec2 p){return mix(textureLod(prev,p,0.).rgb,textureLod(src,p,0.).rgb,fade);}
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
 vec3 c=cover(uv);float l=lum(c);
 float wave=sin(6.*p.x+4.*p.y+2.*sin(p.y*4.+t)-t*1.7);
 float k=amount*(.18+band.x+.7*beat);
 float radius=shape.x;float angle=0.,z=0.;
 local=q;tint=c;info=vec4(l,r,wave,0.);
 if(style==1){
   radius*=(.88+.36*sqrt(l)) * 1.14*(1.-shape.y*.72)*(1.+.14*wave*k);
   p+=amount*(.012+.048*band.y+.018*beat)*vec2(wave,cos(p.x*6.+t+.7*wave));
   vec2 diff=p-mouse;p+=amount*diff*.62*exp(-15.*dot(diff,diff));
 }else if(style==2){
   vec2 d=vec2(1./n,0.);
   float edge=length(c-cover(uv+d))+length(c-cover(uv+d.yx));
   info.w=clamp(floor(1.+sqrt(l)*12.+edge*3.+amount*(1.+band.w*3.)*sin(2.*t+26.*r)),1.,15.);
   p.y+=amount*(.014+.05*band.z+.016*beat)*sin(p.x*9.+t*2.+r*.4);
   radius*=1.24;tint*=1.44+.35*wave*k+band.w;
 }else if(style==3||style==4){
   vec2 d=vec2(1./n,0.);
   vec2 edge=vec2(lum(cover(uv+d))-lum(cover(uv-d)),lum(cover(uv+d.yx))-lum(cover(uv-d.yx)));
   float contour=atan(edge.y,edge.x+.00001)+1.571;
   if(style==3){
     info.w=floor(mod(floor(uv.x*n)+3.*floor(uv.y*n)+floor(l*5.),16.));
     float accent=smoothstep(.36,.97,wave);
     angle=.14*contour+.55*accent*k;
     radius*=.91+.44*l+.24*accent*k;
     tint*=1.38+accent*(.3+band.z);
   }else{
     angle=mix(.78*sign(r-.5),contour,smoothstep(.02,.32,length(edge)))+.24*wave*k;
     radius*=1.48;
     tint*=1.2+.25*r;
   }
 }else if(style==5){
   radius=1.;
   float row=sin(floor(uv.y*14.)*4.+t*2.);
   p.x+=amount*round(row*4.)*.25*(.008+.072*band.y+.024*beat);
   if(quant>0.){float steps=2.+floor(22.*(1.-quant));tint=round(c*steps)/steps;}
   tint*=1.+(.15+band.z)*amount*max(0.,wave);
 }else if(style==6){
   radius*=1.36*sqrt(max(.03,1.-l))*(1.+wave*(.09*amount+.38*k));
 }else if(style==9){
   float lift=smoothstep(.27,.99,wave)*(.37*amount+beat+band.y*.54);
   angle=lift*(.19+r*.41)*sign(wave-.65);
   radius*=1.09-.18*lift;
   p+=lift*vec2(sin(t+p.y*4.),cos(t+p.x*5.))*.021;
   tint*=1.+lift*.37;
 }else if(style==7){
   z=shape.z*(smoothstep(.06,.96,l)-.48+.18*wave*k+band.y*.32+beat*(r-.5)*.32);
   vec2 a=amount*camera.x*(vec2(.38*sin(t*.6),.25*cos(t*.44))+clamp(mouse,-1.,1.)*float(mouse.x<2.));
   vec3 v=vec3(p,z);v.xz=turn(a.x)*v.xz;v.yz=turn(a.y)*v.yz;p=v.xy;z=v.z;
   float f=1./(1.-z*.38);p*=f*(.94+amount*.07*band.y);radius*=f*(1.04+.44*r);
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
  vec2 pan=vec2(sin(t*.43),cos(t*.37))+.75*mouse*float(mouse.x<2.);
  float zoom=1.+amount*(.052*camera.x+camera.w*(.036+.036*sin(t))+.08*band.y+.036*beat+.13*camera.y);
  vec2 pos=.5+.5*turn(camera.y*amount*.14*sin(t*.41))*q/zoom+.012*amount*camera.x*pan/(1.+abs(pan));
  vec2 delta=vec2(.012*camera.z*amount*(sin(t)+band.w),0.);
  c=cover(pos);
  if(camera.z>0.){c.r=cover(pos+delta).r;c.b=cover(pos-delta).b;}
 }else if(style==8){
  float d=length(q);float pulse=exp(-28.*pow(abs(d-age*1.6),2.))*beat;
  vec2 a=vec2(sin(t+5.*q.y+sin(4.*q.x-t)),cos(.74*t+4.*q.x+sin(q.y*5.+t)));
  vec2 b=vec2(cos(9.*q.y+a.x+t),sin(11.*q.x+a.y-t));
  vec2 flow=a*(.042+.095*band.y)+b*(.014+.025*band.z)+q*(pulse*.13+.024*sin(d*19.-t*3.));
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
   if(length(q)>1.)discard;
   c=palette==1?vec3(.04,.023,.09):palette==2?ink:c*.78;
 }else if(style==9){
   float edge=max(abs(q.x),abs(q.y));
   c+=smoothstep(.72,1.,edge)*(.11*q.y-.06*q.x);
 }else if(style==2){
  mask=texture(glyph,vec2((info.w+uv.x)/16.,.5+uv.y*.5)).a;
 }
 if(palette>0&&style!=6)c=(palette==1?vec3(1.):ink)*lum(c);
 c=mix(vec3(lum(c)),c,grade.z);
 c=((c-.5)*grade.y+.5)*grade.x*(1.+grade.w*lum(c)*.12+band.x*.15);
 if(grade.w>0.){
   vec3 halo=mix(textureLod(prev,artUV,4.).rgb,textureLod(src,artUV,4.).rgb,fade);
   c+=grade.w*.46*halo*lum(halo);
 }
 pixel=vec4(mix(vec3(.023,.018,.064),c,mask),1.);
}`;
