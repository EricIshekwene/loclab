"""Build a metric signed distance lattice directly from the packed head triangle mesh."""
import sys,base64,json
from pathlib import Path
import bpy,numpy as np
from mathutils import Vector
sys.path.insert(0,str(Path.cwd()))
from LocLab import tree
bpy.ops.wm.open_mainfile(filepath=str(Path('Base-Only.blend').resolve()))
head=next(o for o in bpy.data.objects if o.type=='MESH')
t=tree(head)
step=1.25
lo=np.floor(np.min(np.array(head.bound_box),axis=0)*1000/step-15).astype(int)
hi=np.ceil(np.max(np.array(head.bound_box),axis=0)*1000/step+15).astype(int)
sx,sy,sz=(hi-lo+1).tolist()
print(lo,hi,sx,sy,sz,flush=True)
grid=np.full((sz,sy,sx),127,dtype=np.int8)
xs=(step*np.arange(lo[0],hi[0]+1)).tolist()
ys=(step*np.arange(lo[1],hi[1]+1)).tolist()
for l,z in enumerate((step*np.arange(lo[2],hi[2]+1)).tolist()):
 for j,y in enumerate(ys):
  neg=False
  for i,x in enumerate(xs):
   q,n,k,d=t.find_nearest((x,y,z),16)
   if q is None:
    if neg:grid[l,j,i]=-127
    continue
   neg=(x-q.x)*n.x+(y-q.y)*n.y+(z-q.z)*n.z<0
   grid[l,j,i]=(-1 if neg else 1)*min(127,round(d*8))
 if l%35==0:print('z',l,flush=True)
# Smooth small discontinuities due to the choice of the closest triangle at a seam.
for axis in (0,1,2):
 f=grid.astype('f')
 grid=np.rint(.125*np.roll(f,-1,axis)+.75*f+.125*np.roll(f,1,axis)).astype(np.int8)
data={'size':[sx,sy,sz],'step':step,'min':(step*lo).tolist(),'d':base64.b64encode(grid.tobytes()).decode()}
Path('lab/skin.cjs').write_text("""// Generated from mint.glb by lab/skin.py. Signed values in eighths of a mm.
;(function(global) {
 const data="""+json.dumps(data,separators=(',',':'))+"""
 const bytes=new Int8Array(data.size[0]*data.size[1]*data.size[2])
 const raw=atob(data.d)
 for(let i=0;i<bytes.length;i++)bytes[i]=raw.charCodeAt(i)
 global.LocLabSkin={...data,d:bytes}
})(globalThis)
""")
print('wrote',grid.size,flush=True)
