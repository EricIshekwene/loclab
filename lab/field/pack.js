// The exact root hairs of one section, ready for the contact solver.
export const dimensions=(id,g)=>{
 const {hairs,N}=g.userData
 return {id,hairs,N,n:hairs*(N+1)}
}
export function pack(g){
 const {position,flow}=g.attributes
 const step=g.userData.packed?1:2,p=position.array,f=flow.array,n=p.length/(3*step)
 const x=new Float32Array(3*n),r=new Float32Array(n)
 for(let i=0;i<n;i++){
  const j=i*step
  x[3*i]=p[3*j];x[3*i+1]=p[3*j+1];x[3*i+2]=p[3*j+2];r[i]=Math.abs(f[4*j+3])
 }
 return {x,r,free:g.userData.freeMask.slice()}
}
