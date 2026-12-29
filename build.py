from LocLab import *
root=Path.cwd()
def node(mat,name,**kw):
 n=mat.node_tree.nodes.new('ShaderNode'+name)
 for key,val in kw.items():n.inputs[key.replace('_',' ')].default_value=val
 return n
def link(mat,sock,dest):mat.node_tree.links.new(sock,dest)
def surface(mat,color,alt,scale,strength,rough):
 mat.use_nodes=True;bs=mat.node_tree.nodes.get('Principled BSDF')
 mat.diffuse_color=(*color,1)
 tex=node(mat,'TexCoord')
 noise=node(mat,'TexNoise',Scale=scale,Detail=3.,Roughness=.69)
 link(mat,tex.outputs['Object'],noise.inputs['Vector'])
 mix=node(mat,'MixRGB');mix.inputs[1].default_value=(*color,1);mix.inputs[2].default_value=(*alt,1)
 link(mat,noise.outputs[0],mix.inputs[0]);link(mat,mix.outputs[0],bs.inputs[0])
 bump=node(mat,'Bump',Strength=strength,Distance=.00028)
 link(mat,noise.outputs[0],bump.inputs['Height']);link(mat,bump.outputs[0],bs.inputs['Normal'])
 bs.inputs['Roughness'].default_value=rough
 bs.inputs['Specular IOR Level'].default_value=.30
 return bs,mix
def materials():
 for k in range(3):
  bs,_=surface(b.data.materials.new('Kink '+str(k)),(.002,.0013,.001),(.021+k*.003,.014+k*.002,.010+k*.002),2180,.68,.59)
  bs.inputs['Sheen Weight'].default_value=.04
 for name,col in [('Filament',(.009,.005,.003)),('Copper',(.72,.25,.049))]:
  mat=b.data.materials.new(name);mat.use_nodes=True;mat.diffuse_color=(*col,1)
  bs=mat.node_tree.nodes.get('Principled BSDF');bs.inputs[0].default_value=(*col,1)
  bs.inputs['Roughness'].default_value=.52;bs.inputs['Specular IOR Level'].default_value=.28
  if name=='Copper':bs.inputs['Emission Color'].default_value=(.7,.14,.02,1);bs.inputs['Emission Strength'].default_value=.9
 surface(b.data.materials.new('Scalp'),(.075,.028,.016),(.24,.092,.052),1250,.27,.55)
def skin(o):
 mat=o.active_material;bs=mat.node_tree.nodes.get('Principled BSDF')
 tex=bs.inputs[0].links[0].from_socket
 # Scalp and texture corrections weighted by position on the original support.
 for key in ['scalp','tone']:
  at=o.data.attributes.new(key,'FLOAT','POINT')
  for v in o.data.vertices:
   x,y,z=v.co*1000;X=abs(x);a=m.atan2(y-8,z-53);w=m.atan2(X,m.hypot(y-8,z-53))
   mask=blend((a+1.11)/.14)*blend((2.19-a)/.19)*blend((1.48-w)/.20)
   tone=blend((X-37)/15)*blend((-y+40)/50)*blend((54-z)/27)+.74*blend((-z-58)/28)
   at.data[v.index].value=float(mask if key=='scalp' else min(.88,tone))
 bs,pores=surface(mat,(.077,.029,.018),(.206,.084,.046),1650,.19,.55)
 last=tex
 for key in ['tone','scalp']:
  att=node(mat,'Attribute');att.attribute_name=key
  mix=node(mat,'MixRGB');link(mat,att.outputs['Fac'],mix.inputs[0]);link(mat,last,mix.inputs[1]);link(mat,pores.outputs[0],mix.inputs[2])
  last=mix.outputs[0]
 # Suppress cool baked highlights away from the eyes.
 sat=node(mat,'SeparateColor');sat.mode='HSV';link(mat,tex,sat.inputs[0])
 ramp=node(mat,'ValToRGB');ramp.color_ramp.elements[0].position=.14;ramp.color_ramp.elements[1].position=.48
 link(mat,sat.outputs[1],ramp.inputs[0])
 at=o.data.attributes.new('retouch','FLOAT','POINT')
 for v in o.data.vertices:
  x,y,z=v.co*1000
  at.data[v.index].value=float(blend((abs(x)-36)/18)*blend((56-z)/24)+blend((-z-54)/30)*(1-blend((abs(x)-36)/18)))
 att=node(mat,'Attribute');att.attribute_name='retouch'
 sub=node(mat,'Math');sub.operation='SUBTRACT';sub.inputs[0].default_value=1;link(mat,ramp.outputs[0],sub.inputs[1])
 mul=node(mat,'Math');mul.operation='MULTIPLY';link(mat,att.outputs['Fac'],mul.inputs[0]);link(mat,sub.outputs[0],mul.inputs[1])
 mix=node(mat,'MixRGB');link(mat,mul.outputs[0],mix.inputs[0]);link(mat,last,mix.inputs[1]);link(mat,pores.outputs[0],mix.inputs[2])
 link(mat,mix.outputs[0],bs.inputs[0])
 for k in ('Roughness','Metallic'):
  for ln in list(bs.inputs[k].links):mat.node_tree.links.remove(ln)
 bs.inputs['Metallic'].default_value=0
 bs.inputs['Subsurface Weight'].default_value=.075;bs.inputs['Subsurface Scale'].default_value=.0014
 bump=bs.inputs['Normal'].links[0].from_node
 normal=mat.node_tree.nodes.get('Normal Map');normal.inputs['Strength'].default_value=.57
 link(mat,normal.outputs[0],bump.inputs['Normal'])
