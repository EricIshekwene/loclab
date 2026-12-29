"""LocLab | synthetic metric fixtures • Blender 4.5
Run this Text once to add Viewport > Sidebar > LocLab. No network or auto-run.
"""
import bpy as b, math as m, numpy as np, json, time, sys, os
from mathutils import Vector as V
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree
from pathlib import Path
from math import sin,cos,pi
origin=V((0,8,53))
stages=['Starter','Budding','Teen','Mature','Rooted']
pair=['L01.06','R01.06']
def unit(x):
 return x/(np.linalg.norm(x,axis=-1,keepdims=True)+1e-12)
def blend(t):
 t=np.clip(t,0,1)
 return t*t*(3-2*t)
def flat(a):
 return np.ascontiguousarray(a,dtype='f').ravel()
def tree(o):
 return BVHTree.FromPolygons([v.co*1000 for v in o.data.vertices],[list(p.vertices) for p in o.data.polygons])
def lookup(t,x,a):
 d=V((sin(x),sin(a)*cos(x),cos(a)*cos(x)))
 p,n,ix,h=t.ray_cast(origin,d)
 if p is None: raise ValueError(('outside support',x,a))
 if n.dot(d)<0:n=-n
 return np.asarray(p),np.asarray(n)
def layout(t):
 slots=[]
 bounds=[0,.195,.398,.60,.81,1.045,1.32]
 for sign in [-1,1]:
  for ci,(rows,front,back) in enumerate([(15,-1.02,2.15),(15,-1.04,2.16),(13,-1.04,2.14),(11,-1.02,2.09),(8,-1.06,1.96),(5,-1.07,1.87)]):
   for ri in range(rows):
    label=('L' if sign<0 else 'R')+'%02d.%02d'%(ci+1,ri+1)
    u,v=bounds[ci:ci+2]; w=(back-front)/rows
    box=(sign*(u+v)*.5,front+(ri+.5)*w,sign*(v-u),w)
    p,n=lookup(t,*box[:2])
    slots.append(dict(id=label,box=box,p=p,n=n,seed=2026+len(slots)*394))
 return slots
def profile(S,x,L,r,seed,growth):
 contour=1+.045*np.sin(x*.34+seed)+.032*np.sin(x*.77+seed*4)+.020*np.cos(x*1.62+seed*11)
 if S==0:contour+=.058*np.sin(x*1.45+seed)
 if S==1:contour+=.26*np.exp(-((x/L-.61-.14*sin(seed))/.115)**2)
 if S==2:contour+=.115*np.sin(x*.2+seed*2)
 if S==4:contour+=.09*blend((x/L-.74)/.22)
 return r*contour*(.07+.93*blend((x-.8)/(growth+.7)))*(.045+.955*blend((L-x)/max(2.3,r*1.55)))
def support(t,P,r):
 out=np.zeros_like(P)
 for j,(v,rad) in enumerate(zip(P,r)):
  q,n,k,d=t.find_nearest(v.tolist(),float(rad+1))
  if q is not None:
   d=n.dot(V(v)-q)
   if d<rad:out[j]=np.array(n)*(rad-d)
 return out
def crowd(P,R,I):
 kd=KDTree(len(P))
 for j,v in enumerate(P):kd.insert(v.tolist(),j)
 kd.balance()
 maxr=max(R)
 edges=[]
 for j,v in enumerate(P):
  for _,k,d in kd.find_range(v.tolist(),float(R[j]+maxr)):
   if j<k and I[k]!=I[j] and d<R[j]+R[k]:edges.append((j,k))
 return np.array(edges,dtype=int).reshape(-1,2).T
