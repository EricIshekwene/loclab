// The two sides of each ribbon have identical coordinates, colors, tangents
// and weights. Store those only once until the ribbon is actually inspected.
// The subpixel line pass always drew only the first side. Nothing is sampled.
import * as T from 'three'
export function packSections(parts){
 for(const g of parts)if(g.userData.wrap&&g.attributes.flow.itemSize===4){
   const flow=g.attributes.flow.array,r=new Float32Array(flow.length/4)
   for(let j=0;j<r.length;j++)r[j]=flow[j*4+3]
   g.setAttribute('flow',new T.BufferAttribute(r,1))
 }
 const root=parts[1],stroke=parts.find(g=>g.userData.stroke)
 if(!stroke||root.userData.packed||root.userData.hidden?.size)return parts
 root.dispose();stroke.dispose()
 root.deleteAttribute('uv')
 for(const k of ['position','flow','color','labIndex']){
   const a=root.attributes[k],z=a.itemSize,buf=new a.array.constructor(a.array.length/2)
   for(let i=0;i<buf.length;i+=z)for(let j=0;j<z;j++)buf[i+j]=a.array[i*2+j]
   const b=new T.BufferAttribute(buf,z,a.normalized)
   root.setAttribute(k,b);stroke.setAttribute(k,b)
 }
 root.setIndex(null)
 const ix=stroke.index.array
 for(let i=0;i<ix.length;i++)ix[i]>>>=1
 stroke.index.needsUpdate=true
 root.userData.packed=stroke.userData.packed=true
 return parts
}
export function unpackSections(parts){
 const root=parts?.[1]
 if(!root?.userData.packed)return root
 const {N,hairs}=root.userData,stroke=parts.find(g=>g.userData.stroke)
 // Dispose old VAOs and attributes before swapping out their arrays.
 root.dispose();stroke.dispose()
 for(const k of ['position','flow','color','labIndex']){
   const a=root.attributes[k],z=a.itemSize,buf=new a.array.constructor(a.array.length*2)
   for(let i=0;i<a.array.length;i+=z){
     const start=i*2
     for(let j=0;j<z;j++)buf[start+j]=buf[start+z+j]=a.array[i+j]
     if(k==='flow')buf[start+7]=-buf[start+3]
   }
   const b=new T.BufferAttribute(buf,z,a.normalized)
   root.setAttribute(k,b);stroke.setAttribute(k,b)
 }
 const count=hairs*(N+1)*2,ix=new(count>65535?Uint32Array:Uint16Array)(6*hairs*N)
 const uv=new Float32Array(count*2)
 for(let k=0,l=0;k<count;k+=2){
   const pos=(k>>1)%(N+1)
   uv[2*k+1]=uv[2*k+3]=pos/N;uv[2*k+2]=1
   if(!pos)continue
   ix[l++]=k-2;ix[l++]=k-1;ix[l++]=k;ix[l++]=k;ix[l++]=k-1;ix[l++]=k+1
 }
 root.setAttribute('uv',new T.BufferAttribute(uv,2))
 root.setIndex(new T.BufferAttribute(ix,1))
 const indices=stroke.index.array
 for(let j=0;j<indices.length;j++)indices[j]*=2
 stroke.index.needsUpdate=true
 delete root.userData.packed;delete stroke.userData.packed
 return root
}