def crop(t):
 grid=np.array([lookup(t,x,a)[0] for a in np.linspace(.015,.273,43) for x in np.linspace(-.214,.214,79)])
 o=mesh('Support',grid,quads(43,79),'Scalp',b.context.scene.collection)
 mod=o.modifiers.new('Backing | 3 mm','SOLIDIFY');mod.thickness=.003
 mod=o.modifiers.new('Soft cut edge','BEVEL');mod.width=.00036;mod.segments=3;mod.limit_method='ANGLE'
 return o
def camera(name,pos,target,width):
 data=b.data.cameras.new(name);o=b.data.objects.new(name,data);b.context.scene.collection.objects.link(o)
 o.location=V(pos)*.001;o.rotation_euler=(V(target)-V(pos)).to_track_quat('-Z','Y').to_euler()
 data.type='ORTHO';data.ortho_scale=width*.001;data.clip_start=.001;data.clip_end=10;data.lens=65
 o.hide_set(True);return o
def studio(patch):
 s=b.context.scene;s.world=b.data.worlds.new('Studio');s.world.use_nodes=True
 nt=s.world.node_tree;bg=nt.nodes.get('Background');bg.inputs[0].default_value=(.35,.36,.4,1)
 lp=nt.nodes.new('ShaderNodeLightPath');mix=nt.nodes.new('ShaderNodeMixShader');out=nt.nodes.get('World Output')
 bg2=nt.nodes.new('ShaderNodeBackground');bg2.inputs[0].default_value=(.70,.65,.57,1)
 nt.links.new(lp.outputs[0],mix.inputs[0]);nt.links.new(bg.outputs[0],mix.inputs[1]);nt.links.new(bg2.outputs[0],mix.inputs[2]);nt.links.new(mix.outputs[0],out.inputs[0])
 for name,pos,pow,size,col in [('Softbox',(-.43,-.52,.54),10,.54,(1,.87,.76)),('Bounce',(.49,-.39,.24),4,.48,(.71,.83,1)),('Edge',(.14,.36,.42),11,.3,(1,.84,.68)),('Strip',(-.36,.29,.14),4,.26,(.69,.8,1))]:
  d=b.data.lights.new(name,'AREA');d.energy=pow;d.shape='DISK';d.size=size;d.color=col
  o=b.data.objects.new(name,d);s.collection.objects.link(o);o.location=pos;o.rotation_euler=(V((0,0,.09))-o.location).to_track_quat('-Z','Y').to_euler();o.hide_set(True)
 if patch:
  s.camera=camera('Pair', (36,-480,310),(1,47,93),244)
  camera('Crossing',(4,-280,478),(0,21,151),49)
 else:
  s.camera=camera('Portrait',(236,-660,161),(0,0,12),405)
  camera('Crown',(13,-221,593),(0,12,137),242)
  camera('Part',(22,-364,423),(0,-44,128),91)
  camera('Front',(0,-610,45),(0,0,13),389)
 s.render.engine='CYCLES';s.cycles.samples=24;s.cycles.use_denoising=False;s.cycles.max_bounces=4;s.cycles.diffuse_bounces=2
 s.render.resolution_percentage=100;s.render.resolution_x=1250;s.render.resolution_y=800 if patch else 1430
 s.render.image_settings.file_format='PNG';s.render.filepath='//render.png'
 s.unit_settings.system='METRIC';s.unit_settings.length_unit='MILLIMETERS'
 s.view_settings.view_transform='AgX';s.view_settings.look='AgX - Medium High Contrast'
 for screen in b.data.screens:
  for a in screen.areas:
   if a.type=='VIEW_3D':
    sp=a.spaces.active;sp.clip_start=.0005;sp.clip_end=50;sp.overlay.show_overlays=False
    sp.shading.color_type='MATERIAL';sp.region_3d.view_perspective='CAMERA';sp.region_3d.view_camera_zoom=7
    sp.region_3d.view_distance=.35;sp.region_3d.view_location=(0,.02,.11 if patch else .01)
def build(patch):
 b.ops.wm.read_factory_settings(use_empty=True)
 b.context.preferences.filepaths.save_version=0
 s=b.context.scene;materials()
 b.ops.import_scene.gltf(filepath=str(root/'mint.glb'));h=b.context.object
 h.scale=(.155,)*3;b.ops.object.transform_apply(location=False,rotation=False,scale=True)
 h.name='Support'
 if patch:
  t=tree(h);b.data.objects.remove(h,do_unlink=True);crop(t)
  write_text('Crown.json',json.loads(Path('checks/crown.json').read_text()))
 else:skin(h)
 s['fixture']='Patch' if patch else 'Head';s['stage_index']=3
 for k,v,lo,hi in [('Diameter mm',8.,4.,12.),('Gravity m_s2',9.81,0.,19.62),('New growth mm',9.,4.,18.)]:
  s[k]=v;s.id_properties_ui(k).update(min=lo,max=hi)
 s['Crossing X01']=True;s['Match saved head']=True
 studio(patch)
 txt=b.data.texts.new('LocLab.py');txt.write(Path('LocLab.py').read_text())
 for a in b.data.screens:
  for area in a.areas:
   if area.type=='TEXT_EDITOR':area.spaces.active.text=txt
 slots,result=rebuild()
 if not patch:
  Path('checks/crown.json').write_text(json.dumps(dict(args=[3,8.,9.81,9.],slots=[plain(s) for s in slots if s['id'] in pair]),indent=1))
 b.ops.object.select_all(action='DESELECT')
 b.ops.file.pack_all()
 b.ops.wm.save_as_mainfile(filepath=str(root/('LocLab-'+s['fixture']+'.blend')),compress=True)
if __name__=='__main__':
 Path('checks').mkdir(exist_ok=True)
 for patch in [False,True]:build(patch)