def norm(x):return np.linalg.norm(x,axis=-1)
def solve(t,slots,S,D,G,newgrowth):
 P=[];R=[];I=[];W=[];lengths=[];groups=[];first=[];psize=0
 for idx,slot in enumerate(slots):
  rng=np.random.default_rng(slot['seed']);p,n=slot['p'],slot['n'];a=slot['box'][1]
  l=[42,72,109,151,206][S]*(1+rng.uniform(-.12,.12)+.055*cos(a))
  r=D*.5*(1+rng.uniform(-.07,.07)); slot.update(r=r,L=l)
  sign=np.sign(p[0]);phi=rng.uniform(-pi,pi)
  style=np.array([sign*(.95+.23*cos(4*a)),.58+.3*sin(2*a+phi)+.64*sin(a),.025])
  base=unit(.86*n+.8*style)
  N=int(np.ceil(l/min(3.6,D*.64)));h=l/N
  xx=np.linspace(0,l,N+1);rr=profile(S,xx,l,r,slot['seed'],newgrowth)
  line=[p];v=base
  for s,rad in zip(xx[1:],rr[1:]):
   sway=np.array([sin(s*.119+phi),sin(s*.083+phi*1.8),cos(s*.18+phi)])*[.145,.14,.09]
   load=(G/9.81)*(s/(22+.9*D+8*cos(phi)))**1.42
   v=unit(.61*v+.39*unit(base+[0,0,-load]+sway*(1+.38*load)))
   tip=line[-1]+h*v
   for _ in range(3):
    q,no,ix,d=t.find_nearest(tip.tolist(),float(rad+1.6))
    if q is None:break
    d=no.dot(V(tip)-q)
    if d>rad+.48:break
    v=unit(v+np.asarray(no)*((rad+.5-d)/h+.05))
    tip=line[-1]+v*h
   line.append(tip)
  first.append(psize);groups.append(slice(psize,psize+N+1));psize+=N+1
  P.extend(line);R.extend(rr);I.extend([idx]*(N+1));W.extend([0]+[1]*N);lengths.extend([h]*N+[0])
 P=np.array(P);R=np.array(R);I=np.array(I);W=np.array(W,dtype=float)
 A=P.copy();previous=P.copy();lengths=np.array(lengths)
 edge=np.nonzero(lengths>0)[0];pairs=[edge[np.arange(len(edge))%2==i] for i in (0,1)]
 fixed=np.array(first);contact=R+np.minimum(.64,R*.32)
 for it in range(106):
  if it<18:
   before=P.copy()
   P+=(.58*(P-previous)+np.array([0.,0.,-1000*G*.003**2])+.052*(A-P))*W[:,None]
   previous=before
  if it%5==0:j,k=crowd(P,contact+.55,I)
  if len(j):
   d=P[k]-P[j];l=norm(d);delta=.39*unit(d)*np.maximum(0,contact[k]+contact[j]-l)[:,None]
   np.add.at(P,j,-delta*W[j,None]);np.add.at(P,k,delta*W[k,None])
  if it%3==0 or it>100:P+=support(t,P,contact)*W[:,None]
  if it%3==1:
   mid=(P[edge]+P[edge+1])*.5;fix=support(t,mid,(contact[edge]+contact[edge+1])*.5)
   P[edge]+=.55*fix*W[edge,None];P[edge+1]+=.55*fix
  for rep in range(3 if it<94 else 7):
   for j1 in pairs:
    k1=j1+1;d=P[k1]-P[j1];v=(d-unit(d)*lengths[j1,None])/(W[j1]+1)[:,None]
    P[j1]+=v*W[j1,None];P[k1]-=v
  P[fixed]=A[fixed]
 for slot,grp in zip(slots,groups):slot['line']=P[grp]
 return audit(t,slots,S,D,G,newgrowth)
