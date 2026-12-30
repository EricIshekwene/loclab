// Near-pore ambient occlusion in the head's own angular coordinates.
// Project the first few millimetres of each generated ribbon onto the scalp.
// No painted sections, loc masks or samples from the photographs are used.
// This is a rest-groom approximation. Moving shadows use the live depth pass.
import * as T from 'three'
const N=2048
const {min,max,atan2,sqrt,floor,exp}=Math
function blur(input,output,vertical,r){
 const stride=vertical?N:1
 const range=2*r+1
 for(let j=0;j<N;j++){
  let k=vertical?j:j*N,sum=0
  for(let m=0;m<=r;m++)sum+=input[k+m*stride]
  for(let i=0;i<N;i++,k+=stride){
   output[k]=sum/range
   if(i>=r)sum-=input[k-r*stride]
   if(i+r+1<N)sum+=input[k+(r+1)*stride]
  }
 }
}
// For a crop, the first possible nonzero output is r samples before
// the first input. Skip only leading zeros, then run the same rolling sum
// in the same order. Expand one axis at a time, including the clipped halo.
function cropBlur(input,output,vertical,r,box){
 const stride=vertical?N:1,range=2*r+1
 const first=vertical?box.left:box.top,last=vertical?box.right:box.bottom
 const lo=max(0,(vertical?box.top:box.left)-r)
 const hi=min(N-1,(vertical?box.bottom:box.right)+r)
 for(let j=first;j<=last;j++){
   let k=(vertical?j:j*N)+lo*stride,sum=0
   for(let m=0;m<=r&&lo+m<N;m++)sum+=input[k+m*stride]
   for(let i=lo;i<=hi;i++,k+=stride){
     output[k]=sum/range
     if(i>=r)sum-=input[k-r*stride]
     if(i+r+1<N)sum+=input[k+(r+1)*stride]
   }
 }
 if(vertical){box.top=lo;box.bottom=hi}
 else{box.left=lo;box.right=hi}
}
function paintCrop(data,a,box,diffuse){
 for(let y=box.top;y<=box.bottom;y++){
   const end=N*y+box.right
   for(let i=N*y+box.left;i<=end;i++){
     if(diffuse)data[i]+=Math.round(151*(1-exp(-2.1*a[i])))
     else data[i]=Math.round(104*(1-exp(-2.5*a[i])))
   }
 }
}
export function rootLight(){
 const data=new Uint8Array(N*N),tex=new T.DataTexture(data,N,N,T.RedFormat)
 tex.generateMipmaps=true;tex.magFilter=T.LinearFilter;tex.minFilter=T.LinearMipmapLinearFilter
 tex.needsUpdate=true
 let previous=null
 let current=null,last=null,visible=false,cache,settings,prior=[]
 const sampler={value:tex},enabled={value:false},newModel={value:false}
 function install(shader,position,top){
  shader.uniforms.poreShade=sampler
  shader.uniforms.poreActive=enabled
  shader.uniforms.groomLighting=newModel
  shader.fragmentShader='uniform sampler2D poreShade; uniform bool poreActive; uniform bool groomLighting;\n'+
    shader.fragmentShader.replace('#include <opaque_fragment>',`
      if(poreActive){
       vec3 nearRoot=${position}-vec3(0.,8.,53.);
       vec2 scalpUV=(vec2(atan(nearRoot.x,length(nearRoot.yz)),atan(nearRoot.y,nearRoot.z))+vec2(1.5,1.25))/vec2(3.,3.6);
       float shade=texture2D(poreShade,scalpUV).r*(${top});
       outgoingLight *= 1.-vec3(.83,.87,.90)*shade;
      }
      #include <opaque_fragment>`)
 }
 function set(active,s,g){
  settings=s;cache=g
  newModel.value=!!s.coherentRoots
  visible=enabled.value=!!(s.coherentRoots&&s.arealRoots&&active)
  const surfaces=Array.from(cache.values(),parts=>parts[1]?.id)
  if(!visible||surfaces.length!==prior.length||surfaces.some((g,i)=>prior[i]!==g))current=null
  prior=surfaces
 }
 function refresh(records){
  if(!visible)return
  const key=records.map(r=>r.owner+'/'+r.serial).sort().join(',')
  if(current===cache&&last===key)return
  current=cache;last=key
  const a=new Float32Array(N*N),b=new Float32Array(N*N)
  const box=cache.size===2?{left:N,top:N,right:-1,bottom:-1}:null
  const wx=1/settings.width,wy=1/settings.depth
  for(const [,parts] of cache){
   const g=parts[1],p=g.attributes.position.array,m=g.userData,step=m.packed?3:6
   for(let k=0;k<m.hairs;k++){
    if(m.hidden?.has(k))continue
    const offset=k*(m.N+1)*step,x0=p[offset],y0=p[offset+1],z0=p[offset+2]
    const nx=m.follicles[3*k],ny=m.follicles[3*k+1],nz=m.follicles[3*k+2]
    let arc=0
    for(let i=1;i<=m.N&&arc<4.4;i++){
     const j=offset+step*i
     const dx=p[j]-p[j-step],dy=p[j+1]-p[j+1-step],dz=p[j+2]-p[j+2-step]
     const length=sqrt(dx*dx+dy*dy+dz*dz)
     const px=p[j]-.5*dx,py=p[j+1]-.5*dy,pz=p[j+2]-.5*dz
     const height=max(0,(px-x0)*nx+(py-y0)*ny+(pz-z0)*nz)
     const x=px*wx,y=(py-8)*wy,z=pz-53,R=sqrt(y*y+z*z)
     const u=(atan2(x,R)+1.5)*(N/3)-.5,v=(atan2(y,z)+1.25)*(N/3.6)-.5
     const x1=floor(u),y1=floor(v)
     if(x1<0||x1>=N-1||y1<0||y1>=N-1)break
     if(box){
       box.left=min(box.left,x1);box.right=max(box.right,x1+1)
       box.top=min(box.top,y1);box.bottom=max(box.bottom,y1+1)
     }
     const f=u-x1,t=v-y1,j0=y1*N+x1
     const area=(10.8/(N*N))*R*sqrt(x*x+R*R)/(wx*wy)
     const value=m.diameters[k]*min(length,4.4-arc)*exp(-height/1.23)*max(0,1-arc/4.4)/max(.003,area)
     a[j0]+=value*(1-f)*(1-t);a[j0+1]+=value*f*(1-t)
     a[j0+N]+=value*(1-f)*t;a[j0+N+1]+=value*f*t
     arc+=length
    }
   }
  }
  // Mixture of short and diffuse footprints softens distance falloff.
  if(box){
    // Clear the previous footprint, including its final halo, before
    // accumulating diffuse coverage. A full-head pass rewrites every texel.
    if(previous){
      for(let y=previous.top;y<=previous.bottom;y++)
        data.fill(0,N*y+previous.left,N*y+previous.right+1)
    }else data.fill(0)
    if(box.right>=0){
      cropBlur(a,b,false,1,box);cropBlur(b,a,true,1,box)
      paintCrop(data,a,box,false)
      for(let pass=0;pass<2;pass++){
        cropBlur(a,b,false,4,box);cropBlur(b,a,true,4,box)
      }
      paintCrop(data,a,box,true)
    }
    previous=box
    tex.needsUpdate=true
    return
  }
  previous=null
  blur(a,b,false,1);blur(b,a,true,1)
  for(let i=0;i<data.length;i++)data[i]=Math.round(104*(1-exp(-2.5*a[i])))
  for(let pass=0;pass<2;pass++){blur(a,b,false,4);blur(b,a,true,4)}
  for(let i=0;i<data.length;i++)data[i]+=Math.round(151*(1-exp(-2.1*a[i])))
  tex.needsUpdate=true
 }
 return {install,set,refresh,enabled,newModel}
}
