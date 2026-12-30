import * as T from 'three'

// Three uploads all vertex attributes when it visits a visible object,
// even if its material never enters a draw list. Stream one finished
// section at a time while other workers are computing. The staging scene
// has no lights or background. No colour or depth buffer is cleared or
// drawn into. Three manages the same buffers in the eventual scene.
export function uploader(renderer){
 const scene=new T.Scene(),camera=new T.Camera(),material=new T.MeshBasicMaterial()
 material.visible=false
 return function stage(parts,stats){
   const start=performance.now()
   const clear=renderer.autoClear,shadow=renderer.shadowMap.needsUpdate
   try{
     renderer.autoClear=false;renderer.shadowMap.needsUpdate=false
     for(const g of parts){
       // The packed centre path shares its attributes with the stroke.
       if(g.userData.hairs&&!g.userData.stroke&&g.userData.packed)continue
       const object=new T.Mesh(g,material)
       object.frustumCulled=false;scene.add(object)
     }
     renderer.render(scene,camera)
     stats.uploadMs=(stats.uploadMs||0)+performance.now()-start
     stats.staged=(stats.staged||0)+1
   }finally{
     renderer.autoClear=clear;renderer.shadowMap.needsUpdate=shadow
     scene.clear()
   }
 }
}