def audit(t,slots,S,D,G,newgrowth,sub=3):
 P=[];R=[];I=[];errors=[];drifts=[];segments=[]
 for idx,s in enumerate(slots):
  line=s['line'];l=s['L'];steps=norm(np.diff(line,axis=0))
  x=np.linspace(0,l,(len(line)-1)*sub+1)
  P.extend(interp(line,x/l));I.extend([idx]*len(x))
  R.extend(profile(S,x,l,s['r'],s['seed'],newgrowth))
  errors.append(abs(steps.sum()-l)/l);drifts.append(norm(s['p']-line[0]))
  segments.extend(abs(steps/(l/len(steps))-1))
 P=np.array(P);R=np.array(R);I=np.array(I)
 j,k=crowd(P,R+.6,I);gap=norm(P[j]-P[k])-R[j]-R[k]
 skin=norm(support(t,P,R));skin[np.r_[True,np.diff(I)!=0]]=0
 return dict(stage=stages[S],nominal_diameter_mm=D,gravity_m_s2=G,root_transition_mm=newgrowth,roots=len(slots),samples=len(P),largest_root_drift_mm=float(max(drifts)),max_relative_length_error=float(max(errors)),max_relative_segment_error=float(max(segments)),mean_tip_z_minus_root_mm=float(np.mean([s['line'][-1,2]-s['p'][2] for s in slots])),sample_pairs_overlapping_by_gt_0_1mm=int(sum(gap<-.1)),max_sample_intersection_mm=float(-gap.min(initial=0)),minimum_between_guides_gap_mm=float(gap.min()) if len(gap) else None,max_skin_intrusion_mm=float(max(skin)),skin_samples_over_0_1mm=int(sum(skin>.1)))
def interp(line,f):
 u=np.clip(f,0,1)*(len(line)-1);i=np.minimum(u.astype(int),len(line)-2)
 return line[i]+(line[i+1]-line[i])*(u-i)[...,None]

# Millimetres everywhere except Blender datablocks, which store metres.
def mesh(name,xyz,faces,mat,col):
 me=b.data.meshes.new(name)
 me.from_pydata((np.asarray(xyz).reshape(-1,3)*.001).tolist(),[],faces)
 me.update();me.polygons.foreach_set("use_smooth",np.ones(len(me.polygons),bool))
 o=b.data.objects.new(name,me);col.objects.link(o)
 if mat:me.materials.append(b.data.materials[mat])
 return o
def quads(n,m,wrap=False):
 j=np.arange((n-1)*m).reshape(-1,m)
 k=np.roll(j,-1,axis=1)
 return np.stack([j,k,k+m,j+m],axis=2)[:,:m if wrap else m-1].reshape(-1,4).tolist()
def curves(name,xyz,radii,mat,col):
 # xyz is an array of equal length polylines or a list of batches
 if isinstance(xyz,np.ndarray):xyz=[xyz];radii=[radii]
 c=b.data.hair_curves.new(name)
 c.add_curves([a.shape[1] for a in xyz for _ in range(len(a))])
 c.attributes['position'].data.foreach_set('vector',flat(np.vstack([a.reshape(-1,3) for a in xyz])*.001))
 rad=c.attributes.new('radius','FLOAT','POINT')
 rad.data.foreach_set('value',flat(np.concatenate([np.broadcast_to(r,a.shape[:2]).ravel() for a,r in zip(xyz,radii)])*.001))
 c.materials.append(b.data.materials[mat])
 o=b.data.objects.new(name,c);col.objects.link(o);return o
def frame(line,f):
 # Smooth reference frame, projected onto each local normal plane.
 z=unit(np.gradient(line,axis=0))
 ref=[unit(np.cross(z[0],np.eye(3)[np.argmin(abs(z[0]))]))]
 for v in z[1:]:ref.append(unit(ref[-1]-v*(v@ref[-1])))
 a=unit(interp(np.array(ref),f));w=unit(interp(z,f))
 return interp(line,f),a,unit(np.cross(w,a))
def polar(a,u,v):
 return np.cos(a)[...,None]*u+np.sin(a)[...,None]*v
def points(t,box,uv):
 x,y,w,h=box
 return np.asarray([lookup(t,x+w*i,y+h*j)[0] for i,j in uv])
