import {winding,ribbon} from './winding.js'
import {rootedFibres} from './groom.js'
import * as T from 'three'
import {partition,grid,surface} from './grid.js'
import {detailFace} from './face.js'
import data from './data.js'
export const pair=['L01.06','R01.06']
const {sin,cos,PI,max,min,abs,round,sqrt}=Math
const V=T.Vector3, vector=a=>new V(...a),smooth=t=>(t=min(1,max(0,t)),t*t*(3-2*t))
function rng(seed){let x=seed|0;return ()=>{x=x+0x6D2B79F5|0;let t=Math.imul(x^x>>>15,x|1);t^=t+Math.imul(t^t>>>7,t|61);return ((t^t>>>14)>>>0)/4294967296}}
function bytes(i){return Uint8Array.from(atob(data.raw[i]),s=>s.charCodeAt(0)).buffer}
function geometry(pos,idx,uv,colors){
 let g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
 if(idx){g.setIndex(idx);g.computeVertexNormals()}
 if(uv)g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
 if(colors)g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
 return g
}
function mesh(g,m){let o=new T.Mesh(g,m);o.castShadow=o.receiveShadow=true;return o}
function bumpMap(){
 const size=512,a=new Uint8Array(size*size*4),R=rng(208)
 for(let i=0;i<a.length;i+=4){let v=42+R()*147;a[i]=a[i+1]=a[i+2]=v;a[i+3]=255}
 for(let i=0;i<11000;i++){
  let x=512*R(),y=512*R(),p=6.28*R(),f=R()*.5-.25,v=R()*225
  for(let j=0;j<25;j++){
   let ix=4*((round(x)&511)+(round(y)&511)*512)
   a[ix]=a[ix+1]=a[ix+2]=v;x+=cos(p);y+=sin(p);p+=f
  }
 }
 let tex=new T.DataTexture(a,size,size)
 tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.generateMipmaps=true;tex.minFilter=T.LinearMipmapLinearFilter;tex.magFilter=T.LinearFilter;tex.needsUpdate=true;return tex
}
function geometryGrid(arr,n,flip=false){
 let indices=[],uv=[]
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){
  let i=y*n+x;uv.push(x/(n-1),y/(n-1))
  if(x<n-1&&y<n-1)indices.push(i,i+1,i+n,i+1,i+n+1,i+n)
 }
 return geometry(arr.flat(),flip?indices.reverse():indices,uv)
}
export function makeModel(scene,redraw){
 const loader=new T.TextureLoader()
 function texture(i){
  let t=loader.load('data:image/jpeg;base64,'+data.raw[i],redraw);t.flipY=false
  if(i==4)t.colorSpace=T.SRGBColorSpace
  return t
 }
 const skin=new T.MeshStandardMaterial({map:texture(4),normalMap:texture(6),roughness:.67,normalScale:new T.Vector2(.45,.45)})
 skin.onBeforeCompile=shader=>{
  shader.vertexShader='varying vec3 labP;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n labP=position;')
   shader.fragmentShader='varying vec3 labP;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
   #include <map_fragment>
   vec3 P=labP-vec3(0.,8.,53.);
   float a=atan(P.y,P.z),w=atan(abs(P.x),length(P.yz));
   float scalp=smoothstep(-1.14,-1.0,a)*(1.-smoothstep(2.03,2.28,a))*(1.-smoothstep(1.23,1.49,w));
   float x=abs(labP.x),z=labP.z;
   vec3 coord=labP*5.;
   float noise=fract(sin(dot(floor(coord),vec3(71.2,29.61,11.73)))*4321.26);
   float pore=sin(coord.y*2.+sin(coord.x*4.32))*cos(coord.x*1.23+2.*sin(coord.y));
   noise=.48+.20*pore+.56*(noise-.5)+.21*cos(labP.x*1.9+labP.y*2.6+sin(labP.z*1.5));
   float sides=max(smoothstep(36.,60.,x)*(1.-smoothstep(34.,63.,z)),1.-smoothstep(-90.,-55.,z));
   vec3 face=diffuseColor.rgb;
   float white=smoothstep(0.35,0.8,face.b/(face.r+0.004));
   diffuseColor.rgb=mix(face,vec3(.15,.055,.029),sides*mix(.33,.94,white));
   diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.155,.058,.033),scalp);
   diffuseColor.rgb*=.99+(noise-.48)*(.09+.27*scalp)+.045*sin(labP.y*1.21)*cos(labP.x*1.1);
  `)
 }
 const g=new T.BufferGeometry()
 for(let [key,i,n] of [['position',0,3],['normal',1,3],['uv',2,2]])g.setAttribute(key,new T.BufferAttribute(new Float32Array(bytes(i)),n))
 g.setIndex(new T.BufferAttribute(new Uint32Array(bytes(3)),1));g.rotateX(PI/2);g.scale(155,155,155)
 const head=mesh(g,skin);scene.add(head);detailFace(head)
 const textile=bumpMap()
 const patch=new T.Group(),patchMat=new T.MeshStandardMaterial({color:0x724435,bumpMap:textile,bumpScale:.24,roughness:.71,side:T.DoubleSide})
 patchMat.onBeforeCompile=shader=>{
   shader.vertexShader='varying vec3 skinXYZ;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n skinXYZ=position;')
   shader.fragmentShader='varying vec3 skinXYZ;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
     #include <color_fragment>
     vec3 u=skinXYZ;
     float broad=sin(u.x*1.93+sin(u.y*1.68))*sin(u.y*2.31+sin(u.x*1.98));
     float fine=cos(u.x*13.32+cos(u.y*23.))*sin(19.*u.y+cos(12.*u.x));
     vec2 P=u.xy*4.61+.13*sin(u.xy*22.);
     vec2 cell=floor(P);
     vec2 offset=.20*sin(vec2(dot(cell,vec2(1.62,3.11)),dot(cell,vec2(6.2,9.51))));
     float pore=1.-smoothstep(.01,.32,length(fract(P)-.5-offset));
     diffuseColor.rgb*=1.04+.084*broad+.10*fine-.18*pore;
   `)
 }
 scene.add(patch)
 function crop(ss){
  for(let o of patch.children)o.geometry.dispose()
  patch.clear()
  for(let h of ss){
   const [u,v,w,d]=h.box
   const arr=grid(h.box,25),pos=arr.flat(),uv=[],idx=[],norm=[]
   function normal(x,y){
     const p=surface(x+.007,y).sub(surface(x-.007,y))
     const q=surface(x,y+.007).sub(surface(x,y-.007))
     return p.cross(q).normalize()
   }
   const cuts=[]
   for(let k=0;k<625;k++){
    const x=k%25,y=Math.floor(k/25),a=u+(x/24-.5)*w,b=v+(y/24-.5)*d
    const n=normal(a,b)
    norm.push(n)
    pos.push(...vector(arr[k]).addScaledVector(n,-2.5).toArray())
    uv.push(a*6,b*6)
    if(x<24&&y<24)idx.push(k,k+1,k+25,k+1,k+26,k+25,k+625,k+650,k+626,k+626,k+650,k+651)
    for(let t of [(x===0||x===24)&&y<24?25:0,(y===0||y===24)&&x<24?1:0]){
      if(!t)continue
      const midU=a+(t===1?w/48:0),midV=b+(t===25?d/48:0)
      if(ss.some(l=>l!==h&&abs(midU-l.box[0])<=abs(l.box[2])/2+1e-7&&abs(midV-l.box[1])<=l.box[3]/2+1e-7))continue
      cuts.push([k,k+t])
    }
   }
   if(w<0)idx.reverse()
   uv.push(...uv)
   for(const [k,t] of cuts){
     const j=pos.length/3
     for(const l of [k,t,k+625,t+625])pos.push(...pos.slice(3*l,3*l+3))
     uv.push(0,0,.04,0,0,.11,.04,.11)
     idx.push(j,j+1,j+2,j+1,j+3,j+2)
   }
   const g=geometry(pos,idx,uv)
   norm.forEach((n,k)=>g.attributes.normal.setXYZ(k,n.x,n.y,n.z))
   patch.add(mesh(g,patchMat))
  }
 }
 const hair=new T.Group();scene.add(hair)
 const coreMat=new T.MeshStandardMaterial({color:0x25211f,map:textile,bumpMap:textile,bumpScale:.38,roughness:.71,vertexColors:true})
 const filamentMat=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide})
 const rootLine=new T.LineBasicMaterial({vertexColors:true,transparent:true,depthWrite:false})
 const ribbonDepth=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,side:T.DoubleSide})
 const lineDepth=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking})
 const looseMat=new T.LineBasicMaterial({vertexColors:true,transparent:true,opacity:.58,depthWrite:false})
 const guideMat=new T.MeshStandardMaterial({color:0x307361,roughness:.7})
 const hi=new T.MeshBasicMaterial({color:0xfab66a}),gold=new T.LineBasicMaterial({color:0xfbb671,depthTest:false,transparent:true,opacity:.93})
 const xMat=new T.MeshStandardMaterial({color:0x241410}),xHi=new T.MeshBasicMaterial({color:0xef604a,depthTest:false})

 const depth=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking})
 const coverage={value:1},bindPose={value:true}
 const transforms=new Float32Array(384*134*4)
 const tex=new T.DataTexture(transforms,384,134,T.RGBAFormat,T.FloatType)
 tex.needsUpdate=true
 // Skeletal offsets indexed in thirds of each row (reference, live, relative rotation).
 for(const material of [depth,coreMat,guideMat,filamentMat,rootLine,lineDepth,ribbonDepth,looseMat,gold,hi]){
   material.customProgramCacheKey=()=>material===filamentMat?'fibres':material===rootLine?'subpixel':material===ribbonDepth?'ribbonShadow':material===lineDepth?'fiberShadow':material===looseMat?'loops':'shaft'
   material.onBeforeCompile=shader=>{
    shader.uniforms.labSkin={value:tex}
    shader.uniforms.atRest=bindPose
    if([looseMat,filamentMat,rootLine,lineDepth,ribbonDepth].includes(material))shader.defines={...shader.defines,LAB_ROOT:1}
    if(material===coreMat){
      shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`
       #include <color_fragment>
       // Vary absorption along tightly packed, winding fibre bundles.
       vec2 loc=vMapUv;
       float x=6.2831853*loc.x;
       float y=loc.y*40.;
       float wave=y*6.7+4.*sin(3.*x-.39*y)+3.*sin(8.*x+.63*y);
       float bands=sin(9.*wave+24.*x+1.9*sin(11.*x+3.*y))*.17+cos(wave*3.+7.*x)*.10;
       float threads=pow(max(.0,sin(4.2*wave+36.*x)),6.)*.62;
       float fade=1.-smoothstep(.08,.5,fwidth(wave));
       diffuseColor.rgb*=.83+fade*(bands+threads);
      `)
    }
    if(material===ribbonDepth){
      shader.vertexShader='attribute vec4 flow;\n'+shader.vertexShader
      shader.defines.RIBBON_SHADOW=1
    }
    if(material===rootLine){
      shader.uniforms.coverage=coverage
      shader.vertexShader='attribute vec4 flow;uniform float coverage;varying float fibreAlpha;\n'+shader.vertexShader
      shader.defines.SUBPIXEL=1
      shader.fragmentShader='varying float fibreAlpha;\n'+shader.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\ndiffuseColor.a*=fibreAlpha;')
    }
    if(material===filamentMat){
     shader.defines.LAB_STRIP=1
     shader.vertexShader='attribute vec4 flow; varying float ridge;\n'+shader.vertexShader
     shader.fragmentShader='varying float ridge;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
       #include <color_fragment>
       diffuseColor.rgb *= (.47+.53*sqrt(max(0.,1.-ridge*ridge)));
       diffuseColor.rgb+=vec3(.011,.010,.009)*exp(-10.*(ridge+.27)*(ridge+.27));
     `)
    }
    shader.vertexShader=`
     uniform highp sampler2D labSkin;
     uniform bool atRest;
     attribute vec2 labIndex;
     vec4 localQ(){
       if(atRest)return vec4(0.,0.,0.,1.);
       ivec2 i=ivec2(labIndex)+ivec2(256,0);
       vec4 a=texelFetch(labSkin,i,0),b=texelFetch(labSkin,i+ivec2(1,0),0);
       return normalize(mix(a,b,fract(labIndex.x)));
     }
     vec3 redirect(vec4 q,vec3 p){return p+2.*cross(q.xyz,cross(q.xyz,p)+q.w*p);}
     vec3 sampleGuide(int x, int y, float t){
       vec4 a=texelFetch(labSkin,ivec2(x,y),0);
       vec3 b=texelFetch(labSkin,ivec2(x+1,y),0).xyz;
       if(t==0.)return a.xyz;
       vec3 prev=texelFetch(labSkin,ivec2(x-int(a.w>0.),y),0).xyz;
       vec3 next=texelFetch(labSkin,ivec2(x+1+int(a.w<.999),y),0).xyz;
       vec3 f=a.w>0.?0.5*(b-prev):b-a.xyz;
       vec3 g=a.w<.999?0.5*(next-a.xyz):b-a.xyz;
       float t2=t*t;
       return mix(a.xyz,b,t2*(3.-2.*t)) + t*(1.-t)*((1.-t)*f-t*g);
     }
    `+shader.vertexShader.replace('#include <beginnormal_vertex>',`
     #include <beginnormal_vertex>
     objectNormal=redirect(localQ(),objectNormal);
    `).replace('#include <begin_vertex>',`
     #include <begin_vertex>
     int li=int(floor(labIndex.x)),ly=int(labIndex.y);
     float lt=fract(labIndex.x);

     vec4 turnQ=localQ();
     float k=1.;
     #ifdef LAB_ROOT
     k=smoothstep(0.,1.75,labIndex.x);
     #endif
     if(!atRest){
       vec3 off=transformed-sampleGuide(li,ly,lt);
       transformed=sampleGuide(li+128,ly,lt)+mix(off,redirect(turnQ,off),k);
     }
     #ifdef RIBBON_SHADOW
     vec3 camZ=vec3(modelViewMatrix[0].z,modelViewMatrix[1].z,modelViewMatrix[2].z);
     vec3 right=cross(camZ,mix(flow.xyz,redirect(turnQ,flow.xyz),k));
     transformed+=flow.w*right/max(.00001,length(right));
     #endif
     #ifdef SUBPIXEL
     fibreAlpha=clamp(abs(flow.w)*2.*coverage,0.,1.);
     vColor.rgb*=.53;
     #endif
     #ifdef LAB_STRIP
     vec3 tangent=normalize(flow.xyz);
     tangent=normalize(mix(tangent,redirect(turnQ,tangent),k));
     vec3 camZ=vec3(modelViewMatrix[0].z,modelViewMatrix[1].z,modelViewMatrix[2].z);
     vec3 right=cross(camZ,tangent);
     transformed+=flow.w*right/max(.00001,length(right));
     ridge=sign(flow.w);
     vec3 tw=normalize(mat3(modelMatrix)*tangent);
     vec3 H=normalize(normalize(vec3(-.55,-.58,.74))+normalize(vec3(viewMatrix[0].z,viewMatrix[1].z,viewMatrix[2].z)));
     float shine=pow(max(0.,1.-pow(abs(dot(tw,H)),2.)),31.);
     vColor.rgb=(.59*vColor.rgb+vec3(.041,.038,.036)*shine)*(.72+.28*smoothstep(0.,1.35,labIndex.x));
     #endif
    `)
   }
 }
 // Parallel transport along both the reference and current guides. Store the
 // relative rotation at each joint so adjacent vertex rings meet during a pull.
 const prevR=new V(),prevD=new V(),ar=new V(),br=new V(),ad=new V(),bd=new V(),stepA=new T.Quaternion(),stepB=new T.Quaternion()
 const delta=new T.Quaternion(),lastQ=new T.Quaternion()
 function transform(ss,rest=false){
   for(let i=0;i<ss.length;i++){
    let line=ss[i].line,N=line.length,base=i*384*4
    if(N>128)throw Error('Guide exceeds the 128-sample table')
    for(let j=0;j<N;j++){
     let k=base+j*4
     for(let a=0;a<3;a++){
      transforms[k+512+a]=line[j][a];if(rest)transforms[k+a]=line[j][a]
     }
     // Signifies the first joint or the penultimate joint to sampleGuide.
     transforms[k+3]=transforms[k+515]=j===0?0:j>=N-2?1:.5
    }
    delta.identity()
    for(let j=0;j<N;j++){
     if(!rest){
      const p=base+4*Math.max(j-1,0),q=base+4*Math.min(j+1,N-1)
      br.fromArray(transforms,q).sub(ar.fromArray(transforms,p)).normalize()
      bd.fromArray(transforms,q+512).sub(ad.fromArray(transforms,p+512)).normalize()
      if(j===0)delta.setFromUnitVectors(br,bd)
      else{
       stepA.setFromUnitVectors(br,prevR)
       stepB.setFromUnitVectors(prevD,bd)
       delta.premultiply(stepB).multiply(stepA).normalize()
       if(delta.dot(lastQ)<0)delta.set(-delta.x,-delta.y,-delta.z,-delta.w)
      }
      lastQ.copy(delta);prevR.copy(br);prevD.copy(bd)
     }
     delta.toArray(transforms,base+1024+4*j)
    }
   }
   bindPose.value=rest
   moved=!rest
   tex.needsUpdate=true
   if(!rest&&testLink&&crossing){
     const a=vector(anchorA.line[1]).sub(linkStart),b=vector(anchorB.line[2]).sub(linkEnd)
     let attr=testLink.geometry.attributes.position
     for(let i=0;i<attr.count;i++){
       let t=Math.floor(i/7)/64,j=3*i
       attr.setXYZ(i,linkRest[j]+a.x*(1-t)+b.x*t,linkRest[j+1]+a.y*(1-t)+b.y*t,linkRest[j+2]+a.z*(1-t)+b.z*t)
     }
     attr.needsUpdate=true
     crossing.line=lineRest.map((p,i)=>vector(p).addScaledVector(a,1-i/56).addScaledVector(b,i/56).toArray())
   }
 }
 let moved=false,testLink=null,anchorA,anchorB,linkStart,linkEnd,linkRest,lineRest
 let byID=new Map(data.slots.map(s=>[s.id,s])),geoCache=new Map(),last='',crossing=null,targets=[]
 function clear(){for(let c of hair.children){if(!c.userData.reuse)c.geometry.dispose()}hair.clear();targets=[]}
 function place(state,arr){return [arr[0]*state.width,(arr[1]-8)*state.depth+8,arr[2]]}
 function slots(state){
  let original=partition(state);byID=new Map(original.map(h=>[h.id,h]));return original.map(a=>({...a,p:place(state,a.p),n:vector([a.n[0]/state.width,a.n[1]/state.depth,a.n[2]]).normalize().toArray()}))
 }
 function resetCache(){
  for(let v of geoCache.values())for(let g of v)g.dispose()
  geoCache.clear()
 }
 function strands(ss,s,opt={}){
  let {pairIDs=pair,quality=true,mode='hair',chosen='',trace=false,only=null}=opt

  clear();head.visible=!s.patch;patch.visible=s.patch
  for(let obj of [head,patch]){obj.scale.set(s.width,s.depth,1);obj.position.y=8*(1-s.depth)}
  let key=JSON.stringify([s,mode,quality])
  if(last!==key||!only||moved)resetCache()
  last=key
  const cells=new Map(ss.map(h=>[h.id,[byID.get(h.id)]]))
  if(s.patch)crop(ss)
  transform(ss,true)
  for(let [row,h] of ss.entries()){
   let id=h.id,sel=chosen===id,gs=geoCache.get(id)
   if(!gs||only===id){
    if(gs)for(let g of gs)g.dispose()
    gs=makeHair(h,s,cells.get(id),mode,quality,row)
    geoCache.set(id,gs)
   }
   let obj=mesh(gs[0],mode!=='guide'?coreMat:sel?hi:guideMat)
   obj.frustumCulled=false;obj.customDepthMaterial=depth;obj.userData={id,reuse:true};obj.visible=mode!=='roots';hair.add(obj);targets.push(obj)
   for(let j=1;j<gs.length;j++){
    if(gs[j].userData.wrap){
     const w=new T.LineSegments(gs[j],rootLine)
     w.userData={id,row,reuse:true,wrap:true};w.frustumCulled=false;hair.add(w);continue
    }
    let l=j===1?new T.Mesh(gs[j],filamentMat):new T.LineSegments(gs[j],gs[j].userData.stroke?rootLine:looseMat)
    l.frustumCulled=false;l.userData={id,row,reuse:true}
    if(gs[j].userData.stroke){l.castShadow=true;l.customDepthMaterial=lineDepth}
    if(j===1){l.castShadow=true;l.customDepthMaterial=ribbonDepth}
    hair.add(l)
   }
   if(sel&&mode==='guide'){
    let p=h.line.map(vector),g=new T.BufferGeometry().setFromPoints(mode==='roots'?[p[0],p[1]]:p)
    g.setAttribute('labIndex',new T.Float32BufferAttribute(Array.from({length:g.attributes.position.count},(_,j)=>[min(p.length-1.0001,j),row]).flat(),2));const line=new T.Line(g,gold);line.frustumCulled=false;line.renderOrder=8;hair.add(line)
   }
  }
  crossing=null;testLink=null
  if(s.cross){
   const [a,b]=pairIDs.map(id=>ss.find(h=>h.id===id))
   let start=vector(a.line[1]),end=vector(b.line[2]),mid=start.clone().lerp(end,.52).addScaledVector(vector(a.n).add(vector(b.n)).normalize(),s.slack)
   mid.add(vector(opt.shift||[0,0,0]));let path=new T.QuadraticBezierCurve3(start,mid,end).getPoints(56)
   path.forEach((p,i)=>{p.z+=.44*sin(i*.56)*sin(i*PI/56);p.y+=.65*sin(i*.51)*sin(i*PI/56)})
   crossing={id:'X01',fromId:a.id,fromIndex:1,toId:b.id,toIndex:2,status:'unresolved',line:path.map(p=>p.toArray())}
   let x=mesh(new T.TubeGeometry(new T.CatmullRomCurve3(path),64,trace?.31:(s.arealRoots?.043:.102),6,false),trace?xHi:xMat)
   testLink=x;anchorA=a;anchorB=b;linkStart=vector(a.line[1]);linkEnd=vector(b.line[2]);lineRest=crossing.line;linkRest=x.geometry.attributes.position.array.slice()
   x.renderOrder=9;hair.add(x)
  }
 }
 function makeHair(h,s,cells,mode,hq,row){
  s={...s,...h.traits}
  let R=rng(h.seed^0x2342),p=h.line.map(vector),curve=new T.CatmullRomCurve3(p)
  let root=mode==='roots',geom=mode==='guide',detail=hq,stops=root?min(1,(s.growth+1.4)/h.L):1
  const n=geom?p.length-1:max(6,Math.ceil(h.L*stops/((s.arealRoots||s.patch)?.22:.69))),m=geom?6:21
  let vs=[],ns=[],uv=[],idx=[],colors=[],frames=[],radii=h.radii
  const tone=(s.arealRoots?.77:.68)+R()*.42,phase=R()*PI*2
  const pitch=.19+R()*.41,rate=.41+R()*.32,tail=R(),delta=.34+.94*R(),alt=6.283*R()
  const gain=s.arealRoots?(h.history?.added||0):0
  const swirl=x=>x*pitch+.67*sin(.25*x+phase)+.41*cos(.13*x+alt)
  const field=x=>sin(.13*x+phase)*.54+sin(.46*x+alt)*.34+cos(.84*x+phase)*.12
  let u,prev
  for(let j=0;j<=n;j++){
    let t=j/n*stops,dist=t*h.L,x=dist-gain,f=t*(radii.length-1),k=min(radii.length-2,Math.floor(f))
    const center=geom?p[j].clone():curve.getPoint(t),w=curve.getTangent(t)
    if(!u)u=new V().crossVectors(w,abs(w.y)<.9?new V(0,1,0):new V(1,0,0)).normalize()
    else u=u.clone().addScaledVector(w,-w.dot(u)).normalize()
    let v=w.clone().cross(u).normalize()
    let r=geom?.54:(radii[k]+(radii[k+1]-radii[k])*(f-k))*(.977+.026*sin(phase+x*.65)+s.texture*.085*field(x))
    if(!geom)r*=smooth((dist-.44*s.growth)/max(2.1,s.growth*.68))
    if(!geom&&s.arealRoots&&h.history?.bound>0){
      const tightening=smooth(h.history.bound/5)*(1-smooth((h.history.day-h.history.serviceDay)*h.history.rate/15))
      const neck=smooth(dist/max(1,s.growth*.68))*(1-smooth((dist-s.growth*.86)/max(6,h.r*2.7)))
      r*=1-.46*tightening*neck
    }
    if(!geom&&!root&&t>.82){
      const end=(1-t)*h.L,blunt=.95-s.tip*.54+.23*tail
      if(s.arealRoots){
        const taper=1.1+h.r*(.63+1.45*tail+1.75*s.tip+(.9*(s.stage===0)))
        const low=.19+.45*(1-s.tip)+.18*(1-tail)
        r*=low+(1-low)*smooth(end/taper)
        r=max(r,h.r*blunt*(.49+.39*tail)*smooth(end/max(1.4,taper*.56)))
      }else r=max(r,h.r*blunt*smooth(end/max(.75,h.r*(1.22-blunt*.79))))
    }
    const angle=phase+x*rate+.91*sin(.188*x+alt)
    const coil=geom?0:s.curl*(s.stage===0?1.45:.66)*smooth(dist/12)*delta*(1+1.65*t*t)*(.8+.34*field(x))
    center.addScaledVector(u,coil*cos(angle)).addScaledVector(v,coil*sin(angle));if(!geom&&s.arealRoots){
      const uEnd=smooth(1-(h.L-dist)/(h.r*(3+2*tail)))
      const curlEnd=uEnd*(s.tip+.18)*(s.stage===0?1.6:1.04)
      center.addScaledVector(u,curlEnd*sin(phase+x*.65)).addScaledVector(v,curlEnd*cos(phase+x*.65))
    }
    frames.push({center,u,v,r,x:dist,w,material:x})
    for(let i=0;i<=m;i++){
      let a=i/m*PI*2+.012*x+phase
      let d=geom?1:1+.017*sin(phase+x*1.4)+.039*sin(3*a+.14*x)+.033*cos(a*5-.23*x)+.022*sin(7*a+x*.7)+s.texture*(.044*cos(2*a-swirl(x))+.022*sin(7*a+1.2*x+alt))
      let q=center.clone().addScaledVector(u,r*cos(a)*d).addScaledVector(v,r*sin(a)*d)
      vs.push(q.x,q.y,q.z);ns.push(min(f,radii.length-1.0001),row);uv.push(i/m,x*.025)
      let col=tone*(.64+R()*.72)*min(1,.55+dist/42)*(1+.18*sin(a*3+swirl(x)))
      colors.push(col,col,col)
      if(j&&i){let l=j*(m+1)+i;idx.push(l-m-2,l-m-1,l,l-m-2,l,l-1)}
    }
  }
  let core=geometry(vs,idx,uv,colors),na=core.attributes.normal
  for(let j=0;j<=n;j++){let i=j*(m+1),a=new V().fromBufferAttribute(na,i).add(new V().fromBufferAttribute(na,i+m)).normalize()
    na.setXYZ(i,a.x,a.y,a.z);na.setXYZ(i+m,a.x,a.y,a.z)}
  core.setAttribute('labIndex',new T.Float32BufferAttribute(ns,2));if(geom||!hq)return [core]
  let lines=[],lc=[],flies=[],fc=[],fsi=[],lsi=[]
  function add(A,B,color,loose=false,ta=0,tb=0){
    let arr=loose?fsi:lsi, hi=radii.length-1
    arr.push(min(hi-.0001,max(0,ta*hi)),row,min(hi-.0001,max(0,tb*hi)),row)
    let xyz=loose?flies:lines,c=loose?fc:lc
    xyz.push(A.x,A.y,A.z,B.x,B.y,B.z)
    c.push(color,color*.81,color*.70,color,color*.81,color*.70)
  }
  const gather=rootedFibres(h,{...s,row},curve,rng(h.seed^0x6fd8ab))
  if(!root){
   R=rng(h.seed^0x32ab6)
   for(let j=0;j<28;j++){
    let theta=R()*PI*2,wave=.3+R()*.54,shade=.004+R()**3*.065
    let prev
    for(let {center,u,v,r,x,material} of frames){
     let a=theta+material*wave+.28*sin(theta+material*.65)+.07*sin(theta+material*2.34)+.16*sin(alt+material*1.25)
     let radius=r*(1.038+.054*sin(theta+x*.52)+.048*cos(x*1.2+theta))
     let pt=center.clone().addScaledVector(u,radius*cos(a)).addScaledVector(v,radius*sin(a))
     if(prev)add(prev,pt,shade,true,x/h.L-1/n,x/h.L)
     prev=pt
    }
   }
   R=rng(h.seed^0x331de62)
   let loops=round((h.L-gain)*1.23*(.35+1.1*s.frizz)*[.83,1.4,1.3,1,.94][s.stage])
   for(let j=0;j<loops;j++){
     const tip=j<loops*(.045+s.tip*.19),theta=R()*2*PI,span=3+R()*11,begin=tip?h.L-span*(.99-s.tip*.47*tail):gain+R()*(h.L-gain-span)
     const shade=.004+R()**4*.087,rate=R()*2-1,height=(.28+R()**2*4.1)*s.frizz,free=R()<.42,curls=11+R()*18
     let prev
     for(let l=0,N=(s.arealRoots||s.patch)?67:29;l<=N;l++){
      let t=l/N,dist=begin+t*span
      let pos=dist*n/h.L,lo=min(n-1,Math.floor(pos)),A=frames[lo],B=frames[lo+1]
      let d=pos-lo,q=A.center.clone().lerp(B.center,d),a=theta+rate*t*2.84+.18*sin(curls*t+theta)
      let rr=(A.r+(B.r-A.r)*min(1,d))*.95+sin(t*(free?1.8:3.14))*height+.35*cos(curls*t+theta)
      q.addScaledVector(A.u,cos(a)*rr).addScaledVector(A.v,sin(a)*rr)
      q.addScaledVector(A.w,.44*sin(curls*t+theta));if(prev)add(prev,q,shade,true,(dist-span/N)/h.L,dist/h.L)
      prev=q
     }
   }
  }
  // Independent ends emerge in small families and finish at different
  // distances. The guide and its contact radius remain the mechanical envelope.
  if(!root&&s.arealRoots){
    const family=rng(h.seed^0x4736),groups=4+round(8*s.tip)
    for(let j=0;j<groups;j++){
      const a=family()*2*PI,rise=(.35+2.7*family())*(.32+s.tip)*(s.stage===0?1.45:1)
      const start=3+family()*4,twist=(family()-.5)*3.1,lay=family()
      for(let l=0;l<7;l++){
        const spread=family()*.31,tail=a+family()*.18,bright=.006+.031*family()**3
        const p=family(),len=rise*(.58+.79*family()),off=family()*1.15
        let pre
        for(let i=0;i<=38;i++){
          const t=i/38,m=1-t,d=h.L-m*start,f=d/h.L*n,k=min(n-1,Math.floor(f)),F=frames[k],B=frames[k+1]
          const x=F.center.clone().lerp(B.center,f-k),theta=tail+twist*t+(11+5*lay)*t*t+.4*sin(9*t+off)
          const r=(F.r+(B.r-F.r)*(f-k))*(.87+spread)+t*t*(.29+.47*lay+.26*sin(t*13+p))
          x.addScaledVector(B.u,cos(theta)*r).addScaledVector(B.v,sin(theta)*r).addScaledVector(B.w,t*t*len)
          if(pre)add(pre,x,bright,true,(d-start/38)/h.L,d/h.L)
          pre=x
        }
      }
    }
  }
  const result=[core,gather]
  if(flies.length)result.push(geometry(flies,null,null,fc))
  if(result[2])result[2].setAttribute('labIndex',new T.Float32BufferAttribute(fsi,2))
  // Use the exact same curves to integrate coverage when every ribbon
  // projects to less than a pixel. Keep all segments of every hair.
  const stroke=new T.BufferGeometry()
  for(const attr of ['position','color','flow','labIndex'])stroke.setAttribute(attr,gather.attributes[attr])
  const si=new Uint32Array(2*gather.userData.segments)
  for(let k=0;k<si.length/2;k++){si[2*k]=2*(k+Math.floor(k/gather.userData.N));si[2*k+1]=si[2*k]+2}
  stroke.setIndex(new T.BufferAttribute(si,1));stroke.userData={...gather.userData,stroke:true}
  result.push(stroke)
  if(!root)result.push(winding(h,s,frames,row,phase,swirl,rng(h.seed^0x7931)))
  return result
 }
 function prepare(camera,ss,px){
   coverage.value=px
   const narrow=px*.10<=1
   let view=new T.Matrix4().multiplyMatrices(camera.matrixWorldInverse,scene.matrixWorld)
   const pool=[]
   for(const l of hair.children){
    if(l.userData.solidWrap)continue
    if(l.userData.wrap){
     let row=l.userData.row,h=ss[row],line=h.line
     // A conservative expanded screen box around every guide segment.
     let visible=false
     for(const p of line){
       let q=vector(p).applyMatrix4(view)
       if(Math.abs(q.x)<camera.right+22&&Math.abs(q.y)<camera.top+22){visible=true;break}
     }
     l.visible=visible&&narrow
     let strip=l.userData.shell
     if(visible&&!narrow&&!strip){
       strip=new T.Mesh(ribbon(l.geometry),filamentMat)
       strip.userData.solidWrap=true;strip.frustumCulled=false;l.userData.shell=strip
       pool.push(strip)
     }
     if(strip)strip.visible=visible&&!narrow
     continue
    }
    if(l.material===filamentMat||l.material===rootLine){
      // The depth pass projects the attached curve away from the view.
      let isStroke=l.material===rootLine
      l.visible=isStroke===narrow
      l.castShadow=true
      // Cull only a root whose complete motion envelope lies outside the frame.
      if(l.visible){
       const h=ss[l.userData.row]
       const mid=vector(h.p).applyMatrix4(view)
       const extent=1.5*Math.sqrt(l.geometry.userData.area)+28+h.traits.growth
       if(Math.abs(mid.x)>camera.right+extent||Math.abs(mid.y)>camera.top+extent)l.visible=false
      }
    }
   }
   for(let obj of pool)hair.add(obj)
 }
 // The same roots, coils and flyaways stay on screen even when in motion.
 function detail(){
   let root=0,fly=0,hairs=0,surface=0
   for(const l of hair.children)if(l.visible&&l.geometry.userData.wrap)surface+=l.geometry.userData.segments;else if(l.visible&&(l.material===filamentMat||l.material===rootLine)){root+=l.geometry.userData.segments;hairs+=l.geometry.userData.hairs}else if(l.visible&&l.isLineSegments){
    const size=l.geometry.attributes.position.count/2
    if(l.material===filamentMat)root+=size
    if(l.material===looseMat)fly+=size
   }
   return {root,fly,hairs,surface}
 }
 function reserve(records){
   for(const [owner,list] of geoCache){
    for(const g of list)if(g.userData.hairs){
     const m=g.userData,ix=g.index.array,count=(m.stroke?2:6)*m.N
     const hidden=m.hidden??=new Map()
     const needed=new Set(records.filter(r=>r.owner===owner).map(r=>r.serial))
     for(const [k,raw] of hidden)if(!needed.has(k)){
       ix.set(raw,k*count);hidden.delete(k);g.index.needsUpdate=true
     }
     for(const k of needed)if(!hidden.has(k)&&k<m.hairs){
       const j=k*count
       hidden.set(k,ix.slice(j,j+count));ix.fill(ix[j],j,j+count);g.index.needsUpdate=true
     }
    }
   }
 }
 return {strands,slots,transform,prepare,detail,reserve,gather:id=>geoCache.get(id)?.[1],get targets(){return targets},get crossing(){return crossing},head,patch}
}
