import * as T from 'three'
// The grid and contact cue are visual references in the lab frame (millimetres).
// Neither supplies a constraint to the solver.
export function referencePlane(scene){
 const uniforms={base:{value:new T.Vector3()},weight:{value:1},scale:{value:1}}
 const m=new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms,
 vertexShader:`
 varying vec2 xy;
 void main(){xy=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
 `,
 fragmentShader:`
 varying vec2 xy;
 uniform vec3 base;
 uniform float weight,scale;
 float lines(vec2 p){
   vec2 dp=max(fwidth(p),vec2(.0001));
   vec2 q=abs(fract(p-.5)-.5)/dp;
   vec2 a=(1.-smoothstep(vec2(.18),vec2(.88),q))*(1.-smoothstep(vec2(.18),vec2(.6),dp));
   return max(a.x,a.y);
 }
 void main(){
   float r=length(xy);
   float grid=(lines(xy/25.)*.115+lines(xy/100.)*.118)*(1.-smoothstep(170.,610.,r));
   float axis=(1.-smoothstep(.1,1.1,min(abs(xy.x)/max(.01,fwidth(xy.x)),abs(xy.y)/max(.01,fwidth(xy.y)))))*.10;
   vec2 d=(xy-base.xy)/vec2(64.,78.);
   float v=max(0.,base.z+146.);
   float soft=exp(-dot(d,d)/(.96+.01*v))*.24+exp(-dot(d,d)*.25)*.13;
   float shade=soft*exp(-.014*abs(base.z+146.))*weight;
   float a=(grid+axis*(1.-smoothstep(125.,485.,r)))*scale+shade;
   gl_FragColor=vec4(mix(vec3(.27,.36,.37),vec3(.125,.095,.075),shade*2.7),a);
 }
 `})
 const floor=new T.Mesh(new T.PlaneGeometry(1480,1480),m)
 floor.position.z=-146.45;floor.renderOrder=-2;floor.name='XY reference · 25 mm';scene.add(floor)
 const down=new T.Vector3(0,0,-146)
 let enabled=true
 return {toggle(x){enabled=x},get enabled(){return enabled},
 update(pivot,patch,pitch,height){
   floor.visible=enabled&&pitch>.008
   uniforms.scale.value=Math.min(1,pitch*7,Math.max(.24,height/325))
   uniforms.base.value.copy(pivot.localToWorld(down.clone().sub(new T.Vector3(0,8,53))))
   uniforms.weight.value=patch?0:1
 }}
}
export function axes(svg,cam){
 const x=cam.quaternion.clone().invert()
 for(const [i,g] of Array.from(svg.children).entries()){
  const d=new T.Vector3().setComponent(i,1).applyQuaternion(x)
  const [line,c,letter]=g.children
  for(const [a,b] of [['x',d.x],['y',-d.y]]){
    line.setAttribute(a+'2',b*19)
    c.setAttribute('c'+a,b*22)
    letter.setAttribute(a,b*22)
  }
  g.style.opacity=.64+.36*((d.z+1)*.5)
 }
}