def section(t,s,S,D,G,growth,cols,patch):
 roots,shafts,filaments,paths,grid=cols
 label=s['id'];line=s['line'];p=s['p'];seed=s['seed'];L=s['L'];r=s['r']
 rng=np.random.default_rng(seed+78891)
 handle=b.data.objects.new(label,None);roots.objects.link(handle)
 handle.location=p*.001;handle.empty_display_type='CIRCLE';handle.empty_display_size=.0024
 handle.rotation_mode='XYZ';handle.show_in_front=True
 handle['seed']=seed;handle['root_mm']=p.tolist();handle['target_mm']=L
 handle['diameter_mm']=2*r;handle['box_rad']=s['box'];handle['free_tip_mm']=line[-1].tolist()
 def child(o):
  o.parent=handle;o['section']=label;return o
 guide=child(curves('Guide '+label,(line-p)[None,:,:],.16,'Copper',paths))
 guide.hide_render=True;guide.hide_set(True)
 uv=np.linspace(-.5,.5,16)
 outline=np.concatenate([np.stack([uv,np.full_like(uv,.5)],1),np.stack([np.full_like(uv,.5),-uv],1),np.stack([-uv,np.full_like(uv,-.5)],1),np.stack([np.full_like(uv,-.5),uv],1)])
 border=points(t,s['box'],outline)
 edge=curves('Boundary '+label,(border+.18*unit(border-np.array(origin)))[None,:,:],.085,'Copper',grid)
 edge.hide_render=True;edge.hide_set(True)
 line=line-p
 def rad(f):return profile(S,f*L,L,r,seed,growth)
 # Irregular section rings with correlated longitudinal variation.
 n=int(np.ceil(L/(.40 if patch else .68)))+1;m=24 if patch else 18
 f=np.linspace(0,1,n);c,u,v=frame(line,f)
 a=np.arange(m)[None,:]*(2*pi/m)+f[:,None]*L*.098
 x=f[:,None]*L
 radius=rad(f)[:,None]*(.936+.047*np.sin(a*3+x*.16+seed)+.024*np.cos(a*5-x*.29)+rng.normal(0,.018,(n,m)))
 xyz=c[:,None,:]+radius[...,None]*polar(a,u[:,None,:],v[:,None,:])
 faces=quads(n,m,True)+[list(range(m))[::-1],list(range(n*m-m,n*m))]
 core=child(mesh('Core '+label,xyz,faces,'Kink '+str(seed%3),shafts))
 core['section']=label
 # Bundled fibres: gather across a rounded square into the transition.
 N=765 if patch else 441
 uv=rng.uniform(-.467,.467,(N,2));uv*=1-.035*(uv[:,::-1]/.45)**6
 foot=points(t,s['box'],uv)-p
 y=np.linspace(0,1,40)[None,:];f=y*rng.uniform(growth+2,growth+7,(N,1))/L
 c,u,v=frame(line,f)
 aa=np.arctan2(foot@v[0,0],foot@u[0,0])[:,None]
 phase=rng.uniform(0,6.28,(N,1))
 angle=aa+y*rng.uniform(1.2,3.6,(N,1))+.22*np.sin(phase+9*y)
 curl=polar(phase+y*rng.uniform(14,36,(N,1)),u,v)
 dest=c+polar(angle,u,v)*r*rng.uniform(.26,1.06,(N,1,1))
 q=blend(y**.90)[...,None]
 roots_xyz=foot[:,None,:]*(1-q)+dest*q+(.93*rng.uniform(.4,1.45,(N,1,1))*curl+np.array(s['n'])*rng.uniform(1.5,4,(N,1,1)))*np.sin(y*pi)[...,None]
 roots_xyz+=rng.normal(0,.049,roots_xyz.shape)*np.sin(y*pi)[...,None]
 rr=rng.uniform(.042,.093,(N,1))*(1-.73*y**5)
 # Loops and tight crenellations near the outer skin of each cylinder.
 N=135 if patch else 62
 f=np.broadcast_to(np.linspace(0,1,int(L*2.6)+1),(N,int(L*2.6)+1))
 c,u,v=frame(line,f);x=f*L
 phase=rng.uniform(0,2*pi,(N,1))
 w=x*rng.uniform(1.3,3.35,(N,1))+phase
 ang=phase+x*rng.uniform(-.28,.36,(N,1))+.18*np.sin(w*.34)+.084*np.sin(w)
 out=rad(f)*(1.013+.062*np.sin(w*1.4)+.072*np.cos(w*.54))+.19*np.sin(w)
 fibers=c+polar(ang,u,v)*out[...,None]+rng.normal(0,.058,c.shape)
 fr=rng.uniform(.039,.079,(N,1))*(1-.92*f**32)
 # Individual lifted arcs, kinks and free ends.
 N=int((3.35 if patch else 1.65)*L*[.93,1.55,1.35,1,.89][S])
 y=np.linspace(0,1,27)[None,:];length=rng.uniform(3,16,(N,1))
 start=rng.uniform(0,1,(N,1))*(L-length)
 f=(start+y*length)/L
 c,u,v=frame(line,f);phase=rng.uniform(0,2*pi,(N,1));w=phase+y*rng.uniform(7,23,(N,1))
 ang=phase+y*rng.uniform(-2.5,2.5,(N,1))+.21*np.sin(w)
 lift=np.sin(y*rng.uniform(1.3,3.7,(N,1)))*rng.uniform(.35,2.35,(N,1))
 fly=c+polar(ang,u,v)*(rad(f)*.96+lift+.43*np.cos(w))[...,None]+rng.normal(0,.056,c.shape)
 child(curves('Coils '+label,[roots_xyz,fibers,fly],[rr,fr,rng.uniform(.027,.059,(N,1))*(1-.91*y**4)],'Filament',filaments))
 return handle
