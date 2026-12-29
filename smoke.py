import bpy as b
import os,math
from mathutils import Vector
b.ops.wm.read_factory_settings(use_empty=True)
b.ops.import_scene.gltf(filepath=os.path.abspath('mint.glb'))
o=b.context.object
o.name='Base | unmodified scan substitute'
o.scale=(.155,)*3
b.ops.object.transform_apply(location=False,rotation=False,scale=True)
print(o.dimensions,o.location,o.bound_box[0][:],o.bound_box[6][:])
print([i.size[:] for i in b.data.images])
s=b.context.scene;s.render.engine='CYCLES';s.cycles.samples=4;s.cycles.use_denoising=True;s.render.resolution_percentage=100
s.render.resolution_x=s.render.resolution_y=620
s.world=b.data.worlds.new('world');s.world.color=(.35,.35,.35)
b.ops.object.camera_add();c=s.camera=b.context.object;c.data.type='ORTHO';c.data.ortho_scale=max(o.dimensions)*1.12
target=(Vector(o.bound_box[0])+Vector(o.bound_box[6]))*.5
for co in [(-1,-2,2),(1,1,2)]:
 b.ops.object.light_add(type='AREA',location=co);l=b.context.object;l.data.energy=84;l.data.shape='DISK';l.data.size=2;l.rotation_euler=(target-l.location).to_track_quat('-Z','Y').to_euler()
for i,v in enumerate([(0,-3,0)]):
 c.location=target+Vector(v);c.rotation_euler=(target-c.location).to_track_quat('-Z','Y').to_euler()
 s.render.filepath=os.path.abspath('ref%d.jpg'%i);s.render.image_settings.file_format='JPEG';b.ops.render.render(write_still=True)

s.unit_settings.system='METRIC'
s.unit_settings.length_unit='MILLIMETERS'
b.ops.file.pack_all()
b.ops.wm.save_as_mainfile(filepath=os.path.abspath('Base-Only.blend'),compress=True)
