import {packSections,unpackSections} from './storage.js'
import {rootBounds,rootPlanes,rootVisible,sameCentres} from './root-bounds.js'
import {ribbon} from './winding.js'
import {rootLight} from './scalp-light.js'
import {makeHair,rng,geometry} from './hair-geometry.js'
import {buildSections} from './section-pool.js'
import * as T from 'three'
import {partition,grid,surface} from './grid.js'
import {detailFace} from './face.js'
import data from './data.js'
export const pair=['L01.06','R01.06']
const {sin,cos,PI,max,min,abs,round,sqrt}=Math
const V=T.Vector3, vector=a=>new V(...a),smooth=t=>(t=min(1,max(0,t)),t*t*(3-2*t))
function bytes(i){return Uint8Array.from(atob(data.raw[i]),s=>s.charCodeAt(0)).buffer}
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
export function makeModel(scene,redraw,independent=false){
 const loader=new T.TextureLoader(),localShade=rootLight()
 function texture(i){
  let t=loader.load('data:image/jpeg;base64,'+data.raw[i],redraw);t.flipY=false
  if(i==4)t.colorSpace=T.SRGBColorSpace
  return t
 }
 function portrait(){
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
  localShade.install(shader,'labP','1.')
 }
 const g=new T.BufferGeometry()
 for(let [key,i,n] of [['position',0,3],['normal',1,3],['uv',2,2]])g.setAttribute(key,new T.BufferAttribute(new Float32Array(bytes(i)),n))
 g.setIndex(new T.BufferAttribute(new Uint32Array(bytes(3)),1));g.rotateX(PI/2);g.scale(155,155,155)
 const head=mesh(g,skin);scene.add(head);detailFace(head)
 return head
 }
 const head=independent?null:portrait()
 const textile=bumpMap()
 const patch=new T.Group(),patchMat=new T.MeshStandardMaterial({color:0x724435,bumpMap:textile,bumpScale:.24,roughness:.71,side:T.DoubleSide})
 patchMat.onBeforeCompile=shader=>{
   shader.vertexShader='attribute float upperSkin; varying float topSkin; varying vec3 skinXYZ;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n skinXYZ=position; topSkin=upperSkin;')
   shader.fragmentShader='varying float topSkin; varying vec3 skinXYZ;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
     #include <color_fragment>
     vec3 u=skinXYZ;
     float broad=sin(u.x*1.93+sin(u.y*1.68))*sin(u.y*2.31+sin(u.x*1.98));
     float fine=cos(u.x*13.32+cos(u.y*23.))*sin(19.*u.y+cos(12.*u.x));
     vec2 P=u.xy*4.61+.13*sin(u.xy*22.);
     vec2 cell=floor(P);
     vec2 offset=.20*sin(vec2(dot(cell,vec2(1.62,3.11)),dot(cell,vec2(6.2,9.51))));
     float pore=1.-smoothstep(.01,.32,length(fract(P)-.5-offset));
     diffuseColor.rgb*=1.04+.084*broad+.10*fine-.18*pore;
     if(groomLighting){
       float mottling=sin(.62*u.x+.28*sin(u.y*1.92))*cos(.83*u.y+.43*sin(1.67*u.x));
       diffuseColor.rgb*=vec3(.88,.98,1.04)*(1.+.074*mottling);
       diffuseColor.rgb=mix(diffuseColor.rgb*vec3(.71,.58,.56),diffuseColor.rgb,topSkin);
     }
   `)
   localShade.install(shader,'skinXYZ','topSkin')
 }
 scene.add(patch)
 function crop(ss,refine){
  for(let o of patch.children)o.geometry.dispose()
  patch.clear()
  for(let h of ss){
   const [u,v,w,d]=h.box
   const arr=grid(h.box,25,refine),pos=arr.flat(),uv=[],idx=[],norm=[]
   function normal(x,y){
     const p=surface(x+.007,y,refine).sub(surface(x-.007,y,refine))
     const q=surface(x,y+.007,refine).sub(surface(x,y-.007,refine))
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
   g.setAttribute('upperSkin',new T.BufferAttribute(new Float32Array(pos.length/3).fill(1,0,625),1))
   norm.forEach((n,k)=>g.attributes.normal.setXYZ(k,n.x,n.y,n.z))
   patch.add(mesh(g,patchMat))
  }
 }
 const hair=new T.Group();scene.add(hair)
 const coreMat=new T.MeshStandardMaterial({color:0x25211f,map:textile,bumpMap:textile,bumpScale:.38,roughness:.71,vertexColors:true})
 const filamentMat=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide})
 const rootLine=new T.LineBasicMaterial({vertexColors:true,transparent:true,depthWrite:false})
 const wrapLine=rootLine.clone()
 const ribbonDepth=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,side:T.DoubleSide})
 const lineDepth=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking})
 const looseMat=new T.LineBasicMaterial({vertexColors:true,transparent:true,opacity:.58,depthWrite:false})
 const guideMat=new T.MeshStandardMaterial({color:0x307361,roughness:.7})
 const hi=new T.MeshBasicMaterial({color:0xfab66a}),gold=new T.LineBasicMaterial({color:0xfbb671,depthTest:false,transparent:true,opacity:.93})
 const xMat=new T.MeshStandardMaterial({color:0x241410}),xHi=new T.MeshBasicMaterial({color:0xef604a,depthTest:false})

 const depth=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking})
 const coverage={value:1},bindPose={value:true}
 // Each guide has three texel ranges. 512 leaves a guard sample at the
 // tip even for the longest 480-interval growth scenario (WebGL2 min 2048).
 const joints=512,stride=joints*3,offset=joints*4
 const transforms=new Float32Array(stride*134*4)
 const tex=new T.DataTexture(transforms,stride,134,T.RGBAFormat,T.FloatType)
 tex.needsUpdate=true
 // Skeletal offsets indexed in thirds of each row (reference, live, relative rotation).
 for(const material of [depth,coreMat,guideMat,filamentMat,rootLine,wrapLine,lineDepth,ribbonDepth,looseMat,gold,hi]){
   material.customProgramCacheKey=()=>material===filamentMat?'fibres':material===rootLine?'subpixel':material===wrapLine?'surfaceLines':material===ribbonDepth?'ribbonShadow':material===lineDepth?'fiberShadow':material===looseMat?'loops':'shaft'
   material.onBeforeCompile=shader=>{
    shader.uniforms.groomLighting=localShade.newModel
    shader.uniforms.labSkin={value:tex}
    shader.uniforms.atRest=bindPose
    if([looseMat,filamentMat,rootLine,wrapLine,lineDepth,ribbonDepth].includes(material))shader.defines={...shader.defines,LAB_ROOT:1}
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
    if(material===rootLine||material===wrapLine){
      shader.uniforms.coverage=coverage
      shader.vertexShader='attribute vec4 flow;uniform float coverage;varying float fibreAlpha;\n'+shader.vertexShader
      shader.defines.SUBPIXEL=1
      shader.fragmentShader='varying float fibreAlpha;\n'+shader.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\ndiffuseColor.a*=fibreAlpha;')
    }
    if(material===filamentMat){
     shader.defines.LAB_STRIP=1
     shader.vertexShader='attribute vec4 flow; varying float ridge;\n'+shader.vertexShader
     shader.fragmentShader='uniform bool groomLighting; varying float ridge;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
       #include <color_fragment>
       diffuseColor.rgb *= (.47+.53*sqrt(max(0.,1.-ridge*ridge)));
       if(groomLighting){
         float glint=exp(-6.*(ridge+.21)*(ridge+.21));
         diffuseColor.rgb*=.87+.36*glint;
       }else diffuseColor.rgb+=vec3(.011,.010,.009)*exp(-10.*(ridge+.27)*(ridge+.27));
     `)
    }
    shader.vertexShader=`
     uniform highp sampler2D labSkin;
     uniform bool groomLighting;
     uniform bool atRest;
     attribute vec2 labIndex;
     vec4 localQ(){
       if(atRest)return vec4(0.,0.,0.,1.);
       ivec2 i=ivec2(labIndex)+ivec2(${2*joints},0);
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
       transformed=sampleGuide(li+${joints},ly,lt)+mix(off,redirect(turnQ,off),k);
     }
     #ifdef RIBBON_SHADOW
     vec3 camZ=vec3(modelViewMatrix[0].z,modelViewMatrix[1].z,modelViewMatrix[2].z);
     vec3 right=cross(camZ,mix(flow.xyz,redirect(turnQ,flow.xyz),k));
     transformed+=flow.w*right/max(.00001,length(right));
     #endif
     #ifdef SUBPIXEL
     fibreAlpha=clamp(abs(${material===wrapLine?'flow.x':'flow.w'})*2.*coverage,0.,1.);
     vColor.rgb*=groomLighting?.63:.53;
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
     if(groomLighting){
       vec3 eye=normalize(vec3(viewMatrix[0].z,viewMatrix[1].z,viewMatrix[2].z));
       vec3 fill=normalize(vec3(.37,.86,.72)+eye);
       float sheen=pow(max(0.,1.-pow(abs(dot(tw,fill)),2.)),14.);
       float occlusion=.66+.34*smoothstep(.02,1.1,labIndex.x);
       vColor.rgb=(.55*vColor.rgb+vec3(.053,.050,.048)*shine+vec3(.022,.022,.024)*sheen)*occlusion;
     }else vColor.rgb=(.59*vColor.rgb+vec3(.041,.038,.036)*shine)*(.72+.28*smoothstep(0.,1.35,labIndex.x));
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
    let line=ss[i].line,N=line.length,base=i*stride*4
    if(N>=joints)throw Error('Guide exceeds the joint table')
    for(let j=0;j<N;j++){
     let k=base+j*4
     for(let a=0;a<3;a++){
      transforms[k+offset+a]=line[j][a];if(rest)transforms[k+a]=line[j][a]
     }
     // Signifies the first joint or the penultimate joint to sampleGuide.
     transforms[k+3]=transforms[k+offset+3]=j===0?0:j>=N-2?1:.5
    }
    delta.identity()
    for(let j=0;j<N;j++){
     if(!rest){
      const p=base+4*Math.max(j-1,0),q=base+4*Math.min(j+1,N-1)
      br.fromArray(transforms,q).sub(ar.fromArray(transforms,p)).normalize()
      bd.fromArray(transforms,q+offset).sub(ad.fromArray(transforms,p+offset)).normalize()
      if(j===0)delta.setFromUnitVectors(br,bd)
      else{
       stepA.setFromUnitVectors(br,prevR)
       stepB.setFromUnitVectors(prevD,bd)
       delta.premultiply(stepB).multiply(stepA).normalize()
       if(delta.dot(lastQ)<0)delta.set(-delta.x,-delta.y,-delta.z,-delta.w)
      }
      lastQ.copy(delta);prevR.copy(br);prevD.copy(bd)
     }
     delta.toArray(transforms,base+2*offset+4*j)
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
 let geoCache=new Map(),crossing=null,targets=[]
 function clear(){for(let c of hair.children){if(!c.userData.reuse)c.geometry.dispose()}hair.clear();targets=[]}
 function place(state,arr){return [arr[0]*state.width,(arr[1]-8)*state.depth+8,arr[2]]}
 function slots(state){
  return partition(state).map(a=>({...a,p:place(state,a.p),n:vector([a.n[0]/state.width,a.n[1]/state.depth,a.n[2]]).normalize().toArray()}))
 }
 // A section can be reused only when every input affecting its mesh is
 // identical. Presentation, selection, physics-only settings and X01 are
 // excluded. An exact coordinate comparison also catches posed crop edits.
 const saved=new Map()
 let settingsKey=''
 function evict(id){
  const rec=saved.get(id)
  if(rec)for(const g of rec.parts)g.dispose()
  saved.delete(id)
 }
 function sourceKey(h){
  const source=x=>x&&[x.id,x.seed,x.box,x.p,x.n,x.line,x.L,x.r,x.radii,x.traits,x.history,x.links,x._mat?.interfaces]
  return JSON.stringify([source(h),source(h._start),h.history?.day?h.patchBoxes:null])
 }
 function setRow(parts,row){
  // The guide table is indexed by the current crop order. The shared root
  // ribbon/line attributes need one update, even if both views refer to them.
  const done=new Set()
  for(const g of parts){
    const attr=g.attributes.labIndex
    if(!attr||done.has(attr))continue
    done.add(attr)
    for(let j=1;j<attr.array.length;j+=2)attr.array[j]=row
    attr.needsUpdate=true
  }
 }
 function strands(ss,s,opt={}){
  const {mode='hair',quality=true,stats={},progress=()=>{}}=opt
  const {patch,cross,slack,gravity,stiffness,density,damping,...appearance}=s
  const key=JSON.stringify([appearance,s.arealRoots?false:patch,quality])
  clear()
  if(key!==settingsKey){
   for(const id of saved.keys())evict(id)
   settingsKey=key
  }
  // Release references before asking workers to allocate replacement arrays.
  geoCache.clear()
  const plan=ss.map((h,row)=>{
    const signature=sourceKey(h)
    const item=saved.get(h.id)
    if(item&&(item.signature!==signature||item.feed!==h.feed))evict(h.id)
    const existing=saved.get(h.id)
    const hit=existing&&(existing.mode===mode||existing.mode==='hair'&&mode==='roots')
    return {h,s,mode,quality,row,signature,parts:hit?existing.parts:null}
  })
  const jobs=plan.filter(j=>!j.parts)
  stats.built=jobs.length
  stats.reused=plan.length-jobs.length
  function commit(){
   for(const j of plan){
     const old=saved.get(j.h.id)
     if(old?.parts===j.parts){
      if(old.row!==j.row)setRow(j.parts,j.row)
      old.row=j.row
     }else if(mode!=='guide'){
       evict(j.h.id)
       saved.set(j.h.id,{parts:j.parts,mode,row:j.row,signature:j.signature,feed:j.h.feed})
     }
     geoCache.set(j.h.id,j.parts)
   }
   assemble(ss,s,opt)
  }
  if(!jobs.length){commit();return}
  if(mode==='guide'||typeof document==='undefined'){
   for(const j of jobs)j.parts=makeHair(j.h,j.s,j.mode,j.quality,j.row)
   commit();return
  }
  for(const j of jobs)evict(j.h.id)
  // Measure each root as its worker returns, so the first macro zoom
  // never has to scan an entire head in a single animation frame.
  return buildSections(jobs,progress,stats,(parts,timing)=>{
    if(!s.patch&&parts[1]?.userData.hairs)rootBounds(parts[1],joints)
    opt.stageBuffers?.(parts,timing)
  }).then(commit)
 }
 function assemble(ss,s,opt){
  const {pairIDs=pair,mode='hair',chosen='',trace=false}=opt
  if(!head&&!s.patch)throw Error("Open Full head to render a head case.")
  if(head)head.visible=!s.patch
  patch.visible=s.patch
  for(const obj of head?[head,patch]:[patch]){obj.scale.set(s.width,s.depth,1);obj.position.y=8*(1-s.depth)}
  if(s.patch)crop(ss,s.coherentRoots&&s.wearDays>0)
  transform(ss,true)
  for(let [row,h] of ss.entries()){
   const id=h.id,sel=chosen===id,gs=geoCache.get(id)
   let obj=mesh(gs[0],mode!=='guide'?coreMat:sel?hi:guideMat)
   obj.frustumCulled=false;obj.customDepthMaterial=depth;obj.userData={id,reuse:mode!=='guide'};obj.visible=mode!=='roots';hair.add(obj);targets.push(obj)
   for(let j=1;j<gs.length;j++){
    if(mode==='roots'&&!gs[j].userData.hairs)continue
    if(gs[j].userData.wrap){
     const w=new T.LineSegments(gs[j],gs[j].attributes.flow.itemSize===1?wrapLine:rootLine)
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
  localShade.set(mode!=='guide',s,geoCache)
  updateCrossing(ss,s,pairIDs,trace,opt.shift)
 }
 function updateCrossing(ss,s,pairIDs,trace,shift){
  if(testLink?.parent){hair.remove(testLink);testLink.geometry.dispose()}
  crossing=null;testLink=null
  if(s.cross){
   const [a,b]=pairIDs.map(id=>ss.find(h=>h.id===id))
   let start=vector(a.line[1]),end=vector(b.line[2]),mid=start.clone().lerp(end,.52).addScaledVector(vector(a.n).add(vector(b.n)).normalize(),s.slack)
   mid.add(vector(shift||[0,0,0]));let path=new T.QuadraticBezierCurve3(start,mid,end).getPoints(56)
   path.forEach((p,i)=>{p.z+=.44*sin(i*.56)*sin(i*PI/56);p.y+=.65*sin(i*.51)*sin(i*PI/56)})
   crossing={id:'X01',fromId:a.id,fromIndex:1,toId:b.id,toIndex:2,status:'unresolved',line:path.map(p=>p.toArray())}
   let x=mesh(new T.TubeGeometry(new T.CatmullRomCurve3(path),64,trace?.31:(s.arealRoots?.043:.102),6,false),trace?xHi:xMat)
   testLink=x;anchorA=a;anchorB=b;linkStart=vector(a.line[1]);linkEnd=vector(b.line[2]);lineRest=crossing.line;linkRest=x.geometry.attributes.position.array.slice()
   x.renderOrder=9;hair.add(x)
  }
 }
 function prepare(camera,ss,px,watch=[]){
   coverage.value=px
   const narrow=px*.10<=1
   let view=new T.Matrix4().multiplyMatrices(camera.matrixWorldInverse,scene.matrixWorld)
   const pool=[],remove=[],roots=[]
   const planes=rootPlanes(camera,view,scene,px)
   // Release obsolete ribbon copies before expanding any new ones.
   // Keep the selected pair and any released-hair index masks intact.
   for(let row=0;row<ss.length;row++){
     const id=ss[row].id,parts=geoCache.get(id),g=parts?.[1]
     if(!g?.userData.hairs)continue
     const bounds=rootBounds(g,joints)
     const visible=rootVisible(bounds,planes,moved?transforms:null,row,joints)
     roots[row]={bounds,visible}
     if((narrow||!visible)&&!g.userData.packed&&!watch.includes(id)&&!g.userData.hidden?.size){
       packSections(parts)
       sameCentres(g,bounds)
     }
   }
   let shadowChanged=false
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
     if(strip&&(!visible||narrow)){
       strip.geometry.dispose()
       remove.push(strip)
       delete l.userData.shell
     }
     continue
    }
    if(l.material===filamentMat||l.material===rootLine){
      const {row,id}=l.userData,cell=roots[row]
      const isStroke=l.material===rootLine
      const visible=isStroke===narrow&&cell?.visible!==false
      if(visible!==l.visible)shadowChanged=true
      l.visible=visible;l.castShadow=true
      if(visible&&!isStroke&&l.geometry.userData.packed){
        unpackSections(geoCache.get(id))
        sameCentres(l.geometry,cell?.bounds)
      }
    }
   }
   for(const obj of remove)hair.remove(obj)
   for(const obj of pool)hair.add(obj)
   // The app caches shadow maps between camera moves. If the caster
   // set changes the next render must refresh the depth pass as well.
   if(shadowChanged)redraw?.()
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
    if(list[1]?.userData.packed){
      if(!records.some(r=>r.owner===owner))continue
      unpackSections(list)
    }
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
   localShade.refresh(records)
 }
 return {remember:h=>{const item=saved.get(h.id);if(item)item.feed=h.feed},strands,slots,transform,updateCrossing,prepare,detail,reserve,raw:id=>geoCache.get(id)?.[1],gather:id=>unpackSections(geoCache.get(id)),rootData:id=>geoCache.get(id)?.[1]?.userData,get targets(){return targets},get crossing(){return crossing},head,patch}
}