def crossing(slots,cols):
 left,right=slots
 # One intentionally loose fibre with a free tail reaching the other bundle.
 a=left['line'][1];d=right['line'][2]
 u=np.linspace(0,1,112)[:,None];h=np.array([0,0,1])
 mid=(a+d)*.5+np.array([0,-4,7])
 pts=(1-u)**2*a+2*u*(1-u)*mid+u*u*(d+[0,-3,0])
 pts+=np.sin(u*pi)*(.56*np.sin(24*u)*h+.54*np.cos(24*u)*[0,1,0])
 c=curves('X01 | L01.06 to R01.06 | UNRESOLVED',pts[None,:,:],.083,'Filament',cols[2])
 c['status']='UNRESOLVED';c['from_id']=pair[0];c['toward_id']=pair[1]
 c['free_end_mm']=pts[-1].tolist();c.parent=b.data.objects[pair[0]];c.location=-left['p']*.001
def clear():
 for col in list(b.data.collections):
  if col.get('generated'):
   for o in list(col.objects):
    data=o.data;b.data.objects.remove(o,do_unlink=True)
    if data and not data.users:
     (b.data.meshes if data.bl_rna.identifier=='Mesh' else b.data.hair_curves).remove(data)
   b.data.collections.remove(col)
def collection(name):
 col=b.data.collections.new(name);col['generated']=True
 b.context.scene.collection.children.link(col);return col
def plain(s):
 return {k:v.tolist() if isinstance(v,np.ndarray) else v for k,v in s.items()}
def write_text(name,val):
 t=b.data.texts.get(name) or b.data.texts.new(name);t.clear();t.write(json.dumps(val,indent=1))
def fromrec(r):
 return [{k:np.array(v) if k in ('p','n','line') else v for k,v in s.items()} for s in r]

