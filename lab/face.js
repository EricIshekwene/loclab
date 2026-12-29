import * as T from 'three'
import fuzz from './fuzz.js'

// The parent head's geometry has already been converted to millimetres and Z up.
// Build one indexed draw for the brows, upper lashes and cheek/chin vellus.
export function detailFace(head) {
  const bytes = atob(fuzz.raw)
  const total = fuzz.groups.reduce((n,[count,size]) => n+count*size,0)
  if(bytes.length !== total*7) throw new Error('Incomplete LocLab facial data')
  const xyz = new Float32Array(total*3)
  const rgba = new Float32Array(total*4)
  const indices = []
  for(let j=0;j<xyz.length;j++){
    const packed = bytes.charCodeAt(2*j) | bytes.charCodeAt(2*j+1)<<8
    xyz[j] = ((packed<<16)>>16)/128
  }
  // Physical widths are subpixel at portrait scale. Approximate tapered
  // coverage with vertex alpha, keeping the fine cheek hairs especially light.
  const opacityPerMM = [4.25,7.75,3.70]
  let index = 0
  for(const [group,[count,size]] of fuzz.groups.entries()){
    for(let i=0;i<count;i++){
      for(let j=0;j<size;j++,index++){
        const radius = bytes.charCodeAt(6*total+index)/2048
        const alpha = Math.min(.5,radius*opacityPerMM[group])
        rgba.set([.009,.005,.003,alpha],index*4)
        if(j) indices.push(index-1,index)
      }
    }
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position',new T.BufferAttribute(xyz,3))
  geometry.setAttribute('color',new T.BufferAttribute(rgba,4))
  geometry.setIndex(indices)
  const material = new T.LineBasicMaterial({
    vertexColors:true,transparent:true,depthWrite:false,depthTest:true
  })
  const detail = new T.LineSegments(geometry,material)
  detail.name = 'Brows, lashes and vellus'
  detail.raycast = () => {} // Passive detail must never intercept the loc tool.
  head.add(detail)
  return detail
}