def rebuild():
 sc=b.context.scene;patch=sc['fixture']=='Patch'
 S=int(sc['stage_index']);D=float(sc['Diameter mm']);G=float(sc['Gravity m_s2']);growth=float(sc['New growth mm'])
 args=[S,D,G,growth]
 t=tree(b.data.objects['Support'])
 if patch:
  saved=json.loads(b.data.texts['Crown.json'].as_string())
  slots=fromrec(saved['slots'])
 else:slots=layout(t)
 if patch and sc['Match saved head'] and args==saved['args']:
  result=audit(t,slots,*args);mode='head extraction'
 else:
  result=solve(t,slots,*args);mode='isolated' if patch else 'full'
 clear()
 cols=[collection(v) for v in ('01   Roots','02   Locs','03   Fibres','04   Centre guides','05   Part grid')]
 for s in slots:section(t,s,*args,cols,patch)
 selected=[s for s in slots if s['id'] in pair]
 if sc['Crossing X01']:crossing(selected,cols)
 result.update(mode=mode,crossing='UNRESOLVED' if sc['Crossing X01'] else 'fixture omitted',completed_parts=0)
 sc.gravity=(0,0,-G);sc['Last solve']=mode+' / '+stages[S]+' / '+str(round(D,2))+' mm'
 write_text('Guides.json',dict(settings=args,slots=[plain(s) for s in slots],audit=result))
 b.context.view_layer.update()
 print(json.dumps(result),flush=True)
 return slots,result
def get_stage(self):return int(self['stage_index'])
def set_stage(self,x):self['stage_index']=int(x)
class LL_OT_build(b.types.Operator):
 bl_idname='loclab.build'
 bl_label='Rebuild & settle'
 bl_description='Regenerate locs and reset edits to generated objects'
 bl_options={'REGISTER','UNDO'}
 def execute(self,context):
  rebuild();return {'FINISHED'}
class LL_OT_inspect(b.types.Operator):
 bl_idname='loclab.inspect'
 bl_label='Toggle grid / guides'
 group:b.props.StringProperty()
 def execute(self,context):
  objs=list(b.data.collections[self.group].objects);state=not objs[0].hide_get()
  for o in objs:o.hide_set(state)
  return {'FINISHED'}
class LL_OT_trace(b.types.Operator):
 bl_idname='loclab.trace'
 bl_label='Select unresolved X01'
 def execute(self,context):
  c=next((o for o in context.scene.objects if o.get('status')=='UNRESOLVED'),None)
  if c:
   b.ops.object.select_all(action='DESELECT');c.select_set(True);context.view_layer.objects.active=c
  return {'FINISHED'}
class LL_PT_Lab(b.types.Panel):
 bl_label='LocLab  /  metric';bl_idname='LL_PT_Lab';bl_space_type='VIEW_3D';bl_region_type='UI';bl_category='LocLab'
 def draw(self,context):
  s=context.scene;l=self.layout
  if 'fixture' not in s:return
  l.label(text=s['fixture']+'   •   '+s['Last solve'])
  l.prop(s,'ll_stage',text='Stage')
  for key in ['Diameter mm','Gravity m_s2','New growth mm','Crossing X01']+(['Match saved head'] if s['fixture']=='Patch' else []):
   l.prop(s,'["'+key+'"]',text=key)
  l.operator('loclab.build',icon='FILE_REFRESH')
  l.label(text='Rebuild resets generated edits')
  for group in ['05   Part grid','04   Centre guides']:
   l.operator('loclab.inspect',text=group[5:]).group=group
  l.operator('loclab.trace')
  l.label(text='No part completion inferred')
def register():
 for cls in [LL_OT_build,LL_OT_inspect,LL_OT_trace,LL_PT_Lab]:
  old=getattr(b.types,cls.__name__,None)
  if old:b.utils.unregister_class(old)
  b.utils.register_class(cls)
 b.types.Scene.ll_stage=b.props.EnumProperty(items=[(k,k,k,i) for i,k in enumerate(stages)],get=get_stage,set=set_stage)
if __name__=='__main__':register()

